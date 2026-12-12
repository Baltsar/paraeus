/**
 * The person's AI choice: which way a note is explained, and their own keys.
 * Kept in a database of its own, apart from the record, so the zip export can
 * never carry a key. Unencrypted: whoever uses this browser can use the key,
 * and the key screen says so.
 */
import type { ProviderId } from "../ai/providers";
import { requestResult, transactionFinished } from "./idb";

export type AiRoute = { kind: "test" } | { kind: "own"; provider: ProviderId };
export type AiSettings = { route: AiRoute | null; keys: Partial<Record<ProviderId, string>> };

export const EMPTY_SETTINGS: AiSettings = { route: null, keys: {} };

export type SettingsStore = {
  read(): Promise<AiSettings>;
  write(settings: AiSettings): Promise<void>;
  clear(): Promise<void>;
  close(): void;
};

const DEFAULT_DATABASE_NAME = "paraeus-settings";
const DATABASE_VERSION = 1;
const STORE_NAME = "settings";
const RECORD_KEY = "settings";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

// Every id the type allows, not only the providers in the table today, so a key
// kept for a provider that later leaves the table is not silently thrown away.
const PROVIDER_IDS: readonly ProviderId[] = ["berget", "mistral", "openai", "anthropic"];
const isProviderId = (value: unknown): value is ProviderId =>
  typeof value === "string" && PROVIDER_IDS.some((id) => id === value);

// Read field by field: a record written by an older or newer version is
// trusted for nothing it does not prove.
const routeFrom = (value: unknown): AiRoute | null => {
  if (!isRecord(value)) return null;
  if (value.kind === "test") return { kind: "test" };
  if (value.kind === "own" && isProviderId(value.provider)) return { kind: "own", provider: value.provider };
  return null;
};

const keysFrom = (value: unknown): AiSettings["keys"] => {
  const keys: AiSettings["keys"] = {};
  if (!isRecord(value)) return keys;
  for (const [id, key] of Object.entries(value)) {
    if (isProviderId(id) && typeof key === "string" && key !== "") {
      keys[id] = key;
    }
  }
  return keys;
};

const settingsFrom = (value: unknown): AiSettings =>
  isRecord(value) ? { route: routeFrom(value.route), keys: keysFrom(value.keys) } : EMPTY_SETTINGS;

function createStore(database: IDBDatabase): SettingsStore {
  async function read(): Promise<AiSettings> {
    const transaction = database.transaction(STORE_NAME, "readonly");
    const value: unknown = await requestResult(transaction.objectStore(STORE_NAME).get(RECORD_KEY));
    return settingsFrom(value);
  }

  async function write(settings: AiSettings): Promise<void> {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    const finished = transactionFinished(transaction);
    transaction.objectStore(STORE_NAME).put({ route: settings.route, keys: { ...settings.keys } }, RECORD_KEY);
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

export function openSettingsStore(dbName = DEFAULT_DATABASE_NAME): Promise<SettingsStore> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(dbName, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME);
      }
    };
    request.onerror = () => reject(request.error ?? new Error("Could not open the settings database."));
    request.onsuccess = () => {
      const database = request.result;
      // Let another tab upgrade the database instead of blocking it forever.
      database.onversionchange = () => database.close();
      resolve(createStore(database));
    };
  });
}

