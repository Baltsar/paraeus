import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { careSv } from "./care-sv";
import { healthSv } from "./health-sv";
import { shortFormsSv } from "./short-forms-sv";
import versions from "./versions.json" with { type: "json" };

const sha256 = (name: string): string =>
  createHash("sha256").update(readFileSync(new URL(`./${name}`, import.meta.url))).digest("hex");

const recorded = versions as Record<string, { version: string; drafts: string; ledger: string }>;

describe("versions.json", () => {
  it("every pack's version and hashes match versions.json", () => {
    for (const pack of [healthSv, careSv, shortFormsSv]) {
      const entry = recorded[pack.id];
      expect(entry, pack.id).toBeDefined();
      expect(pack.version, pack.id).toBe(entry?.version);
      expect(sha256(`${pack.id}.drafts.ts`), `${pack.id} drafts`).toBe(entry?.drafts);
      expect(sha256(`${pack.id}.ledger.json`), `${pack.id} ledger`).toBe(entry?.ledger);
    }
  });

  it("gives every version three numbers", () => {
    for (const [id, entry] of Object.entries(recorded)) expect(entry.version, id).toMatch(/^\d+\.\d+\.\d+$/);
  });
});
