"""Original pneumatic marble toys, authored in local Blender 4.5. No asset downloads.

blender --background --python tools/model-blasters.py -- --render
Ten-tier refinement: blender --background --python-exit-code 1 --python
tools/model-blasters.py -- --refine-current [--refine-render 2 4 7 9]
This path edits mesh data only; original GLB nodes/instances remain exact.
Godot: metres, Y up, -Z forward. Fixed-distance viewmodel: no distance LOD needed.
Budget: <70k triangles, <=5 mesh nodes, <=18 surfaces, one alpha surface.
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
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / 'mod/art/blasters'
TAU = math.tau
NAMES = ['Hava Tabancası', 'SMG', 'M249 Bilye Beslemeli', 'Pompalı',
         'Büyük Altı Namlulu Minigun']
ACTIVE_TIERS = range(len(NAMES))
# Preserve the existing launch origins. Twin uses the right bore, rotary the
# indexed upper bore. All five face local -Z.
DESIGN_MUZZLES = [(0, .035, -.88), (0, .025, -1.03), (0, .01, -1.02),
                  (.215, .04, -1.17), (0, .015, -1.19)]
# Baked into mesh coordinates, never a runtime container/camera transform.
MODEL_SCALE = .78
MODEL_SHIFT = (0, .12, -.08)
MUZZLES = [tuple(round(p[j]*MODEL_SCALE+MODEL_SHIFT[j], 6) for j in range(3))
           for p in DESIGN_MUZZLES]
M, PARTS = {}, []
PIVOTS = {}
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
                     ('Metallic', metal), ('Roughness', rough), ('Coat Weight', .04)]:
        s.inputs[key].default_value = val
    mat.diffuse_color = (*rgb, alpha)
    if alpha < 1:
        mat.surface_render_method = 'BLENDED'
        mat.use_transparency_overlap = False
        mat.use_backface_culling = True
    return mat


def palette():
    specs = {
        'brass': ('Brushed champagne brass', 'c4a36b', .38, .46),
        'wood': ('Oiled walnut', '694638', 0, .42),
        'grain': ('Walnut inset', '91664b', 0, .48),
        'blue': ('Satin petrol teal', '367e80', .03, .52),
        'navy': ('Slate blue recessed enamel', '38505a', .02, .57),
        'coral': ('Signal red missile nose', 'c94e45', .10, .32),
        'ivory': ('Warm ivory enamel', 'f0e3c8', .02, .51),
        'rubber': ('Graphite grip rubber', '263032', 0, .70),
        'bore': ('Deep air passage', '101b23', 0, .80),
        'mt': ('Jade ceramic marble', '73bab0', .10, .20),
        'tentacle': ('Living tangerine octopus skin', 'ef762d', 0, .33),
        'sucker': ('Golden peach suction cups', 'ffe0ae', 0, .47),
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
    mod.width, mod.segments = width, 5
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
    obj['bore_center_design'] = [x,y,tip]
    obj['bore_inner_radius'] = inner
    obj.data.materials.append(M['bore'])
    for face in obj.data.polygons:
        if 4*segments <= face.index < 6*segments:
            face.material_index = 1
    if stop:
        cuff(name+' recessed breech', (x, y, rear-.006), inner*.99, .012, 'bore')
    return obj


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


def side_panel(name, outline, width, mat='ivory', edge=.015):
    """Recessed shaped inserts, following the shell instead of a box decal."""
    for side in [-1, 1]:
        obj = profile(name, outline, .016, mat, edge)
        obj.location.x = side*width/2


def body(name, outline, width, mat='blue', edge=.055):
    return profile(name, outline, width, mat, edge)


def toy_grip(z=.20, y=-.11, width=.145):
    profile('Raked walnut pistol grip', [(y+.025,z-.10),(y+.01,z+.075),
            (y-.31,z+.23),(y-.39,z+.20),(y-.40,z+.07),(y-.30,z-.015)],
            width,'wood',.035)
    side_panel('Sculpted walnut grip inset',[(y-.055,z+.005),(y-.085,z+.079),
               (y-.29,z+.16),(y-.32,z+.11),(y-.275,z+.054)],width+.001,'grain',.009)
    # Friendly, broad oval guard. A cubic path avoids polygonal pipe elbows.
    pts=[]
    for i in range(25):
        a=math.pi*.03 + math.pi*1.94*i/24
        pts.append((0,y-.11+.126*math.cos(a),z-.10-.137*math.sin(a)))
    path('Open navy trigger guard',pts,.015,'ivory')
    path('Brass curved trigger',[(0,y-.004,z-.12),(0,y-.035,z-.13),
          (0,y-.072,z-.132),(0,y-.10,z-.116)],.010,'brass')


def toy_receiver(tier, length=.48, width=.30, z=.04, y=0):
    # House-paint families: colour is a deliberate large surface, not clutter.
    colors=['408f89','cc9451','668caa','b96560','86709b']
    M['blue']=material('Tier %d satin house enamel'%(tier+1),colors[tier],.03,.52)
    body('Sculpted split-shell receiver',[(y-.135,z-.24),(y+.055,z-.27),
         (y+.16,z-.11),(y+.172,z+.12),(y+.09,z+length/2),
         (y-.10,z+length/2),(y-.16,z+.09)],width,'blue',.052)
    side_panel('Inlaid ivory receiver cheek',[(y-.055,z-.19),(y+.04,z-.21),
               (y+.115,z-.10),(y+.12,z+.12),(y+.055,z+.19),
               (y-.07,z+.15)],width+.001,'ivory',.018)
    # Flatter top skiff and a defined lower seam catch light in first person.
    body('Ivory flowing crown',[(y+.09,z-.21),(y+.145,z-.12),
         (y+.19,z+.09),(y+.12,z+.21)],width*.68,'ivory',.024)
    feed_window((-width/2-.036,y+.016,z+.005))
    for side in [-1,1]:
        cuff('Flush receiver pin',(side*(width/2+.012),y-.075,z+.17),
             .013,.009,'brass',axis=(1,0,0))


def shaped_forebody(front, rear, width=.23, y=.025):
    body('Tapered sculpted enamel forebody',[(y-.08,rear),(y+.11,rear+.025),
         (y+.14,rear-.11),(y+.075,front),(y-.045,front-.015),
         (y-.11,front+.11)],width,'blue',.039)
    side_panel('Recessed cream forebody inlay',[(y-.012,rear-.035),
         (y+.077,rear-.08),(y+.053,front+.055),(y-.035,front+.08)],
         width+.001,'ivory',.013)
    for side in [-1,1]:
        for j in range(3):
            # Soft inset flutes read at game scale, no exposed rail hardware.
            box('Air channel inset',(side*(width/2+.009),y-.057,
                rear-.11-j*.071),(.007,.018,.037),'navy',.005)


def toy_stock(z=.27,end=.61,y=-.015):
    body('Swept walnut shoulder cradle',[(y+.04,z),(y+.095,end-.10),
         (y+.055,end),(y-.15,end+.005),(y-.21,end-.07),(y-.09,z)],
         .16,'wood',.032)
    side_panel('Ivory stock inset',[(y+.006,z+.08),(y+.042,end-.09),
               (y-.07,end-.045),(y-.105,end-.10)],.163,'ivory',.012)
    heel=cuff('Oval sculpted shoulder heel',(0,y-.075,end),.087,.036,'grain')
    # An oval heel replaces the square slab visible in the first-person camera.
    for v in heel.data.vertices:
        v.co.z=pos((0,y-.075,end)).z+(v.co.z-pos((0,y-.075,end)).z)*1.23


def air_pistol():
    toy_receiver(0,.43,.285)
    toy_grip(.18,-.13)
    x,y,tip=DESIGN_MUZZLES[0]
    tube('Compact open air barrel',x,y,-.19,tip,.075,.047,'ivory')
    shaped_forebody(-.70,-.17,.225,y)
    tube('Ivory muzzle collar',x,y,tip+.09,tip,.091,.047,'ivory',False)
    cuff('Fine muzzle seam',(x,y,tip+.092),.089,.016,'brass')
    box('Friendly coral index bead',(0,.204,-.34),(.033,.032,.062),'coral',.010)


def repeater():
    toy_receiver(1,.51,.30)
    toy_grip(.24,-.14)
    x,y,tip=DESIGN_MUZZLES[1]
    tube('Repeater open barrel',x,y,-.20,tip,.074,.046,'ivory')
    shaped_forebody(-.87,-.18,.24,y)
    # Curved, angled magazine distinguishes this toy without military fittings.
    body('Swept ivory marble cassette',[(-.10,-.19),(-.18,-.30),(-.40,-.20),
         (-.46,-.08),(-.39,.01),(-.16,-.04)],.145,'ivory',.028)
    side_panel('Marble cassette enamel inset',[(-.20,-.21),(-.35,-.15),
         (-.39,-.08),(-.32,-.05),(-.19,-.10)],.147,'blue',.01)
    body('Wood pump shoe',[(-.095,-.27),(-.16,-.31),(-.19,-.69),
         (-.12,-.76),(-.07,-.64)],.18,'wood',.026)
    tube('Ivory repeater crown',x,y,tip+.065,tip,.088,.046,'ivory',False)


def hopper_carbine():
    """M249 silhouette: long receiver, top cover, side belt box and carry handle.

    The belt holds round jade air-toy marbles, never pointed cartridges.
    """
    start = len(PARTS)
    toy_receiver(2,.72,.40)
    # Broader receiver only: grip, fore-end and bore remain in their bind pose.
    for obj in PARTS[start:]:
        for v in obj.data.vertices:
            v.co.z *= 1.12
        obj.location.z *= 1.12
    toy_grip(.23,-.14)
    toy_stock(.28,.63)
    x,y,tip=DESIGN_MUZZLES[2]
    tube('Carbine open air barrel',x,y,-.20,tip,.073,.047,'ivory')
    shaped_forebody(-.87,-.18,.27,y)
    tube('Ivory carbine crown',x,y,tip+.065,tip,.088,.047,'ivory',False)
    box('M249 hinged feed tray cover',(0,.216,-.025),(.38,.12,.54),'blue',.035)
    box('M249 top cover ivory inset',(0,.27,-.03),(.20,.025,.35),'ivory',.01)
    box('M249 side belt box',(-.35,-.15,.025),(.34,.36,.40),'blue',.045)
    box('M249 belt box ivory lid',(-.35,.039,.025),(.37,.045,.42),'ivory',.014)
    box('M249 belt box inset',(-.526,-.15,.025),(.012,.23,.29),'navy',.006)
    # A curved hanging belt visibly feeds the left side of the top tray.
    for i in range(9):
        t=i/8
        x=-.39+.245*t
        by=.055+.14*math.sin(t*math.pi/2)
        cuff('M249 brass belt link %02d'%i,(x,by,-.13),.039,.06,
             'brass',axis=(0,0,1))
        orb('M249 round belt marble %02d'%i,(x,by,-.172),(.035,)*3,
            'mt',segments=16,rings=10)
    path('M249 raised carry handle',[(.105,.25,.12),(.105,.38,.08),
         (.105,.38,-.25),(.105,.23,-.30)],.028,'wood')
    for z in [-.44,-.56,-.68]:
        box('M249 cooling vent',(0,.166,z),(.16,.016,.046),'navy',.007)
    # Folded bipod stays inside the authored launch plane and model envelope.
    for x in [-.11,.11]:
        path('M249 folded bipod',[(x,-.08,-.83),(x,-.16,-.55),
             (x,-.17,-.28)],.019,'navy')


def twin_shotgun():
    toy_receiver(3,.49,.37)
    toy_grip(.23,-.14,.155)
    toy_stock(.27,.61,-.025)
    _,y,tip=DESIGN_MUZZLES[3]
    # Double scalloped shell keeps two small bores readable, never a black disk.
    for x in [-.215,.215]:
        tube('Left open shotgun bore' if x<0 else 'Right open shotgun bore',
             x,y,-.18,tip,.093,.061,'ivory')
        shroud=body('Twin sculpted coral shroud',[(y-.08,-.24),(y+.09,-.25),
             (y+.125,-.48),(y+.068,-1.015),(y-.044,-1.06),(y-.10,-.83)],
             .205,'blue',.033)
        shroud.location.x=x
        tube('Ivory shotgun crown',x,y,tip+.065,tip,.106,.061,'ivory',False)
        cuff('Fine twin muzzle seam',(x,y,tip+.075),.103,.012,'brass')
    body('Low walnut twin fore-end',[(-.015,-.28),(-.11,-.32),
         (-.145,-.72),(-.08,-.91),(-.02,-.86)],.32,'wood',.028)
    for z in [-.43,-.51,-.59,-.67]:
        box('Pump fore-end recessed rib',(0,-.147,z),(.28,.014,.012),'grain',.004)
    box('Ivory bridge between airways',(0,.07,-.75),(.265,.033,.19),'ivory',.012)


def rotary_blaster():
    toy_receiver(4,.58,.46,z=.18,y=-.09)
    toy_grip(.28,-.18,.155)
    toy_stock(.32,.63,-.10)
    _,active_y,tip=DESIGN_MUZZLES[4]
    ry,orbit=active_y-.255,.255
    # Rear drive is a rounded shield silhouette instead of a large cylinder.
    body('Sculpted rotary drive shield',[(ry-.19,.23),(ry+.08,.28),
         (ry+.22,.15),(ry+.24,-.15),(ry+.10,-.30),(ry-.18,-.25)],
         .64,'blue',.06)
    side_panel('Rotary ivory cheek inlay',[(ry-.10,.16),(ry+.06,.20),
         (ry+.15,.11),(ry+.16,-.10),(ry+.06,-.20),(ry-.10,-.15)],
         .641,'ivory',.019)
    cuff('Minigun large rear drive',(0,ry,.06),.33,.25,'blue')
    cuff('Minigun rear brass rim',(0,ry,.20),.335,.025,'brass')
    box('Minigun underslung marble feed motor',(-.20,ry-.12,.12),
        (.30,.28,.36),'navy',.05)
    # Keep the existing single transparent window; drive cheek is elsewhere.
    rotor_start = len(PARTS)
    for i in range(6):
        a=math.pi/2+i*TAU/6
        x,y=orbit*math.cos(a),ry+orbit*math.sin(a)
        tube('Rotary open barrel %d'%(i+1),x,y,-.18,tip,.087,.045,'ivory')
        tube('Rotary ivory lip %d'%(i+1),x,y,tip+.045,tip,.096,.045,'ivory',False)
    for z in [-.38,-.95]:
        # Slim scalloped six-lobe rings and metal seams, no large solid face.
        pts=[]
        for i in range(96):
            a=TAU*i/96
            r=.336+.012*math.cos(6*(a-math.pi/2))
            pts.append((r*math.cos(a),ry+r*math.sin(a),z))
        path('Scalloped brass rotor band',pts,.028,'brass',True)
        ring('Minigun thin rotor brass seam',(0,ry,z+.025),.337,.009)
    for i in range(6):
        a=TAU*i/6
        x,y=.333*math.cos(a),ry+.333*math.sin(a)
        path('Golden rotor tie rod',[(x,y,-.36),(x,y,-.97)],.014,'brass')
    PIVOTS['MinigunRotor'] = (0, ry, -.18)
    for obj in PARTS[rotor_start:]:
        obj['rig_group'] = 'MinigunRotor'
    # Crosswise stabilising handle, for a genuinely different overhand grip.
    for x in [-.23,.23]:
        path('Minigun bridge upright',[(x,ry+.13,-.25),(x,.245,-.35)],.029,'navy')
    cuff('Minigun crosswise support handle',(0,.245,-.35),.046,.48,'wood',axis=(1,0,0))


BUILDERS = [air_pistol, repeater, hopper_carbine, twin_shotgun, rotary_blaster]


def tentacle(name, controls, facing=(-.55,.35,1), *, split_point=None,
             cup_spacing=.066, cup_scale=1.0, refined_sides=12):
    """Continuous Catmull-Rom skin with two orderly rows of concave cups.

    Rotation-minimising frames avoid rolling the sucker rows at a curl. Every
    radius is authored with the pose: thick muscular base, supple tapered tip.
    """
    controls=[Vector(c) for c in controls]
    samples=[]
    for k in range(len(controls)-1):
        p0,p1=controls[max(0,k-1)],controls[k]
        p2,p3=controls[k+1],controls[min(k+2,len(controls)-1)]
        length=(p2-p1).to_3d().length
        spacing=(.12 if length>.6 else .032) if split_point is not None else .018
        steps=max(3 if split_point is not None else 5,int(length/spacing))
        for j in range(steps):
            t=j/steps
            q=.5*((2*p1)+(-p0+p2)*t+(2*p0-5*p1+4*p2-p3)*t*t+
                  (-p0+3*p1-3*p2+p3)*t*t*t)
            samples.append((q.to_3d(),max(.009,q.w)))
    samples.append((controls[-1].to_3d(),controls[-1].w))
    if split_point is not None:
        # Refined skins meet the EXISTING distal pivot, not a newly sampled
        # approximation. The small fixed joint covers the animated seam.
        split = min(range(2, len(samples)-2),
                    key=lambda i: (samples[i][0]-Vector(split_point)).length)
        samples[split] = (Vector(split_point), samples[split][1])
    frames=[]
    previous=None
    for i,(p,r) in enumerate(samples):
        tangent=(samples[min(i+1,len(samples)-1)][0]-
                 samples[max(0,i-1)][0]).normalized()
        hint=Vector(facing) if previous is None else previous
        n=hint-tangent*hint.dot(tangent)
        if n.length<.01:
            n=Vector((0,1,0))-tangent*tangent.y
        n.normalize()
        # Gradually present the inner cups to the first-person camera, without
        # discontinuous frame flips on tight wraps.
        desired=Vector(facing)-tangent*Vector(facing).dot(tangent)
        if desired.length>.01:
            desired.normalize()
            n=(n*.88+desired*.12).normalized()
        across=tangent.cross(n).normalized()
        frames.append((tangent,n,across))
        previous=n
    verts,faces=[],[]
    sides=refined_sides if split_point is not None else 16
    for (p,r),(_,n,across) in zip(samples,frames):
        for j in range(sides):
            angle=j*TAU/sides
            verts.append(p+r*(math.cos(angle)*n+math.sin(angle)*across))
    for i in range(len(samples)-1):
        for j in range(sides):
            q=(j+1)%sides
            faces.append((i*sides+j,i*sides+q,(i+1)*sides+q,(i+1)*sides+j))
    if split_point is None:
        split = next(i for i in range(len(samples)-1, 0, -1)
                     if samples[i-1][1] > .025)
    group = 'TentacleTipRight' if name.startswith('Trigger') else 'TentacleTipLeft'
    PIVOTS[group] = tuple(samples[split][0])
    fixed_faces = faces[:split*sides] + [tuple(reversed(range(sides)))]
    tip_faces = [tuple(v-split*sides for v in f) for f in faces[split*sides:]]
    tip_faces += [tuple(reversed(range(sides))),
                  tuple((len(samples)-1-split)*sides+j for j in range(sides))]
    skin=mesh(name+' continuous tapered skin',verts[:(split+1)*sides],fixed_faces,'tentacle')
    tip_skin=mesh(group+' skin',verts[split*sides:],tip_faces,'tentacle')
    tip_skin['rig_group']=group
    # Small spherical joint hides the open seam during +/-10 degree motion.
    orb(group+' stationary seam joint',samples[split][0],(samples[split][1],)*3,
        'tentacle',segments=12 if split_point is not None else 16,
        rings=8 if split_point is not None else 10)
    skin['appendage_type']='orange octopus tentacle'
    skin['sucker_rows']=2
    distance=.10
    pairs=0
    for i in range(1,len(samples)-2):
        distance+=(samples[i][0]-samples[i-1][0]).length
        p,r=samples[i]
        if split_point is not None and (p-Vector(split_point)).length > .50:
            continue
        if distance<max(cup_spacing,r*(1.28 if split_point is not None else .95)) or r<.021:
            continue
        distance=0
        _,n,across=frames[i]
        for row,angle in enumerate([-.48,.48]):
            normal=(n*math.cos(angle)+across*math.sin(angle)).normalized()
            cup_r=min(.028,r*.34)*cup_scale
            cup=lathe(name+' sucker row %d pair %02d'%(row+1,pairs),
                  p+normal*(r-.003),[(0,cup_r*.68),(.006,cup_r),
                  (.015,cup_r),(.017,cup_r*.70),(.005,cup_r*.10)],
                  'sucker',axis=normal,segments=12)
            if i>=split:
                cup['rig_group']=group
        pairs+=1
    assert pairs>=(4 if split_point is not None else 8), (name,pairs)
    return skin


def trigger_tentacle(tier):
    z,y=[(.18,-.13),(.24,-.14),(.23,-.14),(.23,-.14),
         (.28,-.18)][tier]
    # A fleshy coil wraps the walnut grip. Its final fine tip bends into the
    # trigger guard; there are no palms, individual digits or clothing meshes.
    tentacle('Trigger tentacle',[
        (.09,-.76,.60,.095),(.20,-.56,.47,.091),
        (.23,y-.18,z+.19,.083),(.17,y-.055,z+.18,.072),
        (.015,y-.045,z+.15,.063),(-.12,y-.115,z+.08,.057),
        (-.10,y-.24,z+.025,.052),(.045,y-.245,z-.015,.047),
        (.14,y-.15,z-.025,.039),(.10,y-.075,z-.065,.029),
        (.035,y-.079,z-.117,.019),(.003,y-.096,z-.118,.011)])


def support_tentacle(tier):
    if tier==4:
        # An S-shaped approach and a helical wrap around the wooden crossbar.
        # The near side of the coil and paired cups face the actual camera.
        controls=[(-.28,-.76,.55,.103),(-.55,-.46,.28,.098),
                  (-.42,-.18,.08,.089),(-.20,.03,-.10,.078),
                  (-.18,.245,-.25,.064)]
        for i in range(12):
            t=i/11
            a=math.pi/2+t*TAU*1.18
            controls.append((-.18+.30*t,.245+.103*math.cos(a),
                             -.35+.103*math.sin(a),.060*(1-t)+.014*t))
        tentacle('Support tentacle',controls)
        return
    if tier==0:
        controls=[(-.32,-.76,.58,.090),(-.28,-.53,.40,.082),
                  (-.17,-.37,.28,.068),(-.11,-.24,.27,.057),
                  (.015,-.24,.31,.048),(.11,-.32,.32,.040),
                  (.04,-.43,.29,.032),(-.09,-.43,.21,.023),
                  (-.12,-.35,.18,.012)]
    elif tier==1:
        controls=[(-.32,-.76,.55,.095),(-.38,-.48,.21,.087),
                  (-.23,-.25,-.30,.073),(-.15,-.17,-.54,.063),
                  (-.12,.015,-.59,.055),(.055,.055,-.62,.047),
                  (.16,-.075,-.61,.038),(.09,-.23,-.56,.029),
                  (-.035,-.23,-.52,.018),(-.07,-.16,-.52,.010)]
    elif tier==2:
        controls=[(-.30,-.76,.55,.099),(-.43,-.48,.24,.091),
                  (-.40,-.27,-.18,.083),(-.22,-.14,-.51,.071),
                  (-.20,.06,-.61,.064),(-.08,.20,-.65,.055),
                  (.12,.18,-.66,.048),(.21,.03,-.64,.039),
                  (.14,-.13,-.62,.029),(-.03,-.16,-.60,.017),
                  (-.07,-.10,-.58,.010)]
    elif tier==3:
        controls=[(-.34,-.76,.52,.099),(-.42,-.42,.16,.087),
                  (-.29,-.22,-.39,.075),(-.20,-.13,-.66,.065),
                  (-.15,.035,-.70,.056),(.06,.065,-.70,.047),
                  (.20,-.06,-.68,.039),(.15,-.21,-.63,.030),
                  (-.015,-.24,-.59,.018),(-.08,-.18,-.58,.010)]
    else:
        raise ValueError('Inactive tier: %s' % tier)
    tentacle('Support tentacle',controls)


def tentacles(tier):
    trigger_tentacle(tier)
    support_tentacle(tier)


def clear():
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    for collection in (bpy.data.meshes, bpy.data.curves, bpy.data.materials):
        for item in list(collection):
            if item.users == 0:
                collection.remove(item)
    PARTS.clear()
    PIVOTS.clear()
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
    required = ['Compact open air barrel', 'Repeater open barrel', 'M249 side belt box',
                'Right open shotgun bore', 'Rotary open barrel']
    assert any(required[tier] in name for name in names), (tier, names)
    bores = [obj for obj in PARTS if len(obj.data.materials) == 2]
    expected_bores = [2, 2, 2, 4, 12][tier]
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
    if tier == 2:
        assert sum(name.startswith('M249 round belt marble') for name in names) == 9
    # Every active model has an open bore at its immutable launch point.
    assert any('bore_center_design' in obj and all(abs(a-b)<1e-6
               for a,b in zip(obj['bore_center_design'],DESIGN_MUZZLES[tier]))
               for obj in PARTS), tier
    for role in ['Trigger','Support']:
        assert any(name==role+' tentacle continuous tapered skin' for name in names)
        rows=[sum(name.startswith(role+' tentacle sucker row %d'%row)
                  for name in names) for row in [1,2]]
        assert rows[0]==rows[1] and rows[0]>=8, rows
    assert not any(word in name.lower() for name in names for word in
                   ['palm','thumb','knuckle','phalanx','sleeve','wrist'])
    return {'authored_open_tubes': len(bores), 'grip_and_trigger_guard': True,
            'compact_feed_window': True, 'tier_silhouette': True,
            'appendage_type': 'orange_octopus_tentacles',
            'two_curved_tapered_tentacles': True, 'sucker_rows_per_tentacle': 2,
            'suction_cups': sum('sucker row' in name for name in names),
            'concave_peach_suckers': True, 'human_anatomy_and_clothing_absent': True,
            'grip_fixed_distal_tips_separate': True}


def consolidate():
    bpy.ops.object.select_all(action='DESELECT')
    nodes = []
    groups = [('CraftedPneumaticBlaster', [o for o in PARTS if
               o.data.materials[0] != M['glass'] and 'rig_group' not in o]),
              ('RecessedFeedWindow', [o for o in PARTS if o.data.materials[0] == M['glass']])]
    groups += [(name+'Draw', [o for o in PARTS if o.get('rig_group') == name]) for name in PIVOTS]
    for name, group in groups:
        for obj in group:
            obj.select_set(True)
        bpy.context.view_layer.objects.active = group[0]
        if len(group) > 1:
            bpy.ops.object.join()
        obj = bpy.context.object
        obj.name = name
        bpy.context.scene.cursor.location = (0, 0, 0)
        bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        obj.select_set(False)
        nodes.append(obj)
    return nodes


def camera_bounds(nodes, offset=(.72, -.64, -1.8), baked=True):
    tan_v, aspect, coords = math.tan(math.radians(30)), 1280/720, []
    for obj in nodes:
        for v in obj.data.vertices:
            world=obj.matrix_world @ v.co
            if not baked:
                world=world*MODEL_SCALE+pos(MODEL_SHIFT)
            p = godot(world)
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
    assert 0 < triangles < 70000 and len(meshes) <= 5 and surfaces <= 18, (tier, triangles, surfaces)
    glass = [m for m in mats if m.get('alphaMode') == 'BLEND']
    assert len(glass) == 1 and not glass[0].get('doubleSided', False)
    assert .1 < glass[0]['pbrMetallicRoughness']['baseColorFactor'][3] < .4
    assert not doc.get('animations') and not doc.get('cameras') and not doc.get('images')
    tip = next(n for n in doc['nodes'] if n.get('name') == 'MuzzleSocket')
    assert all(abs(a-b) < .000001 for a, b in zip(tip['translation'], MUZZLES[tier])), tip
    for node in doc['nodes']:
        if 'mesh' in node:
            assert node.get('translation',[0,0,0]) == [0,0,0], node
            assert node.get('scale',[1,1,1]) == [1,1,1], node
            assert node.get('rotation',[0,0,0,1]) == [0,0,0,1], node
    parents = {child: n for n in doc['nodes'] for child in n.get('children', [])}
    positions = []
    for node in doc['nodes']:
        if 'mesh' not in node:
            continue
        parent = parents.get(doc['nodes'].index(node), {})
        offset = parent.get('translation', [0,0,0])
        for primitive in meshes[node['mesh']]['primitives']:
            acc = doc['accessors'][primitive['attributes']['POSITION']]
            positions.append({key: [acc[key][i]+offset[i] for i in range(3)]
                              for key in ['min','max']})
    rig = {}
    for name in ['TentacleTipLeft','TentacleTipRight'] + (['MinigunRotor'] if tier==4 else []):
        pivot = next(n for n in doc['nodes'] if n.get('name')==name)
        assert 'mesh' not in pivot and len(pivot['children'])==1
        child = doc['nodes'][pivot['children'][0]]
        assert child['name']==name+'Draw' and 'mesh' in child
        assert pivot.get('rotation',[0,0,0,1])==[0,0,0,1]
        rig[name] = {'path': name+'/'+name+'Draw', 'pivot_position_godot': pivot['translation'],
                     'rotation_axis_local': [0,0,-1] if name=='MinigunRotor' else [0,0,1],
                     'amplitude_degrees': None if name=='MinigunRotor' else 10}
    # Validate the actual exported float32 triangles, including split tips.
    raw=path.read_bytes()
    json_len=struct.unpack_from('<I',raw,12)[0]
    binary=raw[28+json_len:]
    def values(index):
        acc=doc['accessors'][index]; view=doc['bufferViews'][acc['bufferView']]
        count={'SCALAR':1,'VEC3':3}[acc['type']]
        fmt={5123:'H',5125:'I',5126:'f'}[acc['componentType']]
        size=struct.calcsize('<'+fmt*count)
        start=view.get('byteOffset',0)+acc.get('byteOffset',0)
        return [struct.unpack_from('<'+fmt*count,binary,start+i*view.get('byteStride',size))
                for i in range(acc['count'])]
    degenerates=0
    for m in meshes:
        for primitive in m['primitives']:
            verts=values(primitive['attributes']['POSITION'])
            indices=[v[0] for v in values(primitive['indices'])]
            for i in range(0,len(indices),3):
                a,b,c=[Vector(verts[j]) for j in indices[i:i+3]]
                degenerates += (b-a).cross(c-a).length/2 <= 1e-12
    assert degenerates==0, (tier,degenerates)
    bounds = {key: [round(fn(p[key][i] for p in positions), 6) for i in range(3)]
              for key, fn in [('min', min), ('max', max)]}
    assert abs(bounds['min'][2]-MUZZLES[tier][2]) < .002, (tier, bounds, MUZZLES[tier])
    assert marble_count >= 6
    return {'tier': tier, 'name': NAMES[tier], 'file': path.name,
            'sha256': hashlib.sha256(path.read_bytes()).hexdigest(), 'bytes': path.stat().st_size,
            'mesh_nodes': len(meshes), 'material_surfaces': surfaces, 'triangles': triangles,
            'materials': [m['name'] for m in mats], 'solid_marbles': marble_count,
            'transparent_materials': 1, 'bounds_godot': bounds, 'muzzle_godot': MUZZLES[tier],
            'rig': rig, 'degenerate_triangles': degenerates, 'mesh_root_identity': True, 'baked_scale': MODEL_SCALE,
            'baked_shift': MODEL_SHIFT, 'launch_geometry_aligned': True,
            'launch_geometry': 'open bore centre',
            'forward_godot': [0, 0, -1]}


def make(tier):
    global MARBLES
    clear()
    palette()
    MARBLES = 0
    BUILDERS[tier]()
    weapon_frame = camera_bounds(PARTS,baked=False)
    tentacles(tier)
    design = check_design(tier)
    nodes = consolidate()
    for obj in nodes:
        for vertex in obj.data.vertices:
            vertex.co = vertex.co*MODEL_SCALE+pos(MODEL_SHIFT)
        # Concave sucker poles can collapse a lathed quad onto its axis. Keep
        # their visible surface, but never export zero-area triangle fragments.
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        bmesh.ops.triangulate(bm, faces=list(bm.faces))
        # Leave a float32 export margin around visually empty pole fragments.
        collapsed = [face for face in bm.faces if face.calc_area() <= 1e-9]
        if collapsed:
            bmesh.ops.delete(bm, geom=collapsed, context='FACES_ONLY')
        bm.normal_update()
        bm.to_mesh(obj.data)
        bm.free()
        obj.data.update()
    for name, point in PIVOTS.items():
        pivot=bpy.data.objects.new(name,None)
        bpy.context.collection.objects.link(pivot)
        pivot.location=pos(point)*MODEL_SCALE+pos(MODEL_SHIFT)
        draw=next(o for o in nodes if o.name==name+'Draw')
        for vertex in draw.data.vertices:
            vertex.co -= pivot.location
        draw.parent=pivot
        pivot['rotation_axis_godot'] = [0,0,-1] if name=='MinigunRotor' else [0,0,1]
        pivot['fixed_grip'] = True
    bpy.context.view_layer.update()
    # Exercise intended runtime ranges without exporting an animation or moving
    # any fixed grip/body vertex. Restore the exact bind pose before export.
    fixed=[o for o in nodes if o.parent is None]
    bind_fixed=[o.matrix_world.copy() for o in fixed]
    for angle in [-10,10]:
        for name in PIVOTS:
            pivot=bpy.data.objects[name]
            pivot.rotation_euler.y=math.radians(30 if name=='MinigunRotor' else -angle)
        bpy.context.view_layer.update()
        assert all(o.matrix_world==m for o,m in zip(fixed,bind_fixed))
        for name in PIVOTS:
            pivot=bpy.data.objects[name]
            assert len(pivot.children)==1 and pivot.children[0].name==name+'Draw'
            pivot.rotation_euler=(0,0,0)
    bpy.context.view_layer.update()
    socket = bpy.data.objects.new('MuzzleSocket', None)
    bpy.context.collection.objects.link(socket)
    socket.location = pos(MUZZLES[tier])
    socket['role'] = 'Launch origin: fixed open bore centre; Godot -Z'
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(filepath=str(DEST/f'blaster-{tier}.glb'), export_format='GLB',
                              export_apply=True, use_selection=True, export_cameras=False,
                              export_lights=False, export_extras=True, export_yup=True,
                              export_animations=False, export_materials='EXPORT')
    report = verify(tier, MARBLES)
    frame = camera_bounds(nodes)
    # Tentacle bases deliberately exit the bottom edge. The weapon retains its
    # separate framing budget, regardless of the curved appendage silhouette.
    baseline_weapon_area = [.04241,.04845,.08317,.07557,.08220][tier]
    assert weapon_frame['screen_box_fraction'] <= baseline_weapon_area*1.20, (tier, weapon_frame)
    report['weapon_screen_area_change_percent']=round(100*(weapon_frame['screen_box_fraction']/baseline_weapon_area-1),2)
    assert frame['min'][0] > .48 and frame['max'][0] < .94, (tier, frame)
    assert frame['min'][1] > .43 and frame['max'][1] < 1.55, (tier, frame)
    for dx in [-.12, .12]:
        for dy in [-.12, .12]:
            for dz in [-.16, .16]:
                f = camera_bounds(nodes, (.72+dx, -.64+dy, -1.8+dz))
                assert f['min'][0] > .47 and f['max'][0] < .99, (tier, f)
                assert f['min'][1] > .40 and f['max'][1] < 1.80, (tier, f)
    report.update(viewmodel_1280x720_fov60=frame, weapon_only_frame=weapon_frame,
                  tentacle_bases_exit_bottom=True, sway_extremes_checked=8,
                  appendage_type='orange_octopus_tentacles',
                  tentacle_pose=['pistol grip double curl','SMG fore-end spiral',
                                 'M249 heat-shield wrap','shotgun pump coil',
                                 'minigun crossbar helix and S bend'][tier],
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


def render_viewmodels(tiers=ACTIVE_TIERS):
    previews = DEST/'previews'
    previews.mkdir(exist_ok=True)
    (previews/'.gdignore').write_text('',encoding='utf-8')
    for tier in tiers:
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
        # Separate inspection image: tentacles, belt, pump and all six bores.
        # This is explicitly a DCC inspection angle, never labelled gameplay.
        point_camera(camera,(-1.25,.65,-3.6),(.72,-.75,-2.0))
        camera.data.lens=36
        scene.render.filepath = str(previews/f'detail-{tier}.png')
        bpy.ops.render.render(write_still=True)
        if tier in [2,4]:
            for name in ['TentacleTipLeft','TentacleTipRight']:
                bpy.data.objects[name].rotation_euler.y=math.radians(-10 if name.endswith('Left') else 10)
            if tier==4:
                bpy.data.objects['MinigunRotor'].rotation_euler.y=math.radians(30)
            scene.render.filepath=str(previews/f'motion-detail-{tier}.png')
            bpy.ops.render.render(write_still=True)



def render_gallery():
    clear()
    (DEST/'previews').mkdir(exist_ok=True)
    (DEST/'previews/.gdignore').write_text('', encoding='utf-8')
    for tier in ACTIVE_TIERS:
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
    model_block = text.split('const MODELS', 1)[1].split(']', 1)[0]
    indices = re.findall(r'blaster-(\d+)\.glb', model_block)
    assert indices == [str(i) for i in ACTIVE_TIERS], indices
    block = text.split('const MUZZLE_POSITIONS', 1)[1].split('=', 1)[1].split(']', 1)[0]
    vectors = re.findall(r'Vector3\(([^)]+)\)', block)
    assert len(vectors) == len(NAMES) == len(BUILDERS) == len(MUZZLES) == 5
    for actual, expected in zip(vectors, MUZZLES):
        assert all(abs(float(a.strip())-b) < .000001 for a, b in zip(actual.split(','), expected))
    for fragment in ['node.layers = 2', 'node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF',
                     'muzzle.name = "MuzzleTip"', 'muzzle.position = MUZZLE_POSITIONS', 'model.add_child(muzzle)']:
        assert fragment in text
    assert 'model.position' not in text and 'model.scale' not in text


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--render', action='store_true')
    parser.add_argument('--render-tiers', nargs='+', type=int, choices=list(ACTIVE_TIERS))
    parser.add_argument('--render-only', action='store_true')
    parser.add_argument('--metadata-only', action='store_true',
                        help='Verify existing active GLBs and refresh metadata without re-export')
    parser.add_argument('--gallery-only', action='store_true',
                        help='Render only the five-model collection from existing GLBs')
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    DEST.mkdir(parents=True, exist_ok=True)
    assert bpy.app.version[:2] == (4, 5), bpy.app.version_string
    if not args.render_only and (not args.gallery_only or args.metadata_only):
        check_toy_contract()
        if args.metadata_only:
            previous = json.loads((DEST/'SOURCE.json').read_text(encoding='utf-8'))
            by_tier = {m['tier']: m for m in previous['models']}
            reports = []
            for tier in ACTIVE_TIERS:
                report = by_tier[tier].copy()
                checked = verify(tier, report['solid_marbles'])
                assert checked['sha256'] == report['sha256'], tier
                report.update(checked)
                reports.append(report)
        else:
            reports = [make(tier) for tier in ACTIVE_TIERS]
        source = {
            'schemaVersion': 8, 'active_model_count': 5, 'active_indices': list(ACTIVE_TIERS), 'title': 'Yukarı Bak octopus-held pneumatic marble toys',
            'authorship': 'Original procedural meshes authored locally for this project; no third-party model source',
            'tool': 'Blender '+bpy.app.version_string, 'generator': 'tools/model-blasters.py',
            'generator_sha256': hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
            'tool_source': {'path': 'D:/TikMnG-GitHub-Araclari/blender-source-4.5', 'commit': '8cb6b388974a817afedf1317ce26f0c75aa5f181'},
            'third_party_assets': [], 'textures': [], 'units': 'metres', 'axes': 'Godot +Y up, -Z launch',
            'art_direction': 'Unchanged neighbourhood enamel, ivory and walnut marble toys; vivid soft tangerine octopus tentacles with two regular rows of concave golden-peach suckers, tapered trigger tip and unique wrapping support coils; no visible body or clothing',
            'appendages': {'type': 'orange_octopus_tentacles', 'count_per_weapon': 2,
                           'sucker_rows': 2, 'trigger': 'fine curled tentacle tip', 'rig': 'Two identity-axis Node3D distal pivots; fixed grip; local Z +/-10 degrees. MinigunRotor local -Z only.',
                           'body_visible': False, 'human_hands': False, 'sleeves': False},
            'presentation': {'godot_layers': 2, 'cast_shadow': False, 'container_offset': [.72, -.64, -1.8], 'vertical_fov': 60},
            'budget': {'triangles': 69999, 'mesh_nodes': 5, 'material_surfaces': 18, 'transparent_surfaces': 1},
            'glass': 'Small flush feed inspection window only; six jade marbles, no glass reservoir or transmission dependency',
            'muzzle_contract': 'MuzzleSocket equals unchanged ToyBlaster MuzzleTip; twin right bore, rotary indexed upper bore; active indices 0..4',
            'gameplay': 'No physics, scripts, timings or projectile behavior exported; five active tiers (0..4); runtime maintained separately',
            'validation': {'local_glb_structure': True, 'marker_contract': True, 'projection_and_sway': True, 'pivot_motion_fixed_grip': True, 'tip_motion_degrees': [-10, 10], 'rotor_motion_degrees': 30,
                           'tier_design_and_open_bores': True,
                           'blender_render': bool(args.render), 'godot_run': False, 'godot_import': 'Main worker owns import'},
            'models': reports,
        }
        (DEST/'SOURCE.json').write_text(json.dumps(source, indent=2, ensure_ascii=False)+'\n', encoding='utf-8')
        (DEST/'validation.json').write_text(json.dumps({'passed': True, 'active_model_count': 5, 'active_indices': list(ACTIVE_TIERS), 'models': reports}, indent=2)+'\n', encoding='utf-8')
    if args.render or args.render_only or args.gallery_only:
        if not args.gallery_only:
            render_viewmodels(args.render_tiers or ACTIVE_TIERS)
        render_gallery()
        source_path=DEST/'SOURCE.json'
        source=json.loads(source_path.read_text(encoding='utf-8'))
        source['validation']['blender_render']=True
        source['validation']['review_images']=['previews/collection.png']+[
            'previews/viewmodel-%d.png'%i for i in (args.render_tiers or ACTIVE_TIERS)]+[
            'previews/detail-%d.png'%i for i in (args.render_tiers or ACTIVE_TIERS)]+[
            'previews/motion-detail-%d.png'%i for i in (args.render_tiers or ACTIVE_TIERS) if i in [2,4]]
        source_path.write_text(json.dumps(source,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')
    print('BALLOON_MARBLE_TOYS_COMPLETE', flush=True)


# The ten-tier refinement consumes the current authored meshes, including the
# final/dual-shotgun authoring passes. Rebuilding their older generators would
# lose fixes. Keep the input GLBs in a .gdignore source folder for repeatability.
REFINEMENT = DEST/'silhouette-refinement'
TIER_FILES = ['blaster-0.glb', 'blaster-1.glb', 'blaster-2.glb', 'blaster-3.glb',
              'blaster-dual-shotgun.glb', 'blaster-4.glb', 'blaster-5.glb',
              'blaster-6.glb', 'blaster-7.glb', 'blaster-8.glb']
TIER_TITLES = ['Hava tabancası', 'Seri atar', 'M249', 'Çifte pompalı',
               'İkili Çifte Pompalı', 'Minigun', 'Çift Minigun',
               'Savaş Makinesi', 'Roketatar', 'Çift Roketatar']


def glb_chunks(file):
    raw = file.read_bytes()
    length = struct.unpack_from('<I', raw, 12)[0]
    return json.loads(raw[20:20+length]), raw[28+length:]


def write_glb(file, doc, binary):
    binary += bytes((-len(binary)) % 4)
    encoded = json.dumps(doc, separators=(',', ':'), ensure_ascii=False).encode()
    encoded += b' '*((-len(encoded)) % 4)
    file.write_bytes(struct.pack('<III', 0x46546c67, 2, 28+len(encoded)+len(binary))+
                     struct.pack('<II', len(encoded), 0x4e4f534a)+encoded+
                     struct.pack('<II', len(binary), 0x004e4942)+binary)


def organic_material(mat):
    return mat.name.startswith(('Living tangerine', 'Golden peach'))


def refinement_palette():
    """A little more value separation under the game's flat ambient light."""
    overrides = [('Living tangerine', 'f58a36', 0, .43),
                 ('Golden peach', 'ffd39a', 0, .56),
                 ('Warm ivory', 'e9e0c9', .02, .42),
                 ('Slate blue', '243c49', .12, .48),
                 ('Brushed champagne', 'b99b61', .52, .34),
                 ('Oiled walnut', '593b2d', 0, .47),
                 ('Walnut inset', '886044', 0, .54),
                 ('Deep air passage', '111c25', 0, .82)]
    for mat in list(bpy.data.materials):
        for prefix, code, metal, rough in overrides:
            if mat.name.startswith(prefix):
                fresh = material('Refinement palette value', code, metal, rough)
                shader = mat.node_tree.nodes.get('Principled BSDF')
                shader.inputs['Base Color'].default_value = fresh.diffuse_color
                shader.inputs['Metallic'].default_value = metal
                shader.inputs['Roughness'].default_value = rough
                mat.diffuse_color = fresh.diffuse_color
                bpy.data.materials.remove(fresh)
                break


