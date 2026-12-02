import hashlib
import json
import shutil
import subprocess
import tempfile
import urllib.request
import os
from pathlib import Path

project = Path(__file__).resolve().parents[1]
workspace = project.parents[1]
output = Path(os.environ.get('TIKMNG_PREVIEW_OUTPUT', str(workspace / 'outputs/balloon-house-preview-20261127')))
output.mkdir(parents=True, exist_ok=True)
desktop = Path('C:/Users/User/Desktop')
destination = desktop / 'TikMnG Balonlu Ev Onizleme'
if destination.exists() and not (destination / 'SOURCE-RECORD.json').exists():
    raise SystemExit('The selected desktop folder contains unrelated files; it was left unchanged.')
destination.mkdir(exist_ok=True)
runtime = destination / 'runtime'
runtime.mkdir(exist_ok=True)
engine = Path('D:/TikMnG-GitHub-Araclari/runtime/godot-4.7.2/Godot_v4.7.2-stable_win64.exe')
console = engine.with_name('Godot_v4.7.2-stable_win64_console.exe')
pack = destination / 'BalonluEv.pck'
export_log = output / 'desktop-export.log'
with tempfile.TemporaryDirectory(dir=destination, prefix='.pack-') as staging:
    built_pack = Path(staging) / pack.name
    with export_log.open('w', encoding='utf-8') as log:
        subprocess.run([str(console), '--headless', '--path', str(project), '--export-pack', 'Windows Preview', str(built_pack)], stdout=log, stderr=subprocess.STDOUT, check=True)
    if 'ERROR:' in export_log.read_text(encoding='utf-8', errors='replace') or built_pack.stat().st_size < 100000:
        raise RuntimeError(f'Godot export failed. See {export_log}')
    built_pack.replace(pack)
shutil.copy2(engine, destination / 'BalonluEv.exe')
launcher = destination / 'BalonluEv-Baslat.exe'
compiler = Path(os.environ['WINDIR']) / 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
subprocess.run([str(compiler), '/nologo', '/target:winexe', '/optimize+',
                '/reference:System.Windows.Forms.dll', '/out:' + str(launcher),
                str(project / 'tools/PreviewLauncher.cs')], check=True)
node = Path(shutil.which('node'))
shutil.copy2(node, runtime / 'node.exe')
modules = workspace / 'work/ring-release-7038/game/Ring/resources/app/runtime/shared/runtime/node_modules'
assert (modules / 'ws/package.json').exists()
assert (modules / 'tiktok-live-connector/package.json').exists()
shutil.copytree(modules, runtime / 'node_modules', dirs_exist_ok=True, ignore=shutil.ignore_patterns('__pycache__','*.pyc'))
shutil.copytree(project / 'bridge', destination / 'bridge', dirs_exist_ok=True, ignore=shutil.ignore_patterns('qa'))
(destination / 'tools').mkdir(exist_ok=True)
launch = (project / 'tools/launch-preview.ps1').read_text(encoding='utf-8-sig')
(destination / 'tools/launch-preview.ps1').write_text(launch, encoding='utf-8-sig')
for name in ('SOURCE-RECORD.json', 'LICENSE.md', 'TECHNICAL-NOTES.md'):
    shutil.copy2(project / name, destination / name)
icon = workspace / 'apps/hediye-box/assets/tikmng.ico'
shutil.copy2(icon, destination / 'TikMnG.ico')
licenses = destination / 'licenses'
licenses.mkdir(exist_ok=True)
shutil.copytree(project / 'mod/art/licenses', licenses, dirs_exist_ok=True)
for notice in (project / 'mod/art').glob('*SOURCE*.json'):
    shutil.copy2(notice, licenses / notice.name)
godot_license = Path('D:/TikMnG-GitHub-Araclari/godot-engine-4.7.2/LICENSE.txt')
if godot_license.exists():
    shutil.copy2(godot_license, licenses / 'GODOT-LICENSE.txt')
else:
    (licenses / 'GODOT-LICENSE.txt').write_text('Godot Engine: https://godotengine.org/license/\nCopyright (c) 2014-present Godot Engine contributors. MIT license.\n', encoding='utf-8')
copyright_file = godot_license.with_name('COPYRIGHT.txt')
if copyright_file.exists():
    shutil.copy2(copyright_file, licenses / 'GODOT-THIRD-PARTY.txt')
node_license = node.parent / 'LICENSE.txt'
if not node_license.exists():
    node_license = node.parent / 'LICENSE'
if node_license.exists():
    shutil.copy2(node_license, licenses / 'NODE-LICENSE.txt')
else:
    version = subprocess.check_output([str(node), '--version'], text=True).strip()
    address = f'https://raw.githubusercontent.com/nodejs/node/{version}/LICENSE'
    with urllib.request.urlopen(address, timeout=25) as response:
        contents = response.read(2000000)
    assert b'Node.js' in contents and b'Permission is hereby granted' in contents
    (licenses / 'NODE-LICENSE.txt').write_bytes(contents)
