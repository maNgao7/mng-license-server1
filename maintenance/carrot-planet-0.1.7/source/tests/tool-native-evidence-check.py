"""Read-only current-build metadata/ABI check. Does not load GameAssembly or start Unity.

First generate metadata.json with the existing Cpp2IL-layout inspection script.
Run with --metadata-json PATH. Output is confined to --result PATH if supplied.
"""
import argparse
import hashlib
import json
import re
from pathlib import Path

p = argparse.ArgumentParser()
p.add_argument('--metadata-json', type=Path, required=True)
p.add_argument('--result', type=Path)
p.add_argument('--game', type=Path, default=Path('D:/SteamLibrary/steamapps/common/Carrot Planet Demo'))
a = p.parse_args()
j = json.loads(a.metadata_json.read_text(encoding='utf-8'))
checks = 0

def check(ok, message):
    global checks
    checks += 1
    assert ok, message

assembly = a.game / 'GameAssembly.dll'
metadata = a.game / 'Game_Data/il2cpp_data/Metadata/global-metadata.dat'
pins = {assembly: 'af2e69b606b010724106c1b19f5b53c2f3e195ef781b1821bfab61a3a0c35050',
        metadata: 'a0ce0fdbba3bbcf7b9cacafc02142f7f3f915a8fb2f9d06dc008f37cdf6ce7a4'}
for path, expected in pins.items():
    actual = hashlib.sha256(path.read_bytes()).hexdigest()
    check(actual == expected, 'Unknown installed build: ' + str(path))
    matches = [v for k, v in j['input_sha256'].items() if Path(k).name == path.name]
    check(matches == [actual], 'Stale or unrelated metadata inspection: ' + path.name)

types = {t['full_name']: t for t in j['types']}
targets = [
    ('CarrotPlanet.PlayerTools', 'Update', [], 'void', '0x3e1af0'),
    ('CarrotPlanet.ViewModel', 'LateUpdate', [], 'void', '0x4195f0'),
    ('CarrotPlanet.ToolHold', 'LateUpdate', [], 'void', '0x3f71e0'),
    ('CarrotPlanet.Net.NetPlayer', 'RpcLogic___CmdRake___2644746512', ['UnityEngine.Vector3'] * 4 + ['bool'], 'void', '0x887d40'),
    ('CarrotPlanet.Net.NetPlayer', 'RpcLogic___CmdVacuum___828333146', ['UnityEngine.Vector3', 'float', 'bool'], 'void', '0x889bc0'),
    ('CarrotPlanet.Net.NetContent', 'LauncherBlast', ['UnityEngine.Vector3', 'CarrotPlanet.Net.NetPlayer', 'bool', 'bool'], 'void', '0x7ff6f0'),
]
source = (Path(__file__).resolve().parent.parent / 'NativeToolProgression.cs').read_text(encoding='utf-8')
tables = re.findall(r'Target\(\w+,"([^"]+)",(\d+),currentBuild\?(0x[0-9a-fA-F]+):previousBuild\?(0x[0-9a-fA-F]+):(0x[0-9a-fA-F]+)\)', source)
bound = [(n, int(count), rva.lower()) for n,count,rva,previous,old in tables]
check(bound == [(n, len(args), rva) for t, n, args, ret, rva in targets], 'Production hook table must match verified signatures exactly')
check([previous for n,count,rva,previous,old in tables] == ['0x3b1ae0','0x3cf6e0','0x3c53a0','0x7e7e00','0x7e9c60','0x7a0850'], '27175814 hook table preserved')
check([old for n,count,rva,previous,old in tables] == ['0x387790','0x3a4440','0x39a310','0x79bba0','0x79d9d0','0x7548a0'], 'Previously verified hook table is preserved')
for field_name, expected in [('AssemblyHash', pins[assembly]), ('MetadataHash', pins[metadata])]:
    match = re.search(r'const string ' + field_name + r'="([0-9a-f]+)"', source)
    check(match is not None and match[1] == expected, 'Production hash pin: ' + field_name)
for owner, name, params, ret, rva in targets:
    found = [m for m in types[owner]['methods'] if m['name'] == name and [x['type'] for x in m['parameters']] == params]
    check(len(found) == 1, 'Ambiguous/missing hook signature: ' + owner + '.' + name)
    check(found[0]['native_rva'] == rva, 'Unverified RVA: ' + name)
    check(found[0]['return_type_name'] == ret and not (found[0]['flags'] & 0x10), 'Hook must be void instance ABI: ' + name)
check(len({x[4] for x in targets}) == len(targets), 'Hook aliases would install twice')

for name in ['ForkWidth', 'VacRadius', 'LauncherRadius']:
    m = [m for m in types['CarrotPlanet.Stats']['methods'] if m['name'] == 'get_' + name]
    check(len(m) == 1 and m[0]['return_type_name'] == 'float' and m[0]['parameter_count'] == 0 and (m[0]['flags'] & 0x10), 'Existing Bootstrap stat ABI: ' + name)

