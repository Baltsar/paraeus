import { describe, expect, it } from "vitest";
import { routeGeometry } from "./routeGeometry";

describe("routeGeometry", () => {
  it.each([
    { size: "mini" as const, via: false },
    { size: "full" as const, via: true },
  ])("the arch's stroke starts on the text edge ($size)", ({ size, via }) => {
    expect(routeGeometry(326, size, via).arch.startsWith("M0.75 ")).toBe(true);
  });

  it.each([
    { width: 326, size: "mini" as const },
    { width: 326, size: "full" as const },
    { width: 358, size: "full" as const },
  ])("the end mark's stroke ends on the right text edge ($width, $size)", ({ width, size }) => {
    const { end } = routeGeometry(width, size, false);
    expect(end.cx + end.r + 0.75).toBe(width);
  });

  it("a direct route is a double thread and has no server", () => {
    const route = routeGeometry(326, "full", false);
    expect(route.threads).toEqual(["M14.75 42 V12 H318.25", "M18.75 42 V16 H318.25"]);
    expect(route.server).toBeNull();
    expect(route.mid).toBe(167.5);
  });

  it("a route via the server is one thread through a centred square", () => {
    const route = routeGeometry(326, "mini", true);
    expect(route.threads).toEqual(["M16.75 28 V10 H313.25"]);
    expect(route.server?.x === undefined ? null : route.server.x + 7).toBe(route.mid);
  });

  it("is drawn as tall as the sketch", () => {
    expect(routeGeometry(326, "mini", false).height).toBe(54);
    expect(routeGeometry(358, "full", false).height).toBe(84);
  });
});
