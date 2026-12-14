# Contributing to Paraeus

Thank you for helping. Paraeus is for people reading their own health record, so a few rules matter more than usual.

## Where to start

1. Read [`VISION.md`](VISION.md) (Swedish): what Paraeus is for, its three promises and what is left to build.
2. Pick an issue marked *good first issue*, or a task from the vision, and say in the issue that you are taking it.
3. Small fixes can go straight to a pull request. For anything larger, open an issue first and describe what you want to do and why. The project has a captain who holds the vision and says yes or no to large changes, so you never build something that cannot be merged.

## Rules

- **Never commit real health data.** Not yours, not anyone's, not "anonymised". Test data and the demo journal are made up. `tools/scrub-export` exists for local debugging only; its output is ignored by git.
- **Nothing leaves without a yes.** The record is read and kept in the browser, and the app must work with no server receiving it. A note may leave only when the person says yes, one note at a time, to the service they chose: their own AI key, or the online build's test path. The end-to-end tests fail on any request that leaves localhost.
- **No diagnoses, no risk numbers.** Paraeus explains what the record says and helps the person ask. It never says whether something is normal for them.
- **Calm words.** "Läs noga", never "Varning". Colour never carries meaning on its own.
- **No new dependencies** without an issue that explains why.

## AI-assisted contributions

AI tools are welcome. Paraeus is built with them too. A pull request is still a person's work, and that person answers for it.

1. **Claim the issue first.** Write in the issue that you are taking it, and wait for a yes before you open a pull request.
2. **One open pull request per person** until it is merged or closed.
3. **A person has read and run it.** Say in the pull request what you checked yourself: the commands you ran and what you looked at in the app.
4. **Say what the AI wrote.** Name the tool and the parts it produced.
5. **Medical text and translations need a person who knows the field.** Explanations of medical words, and every translation, are written or checked by someone who knows the subject and reads the language. Machine translation is not enough, even when it is marked as not reviewed.

Pull requests that do not follow these rules are put on hold. They are picked up again when a person writes in the issue.

## Licence and sign-off

Paraeus is open source. Code is licensed under AGPL-3.0-only (see `LICENSE`), and glossary text under CC BY-SA 4.0. Your contribution is licensed the same way, and you keep the copyright in it. There is no separate contributor agreement.

Sign off every commit with `git commit -s`. It adds a line `Signed-off-by: Your Name <your@email>`, which certifies the [Developer Certificate of Origin 1.1](https://developercertificate.org): you wrote the change, or have the right to submit it under the project's licence. A pull request with commits that are not signed off is not merged.

## Checks before a pull request

```bash
pnpm typecheck && pnpm lint && pnpm test
```

```bash
pnpm e2e
```

## Adding a glossary term

1. Edit `packages/core/src/packs/health-sv.ts`. Each term has `term`, `aliases` (other spellings and inflections), `explain`, `source` and `reviewed`.
2. Write the explanation in plain Swedish a 12-year-old could follow. Say what it is, not what the person should do.
3. Leave `reviewed: false`. Only a clinician's review sets it to `true`, and the app shows "inte granskad" until then.
4. Bump the pack `version`. Folders built with an older version are rebuilt on load and the person is told the explanations were updated.
5. Matching is exact and case-insensitive on whole words, so add inflected forms as aliases.
6. To translate an explanation, add `translations: { ar: "...", es: "..." }` beside `explain` in the same drafts file, in plain language in that language. Translations land language by language, after a check that the meaning has not changed and a reader of the language has gone through them; only a handful ship at first. Leave `translationReviewed` unset: only a volunteer who speaks the language checks a translation and then adds its language (for example `translationReviewed: ["ar"]`). The app and the folder export show the unreviewed mark in the reader's own language (for example "ترجمة غير مراجعة" or "Traducción no revisada"), and it stays until both steps are done: the Swedish has a clinician's review and the language is in `translationReviewed`. If a reviewer later rewrites the Swedish text in the ledger, the old translations are dropped with it, so write them anew. Remember step 4: editing the drafts file changes its hash, so bump the pack version with `node tools/knowledge/version.mjs --pack <id> --bump minor`.

## Adding an importer

An importer turns one export format into `SourceDocument`s. Look at `packages/core/src/importers/victor.ts` and its test as the pattern.

1. Add the importer and a test with a made-up fixture under `packages/core/test/fixtures/`.
2. Add the connector name to the `origin.connector` enum in `packages/core/src/model.ts`, and teach `detectConnector` in `packages/core/src/pipeline.ts` to recognise the format.
3. A new connector value changes the folder format: bump `FORMAT_VERSION` in `packages/core/src/version.ts` and keep older versions readable in `readFolder`.

A clearer connector interface is on the roadmap; until then, open an issue before starting so we can agree on the shape.

## Code style

TypeScript with explicit types where they help, named exports, functional code first. No `any`, no TODO comments, no emojis in code. Comments explain why. Conventional commits (`feat:`, `fix:`, `docs:`, `test:`, `chore:`).
