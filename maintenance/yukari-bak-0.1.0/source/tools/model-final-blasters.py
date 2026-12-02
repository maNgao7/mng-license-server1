"""Author ONLY blaster-5/6/7/8; Blender 4.5.16 LTS.

blender --background --python tools/model-final-blasters.py -- --render
No Godot invocation, gameplay edits, desktop build, LIVE connection or publishing.
The five original assets and original generator are read-only inputs. Geometry
is linked across gun instances. Runtime rotates only the named EMPTY pivots.
"""
from __future__ import annotations

import argparse
from dataclasses import dataclass, asdict
import hashlib
import importlib.util
import json
import math
from pathlib import Path
import struct
import sys

sys.dont_write_bytecode = True

import bmesh
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / 'mod/art/blasters'
RECORD = ART / 'final-authoring-v2'
PREVIEW = RECORD / 'previews'
CONTAINER = Vector((.72, -.64, -1.8))
AXIS = Vector((0, -.0672, -.2204))
BORE = Vector((0, .1317, -1.0082))
SOURCE = ROOT / 'tools/model-blasters.py'
spec = importlib.util.spec_from_file_location('original_blaster_authoring', SOURCE)
original = importlib.util.module_from_spec(spec)
spec.loader.exec_module(original)
P = original.pos
G = original.godot


@dataclass(frozen=True)
class ArtBudget:
    unique_triangles: int = 85000
    instanced_triangles: int = 160000
    unique_meshes: int = 4
    mesh_instances: int = 20
    material_draws: int = 48
    textures: int = 0


@dataclass(frozen=True)
class RigSpec:
    index: int
    title: str
    scale: float
    positions: tuple[tuple[float, float, float], ...]


RIGS = (
    RigSpec(5, 'Çift Minigun', 1.20,
            ((-1.48, -.70, -.12), (1.48, -.70, -.12))),
    RigSpec(6, 'Savaş Makinesi', .96,
            ((-1.28, -.66, -.20), (-1.60, .18, -.48),
             (1.28, -.66, -.20), (1.60, .18, -.48),
             (-1.20, 1.15, -.70), (1.20, 1.15, -.70))),
    RigSpec(7, 'Fildişi Roketatar', .9, ((1.10, -.52, -.45),)),
    RigSpec(8, 'Çift Roketatar', .9,
            ((-1.10, -.56, -.45), (1.10, -.56, -.45))),
)

ROCKET_BORE = Vector((0, .10, -1.20))


def budget_for(index):
    return {
        5: ArtBudget(45000,60000,4,7,24),
        6: ArtBudget(85000,160000,4,19,48),
        7: ArtBudget(18000,18000,3,3,12),
        8: ArtBudget(35000,35000,3,5,15),
    }[index]


def reduce_mesh(obj, ratio=.36):
    """Collapse small source bevel/cup detail; keep material borders intact."""
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    mod = obj.modifiers.new('Viewmodel detail budget', 'DECIMATE')
    mod.ratio, mod.use_collapse_triangulate = ratio, True
    mod.delimit = {'MATERIAL', 'SEAM'}
    bpy.ops.object.modifier_apply(modifier=mod.name)
    obj.select_set(False)


def compact_materials(obj):
    # glTF surfaces are material slots. Equivalent slots must be collapsed even
    # when different Blender palette calls created separate datablocks.
    palette, remap, slots = {}, {}, []
    for i, mat in enumerate(obj.data.materials):
        node = mat.node_tree.nodes.get('Principled BSDF')
        key = tuple(round(float(v), 5) for v in mat.diffuse_color) + tuple(
            round(float(node.inputs[k].default_value), 5)
            for k in ('Metallic', 'Roughness', 'Alpha'))
        if key not in palette:
            palette[key] = len(slots)
            slots.append(mat)
        remap[i] = palette[key]
    indices = [remap[f.material_index] for f in obj.data.polygons]
    obj.data.materials.clear()
    for mat in slots:
        obj.data.materials.append(mat)
    for face, index in zip(obj.data.polygons, indices):
        face.material_index = index


