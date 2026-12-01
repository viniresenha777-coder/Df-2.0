#!/usr/bin/env python3
"""Render the supplied Evento Bug models into the game's 8-direction atlases.

Run with Python 3.12, Pillow and usd-core==25.11 installed, plus Blender 4.3+:
  python tools/render-evento-bug-assets.py --sources /path/to/uploads --work /tmp/fm-bug

Original models are not copied into the repository. USD geometry is transferred
through an intermediate JSON so Blender builds without USD support also work.
The authored geometry, texture coordinates and materials remain the source of
the final images. Static enemies receive modest procedural movement/attack
poses. The Wendigo retains its supplied armature and idle animation.
"""
from pathlib import Path
import argparse
import json
import math
import subprocess
import sys
import zipfile

MODELS = {
    'hollowhop': ('the_hollowhop_easter_bunny_-_monster.zip', 'scene.gltf'),
    'wendigo': ('wendingo_idle.zip', 'scene.gltf'),
    'halloween': ('Happy_Halloween.usdz', 'scene.usdc'),
    'coffin': ('Halloween_Coffin_pack.usdz', 'scene.usdc'),
    'horror_cup': ('Horror_Cup.usdz', 'scene.usdc'),
}
FRAME_NAMES = ['idle', 'move_0', 'move_1', 'move_2', 'move_3', 'windup', 'strike', 'death']
FRAME_SIZE = 240
PIVOT = (120, 180)


def options():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--sources', type=Path)
    p.add_argument('--work', type=Path, required=True)
    p.add_argument('--output', type=Path, default=Path(__file__).resolve().parents[1] / 'img/evento_bug')
    p.add_argument('--blender', default='blender')
    p.add_argument('--assets', nargs='+', choices=MODELS, default=list(MODELS))
    p.add_argument('--directions', nargs='+', type=int, default=list(range(8)))
    p.add_argument('--samples', type=int, default=32)
    p.add_argument('--threads', type=int, default=4)
    p.add_argument('--worker', action='store_true')
    p.add_argument('--skip-render', action='store_true')
    return p.parse_args(argv)


def extract_sources(args):
    if args.sources is None:
        raise SystemExit('--sources must point to the user-provided archives')
    for name in args.assets:
        archive, _ = MODELS[name]
        target = args.work / Path(archive).stem
        target.mkdir(parents=True, exist_ok=True)
        with zipfile.ZipFile(args.sources / archive) as z:
            for entry in z.infolist():
                if not (target / entry.filename).resolve().is_relative_to(target.resolve()):
                    raise ValueError('Archive member escapes its destination')
            z.extractall(target)


def usd_geometry_json(source, target):
    from pxr import Usd, UsdGeom, UsdShade, Gf
    stage = Usd.Stage.Open(str(source))
    cache = UsdGeom.XformCache()
    up_axis = UsdGeom.GetStageUpAxis(stage)

    def axis(v):
        return [float(v[0]), float(-v[2]), float(v[1])] if up_axis == 'Y' else list(map(float, v))

    def value(inp):
        connection = inp.GetConnectedSource()
        if connection:
            tex = UsdShade.Shader(connection[0].GetPrim())
            asset = tex.GetInput('file').Get()
            if asset:
                path = Path(asset.resolvedPath or source.parent / asset.path).resolve()
                if not path.is_relative_to(source.parent.resolve()):
                    raise ValueError('Texture reference escapes supplied model')
                return {'file': str(path)}
        val = inp.Get()
        if val is None or isinstance(val, (float, int, str, bool)):
            return val
        return list(val)

    data = {'metadata': stage.GetRootLayer().customLayerData, 'materials': {}, 'meshes': []}
    for prim in stage.Traverse():
        if prim.IsA(UsdShade.Material):
            connection = UsdShade.Material(prim).GetSurfaceOutput().GetConnectedSource()
            if connection:
                shader = UsdShade.Shader(connection[0].GetPrim())
                data['materials'][str(prim.GetPath())] = {str(i.GetBaseName()): value(i) for i in shader.GetInputs()}
        if not prim.IsA(UsdGeom.Mesh):
            continue
        mesh = UsdGeom.Mesh(prim)
        matrix = cache.GetLocalToWorldTransform(prim)
        normal_matrix = matrix.GetInverse().GetTranspose()
        points = [axis(matrix.Transform(Gf.Vec3d(v))) for v in mesh.GetPointsAttr().Get()]
        faces, cursor = [], 0
        indices = list(mesh.GetFaceVertexIndicesAttr().Get())
        for count in mesh.GetFaceVertexCountsAttr().Get():
            faces.append(indices[cursor:cursor + count])
            cursor += count
        uv, interpolation = None, None
        for pv in UsdGeom.PrimvarsAPI(prim).GetPrimvars():
            if pv.GetPrimvarName() in ('st', 'st0', 'uv'):
                uv = [list(v) for v in pv.ComputeFlattened()]
                interpolation = str(pv.GetInterpolation())
                break
        normals = mesh.GetNormalsAttr().Get()
        transformed_normals = [axis(normal_matrix.TransformDir(Gf.Vec3d(v)).GetNormalized()) for v in normals] if normals else None
        material, _ = UsdShade.MaterialBindingAPI(prim).ComputeBoundMaterial()
        data['meshes'].append({'name': prim.GetName(), 'points': points, 'faces': faces,
                               'uv': uv, 'uv_interp': interpolation, 'normals': transformed_normals,
                               'material': str(material.GetPath())})
    target.write_text(json.dumps(data, separators=(',', ':')))


