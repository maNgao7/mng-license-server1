"""Adapt the user's two selected Mixkit recordings; --check never writes.

Original recordings remain in private local outputs, outside the game project.
The selected character is retained; only trim, small pitch/body changes and a
quiet missile air tail are used. No network, speech or new dependencies.
"""
import argparse
from fractions import Fraction
import hashlib
import io
import json
from pathlib import Path
import shutil
import subprocess
import wave

import numpy as np
from scipy.signal import butter, resample_poly, sosfilt

PROJECT = Path(__file__).resolve().parents[1]
WORKSPACE = PROJECT.parents[1]
OUTPUT = WORKSPACE / 'outputs/yukari-bak-secilen-sesler-20261130'
SOURCE = OUTPUT / 'source'
AUDIO = PROJECT / 'mod/art/audio'
RECORD = PROJECT / 'mod/art/SELECTED-AUDIO-SOURCES.json'
RATE = 44100
REVISION = 'user-selected-mixkit-2356-2364-v1'
INPUTS = ['mixkit-dry-pop-up-notification-alert-2356.wav', 'mixkit-hard-pop-click-2364.wav']
PROFILES = [('light', 1.0, -11.5), ('serial', 1.13, -12.0),
            ('carbine', .94, -11.0), ('heavy', .82, -10.8),
            ('rapid', 1.74, -12.5), ('orb', .96, -11.5)]


def sha(data):
    return hashlib.sha256(data).hexdigest()


def decode(path):
    result = subprocess.run([shutil.which('ffmpeg'), '-v', 'error', '-i', str(path),
                             '-f', 'f32le', '-ac', '1', '-ar', str(RATE), '-'],
                            capture_output=True, check=True)
    return np.frombuffer(result.stdout, dtype='<f4').astype(np.float64)


def pitch(data, speed):
    ratio = Fraction(speed).limit_denominator(1000)
    return resample_poly(data, ratio.denominator, ratio.numerator)


