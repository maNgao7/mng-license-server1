import hashlib
import json
import os
from pathlib import Path
import zipfile

source = Path(__file__).resolve().parents[1]
owned = source.parent
release = owned / 'release'
release.mkdir(exist_ok=True)
archive = release / 'tiktok-vs-7.0.4-sharedruntime.zip'
runtime = owned / 'verification' / 'runtime-7.0.4'
runtime.mkdir(parents=True, exist_ok=True)
assert runtime.resolve().is_relative_to(owned.resolve())
roots = ['.tikmng-package.json', 'package.json', 'server.js', 'gift-runtime.mjs',
         'launcher-live.mjs', 'launcher-live-client.cjs', 'launcher-widget-links.cjs',
         'public', 'node_modules']
files = []
for name in roots:
    entry = source / name
    assert entry.exists(), entry
    files.extend([entry] if entry.is_file() else sorted(p for p in entry.rglob('*') if p.is_file()))
index = []
with zipfile.ZipFile(archive, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=1) as package:
    for entry in sorted(files):
        relative = entry.relative_to(source).as_posix()
        assert not any(x in relative.split('/') for x in ['.avatar-cache', '.cache', '.git'])
        assert not relative.startswith(('tests/', 'tools/'))
        assert relative not in ['.coin-data.json', '.gift-slots.json', '.gift-catalog.json', 'euler-api-key.txt']
        data = entry.read_bytes()
        info = zipfile.ZipInfo(relative, date_time=(2026, 12, 1, 0, 0, 0))
        info.compress_type = zipfile.ZIP_DEFLATED
        info.external_attr = 0o100644 << 16
        package.writestr(info, data, compresslevel=1)
        index.append({'path': relative, 'bytes': len(data), 'sha256': hashlib.sha256(data).hexdigest()})
with zipfile.ZipFile(archive) as package:
    assert package.testzip() is None
    marker = json.loads(package.read('.tikmng-package.json'))
    assert marker == {'id': 'tiktok-vs', 'version': '7.0.4'}
    assert json.loads(package.read('package.json'))['version'] == '7.0.4'
    package.extractall('\\\\?\\' + str(runtime) if os.name == 'nt' else runtime)
digest = hashlib.file_digest(archive.open('rb'), 'sha256').hexdigest()
manifest = {'schemaVersion': 1, 'id': 'tiktok-vs', 'gameIds': ['vs', 'puanlama'], 'version': '7.0.4',
            'file': archive.name, 'sha256': digest, 'bytes': archive.stat().st_size,
            'entryCount': len(index), 'catalogCount': 905, 'runtimeRoot': str(runtime),
            'files': index}
(release / 'tiktok-vs-7.0.4-sharedruntime.manifest.json').write_text(json.dumps(manifest, indent=2), encoding='utf-8')
print(json.dumps({k: v for k, v in manifest.items() if k != 'files'}, indent=2))
