"""Render the bare figure that turns on the door: one still per step of half a turn, from
the back (the lumbar spine shows) to the front (the left hip shows), and where both places
are in each still. It is render_turn.py without the niche, on a transparent film, with the
bone windows off, world strength 0.14 and fill energy 3.

Run: blender -b --factory-startup --python render_bare.py -- <body.glb> <out dir> 900 48
then halftone each frame with tools/body/halftone.sh; see tools/door/README.md.

With a sixth argument, "bone", it renders only step 12 (pass 12 as the fifth) and only the
pelvis and the left femur, in the colours the app's body view gives them for the left hip.
That is the door's bone layer, which lies over still 12; tools/door/bone.sh runs it. Without
the argument, nothing renders differently.
The model is apps/web/public/models/body.glb. Its bones are CC BY-SA 2.1 Japan (BodyParts3D),
and so are the stills, which show them; see ATTRIBUTION.md beside them.
Blender is Z-up, so the model's (x, y, z) is (x, -z, y) here and the figure faces -Y.
"""
import json
import math
import os
import sys

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:]
GLB, OUT = argv[0], argv[1]
WIDTH = int(argv[2]) if len(argv) > 2 else 320
SAMPLES = int(argv[3]) if len(argv) > 3 else 48
ONLY = [int(n) for n in argv[4].split(",")] if len(argv) > 4 else None
BONE = len(argv) > 5 and argv[5] == "bone"
if BONE and ONLY != [12]:
    raise SystemExit("the bone layer is still 12 only: pass 12 before bone")
STEPS = 13
HEIGHT = round(WIDTH * 2)
# The line the body turns around, as in BodyModel.tsx.
AXIS = Vector((0.0, -0.05, 0.0))


