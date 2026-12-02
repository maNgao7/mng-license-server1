"""Original pneumatic marble toys, authored in local Blender 4.5. No asset downloads.

blender --background --python tools/model-blasters.py -- --render
Godot: metres, Y up, -Z forward. Fixed-distance viewmodel: no distance LOD needed.
Budget: 60k triangles, two mesh nodes, <=16 material surfaces, one alpha surface.
Core glTF alpha blending works in GL Compatibility without transmission shaders.
Outputs and DCC validation stay inside mod/art/blasters; never invokes Godot.
"""
import argparse
import hashlib
import json
import math
import re
import struct
import sys
from pathlib import Path
import bmesh
import bpy
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / 'mod/art/blasters'
TAU = math.tau
NAMES = ['Hava Tabancası', 'Seri Atıcı', 'Hazneli Karabina', 'Çifte',
         'Döner Namlu', 'Omuz Roketi']
# Preserve the existing launch origins. Twin uses the right bore, rotary the
# indexed upper bore, rocket the loaded missile nose. All face local -Z.
DESIGN_MUZZLES = [(0, .035, -.88), (0, .025, -1.03), (0, .01, -1.02),
                  (.215, .04, -1.17), (0, .015, -1.19), (0, .045, -1.20)]
# Baked into mesh coordinates, never a runtime container/camera transform.
MODEL_SCALE = .78
MODEL_SHIFT = (0, .12, -.08)
MUZZLES = [tuple(round(p[j]*MODEL_SCALE+MODEL_SHIFT[j], 6) for j in range(3))
           for p in DESIGN_MUZZLES]
M, PARTS = {}, []
MARBLES = 0


def pos(p):
    return Vector((p[0], -p[2], p[1]))


def godot(p):
    return [round(float(p[0]), 6), round(float(p[2]), 6), round(float(-p[1]), 6)]


def material(name, code, metal=0, rough=.3, alpha=1):
    def linear(v):
        v /= 255
        return v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4
    rgb = tuple(linear(int(code[i:i+2], 16)) for i in (0, 2, 4))
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    s = mat.node_tree.nodes.get('Principled BSDF')
    for key, val in [('Base Color', (*rgb, alpha)), ('Alpha', alpha),
                     ('Metallic', metal), ('Roughness', rough), ('Coat Weight', .28)]:
        s.inputs[key].default_value = val
    mat.diffuse_color = (*rgb, alpha)
    if alpha < 1:
        mat.surface_render_method = 'BLENDED'
        mat.use_transparency_overlap = False
        mat.use_backface_culling = True
    return mat


def palette():
    specs = {
        'brass': ('Brushed champagne brass', 'c4a36b', .65, .34),
        'wood': ('Oiled walnut', '694638', 0, .42),
        'grain': ('Walnut inset', '91664b', 0, .48),
        'blue': ('Satin petrol teal', '367e80', .22, .36),
        'navy': ('Midnight enamel', '263b50', .18, .38),
        'coral': ('Signal red missile nose', 'c94e45', .10, .32),
        'ivory': ('Warm ivory enamel', 'e5ddc9', .08, .34),
        'rubber': ('Graphite grip rubber', '263032', 0, .70),
        'bore': ('Deep air passage', '101b23', 0, .80),
        'mt': ('Jade ceramic marble', '73bab0', .10, .20),
    }
    for key, spec in specs.items():
        M[key] = material(*spec)
    M['glass'] = material('Recessed feed inspection window - alpha blend', 'a2ceca', .02, .22, .24)


def finish(obj, name, mat):
    obj.name = name
    obj.data.materials.append(M[mat])
    for face in obj.data.polygons:
        face.use_smooth = True
    PARTS.append(obj)
    return obj


def mesh(name, verts, faces, mat):
    data = bpy.data.meshes.new(name)
    data.from_pydata([pos(v) for v in verts], [], faces)
    bm = bmesh.new()
    bm.from_mesh(data)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(data)
    bm.free()
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    return finish(obj, name, mat)


def orb(name, p, size, mat, pear=0, segments=32, rings=20):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=rings, radius=1, location=pos(p))
    obj = bpy.context.object
    if pear:
        for v in obj.data.vertices:
            factor = 1 - pear * v.co.z
            v.co.x *= factor
            v.co.y *= factor
    obj.scale = size[0], size[2], size[1]
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish(obj, name, mat)


