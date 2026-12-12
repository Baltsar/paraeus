#!/usr/bin/env bash
# Renders the door's bone layer: the pelvis and the left femur, alone, with the camera and
# crop of still 12, so the image lies on still 12 as it is. Still 12 itself is never
# rendered again. Needs Blender, ImageMagick and cwebp on this machine.
#
# Usage: tools/door/bone.sh <empty render folder>
set -euo pipefail

root="$(cd "$(dirname "$0")/../.." && pwd)"
out="${1:?usage: tools/door/bone.sh <empty render folder>}"
source_png="$root/tools/door/source/bone.png"
target="$root/apps/web/public/door/bone.webp"

for tool in blender magick cwebp; do
  command -v "$tool" >/dev/null || { echo "$tool is missing" >&2; exit 1; }
done
mkdir -p "$out" "$(dirname "$source_png")"
blender -b --factory-startup --python "$root/tools/body/render_bare.py" -- \
  "$root/apps/web/public/models/body.glb" "$out" 900 48 12 bone
# The crop halftone.sh gives every still: 900 x 1600 from the 900 x 1800 render.
magick "$out/12.png" -crop 900x1600+0+140 +repage -strip -define png:color-type=6 "$source_png"
cwebp -quiet -q 90 -alpha_q 100 "$source_png" -o "$target"
echo "Wrote $source_png and $target"
