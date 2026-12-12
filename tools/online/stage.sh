#!/usr/bin/env bash
# Stages what a Vercel build of the online review build needs, and nothing else,
# into a folder that is empty apart from a .vercel link: the files committed at
# HEAD under the workspace files, packages/ and apps/web, without apps/web's e2e
# and eval folders. Docs, notes, tools and anything uncommitted stay on this
# computer. Prints the commit it staged, for the deploy's PARAEUS_COMMIT.
#
# Usage: tools/online/stage.sh <folder>
set -euo pipefail

out="${1:?Usage: tools/online/stage.sh <folder>}"
root="$(git rev-parse --show-toplevel)"

mkdir -p "$out"
if [ -n "$(ls -A "$out" | grep -v '^\.vercel$' || true)" ]; then
  echo "$out holds more than a .vercel link. Empty it first." >&2
  exit 1
fi

git -C "$root" archive --format=tar HEAD \
  package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json packages apps/web |
  tar -x -C "$out"
rm -rf "$out/apps/web/e2e" "$out/apps/web/eval"

git -C "$root" rev-parse --short HEAD