(destination / 'BASLANGIC.txt').write_text('''TikMnG Yukarı Bak — yerel önizleme

Masaüstündeki Yukarı Bak - Önizleme kısayolundan aç.
WASD: hareket. Fare: bak. Sol tık: ateş. Sağ tık: yakın bak.
B: hediye, beğeni/takip ve Eylem denemesi. TAB: mahalleye genel bakış.
Çift SPACE: uçuş aç/kapat. SPACE: yüksel. CTRL: alçal. SHIFT: hızlan.
F11: pencereyi büyüt/küçült. ESC: ses, grafik, ekran ve fare ayarları.

Ev 1.000.000 balonla en üst sınır olan 180 metrede başlar.
Balonları patlatıp evi indir. Dayı toplam 10 saniyede eve yürür, son saniyede içeri girer.
Ev yeniden yükselirse sayım durur. Yeniden inişte yürüyüş kaldığı yerden sürer.
Kapı kilitlenince WIN, kısa bir ses ve konfeti gelir; çift evin içinde kavuşur.
Normal tur geçişi silahı ve ilerlemeyi korur. Baştan başlat eylemi en düşük silaha döner.
WIN hedefi ESC ayarlarında değiştirilebilir. Varsayılan 10; 11 / 10 da mümkündür.

10 silah:
1 Hava tabancası, 2 Seri atar, 3 M249, 4 Çifte pompalı,
5 İkili Çifte Pompalı, 6 Minigun, 7 Çift Minigun, 8 Savaş Makinesi,
9 Roketatar, 10 Çift Roketatar.
Silah gelişimi için her kademede 20 / 400 / 1.600 / 4.000 / 8.000 /
14.000 / 24.000 / 40.000 / 60.000 balon gerekir. Artan ilerleme taşınır.
İkili pompalı iki namludan toplam 64 saçma, Savaş Makinesi altı namludan toplam 18 mermi atar.
Tek roket isabette 5.000; çift roketin her biri 7.500 balon patlatır.

B panelinde istediğin hediyeye eylem ata, sonra Eylemleri kaydet düğmesine bas.
Kayıtlı hediyeler ve ayarlar korunur. Benzer katalog kartları aynı gerçek hediye kimliklerini taşır.
Eylem denemesi sekmesinde miktarı seçip Dene ile gerçek hediye beklemeden kontrol et.
Balon patlat: arkadan/yanlardan kıvrılarak gelen roketler varışta seçilen miktarı patlatır.
Balon ekle: farklı yönlerden balonlar gelir; toplam en çok 1.000.000 olabilir.
Hepsini patlat: bütün balonları temizler. WIN +1: iniş ve eve kavuşma animasyonu ile WIN kazandırır.
Baştan başlat: en düşük silah ve 1.000.000 balonla başlar; WIN korunur.
Yardımcı çağır: en fazla üç M249 taşıyan ahtapot. Süre varsayılan 30 saniye;
ESC ayarlarında 5–300 saniye seçilebilir. Aynı gönderen süreyi yeniler.
Yardımcıları kaldır düğmesiyle elle de temizlenebilir.

Canlı yayın otomatik açılmaz. @benyigit61 bağlantısında gerçek hediye ve takip eylemleri görüldü.
Hediye bildiriminde kısa bir Efekt sesi duyulur. Aynı olay yeniden ses veya hasar üretmez.
Harita altına düşüş turu sıfırlamaz; oyuncu güvenli bahçe konumuna döner.
''', encoding='utf-8-sig')
files = []
for name in ('BalonluEv.exe','BalonluEv-Baslat.exe','tools/launch-preview.ps1','BalonluEv.pck','runtime/node.exe',
             'bridge/server.cjs','bridge/lib/actions.cjs','bridge/lib/live.cjs'):
    file = destination / name
    with file.open('rb') as stream:
        digest = hashlib.file_digest(stream, 'sha256').hexdigest()
    files.append({'name': name, 'bytes': file.stat().st_size, 'sha256': digest})
source_record = json.loads((project / 'SOURCE-RECORD.json').read_text(encoding='utf-8'))
report = {'destination': str(destination), 'sourceCommit': '185fd2326d74a5cf858cffc616f87cf9696f9cc0', 'game': 'Yukarı Bak', 'stage': 'private-local-preview', 'startupMarkerSchema': 1, 'files': files, 'liveGiftsTested': bool(source_record.get('currentPreview', {}).get('realGiftObserved', False))}
(destination / 'PREVIEW-MANIFEST.json').write_text(json.dumps(report, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')
(output / 'desktop-package.json').write_text(json.dumps(report, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')
print(json.dumps(report, ensure_ascii=False))

# Preserve the desktop entry, but start through a console-free GUI executable.
shortcut_script = """$entry = (New-Object -ComObject WScript.Shell).CreateShortcut($env:TIKMNG_PREVIEW_SHORTCUT)
$entry.TargetPath = $env:TIKMNG_PREVIEW_LAUNCHER
$entry.Arguments = ''
$entry.WorkingDirectory = $env:TIKMNG_PREVIEW_ROOT
$entry.IconLocation = $env:TIKMNG_PREVIEW_ICON
$entry.WindowStyle = 1
$entry.Save()
"""
old_shortcut = desktop / 'Balonlu Ev - Onizleme.lnk'
new_shortcut = desktop / 'Yukarı Bak - Önizleme.lnk'
if old_shortcut.exists() and not new_shortcut.exists():
    old_shortcut.rename(new_shortcut)
shortcut_env = dict(os.environ, TIKMNG_PREVIEW_SHORTCUT=str(new_shortcut),
                    TIKMNG_PREVIEW_LAUNCHER=str(launcher), TIKMNG_PREVIEW_ROOT=str(destination),
                    TIKMNG_PREVIEW_ICON=str(destination / 'TikMnG.ico'))
subprocess.run(['powershell.exe', '-NoProfile', '-Command', shortcut_script], env=shortcut_env, check=True)
