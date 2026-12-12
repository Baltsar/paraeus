import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { openFolderStore } from "./folderStore";
import { EMPTY_SETTINGS, openSettingsStore, type AiSettings } from "./settingsStore";
import { toZip } from "./zip";

let counter = 0;
const newName = (): string => {
  counter += 1;
  return `paraeus-settings-test-${counter}`;
};

const OWN: AiSettings = { route: { kind: "own", provider: "berget" }, keys: { berget: "k-1" } };

describe("settingsStore", () => {
  it("starts empty", async () => {
    const store = await openSettingsStore(newName());
    expect(await store.read()).toEqual(EMPTY_SETTINGS);
    store.close();
  });

  it("settings survive a reopen", async () => {
    const name = newName();
    const first = await openSettingsStore(name);
    await first.write(OWN);
    first.close();
    const second = await openSettingsStore(name);
    expect(await second.read()).toEqual(OWN);
    second.close();
  });

  it("keeps a key for every service in the table", async () => {
    const name = newName();
    const all: AiSettings = {
      route: { kind: "own", provider: "anthropic" },
      keys: { berget: "k-1", mistral: "k-2", openai: "sk-3", anthropic: "sk-ant-4" },
    };
    const first = await openSettingsStore(name);
    await first.write(all);
    first.close();
    const second = await openSettingsStore(name);
    expect(await second.read()).toEqual(all);
    second.close();
  });

  it("clear empties the settings and leaves the record database alone", async () => {
    const folderName = newName();
    const folder = await openFolderStore(folderName);
    const files = new Map([["journal/a.md", new TextEncoder().encode("# Anteckning")]]);
    await folder.replaceAll(files);
    const settings = await openSettingsStore(newName());
    await settings.write(OWN);

    await settings.clear();

    expect(await settings.read()).toEqual(EMPTY_SETTINGS);
    expect(await folder.readAll()).toEqual(files);
    settings.close();
    folder.close();
  });

  it("the zip export never carries the key", async () => {
    const folder = await openFolderStore(newName());
    await folder.replaceAll(new Map([["journal/a.md", new TextEncoder().encode("# Anteckning")]]));
    const settings = await openSettingsStore(newName());
    await settings.write({ route: { kind: "own", provider: "berget" }, keys: { berget: "sk-hemlig-nyckel-4f2a" } });

    const zip = new TextDecoder().decode(toZip(await folder.readAll()));

    expect(zip).not.toContain("sk-hemlig-nyckel-4f2a");
    settings.close();
    folder.close();
  });

  it("reads a damaged record as empty", async () => {
    const name = newName();
    const store = await openSettingsStore(name);
    store.close();
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open(name);
      request.onsuccess = () => {
        const database = request.result;
        const transaction = database.transaction("settings", "readwrite");
        transaction.objectStore("settings").put({ route: "nonsense", keys: { berget: 5 } }, "settings");
        transaction.oncomplete = () => {
          database.close();
          resolve();
        };
        transaction.onerror = () => reject(transaction.error);
      };
      request.onerror = () => reject(request.error);
    });
    const reopened = await openSettingsStore(name);
    expect(await reopened.read()).toEqual(EMPTY_SETTINGS);
    reopened.close();
  });
});
