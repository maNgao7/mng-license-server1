"""Create a Steam-demo-required support ZIP. Native Steam bytes are NEVER copied.

All inputs have explicit file/name whitelists. Importable build() supports isolated
fixtures; the CLI always uses the reviewed distribution/market-policy.json pins.
"""
from pathlib import Path
import argparse
import hashlib
import json
import os
import re
import shutil
import wave
import zipfile

PROJECT = Path(__file__).resolve().parent
WORKSPACE = PROJECT.parents[1]
POLICY = json.loads((PROJECT / 'distribution/market-policy.json').read_text())
PLUGIN = 'support/BepInEx/plugins/TikMnGMarket/'
ASSETS = PLUGIN + 'TikMnGAssets/'
LAUNCHER = 'support/TikMnGLauncher/'


def digest(file):
    with checked(file).open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def checked(file):
    file = Path(os.path.abspath(file))
    for part in [*reversed(file.parents), file]:
        if part.is_symlink() or (hasattr(part, 'is_junction') and part.is_junction()):
            raise ValueError('Linked input/output paths are forbidden: ' + str(part))
    if file.exists() and file.is_file() and file.stat().st_nlink != 1:
        raise ValueError('Hard-linked inputs are forbidden: ' + str(file))
    return file


def relative(name):
    if not isinstance(name, str) or '\\' in name or not name:
        raise ValueError('Unsafe relative path')
    for part in name.split('/'):
        if (not part or part in ('.', '..') or re.search(r'[\x00-\x1f\x7f<>:"|?*]', part)
                or part.endswith(('.', ' ')) or re.match(r'^(con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)', part, re.I)):
            raise ValueError('Unsafe relative path: ' + name)
    return name


def base_allowed(name, policy=POLICY):
    relative(name)
    return name in policy['baseRootFiles'] or any(name.startswith(p) for p in policy['basePrefixes'])


def support_allowed(name, policy=POLICY):
    relative(name)
    if re.search(r'(?:^|/)(control|logs|userdata|saves|portraits|qa|private_decompile|\.git|\.env[^/]*)(?:/|$)', name, re.I):
        return False
    if re.search(r'(?:^|/)(LastCall|Assembly-CSharp|GameAssembly|UnityPlayer|steam_api(?:64)?)\.dll$|(?:^|/)(LastCallMarket\.exe|[^/]*_Data|globalgamemanagers)(?:/|$)', name, re.I):
        return False
    exact = {'README.md', 'support/winhttp.dll', 'support/doorstop_config.ini',
             'support/BepInEx/config/BepInEx.cfg', PLUGIN + 'TikMnG.Market.dll',
             PLUGIN + 'TikMnG.SoundFilePicker.exe', LAUNCHER + 'owner.cjs', 'support/TikMnGAssets/gifts.json',
             'support/TikMnGAssets/korku-seansi-menu-v1.png'}
    exact.update('support/BepInEx/core/' + n for n in policy['runtimeCore'])
    exact.update(LAUNCHER + 'bridge/' + n for n in policy['bridge'])
    exact.update(ASSETS + n for n in ['menu-logo.png', 'gift-guide.png', 'default-actions-v1.json', 'sounds/catalog.json'])
    if name in exact:
        return True
    if re.fullmatch(r'(licenses|provenance)/[a-zA-Z0-9_.-]+\.(txt|md|json)', name):
        return True
    if re.fullmatch(r'support/TikMnGAssets/gifts/[a-zA-Z0-9_.-]+\.(png|jpg|webp)', name):
        return True
    if re.fullmatch(re.escape(ASSETS) + r'gifts/[a-zA-Z0-9_.-]+\.(png|jpg|webp)', name):
        return True
    if re.fullmatch(re.escape(ASSETS) + r'sounds/[a-zA-Z0-9_-]{1,64}\.wav', name):
        return True
    if re.fullmatch(r'support/initial-data/(story-voice|announcer-voice)/(selected\.json|[a-zA-Z0-9_-]{1,64}\.wav)', name):
        return True
    return any(name.startswith(LAUNCHER + 'bridge/image-runtime/node_modules/' + n + '/') for n in policy['imagePackages'])


def load(file):
    return json.loads(checked(file).read_text(encoding='utf-8-sig'))


