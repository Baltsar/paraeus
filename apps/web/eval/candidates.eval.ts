import { writeFileSync } from "node:fs";
import { it } from "vitest";
import { missingCorpus, rankCandidates, readCorpus, requiredEnv } from "./curve";

// Writes the ranked candidates to tools/glossary/candidates.json, in the order a
// glossary is bought. It is a runner and not a script in tools, because the
// ranking is the curve's own and must never exist in two versions.
//
// GLOSSARY_CORPUS names a folder with notes/*.json.

const CORPUS_ENV = "GLOSSARY_CORPUS";

const CANDIDATES = new URL("../../../tools/glossary/candidates.json", import.meta.url);

const SHOWN = 10;

it("writes the candidates of the corpus", (context) => {
  const skipped = missingCorpus(CORPUS_ENV);
  if (skipped !== null) {
    console.log(skipped);
    return context.skip(skipped);
  }
  const candidates = rankCandidates(readCorpus(requiredEnv(CORPUS_ENV, "the folder with notes/")));
  // One candidate to a line, so that a change of the corpus shows as the
  // candidates it moved.
  const lines = candidates.map((candidate) => JSON.stringify(candidate));
  writeFileSync(CANDIDATES, `[\n${lines.join(",\n")}\n]\n`);

  console.log(`Candidates: ${candidates.length}`);
  for (const candidate of candidates.slice(0, SHOWN)) console.log(`  ${JSON.stringify(candidate)}`);
});