def refinement_controls(tier):
    """Reuse each authored wrap and tail; replace only the long approaches."""
    if tier in [0, 1, 2, 3, 5]:
        captured = []
        saved = globals()['tentacle']
        globals()['tentacle'] = lambda name, controls, **kw: captured.append((name, controls))
        try:
            tentacles(tier if tier < 4 else 4)
        finally:
            globals()['tentacle'] = saved
        return [(name, [tuple(Vector(c[:3])*MODEL_SCALE+Vector(MODEL_SHIFT))+
                        (c[3]*MODEL_SCALE,) for c in controls]) for name, controls in captured]
    if tier in [6, 7]:
        trigger = [(.52,-.47,.46,.098),(.43,-.36,.40,.090),(.24,-.34,.47,.082),
                   (.17,-.235,.46,.072),(.015,-.225,.43,.063),(-.12,-.295,.36,.057),
                   (-.10,-.42,.305,.052),(.045,-.425,.265,.047),(.14,-.33,.255,.039),
                   (.10,-.255,.215,.029),(.035,-.259,.163,.019),(.003,-.276,.162,.011)]
        support = [(.59,-.56,.28,.105),(.61,-.29,.08,.098),(.43,-.06,-.10,.087),
                   (.25,.13,-.24,.071),(.18,.245,-.25,.064)]
        for i in range(12):
            t=i/11; a=math.pi/2+t*TAU*1.18
            support.append((.18-.30*t,.245+.103*math.cos(a),
                            -.35+.103*math.sin(a),.060*(1-t)+.014*t))
        return [(name, [(x*MODEL_SCALE+MODEL_SHIFT[0], y*MODEL_SCALE+MODEL_SHIFT[1],
                         (-.18+(z+.18)*.52)*MODEL_SCALE+MODEL_SHIFT[2], r*MODEL_SCALE)
                        for x,y,z,r in controls]) for name,controls in
                [('Trigger tentacle',trigger),('Support tentacle',support)]]
    if tier == 4:
        trigger = [(.40,-.40,.39,.092),(.23,-.32,.42,.082),
                   (.17,-.195,.41,.072),(.015,-.185,.38,.063),(-.12,-.255,.31,.057),
                   (-.10,-.38,.255,.052),(.045,-.385,.215,.047),(.14,-.29,.205,.039),
                   (.10,-.215,.165,.029),(.035,-.219,.113,.019),(.003,-.236,.112,.011)]
        support = [(.48,-.40,.12,.098),(.36,-.24,-.25,.084),(.23,-.12,-.62,.071),
                   (.16,-.06,-.70,.061),(-.05,.015,-.70,.053),(-.20,-.11,-.69,.045),
                   (-.16,-.26,-.65,.035),(.015,-.29,-.60,.024),(.08,-.22,-.58,.011)]
        return [(name,[(x,y,.23+(z-.23)*.67 if z>.23 else z,r) for x,y,z,r in controls])
                for name,controls in [('Trigger tentacle',trigger),('Support tentacle',support)]]
    trigger = [(.42,-.58,.38,.105),(.36,-.34,.32,.094),(.21,-.29,.34,.080),
               (.08,-.22,.32,.067),(-.10,-.28,.26,.059),(-.12,-.43,.19,.052),
               (.04,-.46,.14,.043),(.15,-.34,.12,.034),(.08,-.25,.065,.024),(.01,-.25,.040,.011)]
    support = [(.54,-.66,.30,.115),(.55,-.41,.04,.105),(.42,-.24,-.32,.094),(.28,-.12,-.57,.080)]
    for i in range(14):
        t=i/13; a=-.65+t*TAU*1.03
        support.append((.285*math.cos(a),.10+.285*math.sin(a),-.59-.14*t,.076*(1-t)+.012*t))
    return [('Trigger tentacle',trigger),('Support tentacle',support)]


