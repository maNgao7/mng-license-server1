"""Six playful toy-marble plops from CC0 contact and damped rubber suction.

Writes only six shot-*.wav and WEAPON-SOUND-SOURCES.json. Optional --audition PATH
writes a short six-tier WAV and cue/hash JSON outside the project. --check is read-only, including
an exact in-memory rebuild. No Godot/import, network, speech or new dependencies.
"""
import argparse
from datetime import datetime, timezone
import hashlib
import io
import json
from pathlib import Path
import re
import shutil
import subprocess
import sys
import wave

import numpy as np
import scipy
from scipy.signal import butter, resample_poly, sosfilt

PROJECT = Path(__file__).resolve().parents[1]
RECORD = PROJECT / "mod/art/WEAPON-SOUND-SOURCES.json"
AUDIO = PROJECT / "mod/art/audio"
RATE = 44100
REVISION = "toy-suction-plop-six-tiers-v4"
FFMPEG, FFPROBE = shutil.which("ffmpeg"), shutil.which("ffprobe")
SOURCE_ID = "kenney-fps-movement-cc0"
SOURCE_HASHES = {
    "land.ogg": "145a1c17125dc4d344ac135bc5073e35ea12e19700ca30ee6e1e477010b4dca0",
    "walking.ogg": "51d44e4ce2e06607f7be1bb7fe60d7630c78fdbcd608e7c65d5a8910cc88680c",
}
# Body-led toy mechanisms, not noise-led reports. Runtime pitch/gain stays.
PROFILES = (
    dict(file="shot-light.wav", seed=291101, duration=.068, peak=-13.5,
         attack=.0028, decay=.011, suction=(640, 245), glide=.006,
         air=(220, 1000), air_gain=.045, contact_gain=.12, scuff_gain=.055,
         contact_speed=1.55, scuff_speed=2.7, close=.010, lowpass=1750,
         plastic=(1050, 580), plastic_gain=.14,
         intent="Small rubber plop: rounded suction cup and a cushioned plastic seat"),
    dict(file="shot-serial.wav", seed=291102, duration=.052, peak=-14.0,
         attack=.0020, decay=.008, suction=(790, 330), glide=.0045,
         air=(290, 1150), air_gain=.040, contact_gain=.10, scuff_gain=.070,
         contact_speed=1.9, scuff_speed=3.1, close=.007, lowpass=1850,
         plastic=(1220, 670), plastic_gain=.18,
         intent="Quick playful pip-plop: small plastic latch, higher rubber suction"),
    dict(file="shot-carbine.wav", seed=291103, duration=.076, peak=-13.5,
         attack=.0032, decay=.013, suction=(535, 195), glide=.008,
         air=(200, 950), air_gain=.050, contact_gain=.14, scuff_gain=.060,
         contact_speed=1.35, scuff_speed=2.5, close=.014, lowpass=1600,
         plastic=(920, 440), plastic_gain=.12,
         intent="Hollow toy pof: wider rubber barrel and a soft mechanical return"),
    dict(file="shot-heavy.wav", seed=291104, duration=.124, peak=-12.8,
         attack=.0040, decay=.019, suction=(440, 130), glide=.011,
         air=(170, 880), air_gain=.055, contact_gain=.17, scuff_gain=.065,
         contact_speed=1.05, scuff_speed=1.9, close=.022, lowpass=1450,
         plastic=(800, 370), plastic_gain=.13,
         intent="Big cushioned po-plop: double rubber flex, broad soft toy piston"),
    dict(file="shot-rapid.wav", seed=291105, duration=.038, peak=-15.0,
         attack=.0020, decay=.0055, suction=(700, 295), glide=.0038,
         air=(240, 950), air_gain=.030, contact_gain=.085, scuff_gain=.035,
         contact_speed=2.1, scuff_speed=3.6, close=.006, lowpass=1550,
         plastic=(1070, 540), plastic_gain=.10,
         intent="Tiny dry plup: damped toy ratchet, no ring across 55 ms retriggers"),
    dict(file="shot-orb.wav", seed=291106, duration=.196, peak=-13.0,
         attack=.0060, decay=.029, suction=(510, 115), glide=.021,
         air=(160, 1000), air_gain=.050, contact_gain=.15, scuff_gain=.055,
         contact_speed=.95, scuff_speed=1.55, close=.030, lowpass=1500,
         plastic=(890, 400), plastic_gain=.12,
         intent="Large bouncy suction plonk: slow rubber release and rounded toy latch; launch only"),
)
NAMES = tuple(p["file"] for p in PROFILES)


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def db(value):
    return round(float(20 * np.log10(max(float(value), 1e-12))), 6)


