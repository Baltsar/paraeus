"""Build one GLB: MakeHuman body (CC0) shaped by PARAEUS_AGE and PARAEUS_GENDER (default a neutral 45-year-old), plus BodyParts3D bones
(CC BY-SA 2.1 JP) for the lumbar spine, pelvis and femurs, aligned to the body.

Run: Blender -b --factory-startup --python build_body.py -- <scratch dir> <out.glb>
Coordinates: MakeHuman obj is Y-up, decimetres, facing +Z. We build in Blender Z-up metres
(x, -z, y) * 0.1 so the glTF exporter (Y-up) gives back (x, y, z) in metres.
"""
import bpy, bmesh, gzip, os, sys
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index("--") + 1:]
S, OUT = argv[0], argv[1]
MH = os.path.join(S, "mh")
BP = os.path.join(S, "bp3d", "stl")
MODE = argv[2] if len(argv) > 2 else "build"

bpy.ops.wm.read_factory_settings(use_empty=True)

# ---------- MakeHuman base + macro targets ----------
verts, groups, faces = [], {}, []
cur = None
with open(os.path.join(MH, "base.obj")) as f:
    for line in f:
        if line.startswith("v "):
            _, x, y, z = line.split()[:4]
            verts.append([float(x), float(y), float(z)])
        elif line.startswith("g "):
            cur = line[2:].strip()
        elif line.startswith("f "):
            idx = [int(p.split("/")[0]) - 1 for p in line.split()[1:]]
            groups.setdefault(cur, []).append(idx)

# Paraeus uses one neutral body for everyone, so it never looks like a claim
# about the person: an even mix of the female and male macro targets at 45.
AGE = float(os.environ.get("PARAEUS_AGE", "45"))
GENDER = float(os.environ.get("PARAEUS_GENDER", "0.5"))  # 0 = female, 1 = male
old_w = min(1.0, max(0.0, (AGE - 25.0) / (90.0 - 25.0)))  # MakeHuman: age 25 -> young target, 90 -> old target
weights = {}
for race in ("african", "asian", "caucasian"):
    for gender, gw in (("female", 1.0 - GENDER), ("male", GENDER)):
        if gw <= 0.0:
            continue
        weights[f"{race}-{gender}-young"] = (1 / 3) * gw * (1 - old_w)
        weights[f"{race}-{gender}-old"] = (1 / 3) * gw * old_w
for name, w in weights.items():
    with gzip.open(os.path.join(MH, name + ".target.gz"), "rt") as f:
        for line in f:
            p = line.split()
            if len(p) != 4 or line.startswith("#"):
                continue
            i = int(p[0]); verts[i][0] += w * float(p[1]); verts[i][1] += w * float(p[2]); verts[i][2] += w * float(p[3])

# Lower the arms from MakeHuman's A-pose with linear blend skinning, using the CC0 game-engine rig weights.
import json, math
W = json.load(open(os.path.join(MH, "weights.game_engine.json")))["weights"]
ARM_DROP = math.radians(22)
for side, sign in (("l", -1), ("r", 1)):
    ids = {i for face in groups[f"joint-{side}-shoulder"] for i in face}
    piv = [sum(verts[i][k] for i in ids) / len(ids) for k in range(3)]
    w = {}
    for bone, pairs in W.items():
        if bone.endswith("_" + side) and not bone.startswith(("clavicle", "thigh", "calf", "foot", "ball")):
            for i, wt in pairs:
                w[i] = w.get(i, 0.0) + wt
    a = sign * ARM_DROP; ca, sa = math.cos(a), math.sin(a)
    for i, wt in w.items():
        wt = min(1.0, wt)
        x, y = verts[i][0] - piv[0], verts[i][1] - piv[1]
        rx, ry = x * ca - y * sa, x * sa + y * ca
        verts[i][0] += wt * (rx - x); verts[i][1] += wt * (ry - y)

# Body part per vertex (strongest rig bone). Stored as _part = index * 10 + side (1 left, 2 right, 0 centre).
PART_OF = {"head": "head", "neck": "neck", "clavicle": "clavicle", "upperarm": "upperarm", "lowerarm": "lowerarm",
           "hand": "hand", "thumb": "hand", "index": "hand", "middle": "hand", "ring": "hand", "pinky": "hand",
           "spine_03": "spine3", "spine_02": "spine2", "spine_01": "spine1", "pelvis": "pelvis", "Root": "pelvis",
           "thigh": "thigh", "calf": "calf", "foot": "foot", "ball": "foot"}
PART_INDEX = ["head", "neck", "clavicle", "upperarm", "lowerarm", "hand", "spine3", "spine2", "spine1", "pelvis", "thigh", "calf", "foot"]
best = {}
for bone, pairs in W.items():
    key = next((k for k in PART_OF if bone == k or bone.startswith(k)), None)
    if key is None:
        continue
    side = 1 if bone.endswith("_l") else 2 if bone.endswith("_r") else 0
    code = PART_INDEX.index(PART_OF[key]) * 10 + side
    for i, wt in pairs:
        if wt > best.get(i, (0, -1))[0]:
            best[i] = (wt, code)