def sanitized_catalog(value):
    sounds, seen = [], set()
    rows = value.get('sounds')
    if not isinstance(rows, list) or not 1 <= len(rows) <= 128:
        raise ValueError('Selected sound catalog required')
    for row in rows:
        name = row.get('id', '')
        if (not re.fullmatch(r'[a-zA-Z0-9_-]{1,64}', name) or name in seen
                or row.get('file') != name + '.wav' or not re.fullmatch('[a-f0-9]{64}', row.get('assetSha256', ''))):
            raise ValueError('Invalid or duplicate selected sound')
        seen.add(name)
        # Keep the native menu's public labels/integrity, never local sourcePath,
        # originalPath, absolute path or private decompile provenance.
        public = {key: row[key] for key in ('id', 'title', 'file', 'assetSha256', 'seconds', 'sourceTitle', 'sourceSha256') if key in row}
        for key in ('sourceUrl', 'sourcePage', 'license'):
            if isinstance(row.get(key), str) and row[key].startswith('https://'):
                public[key] = row[key]
        sounds.append(public)
    return {key: value[key] for key in ('schemaVersion', 'sampleRate', 'channels', 'codec', 'assetGain', 'runtimeGainHint', 'runtimeDurationDefaultSeconds') if key in value} | {'sounds': sounds}


def validate_defaults(value, catalog):
    if value.get('schema') != 1 or value.get('account') != '' or len(value.get('rules', [])) != 12:
        raise ValueError('The reviewed twelve-row blank-account defaults are required')
    available = {row['id'] for row in catalog['sounds']}
    for rule in [*value['rules'], value.get('like', {}), value.get('follow', {})]:
        if rule.get('action') == 'noise' and rule.get('soundId') and rule['soundId'] not in available:
            raise ValueError('A default mapped sound is not bundled: ' + rule['soundId'])
    if not {'original03', 'original04'}.issubset(available):
        raise ValueError('Selected Mixkit originals 03/04 are required; never extract native audio')


def wave_check(file):
    with wave.open(str(checked(file)), 'rb') as clip:
        if clip.getsampwidth() != 2 or clip.getnchannels() not in (1, 2) or clip.getcomptype() != 'NONE' or clip.getnframes() < 1:
            raise ValueError('Selected PCM16 WAV required')


