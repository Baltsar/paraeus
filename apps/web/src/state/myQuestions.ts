/**
 * Mina frågor: one in-memory copy shared by the note and the list. While the
 * record itself is kept on this device, so are the questions, and memory
 * changes only after the database took the write. While it is not (the demo,
 * or a browser that keeps nothing), they live in memory and leave with the tab.
 */
import { useSyncExternalStore } from "react";
import { EMPTY_QUESTIONS, openQuestionsStore, type QuestionsStore, type SavedQuestions } from "../storage/questionsStore";

export type MyQuestionsState = {
  get(): SavedQuestions;
  subscribe(listener: () => void): () => void;
  keep(on: boolean): Promise<void>;
  toggle(sentenceId: string): Promise<boolean>;
  addOwn(text: string): Promise<boolean>;
  removeOwn(index: number): Promise<boolean>;
  clear(): Promise<void>;
};

export const createMyQuestions = (open: () => Promise<QuestionsStore>): MyQuestionsState => {
  let current: SavedQuestions = EMPTY_QUESTIONS;
  let kept = false;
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
    async keep(on) {
      kept = on;
      if (!on) {
        set(EMPTY_QUESTIONS);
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

const myQuestions = createMyQuestions(() => openQuestionsStore());

export const getMyQuestions = (): SavedQuestions => myQuestions.get();
export const subscribeMyQuestions = (listener: () => void): (() => void) => myQuestions.subscribe(listener);
export const keepMyQuestions = (on: boolean): Promise<void> => myQuestions.keep(on);
export const toggleQuestion = (sentenceId: string): Promise<boolean> => myQuestions.toggle(sentenceId);
export const addOwnQuestion = (text: string): Promise<boolean> => myQuestions.addOwn(text);
export const removeOwnQuestion = (index: number): Promise<boolean> => myQuestions.removeOwn(index);
export const clearMyQuestions = (): Promise<void> => myQuestions.clear();

export const useMyQuestions = (): SavedQuestions => useSyncExternalStore(subscribeMyQuestions, getMyQuestions, getMyQuestions);