def path(name, points, radius, mat, cyclic=False):
    bpy.ops.object.select_all(action='DESELECT')
    curve = bpy.data.curves.new(name, 'CURVE')
    curve.dimensions = '3D'
    curve.resolution_u = 1
    curve.bevel_depth, curve.bevel_resolution = radius, 1
    curve.use_fill_caps = True
    spline = curve.splines.new('POLY')
    spline.points.add(len(points) - 1)
    for v, p in zip(spline.points, points):
        v.co = (*pos(p), 1)
    spline.use_cyclic_u = cyclic
    obj = bpy.data.objects.new(name, curve)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.convert(target='MESH')
    obj.select_set(False)
    return finish(obj, name, mat)


def basis(normal):
    n = Vector(normal).normalized()
    a = n.cross(Vector((0, 1, 0)))
    if a.length < .01:
        a = n.cross(Vector((1, 0, 0)))
    a.normalize()
    return n, a, n.cross(a).normalized()


def ring(name, p, radius, wire, mat='brass', normal=(0, 0, 1), ellipse=(1, 1)):
    n, a, b = basis(normal)
    pts = [Vector(p) + radius * (math.cos(t) * a * ellipse[0] + math.sin(t) * b * ellipse[1])
           for t in [i * TAU / 64 for i in range(64)]]
    return path(name, pts, wire, mat, True)


def lathe(name, p, profile, mat, axis=(0, 0, 1), segments=48):
    n, a, b = basis(axis)
    verts, faces = [], []
    for z, r in profile:
        for i in range(segments):
            t = i * TAU / segments
            verts.append(Vector(p) + n * z + r * (a * math.cos(t) + b * math.sin(t)))
    for k in range(len(profile) - 1):
        for j in range(segments):
            q = (j + 1) % segments
            faces.append((k*segments+j, k*segments+q, (k+1)*segments+q, (k+1)*segments+j))
    faces += [tuple(reversed(range(segments))),
              tuple((len(profile)-1)*segments+j for j in range(segments))]
    return mesh(name, verts, faces, mat)


def cuff(name, p, radius, length, mat='brass', axis=(0, 0, 1)):
    return lathe(name, p, [(-length/2, radius*.91), (-length/2+.007, radius),
                          (length/2-.007, radius), (length/2, radius*.91)], mat, axis)


def bevel(obj, width=.02):
    bpy.context.view_layer.objects.active = obj
    mod = obj.modifiers.new('Soft machined edge', 'BEVEL')
    mod.width, mod.segments = width, 3
    bpy.ops.object.modifier_apply(modifier=mod.name)
    mod = obj.modifiers.new('Weighted face normals', 'WEIGHTED_NORMAL')
    mod.keep_sharp = True
    bpy.ops.object.modifier_apply(modifier=mod.name)
    return obj


def box(name, p, size, mat, edge=.02):
    bpy.ops.mesh.primitive_cube_add(size=1, location=pos(p))
    obj = bpy.context.object
    obj.scale = size[0], size[2], size[1]
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    finish(obj, name, mat)
    return bevel(obj, min(edge, min(size)*.30))


def profile(name, outline, width, mat, edge=.018):
    # A proper extruded side profile; useful for grip, stock and small fins.
    verts = [(x, y, z) for x in [-width/2, width/2] for y, z in outline]
    count = len(outline)
    faces = [tuple(reversed(range(count))), tuple(range(count, count*2))]
    faces += [(i, (i+1)%count, (i+1)%count+count, i+count) for i in range(count)]
    return bevel(mesh(name, verts, faces, mat), edge)


def tube(name, x, y, rear, tip, radius, inner, mat='navy', stop=True):
    # Continuous annular mesh: visible wall, rounded lip and genuinely open bore.
    segments = 40
    section = [(rear, radius-.009), (rear-.012, radius),
               (tip+.012, radius), (tip, radius-.009),
               (tip, inner+.006), (tip+.012, inner), (rear, inner)]
    verts = [(x+r*math.cos(i*TAU/segments), y+r*math.sin(i*TAU/segments), z)
             for z, r in section for i in range(segments)]
    faces = []
    for k in range(len(section)):
        nxt = (k+1)%len(section)
        for j in range(segments):
            q = (j+1)%segments
            faces.append((k*segments+j, k*segments+q, nxt*segments+q, nxt*segments+j))
    obj = mesh(name, verts, faces, mat)
    obj.data.materials.append(M['bore'])
    for face in obj.data.polygons:
        if 4*segments <= face.index < 6*segments:
            face.material_index = 1
    if stop:
        cuff(name+' recessed breech', (x, y, rear-.006), inner*.99, .012, 'bore')
    return obj


