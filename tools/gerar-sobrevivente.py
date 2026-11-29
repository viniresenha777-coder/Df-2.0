"""Renderiza o modelo GLB em oito direções, com uma pose parada e oito passos."""

import math
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

import bpy
import numpy as np
from mathutils import Vector


SIZE = 128
ROWS = 8
COLS = 9


def smoothstep(low, high, values):
    t = np.clip((values - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


def swing(y, z, pivot_z, angle):
    dy, dz = y, z - pivot_z
    sin, cos = np.sin(angle), np.cos(angle)
    return dy * cos - dz * sin, pivot_z + dy * sin + dz * cos


def pose_walk(rest, phase):
    x, y, z = rest.T
    side = np.where(x < 0, -1, 1)
    # Como nas poses do jogador, o ciclo começa com os pés afastados
    # e a perna de trás dobra o joelho antes de passar pela outra.
    stride = side * math.cos(phase)
    recovery = np.maximum(0, -side * math.sin(phase))
    arm = smoothstep(.105, .147, np.abs(x)) * smoothstep(.36, .44, z) * (1 - smoothstep(.73, .82, z))
    leg = (1 - smoothstep(.44, .57, z)) * smoothstep(.006, .036, np.abs(x)) * (1 - arm)
    elbow = -.42 * (1 - smoothstep(.53, .64, z))
    ay, az = swing(y, z, .60, elbow)
    ay, az = swing(ay, az, .76, .40 * stride)
    # Dobra a canela no joelho sem empurrar a bota para fora da perna.
    knee = .50 * recovery + .15 * np.maximum(0, -stride)
    knee_y, knee_z = swing(y, z, .27, knee)
    shin = 1 - smoothstep(.23, .32, z)
    leg_y = y + shin * (knee_y - y)
    leg_z = z + shin * (knee_z - z)
    hip = np.where(stride < 0, -.24, -.32) * stride
    ly, lz = swing(leg_y, leg_z, .51, hip)
    posed = rest.copy()
    posed[:, 1] += arm * (ay - y) + leg * (ly - y) - .036 * smoothstep(.45, .90, z)
    posed[:, 2] += arm * (az - z) + leg * (lz - z) - .020 * abs(math.sin(phase))
    return posed


def render_atlas(source, output):
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    bpy.ops.import_scene.gltf(filepath=str(source))
    obj = next(o for o in bpy.context.scene.objects if o.type == "MESH")
    vertices = obj.data.vertices
    rest = np.empty((len(vertices), 3), dtype=np.float32)
    vertices.foreach_get("co", rest.ravel())

    scene = bpy.context.scene
    scene.render.engine = "BLENDER_WORKBENCH"
    shading = scene.display.shading
    shading.light = "STUDIO"
    shading.color_type = "TEXTURE"
    shading.show_specular_highlight = False
    shading.show_shadows = False
    shading.show_cavity = False
    shading.show_object_outline = False
    scene.render.film_transparent = True
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.resolution_x = scene.render.resolution_y = SIZE
    scene.render.resolution_percentage = 100

    camera = bpy.data.objects.new("Camera", bpy.data.cameras.new("Camera"))
    scene.collection.objects.link(camera)
    scene.camera = camera
    camera.data.type = "ORTHO"
    camera.data.ortho_scale = 1
    center = Vector((0, 0, .48))
    atlas = np.empty((ROWS * SIZE, COLS * SIZE, 4), dtype=np.float32)
    tile = np.empty((SIZE, SIZE, 4), dtype=np.float32)
    with TemporaryDirectory() as scratch:
        frame = Path(scratch) / "frame.png"
        scene.render.filepath = str(frame)
        for col in range(COLS):
            coords = rest if col == 0 else pose_walk(rest, (col - 1) * 2 * math.pi / (COLS - 1))
            vertices.foreach_set("co", np.ascontiguousarray(coords, dtype=np.float32).ravel())
            obj.data.update()
            for row in range(ROWS):
                # Mesma ordem de direções das folhas do personagem jogável.
                angle = (row - 2) * 2 * math.pi / ROWS
                camera.location = center + Vector((-3 * math.cos(angle), -3 * math.sin(angle), 3 * math.tan(math.radians(49))))
                camera.rotation_euler = (center - camera.location).to_track_quat("-Z", "Y").to_euler()
                bpy.ops.render.render(write_still=True)
                image = bpy.data.images.load(str(frame), check_existing=False)
                image.pixels.foreach_get(tile.ravel())
                bpy.data.images.remove(image)
                y = (ROWS - 1 - row) * SIZE
                atlas[y:y + SIZE, col * SIZE:(col + 1) * SIZE] = tile
    result = bpy.data.images.new("Sobrevivente", COLS * SIZE, ROWS * SIZE, alpha=True)
    result.pixels.foreach_set(atlas.ravel())
    result.file_format = "PNG"
    result.filepath_raw = str(output)
    result.save()


if __name__ == "__main__":
    src, dst = map(Path, sys.argv[sys.argv.index("--") + 1:])
    render_atlas(src, dst)
