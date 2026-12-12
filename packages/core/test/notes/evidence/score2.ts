import { readFileSync } from "node:fs";
import { importPasted, buildFolderData, unknownTerms, healthSv } from "REPO/packages/core/src/index";
import { noteParagraphs } from "REPO/apps/web/src/model/noteText";
type Note = { id: string; type: string; text: string; hardWords: string[]; places: string[]; questions: string[] };
const notes: Note[] = JSON.parse(readFileSync(process.argv[2]!, "utf8"));
const distinct = new Map<string, string>();
let hedged = 0, regionNotes = 0, qs = 0;
const explainedTerms = new Set<string>();
for (const n of notes) {
  const docs = importPasted(n.text, "x.txt");
  const d = buildFolderData(docs, [healthSv]);
  const by = new Map<string, typeof d.annotations>();
  for (const a of d.annotations) by.set(a.sentenceId, [...(by.get(a.sentenceId) ?? []), a]);
  const shown = docs.flatMap((doc) => noteParagraphs(doc, d.sentences, by, [healthSv])).flatMap((p) => p.segments).filter((s) => s.kind === "term").map((s) => s.text.toLowerCase());
  if (d.annotations.some((a) => a.kind === "hedge")) hedged++;
  if (d.annotations.some((a) => a.kind === "region")) regionNotes++;
  qs += d.questions.length;
  const unknown = new Set(unknownTerms(d.sentences, d.annotations).map((s) => s.toLowerCase()));
  for (const w of n.hardWords) {
    const k = w.toLowerCase();
    const toks = k.split(/[^\p{L}\d]+/u);
    const full = shown.includes(k);
    const part = !full && shown.some((t) => toks.includes(t));
    if (full) explainedTerms.add(k);
    const state = full ? "full" : part ? "part" : toks.some((t) => unknown.has(t)) ? "listed" : "silent";
    const prev = distinct.get(k);
    const rank = { full: 3, part: 2, listed: 1, silent: 0 } as Record<string, number>;
    if (prev === undefined || rank[state]! > rank[prev]!) distinct.set(k, state);
  }
}
const c: Record<string, number> = {};
for (const s of distinct.values()) c[s] = (c[s] ?? 0) + 1;
console.log("distinct", distinct.size, c, [...distinct].filter(([, s]) => s === "full" || s === "part"));
console.log("notes with hedge", hedged, "with any region", regionNotes, "questions", qs);
