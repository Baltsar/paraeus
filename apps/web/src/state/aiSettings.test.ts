import { describe, expect, it } from "vitest";
import { EMPTY_SETTINGS, type AiSettings, type SettingsStore } from "../storage/settingsStore";
import { createAiSettings } from "./aiSettings";

const memoryStore = (failWrites = false): SettingsStore & { saved: () => AiSettings } => {
  let saved: AiSettings = EMPTY_SETTINGS;
  return {
    read: async () => saved,
    write: async (settings) => {
      if (failWrites) {
        throw new Error("QuotaExceededError");
      }
      saved = settings;
    },
    clear: async () => {
      saved = EMPTY_SETTINGS;
    },
    close: () => undefined,
    saved: () => saved,
  };
};

describe("aiSettings", () => {
  it("each provider keeps its own key", async () => {
    const store = memoryStore();
    const settings = createAiSettings(async () => store);
    await settings.load();
    expect(await settings.setKey("berget", "a")).toBe(true);
    expect(await settings.setKey("mistral", "b")).toBe(true);
    expect(settings.get().keys).toEqual({ berget: "a", mistral: "b" });
    expect(store.saved().keys).toEqual({ berget: "a", mistral: "b" });
  });

  it("a failed write keeps the old value and returns false", async () => {
    const settings = createAiSettings(async () => memoryStore(true));
    await settings.load();
    const before = settings.get();
    expect(await settings.setKey("berget", "a")).toBe(false);
    expect(settings.get()).toBe(before);
  });

  it("choosing a route and removing a key tell every listener", async () => {
    const settings = createAiSettings(async () => memoryStore());
    await settings.load();
    let calls = 0;
    const stop = settings.subscribe(() => {
      calls += 1;
    });
    await settings.chooseRoute({ kind: "own", provider: "berget" });
    await settings.setKey("berget", "a");
    await settings.removeKey("berget");
    stop();
    expect(calls).toBe(3);
    expect(settings.get()).toEqual({ route: { kind: "own", provider: "berget" }, keys: {} });
  });

  it("load reads the database again, so a key removed in another tab is gone", async () => {
    const store = memoryStore();
    const settings = createAiSettings(async () => store);
    await settings.load();
    await settings.setKey("berget", "a");
    await store.clear();
    await settings.load();
    expect(settings.get()).toEqual(EMPTY_SETTINGS);
  });

  it("clear empties memory and the database", async () => {
    const store = memoryStore();
    const settings = createAiSettings(async () => store);
    await settings.load();
    await settings.setKey("berget", "a");
    await settings.clear();
    expect(settings.get()).toEqual(EMPTY_SETTINGS);
    expect(store.saved()).toEqual(EMPTY_SETTINGS);
  });

  it("without a database every write says it failed", async () => {
    const settings = createAiSettings(async () => {
      throw new Error("no IndexedDB");
    });
    await settings.load();
    expect(settings.get()).toEqual(EMPTY_SETTINGS);
    expect(await settings.setKey("berget", "a")).toBe(false);
  });

  it("clear without a database succeeds, since this tab stored nothing", async () => {
    const settings = createAiSettings(async () => {
      throw new Error("no IndexedDB");
    });
    await settings.load();
    await expect(settings.clear()).resolves.toBeUndefined();
    expect(settings.get()).toEqual(EMPTY_SETTINGS);
  });

  it("a database that failed to open once is tried again on the next write", async () => {
    const store = memoryStore();
    let opens = 0;
    const settings = createAiSettings(async () => {
      opens += 1;
      if (opens === 1) throw new Error("busy");
      return store;
    });
    await settings.load();
    expect(await settings.setKey("berget", "a")).toBe(true);
    expect(store.saved().keys).toEqual({ berget: "a" });
  });
});
