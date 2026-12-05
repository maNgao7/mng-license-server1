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
pins = {assembly: '222060590ba62060f3f0f396b02cc887072727809bbfd2bd8523c5f1a83b6fa7',
        metadata: 'd1b4423d3349b826ea9c9501bd5204417e239ad3f29b9869bb16259478b82879'}
for path, expected in pins.items():
    actual = hashlib.sha256(path.read_bytes()).hexdigest()
    check(actual == expected, 'Unknown installed build: ' + str(path))
    matches = [v for k, v in j['input_sha256'].items() if Path(k).name == path.name]
    check(matches == [actual], 'Stale or unrelated metadata inspection: ' + path.name)

types = {t['full_name']: t for t in j['types']}
targets = [
    ('CarrotPlanet.PlayerTools', 'Update', [], 'void', '0x387790'),
    ('CarrotPlanet.ViewModel', 'LateUpdate', [], 'void', '0x3a4440'),
    ('CarrotPlanet.ToolHold', 'LateUpdate', [], 'void', '0x39a310'),
    ('CarrotPlanet.Net.NetPlayer', 'RpcLogic___CmdRake___2644746512', ['UnityEngine.Vector3'] * 4 + ['bool'], 'void', '0x79bba0'),
    ('CarrotPlanet.Net.NetPlayer', 'RpcLogic___CmdVacuum___828333146', ['UnityEngine.Vector3', 'float', 'bool'], 'void', '0x79d9d0'),
    ('CarrotPlanet.Net.NetContent', 'LauncherBlast', ['UnityEngine.Vector3', 'CarrotPlanet.Net.NetPlayer', 'bool', 'bool'], 'void', '0x7548a0'),
]
source = (Path(__file__).resolve().parent.parent / 'NativeToolProgression.cs').read_text(encoding='utf-8')
bound = [(n, int(count), rva.lower()) for n, count, rva in re.findall(r'Target\(\w+,"([^"]+)",(\d+),(0x[0-9a-fA-F]+)\)', source)]
check(bound == [(n, len(args), rva) for t, n, args, ret, rva in targets], 'Production hook table must match verified signatures exactly')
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
                Screwdriver=6, Seeds=7, GrowStrike=8, Flamer=9, Phone=10)
check(enum == expected, 'ToolId constants differ from current build')
check(next(f for f in tool_type['fields'] if f['name'] == 'value__')['type'] == 'byte', 'ToolId ABI must be byte')
view_fields = {f['name']: f for f in types['CarrotPlanet.ViewModel']['fields']}
for name in ['_rakeHead', '_rakeHandle', '_vacuum', '_launcher', '_beacon', '_flamer']:
    check(view_fields[name]['type'] == 'UnityEngine.Transform', 'Native model reference missing: ' + name)

field = {f['name']: f for f in types['CarrotPlanet.CarrotField']['fields']}
check(field['_grown']['type'] == 'int[]' and field['_grown']['offset'] == 120, 'Native grown inventory')
check(field['_planted']['type'] == 'int[]' and field['_planted']['offset'] == 128, 'Native planted inventory')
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
