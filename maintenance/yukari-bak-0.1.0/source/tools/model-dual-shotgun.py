"""Author ONLY blaster-dual-shotgun.glb and shotgun-authoring/ records.

Blender 4.5.16 --background --python-exit-code 1 --python tools/model-dual-shotgun.py -- --render
Read-only reuse of model-final-blasters helpers and original twin_shotgun
primitives. Never invokes either source generator's make, export or main.
Native integration inserts this asset at index 4; existing GLBs 0..8 stay intact.
"""
from __future__ import annotations

import argparse
import hashlib
import importlib.util
import json
import math
from pathlib import Path
import sys

sys.dont_write_bytecode = True

import bmesh
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / 'mod/art/blasters'
RECORD = ART / 'shotgun-authoring'
PREVIEW = RECORD / 'previews'
DEST = ART / 'blaster-dual-shotgun.glb'
HELPER = ROOT / 'tools/model-final-blasters.py'
spec = importlib.util.spec_from_file_location('readonly_final_blaster_helpers', HELPER)
helper = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = helper
spec.loader.exec_module(helper)
s = helper.original
P, G = helper.P, helper.G
CONTAINER = Vector((.72, -.64, -1.8))
SCALE = .93
MOUNTS = ((-1.20, -.53, -.34), (1.20, -.53, -.34))
BORES = ((-.215, .04, -1.17), (.215, .04, -1.17))
BUDGET = {'material_draws_exclusive': 30, 'drawn_triangles_exclusive': 70000,
          'mesh_nodes': 7, 'textures': 0}


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def protected():
    paths = [ART / f'blaster-{i}.glb' for i in range(9)] + [
        HELPER, ROOT / 'tools/model-blasters.py']
    return {p.relative_to(ROOT).as_posix(): sha(p) for p in paths}