def import_usd_json(source):
    import bpy
    data = json.loads(source.read_text())
    materials = {}
    for key, inputs in data['materials'].items():
        mat = bpy.data.materials.new(key.rsplit('/', 1)[-1])
        mat.use_nodes = True
        materials[key] = mat
        nodes, links = mat.node_tree.nodes, mat.node_tree.links
        principled = nodes.get('Principled BSDF')

        def assign(src, dst, color=False):
            val = inputs.get(src)
            if isinstance(val, dict) and val.get('file'):
                tex = nodes.new('ShaderNodeTexImage')
                tex.image = bpy.data.images.load(val['file'], check_existing=True)
                if not color:
                    tex.image.colorspace_settings.name = 'Non-Color'
                links.new(tex.outputs['Color'], principled.inputs[dst])
                return tex
            if val is not None:
                principled.inputs[dst].default_value = val + [1] if color and len(val) == 3 else val
            return None

        base = assign('diffuseColor', 'Base Color', True)
        assign('metallic', 'Metallic')
        assign('roughness', 'Roughness')
        assign('emissiveColor', 'Emission Color', True)
        principled.inputs['Emission Strength'].default_value = 1
        if isinstance(inputs.get('normal'), dict):
            tex = nodes.new('ShaderNodeTexImage')
            tex.image = bpy.data.images.load(inputs['normal']['file'], check_existing=True)
            tex.image.colorspace_settings.name = 'Non-Color'
            normal = nodes.new('ShaderNodeNormalMap')
            links.new(tex.outputs['Color'], normal.inputs['Color'])
            links.new(normal.outputs['Normal'], principled.inputs['Normal'])
        if base and isinstance(inputs.get('occlusion'), dict):
            ao = nodes.new('ShaderNodeTexImage')
            ao.image = bpy.data.images.load(inputs['occlusion']['file'], check_existing=True)
            ao.image.colorspace_settings.name = 'Non-Color'
            mix = nodes.new('ShaderNodeMixRGB')
            mix.blend_type = 'MULTIPLY'
            mix.inputs[0].default_value = 1
            links.new(base.outputs['Color'], mix.inputs[1])
            links.new(ao.outputs['Color'], mix.inputs[2])
            links.new(mix.outputs['Color'], principled.inputs['Base Color'])
    for item in data['meshes']:
        mesh = bpy.data.meshes.new(item['name'])
        mesh.from_pydata(item['points'], [], item['faces'])
        mesh.update()
        obj = bpy.data.objects.new(item['name'], mesh)
        bpy.context.scene.collection.objects.link(obj)
        if item['material'] in materials:
            mesh.materials.append(materials[item['material']])
        if item['uv']:
            uv = mesh.uv_layers.new(name='UVMap')
            for loop in mesh.loops:
                uv.data[loop.index].uv = item['uv'][loop.index if item['uv_interp'] == 'faceVarying' else loop.vertex_index]
        for polygon in mesh.polygons:
            polygon.use_smooth = True
        normals = item['normals']
        if normals:
            if len(normals) == len(mesh.vertices):
                mesh.normals_split_custom_set_from_vertices(normals)
            elif len(normals) == len(mesh.loops):
                mesh.normals_split_custom_set(normals)
    return data['metadata']


