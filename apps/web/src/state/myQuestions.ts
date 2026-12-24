/**
 * Mina frågor: one in-memory copy shared by the note and the list. While the
 * record itself is kept on this device, so are the questions, and memory
 * changes only after the database took the write. While it is not (a browser
 * that keeps nothing), they live in memory and leave with the tab. The ones
 * chosen in the made-up record are kept with the tab, so a reload does not
 * take them, and never reach a person's own list.
 */
import { useSyncExternalStore } from "react";
import { EMPTY_QUESTIONS, openQuestionsStore, type QuestionsStore, type SavedQuestions } from "../storage/questionsStore";
import { readDemoQuestions, writeDemoQuestions } from "./demoSession";

/** Where the made-up record's questions stand while the tab is open. */
export type TabQuestions = { read(): SavedQuestions; write(saved: SavedQuestions): void };

const NO_TAB: TabQuestions = { read: () => EMPTY_QUESTIONS, write: () => undefined };

export type MyQuestionsState = {
  get(): SavedQuestions;
  subscribe(listener: () => void): () => void;
  keep(on: boolean, inTab?: boolean): Promise<void>;
  toggle(sentenceId: string): Promise<boolean>;
  addOwn(text: string): Promise<boolean>;
  removeOwn(index: number): Promise<boolean>;
  clear(): Promise<void>;
};

export const createMyQuestions = (open: () => Promise<QuestionsStore>, tab: TabQuestions = NO_TAB): MyQuestionsState => {
  let current: SavedQuestions = EMPTY_QUESTIONS;
  let kept = false;
  let keptInTab = false;
  let store: Promise<QuestionsStore | null> | null = null;
  const listeners = new Set<() => void>();

  // A failed open is not kept: the next call tries again.
  const storeNow = (): Promise<QuestionsStore | null> => {
    store ??= open().catch(() => {
      store = null;
      return null;
    });
    return store;
  };

  const set = (next: SavedQuestions): void => {
    current = next;
    for (const listener of listeners) listener();
  };

  const save = async (next: SavedQuestions): Promise<boolean> => {
    if (kept) {
      const opened = await storeNow();
      if (opened === null) return false;
      try {
        await opened.write(next);
      } catch {
        return false;
      }
    } else if (keptInTab) {
      tab.write(next);
    }
    set(next);
    return true;
  };

  return {
    get: () => current,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async keep(on, inTab = false) {
      kept = on;
      keptInTab = !on && inTab;
      if (!on) {
        set(keptInTab ? tab.read() : EMPTY_QUESTIONS);
        return;
      }
      const opened = await storeNow();
      try {
        set(opened === null ? EMPTY_QUESTIONS : await opened.read());
      } catch {
        set(EMPTY_QUESTIONS);
      }
    },
    toggle(sentenceId) {
      const chosen = current.chosen.includes(sentenceId)
        ? current.chosen.filter((id) => id !== sentenceId)
        : [...current.chosen, sentenceId];
      return save({ ...current, chosen });
    },
    async addOwn(text) {
      const question = text.trim();
      if (question === "") return false;
      return save({ ...current, own: [...current.own, question] });
    },
    async removeOwn(index) {
      if (index < 0 || index >= current.own.length) return false;
      return save({ ...current, own: current.own.filter((_, at) => at !== index) });
    },
    // Throws when the database could not be cleared, so "Radera allt" can say so.
    // A browser where it never opens has nothing stored, so that is already clear.
    async clear() {
      const opened = await storeNow();
      if (opened !== null) await opened.clear();
      set(EMPTY_QUESTIONS);
    },
  };
};

const myQuestions = createMyQuestions(() => openQuestionsStore(), { read: () => readDemoQuestions(), write: (saved) => writeDemoQuestions(saved) });

export const getMyQuestions = (): SavedQuestions => myQuestions.get();
export const subscribeMyQuestions = (listener: () => void): (() => void) => myQuestions.subscribe(listener);
export const keepMyQuestions = (on: boolean, inTab = false): Promise<void> => myQuestions.keep(on, inTab);
export const toggleQuestion = (sentenceId: string): Promise<boolean> => myQuestions.toggle(sentenceId);
export const addOwnQuestion = (text: string): Promise<boolean> => myQuestions.addOwn(text);
export const removeOwnQuestion = (index: number): Promise<boolean> => myQuestions.removeOwn(index);
export const clearMyQuestions = (): Promise<void> => myQuestions.clear();

export const useMyQuestions = (): SavedQuestions => useSyncExternalStore(subscribeMyQuestions, getMyQuestions, getMyQuestions);