def rms(x):
    return float(np.sqrt(np.mean(x * x))) if len(x) else 0.0


def band(x, low, high):
    return sosfilt(butter(3, [low, high], btype="bandpass", fs=RATE, output="sos"), x)


def unit(x):
    return x / max(rms(x), 1e-12)


def noise(rng, count, low, high):
    return unit(band(rng.standard_normal(count + 2048), low, high)[2048:])


def envelope(t, attack, decay, hold=0, delay=0):
    u = np.maximum(0, t - delay)
    rise = np.sin(np.minimum(u / attack, 1) * np.pi / 2) ** 2
    release = np.maximum(0, u - attack - hold)
    return rise * np.exp(-(release / decay) ** 1.5) * (t >= delay)


def edges(x, attack=.0015, release=.008):
    x = x.copy()
    a, b = [min(len(x), max(2, round(d * RATE))) for d in (attack, release)]
    x[:a] *= np.sin(np.linspace(0, np.pi / 2, a)) ** 2
    x[-b:] *= np.sin(np.linspace(np.pi / 2, 0, b)) ** 2
    x[0] = x[-1] = 0.0
    return x


def pcm16(x):
    require(np.all(np.isfinite(x)) and np.max(np.abs(x)) < .99, "Unsafe PCM encode")
    data = io.BytesIO()
    with wave.open(data, "wb") as stream:
        stream.setparams((1, 2, RATE, 0, "NONE", "not compressed"))
        stream.writeframes(np.rint(x * 32768).astype("<i2").tobytes())
    return data.getvalue()


def decode(data):
    with wave.open(io.BytesIO(data)) as stream:
        require((stream.getnchannels(), stream.getsampwidth(), stream.getframerate()) == (1, 2, RATE),
                "Expected mono 44.1 kHz PCM16")
        return np.frombuffer(stream.readframes(stream.getnframes()), "<i2").astype(float) / 32768


def source_inputs():
    evidence = PROJECT / "README.md"
    require("sound effects) are [CC0 licensed]" in evidence.read_text(encoding="utf-8"), "Kenney CC0 evidence missing")
    origin = json.loads((PROJECT / "SOURCE-RECORD.json").read_text(encoding="utf-8"))
    require(origin["commit"] == "185fd2326d74a5cf858cffc616f87cf9696f9cc0" and origin["assetLicense"] == "CC0",
            "Unexpected Kenney provenance")
    inputs = {}
    for name, expected in SOURCE_HASHES.items():
        path = PROJECT / "sounds" / name
        require(sha(path.read_bytes()) == expected, f"CC0 source hash changed: {name}")
        result = subprocess.run([FFMPEG, "-v", "error", "-i", str(path), "-ar", str(RATE),
            "-ac", "1", "-f", "f32le", "pipe:1"], capture_output=True, check=True)
        inputs[name] = np.frombuffer(result.stdout, "<f4").astype(float)
    source = dict(title="Kenney Starter Kit FPS movement SFX: land and walking",
        author="Kenney / Starter Kit FPS asset pack", license="CC0-1.0",
        licenseUrl="https://creativecommons.org/publicdomain/zero/1.0/",
        repository=origin["url"], commit=origin["commit"],
        licenseEvidenceFile="README.md", licenseEvidenceSha256=sha(evidence.read_bytes()),
        provenanceFile="SOURCE-RECORD.json", provenanceSha256=sha((PROJECT / "SOURCE-RECORD.json").read_bytes()),
        inputs=[dict(path=f"sounds/{name}", sha256=h) for name, h in SOURCE_HASHES.items()],
        selection="land: 1.5-35.5 ms cushioned seat; walking: 3605-3675 ms soft latch; low-band filtered, faded and retimed per tier",
        limitation="Pack identifies these as CC0 sound effects; no claim of an unprocessed physical microphone recording.",
        gunAirsoftBalloonOrWeaponSwitchLayersUsed=False, newDownloads=False)
    return inputs, source