def to_b(v):
    return Vector((v[0], -v[2], v[1])) * 0.1

def group_center(name):
    ids = {i for face in groups[name] for i in face}
    c = Vector((0, 0, 0))
    for i in ids:
        c += to_b(verts[i])
    return c / len(ids)

joints = {k: group_center(k) for k in groups if k.startswith("joint-")}

def mesh_from_group(gname, oname):
    used = sorted({i for face in groups[gname] for i in face})
    remap = {old: new for new, old in enumerate(used)}
    me = bpy.data.meshes.new(oname)
    me.from_pydata([to_b(verts[i]) for i in used], [], [[remap[i] for i in face] for face in groups[gname]])
    me.update()
    if oname == "body":
        at = me.attributes.new("_part", "FLOAT", "POINT")
        for new, old in enumerate(used):
            at.data[new].value = float(best.get(old, (0, -1))[1])
    ob = bpy.data.objects.new(oname, me)
    bpy.context.collection.objects.link(ob)
    return ob

body = mesh_from_group("body", "body")

if MODE == "probe":
    for k in sorted(joints):
        if any(s in k for s in ("upper-leg", "pelvis", "spine", "ground", "neck", "l-elbow", "r-elbow")):
            print("JOINT", k, tuple(round(c, 3) for c in joints[k]))
    bb = [body.matrix_world @ Vector(c) for c in body.bound_box]
    print("BODY z", min(v.z for v in bb), max(v.z for v in bb), "x", min(v.x for v in bb), max(v.x for v in bb))

# ---------- BodyParts3D bones ----------
def import_stl(fma, name):
    path = os.path.join(BP, f"FMA{fma}.stl")
    before = set(bpy.data.objects)
    bpy.ops.wm.stl_import(filepath=path)
    ob = (set(bpy.data.objects) - before).pop()
    ob.name = name
    return ob

PARTS = {
    "bone_T12": 10081, "bone_L1": 13072, "bone_L2": 13073, "bone_L3": 13074, "bone_L4": 13075, "bone_L5": 13076,
    "bone_sacrum": 16202, "bone_hip_L": 16587, "bone_hip_R": 16586, "bone_femur_L": 24475, "bone_femur_R": 24474,
    "disc_T12": 13509, "disc_L1": 16033, "disc_L2": 16034, "disc_L3": 16035, "disc_L4": 16036,
}
bones = {n: import_stl(f, n) for n, f in PARTS.items()}

def verts_world(ob):
    return [ob.matrix_world @ v.co for v in ob.data.vertices]

def femoral_head(ob):
    vs = verts_world(ob)
    ztop = max(v.z for v in vs); zbot = min(v.z for v in vs); h = ztop - zbot
    top = [v for v in vs if v.z > ztop - 0.06 * h]
    # the head is the medial part of the top; medial = towards the body's midline (x near the pelvis centre)
    return top

if MODE == "probe":
    for n, ob in bones.items():
        vs = verts_world(ob)
        print("BONE", n, "x", round(min(v.x for v in vs), 1), round(max(v.x for v in vs), 1),
              "y", round(min(v.y for v in vs), 1), round(max(v.y for v in vs), 1),
              "z", round(min(v.z for v in vs), 1), round(max(v.z for v in vs), 1), "n", len(vs))
    sys.exit(0)

# ---------- align bones to the body ----------
def head_center(ob):
    # Femoral head: the cap at the top of the femur on the medial side; centre of its bounding box.
    vs = verts_world(ob)
    ztop = max(v.z for v in vs)
    xs = [v.x for v in vs]; xmin, xmax = min(xs), max(xs)
    left = abs(xmin) < abs(xmax)
    cap = [v for v in vs if v.z > ztop - 46 and ((v.x < xmin + 46) if left else (v.x > xmax - 46))]
    lo = Vector((min(v.x for v in cap), min(v.y for v in cap), min(v.z for v in cap)))
    hi = Vector((max(v.x for v in cap), max(v.y for v in cap), max(v.z for v in cap)))
    return (lo + hi) / 2

hL, hR = head_center(bones["bone_femur_L"]), head_center(bones["bone_femur_R"])
bp_mid = (hL + hR) / 2
body_mid = (joints["joint-l-upper-leg"] + joints["joint-r-upper-leg"]) / 2
sx = (joints["joint-l-upper-leg"] - joints["joint-r-upper-leg"]).length / (hL - hR).length
ground_body = joints["joint-ground"].z
sz = (body_mid.z - ground_body) / (bp_mid.z / 1000.0)  # BodyParts3D ground is z = 0 (mm)
print("ALIGN sx", round(sx * 1000, 3), "sz", round(sz, 3), "heads", hL, hR)
# MakeHuman rig joints sit wider than real hip centres, so scale uniformly by stature instead.
M = Matrix.Translation(body_mid) @ Matrix.Diagonal((sz * 0.001, sz * 0.001, sz * 0.001, 1.0)) @ Matrix.Translation(-bp_mid)
for ob in bones.values():
    ob.data.transform(M)
    ob.data.update()