def save(path, value):
    temp = path.with_suffix('.writing')
    temp.write_text(json.dumps(value, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')
    temp.replace(path)


def clear_bore(shroud, x):
    # The original sculpted shroud is a solid side profile. Carve its inner
    # airway so neither its nose nor the original capped seam plugs the tube.
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=.064, depth=1.36,
        location=P((x,.04,-.66)), rotation=(math.pi/2,0,0))
    cutter=bpy.context.object
    bpy.context.view_layer.objects.active=shroud
    mod=shroud.modifiers.new('Actual open shotgun airway','BOOLEAN')
    mod.operation,mod.solver,mod.object='DIFFERENCE','EXACT',cutter
    bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.data.objects.remove(cutter,do_unlink=True)


def template():
    s.clear()
    s.palette()
    s.twin_shotgun()
    # Preserve the recognizable split coral receiver and two ivory launch lips.
    shrouds=[o for o in s.PARTS if o.name.startswith('Twin sculpted coral shroud')]
    assert len(shrouds)==2
    for obj in shrouds:
        clear_bore(obj,obj.location.x)
    for obj in list(s.PARTS):
        if obj.name.startswith('Fine twin muzzle seam'):
            s.PARTS.remove(obj)
            bpy.data.objects.remove(obj,do_unlink=True)
    for x,_,tip in BORES:
        s.tube('Open champagne muzzle seam',x,.04,tip+.086,tip+.064,.103,.061,'brass',False)
    # Restrained brass work makes the next tier legible without new materials.
    for side in (-1,1):
        s.cuff('Break-action ivory hinge',(side*.205,-.07,.10),.054,.018,'ivory',axis=(1,0,0))
        s.cuff('Champagne hinge centre',(side*.217,-.07,.10),.021,.012,'brass',axis=(1,0,0))
        s.path('Curved brass receiver inlay',[(side*.191,-.025,-.13),
               (side*.193,.048,-.09),(side*.193,.073,.02),
               (side*.192,.030,.13)],.007,'brass')
        s.path('Walnut stock brass hairline',[(side*.082,-.045,.36),
               (side*.083,-.055,.46),(side*.082,-.09,.51)],.005,'brass')
    # Both approaches are muscular and camera-facing, then wrap the actual
    # walnut grip/fore-end. Distal tips alone inherit runtime sway.
    s.tentacle('Trigger tentacle',[
        (.49,-1.42,.56,.111),(.50,-1.10,.51,.108),(.43,-.83,.46,.103),
        (.39,-.61,.43,.101),(.40,-.40,.39,.092),(.23,-.32,.42,.082),
        (.17,-.195,.41,.072),(.015,-.185,.38,.063),(-.12,-.255,.31,.057),
        (-.10,-.38,.255,.052),(.045,-.385,.215,.047),(.14,-.29,.205,.039),
        (.10,-.215,.165,.029),(.035,-.219,.113,.019),(.003,-.236,.112,.011)],
        facing=(.6,.35,1))
    s.tentacle('Support tentacle',[
        (.58,-1.42,.56,.117),(.59,-1.10,.51,.114),(.52,-.83,.38,.109),
        (.48,-.66,.32,.107),(.48,-.40,.12,.098),(.36,-.24,-.25,.084),
        (.23,-.12,-.62,.071),(.16,-.06,-.70,.061),(-.05,.015,-.70,.053),
        (-.20,-.11,-.69,.045),(-.16,-.26,-.65,.035),
        (.015,-.29,-.60,.024),(.08,-.22,-.58,.011)],facing=(.6,.35,1))
    # The whole approach and fixed grip share one continuous sampled skin;
    # their bases deliberately continue below the camera, with no root joint.
    # Reduce small bevels/cups only. Four annular bore meshes retain exact rings.
    for obj in s.PARTS:
        if 'bore_center_design' not in obj:
            helper.reduce_mesh(obj,.48)
    groups=[('Geometry_ShotgunFixed',[o for o in s.PARTS if 'rig_group' not in o and
             o.data.materials[0]!=s.M['glass']]),
            ('Geometry_InspectionGlass',[o for o in s.PARTS if o.data.materials[0]==s.M['glass']])]
    groups += [('Geometry_'+name,[o for o in s.PARTS if o.get('rig_group')==name]) for name in s.PIVOTS]
    nodes=[]
    for name,parts in groups:
        obj=helper.combine(parts,name)
        helper.compact_materials(obj)
        nodes.append(obj)
    # Shorter walnut rear overhang leaves the whole trigger coil in view.
    for obj in nodes:
        for vertex in obj.data.vertices:
            if vertex.co.y < -.23:  # Blender Y == Godot -Z.
                vertex.co.y=-.23+(vertex.co.y+.23)*.67
    for name,point in s.PIVOTS.items():
        point=Vector(point)
        if point.z>.23:
            point.z=.23+(point.z-.23)*.67
        pivot=helper.empty(name,point=point)
        draw=next(o for o in nodes if o.name=='Geometry_'+name)
        for vertex in draw.data.vertices:
            vertex.co-=pivot.location
        draw.parent=pivot
        pivot['rotation_axis_godot']=[0,0,1]
        pivot['max_sway_degrees']=10
    socket=helper.empty('TemplateMuzzle',point=BORES[1])
    return list(bpy.context.scene.objects),socket


def make():
    objects,socket=template()
    root=helper.empty('DualDoubleBarrelShotguns')
    root['display_index']=4
    root['camera_container']=list(CONTAINER)
    root['vertical_fov']=60
    root['units']=2
    root['visible_bores']=4
    root['authorship']='Source twin_shotgun primitives; new continuous inboard grips and dual layout'
    for i,c in enumerate(MOUNTS):
        mount=helper.empty('ShotgunMount_'+str(i),root,Vector(c)-Vector((CONTAINER.x,CONTAINER.y,0)))
        mount.scale=(SCALE if i==0 else -SCALE,SCALE,SCALE)
        mount['side']='left' if i==0 else 'right'
        clones={}
        for obj in objects:
            dup=obj.copy()
            bpy.context.collection.objects.link(dup)
            dup.name='MuzzleSocket_'+str(i) if obj==socket else obj.name+'_'+str(i)
            clones[obj]=dup
        for obj,dup in clones.items():
            dup.parent=clones[obj.parent] if obj.parent in clones else mount
        # Mirrors select the inboard bore of each gun, matching the visual pair.
        clones[socket]['role']='Actual inboard double-barrel bore lip, fixed Godot -Z'
    for obj in objects:
        bpy.data.objects.remove(obj,do_unlink=True)
    # Batch the opaque fixed geometry across both guns; keep the two small
    # alpha windows separate from opaque surfaces and keep all tip pivots.
    bpy.context.view_layer.update()
    for prefix,name in [('Geometry_ShotgunFixed','Geometry_FixedMaterialBatches'),
                        ('Geometry_InspectionGlass','Geometry_RecessedGlass')]:
        parts=[o for o in bpy.context.scene.objects if o.type=='MESH' and o.name.startswith(prefix)]
        for obj in parts:
            world=obj.matrix_world.copy()
            obj.data=obj.data.copy()
            obj.parent=None
            obj.matrix_world=world
        obj=helper.combine(parts,name)
        helper.compact_materials(obj)
        obj.parent=root
    bpy.context.view_layer.update()
    bpy.ops.object.select_all(action='SELECT')
    temp=RECORD/'export-dual-shotgun.glb'
    bpy.ops.export_scene.gltf(filepath=str(temp),export_format='GLB',use_selection=True,
        export_apply=False,export_yup=True,export_extras=True,export_cameras=False,
        export_lights=False,export_animations=False,export_materials='EXPORT',export_shared_accessors=True)
    temp.replace(DEST)
    print('DUAL_SHOTGUN_GLB_READY '+str(DEST),flush=True)


def import_asset():
    s.clear()
    bpy.ops.import_scene.gltf(filepath=str(DEST))
    for obj in bpy.context.scene.objects:
        if obj.name.startswith('TentacleTip'):
            obj.rotation_mode='XYZ'
    bpy.context.view_layer.update()
    return list(bpy.context.scene.objects)


def validate():
    doc,_=helper.read_glb(DEST)
    meshes,nodes=doc['meshes'],doc['nodes']
    counts=[sum(doc['accessors'][p['indices']]['count']//3 for p in m['primitives']) for m in meshes]
    total=sum(counts[n['mesh']] for n in nodes if 'mesh' in n)
    draws=sum(len(meshes[n['mesh']]['primitives']) for n in nodes if 'mesh' in n)
    instances=sum('mesh' in n for n in nodes)
    assert 0<draws<BUDGET['material_draws_exclusive'],draws
    assert 0<total<BUDGET['drawn_triangles_exclusive'],total
    assert instances<=BUDGET['mesh_nodes'],instances
    assert not any(doc.get(k) for k in ('images','textures','animations','cameras','skins'))
    assert all('mesh' not in n for n in nodes if n.get('name','').startswith('TentacleTip'))
    objects=import_asset()
    assert bpy.data.objects['DualDoubleBarrelShotguns'].matrix_world.is_identity
    tips=[o for o in objects if o.name.startswith('TentacleTip')]
    sockets=sorted((o for o in objects if o.name.startswith('MuzzleSocket_')),key=lambda o:o.name)
    assert len(tips)==4 and [o.name for o in sockets]==['MuzzleSocket_0','MuzzleSocket_1']
    assert len([o for o in objects if o.name.startswith('ShotgunMount_')])==2
    degenerates=0
    for obj in objects:
        if obj.type=='MESH':
            obj.data.calc_loop_triangles()
            degenerates+=sum(t.area<=1e-12 for t in obj.data.loop_triangles)
    assert degenerates==0,degenerates
    markers=[]
    for i,socket in enumerate(sockets):
        sign=1 if i==0 else -1
        expected=Vector(MOUNTS[i])-Vector((CONTAINER.x,CONTAINER.y,0))+Vector((sign*.215,.04,-1.17))*SCALE
        assert (Vector(G(socket.matrix_world.translation))-expected).length<2e-6
        forward=(socket.matrix_world.to_3x3() @ P((0,0,-1))).normalized()
        assert (forward-P((0,0,-1))).length<1e-6
        markers.append({'name':socket.name,'parent':socket.parent.name,
            'parent_local_godot':G(socket.location),'asset_root_local_godot':G(socket.matrix_world.translation),
            'camera_local_godot':G(socket.matrix_world.translation+P(CONTAINER)),'forward_godot':[0,0,-1]})
    fixed=[o for o in objects if o.type=='MESH' and not o.parent.name.startswith('TentacleTip')]
    matrices=[o.matrix_world.copy() for o in fixed]
    bind={o.name:o.matrix_world @ o.children[0].data.vertices[-1].co for o in tips}
    fixed_socket_positions=[o.matrix_world.translation.copy() for o in sockets]
    max_motion=0
    bore_tests,rays=0,0
    for angle in (0,-10,10):
        for i,tip in enumerate(tips):
            tip.rotation_euler.y=math.radians(angle if i%2 else -angle)
        bpy.context.view_layer.update()
        assert all(o.matrix_world==m for o,m in zip(fixed,matrices))
        assert all((o.matrix_world.translation-p).length<1e-7 for o,p in zip(sockets,fixed_socket_positions))
        for tip in tips:
            max_motion=max(max_motion,(tip.matrix_world @ tip.children[0].data.vertices[-1].co-bind[tip.name]).length)
        tree=helper.bvh_for(objects)
        for mount in [bpy.data.objects['ShotgunMount_'+str(i)] for i in range(2)]:
            for bore in BORES:
                origin=mount.matrix_world @ P(bore)
                outward=(mount.matrix_world.to_3x3() @ P((0,0,-1))).normalized()
                radial=(mount.matrix_world.to_3x3() @ P((1,0,0))).normalized()
                across=outward.cross(radial).normalized()
                for k in range(8):
                    a=k*math.tau/8
                    r=radial*math.cos(a)+across*math.sin(a)
                    start=origin+outward*.03
                    throat=tree.ray_cast(start+r*(.040*SCALE),-outward,2)[3]
                    rim=tree.ray_cast(start+r*(.081*SCALE),-outward,2)[3]
                    assert throat is not None and throat>.80*SCALE, (mount.name,bore,k,throat)
                    assert rim is not None and rim<.04,(mount.name,bore,k,rim)
                    assert tree.ray_cast(start+r*(.040*SCALE),outward,2)[0] is None
                    bore_tests+=3
        tree=helper.bvh_for(objects,container=True)
        for aspect in (16/9,16/10,4/3):
            for shift in [(0,0,0)]+[(x,y,z) for x in (-.12,.12) for y in (-.12,.12) for z in (-.16,.16)]:
                for ix in range(9):
                    for iy in range(9):
                        u,v=.40+ix*.025,.36+iy*.035
                        ray=P(((u-.5)*2*math.tan(math.pi/6)*aspect,
                               (.5-v)*2*math.tan(math.pi/6),-1)).normalized()
                        assert tree.ray_cast(-P(shift),ray,10)[0] is None,(angle,aspect,shift,u,v)
                        rays+=1
    assert max_motion>.001,max_motion
    return {'file':DEST.name,'sha256':sha(DEST),'bytes':DEST.stat().st_size,
        'title':'Çift Çifte Pompalı','display_index':4,'units':2,'visible_bores':4,
        'unique_triangles':sum(counts),'drawn_triangles':total,'material_draw_upper_bound':draws,
        'unique_meshes':len(meshes),'mesh_nodes':instances,'total_glb_nodes':len(nodes),
        'budget':BUDGET,'sockets':markers,'free_tip_pivots':[o.name for o in tips],
        'max_tip_motion_metres':round(max_motion,6),'bore_ray_tests':bore_tests,
        'degenerate_triangles':degenerates,'fixed_grips_and_sockets_unchanged_during_tip_motion':True,
        'reticle':{'rect_uv':[.40,.36,.60,.64],'ray_tests':rays,'aspects':['16:9','16:10','4:3'],
                   'translation_sway':[.12,.12,.16],'tip_extremes_degrees':[-10,10]},
        'blender_roundtrip':True,'game_engine_tested':False,'passed':True}


def render():
    objects=import_asset()
    root=bpy.data.objects['DualDoubleBarrelShotguns']
    root.location=P(CONTAINER)
    scene,camera=helper.studio()
    scene.cycles.samples=24
    s.point_camera(camera,(0,0,0),(0,0,-1))
    paths=[]
    for label,width,height,angle in [('viewmodel-16x9',1280,720,0),
        ('viewmodel-motion',1280,720,10),('viewmodel-16x10',1280,800,0),
        ('viewmodel-4x3',1200,900,0)]:
        for i,tip in enumerate(o for o in objects if o.name.startswith('TentacleTip')):
            tip.rotation_euler.y=math.radians(angle if i%2 else -angle)
        bpy.context.view_layer.update()
        scene.render.resolution_x,scene.render.resolution_y=width,height
        path=PREVIEW/(label+'.png')
        scene.render.filepath=str(path)
        bpy.ops.render.render(write_still=True)
        paths.append(path.relative_to(RECORD).as_posix())
    s.point_camera(camera,(-2.8,1.7,-6.8),(0,-.5,-2.5))
    camera.data.type='ORTHO'
    camera.data.ortho_scale=3.4
    scene.render.resolution_x,scene.render.resolution_y=1600,1050
    for label,angle in [('detail',0),('detail-motion',10)]:
        for i,tip in enumerate(o for o in objects if o.name.startswith('TentacleTip')):
            tip.rotation_euler.y=math.radians(angle if i%2 else -angle)
        bpy.context.view_layer.update()
        path=PREVIEW/(label+'.png')
        scene.render.filepath=str(path)
        bpy.ops.render.render(write_still=True)
        paths.append(path.relative_to(RECORD).as_posix())
    assert sha(RECORD/paths[0])!=sha(RECORD/paths[1]),'Motion preview must actually differ'
    return [{'file':p,'sha256':sha(RECORD/p)} for p in paths]


def gallery(report):
    items=''.join('<figure><figcaption>'+p['file'].split('/')[-1]+'</figcaption><a href="'+
        p['file'].split('/')[-1]+'"><img src="'+p['file'].split('/')[-1]+'"></a></figure>' for p in report.get('snapshots',[]))
    html='<!doctype html><meta charset="utf-8"><title>Yukarı Bak · Çift Çifte Pompalı</title>'
    html+='<style>body{margin:30px;background:#17252d;color:#eee5d3;font:16px system-ui}main{display:grid;grid-template-columns:1fr 1fr;gap:24px}figure{margin:0 0 18px}figcaption{padding:12px 0;color:#dbc5a0}img{width:100%}@media(max-width:900px){main{grid-template-columns:1fr}}</style>'
    html+='<h1>Çift Çifte Pompalı · fifth displayed weapon</h1><p>Actual GLB / Blender 4.5.16 renders. Camera (.72, -.64, -1.8), vertical FOV 60°. Two units, four open bores, two sockets, four animated free tips. '
    html+=f'{report["material_draw_upper_bound"]} material draws, {report["mesh_nodes"]} mesh nodes, {report["drawn_triangles"]:,} drawn triangles. No native game run.</p><main>'+items+'</main>'
    (PREVIEW/'gallery.html').write_text(html,encoding='utf-8')


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--render',action='store_true')
    parser.add_argument('--render-only',action='store_true')
    parser.add_argument('--verify-only',action='store_true')
    args=parser.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    assert bpy.app.version[:3]==(4,5,16),bpy.app.version_string
    RECORD.mkdir(exist_ok=True)
    PREVIEW.mkdir(exist_ok=True)
    (RECORD/'.gdignore').write_text('',encoding='utf-8')
    before=protected()
    baseline=RECORD/'protected-inputs.json'
    if baseline.exists():
        assert json.loads(baseline.read_text(encoding='utf-8'))==before,'Read-only input changed since first authoring'
    else:
        save(baseline,before)
    if not args.render_only and not args.verify_only:
        make()
    report=validate()
    assert protected()==before,'Existing GLB/source was modified'
    if args.render or args.render_only:
        report['snapshots']=render()
    elif (RECORD/'validation.json').exists():
        previous=json.loads((RECORD/'validation.json').read_text(encoding='utf-8'))
        if previous['sha256']==report['sha256']:
            report['snapshots']=previous.get('snapshots',[])
    source={'schema_version':1,'generator':'tools/model-dual-shotgun.py',
        'generator_sha256':sha(Path(__file__)),'tool':'Blender '+bpy.app.version_string,
        'read_only_sources':before,'source_reuse':'twin_shotgun / tentacle / tube / lathe / profile / original palette; final-authoring helpers. Neither source make/export/main is called.',
        'reference_glb':'mod/art/blasters/blaster-3.glb','new_authorship':'Dual coral-enamel/ivory/walnut shotguns, hollow brass seams and drilled shell airways, champagne hinge/inlay work, four continuous orange grip and support tentacles with peach concave cups and four free tips.',
        'integration':{'asset':DEST.relative_to(ROOT).as_posix(),'display_index':4,'previous_indices_4_to_8':'Main factory shifts to indices 5..9; no rename of existing GLBs',
            'sockets':'MuzzleSocket_0 left, MuzzleSocket_1 right; one per unit at inboard open bore; launch Godot -Z',
            'tip_motion':'Only EMPTY TentacleTip* pivots move, local Godot Z +/-10 degrees; Geometry_* meshes and grip roots remain fixed',
            'camera_container':list(CONTAINER),'vertical_fov':60},
        'lod':'Fixed-distance first-person mesh; same source viewmodel policy. No distance LOD exported.',
        'third_party_downloads':[],'textures':[],
        'native_game_tested':False,'release_gate_run':False,
        'scope':'Only new authoring script, new dual-shotgun GLB and shotgun-authoring records/previews. No gameplay/physics/LIVE/production edits.',
        'model':report}
    save(RECORD/'validation.json',report)
    save(RECORD/'SOURCE.json',source)
    gallery(report)
    assert protected()==before
    print('DUAL_SHOTGUN_COMPLETE '+json.dumps(report,ensure_ascii=True),flush=True)


if __name__=='__main__':
    main()