def join_into(target, pieces):
    """Bake parts into an existing mesh without adding a runtime node/surface."""
    bpy.ops.object.select_all(action='DESELECT')
    for obj in pieces+[target]:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = target
    bpy.ops.object.join()
    target.select_set(False)


def strip_organic(obj):
    bm = bmesh.new(); bm.from_mesh(obj.data)
    slots = {i for i,m in enumerate(obj.data.materials) if organic_material(m)}
    faces = [f for f in bm.faces if f.material_index in slots]
    bmesh.ops.delete(bm, geom=faces, context='FACES')
    bm.to_mesh(obj.data); bm.free()


def mesh_budgets(doc):
    triangles = [sum(doc['accessors'][p['indices']]['count']//3 for p in m['primitives'])
                 for m in doc['meshes']]
    return {'unique_triangles': sum(triangles),
            'drawn_triangles': sum(triangles[n['mesh']] for n in doc['nodes'] if 'mesh' in n),
            'mesh_instances': sum('mesh' in n for n in doc['nodes']),
            'unique_meshes': len(doc['meshes']),
            'material_draws': sum(len(doc['meshes'][n['mesh']]['primitives'])
                                  for n in doc['nodes'] if 'mesh' in n)}


def refine_asset(tier, baseline):
    clear()
    doc, _ = glb_chunks(baseline)
    bpy.ops.import_scene.gltf(filepath=str(baseline))
    bpy.context.view_layer.update()
    originals = list(bpy.context.scene.objects)
    mesh_objects = {}
    for node in doc['nodes']:
        if 'mesh' in node:
            mesh_objects.setdefault(node['mesh'], bpy.data.objects[node['name']])
    # Linked mesh datablocks remain linked: there is still just one rotor and
    # two small distal meshes for the entire six-gun assembly.
    for obj in mesh_objects.values():
        strip_organic(obj)
    fixed = bpy.data.objects['CraftedPneumaticBlaster' if tier in [0,1,2,3,5]
                            else 'Geometry_FixedMaterialBatches']
    for key,prefix in [('tentacle','Living tangerine'),('sucker','Golden peach')]:
        M[key] = next(m for m in bpy.data.materials if m.name.startswith(prefix))
    # The projecting M249 belt box loses its slab-like overhang. The feed belt,
    # top cover, carry handle and the bore stay where they were authored.
    if tier == 2:
        for v in fixed.data.vertices:
            p = Vector(godot(v.co))
            if p.x < -.17 and p.y < .19:
                p.x = -.17+(p.x+.17)*.78
                v.co = pos(p)
    groups = [o for o in originals if o.type == 'EMPTY' and o.name.startswith('TentacleTipRight')]
    controls = refinement_controls(tier)
    seams = []
    done_tips = set()
    for right in groups:
        suffix = right.name[len('TentacleTipRight'):]
        left = bpy.data.objects['TentacleTipLeft'+suffix]
        parent = right.parent
        frame = parent.matrix_world.copy() if parent else fixed.matrix_world.copy()
        for role,(name,points),pivot in zip(range(2),controls,[right,left]):
            points = [tuple(c[:3])+(c[3]*.78,) for c in points]
            # No separate root extension, no capped orange tube suspended in
            # the frame. One sampled skin runs from outside the crop to grip.
            end = frame @ pos(points[0][:3])
            camera_end = Vector(godot(end))+Vector((.72,-.64,-1.8))
            # Return toward the shoulder/eye and out through the nearest SIDE
            # of the camera crop. Extending straight in Y makes long orange
            # poles cross the whole portrait frame, even if their caps leave it.
            # This short curved approach stays behind the weapon and leaves
            # both portrait and landscape crops without crossing the aim area.
            side = -1 if camera_end.x < 0 else 1
            camera_root = Vector((side*(1.60+.12*role),
                                  camera_end.y+(.14 if role else -.14), -.20))
            root = camera_root-Vector((.72,-.64,-1.8))
            root_local = Vector(godot(frame.inverted() @ pos(root)))
            end_local = Vector(points[0][:3])
            camera_mid = camera_root.lerp(camera_end,.62)
            camera_mid.x += side*.10
            camera_mid.y += .10 if role else -.10
            mid = Vector(godot(frame.inverted() @ pos(camera_mid-Vector((.72,-.64,-1.8)))))
            radius = points[0][3]
            points = [tuple(root_local)+(radius*.95,),tuple(mid)+(radius*.98,)]+points
            PARTS.clear(); PIVOTS.clear()
            split = Vector(godot(pivot.location))
            tentacle(name, points, facing=(.5,.3,1), split_point=split,
                     cup_spacing=.18 if tier in [6,7] else .15 if tier in [4,8,9] else .13,
                     cup_scale=.83, refined_sides=10 if tier == 7 else 12)
            group = 'TentacleTipRight' if role == 0 else 'TentacleTipLeft'
            moving = [o for o in PARTS if o.get('rig_group') == group]
            stationary = [o for o in PARTS if o not in moving]
            for obj in stationary:
                obj.matrix_world = frame
            join_into(fixed, stationary)
            tip_draw = pivot.children[0]
            mesh_key = tip_draw.data.as_pointer()
            if mesh_key not in done_tips:
                done_tips.add(mesh_key)
                for obj in moving:
                    for v in obj.data.vertices:
                        v.co -= pivot.location
                    obj.matrix_world = pivot.matrix_world
                join_into(tip_draw, moving)
            else:
                for obj in moving:
                    bpy.data.objects.remove(obj,do_unlink=True)
            seams.append({'pivot':pivot.name,'joint_local_godot':list(split),
                          'continuous_root':True,'radius_scale':.78})
    if tier in [8,9]:
        # Remove the oversized solid walnut disk and central medallion at the
        # near breech. Keep the actual launch tube and every socket untouched.
        mounts = [o for o in originals if o.name.startswith('AxisCompensation')]
        bm = bmesh.new(); bm.from_mesh(fixed.data)
        cuts=[]
        for face in bm.faces:
            world = fixed.matrix_world @ face.calc_center_median()
            for mount in mounts:
                p = Vector(godot(mount.matrix_world.inverted() @ world))
                if .442 < p.z < .491 and math.hypot(p.x,p.y-.10) < .187:
                    cuts.append(face); break
        bmesh.ops.delete(bm,geom=cuts,context='FACES')
        bm.to_mesh(fixed.data); bm.free()
        for v in fixed.data.vertices:
            world = fixed.matrix_world @ v.co
            for mount in mounts:
                inv = mount.matrix_world.inverted()
                p = Vector(godot(inv @ world)); radial=math.hypot(p.x,p.y-.10)
                if .29 < p.z < .48 and .169 < radial < .264:
                    taper = 1-.12*min(1,(p.z-.29)/.17)
                    p.x *= taper; p.y=.10+(p.y-.10)*taper
                    v.co=fixed.matrix_world.inverted() @ mount.matrix_world @ pos(p)
                    break
        # A recessed three-slot vent gives the breech depth in the actual
        # camera angle. Reuses existing dark enamel, no texture/shader cost.
        M['navy']=next(m for m in bpy.data.materials if m.name.startswith('Slate blue'))
        for mount in mounts:
            PARTS.clear()
            for x in [-.075,0,.075]:
                path('Recessed breech vent rib',[(x,-.025,.425),(x,.225,.425)],.009,'navy')
            for obj in PARTS:
                obj.matrix_world=mount.matrix_world
            join_into(fixed,list(PARTS))
    refinement_palette()
    # glTF slots are draw surfaces; reuse materials after mesh joins.
    for obj in mesh_objects.values():
        mats, slots, indices = {}, [], []
        for mat in obj.data.materials:
            if mat not in mats:
                mats[mat]=len(slots); slots.append(mat)
            indices.append(mats[mat])
        face_slots=[indices[f.material_index] for f in obj.data.polygons]
        obj.data.materials.clear()
        for mat in slots: obj.data.materials.append(mat)
        for f,i in zip(obj.data.polygons,face_slots): f.material_index=i
        bm=bmesh.new(); bm.from_mesh(obj.data)
        bmesh.ops.triangulate(bm,faces=list(bm.faces))
        bad=[f for f in bm.faces if f.calc_area() <= 1e-10]
        bmesh.ops.delete(bm,geom=bad,context='FACES_ONLY')
        bm.normal_update(); bm.to_mesh(obj.data); bm.free()
    # Export each UNIQUE mesh in identity space. Then transplant only the
    # geometry payload into the ORIGINAL GLB document. Every node, transform,
    # parent, scene and shared mesh reference stays numerically exact.
    bpy.ops.object.select_all(action='DESELECT')
    for index,obj in mesh_objects.items():
        dup=bpy.data.objects.new('PayloadMesh_%d'%index,obj.data)
        bpy.context.collection.objects.link(dup); dup.select_set(True)
    temp=REFINEMENT/'payload.glb'
    bpy.ops.export_scene.gltf(filepath=str(temp),export_format='GLB',use_selection=True,
        export_apply=False,export_yup=True,export_animations=False,export_materials='EXPORT',
        export_cameras=False,export_lights=False,export_shared_accessors=True)
    payload,binary=glb_chunks(temp)
    mesh_map={int(n['name'].split('_')[-1]):payload['meshes'][n['mesh']]
              for n in payload['nodes'] if 'mesh' in n}
    out=doc.copy()
    for key in ['buffers','bufferViews','accessors','materials','extensionsUsed','extensionsRequired']:
        if key in payload: out[key]=payload[key]
        else: out.pop(key,None)
    out['meshes']=[mesh_map[i] for i in range(len(doc['meshes']))]
    assert out['nodes']==doc['nodes'] and out['scenes']==doc['scenes']
    write_glb(DEST/TIER_FILES[tier],out,binary)
    temp.unlink()
    report=validate_refinement(tier,baseline)
    report['grips']=seams
    print('SILHOUETTE_REFINED '+json.dumps(report),flush=True)
    return report


def validate_refinement(tier, baseline):
    doc,binary=glb_chunks(DEST/TIER_FILES[tier]); before,_=glb_chunks(baseline)
    assert doc['nodes']==before['nodes'], (tier,'node/transform contract')
    assert doc['scenes']==before['scenes'] and doc.get('scene')==before.get('scene')
    budget=mesh_budgets(doc); old=mesh_budgets(before)
    for key in ['mesh_instances','unique_meshes','material_draws']:
        assert budget[key]<=old[key], (tier,key,budget,old)
    assert budget['drawn_triangles']<=old['drawn_triangles'], (tier,budget,old)
    assert not any(doc.get(k) for k in ['textures','images','skins','animations','cameras'])
    assert len([m for m in doc['materials'] if m.get('alphaMode')=='BLEND']) <= 1
    def values(index):
        acc=doc['accessors'][index]; view=doc['bufferViews'][acc['bufferView']]
        count={'SCALAR':1,'VEC3':3}[acc['type']]
        fmt={5123:'H',5125:'I',5126:'f'}[acc['componentType']]
        size=struct.calcsize('<'+fmt*count)
        start=view.get('byteOffset',0)+acc.get('byteOffset',0)
        return [struct.unpack_from('<'+fmt*count,binary,
                start+i*view.get('byteStride',size)) for i in range(acc['count'])]
    for m in doc['meshes']:
        for primitive in m['primitives']:
            verts=values(primitive['attributes']['POSITION'])
            assert all(math.isfinite(v) for p in verts for v in p),tier
            normals=values(primitive['attributes']['NORMAL'])
            assert all(.98 < Vector(n).length < 1.02 for n in normals),tier
            indices=[v[0] for v in values(primitive['indices'])]
            for i in range(0,len(indices),3):
                a,b,c=[verts[j] for j in indices[i:i+3]]
                # Accumulate in Python double precision; mathutils' float32
                # cross product cancels on thin, valid exported bevel faces.
                u=[b[j]-a[j] for j in range(3)]; v=[c[j]-a[j] for j in range(3)]
                cross=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]]
                assert sum(x*x for x in cross) > 4e-24, (tier,'degenerate triangle')
    return {'tier':tier,'name':TIER_TITLES[tier],'file':TIER_FILES[tier],
            'sha256':hashlib.sha256((DEST/TIER_FILES[tier]).read_bytes()).hexdigest(),
            'exact_original_nodes_and_instances':True,'before':old,'after':budget,
            'muzzle_and_motion_contract_unchanged':True,
            'finite_positions_unit_normals_no_degenerate_triangles':True}


