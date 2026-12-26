// Stops untrue claims in what people read: the app's copy, the public pages and
// the docs. Run by the tests (repo.test.mjs) and by hand:
//   node tools/claims/check.mjs [--root <dir>]
// A rule names a claim Paraeus cannot stand behind. A line is allowed when one
// of the rule's allowed patterns matches it, so honest negations and known
// labels pass.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(here, "../..");

export const RULES = [
  {
    id: "anonym",
    pattern: /anonym/i,
    allowed: [/\binte anonym/i, /\bnot anonymous/i, /not "anonymi[sz]ed"/i],
  },
  {
    id: "krypter",
    pattern: /krypter|encrypt/i,
    allowed: [/encrypted: "krypterat"/, /encrypted: "encrypted"/, /\binte krypter/i, /\bnot encrypted/i],
  },
  {
    // The code is public, so a line that still says it will be, or that the
    // licence is open, is the untrue claim now.
    id: "open-source",
    pattern: /\bblir öppen källkod|\bwill become open[ -]source|licensen är inte bestämd|licence is not decided/i,
    allowed: [],
  },
  {
    id: "granskad",
    pattern: /(?<![a-zåäö])granska[dt]|(?<![a-z])reviewed(?![a-z])/i,
    allowed: [
      /\binte granska[dt]/i,
      // A denial, like "inte granskad": the road ahead says no word is reviewed yet.
      /\binget ord är granskat\b/i,
      // The same denial on the door: nothing in the glossary is reviewed by care staff yet.
      /\binget är granskat\b/i,
      /\bnone is reviewed\b/i,
      /\bingen har granskat/i,
      /\bnot (yet )?reviewed/i,
      /granskad av \$\{role\}/,
      /reviewed by \$\{role\}/,
      /Ordlista, granskad av vårdpersonal/,
      /Glossary, reviewed by healthcare staff/,
      /"Ordlista, granskad"/,
      /"Glossary, reviewed"/,
      /\bom den är granskad/i,
      /\bwhether it is reviewed/i,
      /`reviewed/,
      // A plan under "Senare" on the door's road ahead, not a claim about today.
      /Förklaringar på arabiska och spanska, granskade av frivilliga\./,
    ],
  },
  {
    id: "saker",
    pattern: /(?<![a-zåäö])säkert?(?![a-zåäö])|(?<![a-z])(secure|safe)(?![a-z])/i,
    allowed: [/\binte säker/i, /Är du säker\?/i, /\bnot (secure|safe)(?![a-z])/i],
  },
  {
    id: "alla-ord",
    pattern: /(?<![a-zåäö])alla ord(en)?(?![a-zåäö])|\bevery word\b|\ball (the )?words\b/i,
    allowed: [/^\s*\/\/ Every word a person reads/, /\binte alla ord/i, /\bnot (every|all) (the )?words?\b/i],
  },
  {
    id: "helt-privat",
    pattern: /helt privat|\b(fully|completely|totally) private\b/i,
    allowed: [/\binte helt privat/i, /\bnot (fully|completely|totally) private\b/i],
  },
  {
    id: "hundra-procent",
    pattern:
      /hundra procent|100 ?% ?(säker|privat|anonym|korrekt|rätt|secure|private|safe|anonymous|accurate|correct)/i,
    allowed: [],
  },
];

const FIXED = [
  "apps/web/src/copy.ts",
  "apps/web/index.html",
  "apps/web/forsta-din-journal.html",
  "apps/web/english.html",
  "README.md",
  "CONTRIBUTING.md",
  "docs/vad-paraeus-ar.md",
];
const PUBLIC_EXTENSIONS = [".txt", ".html", ".json"];

const walk = (dir) => {
  let entries;
  try {
    entries = readdirSync(dir);
  } catch {
    return [];
  }
  return entries.flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
};

const toPosix = (path) => path.split(sep).join("/");

const filesIn = (root) => {
  const under = (dir, keep) =>
    walk(join(root, dir))
      .map((path) => toPosix(relative(root, path)))
      .filter(keep);
  const publicFiles = under("apps/web/public", (file) => PUBLIC_EXTENSIONS.some((ext) => file.endsWith(ext)));
  const doorFiles = under("apps/web/src/door", () => true);
  return [...FIXED, ...publicFiles.sort(), ...doorFiles.sort()];
};

export const FILES = filesIn(REPO);

export const checkText = (file, text) =>
  text.split("\n").flatMap((line, index) =>
    RULES.filter((rule) => rule.pattern.test(line) && !rule.allowed.some((ok) => ok.test(line))).map((rule) => ({
      file,
      line: index + 1,
      rule: rule.id,
      text: line.trim(),
    })),
  );

export const main = async (args) => {
  const at = args.indexOf("--root");
  const root = at >= 0 && args[at + 1] ? resolve(args[at + 1]) : REPO;
  const findings = filesIn(root).flatMap((file) => {
    let text;
    try {
      text = readFileSync(join(root, file), "utf8");
    } catch {
      return [];
    }
    return checkText(file, text);
  });
  for (const finding of findings) console.log(`${finding.file}:${finding.line} [${finding.rule}] ${finding.text}`);
  return findings.length === 0 ? 0 : 1;
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await main(process.argv.slice(2));
}
