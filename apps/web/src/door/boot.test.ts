import { describe, expect, it, vi } from "vitest";
import source from "../../public/boot.js?raw";
import { INVITE_KEY, INVITE_PARAM } from "../online/invite";
import { RUNNING_KEY } from "../state/demoSession";

type Stored = string | null | "throws";

type Booted = { boot: string | undefined; replaced: unknown[][] };

// Runs boot.js against a stand-in for the page, the way sw.test.ts runs the
// worker: the script is a classic file in public/, not a module we can import.
const boot = ({ search, hash, stored, demo = null }: { search: string; hash: string; stored: Stored; demo?: Stored }): Booted => {
  const replaceState = vi.fn();
  const localStorage = {
    getItem: (key: string): string | null => {
      if (stored === "throws") throw new Error("storage is blocked");
      return key === INVITE_KEY ? stored : null;
    },
  };
  const window = {
    location: { search, hash, pathname: "/" },
    history: { replaceState },
    get localStorage() {
      if (stored === "throws") throw new Error("storage is blocked");
      return localStorage;
    },
    get sessionStorage() {
      if (demo === "throws") throw new Error("storage is blocked");
      return { getItem: (key: string): string | null => (key === RUNNING_KEY ? demo : null) };
    },
  };
  const attributes = new Map<string, string>();
  const document = {
    documentElement: {
      setAttribute: (name: string, value: string) => attributes.set(name, value),
    },
  };
  new Function("window", "document", source)(window, document);
  return { boot: attributes.get("data-boot"), replaced: replaceState.mock.calls };
};

describe("boot.js", () => {
  it("shows the door to a visitor with nothing", () => {
    expect(boot({ search: "", hash: "", stored: null })).toEqual({ boot: "door", replaced: [] });
  });

  it("boots the app for an invite in the address", () => {
    expect(boot({ search: `?${INVITE_PARAM}=abc`, hash: "", stored: null }).boot).toBe("app");
  });

  it("boots the app for a stored invite, on any route, and keeps the route", () => {
    expect(boot({ search: "", hash: "#/kropp/hip-left", stored: "tok" })).toEqual({ boot: "app", replaced: [] });
  });

  it("boots the app for the demo without an invite", () => {
    expect(boot({ search: "", hash: "#/demo", stored: null }).boot).toBe("app");
  });

  it("gives the door for another app route without an invite, and clears it", () => {
    expect(boot({ search: "", hash: "#/klistra-in", stored: null })).toEqual({
      boot: "door",
      replaced: [[null, "", "/"]],
    });
  });

  it("boots the app on a reload inside the demo, and keeps the route", () => {
    expect(boot({ search: "", hash: "#/fragor", stored: null, demo: "1" })).toEqual({ boot: "app", replaced: [] });
    expect(boot({ search: "", hash: "#/kropp/hip-left", stored: null, demo: "1" }).boot).toBe("app");
  });

  it("gives the door at the start page even with a demo open in the tab", () => {
    expect(boot({ search: "", hash: "", stored: null, demo: "1" }).boot).toBe("door");
    expect(boot({ search: "", hash: "#/", stored: null, demo: "1" }).boot).toBe("door");
    expect(boot({ search: "", hash: "#s6", stored: null, demo: "1" }).boot).toBe("door");
  });

  it("gives the door for an app route when the tab's memory is blocked", () => {
    expect(() => boot({ search: "", hash: "#/fragor", stored: null, demo: "throws" })).not.toThrow();
    expect(boot({ search: "", hash: "#/fragor", stored: null, demo: "throws" }).boot).toBe("door");
  });

  it("clears the home route too", () => {
    expect(boot({ search: "", hash: "#/", stored: null }).replaced).toHaveLength(1);
  });

  it("keeps an anchor on the door, which is not a route", () => {
    expect(boot({ search: "", hash: "#s6", stored: null })).toEqual({ boot: "door", replaced: [] });
  });

  it("treats an empty stored invite as none", () => {
    expect(boot({ search: "", hash: "", stored: "" }).boot).toBe("door");
  });

  it("gives the door, without throwing, when storage is blocked", () => {
    expect(() => boot({ search: "", hash: "", stored: "throws" })).not.toThrow();
    expect(boot({ search: "", hash: "", stored: "throws" }).boot).toBe("door");
  });
});
