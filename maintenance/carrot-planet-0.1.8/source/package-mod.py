"""Build the mod-only support ZIP; Steam inputs are hashed, never shipped."""
from pathlib import Path
import argparse, hashlib, json, re, shutil, zipfile

PROJECT = Path(__file__).resolve().parent
WORKSPACE = PROJECT.parents[1]
PINNED = {
    "GameAssembly.dll": "20b7008163d4d067c9872ea07461081438ba9c3deaa97ce56076574cc3e32921",
    "Game_Data/il2cpp_data/Metadata/global-metadata.dat": "73829bc04401d5fbc69d402f939d53c359d630b0f4a30f8a743bbe43dd0fbdc9",
}
STEAM_BUILD = '27215856'
def digest(p):
    with p.open('rb') as f: return hashlib.file_digest(f, 'sha256').hexdigest()
def record(p, relative):
    return dict(path=relative, bytes=p.stat().st_size, sha256=digest(p))

parser=argparse.ArgumentParser()
parser.add_argument('--work-root', type=Path, default=WORKSPACE/'outputs')
parser.add_argument('--game', type=Path, required=True)
parser.add_argument('--output', type=Path, required=True)
parser.add_argument('--mod-dll', type=Path, required=True)
parser.add_argument('--version', default='0.1.0')
parser.add_argument('--native-proof', type=Path, required=True)
parser.add_argument('--steam', type=Path, default=Path('D:/SteamLibrary/steamapps/common/Carrot Planet Demo'))
args=parser.parse_args()
assert re.fullmatch(r'\d+\.\d+\.\d+',args.version), 'Invalid release version'
game, output, steam=args.game.resolve(), args.output.resolve(), args.steam.resolve()
work_root=args.work_root.resolve()
assert work_root.is_absolute() and work_root!=steam and not steam.is_relative_to(work_root) and not work_root.is_relative_to(steam)
assert output.is_relative_to(work_root) and game.is_relative_to(work_root)
assert not output.exists(), 'Use a new output directory; do not replace a reviewed package.'
for rel, expected in PINNED.items():
    assert digest(steam/rel)==expected and digest(game/rel)==expected, 'Unsupported or mismatched native demo: '+rel
proof=json.loads(args.native_proof.read_text(encoding='utf-8'))
assert proof.get('status')=='passed' and proof.get('originalSteamReadOnly') is True, 'Native acceptance is required.'
assert str(proof.get('steamBuildId'))==STEAM_BUILD, 'Stale native acceptance build.'
assert proof.get('gameAssemblySha256')==PINNED['GameAssembly.dll'] and proof.get('metadataSha256')==PINNED['Game_Data/il2cpp_data/Metadata/global-metadata.dat'], 'Stale native acceptance pair.'
steps={s['name'] for s in proof.get('steps',[]) if s.get('passed') is True}
assert {'new-build-opening-title-and-wait','all-twelve-tool-tiers','complete-million-countdown-win-clean-round','native-reopen-exact-work-settings-and-tier'} <= steps, 'Incomplete native lifecycle acceptance.'
gate=json.loads((WORKSPACE/'outputs/carrot-planet-preview-0.1.0/qa/rules-results.json').read_text(encoding='utf-8-sig'))
assert gate['status']=='passed' and gate['exitCode']==0
for name, expected in gate['sourceHashes'].items():
    assert digest(Path(name))==expected.lower(), 'Source changed after the complete mod gate: '+name
assert args.mod_dll.resolve().is_relative_to(work_root) and args.mod_dll.is_file()
output.mkdir(parents=True)
old=json.loads((WORKSPACE/'outputs/carrot-planet-preview-0.1.0/preview-manifest.json').read_text(encoding='utf-8-sig'))
base_excluded={'Game.exe','UnityPlayer.dll','GameAssembly.dll','Game_Data/il2cpp_data/Metadata/global-metadata.dat'}
for item in old['files']:
    rel=item['path'].replace('\\','/')
    if rel in base_excluded: continue
    assert not rel.startswith(('Game_Data/','control/')) and 'steam_api' not in rel.lower()
    p=game/rel; dst=output/'support'/rel
    assert p.is_file() and p.resolve().is_relative_to(game)
    dst.parent.mkdir(parents=True, exist_ok=True); shutil.copyfile(p,dst)
