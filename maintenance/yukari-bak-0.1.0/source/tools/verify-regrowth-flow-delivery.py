"""Read-only final evidence check for the regrowth/projectile/art private preview."""
import hashlib,json,shutil
from pathlib import Path

project=Path(__file__).resolve().parents[1]
workspace=project.parents[1]
out=workspace/'outputs/balloon-house-regrowth-flow-20261202'
desktop=Path('C:/Users/User/Desktop/TikMnG Balonlu Ev Onizleme')
def digest(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def read(p):
    raw=p.read_bytes()
    return raw.decode('utf-16' if raw[:2] in (b'\xff\xfe',b'\xfe\xff') else 'utf-8-sig')
def clean(p):
    text=read(p)
    assert 'SCRIPT ERROR:' not in text and 'instances were leaked' not in text,p
    assert not any(x.startswith('ERROR:') for x in text.splitlines()),p
    return text
def reports(text):return [json.loads(x.split(' ',1)[1]) for x in text.splitlines() if x.startswith('BALLOON_')]

gate=clean(project/'qa/regrowth-flow-release-gate.log')
assert 'local preview gate passed' in gate
flow=reports(clean(project/'qa/projectile-flow-native-gate.log'))[-1]
assert flow['passed'] and flow['nativeVisualVerified'] and flow['freelyMoved']==64 and flow['frozenVisible']==0
regrowth=reports(clean(project/'qa/regrowth_origin-gate.log'))[-1]
assert regrowth['passed']
packed=reports(clean(project/'qa/regrowth-flow-pack-check.log'))
assert packed and all(x['passed'] for x in packed)
motion=json.loads(read(out/'packed-qa/moving-fire-profile-packed.json'))
clean(project/'qa/regrowth-flow-pack-motion.log')
assert motion['passed'] and motion['performancePassed'] and motion['sourceStable'] and motion['discardedFrames']==0
assert all(x['synchronized'] and x['timing']['maxMs']<50 for x in motion['results'])
launcher=json.loads(read(out/'desktop-launcher-check.json'))
assert launcher['passed'] and launcher['normalClose'] and launcher['bridgeClosed']
before=json.loads(read(out/'user-records-before.json'))
user=Path('C:/Users/User/AppData/Roaming/TikMnG/BalonluEv-Onizleme')
assert before=={n:digest(user/n) for n in before},'User settings/WIN changed during QA'
manifest=json.loads(read(desktop/'PREVIEW-MANIFEST.json'))
for item in manifest['files']:assert digest(desktop/item['name'])==item['sha256'],item['name']
for name in ['SOURCE-RECORD.json','TECHNICAL-NOTES.md']:assert digest(desktop/name)==digest(project/name),name
art=json.loads(read(project/'mod/art/blasters/silhouette-refinement/validation.json'))
assert art['active_model_count']==len(art['models'])==10
assert art['generator_sha256']==digest(project/'tools/model-blasters.py')
for model in art['models']:
    assert digest(project/'mod/art/blasters'/model['file'])==model['sha256'],model['file']
    assert model['exact_original_nodes_and_instances'] and model['muzzle_and_motion_contract_unchanged']
    assert model['finite_positions_unit_normals_no_degenerate_triangles']
    assert all(model['after'][metric]<=model['before'][metric] for metric in model['before'])
result={'passed':True,'date':'2026-12-02','stage':'private-desktop-preview','packSha256':digest(desktop/'BalonluEv.pck'),'recordsUnchanged':True,'regrowth':regrowth,'nativeProjectileFlow':flow,'weaponArt':art,'packedRegressions':packed,'packedMovingFire':motion,'normalLauncher':launcher,'githubPublished':False,'renderChanged':False,'realLiveRetested':False,'limits':['Bounded local GPU probe; no all-hardware guarantee','Video offline capture is separate from real-time motion evidence']}
(out/'delivery-verification.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
for name in ['regrowth-flow-release-gate.log','projectile-flow-native-gate.log','regrowth_origin-gate.log']:
    shutil.copy2(project/'qa'/name,out/name)
print(json.dumps({'passed':True,'packSha256':result['packSha256'],'maxFrameMs':max(x['timing']['maxMs'] for x in motion['results']),'movingFrames':motion['frames'],'recordsUnchanged':True}))
