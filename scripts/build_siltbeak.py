"""Build Siltbeak's editable Blender scene and render its transparent sprite frames.

Run with Blender in background mode: blender -b -t 4 -P scripts/build_siltbeak.py
Append `-- --preview` for six composition checks and `-- --sprites` for the full atlas.
The full bake uses a local Python with Pillow for atlas packing.
"""

import argparse
import math
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory

import bpy
from mathutils import Matrix, Vector


ROOT = Path(__file__).resolve().parents[1]
MODEL = ROOT / 'artwork' / 'siltbeak' / 'Siltbeak.blend'
ATLAS = ROOT / 'src' / 'assets' / 'sprites' / 'siltbeak.png'
FRAME = 192
ANCHOR = 166
CELL_COUNT = 8
CLIENT_PYTHON = 'python'
CLIPS = ('Walk', 'Idle', 'Coil', 'Jab', 'Snag', 'Backwash', 'Defeat')
RIG = None
STAGE = None
PARTS = None
MATERIALS = {}


def vec(x, y, z):
    return Vector((x, y, z))


def color(hex_value):
    srgb = [int(hex_value[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(c / 12.92 if c < 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb)


def materials():
    palette = {
        'Slate': '586881', 'Back': '424e68', 'Wing': '39455f', 'Wing shadow': '293347',
        'Primary': '46536e', 'Coverts': '66758d', 'Feather light': '818ba1',
        'Ivory': 'efdbaf', 'Throat light': 'fae8c1', 'Throat shade': 'bd9e77',
        'Crest': '334160', 'Crest light': '4d5e7b', 'Eye mask': '283347',
        'Eye gold': 'ffb942', 'Pupil': '131a20', 'Glint': 'fff4d0',
        'Bill': 'c98535', 'Bill ridge': 'eaa84a', 'Bill base': 'a3652c',
        'Leg': '886543', 'Leg near': 'a38055', 'Scale': 'c39a64', 'Claw': '594738',
        'Cord': '554238', 'Brass': '957042', 'Brass edge': 'ba9354',
        'Glass': 'f9ac48', 'Lantern core': 'ffe2a0',
    }
    for name, hex_value in palette.items():
        material = bpy.data.materials.new(name)
        material.diffuse_color = (*color(hex_value), 1)
        surface = material.node_tree.nodes.get('Principled BSDF')
        surface.inputs['Base Color'].default_value = material.diffuse_color
        surface.inputs['Roughness'].default_value = 0.79
        if name in ('Brass', 'Brass edge'):
            surface.inputs['Metallic'].default_value = 0.48
        if name == 'Lantern core':
            surface.inputs['Emission Color'].default_value = material.diffuse_color
            surface.inputs['Emission Strength'].default_value = 0.8
        MATERIALS[name] = material


def collection(name):
    group = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(group)
    return group


def attach(obj, material_names, bone=None, smooth=True):
    for group in list(obj.users_collection):
        group.objects.unlink(obj)
    PARTS.objects.link(obj)
    obj.parent = STAGE
    for name in material_names:
        obj.data.materials.append(MATERIALS[name])
    for polygon in obj.data.polygons:
        polygon.use_smooth = smooth
    if bone:
        assign_weight(obj, bone, range(len(obj.data.vertices)), 1)
    return obj


def assign_weight(obj, bone, vertices, weight):
    group = obj.vertex_groups.get(bone) or obj.vertex_groups.new(name=bone)
    group.add(list(vertices), weight, 'REPLACE')
    if not obj.modifiers:
        deform = obj.modifiers.new('Siltbeak armature', 'ARMATURE')
        deform.object = RIG


def mesh(name, vertices, faces, surface, bone=None, smooth=True):
    data = bpy.data.meshes.new(name)
    data.from_pydata(vertices, [], faces)
    data.update()
    obj = bpy.data.objects.new(name, data)
    surfaces = [surface] if isinstance(surface, str) else surface
    return attach(obj, surfaces, bone, smooth)


def egg(name, center, radius, surface, bone, tilt=0):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=18, ring_count=12, location=center)
    obj = bpy.context.object
    obj.name = name
    obj.scale = radius
    obj.rotation_euler.y = tilt
    return attach(obj, [surface], bone)


def rod(name, a, b, base_radius, tip_radius, surface, bone, sides=10):
    a, b = Vector(a), Vector(b)
    bpy.ops.mesh.primitive_cone_add(vertices=sides, radius1=base_radius, radius2=tip_radius,
                                   depth=(b - a).length, location=(a + b) / 2)
    obj = bpy.context.object
    obj.name = name
    obj.rotation_euler = (b - a).to_track_quat('Z', 'Y').to_euler()
    return attach(obj, [surface], bone)


def catmull(a, b, c, d, t):
    return (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t**2
            + (3 * b - a - 3 * c + d) * t**3) / 2


def tube(name, points, widths, surfaces, bone=None, steps=5, sides=12):
    path = [Vector(p) for p in points]
    ring_centers, ring_widths = [], []
    for index, center in enumerate(path[:-1]):
        for step in range(steps):
            t = step / steps
            ring_centers.append(catmull(path[max(0, index - 1)], center, path[index + 1],
                                        path[min(len(path) - 1, index + 2)], t))
            ring_widths.append(widths[index] * (1 - t) + widths[index + 1] * t)
    ring_centers.append(path[-1])
    ring_widths.append(widths[-1])

    vertices, faces = [], []
    for i, center in enumerate(ring_centers):
        tangent = (ring_centers[min(i + 1, len(ring_centers) - 1)] - ring_centers[max(0, i - 1)]).normalized()
        lateral = tangent.cross(vec(0, 1, 0)).normalized()
        if lateral.length < 0.5:
            lateral = tangent.cross(vec(0, 0, 1)).normalized()
        lateral_depth = tangent.cross(lateral).normalized()
        for j in range(sides):
            angle = 2 * math.pi * j / sides
            vertices.append(center + lateral * (math.cos(angle) * ring_widths[i])
                            + lateral_depth * (math.sin(angle) * ring_widths[i] * 0.84))
            if i:
                next_j = (j + 1) % sides
                faces.append(((i - 1) * sides + j, (i - 1) * sides + next_j,
                              i * sides + next_j, i * sides + j))
    faces.append(tuple(reversed(range(sides))))
    faces.append(tuple(range(len(vertices) - sides, len(vertices))))
    obj = mesh(name, vertices, faces, surfaces, bone)
    return obj


def feather(name, start, end, breadth, normal, surface, bone):
    start, end, normal = Vector(start), Vector(end), Vector(normal).normalized()
    lateral = (end - start).cross(normal).normalized()
    widths = (0.09, 0.57, 0.90, 1.00, 0.84, 0.46, 0.02)
    vertices, faces = [], []
    for i, width in enumerate(widths):
        t = i / (len(widths) - 1)
        center = start.lerp(end, t) + normal * math.sin(math.pi * t) * breadth * 0.24
        for j in range(8):
            angle = 2 * math.pi * j / 8
            vertices.append(center + lateral * math.cos(angle) * breadth * width
                            + normal * math.sin(angle) * breadth * width * 0.24)
            if i:
                next_j = (j + 1) % 8
                faces.append(((i - 1) * 8 + j, (i - 1) * 8 + next_j, i * 8 + next_j, i * 8 + j))
    faces.append(tuple(reversed(range(8))))
    faces.append(tuple(range(len(vertices) - 8, len(vertices))))
    return mesh(name, vertices, [face[::-1] for face in faces], surface, bone)


NECK_REST = [vec(.09, 0, 1.31), vec(.28, 0, 1.64), vec(.19, 0, 1.94),
             vec(-.035, 0, 2.18), vec(.12, 0, 2.41)]
NECK_COIL = [vec(.09, 0, 1.31), vec(.31, 0, 1.49), vec(.13, 0, 1.67),
             vec(-.10, 0, 1.58), vec(.025, 0, 1.81)]
NECK_JAB = [vec(.09, 0, 1.31), vec(.43, 0, 1.28), vec(.70, 0, 1.19),
            vec(.85, 0, .96), vec(.96, 0, .71)]
NECK_FALL = [vec(.09, 0, .63), vec(.30, 0, .64), vec(.48, 0, .48),
             vec(.63, 0, .35), vec(.82, 0, .30)]
NECK_NAMES = [f'Neck {i + 1}' for i in range(4)]
LANTERN_ROOT = vec(.20, -.01, 1.31)
LANTERN_HOOK = vec(.38, -.01, 1.12)
BODY_REST = vec(-.25, 0, 1.26)


def limb_joints(side, walk, fall, bob):
    phase = walk + (0.5 if side == 1 else 0)
    stride = .28 * math.sin(phase * 2 * math.pi) if walk >= 0 else 0
    lift = .155 * max(0, math.cos(phase * 2 * math.pi)) if walk >= 0 else 0
    stagger = .09 * side
    hip = vec(-.23, .15 * side, 1.17 + bob - .60 * fall)
    ank = vec(-.20 + stagger + stride + fall * .36, .17 * side, .075 + lift)
    bend = vec(-1, 0, 0)
    axis = (ank - hip).normalized()
    bend = (bend - bend.dot(axis) * axis).normalized()
    separation = (ank - hip).length
    thigh, shin = .59, .65
    offset = (thigh * thigh - shin * shin + separation * separation) / (2 * separation)
    hock = hip + axis * offset + bend * math.sqrt(max(.008, thigh * thigh - offset * offset))
    return hip, hock, ank


def wing_joints(side, spread, bob, fall):
    shoulder = vec(-.07, side * .26, 1.49)
    elbow_offset = vec(-.37, side * .095, -.085)
    tip_offset = vec(-.84, side * .080, -.45)
    tilt = .20 if side < 0 else .30
    roll = 1.36 if side < 0 else 1.58
    unfold = (Matrix.Rotation(side * spread * .46, 3, 'Z')
              @ Matrix.Rotation(spread * tilt, 3, 'Y')
              @ Matrix.Rotation(side * spread * roll, 3, 'X'))
    shoulder.z += bob - .59 * fall
    tip_offset += (tip_offset - elbow_offset) * .19 * spread
    return shoulder, shoulder + unfold @ elbow_offset, shoulder + unfold @ tip_offset, unfold


def pose(coil=0, jab=0, pitch=0, spread=0, lean=0, fall=0, walk=-1, bob=0, swing=0):
    neck = [base.lerp(curled, coil).lerp(strike, jab).lerp(down, fall) for base, curled, strike, down
            in zip(NECK_REST, NECK_COIL, NECK_JAB, NECK_FALL)]
    neck = [point + vec(lean * (i / 4), 0, bob) for i, point in enumerate(neck)]
    body = BODY_REST + vec(lean * .28, 0, bob - .58 * fall)
    body_pitch = Matrix.Rotation(lean * -.38 + fall * .32, 3, 'Y')
    head_length = vec(.22, 0, 0)
    head_pitch = Matrix.Rotation(pitch, 3, 'Y')
    lantern_pivot = LANTERN_ROOT + vec(lean * .3, 0, bob - .53 * fall)
    hook = LANTERN_HOOK + vec(lean * .3 + swing * .07, 0, bob - .53 * fall)
    result = {'Body': (body, body + body_pitch @ vec(.5, 0, 0), body_pitch),
              'Head': (neck[-1], neck[-1] + head_pitch @ head_length, head_pitch),
              'Cord': (lantern_pivot, hook, None), 'Lantern': (hook, hook + vec(0, 0, -.22), None)}
    for i, name in enumerate(NECK_NAMES):
        result[name] = (neck[i], neck[i + 1], None)
    for side, label in ((-1, 'R'), (1, 'L')):
        hip, hock, ank = limb_joints(side, walk, fall, bob)
        lift = min(1, (ank.z - .075) * 4)
        toe_pitch = Matrix.Rotation(-lift * .40 + fall * .12, 3, 'Y')
        result[f'Thigh.{label}'] = (hip, hock, None)
        result[f'Shank.{label}'] = (hock, ank, None)
        result[f'Toes.{label}'] = (ank, ank + toe_pitch @ vec(.25, 0, 0), toe_pitch)
        shoulder, elbow, tip, unfold = wing_joints(side, spread, bob, fall)
        result[f'Wing shoulder.{label}'] = (shoulder, elbow, unfold)
        result[f'Wing tip.{label}'] = (elbow, tip, unfold)
    return result


REST = pose()


def make_rig():
    global RIG, STAGE
    controls = collection('01 · Rig')
    STAGE = bpy.data.objects.new('Sprite heading', None)
    STAGE.empty_display_type = 'PLAIN_AXES'
    STAGE.empty_display_size = .3
    controls.objects.link(STAGE)
    skeleton = bpy.data.armatures.new('Siltbeak pose controls')
    RIG = bpy.data.objects.new('Siltbeak rig', skeleton)
    RIG.parent = STAGE
    controls.objects.link(RIG)
    RIG.show_in_front = True
    bpy.context.view_layer.objects.active = RIG
    bpy.ops.object.mode_set(mode='EDIT')
    for name, (head, tail, _) in REST.items():
        bone = skeleton.edit_bones.new(name)
        bone.head, bone.tail = head, tail
    bpy.ops.object.mode_set(mode='OBJECT')
    joint_sets = {
        'Torso and head': ('Body', 'Head', *NECK_NAMES),
        'Lantern': ('Cord', 'Lantern'),
        'Wings': ('Wing shoulder.R', 'Wing tip.R', 'Wing shoulder.L', 'Wing tip.L'),
        'Legs': ('Thigh.R', 'Shank.R', 'Toes.R', 'Thigh.L', 'Shank.L', 'Toes.L'),
    }
    for name, joint_names in joint_sets.items():
        joint_set = skeleton.collections.new(name)
        for joint_name in joint_names:
            joint_set.assign(skeleton.bones[joint_name])
    for bone in RIG.pose.bones:
        bone.rotation_mode = 'QUATERNION'


def build_body():
    global PARTS
    PARTS = collection('02 · Body and neck')
    egg('Tapered slate torso', (-.29, 0, 1.27), (.54, .30, .37), 'Slate', 'Body', tilt=-.19)
    egg('Warm breast', (.00, 0, 1.27), (.33, .255, .32), 'Ivory', 'Body', tilt=-.36)
    egg('Hunched back', (-.33, 0, 1.42), (.47, .28, .26), 'Back', 'Body', tilt=-.19)
    for i in range(5):
        feather(f'Tail blade {i + 1}', (-.48, (i - 2) * .035, 1.27),
                (-1.04 + abs(i - 2) * .05, (i - 2) * .09, .87 + abs(i - 2) * .03),
                .074, vec(-.25, 0, 1), 'Wing shadow' if i % 2 else 'Wing', 'Body')
    neck = tube('Continuous ivory S-neck', NECK_REST, [.209, .163, .132, .123, .122],
                ['Ivory', 'Throat light', 'Throat shade'], steps=7, sides=16)
    for ring in range(29):
        target = ring / 7 - .5
        lower = max(0, min(3, math.floor(target)))
        upper = max(0, min(3, math.ceil(target)))
        weight = target - math.floor(target) if lower != upper else 0
        assign_weight(neck, NECK_NAMES[lower], range(ring * 16, (ring + 1) * 16), 1 - weight)
        if weight:
            assign_weight(neck, NECK_NAMES[upper], range(ring * 16, (ring + 1) * 16), weight)
    for polygon in neck.data.polygons[:-2]:
        radial = polygon.index % 16
        polygon.material_index = 1 if radial in (0, 1, 14, 15) else 2 if radial in (7, 8) else 0


def build_head():
    global PARTS
    PARTS = collection('03 · Head and crest')
    z = NECK_REST[-1].z
    egg('Ivory head', (.17, 0, z + .01), (.211, .117, .114), 'Ivory', 'Head', tilt=.13)
    egg('Pale cap', (.17, 0, z + .057), (.209, .106, .081), 'Throat light', 'Head', tilt=.1)
    for side, label in ((-1, 'R'), (1, 'L')):
        egg(f'Swept eye mask.{label}', (.193, .092 * side, z + .026), (.144, .037, .052),
            'Eye mask', 'Head', tilt=.20)
        egg(f'Gold iris.{label}', (.253, .123 * side, z + .029), (.044, .014, .040), 'Eye gold', 'Head')
        egg(f'Pupil.{label}', (.260, .135 * side, z + .029), (.023, .008, .025), 'Pupil', 'Head')
        egg(f'Eye catchlight.{label}', (.268, .143 * side, z + .043), (.010, .004, .010), 'Glint', 'Head')
    for i, (base, tail) in enumerate(((.02, -.48), (-.02, -.52), (.04, -.39))):
        y = (i - 1) * .068
        tube(f'Crest quill {i + 1}', [(base, y, z + .095), (-.18, y * 1.45, z + .148 - i * .02),
                                    (tail, y * 1.55, z + .012 - i * .036)],
             [.040, .024, .003], ['Crest light' if i == 0 else 'Crest'], 'Head', sides=8)

    for jaw, lower in (('Upper bill', False), ('Lower bill', True)):
        vertices = []
        for x, width, height, seam in ((.29, .076, .074, -.012), (.47, .058, .062, -.024),
                                       (.67, .034, .034, -.047), (.87, .002, .003, -.066)):
            seam += -.009 if lower else 0
            vertices.extend([(x, -width, z + seam), (x, 0, z + seam + height * (-.39 if lower else 1)),
                             (x, width, z + seam)])
        faces = [(0, 2, 1), (9, 10, 11)]
        for a in (0, 3, 6):
            faces.extend([(a, a + 1, a + 4, a + 3), (a + 1, a + 2, a + 5, a + 4),
                          (a + 2, a, a + 3, a + 5)])
        if not lower:
            faces = [face[::-1] for face in faces]
        obj = mesh(jaw, vertices, faces, ['Bill' if lower else 'Bill ridge', 'Bill base'], 'Head', False)
        for polygon in obj.data.polygons[2:]:
            polygon.material_index = int(polygon.index % 3 == 1)
    for side in (-1, 1):
        egg('Bill nostril', (.382, .053 * side, z + .033), (.037, .009, .009), 'Bill base', 'Head', tilt=.11)


def build_wings():
    global PARTS
    PARTS = collection('04 · Layered wings')
    for side, label in ((-1, 'R'), (1, 'L')):
        normal = vec(0, side, .21)
        shoulder = f'Wing shoulder.{label}'
        tip = f'Wing tip.{label}'
        egg(f'Wing shoulder mantle.{label}', (-.235, side * .244, 1.431),
            (.355, .149, .208), 'Wing', shoulder, tilt=-.43)
        for i in range(5):
            feather(f'Outer primary {i + 1}.{label}',
                    (-.32 - i * .065, side * (.322 + i * .006), 1.455 - i * .016),
                    (-.45 - i * .137, side * (.303 - i * .010), .889 + i * .021),
                    .099 + i * .005, normal, 'Primary' if i % 2 else 'Wing shadow', tip)
        for i in range(5):
            feather(f'Secondary {i + 1}.{label}',
                    (-.12 - i * .104, side * (.322 + i * .013), 1.527 - i * .022),
                    (-.37 - i * .116, side * (.377 - i * .004), 1.096 + i * .011),
                    .099, normal, 'Wing' if i % 2 else 'Primary', shoulder)
        for i in range(5):
            feather(f'Rounded covert {i + 1}.{label}',
                    (-.035 - i * .115, side * (.31 + i * .006), 1.60 - i * .019),
                    (-.26 - i * .112, side * (.416 - i * .009), 1.285 - i * .009),
                    .086, normal, 'Coverts' if i % 2 else 'Feather light', shoulder)


def build_legs():
    global PARTS
    PARTS = collection('05 · Grounded legs')
    for side, label in ((-1, 'R'), (1, 'L')):
        hip, hock, ankle = limb_joints(side, -1, 0, 0)
        thigh, shank, foot = f'Thigh.{label}', f'Shank.{label}', f'Toes.{label}'
        surface = 'Leg near' if label == 'R' else 'Leg'
        tube(f'Feathered thigh.{label}', [hip, hip.lerp(hock, .32), hip.lerp(hock, .64)],
             [.117, .090, .044], ['Back'], thigh)
        rod(f'Upper leg.{label}', hip, hock, .066, .042, surface, thigh)
        egg(f'Hock joint.{label}', hock, (.054, .051, .063), surface, shank)
        rod(f'Lower leg.{label}', hock, ankle, .042, .030, surface, shank)
        for i in range(1, 8):
            center = hock.lerp(ankle, i / 9) + vec(-.027, -.007, 0)
            egg(f'Scale {i}.{label}', center, (.019, .019, .022), 'Scale', shank, tilt=.25)
        egg(f'Foot pad.{label}', ankle, (.072, .048, .044), surface, foot)
        for i, (x, y) in enumerate(((.25, -.12), (.32, -.008), (.24, .115), (-.11, .06))):
            toe = ankle + vec(x, y, -.042)
            tube(f'Toe {i + 1}.{label}', [ankle, ankle.lerp(toe, .42) - vec(0, 0, .016), toe],
                 [.032, .025, .013], [surface], foot, sides=8)
            nail_end = toe + vec(.048 if x > 0 else -.046, y * .13, -.016)
            rod(f'Claw {i + 1}.{label}', toe, nail_end, .018, .002, 'Claw', foot, sides=8)


def build_lantern():
    global PARTS
    PARTS = collection('06 · Brass lantern')
    for side in (-1, 1):
        tube('Reed harness', [(0.087, side * .03, 1.527), (.16, side * .165, 1.437),
                             (.273, side * .117, 1.261), LANTERN_HOOK],
             [.018, .019, .019, .013], ['Cord'], 'Cord', sides=8)
    top = LANTERN_HOOK - vec(0, 0, .03)
    egg('Hanger bead', LANTERN_HOOK, (.034, .030, .033), 'Brass edge', 'Lantern')
    rod('Capped roof', top - vec(0, 0, .071), top, .090, .032, 'Brass', 'Lantern', sides=12)
    rod('Glazed barrel', top - vec(0, 0, .210), top - vec(0, 0, .074), .071, .060,
        'Glass', 'Lantern', sides=12)
    egg('Lit heart', top - vec(0, .053, .141), (.040, .022, .063), 'Lantern core', 'Lantern')
    for i in range(6):
        angle = i * 2 * math.pi / 6
        radial = vec(math.cos(angle), math.sin(angle), 0)
        rod(f'Cage rib {i + 1}', top + radial * .074 - vec(0, 0, .208),
            top + radial * .074 - vec(0, 0, .075), .010, .010, 'Brass', 'Lantern', sides=6)
    for label, z in (('Roof rim', .071), ('Foot rim', .214)):
        rod(label, top - vec(0, 0, z + .012), top - vec(0, 0, z - .012), .088, .086,
            'Brass edge', 'Lantern', sides=12)
    egg('Bottom finial', top - vec(0, 0, .235), (.045, .044, .027), 'Brass', 'Lantern')


def keyframe(frame, positions):
    for name, (head, tail, turn) in positions.items():
        bone = RIG.pose.bones[name]
        rest = bone.bone.matrix_local
        rest_head, rest_tail, _ = REST[name]
        before, after = rest_tail - rest_head, tail - head
        if turn is None:
            turn = before.rotation_difference(after).to_matrix()
        length = after.length / before.length
        basis = rest.inverted() @ Matrix.Translation(head) @ turn.to_4x4() @ rest.to_3x3().to_4x4()
        bone.matrix_basis = basis @ Matrix.Diagonal((1, length, 1, 1))
        bone.keyframe_insert('location', frame=frame, group=name)
        bone.keyframe_insert('rotation_quaternion', frame=frame, group=name)
        bone.keyframe_insert('scale', frame=frame, group=name)


def key_clips(scene):
    for i in range(CELL_COUNT):
        t = i / (CELL_COUNT - 1)
        wave = math.sin(t * 2 * math.pi)
        keyframe(1 + i, pose(walk=i / CELL_COUNT, bob=.030 * math.cos(i / CELL_COUNT * 4 * math.pi),
                             lean=.10, pitch=.075 * wave, swing=wave))
        keyframe(9 + i, pose(bob=.015 * wave, pitch=.028 * wave, swing=.3 * wave))
        keyframe(17 + i, pose(coil=.92 * t, pitch=.44 * t, spread=.13 * t, lean=-.085 * t, swing=-t * .35))
        strike = (0, .30, .76, 1, 1, 1, 1, 1)[i]
        keyframe(25 + i, pose(coil=(1 - strike) * .92, jab=strike, pitch=.44 + .57 * strike,
                              spread=.13 + .28 * strike, lean=.04 * strike, swing=.85 * strike))
        pull = (0, .05, .12, .033, .09, .03, .09, .01)[i]
        keyframe(33 + i, pose(jab=1, pitch=1.01 + pull, spread=.41 + pull * 1.3, lean=.035,
                              bob=pull * .35, swing=.5 * wave))
        wing = (0, .19, .35, .57, .84, .98, 1, 1)[i]
        keyframe(41 + i, pose(coil=.22 * wing, spread=wing, pitch=-.13 * wing, bob=.061 * wing,
                              lean=-.22 * wing, swing=-.72 * wing))
        fall = (0, .07, .25, .46, .70, .90, 1, 1)[i]
        keyframe(49 + i, pose(fall=fall, pitch=.36 * fall, spread=.32 * math.sin(fall * math.pi / 2),
                              lean=-.28 * fall, swing=.42 * wave))
    RIG.animation_data.action.name = 'Siltbeak | Sprite motion library'
    for i, name in enumerate(CLIPS):
        scene.timeline_markers.new(name, frame=i * CELL_COUNT + 1)
    scene.frame_start, scene.frame_end, scene.render.fps = 1, 56, 12


def configure_scene():
    scene = bpy.context.scene
    scene.name = 'Siltbeak | Sprite Stage'
    stage = collection('07 · Sprite stage')
    camera = bpy.data.objects.new('Orthographic sprite camera', bpy.data.cameras.new('Orthographic sprite camera'))
    stage.objects.link(camera)
    camera.data.type = 'ORTHO'
    camera.data.ortho_scale = 3.06
    distance = vec(0, -8, 4)
    camera.rotation_euler = (-distance).to_track_quat('-Z', 'Y').to_euler()
    up = camera.rotation_euler.to_matrix() @ vec(0, 1, 0)
    camera.location = distance + up * ((ANCHOR - FRAME / 2) * camera.data.ortho_scale / FRAME)
    scene.camera = camera
    scene.render.engine = 'BLENDER_WORKBENCH'
    scene.render.film_transparent = True
    scene.render.resolution_x, scene.render.resolution_y, scene.render.resolution_percentage = FRAME, FRAME, 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.render.image_settings.compression = 45
    shading = scene.display.shading
    shading.light = 'STUDIO'
    shading.studio_light = 'paint.sl'
    shading.color_type = 'MATERIAL'
    shading.show_shadows = False
    shading.show_cavity = True
    shading.cavity_type = 'BOTH'
    shading.cavity_ridge_factor = .65
    shading.cavity_valley_factor = .75
    shading.curvature_ridge_factor = .40
    shading.curvature_valley_factor = .65
    shading.show_specular_highlight = False
    scene.display.render_aa = '8'
    scene.view_settings.view_transform = 'Standard'
    scene.view_settings.look = 'None'
    scene.view_settings.exposure = .16
    return scene


def save_model(scene):
    MODEL.parent.mkdir(parents=True, exist_ok=True)
    text = bpy.data.texts.new('Siltbeak | Model notes')
    text.write('Siltbeak, Keeper of the Crossing\n\n'
               'The body, layered feathers and fittings are individual editable meshes.\n'
               'Select Siltbeak rig and enter Pose Mode to edit the pose controls.\n'
               'The joint placements in the keyed walk use solved foot targets.\n'
               'The rig stores all seven clips as consecutive 8-frame spans, marked on the timeline.\n'
               'The Sprite heading empty turns the entire character for alternate camera facings.\n'
               'The orthographic camera stays fixed for a shared feet anchor at x96/y166.\n')
    scene.frame_set(9)
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.objects.active = RIG
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == 'VIEW_3D':
                space = area.spaces.active
                space.overlay.show_overlays = False
                space.shading.type = 'SOLID'
                space.shading.color_type = 'MATERIAL'
                space.shading.light = 'STUDIO'
                space.shading.studio_light = 'paint.sl'
                space.region_3d.view_perspective = 'CAMERA'
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(MODEL), compress=True)


def render(scene, frame, heading, path):
    STAGE.rotation_euler.z = math.radians(heading)
    scene.frame_set(frame)
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)