def fade(data, attack=.00035, release=.006):
    data = data.copy()
    start, end = max(2, int(RATE * attack)), min(len(data) // 2, int(RATE * release))
    data[:start] *= np.sin(np.linspace(0, np.pi / 2, start)) ** 2
    data[-end:] *= np.cos(np.linspace(0, np.pi / 2, end)) ** 2
    return data


def finish(data, peak):
    data = sosfilt(butter(2, 35, 'highpass', fs=RATE, output='sos'), data)
    data = fade(data)
    data *= 10 ** (peak / 20) / max(1e-12, np.max(np.abs(data)))
    samples = np.round(data * 32767).astype('<i2')
    result = io.BytesIO()
    with wave.open(result, 'wb') as handle:
        handle.setnchannels(1)
        handle.setsampwidth(2)
        handle.setframerate(RATE)
        handle.writeframes(samples.tobytes())
    return result.getvalue(), samples.astype(np.float64) / 32768


def metrics(data):
    peak = float(np.max(np.abs(data)))
    active = np.flatnonzero(np.abs(data) >= peak * .10)
    return dict(durationMs=round(len(data) / RATE * 1000, 3),
                peakDbfs=round(20 * np.log10(peak + 1e-15), 3),
                rmsDbfs=round(20 * np.log10(np.sqrt(np.mean(data * data)) + 1e-15), 3),
                dc=float(np.mean(data)),
                onset10PercentMs=round(float(active[0]) / RATE * 1000, 3),
                clippedSamples=int(np.sum(np.abs(data) >= .9999)))


def build(inputs):
    # Isolate the first short notification attack; the second "up" pulse is
    # deliberately excluded so one trigger is never heard as two shots.
    raw = inputs[0][:int(.112 * RATE)]
    moving = np.convolve(raw * raw, np.ones(30) / 30, mode='same')
    start = max(0, int(np.flatnonzero(moving > moving.max() * .035)[0]) - 22)
    shot = fade(raw[start:])
    shot /= max(1e-12, np.max(np.abs(shot)))
    # Keep the supplied hard pop itself, trimming its long near-silent tail.
    pop = inputs[1][:int(.112 * RATE)]
    onset = max(0, int(np.flatnonzero(np.abs(pop) >= np.max(np.abs(pop)) * .10)[0]) - 22)
    pop = fade(pop[onset:])
    pop /= max(1e-12, np.max(np.abs(pop)))
    built = {}
    for name, speed, level in PROFILES:
        data = pitch(shot, speed)
        if name == 'rapid':
            data = fade(data[:int(.048 * RATE)], release=.005)
        if name == 'heavy':
            body = sosfilt(butter(2, 1200, 'lowpass', fs=RATE, output='sos'), data)
            data = data * .88 + body * .12
        if name == 'orb':
            air_len = int(.36 * RATE)
            rng = np.random.default_rng(23562364)
            air = sosfilt(butter(2, [280, 1700], 'bandpass', fs=RATE, output='sos'), rng.normal(size=air_len))
            air /= np.max(np.abs(air))
            t = np.arange(air_len) / RATE
            air *= (1 - np.exp(-t / .009)) * np.exp(-t / .095) * .19
            combined = air.copy()
            combined[:len(data)] += data
            data = combined
        built['shot-' + name + '.wav'] = finish(data, level)
    built['balloon-burst.wav'] = finish(pop, -10.5)
    body = pitch(pop, .90)
    body = sosfilt(butter(2, 3000, 'lowpass', fs=RATE, output='sos'), body)
    built['rocket-explosion.wav'] = finish(body, -13.0)
    return built


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    parser.add_argument('--audition', type=Path)
    args = parser.parse_args()
    if args.check and args.audition:
        parser.error('--check is read-only; do not combine it with --audition')
    if not args.check:
        SOURCE.mkdir(parents=True, exist_ok=True)
        (SOURCE / '.gdignore').touch()
        for name in INPUTS:
            if not (SOURCE / name).exists():
                shutil.copy2(Path('C:/Users/User/Downloads') / name, SOURCE / name)
        old_record = PROJECT / 'mod/art/WEAPON-SOUND-SOURCES.json'
        if not (SOURCE / 'previous-weapon-sources.json').exists():
            shutil.copy2(old_record, SOURCE / 'previous-weapon-sources.json')
    inputs = [decode(SOURCE / name) for name in INPUTS]
    built = build(inputs)
    sources = [dict(file=name, sha256=sha((SOURCE / name).read_bytes()),
                    role='weapon-launch' if index == 0 else 'balloon-pop') for index, name in enumerate(INPUTS)]
    assets = []
    for name, (encoded, data) in built.items():
        values = metrics(data)
        assert values['clippedSamples'] == 0 and abs(values['dc']) < .002
        assert values['onset10PercentMs'] <= 4.0, (name, values)
        assert values['durationMs'] < (600 if name == 'shot-orb.wav' else 170)
        asset = dict(file='mod/art/audio/' + name, sha256=sha(encoded), **values)
        if args.check:
            assert (AUDIO / name).read_bytes() == encoded, 'Stale asset: ' + name
        else:
            (AUDIO / name).write_bytes(encoded)
        assets.append(asset)
    record = dict(schemaVersion=1, designRevision=REVISION, generator='tools/adapt-selected-mixkit-audio.py',
                  generatorSha256=sha(Path(__file__).read_bytes()), license='Mixkit Sound Effects Free License',
                  licenseUrl='https://mixkit.co/license/modal/sfxFree/',
                  licenseNotice='mod/art/licenses/MIXKIT-SELECTED-SFX.txt',
                  sourceLocation='private local outputs/yukari-bak-secilen-sesler-20261130/source; not packaged',
                  rawSourceRedistribution=False, sources=sources, assets=assets,
                  importEncoding='PCM16, mono, 44100 Hz; no lossy compression',
                  processing='Single first 2356 pulse for six weapon variants; subtle filtered air only on missile launch. Supplied 2364 hard-pop transient retained without its long silent tail.',
                  subjectiveListeningVerified=False)
    if args.check:
        saved = json.loads(RECORD.read_text(encoding='utf-8'))
        assert saved == record, 'Stale selected sound provenance'
        assert json.loads((PROJECT / 'mod/art/WEAPON-SOUND-SOURCES.json').read_text(encoding='utf-8')) == record
    else:
        for target in [RECORD, PROJECT / 'mod/art/WEAPON-SOUND-SOURCES.json', OUTPUT / 'selected-audio-report.json']:
            target.write_text(json.dumps(record, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        for name, asset in [('01-silah.wav', 'shot-light.wav'), ('02-balon.wav', 'balloon-burst.wav'), ('03-fuze.wav', 'shot-orb.wav')]:
            encoded, data = built[asset]
            reel = np.zeros(int(1.2 * RATE))
            start = int(.10 * RATE)
            reel[start:start+len(data)] += data
            wav, _ = finish(reel, metrics(data)['peakDbfs'])
            (OUTPUT / name).write_bytes(wav)
        if args.audition:
            reel = np.zeros(int(8 * RATE))
            for index, name in enumerate(built):
                data = built[name][1]
                start = int((index + .1) * RATE)
                reel[start:start + len(data)] += data
            wav, _ = finish(reel, -10.5)
            args.audition.parent.mkdir(parents=True, exist_ok=True)
            args.audition.write_bytes(wav)
    print(json.dumps(dict(passed=True, readOnly=args.check, assets=assets), ensure_ascii=False))


if __name__ == '__main__':
    main()
