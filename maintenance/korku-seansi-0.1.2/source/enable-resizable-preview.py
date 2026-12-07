"""Enable the Unity player window flag in the owned preview, never Steam.
Changes one verified byte, preserving the newer Unity object's unparsed tail.
"""
from pathlib import Path
import sys, json, hashlib, argparse

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'tools/market-asset-inspector'))
import UnityPy
assert UnityPy.__version__ == '1.25.4'

def sha(data): return hashlib.sha256(data).hexdigest()

parser = argparse.ArgumentParser()
parser.add_argument('--check', action='store_true')
args = parser.parse_args()
preview = ROOT / 'outputs/last-call-market-preview-0.1.0/game/LastCallMarket_Data/globalgamemanagers'
steam = Path('D:/SteamLibrary/steamapps/common/Last Call Market Demo/LastCallMarket_Data/globalgamemanagers')
original = steam.read_bytes()
data = preview.read_bytes()
assert preview.resolve() != steam.resolve()
env = UnityPy.load(data)
players = [o for o in env.objects if o.type.name == 'PlayerSettings']
assert len(players) == 1
obj = players[0]
raw = obj.get_raw_data()
settings = obj.parse_as_dict(check_read=False)
settings['resizableWindow'] = False
obj.patch(settings); before = obj.data
settings['resizableWindow'] = True
obj.patch(settings); after = obj.data
unchanged = bytearray(raw)
assert len(raw) - len(before) in range(0, 17), 'Unexpected newer Unity tail'
diff = [i for i, pair in enumerate(zip(before, after)) if pair[0] != pair[1]]
assert len(before) == len(after) and len(diff) == 1
offset = obj.byte_start + diff[0]
assert after[diff[0]] == 1 and data[offset] in (0, 1)
unchanged[diff[0]] = 0
assert bytes(unchanged[:len(before)]) == before, 'Unknown Unity layout before target field'
baseline = bytearray(data); baseline[offset] = 0; baseline = bytes(baseline)
# Preserve the existing owned preview asset, including its unrelated map seed.
assert sha(baseline) == '07dbd4a2edc0f61c8314fa0c33a59ee1402507ae2c03d85caa03cc0a8253332e', 'Unknown preview build'
expected = bytearray(data); expected[offset] = 1; expected = bytes(expected)
if args.check:
    assert data == expected, 'Unity resizableWindow is disabled'
else:
    temp = preview.with_name(preview.name + '.tikmng.tmp')
    temp.write_bytes(expected); temp.replace(preview)
    assert preview.read_bytes() == expected
assert steam.read_bytes() == original, 'Original Steam installation changed'
evidence = {'unityPy': UnityPy.__version__, 'field': 'PlayerSettings.resizableWindow',
 'before': False, 'after': True, 'changedBytes': 1, 'offset': offset,
 'originalSha256': sha(original), 'previewBaselineSha256': sha(baseline), 'previewSha256': sha(expected),
 'originalSteamUnchanged': True, 'nativeMaximizeTest': 'reported separately'}
out = ROOT / 'outputs/last-call-market-feedback-20261206/window-player-setting.json'
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(json.dumps(evidence, indent=2) + '\n', encoding='utf-8')
print('Verified private preview resizableWindow=true; exactly one byte; Steam unchanged.')