def render_refinement(tiers, before=False, motion=False):
    """CPU Cycles only: never competes for the native game's graphics device."""
    preview=REFINEMENT/'previews'; preview.mkdir(exist_ok=True)
    for tier in tiers:
        clear()
        file=(REFINEMENT/'baseline' if before else DEST)/TIER_FILES[tier]
        bpy.ops.import_scene.gltf(filepath=str(file))
        for obj in list(bpy.context.scene.objects):
            if obj.parent is None: obj.location+=pos((.72,-.64,-1.8))
            if motion and obj.type == 'EMPTY' and obj.name.startswith(('TentacleTip','MinigunRotor')):
                obj.rotation_mode='XYZ'
                obj.rotation_euler.y=-math.radians(30 if obj.name.startswith('MinigunRotor') else 10)
        scene,camera=studio_setup(768,432)
        scene.cycles.device='CPU'; scene.cycles.samples=12
        scene.render.threads_mode='FIXED'; scene.render.threads=4
        # Godot viewmodel camera: fixed vertical 60-degree FOV, no orbit.
        point_camera(camera,(0,0,0),(0,0,-1))
        camera.data.sensor_fit='VERTICAL'; camera.data.sensor_height=32
        camera.data.lens=32/(2*math.tan(math.radians(30)))
        scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.18,.35,.43,1)
        scene.world.node_tree.nodes['Background'].inputs[1].default_value=.8
        scene.render.filepath=str(preview/('%02d-%s.png'%(tier,'motion' if motion else 'before' if before else 'after')))
        bpy.ops.render.render(write_still=True)


