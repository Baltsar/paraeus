import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import packageJson from "./package.json" with { type: "json" };
import { providerOrigins, unmeasured } from "./src/ai/providers";
import { buildKindFrom, type BuildKind } from "./src/build";
import { stripBlocks } from "./src/door/blocks";

// The local build is made for a demo on one Mac, where llama-server listens on the
// loopback address. It is the only build that may reach an address other than its own.
const kind: BuildKind = buildKindFrom(process.env.PARAEUS_BUILD);

// Repeated from src/ai/localModel.ts, which cannot be imported here because it
// reads import.meta.env. A unit test holds the two equal.
const LOCAL_MODEL_ORIGIN = "http://127.0.0.1:8099";

// The CSP cannot live in index.html during development because the Vite dev
// server needs inline scripts for hot reload. It is injected at build time only.
// The online build may also reach the AI services in src/ai/providers.ts, where
// a person's own key sends a note straight from the browser.
export function contentSecurityPolicyFor(kind: BuildKind): string {
  const connect =
    kind === "local"
      ? `'self' ${LOCAL_MODEL_ORIGIN}`
      : kind === "online"
        ? ["'self'", ...providerOrigins()].join(" ")
        : "'self'";
  return `default-src 'self'; connect-src ${connect}; img-src 'self' blob: data:; style-src 'self'; font-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'`;
}

// A provider joins the online build only with a measured quality gate. Tests and
// development set PARAEUS_ALLOW_UNMEASURED=1; a real release cannot.
function refuseUnmeasured(kind: BuildKind): void {
  const missing = unmeasured();
  if (kind === "online" && missing.length > 0 && process.env.PARAEUS_ALLOW_UNMEASURED !== "1") {
    throw new Error(`The online build needs a measured quality gate for: ${missing.join(", ")}`);
  }
}

