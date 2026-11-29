"""Apply the compact native jab/cross options without replacing animation data."""
from pathlib import Path
import json
import os
import zipfile


def patch_values(straights, styles, policy):
    if policy.get('schemaVersion') != 1 or policy.get('useLoadup') is not False:
        raise ValueError('Unsupported native punch policy')
    straights['use_loadup'] = policy['useLoadup']
    straights['extra_turn'] = policy['extraTurn']
    for style in styles['styles']:
        for punch in ('jab', 'cross'):
            style[punch]['base_style']['hips'].update(policy['hips'])


def apply(properties, policy_file):
    properties = Path(properties)
    policy = json.loads(Path(policy_file).read_text(encoding='utf-8-sig'))
    names = ('straight_punches.json', 'basestyles.json')
    with zipfile.ZipFile(properties / 'game_6.0_1795342549.zip') as archive:
        for name in names:
            if not (properties / name).exists():
                (properties / name).write_bytes(archive.read(name))
    values = [json.loads((properties / name).read_text(encoding='utf-8-sig')) for name in names]
    patch_values(*values, policy)
    for name, value in zip(names, values):
        (properties / name).write_text(json.dumps(value, indent=2), encoding='utf-8')
    archive = properties / 'game_6.0_1795342549.zip'
    temporary = archive.with_suffix('.punch.tmp.zip')
    with zipfile.ZipFile(archive) as source, zipfile.ZipFile(temporary, 'w', zipfile.ZIP_DEFLATED) as target:
        for info in source.infolist():
            target.writestr(info, (properties / info.filename).read_bytes() if info.filename in names else source.read(info.filename))
    os.replace(temporary, archive)


def verify(properties, policy_file):
    properties = Path(properties)
    policy = json.loads(Path(policy_file).read_text(encoding='utf-8-sig'))
    with zipfile.ZipFile(properties / 'game_6.0_1795342549.zip') as archive:
        for name in ('straight_punches.json', 'basestyles.json'):
            actual = (properties / name).read_bytes()
            if archive.read(name) != actual:
                raise ValueError('Cached native configuration differs: ' + name)
    straights = json.loads((properties / 'straight_punches.json').read_text(encoding='utf-8-sig'))
    styles = json.loads((properties / 'basestyles.json').read_text(encoding='utf-8-sig'))
    if straights['use_loadup'] != policy['useLoadup'] or straights['extra_turn'] != policy['extraTurn']:
        raise ValueError('Native straight-punch policy differs')
    for style in styles['styles']:
        for punch in ('jab', 'cross'):
            if any(style[punch]['base_style']['hips'].get(key) != value for key, value in policy['hips'].items()):
                raise ValueError('Native style punch policy differs')
    return True