def preview(scene):
    destination = Path.cwd() / 'artifacts' / 'siltbeak-preview'
    destination.mkdir(parents=True, exist_ok=True)
    for clip, frame in (('idle', 9), ('coil', 24), ('jab', 28), ('snag', 35), ('wing', 48), ('defeat', 56)):
        render(scene, frame, -10, destination / f'{clip}.png')


def bake(scene):
    walk_headings = (-90, -45, -10, 40, 90, 140, -170, -135)
    with TemporaryDirectory(prefix='siltbeak-sprites-') as name:
        directory = Path(name)
        for row, heading in enumerate(walk_headings):
            for column in range(CELL_COUNT):
                render(scene, 1 + column, heading, directory / f'{row}-{column}.png')
        for first_row, heading in ((8, -10), (14, -170)):
            for clip in range(6):
                row = first_row + clip
                for column in range(CELL_COUNT):
                    render(scene, 9 + clip * CELL_COUNT + column, heading, directory / f'{row}-{column}.png')
        packer = '''
from pathlib import Path
from PIL import Image
import sys

frames, destination = Path(sys.argv[1]), Path(sys.argv[2])
cell = 192
sheet = Image.new('RGBA', (cell * 8, cell * 20))
for row in range(20):
    for frame in range(8):
        sprite = Image.open(frames / f'{row}-{frame}.png').convert('RGBA')
        bounds = sprite.getchannel('A').getbbox()
        if not bounds or min(bounds[:2]) == 0 or max(bounds[2:]) == cell:
            raise SystemExit(f'Empty or clipped sprite at row {row}, column {frame}: {bounds}')
        sheet.paste(sprite, (frame * cell, row * cell))
sheet.save(destination, optimize=True)
'''
        subprocess.run([CLIENT_PYTHON, '-c', packer, str(directory), str(ATLAS)], check=True)


def main():
    options = argparse.ArgumentParser()
    options.add_argument('--preview', action='store_true')
    options.add_argument('--sprites', action='store_true')
    args = options.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])
    bpy.ops.wm.read_factory_settings(use_empty=True)
    materials()
    make_rig()
    build_body()
    build_head()
    build_wings()
    build_legs()
    build_lantern()
    scene = configure_scene()
    key_clips(scene)
    save_model(scene)
    if args.preview:
        preview(scene)
    if args.sprites:
        bake(scene)


if __name__ == '__main__':
    main()
