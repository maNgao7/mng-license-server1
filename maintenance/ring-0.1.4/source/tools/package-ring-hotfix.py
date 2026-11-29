"""Reuse the verified portable runtime; overlay only the Ring adapter sources."""
from pathlib import Path
import hashlib
import json
import shutil
import zipfile
from ring_package_check import validate_archive, validate_tree
from native_punch_policy import apply as apply_punch_policy, verify as verify_punch_policy

ROOT = Path(__file__).resolve().parents[1]
WORKSPACE = ROOT.parents[1]
VERSION = json.loads((ROOT / 'package.json').read_text(encoding='utf-8-sig'))['version']
STAGE = WORKSPACE / ('work/ring-hotfix-' + VERSION.replace('.', ''))
BASE = WORKSPACE / 'work/ring-hotfix-013/game/Ring'
OUT = STAGE / 'game/Ring'
APP = OUT / 'resources/app'
assert VERSION == '0.1.4', 'Set the verified hotfix version before packaging'
assert BASE.is_dir() and (BASE / 'Ring.exe').is_file()
if not OUT.exists():
    shutil.copytree(BASE, OUT)
for name in ['main.cjs', 'preload.cjs', 'package.json', 'src', 'spectator', 'desktop', 'broadcast', 'native-hud', 'assets']:
    source, target = ROOT / name, APP / name
    if source.is_dir():
        shutil.copytree(source, target, dirs_exist_ok=True)
    else:
        shutil.copy2(source, target)
shutil.copy2(ROOT / 'YAYIN-REHBERI.md', OUT / 'YAYIN-REHBERI.md')
for name in ['spectator-worker.py', 'spectator-native.js', 'spectator-camera.js', 'native-camera.js']:
    shutil.copy2(ROOT / 'tools' / name, APP / 'tools' / name)
patch_file = APP / 'runtime/native-patch/manifest.json'
patch = json.loads(patch_file.read_text(encoding='utf-8-sig'))
apply_punch_policy(patch_file.parent/'properties',ROOT/'assets/native-punch-policy.json')
verify_punch_policy(patch_file.parent/'properties',ROOT/'assets/native-punch-policy.json')
for name in ['straight_punches.json','basestyles.json','game_6.0_1795342549.zip']:
    relative='properties/'+name
    digest=hashlib.sha256((patch_file.parent/relative).read_bytes()).hexdigest()
    entry=next((entry for entry in patch['files'] if entry['path']==relative),None)
    if entry:entry['sha256']=digest
    else:patch['files'].append({'path':relative,'sha256':digest})
patch['version'] = VERSION
patch_file.write_text(json.dumps(patch, indent=2) + '\n', encoding='utf-8')
marker_file = OUT / '.tikmng-package.json'
marker = json.loads(marker_file.read_text(encoding='utf-8-sig'))
marker.update(game='ring', version=VERSION, requiresSteamApp='4793540')
marker_file.write_text(json.dumps(marker, indent=2) + '\n', encoding='utf-8')
validate_tree(OUT, VERSION)
release = STAGE / 'release'
release.mkdir(parents=True, exist_ok=True)
archive_path = release / 'Ring-Windows-x64.zip'
with zipfile.ZipFile(archive_path, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as archive:
    for file in OUT.rglob('*'):
        if not file.is_file() or '__pycache__' in file.parts or file.suffix.lower() in ['.pyc', '.pdb', '.lib']:
            continue
        archive.write(file, file.relative_to(OUT).as_posix())
with zipfile.ZipFile(archive_path) as archive:
    assert archive.testzip() is None
    names = archive.namelist()
    assert not any(Path(name).name.lower() in ['boxing.exe', 'mujoco.dll', 'steam_api64.dll', 'audience-settings.json', 'win-standings.json'] for name in names)
    for name in ['Ring.exe', 'resources/app/src/queue-target.cjs', 'resources/app/assets/queue-layout.js', 'resources/app/runtime/python/python.exe']:
        assert name in names
validate_archive(archive_path, VERSION)
meta = {'game': 'ring', 'version': VERSION, 'file': archive_path.name, 'bytes': archive_path.stat().st_size,
        'sha256': hashlib.sha256(archive_path.read_bytes()).hexdigest(), 'requiresSteamApp': '4793540',
        'tutorial': 'https://www.youtube.com/watch?v=Il6t2jrBy1c'}
(release / 'ring-manifest.json').write_text(json.dumps(meta, indent=2) + '\n', encoding='utf-8')
print(json.dumps(meta))
