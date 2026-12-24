import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import {
  detectConnector,
  documentId,
  importAll,
  importPasted,
  shippedPacks,
  shortFormsSv,
  type Pack,
  type SourceDocument,
} from "@paraeus/core";
import { cloudBuild, reviewBuild } from "../build";
import demoExport from "../demo/demo-export.json";
import { buildFiles, loadIndex, type AppIndex } from "../model/appIndex";
import { readDirectory, saveToDirectory } from "../storage/directory";
import { openFolderStore, type FolderFiles, type FolderStore } from "../storage/folderStore";
import { fromZip, toZip } from "../storage/zip";
import { clearAiSettings, loadAiSettings } from "./aiSettings";
import { demoIsRunning, markDemo } from "./demoSession";
import { clearMyQuestions, keepMyQuestions } from "./myQuestions";
import { useCopy } from "../ui";

/**
 * The short forms were drafted by a model and are not reviewed, so they go only
 * to the build that is there to test the model, never to what people use.
 */
export const packsFor = (localModel: boolean): Pack[] => (localModel ? [...shippedPacks, shortFormsSv] : [...shippedPacks]);

export const PACKS: Pack[] = packsFor(reviewBuild);

export type Mode = "demo" | "own";

/** Where the person's folder lives right now, said in words on every screen. */
export type Persistence = "persisted" | "best-effort" | "memory";

export type Notice = { tone: "done" | "info"; text: string };

export type AppState = {
  phase: "loading" | "empty" | "ready";
  mode: Mode | null;
  files: FolderFiles;
  index: AppIndex | null;
  persistence: Persistence;
  notice: Notice | null;
};

export type ImportOutcome = { ok: true; added: number; unchanged: number; firstId?: string } | { ok: false; message: string };

export type PasteEdit = { document: SourceDocument; date: string | null; title: string | null };

type Actions = {
  startDemo: () => void;
  leaveDemo: () => void;
  importFiles: (files: File[]) => Promise<ImportOutcome>;
  previewPaste: (text: string) => SourceDocument[];
  commitPaste: (edits: PasteEdit[], rawText: string) => Promise<ImportOutcome>;
  openSaved: (file: File) => Promise<ImportOutcome>;
  openSavedDirectory: () => Promise<ImportOutcome>;
  downloadZip: () => void;
  saveDirectory: () => Promise<boolean>;
  deleteAll: () => Promise<boolean>;
  dismissNotice: () => void;
};

type AppContextValue = { state: AppState; actions: Actions };

const AppContext = createContext<AppContextValue | null>(null);

const encoder = new TextEncoder();

// A browser that never answers IndexedDB (a locked profile, a strict private
// mode) must not leave the person on a loading screen: after this long the app
// carries on without saving, and says so in the save bar.
const STORE_TIMEOUT_MS = 4000;

const withTimeout = <T,>(promise: Promise<T>, ms: number): Promise<T> =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Timed out.")), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error instanceof Error ? error : new Error(String(error)));
      },
    );
  });



const sourcesOf = (files: FolderFiles): { name: string; bytes: Uint8Array }[] =>
  [...files.entries()]
    .filter(([path]) => path.startsWith("källor/"))
    .map(([path, bytes]) => ({ name: path.slice("källor/".length), bytes }));

const todayStamp = (): string => new Date().toISOString().slice(0, 10);

type Source = { name: string; bytes: Uint8Array };

const sameBytes = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && a.every((value, index) => value === b[index]);

// A source already kept byte for byte is not kept twice when the same export
// is imported again.
const withNewSources = (existing: Source[], incoming: Source[]): Source[] => [
  ...existing,
  ...incoming.filter((source) => !existing.some((kept) => sameBytes(kept.bytes, source.bytes))),
];

// The demo folder keeps its made-up export under this name; it must never
// become the person's own record.
const DEMO_SOURCE = "källor/demo-export.json";

// Notes the person corrected get a new id from what they confirmed; identical
// notes in one paste keep apart through the occurrence count, as on import.
const confirmedIds = (edits: PasteEdit[]): SourceDocument[] => {
  const seen = new Map<string, number>();
  return edits.map(({ document, date, title }) => {
    if (date === document.date && title === document.title) return document;
    const key = `${date ?? ""}\u0000${title ?? ""}\u0000${document.text}`;
    const occurrence = seen.get(key) ?? 0;
    seen.set(key, occurrence + 1);
    return { ...document, date, title, id: documentId(date, document.text, title, occurrence) };
  });
};

/** The made-up record, as it would be after an import. Nothing of it is ever saved. */
export function demoFiles(): { files: FolderFiles; index: AppIndex } {
  const raw = JSON.stringify(demoExport);
  const { documents } = importAll([{ connector: "victor-json", json: demoExport, file: "demo-export.json" }], []);
  const files = buildFiles(documents, PACKS, [{ name: "demo-export.json", bytes: encoder.encode(raw) }]);
  const loaded = loadIndex(files, PACKS);
  if (!loaded.ok) throw new Error(loaded.message);
  return { files, index: loaded.index };
}