def visible_meshes():
    import bpy
    return [o for o in bpy.context.scene.objects if o.type == 'MESH' and not o.hide_render]


def bounds():
    import bpy
    from mathutils import Vector
    bpy.context.view_layer.update()
    graph = bpy.context.evaluated_depsgraph_get()
    points = [o.evaluated_get(graph).matrix_world @ Vector(v) for o in visible_meshes()
              for v in o.evaluated_get(graph).bound_box]
    return Vector([min(p[i] for p in points) for i in range(3)]), Vector([max(p[i] for p in points) for i in range(3)])


def prepare_model(name, args):
    import bpy
    from mathutils import Matrix, Vector
    bpy.ops.wm.read_factory_settings(use_empty=True)
    archive, member = MODELS[name]
    source = args.work / Path(archive).stem / member
    metadata = {}
    if source.suffix == '.gltf':
        bpy.ops.import_scene.gltf(filepath=str(source))
    else:
        metadata = import_usd_json(args.work / (name + '.json'))
    scene = bpy.context.scene
    scene.frame_set(1)
    for obj in list(scene.objects):
        if obj.type == 'MESH' and obj.name == 'Icosphere' and not obj.data.materials:
            obj.hide_render = True
        if name == 'coffin' and obj.type == 'MESH' and (not obj.data.materials or obj.data.materials[0].name != 'material_1'):
            bpy.data.objects.remove(obj, do_unlink=True)
    root = bpy.data.objects.new('EVENT_BUG_ROOT', None)
    scene.collection.objects.link(root)
    if name == 'wendigo':
        inner = bpy.data.objects.new('SourceNormalization', None)
        scene.collection.objects.link(inner)
        for obj in list(scene.objects):
            if obj not in (root, inner) and obj.parent is None:
                obj.parent = inner
        lo, hi = bounds()
        scale = 6 / (hi.z - lo.z)
        inner.scale = (scale,) * 3
        inner.location = (-.5 * (lo.x + hi.x) * scale, -.5 * (lo.y + hi.y) * scale, -lo.z * scale)
        inner.parent = root
        rig = next(o for o in scene.objects if o.type == 'ARMATURE')
    else:
        rotation = Matrix.Rotation(-math.pi / 2, 4, 'Z') if name == 'hollowhop' else Matrix.Rotation(math.pi / 2, 4, 'X') if name == 'coffin' else Matrix.Identity(4)
        for obj in visible_meshes():
            world = rotation @ obj.matrix_world
            obj.parent = None
            obj.data.transform(world)
            obj.matrix_world = Matrix.Identity(4)
        lo, hi = bounds()
        # Tall speaker towers project above the head in diagonal windups.
        # Keep extra padding around that model without shifting its floor pivot.
        target_height = 5.65 if name == 'halloween' else 6
        scale = target_height / (hi.z - lo.z)
        normal = Matrix.Scale(scale, 4) @ Matrix.Translation(Vector((-.5 * (lo.x + hi.x), -.5 * (lo.y + hi.y), -lo.z)))
        for obj in visible_meshes():
            obj.data.transform(normal)
            obj.data.update()
            obj.parent = root
        # The bunny's supplied mesh has no skeleton. Keep its sculpt intact:
        # whole-body hops and a forward lunge avoid distorting thin fingers.
        rig = None
    bpy.context.view_layer.update()
    rest = {p.name: p.matrix_basis.copy() for p in rig.pose.bones} if rig else {}
    return root, rig, rest, metadata


