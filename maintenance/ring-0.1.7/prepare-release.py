from pathlib import Path
import hashlib
import json
import zipfile
from datetime import datetime, timezone

ROOT = Path(__file__).resolve().parent
REPO = Path('C:/Users/User/.codex/worktrees/post-vs-release/mng-license-server1')
BASE = Path('D:/TikMnG-Ring-Hotfix-20261207/package/release/Ring-Windows-x64.zip')
VERSION = '0.1.7'
SOURCE = ROOT/'source'
SOURCE.mkdir(parents=True, exist_ok=True)
OUT = ROOT/'Ring-Windows-x64.zip'
base_sha = hashlib.file_digest(BASE.open('rb'), 'sha256').hexdigest()
if base_sha != '17ec5ff96cc8ec78eed3aec3c741f12adb9fea77b2f852d0637f5c90ba6a229b':
    raise RuntimeError('Released Ring 0.1.6 archive does not match catalog')

changed = {}
with zipfile.ZipFile(BASE) as archive:
    def edit(relative, replacements):
        entry = 'resources/app/'+relative
        value = archive.read(entry).decode('utf-8')
        newline = '\r\n' if '\r\n' in value else '\n'
        value = value.replace('\r\n', '\n')
        for before, after in replacements:
            before = before.replace('\r\n', '\n')
            after = after.replace('\r\n', '\n')
            if value.count(before) != 1:
                raise RuntimeError('Ambiguous change: '+relative+' '+before[:60])
            value = value.replace(before, after, 1)
        changed[entry] = value.replace('\n', newline).encode('utf-8')

    edit('src/match-core.cjs', [
        ("left: Object.freeze({ giftId: '5655', giftName: 'Gül' })", "left: Object.freeze({ giftId: '5269', giftName: 'TikTok' })"),
        ("right: Object.freeze({ giftId: '5269', giftName: 'TikTok' })", "right: Object.freeze({ giftId: '5655', giftName: 'Gül' })"),
        ("return 'left';\r\n  return name === 'tiktok' ? 'right'", "return 'right';\r\n  return name === 'tiktok' ? 'left'"),
    ])
    edit('src/audience-queue.cjs', [
        ("punchGiftIdLeft: '5655', punchGiftIdRight: '5269'", "punchGiftIdLeft: '5269', punchGiftIdRight: '5655'"),
        ("      if (restoring) restoreKingGifts(next, patch);", "      // Correct the old factory pair without replacing custom corner gifts.\r\n      if (restoring && id(patch.punchGiftIdLeft) === '5655' && id(patch.punchGiftIdRight) === '5269') {\r\n        next.punchGiftIdLeft = '5269';\r\n        next.punchGiftIdRight = '5655';\r\n      }\r\n      if (restoring) restoreKingGifts(next, patch);"),
    ])
    edit('src/desktop-controller.cjs', [
        ("giftId: side === 'left' ? '5655' : '5269'", "giftId: side === 'left' ? '5269' : '5655'"),
    ])
    edit('desktop/index.html', [
        ('../assets/gifts/5655.png" alt="" width="38" height="38"><span class="gift-name">Gül', '../assets/gifts/5269.png" alt="" width="38" height="38"><span class="gift-name">TikTok'),
        ('../assets/gifts/5269.png" alt="" width="38" height="38"><span class="gift-name">TikTok</span></div>\r\n          <div class="leader"><div class="avatar"><span id="right-initial"', '../assets/gifts/5655.png" alt="" width="38" height="38"><span class="gift-name">Gül</span></div>\r\n          <div class="leader"><div class="avatar"><span id="right-initial"'),
        ('../assets/gifts/5655.png" alt="" width="24" height="24"><span>Sol · Gül', '../assets/gifts/5269.png" alt="" width="24" height="24"><span>Sol · TikTok'),
        ('../assets/gifts/5269.png" alt="" width="24" height="24"><span>Sağ · TikTok', '../assets/gifts/5655.png" alt="" width="24" height="24"><span>Sağ · Gül'),
    ])
    edit('spectator/renderer.js', [
        ("byId('handle-'+index).textContent=profileHandle(profile);", "byId('handle-'+index).textContent=name;"),
    ])
    edit('spectator/style.css', [
        ('background:#101923ee; font-size:16px; font-weight:650;', 'background:#101923ee; font-size:19px; font-weight:650;'),
    ])
    edit('src/widgets/view.html', [
        ('overflow-wrap:anywhere; font-size:.9rem; line-height:1.2;', 'overflow-wrap:anywhere; font-size:1.05rem; line-height:1.2;'),
        ("    const handle = fighter?.handle && '@' + fighter.handle;\r\n    if (handle && handle !== fighter.name && fighter.handle !== fighter.name) info.append(element('bdi', 'handle', handle));", ''),
    ])

    for entry in ['.tikmng-package.json', 'resources/app/package.json', 'resources/app/runtime/native-patch/manifest.json']:
        value = json.loads(archive.read(entry))
        value['version'] = VERSION
        changed[entry] = (json.dumps(value, ensure_ascii=False, indent=2)+'\n').encode('utf-8')

    with zipfile.ZipFile(OUT, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as destination:
        for item in archive.infolist():
            data = changed.get(item.filename)
            if data is None:
                data = archive.read(item)
            destination.writestr(item, data)
            prefix = 'resources/app/'
            if item.filename.startswith(prefix) and not item.is_dir():
                relative = item.filename[len(prefix):]
                if not relative.startswith('runtime/') or relative == 'runtime/native-patch/manifest.json':
                    target = SOURCE/relative
                    target.parent.mkdir(parents=True, exist_ok=True)
                    target.write_bytes(data)

proof = {
    'game': 'ring', 'version': VERSION, 'baseVersion': '0.1.6', 'baseSha256': base_sha,
    'bytes': OUT.stat().st_size, 'sha256': hashlib.file_digest(OUT.open('rb'), 'sha256').hexdigest(),
    'changedArchiveEntries': list(changed), 'testsRun': False, 'nativeGameOpened': False,
    'scope': ['blue TikTok / red Rose', 'nickname under profiles', 'profile label font 16px to 19px'],
}
(ROOT/'archive-proof.json').write_text(json.dumps(proof, indent=2)+'\n', encoding='utf-8')
print(json.dumps(proof, indent=2), flush=True)
