'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const path=require('node:path');
test('compact native punches keep native walking and all unrelated options, including the cached copy',()=>{
 const script=String.raw`
import sys,json,tempfile,pathlib,zipfile,copy
sys.path.insert(0,sys.argv[1])
from native_punch_policy import apply,verify,patch_values
policy=pathlib.Path(sys.argv[2]); cfg=json.loads(policy.read_text())
straight={'use_loadup':True,'extra_turn':-10,'speed':15,'vel_kv':{'unchanged':[1,2,3]}}
styles={'styles':[{'name':name,'normal_stance':{'legs':{'native':'walk'}},'jab':{'base_style':{'hips':{'min_spine_rotation':.5,'spine_rotation':.5,'hips_rotation':1,'preserved':9}},'wide_start':.3},'cross':{'base_style':{'hips':{'min_spine_rotation':.5,'spine_rotation':.5,'hips_rotation':.5}},'wide_end':.3}} for name in ['Classic','Other']]}
before=copy.deepcopy(styles)
with tempfile.TemporaryDirectory() as tmp:
 p=pathlib.Path(tmp); archive=p/'game_6.0_1795342549.zip'
 for name,value in [('basestyles.json',styles)]: (p/name).write_text(json.dumps(value))
 with zipfile.ZipFile(archive,'w') as z:
  z.writestr('basestyles.json',json.dumps(styles));z.writestr('straight_punches.json',json.dumps(straight));z.writestr('walk.json',b'unchanged-native-step')
 apply(p,policy);assert verify(p,policy)
 actual=json.loads((p/'basestyles.json').read_text());s=json.loads((p/'straight_punches.json').read_text())
 assert s['speed']==15 and s['vel_kv']==straight['vel_kv'] and s['use_loadup'] is False and s['extra_turn']==0
 for old,new in zip(before['styles'],actual['styles']):
  assert old['normal_stance']==new['normal_stance']
  for punch in ['jab','cross']:
   for key,value in cfg['hips'].items():old[punch]['base_style']['hips'][key]=value
  assert old==new
 with zipfile.ZipFile(archive) as z:assert z.read('walk.json')==b'unchanged-native-step'
 apply(p,policy);assert verify(p,policy)
 (p/'straight_punches.json').write_text('{}')
 try:verify(p,policy);raise AssertionError('stale cache accepted')
 except ValueError:pass
try:patch_values({}, {}, {'schemaVersion':2});raise AssertionError('unknown policy accepted')
except ValueError:pass
print('Native compact punch policy: preservation, both styles, cache, idempotence and stale rejection passed')
`;
 const run=spawnSync('python',['-X','utf8','-c',script,path.join(__dirname,'../tools'),path.join(__dirname,'../assets/native-punch-policy.json')],{encoding:'utf8',windowsHide:true});
 assert.equal(run.status,0,run.stdout+run.stderr);
});