anchor_hip = M @ hL
# Bring the bones 1.5 cm forward so the spinous processes stay inside the back.
fwd = Matrix.Translation(Vector((0, -0.015, 0)))
for ob in bones.values():
    ob.data.transform(fwd); ob.data.update()
anchor_hip = fwd @ anchor_hip

# The body stands with legs apart: swing each femur about its head so its lower end meets the knee joint.
def distal_center(ob):
    vs = verts_world(ob); zmin = min(v.z for v in vs)
    low = [v for v in vs if v.z < zmin + 0.03]
    return sum(low, Vector((0, 0, 0))) / len(low)
for side, ob, head_bp in (("l", bones["bone_femur_L"], hL), ("r", bones["bone_femur_R"], hR)):
    head = fwd @ (M @ head_bp)
    knee = joints[f"joint-{side}-knee"]
    a = (distal_center(ob) - head).normalized(); b = (knee - head).normalized()
    R = a.rotation_difference(b).to_matrix().to_4x4()
    ob.data.transform(Matrix.Translation(head) @ R @ Matrix.Translation(-head)); ob.data.update()
    print("SWING", side, round(a.angle(b) * 57.3, 1), "deg")
l1 = bones["bone_L1"]; vs = verts_world(l1)
anchor_l1 = sum(vs, Vector((0, 0, 0))) / len(vs)
print("ANCHOR hip", tuple(round(c, 3) for c in anchor_hip), "L1", tuple(round(c, 3) for c in anchor_l1))

# ---------- tidy, merge, decimate ----------
def join(names, new):
    obs = [bones[n] for n in names]
    bpy.ops.object.select_all(action="DESELECT")
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    bpy.ops.object.join()
    obs[0].name = new
    return obs[0]

spine = join(["bone_T12", "bone_L2", "bone_L3", "bone_L4", "bone_L5", "disc_T12", "disc_L1", "disc_L2", "disc_L3", "disc_L4"], "spine")
pelvis = join(["bone_sacrum", "bone_hip_L", "bone_hip_R"], "pelvis")
out = {"body": body, "spine": spine, "pelvis": pelvis, "L1": bones["bone_L1"], "femur_L": bones["bone_femur_L"], "femur_R": bones["bone_femur_R"]}
for name, ob in out.items():
    ob.name = name
    ob.data.name = name
    if name != "body":
        mod = ob.modifiers.new("dec", "DECIMATE"); mod.ratio = 0.22 if name != "spine" else 0.12
    bpy.context.view_layer.objects.active = ob
    for m in list(ob.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)
    for p in ob.data.polygons:
        p.use_smooth = True
    if name != "body":
        bpy.ops.object.select_all(action="DESELECT"); ob.select_set(True)
        bpy.ops.object.shade_auto_smooth(angle=1.0) if hasattr(bpy.ops.object, "shade_auto_smooth") else None
    print("TRIS", name, sum(len(p.vertices) - 2 for p in ob.data.polygons))

# feet on the ground at z = 0
shift = Vector((0, 0, -ground_body))
for ob in out.values():
    ob.data.transform(Matrix.Translation(shift)); ob.data.update()
anchor_hip += shift; anchor_l1 += shift
for n, p in (("anchor_hip_left", anchor_hip), ("anchor_L1", anchor_l1)):
    e = bpy.data.objects.new(n, None); e.location = p; bpy.context.collection.objects.link(e)

bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", use_selection=False, export_yup=True,
                          export_materials="NONE", export_normals=True, export_texcoords=False, export_apply=True, export_attributes=True)
print("WROTE", OUT, os.path.getsize(OUT))

# ---------- preview render (workbench, clay) ----------
scene = bpy.context.scene
scene.render.engine = "BLENDER_WORKBENCH"
sh = scene.display.shading
sh.light = "STUDIO"; sh.color_type = "SINGLE"; sh.single_color = (0.75, 0.74, 0.72)
sh.show_cavity = True; sh.show_shadows = MODE != "xray"
if MODE == "xray":
    sh.show_xray = True; sh.xray_alpha = 0.35
for name in ("femur_L", "femur_R", "pelvis", "spine", "L1"):
    out[name].hide_render = MODE != "xray"
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); bpy.context.collection.objects.link(cam)
cam.location = (0, 4.2, 0.95); cam.rotation_euler = (1.5708, 0, 3.14159)  # from behind (+y), looking at -y
cam.data.lens = 50; scene.camera = cam
scene.render.resolution_x, scene.render.resolution_y = 600, 900
scene.world = bpy.data.worlds.new("w")
scene.render.filepath = OUT.replace(".glb", f"-{MODE}.png")
bpy.ops.render.render(write_still=True)
print("RENDER", scene.render.filepath)