def foley(inputs, name, start, end, speed, low, high):
    x = inputs[name][round(start * RATE):round(end * RATE)]
    x = resample_poly(x, 1000, round(speed * 1000))
    return unit(edges(band(x, low, high), attack=.0022, release=.006))


def place(x, fragment, offset, gain):
    at = round(offset * RATE)
    count = min(len(fragment), len(x) - at)
    x[at:at + count] += gain * fragment[:count]


def suction(t, frequencies, glide, attack, decay, delay=0):
    # A continually falling cavity pitch, fully damped within this event. This
    # is a rubber-cup flex, not a sustained pitched note, comb, spring or reverb.
    u = np.maximum(0, t - delay)
    start, end = frequencies
    phase = 2 * np.pi * (end * u + (start - end) * glide * (-np.expm1(-u / glide)))
    return np.sin(phase) * envelope(t, attack, decay, delay=delay)


def launch(p, inputs):
    rng = np.random.default_rng(p["seed"])
    t = np.arange(round(p["duration"] * RATE)) / RATE
    air_env = envelope(t, p["attack"], min(p["decay"], .012))
    layers = {
        "rubberSuctionBody": suction(t, p["suction"], p["glide"], p["attack"], p["decay"]),
        "dampedPlasticSeat": p["plastic_gain"] * suction(t, p["plastic"], .0025, .0018, .0035, .002),
        "quietValveAir": p["air_gain"] * noise(rng, len(t), *p["air"]) * air_env,
        "cc0CushionedSeatContact": np.zeros(len(t)),
        "cc0SoftLatchClosure": np.zeros(len(t)),
    }
    contact = foley(inputs, "land.ogg", .0015, .0355, p["contact_speed"], 160, 1150)
    brush = foley(inputs, "walking.ogg", 3.605, 3.675, p["scuff_speed"], 230, 1200)
    place(layers["cc0CushionedSeatContact"], contact, .001, p["contact_gain"])
    place(layers["cc0SoftLatchClosure"], brush, p["close"], p["scuff_gain"])
    if p["file"] == "shot-heavy.wav":
        layers["secondRubberFlex"] = .28 * suction(t, (350, 125), .008, .003, .012, .014)
    if p["file"] == "shot-orb.wav":
        layers["softRubberRecoil"] = .18 * suction(t, (310, 135), .012, .004, .014, .035)
    fade = .030 if p["file"] == "shot-orb.wav" else min(.020, p["duration"] * .30)
    layers = {key: edges(value, release=fade) for key, value in layers.items()}
    energies = {key: float(np.sum(value * value)) for key, value in layers.items()}
    energy_total = sum(energies.values())
    x = sum(layers.values())
    x = sosfilt(butter(2, 80, btype="highpass", fs=RATE, output="sos"), x)
    x = sosfilt(butter(4, p["lowpass"], fs=RATE, output="sos"), x)
    x = edges(x, release=fade)
    correction = np.hanning(len(x))
    x -= correction * np.sum(x) / np.sum(correction)
    x *= 10 ** (p["peak"] / 20) / max(np.max(np.abs(x)), 1e-12)
    x[0] = x[-1] = 0.0
    design = {**p, "air": list(p["air"]), "suction": list(p["suction"]), "plastic": list(p["plastic"]),
        "envelope": "sine-squared rise; exp(-(release/decay)^1.5); independently faded closure",
        "source": SOURCE_ID, "sourceSlicesSeconds": {"sounds/land.ogg": [.0015, .0355], "sounds/walking.ogg": [3.605, 3.675]},
        "isolatedLayerEnergySharePercent": {k: round(100 * v / energy_total, 4) for k, v in energies.items()},
        "layerEnergyNote": "Pre-master isolated energies; correlated cross terms are not attributed.",
        "sourceFiltersHz": {"contact": [160, 1150], "closure": [230, 1200]},
        "highpassHz": 80, "endFadeSeconds": fade,
        "synthesis": "Analytically integrated exponential downward chirps; independently damped rubber cavity and plastic latch; quiet band-limited air",
        "noSustainedToneRingingDistortionReverb": True, "impactIncluded": False}
    return pcm16(x), design


