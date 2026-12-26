# The door's images

The one-pager (`apps/web/forsta-din-journal.html`) shows a plaster figure from the front,
still 12 of a turn in 13 stills, from the back (00) to the front (12). The first door showed
the whole turn. None of this runs in the app or in CI: the outputs are committed, and the
tools here are for the next change to the figure.

The door of today (`apps/web/index.html`, `apps/web/english.html`) shows the same figure in
marble. Its pictures, its film and the packed model (`apps/web/public/door/body.bin`) are
rendered from a Blender scene that is not in this repository yet; only the outputs are
committed. The scene's script is `apps/web/src/door/landing.js`, and `body.js` draws the
live figure from `body.bin`.

## The committed images are never rendered again

The in-between stills carry a band of loose grain that moves down the body. It comes from a
random threshold, so a new render never matches the frames that were approved. The PNGs in
`tools/door/stills/` are the source of truth. Change the figure
on purpose, render all 13 again, and have the new set approved before it replaces them.

## Re-rendering the figure

You need Blender and ImageMagick on your own machine. Neither is an app dependency.

1. Render the bare turn from the body model:

   ```sh
   blender -b --factory-startup --python tools/body/render_bare.py -- \
     apps/web/public/models/body.glb <out dir> 900 48
   ```

   It writes 13 transparent frames, `00.png` to `12.png`, plus `track.json` with where the
   lumbar spine and the left hip are in each frame. `render_bare.py` is
   `tools/body/render_turn.py` with the niche removed, a transparent film, the bone windows
   off, world strength 0.14 and fill energy 3.

2. Halftone each frame, passing its step (0 to 12):

   ```sh
   tools/body/halftone.sh <out dir>/05.png tools/door/stills/05.png 5
   ```

   It crops to 900 x 1600, levels and dithers to square plaster dots, and gives the
   in-between frames the grain band.

3. Convert the approved PNGs to the lossless WebP files the app serves:

   ```sh
   tools/door/stills.sh
   ```

   It writes `apps/web/public/door/stills/00.webp` to `12.webp`.

If the figure moves, the note positions in `apps/web/src/door/door.css` and
`apps/web/src/door/onepager.css` move with it: take them from `track.json`.

## The share image

`og.html` lays out still 12 on sinopia with "Din kropp." and "Din data." and the mark, at
1200 x 630. It loads the fonts and the still by relative paths. Render it with Node 22:

```sh
node tools/door/og.mjs
```

It opens `og.html` in Playwright's Chromium and writes `apps/web/public/door/og.png`.
Chromium is used because ImageMagick cannot read the woff2 fonts.

## The end of the door: the bone layer and the view

After still 12 the door lays two images over the figure: the hip bones, then a still of
the app's own body view. Both are committed; remake them only when the figure or the body
view changes.

- `tools/door/bone.sh <empty folder>` renders the pelvis and the left femur alone, with
  still 12's camera and crop, in the colours the app uses. It writes
  `tools/door/source/bone.png` and `apps/web/public/door/bone.webp`.
- `node tools/door/view.mjs --base <origin of an online build>` opens the made-up record on
  the left hip, screenshots the body frame and measures where it covers still 12's body. It
  writes `atlas.png`, `atlas-check.png` (for the eye), `apps/web/public/door/atlas.webp` and
  `tools/door/view.json`. Copy the three numbers into the `.door .atlas` rule in `door.css`;
  `stills.test.ts` fails until they match.
