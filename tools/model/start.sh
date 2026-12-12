#!/usr/bin/env bash
set -euo pipefail

# Why this script exists: the demo runs a local language model on the
# presenter's own Mac. Nothing here may download a model or expose the health
# text, so the model file is pinned by SHA-256 and llama-server is bound to
# 127.0.0.1 only.

HOST="127.0.0.1"
PORT="8099"
DEFAULT_NAME="gemma-4-e4b"

usage() {
  echo "Usage: bash tools/model/start.sh [name] [--print]" >&2
}

# Resolve the script's own directory so this works from any working directory.
SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
MODELS_JSON="$SCRIPT_DIR/models.json"

name="$DEFAULT_NAME"
print_only=0

while [[ $# -gt 0 ]]; do
  case "$1" in
    --print)
      print_only=1
      ;;
    -h|--help)
      echo "Usage: bash tools/model/start.sh [name] [--print]"
      exit 0
      ;;
    -*)
      echo "Unknown option: $1" >&2
      usage
      exit 1
      ;;
    *)
      name="$1"
      ;;
  esac
  shift
done

# Read the entry with python3 -I (isolated mode) so there is no jq dependency
# and no user site-packages. ~ is expanded by python, not the shell, so paths
# stay literal. A relative file is read from the folder PARAEUS_MODELS names. Output: line 1 = file, line 2 = sha256, then one line per arg.
# The recorded args are plain flags, so line separation is safe here.
entry="$(
  python3 -I -c '
import json, os, sys

models_path, name = sys.argv[1], sys.argv[2]
try:
    with open(models_path, encoding="utf-8") as fh:
        models = json.load(fh)
except OSError as exc:
    print("Cannot read %s: %s" % (models_path, exc), file=sys.stderr)
    sys.exit(2)

entry = models.get(name) if isinstance(models, dict) else None
if not isinstance(entry, dict):
    sys.exit(3)

for key in ("file", "sha256"):
    value = entry.get(key)
    if not isinstance(value, str) or not value:
        print("models.json entry %r has no %s" % (name, key), file=sys.stderr)
        sys.exit(2)
    if key == "file":
        value = os.path.expanduser(value)
        # A relative file lives in the folder PARAEUS_MODELS names, so no one
        # machine'"'"'s layout is written into the repository.
        if not os.path.isabs(value):
            folder = os.environ.get("PARAEUS_MODELS", "")
            if not folder:
                print("Set PARAEUS_MODELS to the folder that holds the model files.", file=sys.stderr)
                sys.exit(2)
            value = os.path.join(os.path.expanduser(folder), value)
    print(value)

args = entry.get("args", [])
if not isinstance(args, list) or not all(isinstance(a, str) for a in args):
    print("models.json entry %r has invalid args" % (name,), file=sys.stderr)
    sys.exit(2)
for arg in args:
    print(arg)
' "$MODELS_JSON" "$name"
)" || {
  status=$?
  if [[ $status -eq 3 ]]; then
    echo "Unknown model: $name" >&2
    echo "Known models: $(python3 -I -c 'import json, sys; print(", ".join(sorted(json.load(open(sys.argv[1], encoding="utf-8")))))' "$MODELS_JSON")" >&2
    usage
  fi
  exit 1
}

file=""
sha256=""
args=()
{
  IFS= read -r file
  IFS= read -r sha256
  while IFS= read -r line; do
    args+=("$line")
  done
} <<<"$entry"

# Refuse a missing file instead of letting llama-server fail on it: a missing
# path is usually a typo, and we never fetch it from anywhere.
if [[ ! -f "$file" ]]; then
  echo "Model file not found: $file" >&2
  echo "Nothing was downloaded on purpose. Put the measured file there or pick another model." >&2
  exit 1
fi

# The whole point of models.json: start only bytes that were already measured.
# Hashing a 5 GB file takes a few seconds, which would look like a hang.
echo "Checking the model file (5 GB, a few seconds) …"
actual_sha="$(shasum -a 256 "$file")"
actual_sha="${actual_sha%% *}"
if [[ "$actual_sha" != "$sha256" ]]; then
  echo "Checksum mismatch for $file" >&2
  echo "  expected: $sha256" >&2
  echo "  actual:   $actual_sha" >&2
  echo "Refusing to start: this is not the file that was measured." >&2
  exit 1
fi

if ! command -v llama-server >/dev/null 2>&1; then
  echo "llama-server is not on PATH." >&2
  echo "Install llama.cpp with the server binary, then run this again." >&2
  exit 1
fi

# Only a process listening on the port is in the way. A browser tab that still
# holds a connection to the last server owns a socket on the port too, and must
# not stop a restart. --print starts nothing, so it does not look.
if [[ "$print_only" -eq 0 ]]; then
  # Without lsof we cannot prove the port is free, so refuse rather than guess.
  if ! command -v lsof >/dev/null 2>&1; then
    echo "lsof is not on PATH, so the port $PORT check cannot run." >&2
    exit 1
  fi

  listeners="$(lsof -nP -iTCP:"$PORT" -sTCP:LISTEN -t 2>/dev/null || true)"
  if [[ -n "$listeners" ]]; then
    echo "Port $PORT is already in use:" >&2
    printf '%s\n' "$listeners" | sed 's/^/  pid /' >&2
    echo "Stop that process first, or start this model on a machine where the port is free." >&2
    exit 1
  fi
fi

# The fixed flags are the demo settings: loopback only, 8k context, all layers
# offloaded to the GPU, no bundled web UI. CORS answers only the app as
# `pnpm mvp` serves it, so no other page in the browser can read what the model
# says. It is one origin on purpose: llama-server (build 11146) sends a list as
# one Access-Control-Allow-Origin value, which browsers reject. --no-slots
# closes /slots, which reports what each slot is working on.
cmd=(llama-server -m "$file" --host "$HOST" --port "$PORT" -c 8192 -ngl 99 --no-webui
  --cors-origins "http://localhost:4174" --no-slots)

# macOS ships bash 3.2, where an empty "${args[@]}" is "unbound" under set -u.
# Appending only when non-empty is the portable way to keep both models working.
if [[ ${#args[@]} -gt 0 ]]; then
  cmd+=("${args[@]}")
fi

print_command() {
  local word
  for word in "${cmd[@]}"; do
    printf '%q ' "$word"
  done
  printf '\n'
}

echo "Running:"
print_command

if [[ "$print_only" -eq 1 ]]; then
  exit 0
fi

exec "${cmd[@]}"