b = metadata.read_bytes()
s = j['sections']
fw, tw = j['index_widths']['fields'], j['il2cpp_type_index_width']
section = s['fieldDefaultValues']
size = fw + tw + 4
check(section['size'] == section['count'] * size, 'Field-default metadata stride')
defaults = {}
for offset in range(section['offset'], section['offset'] + section['size'], size):
    field = int.from_bytes(b[offset:offset + fw], 'little')
    index = int.from_bytes(b[offset + fw + tw:offset + size], 'little', signed=True)
    if index >= 0:
        defaults[field] = index
tool_type = types['CarrotPlanet.ToolId']
enum = {f['name']: b[s['fieldAndParameterDefaultValueData']['offset'] + defaults[f['index']]]
        for f in tool_type['fields'] if f['name'] != 'value__'}
expected = dict(Paws=0, Fork=1, Vacuum=2, Launcher=3, Strike=4, Hoe=5,
                Screwdriver=6, Seeds=7, GrowStrike=8, Flamer=9, Phone=10, Hose=11)
check(enum == expected, 'ToolId constants differ from current build')
check(next(f for f in tool_type['fields'] if f['name'] == 'value__')['type'] == 'byte', 'ToolId ABI must be byte')
view_fields = {f['name']: f for f in types['CarrotPlanet.ViewModel']['fields']}
for name in ['_rakeHead', '_rakeHandle', '_vacuum', '_launcher', '_beacon', '_flamer']:
    check(view_fields[name]['type'] == 'UnityEngine.Transform', 'Native model reference missing: ' + name)

field = {f['name']: f for f in types['CarrotPlanet.CarrotField']['fields']}
check(field['_grown']['type'] == 'int[]' and field['_grown']['offset'] == 120, 'Native grown inventory')
check(field['_planted']['type'] == 'int[]' and field['_planted']['offset'] == 128, 'Native planted inventory')
for owner, names in [('Plot',{'Health':176,'Ice':312,'IceMask':320}),('Layout',{'Hp':136,'Void':144})]:
    fields = {f['name']: f for f in types[owner]['fields']}
    for name,offset in names.items():check(fields[name]['offset']==offset,owner+'.'+name+' native layout')
content_fields={f['name']:f for f in types['CarrotPlanet.ContentView']['fields']}
check('_comet' not in content_fields and '_cometRock' not in content_fields and 'Dictionary' in content_fields['_comets']['type'],'New comet collection ABI')
comet_fields={f['name']:f for f in types['CometLook']['fields']}
for name,offset in [('Crater',16),('Rock',24)]:check(comet_fields[name]['offset']==offset and comet_fields[name]['type']=='UnityEngine.GameObject','CometLook.'+name)
round_source=(Path(__file__).resolve().parent.parent/'NativeRoundMode.cs').read_text('utf-8')
for owner,name,rva,static in [('CarrotPlanet.Net.NetContent','StoryCheck','0x816080',False),('CarrotPlanet.UI.DemoEndScreen','Show','0x647530',False),('CarrotPlanet.UI.Guide','Tick','0x6902a0',True),('CarrotPlanet.UI.GuideHud','get_Hidden','0x69e680',True)]:
    found=[m for m in types[owner]['methods'] if m['name']==name and m['parameter_count']==0]
    check(len(found)==1 and found[0]['native_rva']==rva and bool(found[0]['flags']&0x10)==static,'Round hook '+name)
    check('latestDemo?'+rva+':' in round_source,'Production round target '+name)
giant=[m for m in types['CarrotPlanet.Net.NetCarry']['methods'] if m['name']=='ServerGiantPulled']
check(len(giant)==1 and [p['type'] for p in giant[0]['parameters']]==['CarrotPlanet.Net.NetPlayer','UnityEngine.Vector3','double','bool'] and giant[0]['native_rva']=='0x7f3180', 'New golden giant ABI')
result = dict(status='passed', checks=checks, scope='read-only on-disk metadata/ABI; no native hook execution',
              sourceHash=hashlib.sha256(source.encode('utf-8')).hexdigest(),
              hashes={str(k): v for k, v in pins.items()}, enum=enum,
              hooks=[dict(type=t, method=n, rva=r, parameters=args) for t, n, args, ret, r in targets],
              inventory={'_grown': {'type': 'System.Int32[]', 'offset': 120},
                         '_planted': {'type': 'System.Int32[]', 'offset': 128}},
              unverified=['Dobby installation in a running game', 'Actual model rendering and crop removal', 'Main-owned normal game/LIVE acceptance'])
if a.result:
    a.result.write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print(f'TOOL_NATIVE_EVIDENCE checks={checks} failures=0; installed files read-only')
