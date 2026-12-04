"""Package only approved runtime paths; verify the extracted archive byte-for-byte."""
from pathlib import Path
import hashlib
import json
import zipfile

root = Path(__file__).resolve().parents[1]
version = json.loads((root / 'package.json').read_text(encoding='utf-8'))['version']
assert version == '0.5.15'
previous = json.loads((root / 'package-contents.json').read_text(encoding='utf-8'))
paths = sorted({row['path'].replace('TECHNICAL-NOTES-0.5.14.md', 'TECHNICAL-NOTES-0.5.15.md') for row in previous['files']})
assert 'src/launcher-entry.mjs' in paths and 'web/widget-view.mjs' in paths
release = root.parent / 'profile-duel-widget-0.5.15-release'
release.mkdir(exist_ok=True)
archive = release / 'profile-duel.zip'
digest = lambda data: hashlib.sha256(data).hexdigest()
files = []
with zipfile.ZipFile(archive, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for name in paths:
        path = (root / name).resolve()
        assert path.is_relative_to(root) and name.split('/')[0] not in ('tests', 'node_modules')
        data = path.read_bytes()
        info = zipfile.ZipInfo(name, date_time=(2026, 12, 4, 12, 0, 0))
        info.compress_type = zipfile.ZIP_DEFLATED
        info.external_attr = 0o100644 << 16
        z.writestr(info, data)
        files.append(dict(path=name, bytes=len(data), sha256=digest(data)))
manifest = dict(version=version, archive=archive.name, bytes=archive.stat().st_size,
                sha256=digest(archive.read_bytes()), files=files)
(root / 'package-contents.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')
unpacked = release / 'unpacked'
unpacked.mkdir(exist_ok=True)
with zipfile.ZipFile(archive) as z:
    assert z.namelist() == paths
    for row in files:
        data = z.read(row['path'])
        assert len(data) == row['bytes'] and digest(data) == row['sha256']
        target = (unpacked / row['path']).resolve()
        assert target.is_relative_to(unpacked.resolve())
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
print(json.dumps({k:v for k,v in manifest.items() if k != 'files'}))
