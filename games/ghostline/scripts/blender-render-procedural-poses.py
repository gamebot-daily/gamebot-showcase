#!/usr/bin/env python3
"""Render Three-exported posed soldier GLBs (matches in-game procedural poses)."""
import bpy
import math
import os

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
ART = os.path.join(ROOT, 'test-artifacts')
POSED = os.path.join(ART, 'posed-lineup')

LINEUP_FILES = [
    'posed_runner_idle.glb',
    'posed_runner_run3.glb',
    'posed_runner_run9.glb',
    'posed_guard_idle.glb',
    'posed_guard_walk.glb',
    'posed_guard_run.glb',
]

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'BLENDER_EEVEE'
scene.render.resolution_x = 2400
scene.render.resolution_y = 900
world = bpy.data.worlds.new('World')
scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes['Background']
bg.inputs[0].default_value = (0.55, 0.55, 0.58, 1)
bg.inputs[1].default_value = 1.0

bpy.ops.object.light_add(type='SUN', location=(3, -4, 8))
bpy.context.object.data.energy = 2.4
bpy.ops.object.light_add(type='AREA', location=(-3, 2, 4))
bpy.context.object.data.energy = 320
bpy.context.object.data.size = 7

SPACING = 2.0
for i, fname in enumerate(LINEUP_FILES):
    path = os.path.join(POSED, fname)
    bpy.ops.object.select_all(action='DESELECT')
    bpy.ops.import_scene.gltf(filepath=path)
    for o in bpy.context.selected_objects:
        o.location.x += (i - 2.5) * SPACING

cameras = {
    'poses_front.png': ((0, -12, 3.2), (math.radians(88), 0, 0)),
    'poses_game.png': ((0, -10, 8.5), (math.radians(52), 0, 0)),
}

for fname, (loc, rot) in cameras.items():
    cam_data = bpy.data.cameras.new(fname)
    cam = bpy.data.objects.new(fname, cam_data)
    bpy.context.collection.objects.link(cam)
    cam.location = loc
    cam.rotation_euler = rot
    scene.camera = cam
    scene.render.filepath = os.path.join(ART, fname)
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(cam, do_unlink=True)

print('Rendered from posed GLBs:', list(cameras.keys()))