def grip(z=.22, y=-.10, width=.145):
    outline = [(y, z-.09), (y, z+.10), (y-.36, z+.24),
               (y-.43, z+.17), (y-.43, z+.02), (y-.34, z-.015)]
    profile('Raked walnut pistol grip', outline, width, 'wood', .026)
    for side in [-1, 1]:
        for j in range(3):
            box('Grip inset', (side*(width/2+.001), y-.22-j*.048, z+.08+j*.014),
                (.006, .012, .105), 'grain', .003)
    path('Open navy trigger guard', [(0, y-.025, z-.085), (0, y-.045, z-.24),
                                    (0, y-.17, z-.25), (0, y-.23, z-.20),
                                    (0, y-.23, z-.025)], .017, 'navy')
    path('Brass curved trigger', [(0, y-.025, z-.12), (0, y-.09, z-.14),
                                  (0, y-.125, z-.11)], .011, 'brass')


def feed_window(p=(-.16, .035, .025)):
    # Six restrained monochrome marbles behind a narrow flush side panel.
    global MARBLES
    x, y, z = p
    box('Feed channel backing', (x+.026, y, z), (.042, .089, .345), 'navy', .012)
    for i in range(6):
        MARBLES += 1
        orb('Captured feed marble %02d'%i, (x-.003, y, z-.131+i*.0524),
            (.024,)*3, 'mt', segments=16, rings=10)
    box('Single recessed inspection glass', (x-.030, y, z), (.008, .063, .312), 'glass', .002)
    for dy in [-.042, .042]:
        box('Inspection frame', (x-.025, y+dy, z), (.016, .015, .34), 'ivory', .004)
    for dz in [-.165, .165]:
        box('Inspection end', (x-.025, y, z+dz), (.016, .075, .013), 'ivory', .003)


def receiver(length=.46, y=0, width=.28, z=.025):
    box('Rounded teal receiver', (0, y, z), (width, .23, length), 'blue', .045)
    box('Ivory upper spine', (0, y+.12, z-.015), (width*.82, .063, length*.91), 'ivory', .022)
    box('Navy lower chassis', (0, y-.12, z+.018), (width*.82, .055, length*.87), 'navy', .015)
    feed_window((-width/2-.015, y+.007, z))
    # Small, consistently spaced hardware; no decorative cages or loose clutter.
    for side in [-1, 1]:
        for dz in [-length*.32, length*.32]:
            cuff('Flush brass receiver screw', (side*(width/2+.003), y-.07, z+dz),
                 .015, .008, 'brass', axis=(1, 0, 0))


def stock(z=.23, end=.62, y=-.015):
    profile('Walnut shoulder stock', [(y+.04, z), (y+.07, end-.035),
            (y-.015, end), (y-.23, end), (y-.25, end-.10), (y-.11, z)],
            .17, 'wood', .025)
    box('Rubber shoulder pad', (0, y-.09, end), (.195, .29, .046), 'rubber', .015)
    box('Ivory stock comb', (0, y+.063, (z+end)/2), (.175, .035, end-z-.08), 'ivory', .012)


def sights(y, rear=.15, front=-.65):
    box('Rear sight base', (0, y, rear), (.11, .045, .09), 'navy', .008)
    for x in [-.037, .037]:
        box('Open rear sight ear', (x, y+.035, rear), (.023, .045, .035), 'navy', .005)
    box('Ivory front sight blade', (0, y+.015, front), (.022, .065, .045), 'ivory', .005)


def air_pistol():
    receiver(.41, width=.255)
    grip(.17, -.095, .14)
    x, y, tip = DESIGN_MUZZLES[0]
    tube('Compact open air barrel', x, y, -.12, tip, .092, .058)
    cuff('Teal barrel sleeve', (0, y, -.33), .106, .36, 'blue')
    tube('Ivory muzzle collar', x, y, tip+.066, tip, .108, .058, 'ivory', False)
    cuff('Fine brass muzzle seam', (0, y, tip+.075), .103, .016)
    sights(.17, .11, -.63)
    cuff('Rear pressure plug', (0, .025, .254), .067, .045, 'navy')


