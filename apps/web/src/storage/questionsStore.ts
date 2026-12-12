/**
 * The questions a person chose from their record, and the ones they wrote
 * themselves. Kept in a database of its own, next to the record and only on
 * this device. Chosen questions are named by their sentence id.
 */
import { requestResult, transactionFinished } from "./idb";

export type SavedQuestions = { chosen: readonly string[]; own: readonly string[] };

export const EMPTY_QUESTIONS: SavedQuestions = { chosen: [], own: [] };

export type QuestionsStore = {
  read(): Promise<SavedQuestions>;
  write(saved: SavedQuestions): Promise<void>;
  clear(): Promise<void>;
  close(): void;
};

const DEFAULT_DATABASE_NAME = "paraeus-questions";
const DATABASE_VERSION = 1;
const STORE_NAME = "questions";
const RECORD_KEY = "questions";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

// One odd entry does not cost the person the rest of their list.
const stringsIn = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];

const questionsFrom = (value: unknown): SavedQuestions =>
  isRecord(value) ? { chosen: stringsIn(value.chosen), own: stringsIn(value.own) } : EMPTY_QUESTIONS;

function createStore(database: IDBDatabase): QuestionsStore {
  async function read(): Promise<SavedQuestions> {
    const transaction = database.transaction(STORE_NAME, "readonly");
    const value: unknown = await requestResult(transaction.objectStore(STORE_NAME).get(RECORD_KEY));
    return questionsFrom(value);
  }

  async function write(saved: SavedQuestions): Promise<void> {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    const finished = transactionFinished(transaction);
    transaction.objectStore(STORE_NAME).put({ chosen: [...saved.chosen], own: [...saved.own] }, RECORD_KEY);
    await finished;
  }

  async function clear(): Promise<void> {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    const finished = transactionFinished(transaction);
    transaction.objectStore(STORE_NAME).clear();
    await finished;
  }

  return { read, write, clear, close: () => database.close() };
}

export function openQuestionsStore(dbName = DEFAULT_DATABASE_NAME): Promise<QuestionsStore> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(dbName, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME);
      }
    };
    request.onerror = () => reject(request.error ?? new Error("Could not open the questions database."));
    request.onsuccess = () => {
      const database = request.result;
      // Let another tab upgrade the database instead of blocking it forever.
      database.onversionchange = () => database.close();
      resolve(createStore(database));
    };
  });
}
