#!/usr/bin/env bash
# Converts the door's 13 approved halftone stills to lossless WebP for the app.
# Never render them again: the grain band in the in-between frames uses a random
# threshold, so a new render would not match what was approved.
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
source_dir="$root/tools/door/stills"
target_dir="$root/apps/web/public/door/stills"

command -v cwebp >/dev/null || { echo "cwebp is missing (brew install webp)" >&2; exit 1; }
mkdir -p "$target_dir"
for n in 00 01 02 03 04 05 06 07 08 09 10 11 12; do
  cwebp -quiet -lossless -z 9 "$source_dir/$n.png" -o "$target_dir/$n.webp"
done
echo "Wrote 13 stills to $target_dir"
