import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { EMPTY_QUESTIONS, openQuestionsStore } from "./questionsStore";

// Writes a record as an older or broken version might have left it.
const putRaw = (dbName: string, value: unknown): Promise<void> =>
  new Promise((resolve, reject) => {
    const request = indexedDB.open(dbName, 1);
    request.onupgradeneeded = () => request.result.createObjectStore("questions");
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const database = request.result;
      const transaction = database.transaction("questions", "readwrite");
      transaction.objectStore("questions").put(value, "questions");
      transaction.oncomplete = () => {
        database.close();
        resolve();
      };
      transaction.onerror = () => reject(transaction.error);
    };
  });

describe("openQuestionsStore", () => {
  it("keeps chosen and own questions, and reads them back", async () => {
    const store = await openQuestionsStore("q-round-trip");
    await store.write({ chosen: ["0123456789abcdef:2"], own: ["Kan jag träna?"] });
    expect(await store.read()).toEqual({ chosen: ["0123456789abcdef:2"], own: ["Kan jag träna?"] });
    store.close();
  });

  it("reads nothing from a record of the wrong shape", async () => {
    await putRaw("q-wrong", "not a record");
    const store = await openQuestionsStore("q-wrong");
    expect(await store.read()).toEqual(EMPTY_QUESTIONS);
    store.close();
  });

  it("keeps the strings of a list and drops what is not one", async () => {
    await putRaw("q-mixed", { chosen: ["0123456789abcdef:2", 4, null], own: "Kan jag träna?" });
    const store = await openQuestionsStore("q-mixed");
    expect(await store.read()).toEqual({ chosen: ["0123456789abcdef:2"], own: [] });
    store.close();
  });

  it("is empty after clear", async () => {
    const store = await openQuestionsStore("q-clear");
    await store.write({ chosen: ["0123456789abcdef:2"], own: [] });
    await store.clear();
    expect(await store.read()).toEqual(EMPTY_QUESTIONS);
    store.close();
  });
});