def minigun_template():
    """Use source builders, never original.make (which owns original assets)."""
    s = original
    hardware_palette()
    s.rotary_blaster()
    # Both thick approaches are on the camera-facing, inboard side. Unlike the
    # original downward approaches, the muscular grip is above the lower crop.
    s.tentacle('Trigger tentacle', [
        (.52,-.47,.46,.098),(.43,-.36,.40,.090),(.24,-.34,.47,.082),
        (.17,-.235,.46,.072),(.015,-.225,.43,.063),(-.12,-.295,.36,.057),
        (-.10,-.42,.305,.052),(.045,-.425,.265,.047),(.14,-.33,.255,.039),
        (.10,-.255,.215,.029),(.035,-.259,.163,.019),(.003,-.276,.162,.011)],
        facing=(.6,.25,1))
    controls=[(.59,-.56,.28,.105),(.61,-.29,.08,.098),
              (.43,-.06,-.10,.087),(.25,.13,-.24,.071),(.18,.245,-.25,.064)]
    for i in range(12):
        t=i/11
        a=math.pi/2+t*math.tau*1.18
        controls.append((.18-.30*t,.245+.103*math.cos(a),
                         -.35+.103*math.sin(a),.060*(1-t)+.014*t))
    s.tentacle('Support tentacle', controls, facing=(.6,.35,1))
    nodes = s.consolidate()
    for obj in nodes:
        rotor = obj.name == 'MinigunRotorDraw'
        # Keep rotor tubes and bore lips exact. Compress the long rear overhang
        # along Z only, preserving the connection at the rotor drive plane.
        for v in obj.data.vertices:
            p = Vector(G(v.co))
            if not rotor and p.z > -.18:
                p.z = -.18 + (p.z+.18)*.52
            v.co = P(p)*s.MODEL_SCALE+P(s.MODEL_SHIFT)
        # A rotor is already modest annular geometry. Keep its wall/lip rings
        # exact instead of allowing a collapse modifier to scallop the bore.
        if not rotor:
            reduce_mesh(obj, .30)
        compact_materials(obj)
    for name, point in s.PIVOTS.items():
        p = Vector(point)
        if name != 'MinigunRotor' and p.z > -.18:
            p.z = -.18+(p.z+.18)*.52
        pivot=empty(name, point=tuple(p*s.MODEL_SCALE+Vector(s.MODEL_SHIFT)))
        obj=next(o for o in nodes if o.name==name+'Draw')
        for vertex in obj.data.vertices:
            vertex.co -= pivot.location
        obj.parent=pivot
        obj.name='Geometry_'+name
    socket=empty('MuzzleSocket', bpy.data.objects['MinigunRotor'], tuple(BORE-AXIS))
    return list(bpy.context.scene.objects), socket


def merge_static(root):
    """One material-batched fixed mesh; animated rotors/tips remain independent."""
    bpy.context.view_layer.update()
    parts=[]
    for obj in list(bpy.context.scene.objects):
        if obj.type != 'MESH' or obj.parent.name.startswith(('MinigunRotor','TentacleTip')):
            continue
        world=obj.matrix_world.copy()
        obj.data=obj.data.copy()
        obj.parent=None
        obj.matrix_world=world
        parts.append(obj)
    fixed=combine(parts, 'Geometry_FixedMaterialBatches')
    compact_materials(fixed)
    fixed.parent=root


def rocket_geometry():
    """A hollow naval enamel launcher, walnut lower cradle, readable ivory lip."""
    s=original
    hardware_palette()
    # Source annular tube keeps an actual deep open launch passage, not a disk.
    s.tube('Deep open rocket launch tube',0,.10,.30,-1.20,.225,.172,'blue')
    s.tube('Ivory rolled launch lip',0,.10,-1.05,-1.20,.256,.172,'ivory',False)
    for z in (-1.025,-.16,.235):
        s.tube('Champagne annular collar',0,.10,z+.035,z-.035,.238,.172,'brass',False)
    # Rear vent remains annular and connected to the tube, with no large cone.
    s.tube('Ivory breech vent',0,.10,.46,.27,.247,.172,'ivory',False)
    s.cuff('Walnut shoulder breech cap',(0,.10,.456),.175,.024,'wood')
    s.cuff('Small champagne breech medallion',(0,.10,.474),.059,.012,'brass')
    for i in range(6):
        a=math.tau*i/6
        s.cuff('Flush ivory breech rivet',(.205*math.cos(a),.10+.205*math.sin(a),.461),
               .012,.013,'ivory')
    s.body('Swept walnut launcher keel', [(-.135,.32),(-.27,.34),
           (-.34,.10),(-.33,-.65),(-.23,-.85),(-.135,-.91)],.30,'wood',.032)
    s.side_panel('Long ivory keel inlay',[(-.20,.23),(-.27,.18),
           (-.27,-.51),(-.20,-.69)],.303,'ivory',.014)
    s.toy_grip(.16,-.16,.16)
    for side in (-1,1):
        s.path('Fine brass longitudinal tube seam',[(side*.218,.135,.20),
              (side*.218,.135,-.98)],.010,'brass')
        for z in (-.36,-.48,-.60):
            s.box('Ivory vent inset',(side*.219,.07,z),(.012,.075,.035),'ivory',.006)
        s.box('Blue rear enamel cheek',(side*.169,-.115,.11),(.025,.11,.20),'navy',.014)
    # Off-axis sight never caps or crosses the open bore.
    s.box('Ivory low sight saddle',(0,.344,-.45),(.105,.035,.24),'ivory',.010)
    s.box('Walnut sight blade',(0,.377,-.45),(.040,.045,.17),'wood',.008)
    s.box('Warm brass sight line',(0,.403,-.45),(.012,.008,.13),'brass',.002)
    s.tentacle('Trigger tentacle', [(.42,-.58,.38,.105),(.36,-.34,.32,.094),
        (.21,-.29,.34,.080),(.08,-.22,.32,.067),(-.10,-.28,.26,.059),
        (-.12,-.43,.19,.052),(.04,-.46,.14,.043),(.15,-.34,.12,.034),
        (.08,-.25,.065,.024),(.01,-.25,.040,.011)],facing=(.6,.35,1))
    # Continuous helical fore-end embrace, two orderly peach sucker rows.
    controls=[(.54,-.66,.30,.115),(.55,-.41,.04,.105),
              (.42,-.24,-.32,.094),(.28,-.12,-.57,.080)]
    for i in range(14):
        t=i/13
        a=-.65+t*math.tau*1.03
        controls.append((.285*math.cos(a),.10+.285*math.sin(a),
                         -.59-.14*t,.076*(1-t)+.012*t))
    s.tentacle('Support tentacle',controls,facing=(.65,.35,1))
    # Preserve the uninterrupted annular rocket tube/lip and decimate only
    # organic skins, cup bevels and rear hardware before material batching.
    for obj in s.PARTS:
        if 'bore_center_design' not in obj:
            reduce_mesh(obj,.38)
    nodes=[]
    groups=[(group,[o for o in s.PARTS if o.get('rig_group')==group]) for group in [None]+list(s.PIVOTS)]
    for group,parts in groups:
        if parts:
            nodes.append(combine(parts, group+'Draw' if group else 'RocketFixed'))
    for obj in nodes:
        compact_materials(obj)
    for name, point in s.PIVOTS.items():
        pivot=empty(name,point=point)
        obj=next(o for o in nodes if o.name==name+'Draw')
        for v in obj.data.vertices:
            v.co-=pivot.location
        obj.parent=pivot
        obj.name='Geometry_'+name
    socket=empty('MuzzleSocket',point=tuple(ROCKET_BORE))
    return list(bpy.context.scene.objects), socket


