import { useCallback, useEffect, useRef, useState } from "react";
import { placeAiTerms, type AiTerm, type Placed, type SourceDocument } from "@paraeus/core";
import { cloudModel, type CloudFailure } from "./cloudModel";
import { localModel } from "./localModel";
import { providerModel, type ProviderFailure } from "./providerModel";
import { providerById, type Provider } from "./providers";

/** Where a note is read: the model on this computer, our test path, or the person's own key. */
export type ReadingSource = { kind: "local" } | { kind: "test" } | { kind: "own"; provider: Provider; key: string };

export type AiFailure = CloudFailure | ProviderFailure;

/**
 * Who wrote a reading: the service's names and its measured share of wrong
 * explanations. Kept with the reading, so its label never follows a later
 * change of route. It says nothing the model said.
 */
export type ReadingBy = { name: string; shortName: string; wrongPer100: number | null; testedEarlier: boolean };

/** What the AI said about one note: the words it placed, how many answers it gave in all, and who gave them. */
export type Reading = { placed: Placed[]; answers: number; by: ReadingBy | null };

/** The service a source sends to. Our test path goes to Berget; the local model has no service. */
export const readingBy = (source: ReadingSource): ReadingBy | null => {
  const provider = source.kind === "own" ? source.provider : source.kind === "test" ? providerById("berget") : undefined;
  return provider === undefined
    ? null
    : {
        name: provider.name,
        shortName: provider.shortName,
        wrongPer100: provider.measured?.wrongPer100 ?? null,
        testedEarlier: provider.testedEarlier,
      };
};

export type ReadingState =
  | { phase: "idle" }
  | { phase: "reading"; partial: Reading | null }
  | { phase: "down" }
  | { phase: "failed"; failure: AiFailure }
  | { phase: "done"; reading: Reading };

// Kept for as long as the tab is open, so coming back to a note shows what the
// AI said without asking it again. Nothing from the model is written to
// IndexedDB, the folder or the zip.
const readings = new Map<string, Reading>();

export const keepReading = (documentId: string, reading: Reading): void => {
  readings.set(documentId, reading);
};

export const recallReading = (documentId: string): Reading | undefined => readings.get(documentId);

/** Forgets every reading, for "Radera allt". */
export const clearReadings = (): void => readings.clear();

/** Places a reading on the note's own text. `answers` counts what the model gave, including lines that were dropped. */
export const placeReading = (text: string, terms: readonly AiTerm[], by: ReadingBy | null = null): Reading => ({
  placed: placeAiTerms(text, terms).placed,
  answers: terms.length,
  by,
});

/**
 * The switch behind "Läs med AI". The note is sent only when the person presses
 * it, at most once at a time, and leaving the note stops the request. A local
 * model that is not running leaves the note as it was. Leaving mid-stream
 * aborts the request: the partial reading is not stored and no further update
 * is applied.
 */
export function useAiReading(
  document: SourceDocument | undefined,
  source: ReadingSource,
): { state: ReadingState; start: (sendText?: string) => void } {
  const [state, setState] = useState<ReadingState>(() => {
    const kept = document === undefined ? undefined : recallReading(document.id);
    return kept === undefined ? { phase: "idle" } : { phase: "done", reading: kept };
  });
  const running = useRef<AbortController | null>(null);
  // Read when "Skicka" is pressed, so the way chosen last is the way it goes.
  const sourceRef = useRef(source);
  useEffect(() => {
    sourceRef.current = source;
  });

  useEffect(
    () => () => {
      running.current?.abort();
      running.current = null;
    },
    [],
  );

  const start = useCallback(
    (sendText?: string): void => {
      if (document === undefined || running.current !== null) return;
      const controller = new AbortController();
      running.current = controller;
      // What is sent may be a masked copy. Placement always uses the note itself.
      const sent = sendText ?? document.text;
      setState({ phase: "reading", partial: null });
      const via = sourceRef.current;
      const by = readingBy(via);
      const read = async (): Promise<void> => {
        try {
          if (via.kind === "local") {
            // Asked first, so a model that is not running costs a second, not a minute.
            if (!(await localModel.isUp(controller.signal))) {
              if (!controller.signal.aborted) setState({ phase: "down" });
              return;
            }
            const terms = await localModel.explain(sent, controller.signal);
            const reading = placeReading(document.text, terms, by);
            keepReading(document.id, reading);
            if (!controller.signal.aborted) setState({ phase: "done", reading });
            return;
          }

          const onTerms = (soFar: AiTerm[]): void => {
            const partial = placeReading(document.text, soFar, by);
            if (controller.signal.aborted) return;
            setState({ phase: "reading", partial });
          };
          const result =
            via.kind === "own"
              ? await providerModel.explain(via.provider, via.key, sent, controller.signal, onTerms)
              : await cloudModel.explain(sent, controller.signal, onTerms);
          if (controller.signal.aborted) return;
          if (!result.ok) {
            setState({ phase: "failed", failure: result.failure });
            return;
          }
          const reading = placeReading(document.text, result.terms, by);
          if (controller.signal.aborted) return;
          keepReading(document.id, reading);
          setState({ phase: "done", reading });
        } catch {
          // The person has left the note when it was aborted; anything else is a
          // model that stopped, and nothing it half said is shown.
          if (!controller.signal.aborted) setState({ phase: "down" });
        } finally {
          if (running.current === controller) running.current = null;
        }
      };
      void read();
    },
    [document],
  );

  return { state, start };
}