def set_pose(name, frame, root, rig, rest):
    import bpy
    from mathutils import Matrix, Euler
    scene = bpy.context.scene
    root.location = (0, 0, 0)
    root.rotation_euler = (0, 0, 0)
    if rig:
        for bone in rig.pose.bones:
            bone.matrix_basis = rest[bone.name].copy()
    scene.frame_set([1, 1, 11, 21, 31, 1, 21, 1][frame] if name == 'wendigo' else 1)

    def rotate(bone_name, axis, angle):
        if rig and bone_name in rig.pose.bones:
            bone = rig.pose.bones[bone_name]
            bone.matrix_basis = bone.matrix_basis @ Matrix.Rotation(angle, 4, axis)

    if frame in (1, 2, 3, 4):
        phase = (frame - 1) * math.pi / 2
        swing = math.sin(phase)
        root.location.z = .035 + .055 * math.sin(phase * 2)
        root.rotation_euler.z = .035 * math.cos(phase)
        if name == 'hollowhop':
            root.location.z = [.02, .18, .34, .15][frame - 1]
            root.rotation_euler.x = [-.025, -.07, 0, .075][frame - 1]
        elif name == 'wendigo':
            rotate('L_leg_058', 'X', swing * .25)
            rotate('L_leg1_062', 'X', -swing * .25)
            rotate('L_knee_059', 'X', max(0, -swing) * .30)
            rotate('L_knee1_063', 'X', max(0, swing) * .30)
            rotate('L_Shoulder_07', 'X', -swing * .18)
            rotate('R_Shoulder_032', 'X', swing * .18)
        else:
            root.rotation_euler.y = swing * (.07 if name == 'coffin' else .025)
    if frame in (5, 6):
        strike = frame == 6
        root.rotation_euler.x = .21 if strike else -.12
        if name == 'coffin':
            root.rotation_euler.x = .32 if strike else -.18
            root.location.z = .15 if strike else .25
        elif name == 'hollowhop':
            root.rotation_euler.x = .30 if strike else -.16
            root.location.y = -.25 if strike else .10
            root.location.z = .14 if strike else .05
        elif name == 'wendigo':
            rotate('L_Shoulder_07', 'X', -.8 if strike else -.4)
            rotate('R_Shoulder_032', 'X', -.8 if strike else -.4)
            rotate('L_Elbow_08', 'X', -.2 if strike else -.6)
            rotate('R_Elbow_033', 'X', -.2 if strike else -.6)
    if name == 'coffin' and frame != 7:
        root.location.z += .13
    if frame == 7:
        root.rotation_euler.x = -math.pi / 2
    return root.rotation_euler.copy()


def lighting(scene, samples):
    import bpy
    from mathutils import Vector
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = samples
    scene.cycles.use_denoising = False  # Portable to Blender builds without OIDN.
    scene.render.resolution_x = FRAME_SIZE
    scene.render.resolution_y = FRAME_SIZE
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.render.image_settings.color_depth = '8'
    scene.world = bpy.data.worlds.new('EventWorld')
    scene.world.use_nodes = True
    scene.world.node_tree.nodes['Background'].inputs['Color'].default_value = (.50, .55, .65, 1)
    scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value = .65
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    for name, location, energy, color, size in [
        ('Key', (-6, -7, 11), 1500, (1, .83, .70), 7),
        ('Fill', (7, -3, 6), 850, (.65, .8, 1), 6),
        ('Rim', (1, 7, 10), 1800, (.7, .85, 1), 5),
    ]:
        data = bpy.data.lights.new(name, 'AREA')
        data.energy, data.color, data.size = energy, color, size
        obj = bpy.data.objects.new(name, data)
        scene.collection.objects.link(obj)
        obj.location = location
        obj.rotation_euler = (Vector((0, 0, 3)) - obj.location).to_track_quat('-Z', 'Y').to_euler()
    data = bpy.data.cameras.new('SpriteCamera')
    camera = bpy.data.objects.new('SpriteCamera', data)
    scene.collection.objects.link(camera)
    scene.camera = camera
    data.type = 'ORTHO'
    data.ortho_scale = 8.4
    elevation = math.radians(35)
    target_z = data.ortho_scale * .25 / math.cos(elevation)
    camera.location = (0, -12, target_z + 12 * math.tan(elevation))
    camera.rotation_euler = (Vector((0, 0, target_z)) - camera.location).to_track_quat('-Z', 'Y').to_euler()


