import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { stripBlocks } from "./blocks";

const SAMPLE = "a<!-- door -->D<!-- /door -->b<!-- no-door -->N<!-- /no-door -->c";

const indexHtml = (): string => readFileSync(new URL("../../index.html", import.meta.url), "utf8");

describe("stripBlocks", () => {
  it("keeps the door and drops the rest in the online build", () => {
    expect(stripBlocks(SAMPLE, "online")).toBe("aDbc");
  });

  it("drops the door in the normal and local builds", () => {
    expect(stripBlocks(SAMPLE, "normal")).toBe("abNc");
    expect(stripBlocks(SAMPLE, "local")).toBe("abNc");
  });

  it("refuses a marker without its pair", () => {
    expect(() => stripBlocks("<!-- door -->x", "online")).toThrow();
  });

  it("leaves the normal build's index.html as it was, without the door", () => {
    const html = stripBlocks(indexHtml(), "normal");
    expect(html).not.toContain('id="door"');
    expect(html).toContain("<title>Paraeus</title>");
    expect(html).toContain('<div id="root"></div>');
  });

  it("gives the online build boot.js in its head and one h1", () => {
    const html = stripBlocks(indexHtml(), "online");
    const head = html.slice(0, html.indexOf("</head>"));
    expect(head).toContain('<script src="/boot.js"></script>');
    expect(html.split("<h1").length - 1).toBe(1);
  });
});