def repeater():
    receiver(.55, width=.28)
    grip(.24, -.11)
    x, y, tip = DESIGN_MUZZLES[1]
    tube('Repeater open barrel', x, y, -.20, tip, .087, .054)
    box('Teal ventilated forebody', (0, -.015, -.46), (.225, .19, .39), 'blue', .035)
    for side in [-1, 1]:
        for i in range(3):
            box('Orderly cooling slot', (side*.114, .012, -.34-i*.08),
                (.008, .035, .047), 'navy', .008)
    box('Walnut forward hold', (0, -.145, -.445), (.19, .10, .32), 'wood', .025)
    box('Slim box magazine', (0, -.25, -.13), (.14, .26, .14), 'ivory', .022)
    box('Magazine base', (0, -.39, -.13), (.165, .038, .165), 'navy', .009)
    tube('Ivory repeater crown', x, y, tip+.07, tip, .103, .054, 'ivory', False)
    sights(.18, .21, -.75)
    path('Side cocking handle', [(-.145, .02, .17), (-.205, .02, .17),
                                (-.215, .02, .11)], .019, 'navy')


def hopper_carbine():
    receiver(.55, width=.29)
    grip(.24, -.105)
    stock(.27, .65)
    x, y, tip = DESIGN_MUZZLES[2]
    tube('Carbine open air barrel', x, y, -.20, tip, .082, .052)
    box('Walnut carbine fore-end', (0, -.07, -.49), (.205, .165, .43), 'wood', .033)
    box('Teal barrel shroud', (0, .04, -.49), (.19, .10, .40), 'blue', .025)
    tube('Ivory carbine crown', x, y, tip+.065, tip, .10, .052, 'ivory', False)
    # Shallow opaque hopper, clearly smaller than the receiver; no glass pot.
    box('Short hopper neck', (0, .18, -.03), (.12, .12, .13), 'navy', .017)
    profile('Compact tapered ivory hopper', [(.21, -.22), (.36, -.25),
            (.39, .17), (.29, .22), (.21, .085)], .24, 'ivory', .028)
    box('Teal hopper lid', (0, .39, -.035), (.265, .045, .39), 'blue', .016)
    box('Hopper brass latch', (-.137, .347, .09), (.018, .055, .045), 'brass', .005)
    sights(.155, .21, -.75)


def twin_shotgun():
    receiver(.49, width=.38)
    grip(.23, -.125, .16)
    stock(.25, .62, -.025)
    _, y, tip = DESIGN_MUZZLES[3]
    for x in [-.215, .215]:
        tube('Left open shotgun bore' if x < 0 else 'Right open shotgun bore',
             x, y, -.16, tip, .114, .078)
        tube('Ivory shotgun crown', x, y, tip+.06, tip, .125, .078, 'ivory', False)
        cuff('Teal breech sleeve', (x, y, -.26), .13, .18, 'blue')
    box('Low walnut twin fore-end', (0, -.094, -.52), (.46, .11, .49), 'wood', .03)
    box('Twin barrel bridge', (0, .033, -.88), (.285, .052, .055), 'navy', .012)
    box('Ivory sight rib', (0, .155, -.50), (.045, .037, .69), 'ivory', .01)
    box('Brass bead sight', (0, .185, -.93), (.025, .03, .033), 'brass', .008)
    path('Break action lever', [(0, .17, .13), (-.10, .18, .15), (-.16, .18, .12)], .018, 'navy')


def rotary_blaster():
    receiver(.45, y=-.08, width=.34, z=.18)
    grip(.28, -.16, .16)
    stock(.32, .65, -.10)
    _, active_y, tip = DESIGN_MUZZLES[4]
    rotor_y, orbit = active_y-.145, .145
    cuff('Teal rotary drive housing', (0, rotor_y, -.035), .25, .29, 'blue')
    cuff('Ivory rear drive cover', (0, rotor_y, .125), .23, .045, 'ivory')
    # Six actual parallel barrels. The upper indexed bore matches MuzzleSocket.
    for i in range(6):
        angle = math.pi/2+i*TAU/6
        x, y = orbit*math.cos(angle), rotor_y+orbit*math.sin(angle)
        tube('Rotary open barrel %d'%(i+1), x, y, -.16, tip, .061, .039)
        tube('Rotary ivory lip %d'%(i+1), x, y, tip+.047, tip, .069, .039, 'ivory', False)
    for z in [-.31, -.89]:
        ring('Teal rotary support hoop', (0, rotor_y, z), .211, .027, 'blue')
        for i in range(6):
            angle = math.pi/2+i*TAU/6
            path('Short rotor support', [(r*math.cos(angle), rotor_y+r*math.sin(angle), z)
                                        for r in [.184, .215]], .016, 'navy')
    # A purposeful low carry handle, leaving the barrel cluster unobstructed.
    path('Walnut rotary carry handle', [(-.13, .16, .23), (-.13, .25, .18),
                                      (-.13, .25, -.14), (-.13, .15, -.20)], .027, 'wood')
    box('Ivory drive stripe', (0, -.085, .293), (.18, .025, .012), 'ivory', .004)


