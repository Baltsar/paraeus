/**
 * The made-up record is opened for a visit, and a visit is the tab. A reload,
 * or a phone that drops the tab while another app is in front, starts the page
 * again, so that the demo is on and the questions chosen in it are kept with
 * the tab. Nothing here is a person's own record, and all of it goes with the tab.
 */
import { EMPTY_QUESTIONS, type SavedQuestions } from "../storage/questionsStore";

// boot.js reads this key too, before the app is there, to tell a reload inside the demo from a visit to the door.
export const RUNNING_KEY = "paraeus.demo";
const QUESTIONS_KEY = "paraeus.demo.questions";

// Reading window.sessionStorage can itself throw (blocked site data), so it is guarded here.
export const tabStorage = (): Storage | null => {
  try {
    return window.sessionStorage ?? null;
  } catch {
    return null;
  }
};

export const demoIsRunning = (storage: Storage | null = tabStorage()): boolean => {
  try {
    return storage?.getItem(RUNNING_KEY) === "1";
  } catch {
    return false;
  }
};

export const markDemo = (on: boolean, storage: Storage | null = tabStorage()): void => {
  try {
    if (on) storage?.setItem(RUNNING_KEY, "1");
    else storage?.removeItem(RUNNING_KEY);
  } catch {
    // A tab that keeps nothing still shows the demo; it only starts over on a reload.
  }
};

const stringsIn = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];

export const readDemoQuestions = (storage: Storage | null = tabStorage()): SavedQuestions => {
  try {
    const parsed: unknown = JSON.parse(storage?.getItem(QUESTIONS_KEY) ?? "null");
    if (typeof parsed !== "object" || parsed === null) return EMPTY_QUESTIONS;
    const { chosen, own } = parsed as { chosen?: unknown; own?: unknown };
    return { chosen: stringsIn(chosen), own: stringsIn(own) };
  } catch {
    return EMPTY_QUESTIONS;
  }
};

export const writeDemoQuestions = (saved: SavedQuestions, storage: Storage | null = tabStorage()): void => {
  try {
    storage?.setItem(QUESTIONS_KEY, JSON.stringify(saved));
  } catch {
    // The list still stands in memory for as long as the page does.
  }
};