def render_worker(args):
    import bpy
    from mathutils import Matrix, Vector
    from bpy_extras.object_utils import world_to_camera_view
    args.output.mkdir(parents=True, exist_ok=True)
    for name in args.assets:
        root, rig, rest, source_metadata = prepare_model(name, args)
        scene = bpy.context.scene
        lighting(scene, args.samples)
        frames = args.work / 'frames' / name
        frames.mkdir(parents=True, exist_ok=True)
        if name == 'horror_cup':
            scene.render.resolution_x = scene.render.resolution_y = 512
            scene.camera.data.ortho_scale = 7.6
            scene.camera.location = (-12, 0, 8)
            scene.camera.rotation_euler = (Vector((0, 0, 3)) - scene.camera.location).to_track_quat('-Z', 'Y').to_euler()
            scene.render.filepath = str(frames / 'icon.png')
            bpy.ops.render.render(write_still=True)
        else:
            for direction in args.directions:
                if not 0 <= direction < 8:
                    raise ValueError('Direction must be 0..7')
                for frame in range(8):
                    pose = set_pose(name, frame, root, rig, rest)
                    facing = math.pi / 2 + direction * math.pi / 4
                    facing_matrix = Matrix.Rotation(facing, 4, 'Z')
                    root.location = facing_matrix @ root.location
                    root.rotation_euler = (facing_matrix @ pose.to_matrix().to_4x4()).to_euler()
                    if frame == 7:
                        lo, hi = bounds()
                        root.location += Vector((-.5 * (lo.x + hi.x), -.5 * (lo.y + hi.y), -lo.z))
                    scene.render.filepath = str(frames / f'{direction}-{frame}.png')
                    bpy.ops.render.render(write_still=True)
        anchor = world_to_camera_view(scene, scene.camera, Vector((0, 0, 0)))
        metadata = {'version': 1, 'asset': name, 'frameSize': FRAME_SIZE, 'columns': 8, 'rows': 8,
                    'pivot': {'x': PIVOT[0], 'y': PIVOT[1]},
                    'computedPivot': {'x': round(anchor.x * FRAME_SIZE, 4), 'y': round((1 - anchor.y) * FRAME_SIZE, 4)},
                    'frames': FRAME_NAMES, 'directionAnglesDegrees': [0, -45, -90, -135, 180, 135, 90, 45],
                    'sourceMetadata': source_metadata,
                    'animation': 'Supplied armature with procedural pose offsets' if name == 'wendigo' else 'Procedural poses of the supplied geometry'}
        (frames / 'metadata.json').write_text(json.dumps(metadata, indent=2))
        print('COMPLETED_ASSET', name, flush=True)


def pack(args):
    from PIL import Image
    import shutil
    args.output.mkdir(parents=True, exist_ok=True)
    for name in args.assets:
        frames = args.work / 'frames' / name
        if name == 'horror_cup':
            target = args.output.parent / 'mats/horror_cup.png'
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(frames / 'icon.png', target)
            continue
        atlas = Image.new('RGBA', (FRAME_SIZE * 8, FRAME_SIZE * 8))
        frame_bounds = []
        clipped = []
        for direction in range(8):
            row = []
            for frame in range(8):
                path = frames / f'{direction}-{frame}.png'
                if not path.exists():
                    row.append(None)
                    continue
                image = Image.open(path).convert('RGBA')
                box = image.getchannel('A').getbbox()
                row.append(box)
                if box and (box[0] == 0 or box[1] == 0 or box[2] == FRAME_SIZE or box[3] == FRAME_SIZE):
                    clipped.append((direction, frame))
                atlas.paste(image, (frame * FRAME_SIZE, direction * FRAME_SIZE))
            frame_bounds.append(row)
        if clipped:
            raise ValueError(f'{name}: clipped silhouettes at {clipped}')
        atlas.save(args.output / f'{name}-atlas.webp', 'WEBP', quality=90, method=6, exact=True)
        metadata = json.loads((frames / 'metadata.json').read_text())
        metadata['frameBounds'] = frame_bounds
        heights = [row[0][3] - row[0][1] for row in frame_bounds if row[0]]
        metadata['apparentHeight'] = round(sum(heights) / len(heights) / FRAME_SIZE, 4)
        metadata['atlas'] = f'{name}-atlas.webp'
        (args.output / f'{name}-atlas.json').write_text(json.dumps(metadata, indent=2))
        print('PACKED', name, 'height', metadata['apparentHeight'], 'bytes', (args.output / f'{name}-atlas.webp').stat().st_size)


def main():
    args = options()
    args.work.mkdir(parents=True, exist_ok=True)
    if args.worker:
        render_worker(args)
        return
    if not args.skip_render:
        extract_sources(args)
        for name in args.assets:
            archive, member = MODELS[name]
            if member.endswith('.usdc'):
                usd_geometry_json(args.work / Path(archive).stem / member, args.work / (name + '.json'))
        command = [args.blender, '--background', '--threads', str(args.threads), '--python', str(Path(__file__).resolve()), '--',
                   '--worker', '--work', str(args.work), '--output', str(args.output), '--samples', str(args.samples),
                   '--assets', *args.assets, '--directions', *map(str, args.directions)]
        subprocess.run(command, check=True)
    pack(args)


if __name__ == '__main__':
    main()
