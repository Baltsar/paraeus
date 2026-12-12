import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { main, recheck } from "./recheck.mjs";

const TB = {
  kind: "termbank",
  id: "100",
  title: "Socialstyrelsens termbank: remiss",
  version: "4.3.6",
  url: "https://www.socialstyrelsen.se/statistik-och-data/oppna-data/termbanken/",
  checkedAt: "2026-12-09",
};
const LAW = {
  kind: "law",
  id: "sfs-2017-30",
  title: "Hälso- och sjukvårdslag (2017:30) 9 kap. 1 §",
  version: "t.o.m. SFS 2026:1990",
  url: "https://www.riksdagen.se/",
  checkedAt: "2026-12-09",
};

const entry = (term, sources, status = "source_checked") => ({ term, status, sources, checkedBy: "grundare" });

const OLD = {
  release: "4.3.6",
  terms: [
    { id: "100", term: "remiss", definition: "vårdbegäran från hälso- och sjukvårdspersonal" },
    { id: "200", term: "frikort", definition: "rätt att kostnadsfritt erhålla läkemedel" },
  ],
};

describe("recheck", () => {
  it("recheck marks a termbank source whose definition changed", () => {
    const NEW = { release: "4.4.0", terms: [{ ...OLD.terms[0], definition: "begäran om vård" }, OLD.terms[1]] };
    const result = recheck([entry("remiss", [TB])], [OLD, NEW], "2026-12-10");
    assert.deepEqual(result.ledger, [{ ...entry("remiss", [TB]), status: "needs_recheck", recheckReason: 'termbanken ändrade "remiss" i 4.4.0' }]);
    assert.deepEqual(result.changes, [{ term: "remiss", reason: 'termbanken ändrade "remiss" i 4.4.0' }]);
  });

  it("recheck marks a termbank source whose term changed, whatever order the snapshots come in", () => {
    const NEW = { release: "4.10.0", terms: [{ ...OLD.terms[0], term: "remissen" }, OLD.terms[1]] };
    const result = recheck([entry("remiss", [TB], "clinician_reviewed")], [NEW, OLD], "2026-12-10");
    assert.equal(result.ledger[0].status, "needs_recheck");
    assert.equal(result.ledger[0].recheckReason, 'termbanken ändrade "remiss" i 4.10.0');
  });

  it("recheck marks a removed termbank id", () => {
    const NEW = { release: "4.4.0", terms: [OLD.terms[1]] };
    const result = recheck([entry("remiss", [TB])], [OLD, NEW], "2026-12-10");
    assert.equal(result.ledger[0].status, "needs_recheck");
    assert.deepEqual(result.changes, [{ term: "remiss", reason: 'termbanken tog bort "remiss" i 4.4.0' }]);
  });

  it("recheck marks a law source older than a year", () => {
    const old = { ...LAW, checkedAt: "2025-12-08" };
    const result = recheck([entry("vårdgaranti", [old])], [OLD], "2026-12-09");
    assert.deepEqual(result.changes, [{ term: "vårdgaranti", reason: `${LAW.title} kontrollerades senast 2025-12-08` }]);
    assert.equal(result.ledger[0].status, "needs_recheck");
    // Exactly a year (365 days) is not yet more than a year.
    const edge = recheck([entry("vårdgaranti", [{ ...LAW, checkedAt: "2025-12-09" }])], [OLD], "2026-12-09");
    assert.deepEqual(edge.changes, []);
    const page = { ...LAW, kind: "agency-page", title: "Försäkringskassan: Intyg för sjukpenning", checkedAt: "2024-01-01" };
    assert.deepEqual(recheck([entry("läkarintyg", [page])], [OLD], "2026-12-09").changes, [
      { term: "läkarintyg", reason: "Försäkringskassan: Intyg för sjukpenning kontrollerades senast 2024-01-01" },
    ]);
  });

  it("recheck joins every reason of one entry into one change", () => {
    const NEW = { release: "4.4.0", terms: [OLD.terms[1]] };
    const result = recheck([entry("remiss", [TB, { ...LAW, checkedAt: "2020-01-01" }])], [OLD, NEW], "2026-12-09");
    const reason = `termbanken tog bort "remiss" i 4.4.0; ${LAW.title} kontrollerades senast 2020-01-01`;
    assert.deepEqual(result.changes, [{ term: "remiss", reason }]);
    assert.equal(result.ledger[0].recheckReason, reason);
  });

  it("recheck leaves ai_draft entries alone", () => {
    const NEW = { release: "4.4.0", terms: [] };
    const ledger = [entry("remiss", [{ ...TB }], "ai_draft"), entry("vårdgaranti", [{ ...LAW, checkedAt: "2020-01-01" }], "needs_recheck"), { term: "kl", status: "wrong", sources: [], checkedBy: "läkare" }];
    const result = recheck(ledger, [OLD, NEW], "2026-12-09");
    assert.deepEqual(result.ledger, ledger);
    assert.deepEqual(result.changes, []);
  });

  it("recheck ignores proposed sources", () => {
    const NEW = { release: "4.4.0", terms: [] };
    const proposed = [{ ...TB, checkedAt: null }, { ...LAW, checkedAt: null }];
    const ledger = [entry("remiss", proposed), entry("frikort", [{ ...TB, id: "200", checkedAt: null }, { ...LAW, checkedAt: "2026-11-01" }])];
    const result = recheck(ledger, [OLD, NEW], "2026-12-09");
    assert.deepEqual(result.ledger, ledger);
    assert.deepEqual(result.changes, []);
  });

  it("recheck changes nothing when nothing changed", () => {
    const NEW = { release: "4.4.0", terms: OLD.terms };
    const ledger = [entry("remiss", [TB]), entry("vårdgaranti", [LAW])];
    const result = recheck(ledger, [OLD, NEW], "2026-12-09");
    assert.deepEqual(result.ledger, ledger);
    assert.deepEqual(result.changes, []);
    // A source checked against a release no snapshot holds cannot be compared, so it stays.
    assert.deepEqual(recheck([entry("remiss", [{ ...TB, version: "4.2.0" }])], [OLD, NEW], "2026-12-09").changes, []);
  });
});