def shoulder_rocket():
    x, y, tip = DESIGN_MUZZLES[5]
    tube('Open shoulder launch tube', x, y, .61, -.83, .225, .184, 'blue', False)
    for z in [-.79, .48]:
        tube('Ivory tube end collar', x, y, z+.065, z, .243, .184, 'ivory', False)
    cuff('Navy rear protective ring', (0, y, .57), .235, .065, 'navy')
    box('Walnut shoulder saddle', (0, -.197, .33), (.31, .135, .43), 'wood', .04)
    box('Shoulder saddle pad', (0, -.273, .36), (.32, .045, .32), 'rubber', .014)
    grip(.13, -.18, .16)
    box('Teal trigger housing', (0, -.135, .075), (.23, .18, .30), 'navy', .028)
    feed_window((-.235, .018, .08))
    # Loaded stylized missile, with four real swept fins outside the open mouth.
    lathe('Ivory loaded missile body', (0, y, 0),
          [(-.77, .108), (-.80, .125), (-1.035, .125)], 'ivory', segments=40)
    lathe('Signal red ogive nose', (0, y, 0),
          [(-1.034, .125), (-1.07, .120), (-1.11, .102), (-1.15, .071),
           (-1.18, .038), (tip, .001)], 'coral', segments=40)
    cuff('Missile brass seam', (0, y, -1.032), .127, .014)
    for i in range(4):
        angle = math.pi/4+i*TAU/4
        fin = profile('Swept navy missile fin %d'%(i+1),
                      [(y+.115, -.86), (y+.24, -.87),
                       (y+.24, -.94), (y+.115, -1.025)], .025, 'navy', .005)
        # Object transform rotates the weighted corner normals with the fin.
        pivot = Matrix.Translation(pos((0, y, 0)))
        fin.matrix_world = pivot @ Matrix.Rotation(-angle, 4, 'Y') @ pivot.inverted()
    path('Walnut launcher carry handle', [(-.13, .24, .30), (-.13, .35, .23),
                                         (-.13, .35, -.13), (-.13, .24, -.20)], .027, 'wood')
    box('Low left sight rail', (-.25, .14, -.30), (.035, .055, .55), 'navy', .009)
    for z in [-.07, -.52]:
        box('Ivory launcher sight', (-.25, .19, z), (.035, .065, .045), 'ivory', .008)


BUILDERS = [air_pistol, repeater, hopper_carbine, twin_shotgun, rotary_blaster, shoulder_rocket]


def clear():
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    for collection in (bpy.data.meshes, bpy.data.curves, bpy.data.materials):
        for item in list(collection):
            if item.users == 0:
                collection.remove(item)
    PARTS.clear()
    M.clear()


def check_design(tier):
    """Asset regression checks before consolidation discards part names."""
    names = [obj.name for obj in PARTS]
    assert sum('Captured feed marble' in name for name in names) == 6
    assert sum(obj.data.materials[0] == M['glass'] for obj in PARTS) == 1
    assert any('Raked walnut pistol grip' in name for name in names)
    assert any('Open navy trigger guard' in name for name in names)
    assert not any(word in name.lower() for name in names
                   for word in ['pear', 'seedpod', 'trumpet', 'armillary', 'reservoir'])
    required = ['Compact open air barrel', 'Repeater open barrel', 'Compact tapered ivory hopper',
                'Right open shotgun bore', 'Rotary open barrel', 'Signal red ogive nose']
    assert any(required[tier] in name for name in names), (tier, names)
    bores = [obj for obj in PARTS if len(obj.data.materials) == 2]
    expected_bores = [2, 2, 2, 4, 12, 3][tier]
    assert len(bores) == expected_bores, (tier, len(bores))
    # Every tube is an annulus, not a capped cylinder pretending to be a bore.
    for obj in bores:
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        assert all(edge.is_manifold for edge in bm.edges), obj.name
        assert len(bm.faces) == 7*40 and all(len(face.verts) == 4 for face in bm.faces)
        bm.free()
    if tier == 4:
        assert sum(name.startswith('Rotary open barrel') and 'breech' not in name for name in names) == 6
    if tier == 5:
        assert sum(name.startswith('Swept navy missile fin') for name in names) == 4
        nose = next(obj for obj in PARTS if obj.name == 'Signal red ogive nose')
        assert nose.data.materials[0] == M['coral']
    return {'authored_open_tubes': len(bores), 'grip_and_trigger_guard': True,
            'compact_feed_window': True, 'tier_silhouette': True}