def sha(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def save_json(path: Path, value: object) -> None:
    tmp = path.with_suffix('.writing')
    tmp.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    tmp.replace(path)


def protected() -> dict[str, str]:
    files = [SOURCE] + [ART / f'blaster-{i}.glb' for i in range(5)]
    return {str(p.relative_to(ROOT)).replace('\\', '/'): sha(p) for p in files}


def empty(name: str, parent=None, point=(0, 0, 0)):
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    obj.parent, obj.location = parent, P(point)
    return obj


def combine(parts: list, name: str):
    bpy.ops.object.select_all(action='DESELECT')
    for obj in parts:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    obj = bpy.context.object
    obj.name = name
    bpy.context.scene.cursor.location = (0, 0, 0)
    bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    obj.select_set(False)
    # Remove only invisible zero-area fragments; preserve all visible source art.
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.triangulate(bm, faces=list(bm.faces))
    bad = [f for f in bm.faces if f.calc_area() < 1e-10]
    if bad:
        bmesh.ops.delete(bm, geom=bad, context='FACES_ONLY')
    bm.to_mesh(obj.data)
    bm.free()
    return obj


def hardware_palette() -> None:
    original.PARTS.clear()
    original.M.clear()
    # These are the exact original house-enamel, ivory, brass and walnut values.
    original.palette()


def chassis(rig: RigSpec, root) -> None:
    """A continuous mounting frame, with intentional peripheral sight aperture."""
    hardware_palette()
    s = original

    def point(p):
        return (p[0] - .72, p[1] + .64, p[2])

    def rail(name, pts, radius, mat):
        return s.path(name, [point(p) for p in pts], radius, mat)

    def box(name, p, size, mat, edge=.02):
        return s.box(name, point(p), size, mat, edge)

    for side in (-1, 1):
        # Curved side sills connect rear drives to the gun yokes, below reticle.
        x = side * (1.31 if rig.index == 6 else 1.40)
        rail('Swept ivory outrigger', [(x, -.88, .40), (x + side*.25, -.72, .12),
             (x + side*.25, -.42, -.20), (x, -.35, -.47)], .045, 'ivory')
        rail('Outrigger brass inlay', [(x, -.92, .40), (x + side*.29, -.75, .12),
             (x + side*.29, -.43, -.20)], .012, 'brass')
        box('Floating walnut elbow rest', (x, -.88, .39), (.31, .105, .22), 'wood', .025)
        box('Rear drive armour cheek', (x + side*.20, -.57, .15), (.13, .33, .30), 'navy', .035)
        for z in (-.04, .045, .13):
            box('Recessed cooling gill', (x + side*.274, -.48, z), (.014, .12, .035), 'brass', .004)
        # Mechanical yokes and exposed pivot pins, not a floating duplicate gun.
        for i, c in enumerate(rig.positions):
            if c[0] * side < 0:
                continue
            gx, gy, gz = c
            rail('Load-bearing gun saddle', [(gx-side*.30, gy-.22, gz+.24),
                 (gx-side*.30, gy-.39, gz+.24), (gx+side*.30, gy-.39, gz+.24),
                 (gx+side*.30, gy-.02, gz+.24)], .036, 'navy')
            for sign in (-1, 1):
                s.cuff('Saddle brass bearing', point((gx+sign*.30, gy-.08, gz+.24)),
                       .075, .045, 'brass', axis=(1, 0, 0))
                s.cuff('Saddle ivory bearing cap', point((gx+sign*.325, gy-.08, gz+.24)),
                       .053, .015, 'ivory', axis=(1, 0, 0))
        if rig.index == 6:
            # The U-shaped cockpit is a frame around open air; no central plate.
            rail('Cockpit navy side arch', [(side*1.42, -.94, .37),
                 (side*1.74, -.38, .18), (side*1.76, .54, -.03),
                 (side*1.42, 1.13, -.38), (side*1.20, 1.30, -.68)], .065, 'navy')
            rail('Cockpit ivory edge rail', [(side*1.46, -.91, .38),
                 (side*1.81, -.36, .16), (side*1.81, .55, -.04),
                 (side*1.45, 1.18, -.39), (side*1.20, 1.35, -.68)], .023, 'ivory')
            rail('Overhead gun suspension', [(side*1.20, 1.46, -.68),
                 (side*1.20, 1.37, -.43), (side*1.20, 1.15, -.36)], .045, 'brass')
            rail('Side tower diagonal brace', [(side*1.34, -.65, -.05),
                 (side*1.73, -.12, -.42), (side*1.60, .20, -.24)], .035, 'brass')
            box('Peripheral instrument pod', (side*1.41, -.30, .20), (.24, .19, .11), 'blue', .035)
            for j in (-1, 1):
                s.cuff('Ivory analogue gauge', point((side*1.41+j*.057, -.29, .262)),
                       .042, .018, 'ivory')
                rail('Gauge brass hand', [(side*1.41+j*.057, -.31, .276),
                     (side*1.41+j*.057+.017, -.27, .276)], .004, 'brass')
    frame = combine(list(s.PARTS), 'CockpitChassis' if rig.index == 6 else 'DualOutriggers')
    frame.parent = root
    s.PARTS.clear()


def make(rig: RigSpec) -> None:
    original.clear()
    rocket = rig.index >= 7
    template, original_socket = rocket_geometry() if rocket else minigun_template()
    # Imported draw children must NOT match runtime's animation pivot prefixes.
    for obj in template:
        if obj.type == 'MESH' and obj.name.startswith(('MinigunRotor', 'TentacleTip')):
            obj.name = 'Geometry_' + obj.name
    root = empty('FinalBlasterRig')
    root['asset_kind'] = 'fixed_distance_first_person_marble_blaster'
    root['tier_index'] = rig.index
    root['camera_container'] = list(CONTAINER)
    root['vertical_fov'] = 60
    for index, c in enumerate(rig.positions):
        gun = empty(f'GunMount_{index}', root, (c[0]-.72, c[1]+.64, c[2]))
        gun.scale = (rig.scale,)*3
        # Mirror the held object on the right so both muscle approaches are
        # inboard and visible; muzzle X=0 and -Z forward remain unchanged.
        if c[0] > 0:
            gun.scale.x = -rig.scale
        gun['placement'] = ('left' if c[0] < 0 else 'right') + ('_overhead' if c[1] > .8 else '')
        center = empty(f'AxisCompensation_{index}', gun, (0,0,0) if rocket else tuple(-AXIS))
        clones = {}
        for obj in template:
            dup = obj.copy()  # Mesh datablocks stay shared, including rotor/cups.
            bpy.context.collection.objects.link(dup)
            dup.name = (f'MuzzleSocket_{index}' if obj == original_socket else
                        f'{obj.name}_{index}')
            clones[obj] = dup
        for obj, dup in clones.items():
            dup.parent = clones[obj.parent] if obj.parent in clones else center
        if not rocket:
            rotor = next(o for o in clones.values() if o.name == f'MinigunRotor_{index}')
            rotor['rotation_axis_local'] = [0, 0, -1]
        clones[original_socket]['role'] = 'open rocket bore; local -Z' if rocket else 'actual indexed open bore; follows rotor; local -Z'
    for obj in template:
        bpy.data.objects.remove(obj, do_unlink=True)
    if not rocket:
        chassis(rig, root)
        reduce_mesh(bpy.data.objects['CockpitChassis' if rig.index==6 else 'DualOutriggers'], .48)
    # Continuous muscular roots enter from below. Each extension overlaps the
    # first skin ring at full radius; upper grips never hang from a capped stub.
    hardware_palette()
    for c in rig.positions:
        sign=1 if c[0]<0 else -1
        roots = [(Vector((.42,-.58,.38)),.105),(Vector((.54,-.66,.30)),.115)] if rocket else [
            (Vector((.52,-.47,.46)),.098),(Vector((.59,-.56,.28)),.105)]
        for j,(p,radius) in enumerate(roots):
            if not rocket:
                p.z=-.18+(p.z+.18)*.52
                p=p*original.MODEL_SCALE+Vector(original.MODEL_SHIFT)-AXIS
                radius*=original.MODEL_SCALE
            p.x*=sign
            end=Vector((c[0]-.72,c[1]+.64,c[2]))+p*rig.scale
            # Keep long approaches against the side frame and outside the
            # protected reticle even in the narrow 4:3 view.
            base=Vector((c[0]-.72+sign*(.23+j*.18),-1.17-j*.12,.12+j*.12))
            if not rocket and c[1]>.8:
                base=Vector((end.x-sign*.10,2.70+j*.16,end.z+.12))
            elif not rocket and c[1]>0:
                base=Vector(((-1 if c[0]<0 else 1)*3.2-.72,end.y-.08-j*.12,end.z+.18))
            points=[base,Vector((base.x,-.62,base.z-.03)),
                    Vector((end.x,end.y-.30,end.z+.055)),end]
            if not rocket and c[1]>.8:
                points=[base,Vector((base.x+sign*.12,2.2,end.z+.06)),
                        Vector((end.x+sign*.04,end.y+.17,end.z+.03)),end]
            elif not rocket and c[1]>0:
                points=[base,Vector((base.x-sign*.15,end.y-.14,end.z+.09)),
                        Vector((end.x-sign*.18,end.y-.10,end.z+.04)),end]
            smooth=[]
            for k in range(len(points)-1):
                p0,p1=points[max(0,k-1)],points[k]
                p2,p3=points[k+1],points[min(k+2,len(points)-1)]
                for n in range(12):
                    t=n/12
                    smooth.append(.5*((2*p1)+(-p0+p2)*t+(2*p0-5*p1+4*p2-p3)*t*t+(-p0+3*p1-3*p2+p3)*t*t*t))
            smooth.append(end)
            arm=original.path('Continuous rooted muscle approach',smooth,radius*rig.scale,'tentacle')
            arm.parent=root
            joint=original.orb('Continuous root blend',end,(radius*rig.scale,)*3,'tentacle',segments=16,rings=10)
            joint.parent=root
    merge_static(root)
    bpy.context.view_layer.update()
    bpy.ops.object.select_all(action='SELECT')
    temp = RECORD / f'export-blaster-{rig.index}.glb'
    bpy.ops.export_scene.gltf(filepath=str(temp), export_format='GLB',
        use_selection=True, export_apply=False, export_yup=True, export_extras=True,
        export_cameras=False, export_lights=False, export_animations=False,
        export_materials='EXPORT', export_shared_accessors=True)
    temp.replace(ART / f'blaster-{rig.index}.glb')
    print(f'FINAL_GLB_READY blaster-{rig.index}.glb', flush=True)


def read_glb(path: Path):
    data = path.read_bytes()
    magic, version, size = struct.unpack_from('<III', data)
    assert magic == 0x46546C67 and version == 2 and size == len(data)
    length, kind = struct.unpack_from('<II', data, 12)
    assert kind == 0x4E4F534A
    return json.loads(data[20:20+length]), data[28+length:]


def import_asset(index: int):
    original.clear()
    bpy.ops.import_scene.gltf(filepath=str(ART / f'blaster-{index}.glb'))
    # glTF import selects quaternion mode. Euler assignments otherwise leave
    # the imported bind pose unchanged and produce a false motion check.
    for obj in bpy.context.scene.objects:
        if obj.type=='EMPTY' and obj.name.startswith(('MinigunRotor','TentacleTip')):
            obj.rotation_mode='XYZ'
    bpy.context.view_layer.update()
    return list(bpy.context.scene.objects)


def bvh_for(objects: list, container=False):
    verts, polys = [], []
    for obj in objects:
        if obj.type != 'MESH':
            continue
        obj.data.calc_loop_triangles()
        start = len(verts)
        verts.extend(obj.matrix_world @ v.co + (P(CONTAINER) if container else Vector())
                     for v in obj.data.vertices)
        polys.extend(tuple(start+j for j in t.vertices) for t in obj.data.loop_triangles)
    return BVHTree.FromPolygons(verts, polys, all_triangles=True)


def validate(rig: RigSpec) -> dict:
    path = ART / f'blaster-{rig.index}.glb'
    doc, binary = read_glb(path)
    budget = budget_for(rig.index)
    meshes, nodes = doc['meshes'], doc['nodes']
    counts = [sum(doc['accessors'][p['indices']]['count']//3 for p in m['primitives']) for m in meshes]
    unique = sum(counts)
    instanced = sum(counts[n['mesh']] for n in nodes if 'mesh' in n)
    draws = sum(len(meshes[n['mesh']]['primitives']) for n in nodes if 'mesh' in n)
    instances = sum('mesh' in n for n in nodes)
    assert unique <= budget.unique_triangles, unique
    assert instanced <= budget.instanced_triangles, instanced
    assert len(meshes) <= budget.unique_meshes and instances <= budget.mesh_instances
    assert draws <= budget.material_draws, draws
    assert not any(doc.get(k) for k in ('images', 'textures', 'animations', 'cameras', 'skins'))
    assert all('mesh' not in n for n in nodes if n.get('name', '').startswith(('MinigunRotor', 'TentacleTip')))
    objects = import_asset(rig.index)
    degenerates=0
    for obj in objects:
        if obj.type!='MESH':
            continue
        obj.data.calc_loop_triangles()
        degenerates+=sum(t.area<=1e-12 for t in obj.data.loop_triangles)
    assert degenerates==0, (rig.index,degenerates)
    root = bpy.data.objects['FinalBlasterRig']
    assert root.matrix_world.is_identity
    rotors = [o for o in objects if o.name.startswith('MinigunRotor')]
    tips = [o for o in objects if o.name.startswith('TentacleTip')]
    sockets = sorted((o for o in objects if o.name.startswith('MuzzleSocket_')), key=lambda o: o.name)
    rocket = rig.index >= 7
    assert len(rotors) == (0 if rocket else len(rig.positions)) and len(tips) == len(rig.positions)*2
    assert [s.name for s in sockets] == [f'MuzzleSocket_{i}' for i in range(len(rig.positions))]
    markers = []
    for i, socket in enumerate(sockets):
        expected = Vector((rig.positions[i][0]-.72, rig.positions[i][1]+.64, rig.positions[i][2])) + (ROCKET_BORE if rocket else BORE-AXIS)*rig.scale
        actual = Vector(G(socket.matrix_world.translation))
        assert (expected-actual).length < 2e-6, (actual, expected)
        forward = socket.matrix_world.to_3x3() @ P((0, 0, -1))
        assert (forward.normalized()-P((0, 0, -1))).length < 1e-6
        assert socket.parent.name == (f'AxisCompensation_{i}' if rocket else f'MinigunRotor_{i}')
        markers.append({'name': socket.name, 'parent': socket.parent.name,
                        'parent_local_godot': G(socket.location),
                        'asset_root_local_godot': G(socket.matrix_world.translation),
                        'camera_local_godot': G(socket.matrix_world.translation+P(CONTAINER)),
                        'forward_local': [0, 0, -1]})
    # Prove each socket is inside the indexed open barrel, including rotor phases.
    bore_checks = 0
    fixed = [o for o in objects if o.type == 'MESH' and not o.parent.name.startswith(('MinigunRotor', 'TentacleTip'))]
    fixed_matrices = [o.matrix_world.copy() for o in fixed]
    bind_positions={s.name:s.matrix_world.translation.copy() for s in sockets}
    max_socket_motion=0.0
    bind_tip_positions={o.name:o.matrix_world @ o.children[0].data.vertices[-1].co for o in tips}
    max_tip_motion=0.0
    for degrees in (0, 30, 90, 180, 300):
        for rotor in rotors:
            rotor.rotation_euler.y = math.radians(degrees)
        for j, tip in enumerate(tips):
            tip.rotation_euler.y = math.radians(10 if j % 2 else -10)
        bpy.context.view_layer.update()
        assert all(o.matrix_world == m for o,m in zip(fixed, fixed_matrices))
        for tip in tips:
            p=tip.matrix_world @ tip.children[0].data.vertices[-1].co
            max_tip_motion=max(max_tip_motion,(p-bind_tip_positions[tip.name]).length)
        for socket in sockets:
            max_socket_motion=max(max_socket_motion,(socket.matrix_world.translation-bind_positions[socket.name]).length)
            rotor = socket.parent
            tree = bvh_for(objects if rocket else list(rotor.children))
            origin = socket.matrix_world.translation
            outward = (socket.matrix_world.to_3x3() @ P((0, 0, -1))).normalized()
            radial = (socket.matrix_world.to_3x3() @ P((1, 0, 0))).normalized()
            center_hit = tree.ray_cast(origin+outward*.03, -outward, 2.0)[3]
            rim_hit = tree.ray_cast(origin+outward*.03+radial*((.20 if rocket else .052)*rig.scale), -outward, 2.0)[3]
            assert center_hit is not None and center_hit > (1.35 if rocket else .55)*rig.scale, (socket.name, center_hit)
            assert rim_hit is not None and rim_hit < .04, (socket.name, rim_hit)
            bore_checks += 1
            # Rocket-specific wider throat tests: no cork/rocket nose or wrap
            # crossing the launch axis, and a complete annular lip, eight rays.
            if rocket:
                across=outward.cross(radial).normalized()
                for k in range(8):
                    a=k*math.tau/8
                    r=radial*math.cos(a)+across*math.sin(a)
                    near=origin+outward*.03
                    throat=tree.ray_cast(near+r*(.14*rig.scale),-outward,2)[3]
                    assert throat is not None and throat>1.35*rig.scale, (rig.index,socket.name,k,throat)
                    lip=tree.ray_cast(near+r*(.20*rig.scale),-outward,2)[3]
                    assert lip is not None and lip<.04
                    assert tree.ray_cast(near+r*(.14*rig.scale),outward,2)[0] is None
                    bore_checks+=3
    if not rocket:
        assert max_socket_motion > .35*rig.scale, max_socket_motion
    assert max_tip_motion > .001, max_tip_motion
    for obj in rotors + tips:
        obj.rotation_euler = (0, 0, 0)
    bpy.context.view_layer.update()
    # Actual triangle ray tests of a central 20% x 28% rectangle. Includes
    # narrow windows and all eight translation-sway extremes, no bounds guesses.
    rays = 0
    for degrees in (0,30,90):
        for rotor in rotors:
            rotor.rotation_euler.y=math.radians(degrees)
        for i,tip in enumerate(tips):
            tip.rotation_euler.y=math.radians(0 if degrees==0 else (-10 if i%2 else 10))
        bpy.context.view_layer.update()
        tree = bvh_for(objects, container=True)
        for aspect in (16/9, 16/10, 4/3):
            for shift in [(0,0,0)] + [(x,y,z) for x in (-.12,.12) for y in (-.12,.12) for z in (-.16,.16)]:
                for ix in range(9):
                    for iy in range(9):
                        u,v = .40+ix*.025, .36+iy*.035
                        ray = P(((u-.5)*2*math.tan(math.pi/6)*aspect,
                                 (.5-v)*2*math.tan(math.pi/6), -1)).normalized()
                        assert tree.ray_cast(-P(shift), ray, 10)[0] is None, (rig.index,degrees,aspect,shift,u,v)
                        rays += 1
    return {'index': rig.index, 'title': rig.title, 'file': path.name, 'sha256': sha(path),
            'bytes': path.stat().st_size, 'unique_triangles': unique,
            'instanced_triangles': instanced, 'unique_meshes': len(meshes),
            'mesh_instances': instances, 'material_draw_upper_bound': draws,
            'shared_mesh_references': instances-len(meshes), 'budget': asdict(budget),
            'rotors': len(rotors), 'free_tips': len(tips), 'sockets': markers,
            'bore_motion_ray_tests': bore_checks, 'bore_type': 'deep single rocket tube' if rocket else 'six indexed rotary bores',
            'max_socket_motion_metres': round(max_socket_motion,6),
            'max_tip_motion_metres': round(max_tip_motion,6), 'degenerate_triangles':degenerates,
            'fixed_grips_unchanged_during_motion': True,
            'clear_reticle': {'rect_uv': [.40,.36,.60,.64], 'ray_tests': rays,
                              'aspects': ['16:9','16:10','4:3'], 'translation_sway': [.12,.12,.16],
                              'rotor_phases_degrees':[0,30,90], 'tip_extremes_degrees':[-10,10]},
            'lod': {'policy': 'Fixed-distance first-person mesh; same policy as original generator.',
                    'shared_geometry': True, 'world_distance_lod_exported': False,
                    'note': 'Godot import/profiling belongs to main worker; no FPS claim.'},
            'blender_reimport': True, 'game_engine_tested': False, 'passed': True}


def studio(width=1280, height=720):
    scene, camera = original.studio_setup(width, height)
    scene.cycles.samples = 16
    scene.render.film_transparent = False
    camera.data.type = 'PERSP'
    camera.data.sensor_fit = 'VERTICAL'
    camera.data.sensor_height = 32
    camera.data.lens = 32/(2*math.tan(math.radians(30)))
    return scene, camera


def render(rig: RigSpec) -> list[str]:
    objects = import_asset(rig.index)
    bpy.data.objects['FinalBlasterRig'].location += P(CONTAINER)
    scene, camera = studio()
    original.point_camera(camera, (0,0,0), (0,0,-1))
    paths = []
    for label, motion in (('viewmodel',False), ('viewmodel-motion',True)):
        if motion:
            for o in objects:
                if o.name.startswith('MinigunRotor'):
                    o.rotation_euler.y = math.radians(30)
                if o.name.startswith('TentacleTip'):
                    o.rotation_euler.y = math.radians(10)
        bpy.context.view_layer.update()
        scene.render.filepath = str(PREVIEW / f'{label}-{rig.index}.png')
        bpy.ops.render.render(write_still=True)
        paths.append(f'previews/{label}-{rig.index}.png')
    for o in objects:
        if o.name.startswith(('MinigunRotor','TentacleTip')):
            o.rotation_euler=(0,0,0)
    bpy.context.view_layer.update()
    for label,width,height in [('16x10',1280,800),('4x3',1200,900)]:
        scene.render.resolution_x,scene.render.resolution_y=width,height
        scene.render.filepath=str(PREVIEW/f'viewmodel-{label}-{rig.index}.png')
        bpy.ops.render.render(write_still=True)
        paths.append(f'previews/viewmodel-{label}-{rig.index}.png')
    # DCC front-quarter inspection, showing all actual bores and frame mounts.
    original.point_camera(camera, (-3.7, 2.4, -6.8), (0, .02, -2.1))
    camera.data.type = 'ORTHO'
    camera.data.ortho_scale = 4.8 if rig.index == 6 else (4.1 if rig.index==5 else 3.5)
    scene.render.resolution_x, scene.render.resolution_y = 1600, 1000
    scene.render.filepath = str(PREVIEW / f'detail-{rig.index}.png')
    bpy.ops.render.render(write_still=True)
    paths.append(f'previews/detail-{rig.index}.png')
    return paths


def gallery(reports: list[dict]) -> None:
    import numpy as np
    # Assemble actual rendered pixels only. No concept image or synthetic game.
    tiles = []
    for label in ('viewmodel', 'detail'):
        row = []
        for rig in RIGS:
            img = bpy.data.images.load(str(PREVIEW / f'{label}-{rig.index}.png'), check_existing=False)
            img.scale(960, 540)
            row.append(np.array(img.pixels[:], dtype=np.float32).reshape(540,960,4))
        tiles.append(np.concatenate(row, axis=1))
    pixels = np.concatenate(list(reversed(tiles)), axis=0)
    board = bpy.data.images.new('Final weapons rendered gallery', width=960*len(RIGS), height=1080)
    board.pixels.foreach_set(pixels.ravel())
    board.filepath_raw, board.file_format = str(PREVIEW/'gallery.png'), 'PNG'
    board.save()
    cards = ''.join(f'<section><h2>{r["title"]} · blaster-{r["index"]}</h2>'
        f'<img src="viewmodel-{r["index"]}.png"><img src="detail-{r["index"]}.png">'
        f'<p>{r["rotors"]} six-barrel rotors · {r["free_tips"]} free tentacle ends · '
        f'{r["unique_triangles"]:,} unique triangles · {r["instanced_triangles"]:,} instanced triangles</p></section>'
        for r in reports)
    (PREVIEW/'gallery.html').write_text('<!doctype html><meta charset="utf-8"><title>Yukarı Bak · Final weapons</title>'
        '<style>body{margin:32px;background:#17252d;color:#eee5d3;font:16px system-ui}main{display:grid;grid-template-columns:1fr 1fr;gap:24px}'
        'img{width:100%;display:block;margin:12px 0}h1{font-size:26px}h2{font-size:20px}</style>'
        '<h1>Yukarı Bak · Final weapon renders</h1><p>Actual exported GLBs · Blender 4.5 LTS · '
        'Camera container (.72, -.64, -1.8), vertical FOV 60°. First row: camera render. Second: DCC inspection. '
        'No LIVE or native game run.</p><main>'+cards+'</main>', encoding='utf-8')


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--render', action='store_true')
    parser.add_argument('--render-only', action='store_true')
    parser.add_argument('--verify-only', action='store_true')
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    assert bpy.app.version[:3] == (4,5,16), bpy.app.version_string
    RECORD.mkdir(exist_ok=True)
    PREVIEW.mkdir(exist_ok=True)
    (RECORD/'.gdignore').write_text('', encoding='utf-8')
    before = protected()
    if not args.render_only and not args.verify_only:
        for rig in RIGS:
            make(rig)
    reports = [validate(rig) for rig in RIGS]
    assert protected() == before, 'Read-only source input changed during authoring'
    save_json(RECORD/'validation.json', {'passed': True, 'models': reports, 'protected_inputs': before})
    source = {'schema_version': 2, 'tool': 'Blender '+bpy.app.version_string,
              'generator': 'tools/model-final-blasters.py', 'generator_sha256': sha(Path(__file__)),
              'source_generator': 'tools/model-blasters.py', 'source_mesh': 'mod/art/blasters/blaster-4.glb',
              'source_reuse': 'Original rotary_blaster/annular tube/body/grip/tentacle/lathe primitive functions and original ivory/brass/walnut/enamel palette. Original make/export path never called.',
              'new_authorship': 'Compact six-gun and dual-minigun rear overhangs with inboard continuous orange grips, material-batched static hardware, rooted approaches; single and dual hollow enamel rocket launchers.',
              'third_party_downloads': [], 'protected_inputs': before,
              'camera': {'container': list(CONTAINER), 'vertical_fov': 60, 'asset_center_x': -.72},
              'motion_contract': 'Only EMPTY MinigunRotor* and TentacleTip* nodes carry prefixes; mesh children use Geometry_* names. Rotor local -Z; tips local Z +/-10 degrees.',
              'muzzle_contract': 'MuzzleSocket_i is nested under rotor_i at the indexed real bore lip. Identity local axes, -Z launch. Root-local bind coordinates are in validation.json. Runtime glue owns emission and motion.',
              'native_game_tested': False, 'release_gate_run': False,
              'scope': 'Asset authoring only; LIVE, packaging and public publishing are separate integration work.', 'models': reports}
    save_json(RECORD/'SOURCE.json', source)
    if args.render or args.render_only:
        for rig, report in zip(RIGS, reports):
            report['rendered_images'] = render(rig)
        gallery(reports)
        save_json(RECORD/'validation.json', {'passed': True, 'models': reports, 'protected_inputs': before})
        source['models'] = reports
        save_json(RECORD/'SOURCE.json', source)
    assert protected() == before
    print('FINAL_BLASTERS_COMPLETE '+json.dumps([{'file': r['file'], 'sockets': r['sockets']} for r in reports]), flush=True)


if __name__ == '__main__':
    main()
