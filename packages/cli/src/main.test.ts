import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { main } from "./main";

const fixturePath = (name: string): string =>
  fileURLToPath(new URL(`../../core/test/fixtures/${name}`, import.meta.url));

const victorPath = fixturePath("victor.json");
const hishamPath = fixturePath("hisham.json");

const workspace = mkdtempSync(join(tmpdir(), "paraeus-cli-"));

afterAll(() => {
  rmSync(workspace, { recursive: true, force: true });
});

type Capture = { out: string[]; err: string[]; io: { out: (line: string) => void; err: (line: string) => void } };

const capture = (): Capture => {
  const out: string[] = [];
  const err: string[] = [];
  return { out, err, io: { out: (line) => out.push(line), err: (line) => err.push(line) } };
};

describe("main", () => {
  it("imports both exports into a new folder", () => {
    const target = join(workspace, "ut");
    const { out, err, io } = capture();

    expect(
      main(["import", "--from", "victor", victorPath, "--from", "hisham", hishamPath, "--to", target], io),
    ).toBe(0);

    expect(err).toEqual([]);
    expect(out).toHaveLength(1);
    expect(out[0]?.startsWith("4 anteckningar")).toBe(true);

    expect(existsSync(join(target, "paraeus.json"))).toBe(true);
    expect(readFileSync(join(target, "källor", "victor.json")).equals(readFileSync(victorPath))).toBe(true);
    expect(readFileSync(join(target, "källor", "hisham.json")).equals(readFileSync(hishamPath))).toBe(true);
  });

  it("refuses a target that already has content", () => {
    const target = join(workspace, "befintlig");
    expect(main(["import", "--from", "victor", victorPath, "--to", target], capture().io)).toBe(0);

    const second = capture();
    expect(main(["import", "--from", "victor", victorPath, "--to", target], second.io)).toBe(1);
    expect(second.out).toEqual([]);
    expect(second.err).toHaveLength(1);
    expect(second.err[0]).toContain("Mappen finns redan och är inte tom");
  });

  it("prefixes a second input that has the same file name", () => {
    const target = join(workspace, "dubblett");
    expect(
      main(["import", "--from", "victor", victorPath, "--from", "victor", victorPath, "--to", target], capture().io),
    ).toBe(0);
    expect(existsSync(join(target, "källor", "victor.json"))).toBe(true);
    expect(existsSync(join(target, "källor", "2-victor.json"))).toBe(true);
  });

  it("rejects an unknown connector", () => {
    const { err, io } = capture();
    expect(main(["import", "--from", "pdf", victorPath, "--to", join(workspace, "pdf")], io)).toBe(1);
    expect(err).toHaveLength(1);
  });

  it("rejects a file that does not look like the connector it claims", () => {
    const asVictor = capture();
    expect(
      main(["import", "--from", "victor", hishamPath, "--to", join(workspace, "fel-victor")], asVictor.io),
    ).toBe(1);
    expect(asVictor.out).toEqual([]);
    expect(asVictor.err).toEqual([`Filen ser inte ut som en victor-export: ${hishamPath}`]);

    const asHisham = capture();
    expect(
      main(["import", "--from", "hisham", victorPath, "--to", join(workspace, "fel-hisham")], asHisham.io),
    ).toBe(1);
    expect(asHisham.err).toEqual([`Filen ser inte ut som en hisham-export: ${victorPath}`]);
  });

  it("rejects a missing --to", () => {
    const { err, io } = capture();
    expect(main(["import", "--from", "victor", victorPath], io)).toBe(1);
    expect(err).toHaveLength(1);
  });

  it("rejects a file that does not exist", () => {
    const { err, io } = capture();
    expect(
      main(
        ["import", "--from", "victor", join(workspace, "finns-inte.json"), "--to", join(workspace, "saknas")],
        io,
      ),
    ).toBe(1);
    expect(err).toHaveLength(1);
  });

  it("rejects an unknown command", () => {
    const { err, io } = capture();
    expect(main(["merge"], io)).toBe(1);
    expect(err).toHaveLength(1);
  });

  it("fills an existing empty folder and leaves no staging folder behind", () => {
    const parent = mkdtempSync(join(workspace, "empty-"));
    const target = join(parent, "ut");
    mkdirSync(target);
    const lines: string[] = [];
    const code = main(["import", "--from", "victor", victorPath, "--to", target], { out: (l) => lines.push(l), err: (l) => lines.push(l) });
    expect(code).toBe(0);
    expect(existsSync(join(target, "paraeus.json"))).toBe(true);
    expect(readdirSync(parent)).toEqual(["ut"]);
  });
});