def consolidate():
    bpy.ops.object.select_all(action='DESELECT')
    nodes = []
    groups = [[o for o in PARTS if (o.data.materials[0] == M['glass']) == glass]
              for glass in [False, True]]
    for glass, group in zip([False, True], groups):
        for obj in group:
            obj.select_set(True)
        bpy.context.view_layer.objects.active = group[0]
        if len(group) > 1:
            bpy.ops.object.join()
        obj = bpy.context.object
        obj.name = 'RecessedFeedWindow' if glass else 'CraftedPneumaticBlaster'
        bpy.context.scene.cursor.location = (0, 0, 0)
        bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        obj.select_set(False)
        nodes.append(obj)
    return nodes


def camera_bounds(nodes, offset=(.72, -.64, -1.8)):
    tan_v, aspect, coords = math.tan(math.radians(30)), 1280/720, []
    for obj in nodes:
        for v in obj.data.vertices:
            p = godot(obj.matrix_world @ v.co)
            x, y, z = [p[j]+offset[j] for j in range(3)]
            coords.append((.5+x/(-z*tan_v*aspect*2), .5-y/(-z*tan_v*2)))
    lo = [min(v[j] for v in coords) for j in range(2)]
    hi = [max(v[j] for v in coords) for j in range(2)]
    return {'min': [round(v, 5) for v in lo], 'max': [round(v, 5) for v in hi],
            'screen_box_fraction': round((hi[0]-lo[0])*(hi[1]-lo[1]), 5)}


def read_glb(path):
    data = path.read_bytes()
    magic, version, size = struct.unpack_from('<III', data)
    assert magic == 0x46546C67 and version == 2 and size == len(data)
    length, kind = struct.unpack_from('<II', data, 12)
    assert kind == 0x4E4F534A
    return json.loads(data[20:20+length])


