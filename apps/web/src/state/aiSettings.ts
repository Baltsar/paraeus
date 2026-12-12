/**
 * One in-memory copy of the AI settings, shared by every screen. Memory changes
 * only after the database took the write, so what a screen shows is what is
 * stored. load() reads the database again: it runs at start and on every press
 * of "Förklara med AI", so a key removed in another tab is not used here.
 */
import { useSyncExternalStore } from "react";
import type { ProviderId } from "../ai/providers";
import { EMPTY_SETTINGS, openSettingsStore, type AiRoute, type AiSettings, type SettingsStore } from "../storage/settingsStore";

export type AiSettingsState = {
  load(): Promise<void>;
  get(): AiSettings;
  subscribe(listener: () => void): () => void;
  chooseRoute(route: AiRoute): Promise<boolean>;
  setKey(provider: ProviderId, key: string): Promise<boolean>;
  removeKey(provider: ProviderId): Promise<boolean>;
  clear(): Promise<void>;
};

export const createAiSettings = (open: () => Promise<SettingsStore>): AiSettingsState => {
  let current: AiSettings = EMPTY_SETTINGS;
  let store: Promise<SettingsStore | null> | null = null;
  const listeners = new Set<() => void>();

  // A failed open is not kept: the next call tries again, so one busy moment
  // does not stop saving for the rest of the tab.
  const storeNow = (): Promise<SettingsStore | null> => {
    store ??= open().catch(() => {
      store = null;
      return null;
    });
    return store;
  };

  const set = (next: AiSettings): void => {
    current = next;
    for (const listener of listeners) listener();
  };

  const save = async (next: AiSettings): Promise<boolean> => {
    const opened = await storeNow();
    if (opened === null) return false;
    try {
      await opened.write(next);
    } catch {
      return false;
    }
    set(next);
    return true;
  };

  return {
    async load() {
      const opened = await storeNow();
      if (opened === null) return;
      try {
        set(await opened.read());
      } catch {
        // A database that cannot be read keeps what this tab already had.
      }
    },
    get: () => current,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    chooseRoute: (route) => save({ ...current, route }),
    setKey: (provider, key) => save({ ...current, keys: { ...current.keys, [provider]: key } }),
    removeKey(provider) {
      const keys = { ...current.keys };
      delete keys[provider];
      return save({ ...current, keys });
    },
    // Throws when the database could not be cleared, so "Radera allt" can say so.
    // A browser where it never opens has nothing stored, so that is already clear.
    async clear() {
      const opened = await storeNow();
      if (opened !== null) await opened.clear();
      set(EMPTY_SETTINGS);
    },
  };
};

const aiSettings = createAiSettings(() => openSettingsStore());

export const loadAiSettings = (): Promise<void> => aiSettings.load();
export const getAiSettings = (): AiSettings => aiSettings.get();
export const subscribeAiSettings = (listener: () => void): (() => void) => aiSettings.subscribe(listener);
export const chooseRoute = (route: AiRoute): Promise<boolean> => aiSettings.chooseRoute(route);
export const setKey = (provider: ProviderId, key: string): Promise<boolean> => aiSettings.setKey(provider, key);
export const removeKey = (provider: ProviderId): Promise<boolean> => aiSettings.removeKey(provider);
export const clearAiSettings = (): Promise<void> => aiSettings.clear();

export const useAiSettings = (): AiSettings => useSyncExternalStore(subscribeAiSettings, getAiSettings, getAiSettings);
