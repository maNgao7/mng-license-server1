"""Original Balonlu Ev neighbours. Run with the installed Blender 4.5 LTS.

No downloaded models, textures, fonts, add-ons or rig dependencies. All authoring
coordinates are Godot metres: Y up, +Z forward. The exported empty-node rig is
intentionally NOT an armature: GDScript controls these named rigid pivots.
Example: blender --background --factory-startup --python tools/model-elder.py
Append -- --verify-only to validate existing exports without rebuilding them.
"""
from __future__ import annotations

import hashlib
import json
import math
from pathlib import Path
import struct
import sys

import bpy
import bmesh
from mathutils import Matrix, Quaternion, Vector

DEST = Path(__file__).resolve().parents[1] / "mod" / "art" / "elder"
DEST.mkdir(parents=True, exist_ok=True)
SOURCE = DEST / "source"
SOURCE.mkdir(exist_ok=True)
(SOURCE / ".gdignore").write_text("", encoding="utf-8")
TAU = math.tau
COLORS = {
    "skin": "e8ac80", "skin_light": "f2bf96", "blush": "da8b73",
    "crease": "b77c62", "lip": "aa6b59", "mouth": "683e37",
    "hair": "e1ddd0", "hair_light": "f5ecda", "hair_dark": "b9b5a9",
    "teal": "286c68", "teal_light": "3b8379", "teal_dark": "205653",
    "ochre": "c69949", "ochre_light": "dfb667", "ochre_dark": "a47835",
    "cream": "f5dfb4", "shirt_shadow": "d7c49d", "scarf": "9b5149",
    "cap": "63705b", "cap_light": "7b866d", "cap_dark": "414d40",
    "pants": "414c55", "pants_light": "53606a", "pants_dark": "34404a",
    "leather": "734e38", "leather_light": "906747", "sole": "3c3530",
    "welt": "b38b5b", "cane": "8a5934", "cane_dark": "633d27",
    "brass": "d9b66b", "ivory": "fff4d9", "eye": "41352b",
    "iris": "718275", "pupil": "1e2b2a", "white": "fff8e7",
    "coral": "ac6463", "coral_light": "c27b75", "coral_dark": "8d4a52",
    "apron": "dbbd8d", "apron_light": "edd6af", "plum": "65546a",
    "leaf": "70876a", "flower": "af6a75",
}


def linear(v):
    return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4


def color(key):
    code = COLORS.get(key, key)
    return tuple(linear(int(code[i:i + 2], 16) / 255) for i in (0, 2, 4)) + (1.0,)


def coord(p):
    return Vector((p[0], -p[2], p[1]))


def empty(name, p, parent=None):
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    obj.empty_display_type = 'SPHERE'
    obj.empty_display_size = 0.025
    obj.location = coord(p)
    bpy.context.view_layer.update()
    if parent:
        world = obj.matrix_world.copy()
        obj.parent = parent
        obj.matrix_world = world
    bpy.context.view_layer.update()
    return obj