def verify(tier, marble_count):
    path = DEST / f'blaster-{tier}.glb'
    doc = read_glb(path)
    meshes, mats = doc['meshes'], doc['materials']
    triangles = sum(doc['accessors'][p['indices']]['count']//3 for m in meshes for p in m['primitives'])
    surfaces = sum(len(m['primitives']) for m in meshes)
    assert 0 < triangles < 60000 and len(meshes) == 2 and surfaces <= 16, (tier, triangles, surfaces)
    glass = [m for m in mats if m.get('alphaMode') == 'BLEND']
    assert len(glass) == 1 and not glass[0].get('doubleSided', False)
    assert .1 < glass[0]['pbrMetallicRoughness']['baseColorFactor'][3] < .4
    assert not doc.get('animations') and not doc.get('cameras') and not doc.get('images')
    tip = next(n for n in doc['nodes'] if n.get('name') == 'MuzzleSocket')
    assert all(abs(a-b) < .000001 for a, b in zip(tip['translation'], MUZZLES[tier])), tip
    positions = [doc['accessors'][p['attributes']['POSITION']] for m in meshes for p in m['primitives']]
    bounds = {key: [round(fn(p[key][i] for p in positions), 6) for i in range(3)]
              for key, fn in [('min', min), ('max', max)]}
    assert abs(bounds['min'][2]-MUZZLES[tier][2]) < .002, (tier, bounds, MUZZLES[tier])
    assert marble_count >= 6
    return {'tier': tier, 'name': NAMES[tier], 'file': path.name,
            'sha256': hashlib.sha256(path.read_bytes()).hexdigest(), 'bytes': path.stat().st_size,
            'mesh_nodes': len(meshes), 'material_surfaces': surfaces, 'triangles': triangles,
            'materials': [m['name'] for m in mats], 'solid_marbles': marble_count,
            'transparent_materials': 1, 'bounds_godot': bounds, 'muzzle_godot': MUZZLES[tier],
            'forward_godot': [0, 0, -1]}


def make(tier):
    global MARBLES
    clear()
    palette()
    MARBLES = 0
    BUILDERS[tier]()
    design = check_design(tier)
    nodes = consolidate()
    for obj in nodes:
        for vertex in obj.data.vertices:
            vertex.co = vertex.co*MODEL_SCALE+pos(MODEL_SHIFT)
    socket = bpy.data.objects.new('MuzzleSocket', None)
    bpy.context.collection.objects.link(socket)
    socket.location = pos(MUZZLES[tier])
    socket['role'] = 'Launch origin: open bore centre or loaded rocket nose; Godot -Z'
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(filepath=str(DEST/f'blaster-{tier}.glb'), export_format='GLB',
                              export_apply=True, use_selection=True, export_cameras=False,
                              export_lights=False, export_extras=True, export_yup=True,
                              export_animations=False, export_materials='EXPORT')
    report = verify(tier, MARBLES)
    frame = camera_bounds(nodes)
    assert frame['screen_box_fraction'] < .16, (tier, frame)
    assert frame['min'][0] > .48 and frame['max'][0] < .94, (tier, frame)
    assert frame['min'][1] > .43 and frame['max'][1] < 1.08, (tier, frame)
    for dx in [-.12, .12]:
        for dy in [-.12, .12]:
            for dz in [-.16, .16]:
                f = camera_bounds(nodes, (.72+dx, -.64+dy, -1.8+dz))
                assert f['min'][0] > .47 and f['max'][0] < .99, (tier, f)
                assert f['min'][1] > .40 and f['max'][1] < 1.22, (tier, f)
    report.update(viewmodel_1280x720_fov60=frame, sway_extremes_checked=8,
                  design_checks=design, checks_passed=True)
    print('MARBLE_TOY_EXPORTED '+json.dumps(report, ensure_ascii=True), flush=True)
    return report


def point_camera(camera, location, target):
    camera.location = pos(location)
    camera.rotation_euler = (pos(target)-camera.location).to_track_quat('-Z', 'Y').to_euler()


def light(name, location, power, size, color):
    data = bpy.data.lights.new(name, 'AREA')
    data.energy, data.shape, data.size, data.color = power, 'DISK', size, color
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    point_camera(obj, location, (0, 0, -.2))


def studio_setup(width, height):
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples, scene.cycles.use_denoising = 24, True
    scene.render.resolution_x, scene.render.resolution_y = width, height
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.world.use_nodes = True
    scene.world.node_tree.nodes['Background'].inputs[0].default_value = (.065, .105, .13, 1)
    scene.world.node_tree.nodes['Background'].inputs[1].default_value = .5
    scene.view_settings.view_transform = 'AgX'
    light('Large warm softbox', (-3, 4, 2), 500, 4, (1, .89, .72))
    light('Cool glass edge', (3, 2, -2), 650, 3, (.64, .85, 1))
    light('Front silk', (-.5, 1, -4), 280, 3, (1, .78, .66))
    data = bpy.data.cameras.new('PreviewCamera')
    camera = bpy.data.objects.new('PreviewCamera', data)
    bpy.context.collection.objects.link(camera)
    scene.camera = camera
    return scene, camera


def render_viewmodels():
    previews = DEST/'previews'
    previews.mkdir(exist_ok=True)
    for tier in range(6):
        clear()
        bpy.ops.import_scene.gltf(filepath=str(DEST/f'blaster-{tier}.glb'))
        for obj in list(bpy.context.scene.objects):
            if obj.parent is None:
                obj.location += pos((.72, -.64, -1.8))
        scene, camera = studio_setup(960, 540)
        point_camera(camera, (0, 0, 0), (0, 0, -1))
        camera.data.type, camera.data.sensor_fit = 'PERSP', 'VERTICAL'
        camera.data.sensor_height = 32
        camera.data.lens = 32/(2*math.tan(math.radians(30)))
        scene.render.filepath = str(previews/f'viewmodel-{tier}.png')
        bpy.ops.render.render(write_still=True)


def render_gallery():
    clear()
    for tier in range(6):
        before = set(bpy.context.scene.objects)
        bpy.ops.import_scene.gltf(filepath=str(DEST/f'blaster-{tier}.glb'))
        imported = set(bpy.context.scene.objects)-before
        pivot = bpy.data.objects.new('Gallery %d'%tier, None)
        bpy.context.collection.objects.link(pivot)
        for obj in imported:
            if obj.parent is None:
                obj.parent = pivot
        pivot.rotation_euler = (math.radians(12), 0, math.radians(-63))
        pivot.location = pos(((tier%3-1)*1.95, .9-(tier//3)*1.75, 0))
        data = bpy.data.curves.new('Gallery label', 'FONT')
        data.body, data.align_x, data.size = '%02d  %s'%(tier+1, NAMES[tier]), 'CENTER', .112
        text = bpy.data.objects.new('Label', data)
        bpy.context.collection.objects.link(text)
        text.location = pos(((tier%3-1)*1.95, .18-(tier//3)*1.75, .3))
        text.rotation_euler = (math.pi/2, 0, 0)
        mat = bpy.data.materials.get('Gallery lettering') or material('Gallery lettering', 'b2d4d8', 0, .8)
        data.materials.append(mat)
    scene, camera = studio_setup(1800, 1150)
    camera.data.type, camera.data.ortho_scale = 'ORTHO', 6.15
    point_camera(camera, (0, 0, 8), (0, 0, 0))
    scene.render.filepath = str(DEST/'previews/collection.png')
    bpy.ops.render.render(write_still=True)


def check_toy_contract():
    text = (ROOT/'mod/toy_blaster.gd').read_text(encoding='utf-8')
    block = text.split('const MUZZLE_POSITIONS', 1)[1].split('=', 1)[1].split(']', 1)[0]
    vectors = re.findall(r'Vector3\(([^)]+)\)', block)
    assert len(vectors) == 6
    for actual, expected in zip(vectors, MUZZLES):
        assert all(abs(float(a.strip())-b) < .000001 for a, b in zip(actual.split(','), expected))
    for fragment in ['node.layers = 2', 'node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF',
                     'muzzle.name = "MuzzleTip"', 'muzzle.position = MUZZLE_POSITIONS', 'model.add_child(muzzle)']:
        assert fragment in text
    assert 'model.position' not in text and 'model.scale' not in text


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--render', action='store_true')
    parser.add_argument('--render-only', action='store_true')
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    DEST.mkdir(parents=True, exist_ok=True)
    assert bpy.app.version[:2] == (4, 5), bpy.app.version_string
    if not args.render_only:
        check_toy_contract()
        reports = [make(tier) for tier in range(6)]
        source = {
            'schemaVersion': 3, 'title': 'Balonlu Ev satin pneumatic marble blasters',
            'authorship': 'Original procedural meshes authored locally for this project; no third-party model source',
            'tool': 'Blender '+bpy.app.version_string, 'generator': 'tools/model-blasters.py',
            'generator_sha256': hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
            'third_party_assets': [], 'textures': [], 'units': 'metres', 'axes': 'Godot +Y up, -Z launch',
            'art_direction': 'Compact pneumatic silhouettes; walnut, ivory, satin teal/navy, restrained brass; tier six red-nose finned missile',
            'presentation': {'godot_layers': 2, 'cast_shadow': False, 'container_offset': [.72, -.64, -1.8], 'vertical_fov': 60},
            'budget': {'triangles': 60000, 'mesh_nodes': 2, 'material_surfaces': 16, 'transparent_surfaces': 1},
            'glass': 'Small flush feed inspection window only; six jade marbles, no glass reservoir or transmission dependency',
            'muzzle_contract': 'MuzzleSocket equals unchanged ToyBlaster MuzzleTip; twin right bore, rotary indexed upper bore, rocket nose',
            'gameplay': 'No physics, scripts, timings or projectile behavior exported; six-tier gameplay unchanged',
            'validation': {'local_glb_structure': True, 'marker_contract': True, 'projection_and_sway': True,
                           'tier_design_and_open_bores': True,
                           'blender_render': bool(args.render), 'godot_run': False, 'godot_import': 'Main worker owns import'},
            'models': reports,
        }
        (DEST/'SOURCE.json').write_text(json.dumps(source, indent=2, ensure_ascii=False)+'\n', encoding='utf-8')
        (DEST/'validation.json').write_text(json.dumps({'passed': True, 'models': reports}, indent=2)+'\n', encoding='utf-8')
    if args.render or args.render_only:
        render_viewmodels()
        render_gallery()
    print('BALLOON_MARBLE_TOYS_COMPLETE', flush=True)


if __name__ == '__main__':
    main()
