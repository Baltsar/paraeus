import "fake-indexeddb/auto";
import { describe, expect, it, vi } from "vitest";
import { EMPTY_QUESTIONS, openQuestionsStore, type QuestionsStore, type SavedQuestions } from "../storage/questionsStore";
import { createMyQuestions } from "./myQuestions";

const memoryStore = (start: SavedQuestions = EMPTY_QUESTIONS): QuestionsStore & { saved: () => SavedQuestions } => {
  let saved = start;
  return {
    read: async () => saved,
    write: async (next) => {
      saved = next;
    },
    clear: async () => {
      saved = EMPTY_QUESTIONS;
    },
    close: () => undefined,
    saved: () => saved,
  };
};

describe("questions chosen in the made-up record", () => {
  it("are kept with the tab and come back after a reload", async () => {
    let inTab: SavedQuestions = { chosen: [], own: [] };
    const tab = { read: () => inTab, write: (saved: SavedQuestions) => void (inTab = saved) };
    const before = createMyQuestions(async () => memoryStore(), tab);
    await before.keep(false, true);
    await before.addOwn("Vad händer nu?");
    await before.toggle("0123456789abcdef:2");

    const after = createMyQuestions(async () => memoryStore(), tab);
    await after.keep(false, true);
    expect(after.get()).toEqual({ chosen: ["0123456789abcdef:2"], own: ["Vad händer nu?"] });
  });

  it("never reach a person's own list", async () => {
    let inTab: SavedQuestions = { chosen: [], own: [] };
    const tab = { read: () => inTab, write: (saved: SavedQuestions) => void (inTab = saved) };
    const store = memoryStore();
    const mine = createMyQuestions(async () => store, tab);
    await mine.keep(false, true);
    await mine.addOwn("En fråga i demon");
    await mine.keep(true);
    expect(mine.get()).toEqual({ chosen: [], own: [] });
    expect(await store.read()).toEqual({ chosen: [], own: [] });
    await mine.addOwn("Min egen fråga");
    expect(inTab.own).toEqual(["En fråga i demon"]);
  });

  it("stay in memory only when the tab is not asked to keep them", async () => {
    let writes = 0;
    const tab = { read: () => ({ chosen: [], own: ["kvar"] }), write: () => void (writes += 1) };
    const mine = createMyQuestions(async () => memoryStore(), tab);
    await mine.keep(false);
    expect(mine.get()).toEqual({ chosen: [], own: [] });
    await mine.addOwn("En fråga");
    expect(writes).toBe(0);
  });
});

describe("createMyQuestions", () => {
  it("adds a question and removes it again", async () => {
    const mine = createMyQuestions(async () => memoryStore());
    await mine.keep(true);
    expect(await mine.toggle("0123456789abcdef:2")).toBe(true);
    expect(mine.get().chosen).toEqual(["0123456789abcdef:2"]);
    await mine.toggle("0123456789abcdef:2");
    expect(mine.get().chosen).toEqual([]);
  });

  it("refuses an empty own question and trims the rest", async () => {
    const mine = createMyQuestions(async () => memoryStore());
    await mine.keep(true);
    expect(await mine.addOwn("   ")).toBe(false);
    expect(mine.get().own).toEqual([]);
    expect(await mine.addOwn("  Kan jag träna?  ")).toBe(true);
    expect(mine.get().own).toEqual(["Kan jag träna?"]);
    expect(await mine.removeOwn(3)).toBe(false);
    expect(await mine.removeOwn(0)).toBe(true);
    expect(mine.get().own).toEqual([]);
  });

  it("keeps the questions with the record, so another tab reads them", async () => {
    const first = createMyQuestions(() => openQuestionsStore("mine-shared"));
    await first.keep(true);
    await first.toggle("0123456789abcdef:2");
    await first.addOwn("Kan jag träna?");
    const second = createMyQuestions(() => openQuestionsStore("mine-shared"));
    await second.keep(true);
    expect(second.get()).toEqual({ chosen: ["0123456789abcdef:2"], own: ["Kan jag träna?"] });
  });

  it("opens nothing and starts empty when the record is not kept", async () => {
    const open = vi.fn(async () => memoryStore({ chosen: ["0123456789abcdef:2"], own: [] }));
    const mine = createMyQuestions(open);
    await mine.keep(false);
    await mine.toggle("fedcba9876543210:1");
    expect(open).not.toHaveBeenCalled();
    expect(mine.get()).toEqual({ chosen: ["fedcba9876543210:1"], own: [] });
  });

  it("forgets the memory-only questions when the record starts being kept", async () => {
    const mine = createMyQuestions(async () => memoryStore({ chosen: ["0123456789abcdef:2"], own: [] }));
    await mine.keep(false);
    await mine.toggle("fedcba9876543210:1");
    await mine.keep(true);
    expect(mine.get()).toEqual({ chosen: ["0123456789abcdef:2"], own: [] });
  });

  it("empties memory and the store on clear", async () => {
    const store = memoryStore();
    const mine = createMyQuestions(async () => store);
    await mine.keep(true);
    await mine.toggle("0123456789abcdef:2");
    await mine.clear();
    expect(mine.get()).toEqual(EMPTY_QUESTIONS);
    expect(store.saved()).toEqual(EMPTY_QUESTIONS);
  });

  it("empties memory on clear even when the store never opens", async () => {
    const mine = createMyQuestions(() => Promise.reject(new Error("blocked")));
    await mine.keep(false);
    await mine.toggle("0123456789abcdef:2");
    await mine.clear();
    expect(mine.get()).toEqual(EMPTY_QUESTIONS);
  });
});