def srgb(hex_color):
    value = hex_color.lstrip("#")
    parts = [int(value[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [p / 12.92 if p <= 0.04045 else ((p + 0.055) / 1.055) ** 2.4 for p in parts] + [1.0]


bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=GLB)
objects = {o.name: o for o in scene.objects}
anchors = {"spine-lumbar": objects["anchor_L1"].matrix_world.translation.copy(),
           "hip-left": objects["anchor_hip_left"].matrix_world.translation.copy()}
meshes = [o for o in scene.objects if o.type == "MESH"]

pivot = bpy.data.objects.new("pivot", None)
scene.collection.objects.link(pivot)
pivot.location = AXIS
bpy.context.view_layer.update()
for mesh in meshes:
    world = mesh.matrix_world.copy()
    mesh.parent = pivot
    mesh.matrix_parent_inverse = pivot.matrix_world.inverted()
    mesh.matrix_world = world

for polygon in objects["body"].data.polygons:
    polygon.use_smooth = True
smooth = objects["body"].modifiers.new("smooth", "SUBSURF")
smooth.levels = smooth.render_levels = 1


# Plaster that opens like a window around a place, so the bones show through it. The
# window is round as seen by the camera and soft at its edge.
def window(nodes, links, empty, radius_node):
    coords = nodes.new("ShaderNodeTexCoord")
    coords.object = empty
    flat = nodes.new("ShaderNodeVectorMath")
    flat.operation = "MULTIPLY"
    flat.inputs[1].default_value = (1.0, 0.0, 1.0)
    links.new(coords.outputs["Object"], flat.inputs[0])
    length = nodes.new("ShaderNodeVectorMath")
    length.operation = "LENGTH"
    links.new(flat.outputs[0], length.inputs[0])
    inside = nodes.new("ShaderNodeMapRange")
    inside.interpolation_type = "SMOOTHERSTEP"
    inside.inputs["To Min"].default_value = 1.0
    inside.inputs["To Max"].default_value = 0.0
    links.new(length.outputs["Value"], inside.inputs["Value"])
    inner = nodes.new("ShaderNodeMath")
    inner.operation = "MULTIPLY"
    inner.inputs[1].default_value = 0.38
    links.new(radius_node.outputs[0], inner.inputs[0])
    links.new(inner.outputs[0], inside.inputs["From Min"])
    links.new(radius_node.outputs[0], inside.inputs["From Max"])
    return inside.outputs["Result"]


empties = {}
for place in anchors:
    empty = bpy.data.objects.new(f"window_{place}", None)
    scene.collection.objects.link(empty)
    empties[place] = empty

plaster = bpy.data.materials.new("plaster")
plaster.use_nodes = True
nodes, links = plaster.node_tree.nodes, plaster.node_tree.links
nodes.clear()
output = nodes.new("ShaderNodeOutputMaterial")
surface = nodes.new("ShaderNodeBsdfPrincipled")
surface.inputs["Base Color"].default_value = srgb("#e3e3dc")
surface.inputs["Roughness"].default_value = 0.78
surface.inputs["Specular IOR Level"].default_value = 0.25
grain = nodes.new("ShaderNodeTexNoise")
grain.inputs["Scale"].default_value = 55.0
grain.inputs["Detail"].default_value = 4.0
where = nodes.new("ShaderNodeTexCoord")
links.new(where.outputs["Object"], grain.inputs["Vector"])
bump = nodes.new("ShaderNodeBump")
bump.inputs["Strength"].default_value = 0.10
bump.inputs["Distance"].default_value = 0.004
links.new(grain.outputs[0], bump.inputs["Height"])
links.new(bump.outputs["Normal"], surface.inputs["Normal"])
clear = nodes.new("ShaderNodeBsdfTransparent")
radii, opened = {}, None
for place, empty in empties.items():
    radius = nodes.new("ShaderNodeValue")
    radius.outputs[0].default_value = 0.0
    radii[place] = radius
    part = window(nodes, links, empty, radius)
    if opened is None:
        opened = part
    else:
        most = nodes.new("ShaderNodeMath")
        most.operation = "MAXIMUM"
        links.new(opened, most.inputs[0])
        links.new(part, most.inputs[1])
        opened = most.outputs[0]
veil = nodes.new("ShaderNodeMath")
veil.operation = "MULTIPLY"
veil.inputs[1].default_value = 0.93
links.new(opened, veil.inputs[0])
mix = nodes.new("ShaderNodeMixShader")
links.new(veil.outputs[0], mix.inputs["Fac"])
links.new(surface.outputs[0], mix.inputs[1])
links.new(clear.outputs[0], mix.inputs[2])
links.new(mix.outputs[0], output.inputs["Surface"])
body = objects["body"]
body.data.materials.clear()
body.data.materials.append(plaster)


for side in (-1, 1):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.0125, location=(side * 0.0300, -0.1240, 1.5440), segments=48, ring_count=24)
    eye = bpy.context.object
    eye.name = f"eye_{side}"
    for polygon in eye.data.polygons:
        polygon.use_smooth = True
    eye.data.materials.append(plaster)
    world_eye = eye.matrix_world.copy()
    eye.parent = pivot
    eye.matrix_parent_inverse = pivot.matrix_world.inverted()
    eye.matrix_world = world_eye


def bone_material(name, color):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    shader = next(n for n in material.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    shader.inputs["Base Color"].default_value = srgb(color)
    shader.inputs["Roughness"].default_value = 0.55
    shader.inputs["Specular IOR Level"].default_value = 0.35
    tree = material.node_tree
    end = next(n for n in tree.nodes if n.type == "OUTPUT_MATERIAL")
    place = tree.nodes.new("ShaderNodeNewGeometry")
    parts = tree.nodes.new("ShaderNodeSeparateXYZ")
    tree.links.new(place.outputs["Position"], parts.inputs[0])
    above = tree.nodes.new("ShaderNodeMath")
    above.operation = "GREATER_THAN"
    above.inputs[1].default_value = 0.6
    tree.links.new(parts.outputs["Z"], above.inputs[0])
    nothing = tree.nodes.new("ShaderNodeBsdfTransparent")
    choose = tree.nodes.new("ShaderNodeMixShader")
    tree.links.new(above.outputs[0], choose.inputs["Fac"])
    tree.links.new(nothing.outputs[0], choose.inputs[1])
    tree.links.new(shader.outputs[0], choose.inputs[2])
    tree.links.new(choose.outputs[0], end.inputs["Surface"])
    return material


bone, marked = bone_material("bone", "#f3ecd9"), bone_material("marked", "#5f9480")
for name in ("spine", "pelvis", "femur_L", "femur_R", "L1"):
    objects[name].data.materials.clear()
    objects[name].data.materials.append(marked if name == "L1" else bone)

joint = bone_material("joint", "#f3ecd9")
tree = joint.node_tree
shader = next(n for n in tree.nodes if n.type == "BSDF_PRINCIPLED")
near = tree.nodes.new("ShaderNodeTexCoord")
near.object = empties["hip-left"]
reach = tree.nodes.new("ShaderNodeVectorMath")
reach.operation = "LENGTH"
tree.links.new(near.outputs["Object"], reach.inputs[0])
blend = tree.nodes.new("ShaderNodeMapRange")
blend.interpolation_type = "SMOOTHSTEP"
blend.inputs["From Min"].default_value, blend.inputs["From Max"].default_value = 0.034, 0.044
tree.links.new(reach.outputs["Value"], blend.inputs["Value"])
tone = tree.nodes.new("ShaderNodeMix")
tone.data_type = "RGBA"
tree.links.new(blend.outputs["Result"], tone.inputs["Factor"])
colors = [socket for socket in tone.inputs if socket.type == "RGBA"]
colors[0].default_value, colors[1].default_value = srgb("#5f9480"), srgb("#f3ecd9")
mixed = next(socket for socket in tone.outputs if socket.type == "RGBA")
tree.links.new(mixed, shader.inputs["Base Color"])
objects["femur_L"].data.materials.clear()
objects["femur_L"].data.materials.append(joint)

# The bone layer's bones: lit and whole, as BodyModel.tsx draws them, without the cut below
# the hips that bone_material makes for the windows.
def plain_bone(name, color):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    shader = next(n for n in material.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    shader.inputs["Base Color"].default_value = srgb(color)
    shader.inputs["Roughness"].default_value = 0.6
    shader.inputs["Metallic"].default_value = 0.0
    return material


if BONE:
    # BONE and VERDIGRIS in BodyModel.tsx: the hip bone stays bone, the femur turns green.
    for name, color in (("pelvis", "#efece5"), ("femur_L", "#3f6f5f")):
        objects[name].data.materials.clear()
        objects[name].data.materials.append(plain_bone(f"layer_{name}", color))


def area(name, location, target, size, power, color):
    light = bpy.data.lights.new(name, "AREA")
    light.size, light.energy, light.color = size, power, srgb(color)[:3]
    holder = bpy.data.objects.new(name, light)
    holder.location = location
    holder.rotation_euler = (Vector(target) - Vector(location)).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(holder)
    return holder


area("key", (-2.3, -1.7, 2.8), (0, 0, 1.0), 1.0, 92, "#fffaf2")
area("fill", (2.2, -2.2, 1.2), (0, 0, 0.9), 2.2, 3, "#eef3f2")
world = bpy.data.worlds.new("world")
world.use_nodes = True
background = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
background.inputs["Color"].default_value = srgb("#f1f2f0")
background.inputs["Strength"].default_value = 0.14
scene.world = world
# A soft light of their own on the bones, which lie in the shade of the body.
inner = area("inner", (-0.5, -3.0, 1.5), (0, 0, 1.0), 0.5, 26, "#fff8ea")
# It shines on the bones only, and the body does not stand in its way.
lit = bpy.data.collections.new("lit")
for name in ("spine", "pelvis", "femur_L", "femur_R", "L1"):
    lit.objects.link(objects[name])
inner.light_linking.receiver_collection = lit
inner.light_linking.blocker_collection = lit

lens = bpy.data.cameras.new("camera")
lens.lens_unit = "FOV"
lens.sensor_fit = "VERTICAL"
lens.angle = math.radians(17)
camera = bpy.data.objects.new("camera", lens)
camera.location = (0.0, -6.55, 1.02)
camera.rotation_euler = (Vector((0.0, 0.0, 0.86)) - camera.location).to_track_quat("-Z", "Y").to_euler()
scene.collection.objects.link(camera)
scene.camera = camera

scene.render.engine = "CYCLES"
scene.cycles.samples = SAMPLES
scene.cycles.use_denoising = True
scene.cycles.transparent_max_bounces = 16
scene.render.resolution_x, scene.render.resolution_y = WIDTH, HEIGHT
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"
scene.render.film_transparent = True
scene.view_settings.view_transform = "Standard"
try:
    preferences = bpy.context.preferences.addons["cycles"].preferences
    preferences.compute_device_type = "METAL"
    preferences.get_devices()
    for device in preferences.devices:
        device.use = True
    scene.cycles.device = "GPU"
except Exception as error:  # A machine without Metal renders the same stills, only slower.
    print("rendering on the processor:", error)

track = []
for step in range(STEPS):
    # Step 0 is the back, the last step the front. The figure faces the camera at 0.
    angle = math.pi * (1 - step / (STEPS - 1))
    pivot.rotation_euler = (0.0, 0.0, angle)
    bpy.context.view_layer.update()
    turned = {}
    for place, point in anchors.items():
        at = pivot.matrix_world @ (point - AXIS)
        turned[place] = at
        empties[place].location = at
    back, front = math.cos(angle) < 0, math.cos(angle) > 0
    strength = max(0.0, (abs(math.cos(angle)) - 0.35) / 0.65)
    strength = strength * strength * (3 - 2 * strength)
    strength = 0.0
    radii["spine-lumbar"].outputs[0].default_value = 0.215 * strength if back else 0.0001
    radii["hip-left"].outputs[0].default_value = 0.15 * strength if front else 0.0001
    # A window needs something to be between the camera and the bones, and the
    # spine's lies behind the belly when the figure faces the camera.
    for name in ("spine", "L1"):
        objects[name].hide_render = not (back and strength > 0)
    objects["pelvis"].hide_render = strength == 0
    for name in ("femur_L", "femur_R"):
        objects[name].hide_render = not (front and strength > 0)
    # After the lines above, which hide the bones whenever the windows are shut.
    if BONE:
        for mesh in scene.objects:
            if mesh.type == "MESH":
                mesh.hide_render = mesh.name not in ("pelvis", "femur_L")
    points = {}
    for place, at in turned.items():
        seen = world_to_camera_view(scene, camera, at)
        points[place] = [round(seen.x, 4), round(1 - seen.y, 4)]
    track.append(points)
    if ONLY is not None and step not in ONLY:
        continue
    scene.render.filepath = os.path.join(OUT, f"{step:02d}.png")
    bpy.ops.render.render(write_still=True)
with open(os.path.join(OUT, "track.json"), "w", encoding="utf-8") as file:
    json.dump(track, file)
print("done")
