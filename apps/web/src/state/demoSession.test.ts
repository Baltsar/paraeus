import { describe, expect, it } from "vitest";
import { demoIsRunning, markDemo, readDemoQuestions, writeDemoQuestions } from "./demoSession";

const memoryStorage = (): Storage => {
  const held = new Map<string, string>();
  return {
    get length() {
      return held.size;
    },
    clear: () => held.clear(),
    getItem: (key) => held.get(key) ?? null,
    key: (index) => [...held.keys()][index] ?? null,
    removeItem: (key) => void held.delete(key),
    setItem: (key, value) => void held.set(key, value),
  };
};

const blockedStorage = (): Storage => ({
  ...memoryStorage(),
  getItem: () => {
    throw new Error("blocked");
  },
  setItem: () => {
    throw new Error("blocked");
  },
  removeItem: () => {
    throw new Error("blocked");
  },
});

describe("the demo kept with the tab", () => {
  it("is on after it is marked and off after it is left", () => {
    const tab = memoryStorage();
    expect(demoIsRunning(tab)).toBe(false);
    markDemo(true, tab);
    expect(demoIsRunning(tab)).toBe(true);
    markDemo(false, tab);
    expect(demoIsRunning(tab)).toBe(false);
  });

  it("keeps the questions after the demo is left, for the next look in the same tab", () => {
    const tab = memoryStorage();
    markDemo(true, tab);
    writeDemoQuestions({ chosen: ["0123456789abcdef:2"], own: ["Vad händer nu?"] }, tab);
    markDemo(false, tab);
    expect(readDemoQuestions(tab)).toEqual({ chosen: ["0123456789abcdef:2"], own: ["Vad händer nu?"] });
  });

  it("reads nothing from a tab that holds something else", () => {
    const tab = memoryStorage();
    expect(readDemoQuestions(tab)).toEqual({ chosen: [], own: [] });
    tab.setItem("paraeus.demo.questions", "not json");
    expect(readDemoQuestions(tab)).toEqual({ chosen: [], own: [] });
    tab.setItem("paraeus.demo.questions", JSON.stringify({ chosen: [1, "a"], own: "x" }));
    expect(readDemoQuestions(tab)).toEqual({ chosen: ["a"], own: [] });
  });

  it("works without a tab store, and with one that refuses", () => {
    for (const tab of [null, blockedStorage()]) {
      expect(() => markDemo(true, tab)).not.toThrow();
      expect(demoIsRunning(tab)).toBe(false);
      expect(() => writeDemoQuestions({ chosen: ["a"], own: [] }, tab)).not.toThrow();
      expect(readDemoQuestions(tab)).toEqual({ chosen: [], own: [] });
    }
  });
});