def metrics(x):
    energy = np.abs(np.fft.rfft(x)) ** 2
    frequencies = np.fft.rfftfreq(len(x), 1 / RATE)
    total = max(float(energy.sum()), 1e-20)
    shares = {f"{a}-{b:g}Hz": round(100 * float(energy[(frequencies >= a) & (frequencies < b)].sum()) / total, 6)
              for a, b in ((0, 150), (150, 500), (500, 2000), (2000, 4000), (4000, RATE / 2 + 1))}
    cumulative = np.cumsum(x * x)
    return dict(frames=len(x), durationSeconds=round(len(x) / RATE, 9),
        samplePeakDbfs=db(np.max(np.abs(x))), peak8xEstimateDbfs=db(np.max(np.abs(resample_poly(x, 8, 1)))),
        rmsDbfs=db(rms(x)), dcOffset=round(float(np.mean(x)), 12),
        fullScaleClippedSamples=int(np.count_nonzero(np.abs(x) >= 32767 / 32768)),
        firstSample=int(round(x[0] * 32768)), lastSample=int(round(x[-1] * 32768)),
        maxAdjacentStep=round(float(np.max(np.abs(np.diff(x)))), 8),
        tail10msRmsDbfs=db(rms(x[-round(.010 * RATE):])),
        energy99PercentTimeMs=round(float(np.searchsorted(cumulative, cumulative[-1] * .99) / RATE * 1000), 3),
        energyAfter35msPercent=round(100 * float(np.sum(x[round(.035 * RATE):] ** 2)) / max(float(cumulative[-1]), 1e-20), 6),
        energyAfter55msPercent=round(100 * float(np.sum(x[round(.055 * RATE):] ** 2)) / max(float(cumulative[-1]), 1e-20), 6),
        spectralCentroidHz=round(float(np.sum(frequencies * energy) / total), 3), spectralEnergyPercent=shares)


def ffmpeg_peak(x):
    result = subprocess.run([FFMPEG, "-hide_banner", "-nostats", "-f", "f32le", "-ar", str(RATE), "-ac", "1",
        "-i", "pipe:0", "-af", "ebur128=peak=true", "-f", "null", "-"],
        input=np.asarray(x, dtype="<f4").tobytes(), capture_output=True, check=True)
    peaks = re.findall(r"Peak:\s+(-?[\d.]+) dBFS", result.stderr.decode(errors="replace"))
    require(peaks, "FFmpeg true-peak summary missing")
    return float(peaks[-1])


def file_check(path, profile):
    data = path.read_bytes()
    x = decode(data)
    result = subprocess.run([FFMPEG, "-v", "error", "-i", str(path), "-f", "null", "-"], capture_output=True, check=True)
    probe = subprocess.run([FFPROBE, "-v", "error", "-show_entries", "stream=codec_name,sample_rate,channels,bits_per_sample,duration",
        "-of", "json", str(path)], capture_output=True, check=True)
    p = json.loads(probe.stdout)["streams"][0]
    require((p["codec_name"], int(p["sample_rate"]), p["channels"], p["bits_per_sample"]) == ("pcm_s16le", RATE, 1, 16), "FFprobe format mismatch")
    v = dict(codec="pcm_s16le", sampleRateHz=RATE, channels=1, bitsPerSample=16, **metrics(x),
        ffmpegDecodeExitCode=result.returncode, ffprobeDurationSeconds=float(p["duration"]), ffmpegTruePeakDbfs=ffmpeg_peak(x))
    require(len(x) == round(profile["duration"] * RATE), f"Unexpected duration: {path.name}")
    require(v["firstSample"] == v["lastSample"] == 0, f"Endpoint step: {path.name}")
    require(v["fullScaleClippedSamples"] == 0 and v["peak8xEstimateDbfs"] < -6 and v["ffmpegTruePeakDbfs"] < -6,
            f"Peak headroom: {path.name}")
    require(abs(v["samplePeakDbfs"] - profile["peak"]) < .005, f"Wrong mastering gain: {path.name}")
    require(abs(v["dcOffset"]) < 1e-5 and v["tail10msRmsDbfs"] < -65, f"DC/tail: {path.name}")
    require(v["spectralEnergyPercent"]["4000-22051Hz"] < .02 and
            v["spectralEnergyPercent"]["2000-4000Hz"] < .8, f"Harsh top end: {path.name}")
    require(v["spectralCentroidHz"] < 900 and v["maxAdjacentStep"] < .10, f"Hard toy transient: {path.name}")
    if path.name == "shot-rapid.wav":
        require(v["durationSeconds"] <= .040 and v["energyAfter35msPercent"] < .01 and
                v["energy99PercentTimeMs"] < 28 and v["spectralCentroidHz"] < 800,
                "Rapid-fire fatigue/tail regression")
    return x, dict(sha256=sha(data), bytes=len(data), validation=v)


