import { test } from "node:test";
import assert from "node:assert/strict";
import { checkText, FILES, RULES } from "./check.mjs";

const rules = (file, text) => checkText(file, text).map((finding) => finding.rule);

test('flags "blir öppen källkod" now that the code is public', () => {
  const found = checkText("x.html", "Koden blir öppen källkod.");
  assert.equal(found.length, 1);
  assert.equal(found[0].rule, "open-source");
  assert.equal(found[0].file, "x.html");
  assert.equal(found[0].line, 1);
  assert.equal(found[0].text, "Koden blir öppen källkod.");
});

test("flags a licence said to be undecided", () => {
  assert.deepEqual(rules("x", "Koden: licensen är inte bestämd än."), ["open-source"]);
  assert.deepEqual(rules("x", "Code: the licence is not decided yet."), ["open-source"]);
  assert.deepEqual(rules("x", "The code will become open source."), ["open-source"]);
});

test('allows "Paraeus är öppen källkod"', () => {
  assert.deepEqual(checkText("x", "Paraeus är öppen källkod."), []);
  assert.deepEqual(checkText("x", "<dt>Är Paraeus öppen källkod?</dt>"), []);
});

test("allows a negated anonym", () => {
  assert.deepEqual(checkText("x", "Det här är inte anonymt."), []);
  assert.deepEqual(rules("x", "Helt anonymt."), ["anonym"]);
  assert.deepEqual(checkText("x", "This is not anonymous."), []);
});

test("allows krypterat only on the route", () => {
  assert.deepEqual(
    checkText("x", '  route: { device: "Din webbläsare", encrypted: "krypterat", server: "Paraeus", serverPlace: "Vercel" },'),
    [],
  );
  assert.deepEqual(rules("x", "All din data är krypterad."), ["krypter"]);
  assert.deepEqual(checkText("x", "Den är inte krypterad, så spara den där bara du kommer åt den."), []);
});

test("allows the known säker lines", () => {
  assert.deepEqual(checkText("x", "Vården är inte säker här än. Det är inte ett besked."), []);
  assert.deepEqual(checkText("x", "Är du säker? Det går inte att ångra."), []);
  assert.deepEqual(rules("x", "Paraeus är säkert."), ["saker"]);
  assert.deepEqual(checkText("x", "Spara en säkerhetskopia."), []);
});

test("flags alla ord and helt privat", () => {
  assert.deepEqual(rules("x", "Alla ord förklaras."), ["alla-ord"]);
  assert.deepEqual(rules("x", "Helt privat."), ["helt-privat"]);
});

test("allows granskad only in its forms", () => {
  assert.deepEqual(checkText("x", "inte granskad"), []);
  assert.deepEqual(checkText("x", 'granskad av ${role}'), []);
  assert.deepEqual(checkText("x", "Ordlista, granskad av vårdpersonal"), []);
  assert.deepEqual(checkText("x", "Ordlista, inte granskad"), []);
  assert.deepEqual(rules("x", "Ordlistan är granskad."), ["granskad"]);
});

test("flags hundra procent but not a css width", () => {
  assert.deepEqual(rules("x", "Hundra procent privat."), ["hundra-procent"]);
  assert.deepEqual(checkText("x", ".op .fig img { width: 100%; height: 100%; display: block; }"), []);
});

test("numbers findings by line, one per line and rule", () => {
  const found = checkText("a.md", "Rad ett.\nAlla ord förklaras.\nRad tre.");
  assert.deepEqual(found, [{ file: "a.md", line: 2, rule: "alla-ord", text: "Alla ord förklaras." }]);
});

test("every rule has an id from the plan", () => {
  assert.deepEqual(
    RULES.map((rule) => rule.id).sort(),
    ["alla-ord", "anonym", "granskad", "helt-privat", "hundra-procent", "krypter", "open-source", "saker"],
  );
});

test("checks the public pages, the copy and the docs", () => {
  for (const file of [
    "apps/web/src/copy.ts",
    "apps/web/index.html",
    "apps/web/forsta-din-journal.html",
    "apps/web/english.html",
    "apps/web/public/llms.txt",
    "README.md",
    "CONTRIBUTING.md",
    "docs/vad-paraeus-ar.md",
  ]) {
    assert.ok(FILES.includes(file), file);
  }
  assert.ok(FILES.some((file) => file.startsWith("apps/web/src/door/")));
});