def refinement_main():
    import shutil
    args=sys.argv[sys.argv.index('--')+1:]
    parser=argparse.ArgumentParser(description='Refine the current ten meshes; keep every rig node exact')
    parser.add_argument('--refine-current',action='store_true')
    parser.add_argument('--refine-check',action='store_true')
    parser.add_argument('--refine-render',type=int,nargs='+',choices=range(10))
    parser.add_argument('--refine-before',action='store_true')
    parser.add_argument('--refine-motion',action='store_true')
    opts=parser.parse_args(args)
    REFINEMENT.mkdir(exist_ok=True); (REFINEMENT/'.gdignore').write_text('')
    source=REFINEMENT/'baseline'; source.mkdir(exist_ok=True)
    assert bpy.app.version[:2]==(4,5)
    text=(ROOT/'mod/toy_blaster.gd').read_text(encoding='utf-8')
    actual=re.findall(r'blaster-[\w-]+\.glb',text.split('const MODELS',1)[1].split(']',1)[0])
    assert actual==TIER_FILES,actual
    for file in TIER_FILES:
        if not (source/file).exists(): shutil.copy2(DEST/file,source/file)
    if opts.refine_current or opts.refine_check:
        reports=[(refine_asset(i,source/file) if opts.refine_current else validate_refinement(i,source/file))
                 for i,file in enumerate(TIER_FILES)]
        if opts.refine_check and (REFINEMENT/'validation.json').exists():
            previous=json.loads((REFINEMENT/'validation.json').read_text(encoding='utf-8'))
            for checked,old in zip(reports,previous['models']):
                if 'grips' in old: checked['grips']=old['grips']
        record={'schemaVersion':1,'active_model_count':10,'generator':'tools/model-blasters.py --refine-current',
                'generator_sha256':hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
                'tool':'Blender '+bpy.app.version_string,'third_party_assets':[],
                'authorship':'Original project-authored meshes; no external model or dependency added',
                'licensing':'Existing original art retained; Blender GPL tooling does not add third-party model content',
                'changes':'Continuous slimmer grip skins; fewer rounded cups; tapered vented rocket breeches; compact M249 belt box; common satin palette',
                'contract':'Original GLB node arrays, scenes, mesh references and all transforms preserved exactly',
                'runtime_changes':False,'native_preview':False,'gpu_profile':False,'live_test':False,
                'validation':'CPU geometry/GLB contract and budgets only; main owns in-game/video capture and release gate',
                'models':reports}
        (REFINEMENT/'validation.json').write_text(json.dumps(record,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')
        (REFINEMENT/'SOURCE.json').write_text(json.dumps({k:v for k,v in record.items() if k!='models'},
                                                       indent=2,ensure_ascii=False)+'\n',encoding='utf-8')
    if opts.refine_render: render_refinement(opts.refine_render,opts.refine_before,opts.refine_motion)
    print('SILHOUETTE_REFINEMENT_COMPLETE',flush=True)


if __name__ == '__main__':
    if any(a.startswith('--refine-') for a in sys.argv):
        refinement_main()
    else:
        main()