def runtime_arrays():
    player = (PROJECT / "mod/balloon_player.gd").read_text(encoding="utf-8")
    rules = (PROJECT / "mod/flight_state.gd").read_text(encoding="utf-8")
    def array(text, name):
        result = re.search(rf"const {name}\s*:=\s*(\[[^\]]+\])", text)
        require(result is not None, f"Missing runtime constant: {name}")
        return result.group(1)
    names = array(player, "SHOT_STREAMS")
    preloads = dict(re.findall(r'const (\w+)\s*:=\s*preload\("res://mod/art/audio/([^\"]+)"\)', player))
    names = re.sub(r'preload\("res://mod/art/audio/([^\"]+)"\)', lambda m: json.dumps(m[1]), names)
    names = re.sub(r'\b[A-Z_]+\b', lambda m: json.dumps(preloads[m[0]]), names)
    mapping = json.loads(names)
    pitches, levels, cooldowns = [json.loads(array(text, name)) for text, name in
        ((player, "SHOT_PITCH"), (player, "SHOT_LEVEL"), (rules, "COOLDOWNS"))]
    require(tuple(mapping) == NAMES and len(set(mapping)) == 6, "Expected six individually voiced launch streams")
    require(cooldowns == [.48, .23, .105, .68, .055, 1.0], "Native cooldowns changed; review validation")
    require(pitches == [1.0, 1.055, .955, .98, 1.07, 1.0] and levels == [0.0, -1.0, -2.8, -.4, -3.6, 0.0],
            "This revision preserves existing shot pitch and gain constants")
    return mapping, pitches, levels, cooldowns


def repeat(sounds, interval, count, pitch=1, level=0, jitter=False):
    rng = np.random.default_rng(550055)
    events = []
    for i in range(count):
        x = sounds[i % len(sounds)]
        rate = pitch * (rng.uniform(.985, 1.015) if jitter else 1)
        voice = np.interp(np.arange(0, len(x), rate), np.arange(len(x)), x) * 10 ** (level / 20)
        events.append((round(i * interval * RATE), voice))
    mix = np.zeros(max(offset + len(x) for offset, x in events))
    for offset, x in events:
        mix[offset:offset + len(x)] += x
    return mix


def mix_check(x):
    v = dict(durationSeconds=round(len(x) / RATE, 6), samplePeakDbfs=db(np.max(np.abs(x))),
        peak8xEstimateDbfs=db(np.max(np.abs(resample_poly(x, 8, 1)))), ffmpegTruePeakDbfs=ffmpeg_peak(x),
        rmsDbfs=db(rms(x)), samplesAtOrAboveFullScale=int(np.count_nonzero(np.abs(x) >= 1)))
    require(v["samplesAtOrAboveFullScale"] == 0 and v["peak8xEstimateDbfs"] < -3 and v["ffmpegTruePeakDbfs"] < -3,
            "Offline mix headroom regression")
    return v


