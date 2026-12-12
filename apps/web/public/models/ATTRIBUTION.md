# 3D model in body.glb

- **Body**: MakeHuman / MPFB base mesh and macro targets (CC0), from github.com/makehumancommunity/mpfb2. Shaped as a neutral adult (gender 0.5, age 45) with the three race targets averaged. Arms lowered with the CC0 `game_engine` rig weights.
- **Bones** (T12 to L5 with discs, sacrum, hip bones, femurs): BodyParts3D, (c) The Database Center for Life Science, licensed CC BY-SA 2.1 Japan, via the STL mirror github.com/Kevin-Mattheus-Moerman/BodyParts3D. Decimated, scaled to the body's stature, aligned at the hip joints.

The bone meshes in this GLB are a derivative of BodyParts3D and stay under CC BY-SA 2.1 Japan with the credit above. The body mesh is CC0.

Rebuild with Blender (the script is in `tools/body/build_body.py`):

```
PARAEUS_AGE=45 PARAEUS_GENDER=0.5 Blender -b --factory-startup --python tools/body/build_body.py -- <dir with mh/ and bp3d/stl/> body.glb build
```
