"""Prepare reviewed package metadata from real final archives, without publishing."""
import hashlib,json,shutil,zipfile
from pathlib import Path
from datetime import datetime,timezone
repo=Path(__file__).resolve().parents[1]
workspace=repo.parents[1]
out=workspace/'outputs/launcher-update-7.0.40/release'
out.mkdir(parents=True,exist_ok=True)
packages={
 'ring':('0.1.5','ring-0.1.5','Ring-Windows-x64.zip',repo/'maintenance/ring-0.1.5/package/release/Ring-Windows-x64.zip'),
 'profile-duel':('0.5.10','profile-duel-0.5.10','profile-duel.zip',repo/'maintenance/profile-contest-0.4.1/artifacts/profile-duel-0.5.10.zip'),
 'profile-contest':('0.4.1','profile-contest-0.4.1','profile-contest-0.4.1.zip',repo/'maintenance/profile-contest-0.4.1/artifacts/profile-contest-0.4.1.zip'),
 'vs':('7.0.4','v7.0.40','tiktok-vs-7.0.4.zip',repo/'maintenance/web-game-connections-7.0.40/release/tiktok-vs-7.0.4-sharedruntime.zip'),
}
rows={}
for game,(version,tag,name,source) in packages.items():
 assert source.is_file(),source
 with zipfile.ZipFile(source) as z:
  assert z.testzip() is None,source
  for candidate in ['package.json','resources/app/package.json','game/package.json','Ring/package.json','tiktok-vs/package.json']:
   if candidate in z.namelist():
    assert json.loads(z.read(candidate).decode('utf-8-sig'))['version']==version,(source,candidate)
    break
  else:raise AssertionError('No root package version '+str(source))
 dest=out/name;shutil.copy2(source,dest)
 rows[game]={'version':version,'url':f'https://github.com/maNgao7/mng-license-server1/releases/download/{tag}/{name}',
  'sha256':hashlib.sha256(dest.read_bytes()).hexdigest(),'bytes':dest.stat().st_size,'artifact':str(dest),'tag':tag}
rows['puanlama']=dict(rows['vs'])
catalog=json.loads((repo/'content-defaults.json').read_text(encoding='utf-8-sig'))
catalog['revision']=2026120101;catalog['publishedAt']=datetime.now(timezone.utc).isoformat().replace('+00:00','Z')
for game in catalog['games']:
 if game['id'] in rows:
  row=rows[game['id']]
  game.update({k:row[k] for k in ['version','url','sha256','bytes']})
  game.pop('files',None) # Old 7.0.3 patches must not overwrite the new complete runtime.
  if game['id']=='profile-contest':game['description']='Seçilen iki, üç veya dört profille yarışma. Sohbette 1–4 desteklenecek profili seçer; hediyeler coin değeri kadar, beğeniler ayarlanabilir oranda FPS verir. Süre bitince galibiyet kalıcı Top listesine eklenir. Yarışma ve Top için ayrı widget bağlantıları bulunur.'
for relative in ['content-defaults.json','web/content-catalog-7.0.0.json','maintenance/launcher-7.0.40/lib/catalog-defaults.json']:
 (repo/relative).write_text(json.dumps(catalog,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
for relative in ['package.json','package-lock.json']:
 p=repo/relative;data=json.loads(p.read_text(encoding='utf-8-sig'));data['version']='7.0.40'
 if relative=='package-lock.json':data['packages']['']['version']='7.0.40'
 p.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
(out/'game-packages-7.0.40.json').write_text(json.dumps({'preparedAt':catalog['publishedAt'],'packages':rows},ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(json.dumps({k:{x:v[x] for x in ['version','sha256','bytes']} for k,v in rows.items()},indent=2))