def material(name, roughness, metallic=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metallic
    attr = mat.node_tree.nodes.new('ShaderNodeVertexColor')
    attr.layer_name = "Color"
    mat.node_tree.links.new(attr.outputs['Color'], shader.inputs['Base Color'])
    return mat


class Sculpt:
    """Aggregate every small sculpted form into ONE mesh per pivot/material."""

    def __init__(self, name):
        self.root = empty(name, (0, 0, 0))
        self.joints = {name: self.root}
        self.groups = {}
        self.materials = [material(name + "_Pigment", 0.69),
                          material(name + "_Eyes", 0.24),
                          material(name + "_Brass", 0.31, 0.55)]

    def joint(self, name, p, parent=None):
        obj = empty(self.root.name + "::" + name, p, self.joints[parent] if parent else self.root)
        self.joints[name] = obj
        return obj

    def geo(self, joint, verts, faces, pigment, finish=0, shades=None):
        bucket = self.groups.setdefault((joint, finish), [[], [], []])
        offset = len(bucket[0])
        bucket[0].extend(verts)
        bucket[1].extend(tuple(offset + i for i in face) for face in faces)
        base = color(pigment) if not callable(pigment) else None
        if callable(pigment):
            bucket[2].extend(pigment(v) for v in verts)
        elif shades:
            bucket[2].extend(tuple(c * shades[i] for c in base[:3]) + (1,)
                             for i in range(len(verts)))
        else:
            bucket[2].extend([base] * len(verts))

    def ell(self, joint, p, r, pigment, segments=24, rings=14, tilt=0.0, finish=0):
        verts, faces, shades = [], [], []
        # Non-degenerate pole fans make every component a closed manifold.
        def point(x, y, z):
            ct, st = math.cos(tilt), math.sin(tilt)
            return (p[0] + x * ct - y * st, p[1] + x * st + y * ct, p[2] + z)
        verts.append(point(0, -r[1], 0))
        shades.append(0.96)
        for j in range(1, rings):
            v = -math.pi / 2 + j * math.pi / rings
            for i in range(segments):
                a = TAU * i / segments
                verts.append(point(r[0] * math.cos(v) * math.sin(a),
                                   r[1] * math.sin(v), r[2] * math.cos(v) * math.cos(a)))
                shades.append(0.98 + 0.025 * math.sin(v))
        top = len(verts)
        verts.append(point(0, r[1], 0))
        shades.append(1.0)
        for i in range(segments):
            faces.append((0, 1 + (i + 1) % segments, 1 + i))
        for j in range(rings - 2):
            for i in range(segments):
                a = 1 + j * segments + i
                b = 1 + j * segments + (i + 1) % segments
                faces.append((a, b, b + segments, a + segments))
        for i in range(segments):
            faces.append((top, top - segments + i, top - segments + (i + 1) % segments))
        self.geo(joint, verts, faces, pigment, finish, shades)

    def loft(self, joint, profile, pigment, segments=40, smooth=3, arc=None, sculpt=None):
        """Cubic silhouette: profile entries (height, halfwidth, depth, zcentre)."""
        rows = []
        for i in range(len(profile) - 1):
            a, b = profile[max(0, i - 1)], profile[i]
            c, d = profile[i + 1], profile[min(len(profile) - 1, i + 2)]
            for step in range(smooth):
                t = step / smooth
                rows.append(tuple(0.5 * (2 * b[k] + (-a[k] + c[k]) * t
                                  + (2*a[k] - 5*b[k] + 4*c[k] - d[k]) * t*t
                                  + (-a[k] + 3*b[k] - 3*c[k] + d[k]) * t*t*t)
                                  for k in range(4)))
        rows.append(profile[-1])
        verts, faces, shades = [], [], []
        count = segments if arc is None else segments + 1
        for j, (y, rx, rz, cz) in enumerate(rows):
            for i in range(count):
                theta = TAU * i / segments if arc is None else arc[0] + (arc[1] - arc[0]) * i / segments
                x, z = max(rx, 0.001) * math.sin(theta), cz + max(rz, 0.001) * math.cos(theta)
                if sculpt:
                    x, yv, z = sculpt(x, y, z, theta)
                else:
                    yv = y
                verts.append((x, yv, z))
                shades.append(0.965 + 0.025 * math.sin(j / max(1, len(rows)-1) * math.pi))
        for j in range(len(rows) - 1):
            for i in range(count if arc is None else count - 1):
                nxt = (i + 1) % count
                faces.append((j*count+i, j*count+nxt, (j+1)*count+nxt, (j+1)*count+i))
        if arc is None:
            faces.append(tuple(reversed(range(count))))
            faces.append(tuple((len(rows)-1)*count+i for i in range(count)))
        self.geo(joint, verts, faces, pigment, shades=shades)

    def tube(self, joint, points, radius, pigment, sides=9, finish=0):
        if 2 < len(points) <= 7:
            # Sculpted piping, collars and fingers use curved paths, not elbows.
            controls=[(*p, radius[i] if isinstance(radius,(list,tuple)) else radius)
                      for i,p in enumerate(points)]
            rows=[]
            for i in range(len(controls)-1):
                a,b=controls[max(0,i-1)],controls[i]
                c,d=controls[i+1],controls[min(len(controls)-1,i+2)]
                for j in range(4):
                    t=j/4
                    rows.append(tuple(.5*(2*b[k]+(-a[k]+c[k])*t+
                        (2*a[k]-5*b[k]+4*c[k]-d[k])*t*t+
                        (-a[k]+3*b[k]-3*c[k]+d[k])*t*t*t) for k in range(4)))
            rows.append(controls[-1])
            points=[r[:3] for r in rows]
            radius=[max(.0001,r[3]) for r in rows]
        verts, faces = [], []
        for j, point in enumerate(points):
            p = Vector(point)
            direction = Vector(points[min(j+1, len(points)-1)]) - Vector(points[max(0, j-1)])
            direction.normalize()
            normal = direction.cross(Vector((0, 0, 1)))
            if normal.length < 0.05:
                normal = direction.cross(Vector((1, 0, 0)))
            normal.normalize()
            across = direction.cross(normal).normalized()
            rad = radius[j] if isinstance(radius, (list, tuple)) else radius
            for i in range(sides):
                a = TAU * i / sides
                verts.append(tuple(p + rad * (normal * math.cos(a) + across * math.sin(a))))
        for j in range(len(points)-1):
            for i in range(sides):
                n = (i+1) % sides
                faces.append((j*sides+i, j*sides+n, (j+1)*sides+n, (j+1)*sides+i))
        faces.extend([tuple(reversed(range(sides))),
                      tuple((len(points)-1)*sides+i for i in range(sides))])
        self.geo(joint, verts, faces, pigment, finish)

    def arc(self, joint, centre, rx, ry, a, b, radius, pigment, count=20, finish=0):
        self.tube(joint, [(centre[0] + rx * math.cos(t), centre[1] + ry * math.sin(t), centre[2])
                         for t in [a + (b-a)*i/count for i in range(count+1)]], radius, pigment, finish=finish)

    def bake(self):
        objects = []
        for (joint, finish), (verts, faces, colors) in self.groups.items():
            pivot = self.joints[joint]
            inv = pivot.matrix_world.inverted()
            mesh = bpy.data.meshes.new(joint + "_Surface")
            mesh.from_pydata([inv @ coord(v) for v in verts], [], faces)
            mesh.update()
            bm = bmesh.new()
            bm.from_mesh(mesh)
            bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
            bm.to_mesh(mesh)
            bm.free()
            attribute = mesh.color_attributes.new(name="Color", type='FLOAT_COLOR', domain='POINT')
            for item, value in zip(attribute.data, colors):
                item.color = value
            for face in mesh.polygons:
                face.use_smooth = True
            obj = bpy.data.objects.new(joint + ["_Sculpt", "_Eyes", "_Fittings"][finish], mesh)
            bpy.context.collection.objects.link(obj)
            obj.parent = pivot
            obj.data.materials.append(self.materials[finish])
            objects.append(obj)
        bpy.context.view_layer.update()
        return objects


def face(s, head, base, female=False):
    """One sculpted face: integrated nose/cheeks and shallow inset almond eyes.

    All colour variation is vertex pigment. Nothing is painted with floating
    cheek disks; eye contours follow the very same surface as the head mesh.
    """
    ox,oy,oz=base
    profile=[(-.235,.042,.055,.038),(-.212,.115,.106,.026),
             (-.155,.173,.143,.011),(-.072,.210,.164,-.003),
             (.025,.218,.173,-.009),(.120,.207,.164,-.017),
             (.195,.175,.143,-.023),(.238,.111,.091,-.025),
             (.252,.006,.008,-.025)]
    if female:
        profile=[(y,x*.94,z*.98,c) for y,x,z,c in profile]

    def dims(y):
        i=next((i for i in range(len(profile)-1) if y<=profile[i+1][0]),len(profile)-2)
        a,b=profile[max(0,i-1)],profile[i]
        c,d=profile[i+1],profile[min(len(profile)-1,i+2)]
        # Invert the same Catmull-Rom height interpolation used by loft().
        low,high=0.,1.
        def cat(k,t):
            return .5*(2*b[k]+(-a[k]+c[k])*t+(2*a[k]-5*b[k]+4*c[k]-d[k])*t*t+
                       (-a[k]+3*b[k]-3*c[k]+d[k])*t*t*t)
        for _ in range(16):
            t=(low+high)/2
            if cat(0,t)<y: low=t
            else: high=t
        return [cat(k,(low+high)/2) for k in (1,2,3)]

    def relief(x,y):
        cheek=.013*math.exp(-((abs(x)-.132)/.066)**2-((y+.065)/.062)**2)
        socket=-.013*math.exp(-((abs(x)-.091)/.051)**2-((y-.046)/.036)**2)
        bridge=.030*math.exp(-(x/.034)**2-((y+.007)/.085)**2)
        nose=(.074 if not female else .061)*math.exp(-(x/(.049 if not female else .043))**2-((y+.068)/.034)**2)
        muzzle=.012*math.exp(-(x/.087)**2-((y+.145)/.045)**2)
        upper_fold=.021*math.exp(-((abs(x)-.092)/.057)**4-((y-.084)/.011)**2)
        return cheek+socket+bridge+nose+muzzle+upper_fold

    def front(x,y):
        rx,rz,cz=dims(y)
        f=math.sqrt(max(0,1-(x/rx)**2))
        return cz+rz*f+relief(x,y)*f**2

    def p(x,y,z=None,lift=0):
        return ox+x,oy+y,oz+(front(x,y) if z is None else z)+lift

    def sculpt(x,y,z,theta):
        return ox+x,oy+y,oz+z+relief(x,y)*max(0,math.cos(theta))**2

    def skin_pigment(v):
        x,y,z=v[0]-ox,v[1]-oy,v[2]-oz
        blush=.36*math.exp(-((abs(x)-.141)/.058)**2-((y+.071)/.040)**2)*max(0,min(1,(z+.04)/.17))
        warm=.12*math.exp(-(x/.048)**2-((y+.073)/.032)**2)
        c1,c2=color('skin'),color('blush')
        t=min(.42,blush+warm)
        return tuple(c1[i]*(1-t)+c2[i]*t for i in range(3))+(1,)

    s.loft(head,profile,skin_pigment,segments=88,smooth=6,sculpt=sculpt)

    def lens(joint,cx,cy,rx,ry,pigment,lift=.002,depth=.005,finish=0,almond=False,eyelid=False):
        # Closed shallow lens with a pointed almond boundary for the sclera.
        n,rings=48,5
        verts=[p(cx,cy,lift=lift+depth)]
        faces=[]
        for ring in range(1,rings+1):
            r=ring/rings
            for k in range(n):
                a=TAU*k/n
                x=cx+rx*r*math.cos(a)
                yy=math.sin(a)
                y=cy+ry*r*yy*(abs(yy)**.24 if almond else 1)
                if eyelid:
                    # Rest-open collapse is concealed inside the upper fold.
                    # Depth stays on the eye plane instead of forming a fin.
                    verts.append(p(x,y,z=front(x,cy)+lift+depth*(1-r*r)))
                else:
                    verts.append(p(x,y,lift=lift+depth*(1-r*r)))
        for k in range(n): faces.append((0,1+k,1+(k+1)%n))
        for ring in range(rings-1):
            for k in range(n):
                a=1+ring*n+k;b=1+ring*n+(k+1)%n
                faces.append((a,b,b+n,a+n))
        back=len(verts)
        verts.append(p(cx,cy,lift=lift-.004))
        for k in range(n): faces.append((back,1+(rings-1)*n+(k+1)%n,1+(rings-1)*n+k))
        s.geo(joint,verts,faces,pigment,finish)

    for side in [-1,1]:
        ex=side*.092; ey=.047
        lens(head,ex,ey,.050,.025,'ivory',.002,.006,1,True)
        lens(head,ex-side*.003,ey+.001,.020,.022,'iris',.008,.003,1)
        lens(head,ex-side*.003,ey+.001,.0105,.015,'pupil',.011,.002,1)
        lens(head,ex-.007,ey+.009,.0048,.0055,'white',.014,.001,1)
        for upper in [True,False]:
            pts=[]
            for k in range(33):
                a=(math.pi*k/32 if upper else math.pi+math.pi*k/32)
                x=ex+.0505*math.cos(a)
                y=ey+.0255*math.sin(a)*abs(math.sin(a))**.24
                pts.append(p(x,y,lift=.003))
            s.tube(head,pts,.0045 if upper else .003,'skin_light',10)
        # Slim, shaped brows follow the skull rather than jutting out in space.
        pts=[]
        for k in range(17):
            t=k/16;x=ex+side*(-.045+.093*t)
            y=.106+.012*math.sin(math.pi*t)-.013*t
            pts.append(p(x,y,lift=.004))
        s.tube(head,pts,[.003+.006*math.sin(math.pi*k/16)**.6 for k in range(17)],
               'hair_dark' if female else 'hair',12)
        # Keep the original rigid blink anchor; only the lid mesh is redesigned.
        blink='Blink_'+('L' if side>0 else 'R')
        s.joint(blink,(ox+side*.095,oy+.085,oz+.204),head)
        lens(blink,ex,ey,.051,.027,'skin',.014,.001,0,True,True)
        # Recessed ear with a single soft helix, no stacked button volumes.
        s.ell(head,(ox+side*.214,oy-.018,oz-.012),(.036,.063,.026),'skin',32,20,side*.12)
        s.ell(head,(ox+side*.224,oy-.018,oz+.009),(.014,.033,.004),'blush',24,16)
        for j in range(2):
            pts=[p(side*(.145+.028*k/12),.002-j*.013-.005*math.sin(math.pi*k/12),lift=.0013)
                 for k in range(13)]
            s.tube(head,pts,[.0007+.0006*math.sin(math.pi*k/12) for k in range(13)],'crease',6)
        lens(head,side*.026,-.090,.009,.0035,'crease',.0008,.0007)

    # Small closed smile carved into the lower face. All contours conform.
    pts=[]
    for i in range(33):
        x=-.069+.138*i/32;y=-.152+.021*(x/.069)**2
        pts.append(p(x,y,lift=.0018))
    s.tube(head,pts,[.001+.0023*math.sin(math.pi*i/32)**.6 for i in range(33)],'mouth',9)
    s.tube(head,[p(x,-.161+.015*(x/.047)**2,lift=.002) for x in [-.047,-.035,-.023,0,.023,.035,.047]],
           [.001,.002,.003,.004,.003,.002,.001],'lip',10)
    for j in range(2):
        pts=[p(x,.155+j*.023+.006*(1-(x/.079)**2),lift=.0008) for x in [-.079,-.06,-.04,-.02,0,.02,.04,.06,.079]]
        s.tube(head,pts,[.0003,.0008,.001,.001,.001,.001,.001,.0008,.0003],'crease',7)
    if female:
        for side in [-1,1]:
            ex=side*.092
            pts=[p(ex+.059*math.cos(TAU*k/64),.034+.038*math.sin(TAU*k/64),lift=.017)
                 for k in range(65)]
            s.tube(head,pts,.0027,'brass',10,2)
            s.tube(head,[p(side*.151,.040,lift=.016),p(side*.19,.048,lift=.012),
                        (ox+side*.222,oy+.018,oz+.007)],.0026,'brass',10,2)
        s.tube(head,[p(x,.034+.015*math.sin(math.pi*(x+.033)/.066),lift=.018)
                    for x in [-.033,-.025,-.016,0,.016,.025,.033]],.0027,'brass',10,2)
    else:
        for side in [-1,1]:
            pts=[]
            for k in range(25):
                t=k/24;x=side*(.005+.074*t);y=-.107-.010*math.sin(math.pi*t)
                pts.append(p(x,y,lift=.003))
            s.tube(head,pts,[.003+.011*math.sin(math.pi*k/24)**.7 for k in range(25)],'hair',16)


def cloth_plate(s,joint,outline,pigment,thickness=.012):
    """A thin rounded folded cloth panel, rather than a round pipe collar."""
    edge=[]
    for i,v in enumerate(outline):
        prev,nxt=Vector(outline[i-1]),Vector(outline[(i+1)%len(outline)])
        centre=Vector(v)
        a,b=prev*.16+centre*.84,nxt*.16+centre*.84
        for j in range(9):
            t=j/8
            edge.append(a*(1-t)**2+centre*(2*t*(1-t))+b*t*t)
    mid=sum(edge,Vector())/len(edge)
    verts=[tuple(mid+Vector((0,0,thickness*.55)))]
    verts += [tuple(v+Vector((0,0,thickness*.35))) for v in edge]
    verts += [tuple(v-Vector((0,0,thickness*.5))) for v in edge]
    back=len(verts);verts.append(tuple(mid-Vector((0,0,thickness*.5))))
    faces=[];n=len(edge)
    for i in range(n):
        k=(i+1)%n
        faces += [(0,1+i,1+k),(1+i,1+n+i,1+n+k,1+k),(back,1+n+k,1+n+i)]
    s.geo(joint,verts,faces,pigment)


def hand(s, joint, wrist, side, grasp=False):
    x,y,z = wrist
    s.ell(joint,(x,y-.044,z),(.043,.062,.029),"skin_light",24,14)
    if grasp:
        # Each finger wraps independently around the handle; visible knuckles.
        for i in range(4):
            fx=x+(i-1.5)*.019
            s.tube(joint,[(fx,y-.054,z+.010),(fx,y-.079,z+.030),
                          (fx,y-.090,z+.013),(fx,y-.080,z-.011)],
                   [.011,.012,.010,.007],"skin",9)
            s.ell(joint,(fx,y-.072,z+.033),(.010,.014,.007),"skin_light",12,8)
        s.tube(joint,[(x+side*.034,y-.020,z+.003),(x+side*.044,y-.043,z+.030),
                      (x+side*.026,y-.059,z+.036)], [.016,.014,.010],"skin_light",10)
    else:
        for i,length in enumerate([.055,.070,.074,.058]):
            fx=x+(i-1.5)*.019
            s.tube(joint,[(fx,y-.076,z),(fx+(i-1.5)*.003,y-.078-length*.52,z+.006),
                          (fx+(i-1.5)*.005,y-.078-length,z+.012)],
                   [.011,.010,.006],"skin_light",10)
            s.ell(joint,(fx+(i-1.5)*.005,y-.071-length,z+.020),(.006,.009,.002),"cream",12,8)
        s.tube(joint,[(x+side*.034,y-.027,z),(x+side*.059,y-.052,z+.009),
                      (x+side*.066,y-.079,z+.014)], [.017,.014,.008],"skin_light",10)
    for i in range(2):
        s.tube(joint,[(x-.024,y-.039-i*.016,z+.029),(x+.023,y-.043-i*.015,z+.028)],.0015,"crease",6)


def man():
    s = Sculpt("ElderNeighborModel")
    s.joint("Pelvis",(0,.79,0))
    s.joint("Spine",(0,.94,0),"Pelvis")
    s.joint("Head",(0,1.49,.028),"Spine")
    s.joint("Cane",(-.445,0,.19))
    # The soft pear-shaped cardigan carries the silhouette, not separate spheres.
    torso=[(.85,.22,.16,0),(.89,.263,.192,0),(1.02,.283,.207,.002),
           (1.18,.269,.198,-.008),(1.34,.224,.158,-.012),(1.41,.153,.129,-.005),
           (1.435,.100,.101,0)]
    s.loft("Spine",torso,"teal",48,3,arc=(.40,TAU-.40))
    s.loft("Spine",[(.865,.208,.169,.002),(.93,.249,.201,.001),(1.10,.242,.202,0),
                    (1.27,.194,.173,-.002),(1.36,.112,.120,.008)],"ochre",44,3)
    s.ell("Spine",(0,1.369,.02),(.101,.110,.102),"cream",28,16)
    s.ell("Head",(0,1.459,.027),(.091,.083,.080),"skin",28,16)
    # Rolled plackets, ribbed hem and cuffs; chunky but carefully finished knit.
    for side in (-1,1):
        s.tube("Spine",[(side*.104,.882,.172),(side*.114,1.03,.198),
                        (side*.107,1.19,.190),(side*.090,1.32,.151),
                        (side*.083,1.409,.087)], [.014,.015,.014,.017,.019],"teal_light",12)
        s.ell("Spine",(side*.178,.977,.171),(.061,.064,.019),"teal_dark",24,14)
        s.tube("Spine",[(side*.127,1.027,.186),(side*.18,1.016,.195),(side*.229,1.01,.172)],.011,"teal_light",10)
        cloth_plate(s,"Spine",[(side*.085,1.417,.103),(side*.093,1.365,.156),
                    (side*.063,1.327,.178),(side*.015,1.383,.155)],"cream")
        for k in range(9):
            x=side*(.123+k*.014)
            s.tube("Spine",[(x,.872,.17-(abs(x)-.12)*.5),(x,.897,.18-(abs(x)-.12)*.5)],.0024,"teal_light",6)
    for j in range(5):
        y=.925+j*.079
        z=.215 if y<1.18 else .19
        s.ell("Spine",(0,y,z),(.014,.014,.007),"ochre_dark",16,10)
        s.ell("Spine",(0,y+.001,z+.006),(.008,.008,.003),"brass",14,8,finish=2)
    s.tube("Spine",[(-.042,1.39,.141),(0,1.35,.172),(.041,1.388,.141)],.017,"scarf",10)
    s.ell("Spine",(.031,1.314,.174),(.020,.057,.010),"scarf",18,12,tilt=-.18)
    # Legs: topology is divided only at real hip, knee, ankle and toe joints.
    s.loft("Pelvis",[(.715,.19,.134,-.010),(.80,.218,.148,-.016),(.88,.216,.14,-.013)],"pants",40,3)
    for side, suffix in [(1,"L"),(-1,"R")]:
        x=side*.135
        s.joint("Thigh_"+suffix,(x,.79,0),"Pelvis")
        s.joint("Shin_"+suffix,(x,.44,0),"Thigh_"+suffix)
        s.joint("Foot_"+suffix,(x,.10,0),"Shin_"+suffix)
        s.joint("Toe_"+suffix,(x,.075,.12),"Foot_"+suffix)
        def leg_sculpt(vx,vy,vz,t):
            return vx+x,vy,vz
        s.loft("Thigh_"+suffix,[(.411,.077,.081,.005),(.46,.083,.094,.004),
                               (.63,.096,.104,-.008),(.79,.108,.110,-.012)],"pants",32,3,sculpt=leg_sculpt)
        s.loft("Shin_"+suffix,[(.147,.066,.074,.004),(.19,.069,.076,.001),
                              (.34,.079,.082,-.004),(.445,.082,.087,.003)],"pants",32,3,sculpt=leg_sculpt)
        s.tube("Shin_"+suffix,[(x,.178,.076),(x,.29,.080),(x,.41,.086)],.0025,"pants_light",7)
        s.ell("Shin_"+suffix,(x,.160,0),(.073,.033,.080),"pants_dark",24,12)
        s.ell("Foot_"+suffix,(x,.111,.005),(.066,.069,.076),"shirt_shadow",24,12)
        # Actual sole bottoms are Y=0; the toe has its own articulation pivot.
        s.ell("Foot_"+suffix,(x,.030,-.035),(.085,.030,.102),"sole",28,14)
        s.ell("Foot_"+suffix,(x,.048,-.028),(.090,.018,.109),"welt",28,12)
        s.ell("Foot_"+suffix,(x,.089,-.028),(.082,.066,.105),"leather",32,16)
        s.ell("Toe_"+suffix,(x,.030,.108),(.090,.030,.108),"sole",32,14)
        s.ell("Toe_"+suffix,(x,.048,.109),(.093,.018,.109),"welt",32,12)
        s.ell("Toe_"+suffix,(x,.079,.098),(.087,.047,.109),"leather",32,16)
        s.arc("Toe_"+suffix,(x,.083,.157),.073,.020,0,math.pi,.003,"leather_light",20)
        for k in range(3):
            s.tube("Foot_"+suffix,[(x-.030,.124-k*.009,.022+k*.020),(x+.029,.124-k*.009,.028+k*.020)],.003,"welt",7)
        s.ell("Foot_"+suffix,(x,.153,-.055),(.034,.012,.008),"leather_light",18,10)
        shoulder=(side*.244,1.303,-.002)
        elbow=(side*.244,1.068,-.002)
        wrist=(side*.244,.823,-.002)
        s.joint("UpperArm_"+suffix,shoulder,"Spine")
        s.joint("Forearm_"+suffix,elbow,"UpperArm_"+suffix)
        s.joint("Hand_"+suffix,wrist,"Forearm_"+suffix)
        sleeve=lambda vx,vy,vz,t:(vx+side*.244,vy,vz)
        s.loft("UpperArm_"+suffix,[(1.064,.071,.073,-.002),(1.12,.079,.081,-.003),
               (1.25,.090,.091,-.005),(1.32,.079,.083,-.003),(1.355,.025,.032,0)],
               "teal",40,4,sculpt=sleeve)
        s.loft("Forearm_"+suffix,[(.846,.063,.068,-.002),(.89,.069,.073,-.002),
               (1.01,.074,.078,-.002),(1.083,.068,.073,-.002)],"teal",36,4,sculpt=sleeve)
        s.ell("Forearm_"+suffix,(side*.244,.855,-.002),(.071,.034,.077),"teal_light",28,14)
        for k in range(5):
            s.tube("Forearm_"+suffix,[(side*.244-.04+k*.02,.837,.065),(side*.244-.04+k*.02,.875,.066)],.0024,"teal_dark",6)
        hand(s,"Hand_"+suffix,wrist,side,grasp=side<0)
    face(s,"Head",(0,1.661,.026))
    # Continuous fitted silver hair wraps the back of the skull under the cap.
    def combed_silver(v):
        a=math.atan2(v[0],v[2]+.025)
        shade=.96+.035*math.cos(a*24+(v[1]-1.7)*20)
        c=color('hair')
        return tuple(c[i]*shade for i in range(3))+(1,)
    s.loft("Head",[(1.648,.196,.123,-.020),(1.701,.218,.159,-.025),
                   (1.775,.216,.164,-.033),(1.834,.193,.153,-.034),
                   (1.865,.168,.139,-.036)],combed_silver,80,4,arc=(1.09,TAU-1.09))
    # Hand-tailored flat cap, original panel layout and curved, stitched peak.
    s.loft("Head",[(1.821,.206,.174,-.032),(1.845,.225,.196,-.020),
                   (1.897,.207,.185,-.022),(1.943,.142,.132,-.039),
                   (1.960,.004,.004,-.040)],"cap",48,4)
    s.ell("Head",(0,1.829,.126),(.226,.019,.133),"cap_dark",40,14)
    s.ell("Head",(0,1.839,.127),(.225,.011,.131),"cap_light",40,12)
    for side in (-1,1):
        s.tube("Head",[(side*.19,1.847,.069),(side*.168,1.900,.086),
                       (side*.10,1.944,.054),(0,1.957,-.037)], .0028,"cap_dark",7)
    s.arc("Head",(0,1.845,.235),.184,.003,0,math.pi,.0018,"ochre_light",32)
    # Crook cane: one connected sweep, brass collar, rubber ferrule at floor.
    cx,cz=-.445,.19
    points=[(cx,.035,cz),(cx,.30,cz),(cx,.64,cz),(cx,.80,cz)]
    points += [(cx,.80+.105*math.sin(a),cz+.105*(1-math.cos(a)))
               for a in [i*math.pi/18 for i in range(1,19)]]
    s.tube("Cane",points,.018,"cane",14)
    s.tube("Cane",[(cx,.010,cz),(cx,.045,cz)],[.023,.020],"sole",14)
    s.ell("Cane",(cx,.018,cz),(.023,.018,.023),"sole",20,10)
    s.tube("Cane",[(cx,.752,cz),(cx,.777,cz)],.020,"brass",14,2)
    s.tube("Cane",[(cx-.011,.10,cz+.014),(cx-.011,.45,cz+.014),(cx-.011,.70,cz+.014)],.002,"leather_light",7)
    # Wrist target is relative to the cane bottom; fingers wrap the rising crook.
    s.root["height_m"] = 1.96
    s.root["forward"] = "+Z"
    s.root["sole_y"] = 0.0
    s.root["original_design"] = "Balonlu Ev / Arif, hopeful gardener, 2026"
    return s


def wife():
    s=Sculpt("WaitingSpouseModel")
    s.joint("Pelvis",(0,0,-.26))
    s.joint("Spine",(0,.18,-.22),"Pelvis")
    s.joint("Head",(0,.68,-.075),"Spine")
    s.loft("Pelvis",[(-.16,.206,.14,-.27),(0,.240,.165,-.25),(.17,.234,.164,-.22)],"plum",40,3)
    s.loft("Spine",[(.03,.232,.165,-.23),(.15,.256,.181,-.20),(.36,.266,.180,-.17),
                    (.53,.231,.149,-.14),(.61,.154,.112,-.12),(.65,.098,.085,-.10)],"coral",44,4)
    # Curved apron bib and gathered waistband; embroidered sprigs, no text.
    s.loft("Spine",[(.047,.211,.181,-.213),(.18,.190,.194,-.190),(.34,.155,.195,-.164),
                    (.48,.128,.170,-.140)],"apron",40,3,arc=(-1.02,1.02))
    for side in (-1,1):
        s.tube("Spine",[(side*.11,.471,.005),(side*.137,.551,-.021),
                        (side*.147,.594,-.117),(side*.17,.539,-.245)],.014,"apron_light",10)
        cloth_plate(s,"Spine",[(side*.038,.625,-.004),(side*.146,.610,-.029),
                    (side*.126,.555,.030),(side*.084,.542,.041)],"apron_light")
        s.tube("Spine",[(side*.202,.16,-.046),(side*.223,.13,-.085),(side*.237,.12,-.15)],.017,"apron_light",10)
    for k in range(3):
        y=.22+k*.060
        s.tube("Spine",[(-.075,y-.023,.017),(-.053,y,.032),(-.041,y+.023,.033)],.0028,"leaf",7)
        for side in (-1,1):
            s.ell("Spine",(-.054+side*.010,y+.002,.036),(.014,.006,.003),"leaf",14,8,side*.50)
        for a in range(5):
            ang=TAU*a/5
            s.ell("Spine",(-.041+.010*math.cos(ang),y+.024+.010*math.sin(ang),.037),(.008,.008,.004),"flower",12,8)
        s.ell("Spine",(-.041,y+.024,.043),(.005,.005,.003),"cream",12,8)
    s.ell("Spine",(.089,.266,.035),(.044,.051,.012),"apron_light",24,14)
    s.tube("Spine",[(.048,.31,.044),(.09,.302,.049),(.13,.301,.042)],.007,"ochre_dark",9)
    s.ell("Head",(0,.659,-.079),(.077,.075,.076),"skin",28,14)
    face(s,"Head",(0,.853,-.059),True)
    # A fitted swept crown with a defined heart-shaped hairline and shallow part.
    def hair_shape(x,y,z,t):
        f=max(0,math.cos(t))
        # Lift the front hairline; temples remain lower and frame the face.
        y+=.075*f**3*max(0,(1.11-y)/.25)
        return x,y,z
    def swept_silver(v):
        a=math.atan2(v[0],v[2]+.119)
        c=color('hair');shade=.97+.035*math.cos(27*a+(v[1]-.94)*18)
        return tuple(c[i]*shade for i in range(3))+(1,)
    s.loft("Head",[(.855,.183,.131,-.103),(.926,.209,.162,-.112),
                   (1.015,.196,.159,-.118),(1.076,.150,.125,-.126),
                   (1.112,.075,.071,-.131),(1.119,.003,.003,-.133)],
                   swept_silver,88,5,sculpt=hair_shape)
    for side in (-1,1):
        # Tiny warm earrings are readable from the garden view.
        s.ell("Head",(side*.218,.788,-.041),(.013,.016,.010),"brass",18,12,finish=2)
    s.ell("Head",(.026,1.023,-.273),(.093,.088,.080),"hair",40,24)
    for k in range(5):
        s.arc("Head",(.026,1.024,-.337),.018+k*.013,.018+k*.011,0,TAU,.002,"hair_dark",40)
    s.ell("Head",(.107,1.046,-.295),(.025,.011,.018),"coral_dark",24,14,tilt=.30)
    for side,suffix in [(1,"L"),(-1,"R")]:
        x=side*.238
        shoulder=(x,.542,-.132)
        elbow=(x,.282,-.132)
        wrist=(x,.032,-.132)
        s.joint("UpperArm_"+suffix,shoulder,"Spine")
        s.joint("Forearm_"+suffix,elbow,"UpperArm_"+suffix)
        s.joint("Hand_"+suffix,wrist,"Forearm_"+suffix)
        sleeve=lambda vx,vy,vz,t:(vx+x,vy,vz)
        s.loft("UpperArm_"+suffix,[(.276,.062,.068,-.132),(.34,.075,.078,-.132),
               (.47,.085,.089,-.132),(.55,.072,.075,-.132),(.58,.025,.028,-.132)],
               "coral",40,4,sculpt=sleeve)
        s.loft("Forearm_"+suffix,[(.057,.058,.063,-.132),(.10,.064,.070,-.132),
               (.23,.068,.073,-.132),(.294,.061,.068,-.132)],"coral",36,4,sculpt=sleeve)
        s.ell("Forearm_"+suffix,(x,.064,-.132),(.067,.034,.075),"coral_light",24,12)
        for k in range(4):
            s.tube("Forearm_"+suffix,[(x-.033+k*.022,.05,-.065),(x-.033+k*.022,.083,-.065)],.002,"coral_dark",6)
        hand(s,"Hand_"+suffix,wrist,side)
    s.ell("Spine",(.055,.542,.025),(.018,.021,.012),"brass",20,12,finish=2)
    s.ell("Spine",(.055,.544,.035),(.010,.011,.004),"teal",16,10)
    s.root["attachment_house_local"] = [2.05,4.48,3.65]
    s.root["forward"] = "+Z"
    s.root["original_design"] = "Balonlu Ev / Leyla, patient window gardener, 2026"
    return s


def descendants(root):
    return [root] + list(root.children_recursive)


def export(s, filename):
    bpy.ops.object.select_all(action='DESELECT')
    for obj in descendants(s.root):
        obj.select_set(True)
    bpy.context.view_layer.objects.active=s.root
    path=DEST / filename
    saved_names = {key:obj.name for key,obj in s.joints.items()}
    for key,obj in s.joints.items():
        obj.name=key
    bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', use_selection=True,
                              export_animations=False, export_extras=True,
                              export_yup=True, export_apply=False,
                              export_materials='EXPORT', export_cameras=False, export_lights=False)
    for key,obj in s.joints.items():
        obj.name=saved_names[key]
    return path