function contentSecurityPolicyPlugin(kind: BuildKind): Plugin {
  return {
    name: "paraeus-content-security-policy",
    apply: "build",
    buildStart() {
      refuseUnmeasured(kind);
    },
    transformIndexHtml(html) {
      const meta = `<meta http-equiv="Content-Security-Policy" content="${contentSecurityPolicyFor(kind)}">`;
      // After the charset declaration, which browsers expect first in <head>.
      return html.replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    ${meta}`);
    },
  };
}

// The door lives in index.html, in blocks only the online build keeps. They are cut
// before Vite reads the page, so the other builds never bundle the door's styles.
function doorBlocksPlugin(kind: BuildKind): Plugin {
  return {
    name: "paraeus-door-blocks",
    // Online, the one-pager and the English door are pages of their own beside the app's index.html.
    config: () =>
      kind === "online"
        ? {
            build: {
              rollupOptions: {
                // "index" keeps the app's entry chunk named as in the other builds.
                input: {
                  index: fileURLToPath(new URL("./index.html", import.meta.url)),
                  onepager: fileURLToPath(new URL("./forsta-din-journal.html", import.meta.url)),
                  english: fileURLToPath(new URL("./english.html", import.meta.url)),
                },
              },
            },
          }
        : undefined,
    transformIndexHtml: {
      order: "pre",
      handler: (html) => stripBlocks(html, kind),
    },
  };
}

// Photos are read with tesseract.js, whose engine runs in a worker from files of
// its own. Paraeus serves them itself instead of tesseract's default CDN, so
// neither a photo nor the request for the engine reaches another site. Only the
// LSTM engine is used, in one build per kind of WebAssembly support, and the
// folder names the core's version so a new engine never meets an old cached one.
const requireHere = createRequire(import.meta.url);
const tesseractRoot = dirname(requireHere.resolve("tesseract.js/package.json"));
const tesseractCoreRoot = dirname(createRequire(join(tesseractRoot, "package.json")).resolve("tesseract.js-core/package.json"));
const swedishRoot = dirname(requireHere.resolve("@tesseract.js-data/swe/package.json"));
const tesseractCoreVersion = (JSON.parse(readFileSync(join(tesseractCoreRoot, "package.json"), "utf8")) as { version: string }).version;
const OCR_DIR = `ocr/${tesseractCoreVersion}`;
const OCR_FILES: Readonly<Record<string, string>> = {
  "worker.min.js": join(tesseractRoot, "dist/worker.min.js"),
  "tesseract-core-lstm.wasm.js": join(tesseractCoreRoot, "tesseract-core-lstm.wasm.js"),
  "tesseract-core-simd-lstm.wasm.js": join(tesseractCoreRoot, "tesseract-core-simd-lstm.wasm.js"),
  "tesseract-core-relaxedsimd-lstm.wasm.js": join(tesseractCoreRoot, "tesseract-core-relaxedsimd-lstm.wasm.js"),
  // The integer "best" model: more exact than the fast one, at 2.5 MB.
  "swe.traineddata.gz": join(swedishRoot, "4.0.0_best_int/swe.traineddata.gz"),
};

function ocrFilesPlugin(): Plugin {
  const prefix = `/${OCR_DIR}/`;
  return {
    name: "paraeus-ocr-files",
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const path = (request.url ?? "").split("?")[0] ?? "";
        const source = path.startsWith(prefix) ? OCR_FILES[path.slice(prefix.length)] : undefined;
        if (source === undefined) {
          next();
          return;
        }
        response.setHeader("Content-Type", path.endsWith(".js") ? "text/javascript" : "application/octet-stream");
        response.end(readFileSync(source));
      });
    },
    generateBundle() {
      for (const [name, source] of Object.entries(OCR_FILES)) {
        this.emitFile({ type: "asset", fileName: `${OCR_DIR}/${name}`, source: readFileSync(source) });
      }
    },
  };
}

function commitHash(): string {
  // A build on Vercel has no .git; the deploy passes the commit it was staged from.
  const given = process.env.PARAEUS_COMMIT?.trim() ?? "";
  if (/^[0-9a-f]{7,40}$/.test(given)) {
    return given;
  }
  try {
    return execSync("git rev-parse --short HEAD", { encoding: "utf8" }).trim();
  } catch {
    return "dev";
  }
}

function versionFilePlugin(): Plugin {
  return {
    name: "paraeus-version-file",
    apply: "build",
    generateBundle() {
      const source = JSON.stringify({
        version: packageJson.version,
        commit: commitHash(),
        builtAt: new Date().toISOString(),
      });
      this.emitFile({ type: "asset", fileName: "version.json", source });
    },
  };
}

// The service worker caches under a versioned name. Writing the version into
// dist/sw.js is what makes the next release's worker install beside the old
// cache instead of silently reusing it.
function serviceWorkerVersionPlugin(): Plugin {
  return {
    name: "paraeus-service-worker-version",
    apply: "build",
    writeBundle(options, bundle) {
      if (!options.dir) {
        this.error(
          "The build has no output directory, so sw.js could not be versioned.",
        );
      }
      const file = `${options.dir}/sw.js`;
      const source = readFileSync(file, "utf8");
      if (!source.includes("__PARAEUS_VERSION__")) {
        this.error("sw.js is missing the __PARAEUS_VERSION__ placeholder.");
      }
      const assets = Object.keys(bundle)
        .filter((name) => name.startsWith("assets/"))
        .map((name) => `./${name}`)
        .sort();
      // The hashed asset names change with every change to the code, so a build
      // with uncommitted edits still gets its own cache and its own update prompt.
      const contentHash = createHash("sha256").update(assets.join("\n")).digest("hex").slice(0, 8);
      const version = `${packageJson.version}-${commitHash()}-${contentHash}`;
      const marker = "/* __PARAEUS_ASSETS__ */ []";
      if (!source.includes(marker)) {
        this.error("sw.js is missing the __PARAEUS_ASSETS__ marker.");
      }
      writeFileSync(
        file,
        source.replaceAll("__PARAEUS_VERSION__", version).replace(marker, JSON.stringify(assets)),
      );
    },
  };
}

const licenceFilePattern = /^(licen[cs]e|copying)(\.(md|txt))?$/i;

type LicenceEntry = {
  name: string;
  version: string;
  licence: string;
  text: string;
};

// pnpm stores a package at .../node_modules/.pnpm/<name>@<version>/node_modules/<name>.
// Taking the last node_modules segment (one segment, or two for a scope) yields the
// directory whose package.json and licence file belong to the imported code.
function packageRootOf(moduleId: string): string | null {
  const path = moduleId.replaceAll("\\", "/");
  const marker = "/node_modules/";
  const at = path.lastIndexOf(marker);
  if (at === -1) return null;
  const segments = path.slice(at + marker.length).split("/");
  const first = segments[0];
  if (!first) return null;
  const count = first.startsWith("@") ? 2 : 1;
  const name = segments.slice(0, count).join("/");
  if (name.length === 0 || name.endsWith("/")) return null;
  return `${path.slice(0, at + marker.length)}${name}`;
}

// Older packages declare licences as `{ type }` or as a `licenses` array of such
// objects; both forms are normalised to plain strings here.
function licenceStrings(value: unknown): string[] {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed.length > 0 ? [trimmed] : [];
  }
  if (Array.isArray(value)) return value.flatMap(licenceStrings);
  if (typeof value === "object" && value !== null) {
    return licenceStrings((value as { type?: unknown }).type);
  }
  return [];
}

function firstLicenceFile(root: string): string | null {
  const found = readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isFile() && licenceFilePattern.test(entry.name))
    .map((entry) => entry.name)
    .sort();
  const name = found[0];
  return name === undefined ? null : `${root}/${name}`;
}

function readLicenceEntry(root: string, fail: (message: string) => never): LicenceEntry {
  const manifestPath = `${root}/package.json`;
  let manifest: unknown;
  try {
    manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  } catch {
    return fail(`Could not read the package manifest at ${manifestPath}.`);
  }
  if (typeof manifest !== "object" || manifest === null) {
    return fail(`The package manifest at ${manifestPath} is not an object.`);
  }
  const fields = manifest as {
    name?: unknown;
    version?: unknown;
    license?: unknown;
    licenses?: unknown;
  };
  const name = typeof fields.name === "string" ? fields.name : root.split("/").at(-1) ?? "";
  const version = typeof fields.version === "string" ? fields.version : "";
  const licence = [...licenceStrings(fields.license), ...licenceStrings(fields.licenses)]
    .filter((value, index, all) => all.indexOf(value) === index)
    .join(" OR ");

  const file = firstLicenceFile(root);
  // Some packages ship CRLF licence files; normalise so the output has one
  // line ending throughout.
  const text =
    file === null
      ? null
      : readFileSync(file, "utf8")
          .replaceAll("\r\n", "\n")
          .replaceAll("\r", "\n")
          .trim();

  if (licence.length === 0 && text === null) {
    return fail(
      `The package ${name}@${version} declares no licence and ships no licence file.`,
    );
  }

  return {
    name,
    version,
    licence: licence.length > 0 ? licence : "unknown",
    text:
      text ??
      `No licence file is included in this package. Licence field: ${licence}.`,
  };
}

// Bundled npm code must ship with its licence texts. Module ids from the output
// chunks are the only reliable record of what actually made it into the bundle;
// workspace packages resolve outside node_modules and are therefore skipped.
// Packages that ship files rather than modules, such as the OCR engine and its
// Swedish model, are named in extraRoots.
function thirdPartyLicensesPlugin(extraRoots: readonly string[]): Plugin {
  return {
    name: "paraeus-third-party-licenses",
    apply: "build",
    generateBundle(_options, bundle) {
      const entries = new Map<string, LicenceEntry>();
      // A package usually contributes many modules, so its manifest and licence
      // file are read once.
      const byRoot = new Map<string, LicenceEntry>();
      for (const root of extraRoots) {
        const entry = readLicenceEntry(root, (message) => this.error(message));
        byRoot.set(root, entry);
        entries.set(`${entry.name}@${entry.version}`, entry);
      }
      for (const output of Object.values(bundle)) {
        if (output.type !== "chunk") continue;
        for (const moduleId of Object.keys(output.modules)) {
          if (!moduleId.replaceAll("\\", "/").includes("/node_modules/")) continue;
          const root = packageRootOf(moduleId);
          if (root === null) continue;
          const cached = byRoot.get(root);
          const entry = cached ?? readLicenceEntry(root, (message) => this.error(message));
          byRoot.set(root, entry);
          entries.set(`${entry.name}@${entry.version}`, entry);
        }
      }

      const sections = [...entries.values()]
        .sort((a, b) =>
          a.name === b.name
            ? a.version.localeCompare(b.version)
            : a.name.localeCompare(b.name),
        )
        .map((entry) => {
          const rule = "=".repeat(64);
          return `${rule}\n${entry.name}@${entry.version} (${entry.licence})\n${rule}\n${entry.text}`;
        });

      const intro =
        "Paraeus bundles the following open source packages. Their licences follow.";
      const source = `${intro}\n\n${sections.join("\n\n")}\n`;
      this.emitFile({
        type: "asset",
        fileName: "THIRD-PARTY-LICENSES.txt",
        source,
      });
    },
  };
}

export default defineConfig({
  define: {
    // Written in every build, so the client can only be switched on together with
    // its CSP. A VITE_PARAEUS_BUILD left in the shell or a .env file changes nothing.
    "import.meta.env.VITE_PARAEUS_BUILD": JSON.stringify(kind === "normal" ? "" : kind),
    "import.meta.env.VITE_PARAEUS_OCR": JSON.stringify(OCR_DIR),
  },
  plugins: [
    react(),
    doorBlocksPlugin(kind),
    contentSecurityPolicyPlugin(kind),
    versionFilePlugin(),
    serviceWorkerVersionPlugin(),
    ocrFilesPlugin(),
    thirdPartyLicensesPlugin([tesseractCoreRoot, swedishRoot]),
  ],
});
