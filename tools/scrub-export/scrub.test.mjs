// Tests for the step-0 scrubber. Every note here is made up.
import { test } from "node:test";
import assert from "node:assert/strict";
import { scrubChars, scrubText, scrubValue, summarize } from "./scrub.mjs";

test("letters become x or X, digits become 0, punctuation and spacing stay", () => {
  assert.equal(scrubChars("Rtg vä höft 2024-05."), "Xxx xx xxxx 0000-00.");
  assert.equal(scrubChars("p.g.a. smärta, ca 8 m"), "x.x.x. xxxxxx, xx 0 x");
});

test("a personal identity number keeps only its shape", () => {
  assert.equal(scrubChars("19121212-1212"), "00000000-0000");
});

test("Swedish letters are scrubbed like any other letter", () => {
  assert.equal(scrubChars("Åsa Öberg"), "Xxx Xxxxx");
});

test("a whitelisted heading at the start of a body line is kept, its content is not", () => {
  assert.equal(scrubText("Anamnes: 78-årig kvinna", true), "Anamnes: 00-xxxx xxxxxx");
  assert.equal(scrubText("## Bedömning\nTrolig artros.", true), "## Bedömning\nXxxxxx xxxxxx.");
});

test("a heading word that only starts a longer word is scrubbed", () => {
  assert.equal(scrubText("Statusförändring noterad", true), "Xxxxxxxxxxxxxxxx xxxxxxx");
});

test("headings are not kept outside body fields", () => {
  assert.equal(scrubValue("Status", "title"), "Xxxxxx");
  assert.equal(scrubValue("Anamnes: text", "author"), "Xxxxxxx: xxxx");
});

test("VictorStaflin export shape keeps keys and array length", () => {
  const input = [
    { title: "Besöksanteckning", date: "2025-03-12", author: "Eva Lind, läkare", body: "Kontaktorsak: Smärta.\nStatus: Opåverkad." },
    { title: "Telefonkontakt", date: "2025-04-01", author: "Sjuksköterska", body: "" },
  ];
  const out = scrubValue(input, "");
  assert.equal(out.length, 2);
  assert.deepEqual(Object.keys(out[0]), ["title", "date", "author", "body"]);
  assert.equal(out[0].date, "0000-00-00");
  assert.equal(out[0].body, "Kontaktorsak: Xxxxxx.\nStatus: Xxxxxxxxx.");
  assert.equal(out[1].body, "");
});

test("hisham-stack export shape keeps keys, numbers become 0", () => {
  const input = [
    { date: "2025-03-12", record_type: "Besök", author: "Eva Lind", facility: "Vårdcentral Lund", record_id: "a1b2", content_md: "**Aktuellt**\nMår bättre.", pages: 3 },
  ];
  const out = scrubValue(input, "");
  assert.deepEqual(Object.keys(out[0]), ["date", "record_type", "author", "facility", "record_id", "content_md", "pages"]);
  assert.equal(out[0].facility, "Xxxxxxxxxxx Xxxx");
  assert.equal(out[0].content_md, "**Aktuellt**\nXxx xxxxxx.");
  assert.equal(out[0].pages, 0);
});

test("summary counts notes, fields and heading hits without any text", () => {
  const input = [
    { title: "A", body: "Anamnes: x\nStatus: y" },
    { title: "B", body: "Anamnes: z" },
  ];
  const s = summarize([input]);
  assert.equal(s.notes, 2);
  assert.deepEqual(s.fields, { title: 2, body: 2 });
  assert.deepEqual(s.headings, { Anamnes: 2, Status: 1 });
});