def retrigger(sounds):
    mapping, pitches, levels, cooldowns = runtime_arrays()
    cases = []
    for i, name in enumerate(mapping):
        count = 4 if i == 5 else 8 if i == 3 else 192 if i == 4 else 64
        mix = repeat([sounds[name]], cooldowns[i], count, pitches[i], levels[i], jitter=True)
        cases.append(dict(case=f"tier{i + 1} native", file=name, onsets=count, intervalSeconds=cooldowns[i],
            pitch=pitches[i], pitchJitter=[.985, 1.015], levelDb=levels[i], **mix_check(mix)))
    for label, pitch, level in (("unity 55 ms", 1, 0), ("slowest rotary", pitches[4] * .985, levels[4]),
                                ("fastest rotary", pitches[4] * 1.015, levels[4])):
        mix = repeat([sounds["shot-rapid.wav"]], .055, 192, pitch, level)
        gap = .055 - len(sounds["shot-rapid.wav"]) / RATE / pitch
        require(gap > .010, "Rotary needs at least 10 ms actual silence between clips")
        cases.append(dict(case=label, onsets=192, intervalSeconds=.055, pitch=pitch, levelDb=level,
            minimumSilenceGapMs=round(gap * 1000, 3), **mix_check(mix)))
    rapid = repeat([sounds["shot-rapid.wav"]], .055, 64, pitches[4], levels[4], jitter=True)
    mix = np.pad(rapid, (0, RATE // 2))
    for name, offset in (("shot-heavy.wav", .913), ("shot-orb.wav", 1.071)):
        place(mix, sounds[name], offset, 1)
    cases.append(dict(case="launch overlap at unity before buses/limiter", **mix_check(mix)))
    return dict(method="Offline float addition at rounded onsets; FFmpeg EBU R128 true peaks plus 8x polyphase estimate. Native arrays read from code. Linear interpolation approximates pitch; no limiter/normalisation/bus attenuation.",
        cases=cases, limitation="No engine playback, mute/UI, arbitrary concurrent FX, Godot resampling or subjective approval tested.")


def audition(sounds, destination):
    destination = destination.resolve()
    require(not destination.is_relative_to(PROJECT), "Keep audition outside game/import tree")
    mapping, pitches, levels, cooldowns = runtime_arrays()
    clips, cues = [np.zeros(round(.15 * RATE))], []
    at = .15
    for i, (name, count) in enumerate(zip(mapping, (3, 5, 12, 3, 56, 3))):
        clip = repeat([sounds[name]], cooldowns[i], count, pitches[i], levels[i], jitter=True)
        cues.append(dict(tier=i + 1, file=name, startSeconds=round(at, 4), endSeconds=round(at + len(clip) / RATE, 4),
            shots=count, intervalSeconds=cooldowns[i], pitch=pitches[i], levelDb=levels[i]))
        clips.extend((clip, np.zeros(round(.24 * RATE))))
        at += len(clip) / RATE + .24
    x = np.concatenate(clips)
    data = pcm16(x)
    checked = mix_check(decode(data))
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_bytes(data)
    result = dict(path=str(destination), sha256=sha(data), designRevision=REVISION, cues=cues, **checked,
        productionAssets=[dict(path=f"mod/art/audio/{name}", sha256=sha((AUDIO / name).read_bytes())) for name in NAMES],
        gain="Native SHOT_LEVEL and SHOT_PITCH; pre-bus; no narration, markers, music, limiter or loudness normalisation")
    destination.with_suffix(".json").write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return result


def protected_hashes():
    return {p.name: sha(p.read_bytes()) for p in AUDIO.iterdir() if p.is_file() and p.name not in NAMES}


def summary(record):
    for a in record["assets"]:
        if Path(a["path"]).name in NAMES:
            v = a["validation"]
            print(f"{Path(a['path']).name}: {v['durationSeconds'] * 1000:.0f} ms; peak {v['samplePeakDbfs']:.2f}; "
                  f"8x {v['peak8xEstimateDbfs']:.2f}; FFmpeg TP {v['ffmpegTruePeakDbfs']:.1f} dBFS; "
                  f"centroid {v['spectralCentroidHz']:.0f} Hz; tail {v['tail10msRmsDbfs']:.1f}; clips {v['fullScaleClippedSamples']}")
    cases = record["rapidRetriggerDiagnostic"]["cases"]
    print(f"OFFLINE_MIX_CHECKS {len(cases)}; worst 8x peak {max(v['peak8xEstimateDbfs'] for v in cases):.2f} dBFS; no clipping")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Read-only provenance, exact rebuild, file and native-mix checks")
    parser.add_argument("--audition", type=Path, help="Short six-tier audition outside the project")
    args = parser.parse_args()
    require(not (args.check and args.audition), "--check must not write an audition")
    require(FFMPEG and FFPROBE, "Installed FFmpeg/FFprobe must be on PATH")
    protected = protected_hashes()
    record = json.loads(RECORD.read_text(encoding="utf-8"))
    inputs, source = source_inputs()
    runtime_arrays()
    built = {p["file"]: launch(p, inputs) for p in PROFILES}
    require(len({sha(data) for data, _ in built.values()}) == 6, "Launch variants must differ")
    for name, (_, design) in built.items():
        shares = design["isolatedLayerEnergySharePercent"]
        require(shares["rubberSuctionBody"] > 65 and shares["quietValveAir"] < 2,
                f"Toy suction must lead; avoid noise-led hiss: {name}")
        require(shares["cc0CushionedSeatContact"] + shares["cc0SoftLatchClosure"] > .5,
                f"Retain tactile CC0 mechanism: {name}")
    previous = {}
    for name in NAMES:
        path = AUDIO / name
        if path.exists():
            data = path.read_bytes()
            previous[name] = dict(sha256=sha(data), **metrics(decode(data)))
    if not args.check:
        for name, (data, _) in built.items():
            (AUDIO / name).write_bytes(data)
    sounds = {}
    for p in PROFILES:
        name = p["file"]
        require((AUDIO / name).read_bytes() == built[name][0], f"Non-reproducible output: {name}")
        sounds[name], checked = file_check(AUDIO / name, p)
        old = next((a for a in record["assets"] if Path(a["path"]).name == name), None)
        if args.check:
            require(old is not None and all(old[k] == checked[k] for k in checked), f"Stale asset metadata: {name}")
            require(old["design"] == built[name][1], f"Stale design metadata: {name}")
            continue
        entry = dict(path=f"mod/art/audio/{name}", source=SOURCE_ID, license="CC0-1.0", intent=p["intent"],
            **checked, designRevision=REVISION, design=built[name][1])
        if old and "previousFileComparison" in old and old.get("designRevision") == REVISION:
            entry["previousFileComparison"] = old["previousFileComparison"]
        elif name in previous and previous[name]["sha256"] != checked["sha256"] and (not old or old.get("designRevision") != REVISION):
            entry["previousFileComparison"] = previous[name]
        elif old and "previousFileComparison" in old:
            entry["previousFileComparison"] = old["previousFileComparison"]
        record["assets"] = [a for a in record["assets"] if a["path"] != entry["path"]] + [entry]
    mixed = retrigger(sounds)
    require(protected_hashes() == protected, "Unowned audio/import sidecar changed during build")
    if args.check:
        require(record["designRevision"] == REVISION and record["generatorSha256"] == sha(Path(__file__).read_bytes()),
                "Stale generator revision/hash")
        require(record["sources"][SOURCE_ID] == source, "Stale source metadata")
        require(record["rapidRetriggerDiagnostic"] == mixed, "Stale native-mix metadata")
        if "audition" in record:
            require(record["audition"]["designRevision"] == REVISION, "Stale audition revision")
            for asset in record["audition"]["productionAssets"]:
                require(sha((PROJECT / asset["path"]).read_bytes()) == asset["sha256"], "Stale audition asset hash")
            audition_path = Path(record["audition"]["path"])
            if audition_path.exists():
                require(sha(audition_path.read_bytes()) == record["audition"]["sha256"], "Audition hash mismatch")
        summary(record)
        print("READ_ONLY_CHECK_PASSED; exact rebuild; protected audio/imports unchanged; no Godot/import")
        return
    if record.get("designRevision") != REVISION:
        record.pop("audition", None)
        if "comparisonToTaskStart" in record:
            record["previousTaskComparison"] = {**record.pop("comparisonToTaskStart"), "superseded": True}
    record.update(schemaVersion=6, updatedAtUtc=datetime.now(timezone.utc).isoformat(), generator="tools/design-launch-sounds.py",
        generatorSha256=sha(Path(__file__).read_bytes()),
        designRevision=REVISION, generatorEnvironment=dict(python=sys.version.split()[0], numpy=np.__version__, scipy=scipy.__version__),
        soundDirection="Six soft playful mechanical toy-marble launches: dominant damped rubber suction plop, cushioned CC0 contact and plastic latch, very quiet valve air. Distinct small pip, hollow pof, double flex, dry rotary plup and large bouncy plonk. No firearm/airsoft source, sustained ringing or impact layer.",
        activeLaunchSources=[SOURCE_ID], rapidRetriggerDiagnostic=mixed,
        validationReport="PCM/endpoints/DC/FFT/tail/8x and FFmpeg true peaks; body-led layer energy, restrained treble, six unique files, native and 55 ms mixes; exact in-memory rebuild and generator/source hashes via --check.")
    record["sources"][SOURCE_ID] = source
    record["sources"]["sadiquecat-842996"]["currentLaunchUse"] = "None; historical superseded v2 source. Archived evidence retained."
    record["processingTool"] = subprocess.run([FFMPEG, "-version"], capture_output=True, text=True, check=True).stdout.splitlines()[0]
    record["proceduralLayersLicense"] = dict(license="CC0-1.0", description="Original deterministic damped suction/plastic chirps, quiet valved air and resulting launch designs dedicated to CC0; reused movement SFX also CC0.")
    record["noticeApplicability"] = "README.md is the Kenney SFX license evidence. RECORDED-GAME-SFX-CC0.txt describes historical designs; this JSON records current launch sources, hashes and transforms. Unchanged balloon/explosion provenance retained."
    if "whisperDiagnostic" in record and record["whisperDiagnostic"].get("designRevision") != REVISION:
        record["previousWhisperDiagnostic"] = record.pop("whisperDiagnostic")
        record["previousWhisperDiagnostic"]["superseded"] = True
    record["scope"] = dict(audioRole="game_launch_sfx", ambienceMixedIn=False, narrationMixedIn=False, musicMixedIn=False,
        brandVoiceOrPronunciationChanged=False, subtitles="Not applicable: non-verbal launch SFX; no text timing",
        godotLaunched=False, codeChanged="tools/design-launch-sounds.py only; no runtime code edited; native stream mapping, pitch, gain and cooldowns read for offline checks",
        godotImportSidecarsChanged=False, busesLimiterControlsMechanicsChanged=False,
        balloonBubbleAndExplosionFilesUnchanged=True, protectedAudioAndSidecarHashes=protected,
        runtimeMixTested=False, subjectiveListeningVerified=False,
        limitation="FFmpeg/FFprobe, DSP and offline mixes only. No full suite, LIVE, Godot import or engine playback. Parent/user listening still required for taste.")
    if "comparisonToTaskStart" not in record:
        record["comparisonToTaskStart"] = dict(designRevision=REVISION,
            backupPath="qa/toy-sound-before",
            sameFilenameComparisons=[dict(file=a["path"].split("/")[-1],
                beforeSha256=a["previousFileComparison"]["sha256"], afterSha256=a["sha256"],
                beforeCentroidHz=a["previousFileComparison"]["spectralCentroidHz"], afterCentroidHz=a["validation"]["spectralCentroidHz"],
                beforePeakDbfs=a["previousFileComparison"]["samplePeakDbfs"], afterPeakDbfs=a["validation"]["samplePeakDbfs"],
                beforeDurationMs=round(a["previousFileComparison"]["durationSeconds"] * 1000, 3),
                afterDurationMs=round(a["validation"]["durationSeconds"] * 1000, 3))
                for a in record["assets"] if Path(a["path"]).name in NAMES and "previousFileComparison" in a],
            audibleDesignChange="Air-led pfut/fwip replaced with body-led rubber suction pof/plop and a quiet toy mechanism; lower peaks and strongly reduced upper-band noise. Rapid is fully damped before 55 ms retrigger.",
            audioTradeoff="Softer and darker launches cut through a busy mix less; no runtime bus/gain adjustment is included.",
            subjectiveApproval=False)
    if args.audition:
        record["audition"] = audition(sounds, args.audition)
        print(f"AUDITION {record['audition']['path']} ({record['audition']['durationSeconds']:.2f} s)")
    RECORD.write_text(json.dumps(record, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    summary(record)
    print("TOY_SIX_TIER_LAUNCHES_READY; protected audio/imports unchanged; no Godot/import")


if __name__ == "__main__":
    # Preserve the user's later explicit Mixkit selection when older tooling is
    # invoked. The former procedural palette remains historical, not the default.
    if (PROJECT / "mod/art/SELECTED-AUDIO-SOURCES.json").exists():
        import runpy
        selected_generator = PROJECT / "tools/adapt-selected-mixkit-audio.py"
        sys.argv[0] = str(selected_generator)
        runpy.run_path(str(selected_generator), run_name="__main__")
    else:
        main()