describe("main", () => {
  const setUp = async (ledger) => {
    const dir = await mkdtemp(join(tmpdir(), "recheck-"));
    const packs = join(dir, "packs");
    const snapshots = join(dir, "termbank");
    await mkdir(packs);
    await mkdir(snapshots);
    await writeFile(join(packs, "care-sv.ledger.json"), `${JSON.stringify(ledger, null, 2)}\n`);
    await writeFile(join(packs, "health-sv.ledger.json"), "[]\n");
    await writeFile(join(snapshots, "4.3.6.json"), `${JSON.stringify(OLD)}\n`);
    return { packs, snapshots };
  };

  it("writes the ledgers that changed and prints one line per change", async () => {
    const { packs, snapshots } = await setUp([entry("vårdgaranti", [{ ...LAW, checkedAt: "2020-01-01" }]), entry("remiss", [TB])]);
    const lines = await main(["--packs", packs, "--snapshots", snapshots, "--today", "2026-12-09"]);
    assert.deepEqual(lines, [`care-sv: vårdgaranti: ${LAW.title} kontrollerades senast 2020-01-01`]);
    const written = JSON.parse(await readFile(join(packs, "care-sv.ledger.json"), "utf8"));
    assert.equal(written[0].status, "needs_recheck");
    assert.equal(written[1].status, "source_checked");
    assert.equal(await readFile(join(packs, "health-sv.ledger.json"), "utf8"), "[]\n");
  });

  it("writes nothing with --dry-run", async () => {
    const ledger = [entry("vårdgaranti", [{ ...LAW, checkedAt: "2020-01-01" }])];
    const { packs, snapshots } = await setUp(ledger);
    const lines = await main(["--packs", packs, "--snapshots", snapshots, "--today", "2026-12-09", "--dry-run"]);
    assert.equal(lines.length, 1);
    assert.equal(await readFile(join(packs, "care-sv.ledger.json"), "utf8"), `${JSON.stringify(ledger, null, 2)}\n`);
  });

  it("finds nothing to recheck in the real ledgers tonight", async () => {
    assert.deepEqual(await main(["--today", "2026-12-09", "--dry-run"]), []);
  });
});