def build(*, game, output, steam, runtime, image_runtime, licenses, version='0.1.1',
          mod_dll=None, project=PROJECT, policy=POLICY):
    game, output, steam, runtime, image_runtime, licenses, project = map(checked, (game, output, steam, runtime, image_runtime, licenses, project))
    if not re.fullmatch(r'\d+\.\d+\.\d+', version):
        raise ValueError('Invalid package version')
    archive = output.with_name('TikMnG-Korku-Seansi-Mod-' + version + '.zip')
    if output.exists() or archive.exists():
        raise ValueError('Use a new output directory/archive; reviewed packages are never replaced')
    for source in (game, steam, runtime, image_runtime, licenses, project):
        if source == output or output.is_relative_to(source) or source.is_relative_to(output):
            raise ValueError('Package output must be separate from all sources')
    for name, expected in policy['pins'].items():
        if digest(steam / name) != expected or digest(game / name) != expected:
            raise ValueError('Unsupported native demo pin: ' + name)
    patch = policy['windowPatch']
    native_window = (steam / patch['path']).read_bytes()
    if hashlib.sha256(native_window).hexdigest() != patch['originalSha256'] or native_window[patch['offset']] != patch['before']:
        raise ValueError('Unsupported original Unity window settings')
    patched = bytearray(native_window)
    patched[patch['offset']] = patch['after']
    if hashlib.sha256(patched).hexdigest() != patch['patchedSha256']:
        raise ValueError('Window patch proof mismatch')
    public = sanitized_catalog(load(project / 'assets/sounds/catalog.json'))
    validate_defaults(load(project / 'assets/default-actions-v1.json'), public)
    required_notices = ['BepInEx-LICENSE.txt', 'Doorstop-LICENSE.txt', 'THIRD-PARTY-NOTICES.txt']
    for name in required_notices:
        if not checked(licenses / name).is_file() or (licenses / name).stat().st_size < 1:
            raise ValueError('Required redistribution notice missing: ' + name)
    output.mkdir(parents=True)

    def copy(source, name):
        if not support_allowed(name, policy):
            raise ValueError('Not in the support whitelist: ' + name)
        source = checked(source)
        if not source.is_file():
            raise ValueError('Required support input missing: ' + str(source))
        target = checked(output / name)
        target.parent.mkdir(parents=True, exist_ok=True)
        if target.exists():
            raise ValueError('Duplicate package destination: ' + name)
        shutil.copyfile(source, target)

    def write(value, name):
        if not support_allowed(name, policy):
            raise ValueError('Not in the support whitelist: ' + name)
        target = checked(output / name)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')

    for name in ('winhttp.dll', 'doorstop_config.ini'):
        copy(runtime / name, 'support/' + name)
    for name in policy['runtimeCore']:
        copy(runtime / 'BepInEx/core' / name, 'support/BepInEx/core/' + name)
    # Fixed late native UI entry point; never copy a user's BepInEx config.
    config = output / 'support/BepInEx/config/BepInEx.cfg'
    config.parent.mkdir(parents=True)
    config.write_text('[Preloader.Entrypoint]\nAssembly = LastCall.dll\nType = MainMenu\nMethod = Start\n', encoding='utf-8')
    plugin_source = game / 'BepInEx/plugins/TikMnGMarket'
    copy(mod_dll or plugin_source / 'TikMnG.Market.dll', PLUGIN + 'TikMnG.Market.dll')
    copy(plugin_source / 'TikMnG.SoundFilePicker.exe', PLUGIN + 'TikMnG.SoundFilePicker.exe')
    for name in ('menu-logo.png', 'gift-guide.png', 'default-actions-v1.json'):
        copy(project / 'assets' / name, ASSETS + name)
    write(public, ASSETS + 'sounds/catalog.json')
    for row in public['sounds']:
        source = project / 'assets/sounds' / row['file']
        wave_check(source)
        if digest(source) != row['assetSha256']:
            raise ValueError('Selected sound hash mismatch: ' + row['id'])
        copy(source, ASSETS + 'sounds/' + row['file'])
    copy(game / 'TikMnGAssets/gifts.json', 'support/TikMnGAssets/gifts.json')
    copy(project / 'assets/korku-seansi-menu-v1.png', 'support/TikMnGAssets/korku-seansi-menu-v1.png')
    for image in sorted((game / 'TikMnGAssets/gifts').iterdir()):
        copy(image, 'support/TikMnGAssets/gifts/' + image.name)
        copy(image, ASSETS + 'gifts/' + image.name)
    copy(project / 'distribution/owner.cjs', LAUNCHER + 'owner.cjs')
    for name in policy['bridge']:
        copy(project / 'bridge' / name, LAUNCHER + 'bridge/' + name)
    for package in policy['imagePackages']:
        source = image_runtime / 'node_modules' / package
        if not (source / 'package.json').is_file():
            raise ValueError('Image runtime package missing: ' + package)
        for file in sorted(source.rglob('*')):
            checked(file)
            if file.is_file():
                copy(file, LAUNCHER + 'bridge/image-runtime/node_modules/' + package + '/' + file.relative_to(source).as_posix())
    for channel in ('story-voice', 'announcer-voice'):
        folder = project / 'assets/initial-data' / channel
        selection = load(folder / 'selected.json')
        clips = selection.get('clips')
        if selection.get('schemaVersion') != 1 or not isinstance(clips, dict) or not 1 <= len(clips) <= 64:
            raise ValueError('Selected voice manifest required')
        copy(folder / 'selected.json', 'support/initial-data/' + channel + '/selected.json')
        for name in sorted(set(clips.values())):
            if not isinstance(name, str) or not re.fullmatch('[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}\\.wav', name):
                raise ValueError('Unsafe selected voice filename')
            wave_check(folder / name)
            copy(folder / name, 'support/initial-data/' + channel + '/' + name)
    for file in sorted(licenses.iterdir()):
        if file.is_file():
            copy(file, 'licenses/' + file.name)
    sources = [project / 'distribution/owner.cjs', project / 'assets/default-actions-v1.json'] + [project / 'bridge' / n for n in policy['bridge']]
    write({'schemaVersion': 1, 'originalSteamFilesIncluded': False, 'nativeAudioExtracted': False,
           'sourceHashes': {p.relative_to(project).as_posix(): digest(p) for p in sources},
           'sounds': public['sounds'], 'windowPatch': patch}, 'provenance/support-sources.json')
    (output / 'README.md').write_text(
        '# TikMnG Korku Seansı ' + version + '\n\nSteam Last Call Market Demo (5603940, build '
        + policy['steamBuildId'] + ') must be installed. https://store.steampowered.com/app/5603940/\n\n'
        'This support package contains no original Steam game files. Launcher verifies the installed demo and '
        'creates a separate local game copy. Steam files stay unchanged. B opens LIVE/actions in game. '
        'Existing TikMnG/LastCallMarket/v1 settings, progress, selected voices and receipts are preserved.\n', encoding='utf-8')

    def record(file, name):
        return {'path': name, 'bytes': file.stat().st_size, 'sha256': digest(file)}

    files = [record(p, p.relative_to(output).as_posix()) for p in sorted(output.rglob('*')) if p.is_file()]
    if any(not support_allowed(row['path'], policy) for row in files):
        raise ValueError('Unexpected file in package output')
    base = []
    for file in sorted(steam.rglob('*')):
        checked(file)
        if not file.is_file():
            continue
        name = file.relative_to(steam).as_posix()
        if not base_allowed(name, policy):
            raise ValueError('Unexpected original demo file; review whitelist: ' + name)
        base.append(record(file, name))  # Hash descriptors only; NEVER copy.
    # The trusted catalog's archive hash authenticates this declaration. The
    # Launcher must still bind it to both indices and hash the actual local demo.
    # This is static compatibility evidence, not a claim of new gameplay/LIVE QA.
    native_proof = {'schemaVersion': 1, 'verified': True, 'steamBuildId': policy['steamBuildId'],
                    'nativeHashes': policy['pins'], 'windowPatch': patch,
                    'modSha256': digest(output / (PLUGIN + 'TikMnG.Market.dll')),
                    'evidence': 'Reviewed distribution/market-policy.json; exact native pins and one-byte window transformation; runtime QA reported separately'}
    manifest = {'schemaVersion': 1, 'type': policy['type'], 'platform': 'win32-x64', 'version': version,
                'steam': {'appId': policy['appId'], 'buildId': policy['steamBuildId']},
                'files': files, 'baseFiles': base, 'windowPatch': patch, 'nativeCompatibility': native_proof}
    (output / 'manifest.json').write_text(json.dumps(manifest, separators=(',', ':'), ensure_ascii=False), encoding='utf-8')
    with zipfile.ZipFile(archive, 'x', zipfile.ZIP_DEFLATED, compresslevel=6) as container:
        for file in sorted(output.rglob('*')):
            if file.is_file():
                container.write(file, file.relative_to(output).as_posix())
    with zipfile.ZipFile(archive) as container:
        if container.testzip() is not None or any(n != 'manifest.json' and not support_allowed(n, policy) for n in container.namelist()):
            raise ValueError('Archive integrity/whitelist failed')
    return {'archive': str(archive), 'bytes': archive.stat().st_size, 'sha256': digest(archive),
            'supportFiles': len(files), 'localBaseFiles': len(base), 'steamBinariesShipped': False}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--game', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--steam', type=Path, default=Path('D:/SteamLibrary/steamapps/common/Last Call Market Demo'))
    parser.add_argument('--runtime', type=Path, default=WORKSPACE / 'tools/market-runtime/bepinex-5.4.23.6')
    parser.add_argument('--image-runtime', type=Path, default=WORKSPACE / 'outputs/last-call-market-preview-0.1.0/bridge/image-runtime')
    parser.add_argument('--licenses', type=Path, required=True)
    parser.add_argument('--mod-dll', type=Path)
    parser.add_argument('--version', default='0.1.1')
    args = parser.parse_args()
    if not checked(args.output).is_relative_to(WORKSPACE / 'outputs'):
        parser.error('Output must be inside the workspace outputs directory')
    print(json.dumps(build(**vars(args))))


if __name__ == '__main__':
    main()
