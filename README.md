# Paraeus

**Understand your Swedish health record from head to toe.**

Your record on 1177 is written by care, for care. Paraeus puts it on a body, explains its words and gives you questions to bring. You turn the body, and read what the record says about the side you see.

It is a static web app: the record is read and stored in your browser, and nothing leaves it without your yes. It does not diagnose and never calculates risks. What it is, for whom and why is on one page in `docs/vad-paraeus-ar.md` (Swedish).

When you want help from an AI, you choose how, one note at a time:

- **Copy to your own AI.** A masked copy of the note with a ready instruction, to paste into ChatGPT, Claude or any AI you like. Masked, not anonymous: names can remain.
- **Your own key.** The note goes straight from your browser to Berget AI, Mistral AI, OpenAI or Anthropic's Claude, never through us.
- **The test path.** In the online version, people with an invite can send a note through a server run by Vercel, a US company, to an AI run in the EU by Berget AI.

The online version at paraeus.com shows a made-up record to everyone. Reading a real record there still needs an invite. In the review build, a reviewer's answer and marks are sent to the project when they press send.

Copyright (C) 2026 Baltsar and contributors. Paraeus is open source: the code is licensed under the GNU Affero General Public License, version 3 only (AGPL-3.0-only, see `LICENSE`). You may use, change and share it, also commercially, as long as anyone you give it to, or who uses a changed version over a network, can get the source under the same licence. See [Licences](#licences) for the glossary, the body and the fonts.

No real health data belongs in this repository. All test and demo data is made up.

## What you can do

See `docs/karta.md` (Swedish) for a map of every feature and where it lives. **What Paraeus is for, its three promises and what is left to build are in [`VISION.md`](VISION.md) (Swedish).** Pick a task there or in the issues marked *good first issue*.

## Layout

| Path | What it is |
|---|---|
| `packages/core` | Pure TypeScript, no I/O: importers, sentence splitting, annotation, glossary packs, questions, masking, the folder format. |
| `packages/cli` | A small Node command line that writes a folder from an export. |
| `apps/web` | The web app: Vite, React, IndexedDB storage, zip and folder export, an offline service worker, the 3D body. |
| `tools/` | Scripts that are not part of the app: `scrub-export` and the Blender script that builds the body. |
| `docs/` | The user map (`karta.md`), what Paraeus is (`vad-paraeus-ar.md`) and the guide for a clinician's review (`mvp-granskning.md`). |

## Run it

You need Node 22 (see `.nvmrc`) and pnpm 10.

```bash
nvm use
```

```bash
corepack enable
```

```bash
pnpm install
```

pnpm warns that it skipped the build scripts of esbuild and tesseract.js. The checks below pass without them.

```bash
pnpm --filter @paraeus/web dev
```

To run the test version with a model on your own Mac, for a clinician's review, see `docs/mvp-granskning.md` (Swedish). The model files are not in the repository.

## Check it

```bash
pnpm typecheck && pnpm lint && pnpm test
```

```bash
pnpm e2e
```

`pnpm e2e` builds the app and runs the Playwright flows at 1440 and 375 wide. Install the browser once with `pnpm --filter @paraeus/web exec playwright install chromium`. Every flow fails if a request leaves localhost. Screenshots land in `apps/web/e2e-shots/`.

## The folder format

The folder format is version 0.3.0 (`packages/core/src/version.ts`) and is not stable yet. A folder holds the source exports under `källor/`, one Markdown file per note under `journal/`, an `ai/` folder for your own AI tools, and `paraeus.json` with documents, sentences, annotations and questions. Everything under `journal/`, `ai/` and in `paraeus.json` is derived from `källor/` and can be rebuilt.

## Contributing

Start with [`VISION.md`](VISION.md), then read [`CONTRIBUTING.md`](CONTRIBUTING.md). Found a security problem? See [`SECURITY.md`](SECURITY.md) and do not open a public issue.

## Licences

- **Code:** AGPL-3.0-only (`LICENSE`).
- **Glossary** (`packages/core/src/packs/`): CC BY-SA 4.0, <https://creativecommons.org/licenses/by-sa/4.0/>.
- **The 3D body:** the figure is MakeHuman (CC0). The bones are from BodyParts3D, © The Database Center for Life Science, CC BY-SA 2.1 Japan. The door's images of the body (`apps/web/public/door/`, `tools/door/`) are renders of it and carry the same licence. The kitchen picture on the door (`table-*`) is a generated image, and the page says so.
- **Fonts:** SIL Open Font License, with each font's licence text in `apps/web/public/fonts/`.
- **npm packages:** the production build writes the licence text of every bundled package to `THIRD-PARTY-LICENSES.txt`.
