import hashlib,json,zipfile
from pathlib import Path
root=Path(__file__).resolve().parent
manifest=json.loads((root/'package-contents.json').read_text(encoding='utf-8'))
archive=root/manifest['archive']
assert hashlib.sha256(archive.read_bytes()).hexdigest()==manifest['sha256']
with zipfile.ZipFile(archive) as z:
 assert z.testzip() is None
 entries={i.filename.replace('\\','/'):i for i in z.infolist() if not i.is_dir()}
 assert len(entries)==len([i for i in z.infolist() if not i.is_dir()]),'duplicate entries'
 assert set(entries)=={f['path'] for f in manifest['files']}
 for f in manifest['files']:
  data=z.read(entries[f['path']]);assert len(data)==f['bytes'] and hashlib.sha256(data).hexdigest()==f['sha256'],f['path']
 assert json.loads(z.read(entries['package.json']))['version']=='0.4.1'
 assert not any(p.startswith(('qa/','node_modules/','lib/','tests/')) for p in entries)
report={'result':'passed','archive':manifest['archive'],'sha256':manifest['sha256'],'verifiedFiles':len(entries),'unchangedAssets':manifest['unchangedAssets'],'checks':['ZIP CRC','exact file set, lengths and SHA-256','root version 0.4.1','no QA, test participants, modules or sources in runtime ZIP']}
(root/'artifacts/package-verification.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf-8')
print(json.dumps(report))