def read_glb(path):
    data=path.read_bytes()
    magic,version,length=struct.unpack_from('<4sII',data)
    assert magic==b'glTF' and version==2 and length==len(data), path
    size,kind=struct.unpack_from('<II',data,12)
    assert kind==0x4E4F534A
    doc=json.loads(data[20:20+size])
    return doc


def validate():
    report={"schemaVersion":1,"authoringTool":bpy.app.version_string,
            "originalGeometry":True,"externalModels":[],"textures":0,
            "godotRun":False,"godotImport":False,"assets":{}}
    common={"Pelvis","Spine","Head","UpperArm_L","Forearm_L","Hand_L",
            "UpperArm_R","Forearm_R","Hand_R","Blink_L","Blink_R"}
    for filename in ['elder_neighbor.glb','waiting_spouse.glb']:
        path=DEST / filename
        doc=read_glb(path)
        nodes=doc['nodes']
        names={n.get('name') for n in nodes}
        required=common | ({"Cane","Thigh_L","Shin_L","Foot_L","Toe_L",
                            "Thigh_R","Shin_R","Foot_R","Toe_R"} if filename.startswith('elder') else set())
        assert required <= names,(filename,required-names)
        assert len(names)==len(nodes),"Pivot names must be unique"
        assert not doc.get('skins') and not doc.get('animations'),"Runtime owns all poses"
        assert not doc.get('images'),"No external texture dependency"
        for side in ('L','R'):
            upper=next(n for n in nodes if n.get('name')=='UpperArm_'+side)
            assert 'Forearm_'+side in [nodes[i]['name'] for i in upper.get('children',[])]
            forearm=next(n for n in nodes if n.get('name')=='Forearm_'+side)
            assert 'Hand_'+side in [nodes[i]['name'] for i in forearm.get('children',[])]
        triangles=0
        for mesh in doc['meshes']:
            for primitive in mesh['primitives']:
                assert 'COLOR_0' in primitive['attributes']
                assert primitive.get('mode',4)==4
                triangles+=doc['accessors'][primitive['indices']]['count']//3
        assert triangles<110000,(filename,triangles)
        report['assets'][filename]={"bytes":path.stat().st_size,"sha256":hashlib.sha256(path.read_bytes()).hexdigest(),
                                   "triangles":triangles,"meshes":len(doc['meshes']),
                                   "materials":len(doc['materials']),"nodes":len(nodes),
                                   "requiredPivots":sorted(required),"pivotHierarchyVerified":True}
    (SOURCE/'asset-stats.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
    print('BALONLU_EV_ASSET_STATS '+json.dumps(report))
    return report


def rotate(obj,x=0,y=0,z=0):
    # Convert a Godot XYZ Euler basis to Blender's authoring axes.
    basis=Matrix(((1,0,0),(0,0,-1),(0,1,0)))
    game=Matrix.Rotation(y,3,'Y') @ Matrix.Rotation(x,3,'X') @ Matrix.Rotation(z,3,'Z')
    obj.rotation_mode='QUATERNION'
    obj.rotation_quaternion=(basis @ game @ basis.transposed()).to_quaternion()


def aim_arm(s,side,target,hand_rotation=None):
    """The same two-segment geometry used by the GDScript runtime solver."""
    suffix='L' if side>0 else 'R'
    upper=s.joints['UpperArm_'+suffix]
    lower=s.joints['Forearm_'+suffix]
    palm=s.joints['Hand_'+suffix]
    bpy.context.view_layer.update()
    parent=upper.parent
    p=parent.matrix_world.inverted() @ coord(target) - upper.location
    length1=.235 if 'Cane' in s.joints else .260
    length2=.245 if 'Cane' in s.joints else .250
    dist=max(.06,min(p.length,length1+length2-.001))
    direction=p.normalized()
    pole=coord((side*.8,-.12,-.6))
    pole=(pole-direction*pole.dot(direction)).normalized()
    along=(length1**2-length2**2+dist**2)/(2*dist)
    elbow=direction*along+pole*math.sqrt(max(0,length1**2-along**2))
    upper.rotation_mode='QUATERNION'
    upper.rotation_quaternion=coord((0,-1,0)).rotation_difference(elbow.normalized())
    local=upper.rotation_quaternion.inverted() @ (direction*dist-elbow)
    lower.rotation_mode='QUATERNION'
    lower.rotation_quaternion=coord((0,-1,0)).rotation_difference(local.normalized())
    bpy.context.view_layer.update()
    palm.rotation_mode='QUATERNION'
    palm.rotation_quaternion=lower.matrix_world.to_quaternion().inverted() @ (hand_rotation or Quaternion())
    bpy.context.view_layer.update()


def pose_man(s,walking=False,phase=.8):
    rotate(s.joints['Spine'],.035,-.12 if not walking else 0,0)
    rotate(s.joints['Head'],-.14,-.34 if not walking else .04,.015)
    for side in (-1,1):
        suffix='L' if side>0 else 'R'
        forward=.16*side*math.sin(phase) if walking else 0
        lift=max(0,side*math.cos(phase))*.05 if walking else 0
        # Rest hip .79, thigh .35, shin .34, ankle .12; knee bends forward.
        y=.12+lift-.79
        dist=min(math.hypot(y,forward),.689)
        hip=math.acos((.35**2+dist**2-.34**2)/(2*.35*dist))
        knee=math.pi-math.acos((.35**2+.34**2-dist**2)/(2*.35*.34))
        a=math.atan2(-forward,-y)-hip
        rotate(s.joints['Thigh_'+suffix],a)
        rotate(s.joints['Shin_'+suffix],knee)
        rotate(s.joints['Foot_'+suffix],-a-knee)
    aim_arm(s,-1,(-.445,.86,.215))
    aim_arm(s,1,(.385,.805,.065))
    for key in ['Blink_L','Blink_R']:
        s.joints[key].scale.z=.015  # game-Y corresponds to authoring Z


def pose_wife(s,wave=False):
    rotate(s.joints['Spine'],.19)
    rotate(s.joints['Head'],.32,-.12,-.035)
    down=Quaternion(Vector((1,0,0)),-math.pi/2)
    basis=Matrix(((1,0,0),(0,0,-1),(0,1,0)))
    down=(basis @ down.to_matrix() @ basis.transposed()).to_quaternion()
    aim_arm(s,1,(.35,.085,.10),down)
    if wave:
        up=(basis @ (Matrix.Rotation(math.pi+.20,3,'Z')) @ basis.transposed()).to_quaternion()
        aim_arm(s,-1,(-.40,.79,.11),up)
    else:
        aim_arm(s,-1,(-.35,.09,.11),down)
    for key in ['Blink_L','Blink_R']:
        s.joints[key].scale.z=.015


def studio():
    scene=bpy.context.scene
    scene.render.engine='CYCLES'
    scene.cycles.samples=32
    scene.cycles.use_denoising=True
    scene.render.resolution_x=1100
    scene.render.resolution_y=1100
    scene.render.resolution_percentage=100
    scene.world.color=(.18,.18,.18)
    scene.view_settings.view_transform='AgX'
    for name,p,power,size in [('Warm_key',(-3,5,5),650,4),('Soft_fill',(3,3,2),380,3),('Rim',(-1,4,-4),800,3)]:
        data=bpy.data.lights.new(name,'AREA')
        data.energy=power
        data.shape='DISK'
        data.size=size
        light=bpy.data.objects.new(name,data)
        scene.collection.objects.link(light)
        light.location=coord(p)
        light.rotation_euler=(coord((0,1,0))-light.location).to_track_quat('-Z','Y').to_euler()
    data=bpy.data.cameras.new('ReviewCamera')
    camera=bpy.data.objects.new('ReviewCamera',data)
    scene.collection.objects.link(camera)
    scene.camera=camera
    data.type='ORTHO'
    data.ortho_scale=2.4
    scene.render.image_settings.file_format='PNG'
    scene.render.film_transparent=False
    return camera


def render(camera,filename,eye,target,scale=2.4):
    camera.location=coord(eye)
    camera.rotation_euler=(coord(target)-camera.location).to_track_quat('-Z','Y').to_euler()
    camera.data.ortho_scale=scale
    bpy.context.scene.render.filepath=str(SOURCE/filename)
    bpy.ops.render.render(write_still=True)


def simple_box(name,p,size,code):
    bpy.ops.mesh.primitive_cube_add(size=1,location=coord(p))
    obj=bpy.context.object
    obj.name=name
    obj.dimensions=(size[0],size[2],size[1])
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    mat=bpy.data.materials.get('Review_'+code)
    if not mat:
        mat=bpy.data.materials.new('Review_'+code)
        mat.diffuse_color=color(code)
    obj.data.materials.append(mat)
    bevel=obj.modifiers.new('Soft window joinery','BEVEL')
    bevel.width=.012
    bevel.segments=3
    return obj


def build():
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    elder,spouse=man(),wife()
    elder_meshes=elder.bake()
    spouse_meshes=spouse.bake()
    # Bounds are measured BEFORE runtime pose. All units and rest pivots explicit.
    def bounds(meshes):
        vertices=[obj.matrix_world @ v.co for obj in meshes for v in obj.data.vertices]
        return [min(v[i] for v in vertices) for i in range(3)], [max(v[i] for v in vertices) for i in range(3)]
    low,high=bounds(elder_meshes)
    assert abs(low[2])<.0001,("soles",low)
    assert abs(high[2]-1.96)<.0001,("height",high)
    export(elder,'elder_neighbor.glb')
    export(spouse,'waiting_spouse.glb')
    report=validate()
    report['assets']['elder_neighbor.glb']['restBoundsGodot']={"min":[low[0],low[2],-high[1]],"max":[high[0],high[2],-low[1]]}
    report['assets']['waiting_spouse.glb']['attachmentHouseLocal']=[2.05,4.48,3.65]
    (SOURCE/'asset-stats.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
    camera=studio()
    # Reviewed at face scale, lower FPS angle, three-quarter and side silhouette.
    for obj in descendants(spouse.root):
        obj.hide_render=True
    pose_man(elder)
    render(camera,'elder-three-quarter.png',(3.2,2.3,6),(0,.99,.03),2.26)
    render(camera,'elder-face.png',(1.25,1.82,4.0),(0,1.657,.06),.83)
    pose_man(elder,True)
    render(camera,'elder-stride.png',(5,1.7,2.8),(0,.98,.02),2.26)
    for obj in descendants(elder.root):
        obj.hide_render=True
    for obj in descendants(spouse.root):
        obj.hide_render=False
    pose_wife(spouse)
    # Matching house aperture, expressed relative to the requested attachment.
    # The lower sash is raised entirely above the head, leaving no opaque quad.
    review=[]
    for side in (-1,1):
        review.append(simple_box('Review_jamb', (side*.90,.90,-.40),(.12,2.05,.15),'cream'))
        review.append(simple_box('Review_wall', (side*1.5,.90,-.58),(1.05,2.4,.28),'72bca5'))
    review.append(simple_box('Review_sill',(0,-.115,-.29),(2.1,.12,.40),'white'))
    review.append(simple_box('Review_header',(0,1.90,-.40),(2.1,.12,.22),'white'))
    review.append(simple_box('Review_raised_sash',(0,1.60,-.37),(1.70,.48,.06),'315f77'))
    review.append(simple_box('Review_raised_rail',(0,1.36,-.33),(1.77,.07,.08),'cream'))
    review.append(simple_box('Review_recess',(0,.88,-.96),(1.71,1.83,.02),'334e5b'))
    render(camera,'spouse-window-below.png',(2.7,-1.1,5.5),(0,.77,-.15),2.28)
    render(camera,'spouse-face.png',(1.1,.83,3.8),(0,.85,-.04),.80)
    pose_wife(spouse,True)
    render(camera,'spouse-wave.png',(2.7,-1.1,5.5),(0,.77,-.15),2.28)
    # Editable source contains both fully named rigs and the review joinery.
    for obj in review:
        obj.hide_render=True
        obj.hide_set(True)
    for obj in descendants(elder.root):
        obj.hide_render=False
    elder.root.location.x=-.85
    spouse.root.location.x=.85
    bpy.context.scene.render.filepath=str(SOURCE/'couple-source-preview.png')
    camera.location=coord((3,2,7))
    camera.rotation_euler=(coord((0,1,0))-camera.location).to_track_quat('-Z','Y').to_euler()
    camera.data.ortho_scale=3.7
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE/'neighbors-source.blend'))
    print('BALONLU_EV_COMPLETE: two original GLBs, editable Blender source, six review PNGs.')


if __name__=='__main__':
    if '--verify-only' in sys.argv:
        validate()
    else:
        build()
