"""Repackage published mod support for build 27311335; no game/test execution."""
from pathlib import Path
import argparse,hashlib,json,zipfile,shutil

task=Path(__file__).resolve().parent
parser=argparse.ArgumentParser()
parser.add_argument('--mod-dll',type=Path,required=True)
parser.add_argument('--source-root',type=Path,required=True)
parser.add_argument('--output-root',type=Path,required=True)
args=parser.parse_args()
version='0.1.10';build='27311335'
baseline=task.parent/'demo-version-check-20261212/TikMnG-Havuc-Gezegeni-Mod-0.1.9.zip'
steam=Path('D:/SteamLibrary/steamapps/common/Carrot Planet Demo')
output=args.output_root.resolve();output.mkdir(parents=True,exist_ok=True)
package=output/('package-'+version)
if package.exists():raise RuntimeError('Use a fresh output directory')
package.mkdir()
def digest(file):
    h=hashlib.sha256()
    with file.open('rb') as stream:
        for chunk in iter(lambda:stream.read(1024*1024),b''):h.update(chunk)
    return h.hexdigest()
def record(file,relative):return dict(path=relative,bytes=file.stat().st_size,sha256=digest(file))
def write(file,value):file.parent.mkdir(parents=True,exist_ok=True);file.write_text(json.dumps(value,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')
proof=json.loads((task/'static-compatibility.json').read_text(encoding='utf-8-sig'))
if proof['modSha256']!=digest(args.mod_dll) or proof['steamBuildId']!=build:raise RuntimeError('Compiled module does not match static report')
for relative,key in [('GameAssembly.dll','gameAssemblySha256'),('Game_Data/il2cpp_data/Metadata/global-metadata.dat','metadataSha256')]:
    if digest(steam/relative)!=proof[key]:raise RuntimeError('Steam changed during packaging')
with zipfile.ZipFile(baseline) as archive:
    old=json.loads(archive.read('manifest.json'))
    for entry in archive.infolist():
        name=entry.filename.replace('\\','/')
        destination=(package/name).resolve()
        if not destination.is_relative_to(package) or Path(name).is_absolute():raise RuntimeError('Unsafe archive entry')
        if entry.is_dir() or name=='manifest.json' or name.startswith('verification/'):continue
        destination.parent.mkdir(parents=True,exist_ok=True)
        with archive.open(entry) as source,destination.open('wb') as target:shutil.copyfileobj(source,target)
shutil.copyfile(args.mod_dll,package/'support/TikMnG.Carrot.dll')
(package/'README.md').write_text('Havuç Gezegeni 0.1.10\nSteam Carrot Planet Demo build 27311335 gerekir.\nYalnız TikMnG destek dosyaları; orijinal oyun dosyaları içerilmez.\nDerleme ve statik uyumluluk incelemesi tamamlandı. Oyun veya regresyon testi çalıştırılmadı.\n',encoding='utf-8')
write(package/'verification/native-compatibility.json',proof)
write(package/'provenance/source-hashes.json',dict(schemaVersion=1,version=version,steamBuild=build,originalSteamFilesIncluded=False,runtimeTestPerformed=False,sourceHashes={p.name:digest(p) for p in sorted(args.source_root.glob('*.cs'))}))
files=[record(p,p.relative_to(package).as_posix()) for p in sorted(package.rglob('*')) if p.is_file()]
base=[record(p,p.relative_to(steam).as_posix()) for p in sorted(steam.rglob('*')) if p.is_file() and p.name!='FishNet.SDK.Id']
manifest={**old,'version':version,'steam':dict(appId='5533940',buildId=build),'files':files,'baseFiles':base,'nativeCompatibility':dict(schemaVersion=1,verified=True,steamBuildId=build,gameAssemblySha256=proof['gameAssemblySha256'],metadataSha256=proof['metadataSha256'],evidence='verification/native-compatibility.json',status='static-build-compatibility',runtimeTestPerformed=False)}
write(package/'manifest.json',manifest)
archive=output/f'TikMnG-Havuc-Gezegeni-Mod-{version}.zip'
if archive.exists():raise RuntimeError('Release archive already exists')
with zipfile.ZipFile(archive,'w',zipfile.ZIP_DEFLATED,compresslevel=6) as zip:
    for p in sorted(package.rglob('*')):
        if p.is_file():
            name=p.relative_to(package).as_posix()
            if name.startswith('Game_Data/') or p.name.lower() in ('game.exe','gameassembly.dll','unityplayer.dll'):raise RuntimeError('Steam executable in support package')
            zip.write(p,name)
summary=dict(version=version,steamBuildId=build,archive=str(archive),bytes=archive.stat().st_size,sha256=digest(archive),supportFiles=len(files),localBaseFiles=len(base),steamBinariesShipped=False,runtimeTestPerformed=False)
write(output/'package-proof.json',summary)
print(json.dumps(summary))