export function AppProvider({ children }: { children: ReactNode }): ReactElement {
  // Messages follow the language chosen at the moment they are shown.
  const { copy } = useCopy();
  const copyRef = useRef(copy);
  copyRef.current = copy;
  const [state, setState] = useState<AppState>({
    phase: "loading",
    mode: null,
    files: new Map(),
    index: null,
    persistence: "memory",
    notice: null,
  });
  const storeRef = useRef<FolderStore | null>(null);
  // Actions read the latest state through this ref, so they stay stable and
  // never run side effects inside a state updater.
  const stateRef = useRef(state);
  stateRef.current = state;
  // Own data stays separate from the demo: while the demo is shown, the
  // person's stored folder is kept here and comes back when they leave it.
  const ownRef = useRef<{ files: FolderFiles; index: AppIndex } | null>(null);
  // Set when the store holds something this version cannot read; from then on
  // nothing is written to the store, so it is never overwritten by accident.
  const unreadableRef = useRef(false);
  // Every change to the person's folder runs one after another, and each one
  // starts from the folder the previous one left, so no import is lost.
  const queueRef = useRef<Promise<unknown>>(Promise.resolve());
  const serial = useCallback(<T,>(task: () => Promise<T>): Promise<T> => {
    const run = queueRef.current.then(task, task);
    queueRef.current = run.catch(() => undefined);
    return run;
  }, []);

  useEffect(() => {
    if (cloudBuild) void loadAiSettings();
  }, []);

  // Mina frågor are kept where the record is: on this device while it is, in
  // the tab while it is not, and never from the made-up record into your own.
  const keepsQuestions = state.mode === "own" && state.persistence !== "memory";
  useEffect(() => {
    void keepMyQuestions(keepsQuestions, state.mode === "demo");
  }, [keepsQuestions, state.mode]);

  // The tab remembers that the made-up record is open, so a reload opens it
  // again. Whatever ends the demo, leaving it or saving a note of one's own,
  // ends that too.
  useEffect(() => {
    if (state.phase !== "loading") markDemo(state.mode === "demo");
  }, [state.mode, state.phase]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let persistence: Persistence = "memory";
      try {
        storeRef.current = await withTimeout(openFolderStore(), STORE_TIMEOUT_MS);
        persistence = "best-effort";
      } catch {
        storeRef.current = null;
      }
      try {
        if ((await navigator.storage?.persisted?.()) === true && storeRef.current !== null) persistence = "persisted";
      } catch {
        // Not knowing whether storage is persistent is not a reason to drop it.
      }
      let files: FolderFiles = new Map();
      try {
        files = (await storeRef.current?.readAll()) ?? new Map();
      } catch {
        // Something is stored but cannot be read: never treat that as empty,
        // or the next save would clear it.
        unreadableRef.current = true;
      }
      if (cancelled) return;
      if (unreadableRef.current) {
        setState((current) => ({ ...current, phase: "empty", persistence: "memory", notice: { tone: "info", text: copyRef.current.messages.storedUnreadable } }));
        return;
      }
      if (files.size === 0) {
        if (demoIsRunning()) {
          const demo = demoFiles();
          setState((current) => ({ ...current, phase: "ready", mode: "demo", files: demo.files, index: demo.index, persistence }));
          return;
        }
        setState((current) => ({ ...current, phase: "empty", persistence }));
        return;
      }
      const loaded = loadIndex(files, PACKS);
      if (!loaded.ok) {
        unreadableRef.current = true;
        setState((current) => ({
          ...current,
          phase: "empty",
          persistence: "memory",
          notice: { tone: "info", text: `${loaded.message} ${copyRef.current.messages.storedUnreadable}` },
        }));
        return;
      }
      let current = files;
      let notice: Notice | null = null;
      if (loaded.rewritten !== null) {
        current = loaded.rewritten;
        notice = { tone: "info", text: copyRef.current.messages.glossaryUpdated };
        try {
          await storeRef.current?.replaceAll(current);
        } catch {
          notice = { tone: "info", text: copyRef.current.messages.saveFailed };
        }
      }
      ownRef.current = { files: current, index: loaded.index };
      if (demoIsRunning()) {
        // The person's own record waits behind the demo, as it does when the demo is opened by hand.
        const demo = demoFiles();
        setState((previous) => ({ ...previous, phase: "ready", mode: "demo", files: demo.files, index: demo.index, persistence, notice }));
        return;
      }
      setState((previous) => ({ ...previous, phase: "ready", mode: "own", files: current, index: loaded.index, persistence, notice }));
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const requestPersistence = useCallback(async (): Promise<Persistence> => {
    if (storeRef.current === null) return "memory";
    try {
      const granted = await navigator.storage?.persist?.();
      return granted === true ? "persisted" : "best-effort";
    } catch {
      return "best-effort";
    }
  }, []);

  // Replaces the person's own folder in one step: the store first, then the
  // screen, so what is shown is always what was saved.
  const commitOwn = useCallback(
    async (files: FolderFiles, notice: Notice): Promise<ImportOutcome | null> => {
      const loaded = loadIndex(files, PACKS);
      if (!loaded.ok) return { ok: false, message: loaded.message };
      // A folder opened from an older version is stored as it is shown.
      const folder = loaded.rewritten ?? files;
      let shownNotice = notice;
      let persistence: Persistence = "memory";
      if (unreadableRef.current) {
        shownNotice = { tone: "info", text: copyRef.current.messages.saveBlocked };
      } else if (storeRef.current !== null) {
        try {
          await storeRef.current.replaceAll(folder);
          persistence = await requestPersistence();
        } catch {
          shownNotice = { tone: "info", text: copyRef.current.messages.saveFailed };
        }
      }
      ownRef.current = { files: folder, index: loaded.index };
      setState((previous) => ({ ...previous, phase: "ready", mode: "own", files: folder, index: loaded.index, persistence, notice: shownNotice }));
      return null;
    },
    [requestPersistence],
  );

  const existingOwn = (): { documents: SourceDocument[]; sources: Source[] } => {
    const own = ownRef.current;
    if (own === null) return { documents: [], sources: [] };
    return { documents: own.index.documents, sources: sourcesOf(own.files) };
  };

  // A saved copy is added to what is already there, the same way a new export
  // is; it never replaces the record. The made-up demo is refused.
  const mergeSaved = async (files: FolderFiles): Promise<ImportOutcome> => {
    const messages = copyRef.current.messages;
    if (files.has(DEMO_SOURCE)) return { ok: false, message: messages.demoZip };
    const loaded = loadIndex(files, PACKS);
    if (!loaded.ok) return { ok: false, message: loaded.message };
    const existing = existingOwn();
    const known = new Set(existing.documents.map((document) => document.id));
    const incoming = loaded.index.documents.filter((document) => !known.has(document.id));
    const merged = buildFiles(
      [...existing.documents, ...incoming],
      PACKS,
      withNewSources(existing.sources, sourcesOf(loaded.rewritten ?? files)),
    );
    const unchanged = loaded.index.documents.length - incoming.length;
    const text = existing.documents.length === 0 ? messages.savedOpened : messages.savedMerged(incoming.length, unchanged);
    const failure = await commitOwn(merged, { tone: "done", text });
    return failure ?? { ok: true, added: incoming.length, unchanged };
  };

  const readZip = async (file: File): Promise<FolderFiles | null> => {
    try {
      return fromZip(new Uint8Array(await file.arrayBuffer()));
    } catch {
      return null;
    }
  };

  const actions: Actions = useMemo<Actions>(
    () => ({
      startDemo: () => {
        const demo = demoFiles();
        setState((previous) => ({ ...previous, phase: "ready", mode: "demo", files: demo.files, index: demo.index, notice: null }));
      },
      leaveDemo: () => {
        const own = ownRef.current;
        setState((previous) =>
          own === null
            ? { ...previous, phase: "empty", mode: null, files: new Map(), index: null, notice: null }
            : { ...previous, phase: "ready", mode: "own", files: own.files, index: own.index, notice: null },
        );
      },
      importFiles: (picked): Promise<ImportOutcome> => serial(async () => {
        const inputs: { connector: "victor-json" | "hisham-json"; json: unknown; file: string }[] = [];
        const sources: Source[] = [];
        const zips = picked.filter((file) => file.name.toLowerCase().endsWith(".zip"));
        const others = picked.filter((file) => !file.name.toLowerCase().endsWith(".zip"));
        for (const file of others) {
          const lower = file.name.toLowerCase();
          if (lower.endsWith(".pdf") || file.type === "application/pdf") return { ok: false, message: copyRef.current.messages.pdf };
        }
        let last: ImportOutcome | null = null;
        for (const zip of zips) {
          const files = await readZip(zip);
          if (files === null) return { ok: false, message: copyRef.current.messages.zipBroken };
          last = await mergeSaved(files);
          if (!last.ok) return last;
        }
        if (others.length === 0 && last !== null) return last;
        for (const file of others) {
          let bytes: Uint8Array;
          let json: unknown;
          try {
            bytes = new Uint8Array(await file.arrayBuffer());
            json = JSON.parse(new TextDecoder().decode(bytes));
          } catch {
            return { ok: false, message: copyRef.current.messages.unreadable };
          }
          if (Array.isArray(json) && json.length === 0) return { ok: false, message: copyRef.current.messages.empty };
          const connector = detectConnector(json);
          // Pasted text arrives through the paste screen, never as a file.
          if (connector === null || connector === "paste-text") return { ok: false, message: copyRef.current.messages.unknown };
          inputs.push({ connector, json, file: file.name });
          sources.push({ name: file.name, bytes });
        }
        const existing = existingOwn();
        let result: ReturnType<typeof importAll>;
        try {
          result = importAll(inputs, existing.documents);
        } catch (error) {
          return { ok: false, message: error instanceof Error ? error.message : copyRef.current.messages.unreadable };
        }
        const files = buildFiles(result.documents, PACKS, withNewSources(existing.sources, sources));
        const text =
          existing.documents.length === 0
            ? copyRef.current.messages.imported(result.added)
            : copyRef.current.messages.importedMore(result.added, result.unchanged);
        const failure = await commitOwn(files, { tone: "done", text });
        return failure ?? { ok: true, added: result.added, unchanged: result.unchanged };
      }),
      previewPaste: (text) => importPasted(text, `inklistrad-${todayStamp()}.txt`),
      commitPaste: (edits, rawText) => serial(async () => {
        if (edits.length === 0) return { ok: false, message: copyRef.current.messages.pasteEmpty };
        const confirmed = confirmedIds(edits);
        const existing = existingOwn();
        const known = new Set(existing.documents.map((document) => document.id));
        const added = confirmed.filter((document) => !known.has(document.id)).length;
        const merged = [...existing.documents, ...confirmed.filter((document) => !known.has(document.id))];
        const files = buildFiles(merged, PACKS, withNewSources(existing.sources, [{ name: `inklistrad-${todayStamp()}.txt`, bytes: encoder.encode(rawText) }]));
        const text = copyRef.current.messages.pasted(added);
        const failure = await commitOwn(files, { tone: "done", text });
        return failure ?? { ok: true, added, unchanged: confirmed.length - added, firstId: confirmed[0]?.id };
      }),
      openSaved: (file) => serial(async () => {
        const files = await readZip(file);
        if (files === null) return { ok: false, message: copyRef.current.messages.zipBroken };
        return mergeSaved(files);
      }),
      openSavedDirectory: async () => {
        if (typeof window.showDirectoryPicker !== "function") {
          return { ok: false, message: copyRef.current.messages.noDirectory };
        }
        let files: FolderFiles;
        try {
          files = await readDirectory(await window.showDirectoryPicker({ mode: "read" }));
        } catch {
          return { ok: false, message: copyRef.current.messages.noFolder };
        }
        return serial(() => mergeSaved(files));
      },
      downloadZip: () => {
        const current = stateRef.current;
        const bytes = toZip(current.files);
        const blob = new Blob([bytes.slice().buffer], { type: "application/zip" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = current.mode === "demo" ? "paraeus-demo.zip" : `paraeus-${todayStamp()}.zip`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        setState((previous) => ({ ...previous, notice: { tone: "done", text: copyRef.current.messages.downloaded } }));
      },
      saveDirectory: async () => {
        if (typeof window.showDirectoryPicker !== "function") return false;
        try {
          const handle = await window.showDirectoryPicker({ mode: "readwrite" });
          await saveToDirectory(handle, stateRef.current.files);
          setState((previous) => ({ ...previous, notice: { tone: "done", text: copyRef.current.messages.savedToFolder(handle.name) } }));
          return true;
        } catch {
          return false;
        }
      },
      deleteAll: () => serial(async () => {
        // Say it is deleted only when it is: a failed clear keeps the data on
        // screen and tells the person what to do.
        try {
          // The AI key and route go too, and Mina frågor: "everything" means everything.
          await Promise.all([storeRef.current?.clear(), cloudBuild ? clearAiSettings() : undefined, clearMyQuestions()]);
          unreadableRef.current = false;
        } catch {
          setState((previous) => ({
            ...previous,
            notice: { tone: "info", text: copyRef.current.messages.deleteFailed },
          }));
          return false;
        }
        ownRef.current = null;
        setState((previous) => ({
          ...previous,
          phase: "empty",
          mode: null,
          files: new Map(),
          index: null,
          notice: { tone: "done", text: copyRef.current.messages.deleted },
        }));
        return true;
      }),
      dismissNotice: () => setState((previous) => ({ ...previous, notice: null })),
    }),
    // existingOwn, mergeSaved and readZip read refs only, so they never go stale.
    [commitOwn, serial],
  );

  const value = useMemo(() => ({ state, actions }), [state, actions]);
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const value = useContext(AppContext);
  if (value === null) throw new Error("useApp must be used inside AppProvider.");
  return value;
}
