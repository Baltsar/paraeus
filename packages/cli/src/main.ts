import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import {
  buildFolderData,
  detectConnector,
  healthSv,
  importAll,
  renderFolder,
  sourcePaths,
  type SourceDocument,
} from "@paraeus/core";

export type CliIo = {
  out: (line: string) => void;
  err: (line: string) => void;
};

const defaultIo: CliIo = {
  out: (line) => process.stdout.write(`${line}\n`),
  err: (line) => process.stderr.write(`${line}\n`),
};

const USAGE = "Använd: import --from victor|hisham <fil.json> [--from ...] --to <mapp>";

type Connector = "victor" | "hisham";

type FromArgument = { connector: Connector; file: string };

type ParsedArguments =
  | { ok: true; froms: FromArgument[]; to: string }
  | { ok: false; message: string };

const parseArguments = (args: readonly string[]): ParsedArguments => {
  const froms: FromArgument[] = [];
  let to: string | null = null;

  for (let index = 0; index < args.length; index += 1) {
    const flag = args[index];
    if (flag === "--from") {
      const connector = args[index + 1];
      if (connector === undefined) {
        return { ok: false, message: `--from kräver en källa. ${USAGE}` };
      }
      if (connector !== "victor" && connector !== "hisham") {
        return { ok: false, message: `Okänd källa: ${connector}. Använd victor eller hisham.` };
      }
      const file = args[index + 2];
      if (file === undefined) {
        return { ok: false, message: `--from kräver en fil. ${USAGE}` };
      }
      froms.push({ connector, file });
      index += 2;
    } else if (flag === "--to") {
      const folder = args[index + 1];
      if (folder === undefined) {
        return { ok: false, message: `--to kräver en mapp. ${USAGE}` };
      }
      to = folder;
      index += 1;
    } else {
      return { ok: false, message: `Okänt argument: ${flag ?? ""}. ${USAGE}` };
    }
  }

  if (to === null) {
    return { ok: false, message: `Saknar --to <mapp>. ${USAGE}` };
  }
  if (froms.length === 0) {
    return { ok: false, message: `Saknar --from victor|hisham <fil.json>. ${USAGE}` };
  }
  return { ok: true, froms, to };
};

// A path that exists as a file blocks the target just as a filled folder does.
const isNonEmptyDirectory = (path: string): boolean => {
  if (!existsSync(path)) return false;
  try {
    return readdirSync(path).length > 0;
  } catch {
    return true;
  }
};

type CoreConnector = "victor-json" | "hisham-json";

type InputFile = { connector: CoreConnector; json: unknown; file: string; bytes: Buffer };

const coreConnectorOf = (connector: Connector): CoreConnector =>
  connector === "victor" ? "victor-json" : "hisham-json";

const readInputs = (
  froms: readonly FromArgument[],
  io: CliIo,
): { ok: true; inputs: InputFile[] } | { ok: false } => {
  const inputs: InputFile[] = [];

  for (const from of froms) {
    let bytes: Buffer;
    try {
      bytes = readFileSync(from.file);
    } catch {
      io.err(`Kunde inte läsa ${from.file}.`);
      return { ok: false };
    }

    let json: unknown;
    try {
      json = JSON.parse(bytes.toString("utf8"));
    } catch {
      io.err(`Ogiltig JSON i ${from.file}.`);
      return { ok: false };
    }

    // `--from` is the person's claim about the file; a file of the other
    // exporter's shape would otherwise import with the wrong parser.
    const connector = coreConnectorOf(from.connector);
    if (detectConnector(json) !== connector) {
      io.err(`Filen ser inte ut som en ${from.connector}-export: ${from.file}`);
      return { ok: false };
    }

    inputs.push({ connector, json, file: from.file, bytes });
  }

  return { ok: true, inputs };
};

const copySources = (inputs: readonly InputFile[], target: string): void => {
  const paths = sourcePaths(inputs.map((input) => input.file));

  for (const [index, input] of inputs.entries()) {
    const path = paths[index];
    if (path === undefined) continue;
    const destination = join(target, path);
    mkdirSync(dirname(destination), { recursive: true });
    writeFileSync(destination, input.bytes);
  }
};

export function main(argv: string[], io: CliIo = defaultIo): number {
  const command = argv[0];
  if (command !== "import") {
    io.err(command === undefined ? `Saknar kommando. ${USAGE}` : `Okänt kommando: ${command}. ${USAGE}`);
    return 1;
  }

  const parsed = parseArguments(argv.slice(1));
  if (!parsed.ok) {
    io.err(parsed.message);
    return 1;
  }
  const { froms, to } = parsed;

  if (isNonEmptyDirectory(to)) {
    io.err(`Mappen finns redan och är inte tom: ${to}`);
    return 1;
  }

  const read = readInputs(froms, io);
  if (!read.ok) return 1;

  let documents: SourceDocument[];
  try {
    documents = importAll(read.inputs, []).documents;
  } catch (error) {
    io.err(error instanceof Error ? error.message : String(error));
    return 1;
  }

  const data = buildFolderData(documents, [healthSv]);
  const files = renderFolder({ documents, ...data, packs: [healthSv] });

  // The folder is built next to the target and moved into place at the end, so
  // a failure halfway never leaves a half-written folder that blocks a rerun.
  const target = resolve(to);
  mkdirSync(dirname(target), { recursive: true });
  const staging = mkdtempSync(join(dirname(target), ".paraeus-"));
  try {
    for (const file of files) {
      const destination = join(staging, file.path);
      mkdirSync(dirname(destination), { recursive: true });
      writeFileSync(destination, file.content);
    }
    copySources(read.inputs, staging);
    if (existsSync(target)) rmdirSync(target);
    renameSync(staging, target);
  } catch (error) {
    rmSync(staging, { recursive: true, force: true });
    io.err(`Kunde inte skriva mappen ${to}: ${error instanceof Error ? error.message : String(error)}`);
    return 1;
  }

  io.out(
    `${documents.length} anteckningar, ${data.sentences.length} meningar, ${data.questions.length} frågor. Mappen: ${resolve(to)}`,
  );
  return 0;
}