# Always take the current reviewed bridge and current managed build.
shutil.copyfile(args.mod_dll,output/'support/TikMnG.Carrot.dll')
shutil.copyfile(PROJECT/'desktop.cjs',output/'support/TikMnGLauncher/desktop.cjs')
for p in (PROJECT/'bridge').rglob('*'):
    if p.is_file():
        dst=output/'support/TikMnGLauncher/bridge'/p.relative_to(PROJECT/'bridge')
        dst.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(p,dst)
licenses=output/'licenses';licenses.mkdir()
for p in (PROJECT/'licenses').glob('*'):
    if p.is_file():shutil.copyfile(p,licenses/p.name)
assert any(licenses.iterdir()), 'Runtime license notices are required.'
(output/'README.md').write_text(
    f'# TikMNG Havuç Gezegeni {args.version}\n\n'
    'TikMNG Launcher üzerinden kurun. Önce Steam’de ücretsiz Carrot Planet Demo '
    f'(5533940, desteklenen build {STEAM_BUILD}) kurulmuş olmalıdır.\n\n'
    'Demo: https://store.steampowered.com/app/5533940/\n\n'
    'Bu arşiv orijinal oyunu içermez. Launcher, doğrulanan Steam dosyalarını '
    'yerel mod klasörüne kopyalar; Steam kurulumu ve kişisel kayıtlar değiştirilmez. '
    'B: Yayın ve eylemler. Launcher’da seçili hesap ortak yayın oturumundan kullanılır. '
    'Masaüstü önizlemesindeki mevcut eylem ayarları ve kayıt yolu korunur.\n',encoding='utf-8')
provenance=output/'provenance';provenance.mkdir()
sources=[p for p in PROJECT.glob('*.cs')]+[PROJECT/'desktop.cjs',PROJECT/'assets/settings/default-actions-v1.json']+list((PROJECT/'bridge').rglob('*.cjs'))
(provenance/'source-hashes.json').write_text(json.dumps({
    'schemaVersion':1,'originalSteamFilesIncluded':False,'version':args.version,'steamBuild':STEAM_BUILD,
    'sourceHashes':{p.relative_to(PROJECT).as_posix():digest(p) for p in sorted(sources)},
    'audioSource':json.loads((PROJECT/'assets/audio/selected-fart-source.json').read_text(encoding='utf-8')),
    'runtime':'Unmodified Doorstop 4.6.0, .NET 6 runtime and Dobby; see licenses',
},indent=2,ensure_ascii=False)+'\n',encoding='utf-8')
verification=output/'verification';verification.mkdir()
shutil.copyfile(args.native_proof,verification/'native-acceptance.json')
files=[record(p,p.relative_to(output).as_posix()) for p in sorted(output.rglob('*')) if p.is_file()]
base=[]
for p in sorted(steam.rglob('*')):
    if not p.is_file() or p.name=='FishNet.SDK.Id':continue
    base.append(record(p,p.relative_to(steam).as_posix()))
manifest={'schemaVersion':1,'type':'tikmng-carrot-support','platform':'win32-x64','version':args.version,
          'steam':{'appId':'5533940','buildId':STEAM_BUILD},'files':files,'baseFiles':base,
          'nativeCompatibility':{'schemaVersion':1,'verified':True,'steamBuildId':STEAM_BUILD,
              'gameAssemblySha256':PINNED['GameAssembly.dll'],
              'metadataSha256':PINNED['Game_Data/il2cpp_data/Metadata/global-metadata.dat'],
              'evidence':'verification/native-acceptance.json','status':'verified-opening-world-work-save-round'}}
(output/'manifest.json').write_text(json.dumps(manifest,separators=(',',':'),ensure_ascii=False),encoding='utf-8')
archive=output.with_name(f'TikMnG-Havuc-Gezegeni-Mod-{args.version}.zip')
assert not archive.exists(), 'Release archive already exists.'
with zipfile.ZipFile(archive,'w',zipfile.ZIP_DEFLATED,compresslevel=6) as z:
    for p in sorted(output.rglob('*')):
        if p.is_file():z.write(p,p.relative_to(output).as_posix())
with zipfile.ZipFile(archive) as z:
    assert z.testzip() is None
    assert not any(n.startswith('Game_Data/') or Path(n).name.lower() in {'game.exe','gameassembly.dll','unityplayer.dll'} for n in z.namelist())
print(json.dumps({'archive':str(archive),'bytes':archive.stat().st_size,'sha256':digest(archive),
                  'supportFiles':len(files),'localBaseFiles':len(base),'steamBinariesShipped':False}))
