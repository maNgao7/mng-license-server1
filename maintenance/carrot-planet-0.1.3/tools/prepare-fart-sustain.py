"""Prepare approved natural recording 04, omitting its first three seconds.

The legacy script name is retained for existing local workflows. Never stretch
or repeat a fragment: both game clips come from the approved source after 3s.
"""
from pathlib import Path
import argparse
import array
import hashlib
import json
import subprocess
import sys
import tempfile
import wave

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT.parents[1] / "outputs/havuc-gezegeni-uzun-ses-secimi-20261203/04-morning-fart.mp3"
SOURCE_SHA256 = "594aa7428cc560c9fa4464b068ff8792fb84681adf31fdd8f0d296113ed244f5"
FFMPEG = "C:/Users/User/AppData/Local/Microsoft/WinGet/Links/ffmpeg.exe"
RATE = 24000
TRIM_FRAMES = 3 * RATE
SHORT_FRAMES = round(0.65 * RATE)
FADE_FRAMES = round(0.012 * RATE)


def read_pcm(path):
    with wave.open(str(path), "rb") as wav:
        assert (wav.getnchannels(), wav.getsampwidth(), wav.getframerate()) == (1, 2, RATE)
        return wav.readframes(wav.getnframes())


def decode_source(source, decoded):
    if hashlib.sha256(source.read_bytes()).hexdigest() != SOURCE_SHA256:
        raise ValueError("Source is not the approved fourth recording.")
    subprocess.run([FFMPEG, "-hide_banner", "-loglevel", "error", "-y", "-i", str(source),
                    "-ac", "1", "-ar", str(RATE), "-c:a", "pcm_s16le", str(decoded)], check=True)
    return read_pcm(decoded)


def short_pcm(long_pcm):
    samples = array.array("h")
    samples.frombytes(long_pcm[:SHORT_FRAMES * 2])
    if sys.byteorder != "little":
        samples.byteswap()
    for index in range(FADE_FRAMES):
        position = len(samples) - FADE_FRAMES + index
        samples[position] = round(samples[position] * (FADE_FRAMES - 1 - index) / (FADE_FRAMES - 1))
    if sys.byteorder != "little":
        samples.byteswap()
    return samples.tobytes()


def write_pcm(path, pcm):
    with wave.open(str(path), "wb") as wav:
        wav.setparams((1, 2, RATE, len(pcm) // 2, "NONE", "not compressed"))
        wav.writeframes(pcm)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=SOURCE)
    args = parser.parse_args()
    audio = ROOT / "assets/audio"
    with tempfile.TemporaryDirectory(prefix="tikmng-choice4-") as temporary:
        original = decode_source(args.source, Path(temporary) / "decoded.wav")
    trimmed = original[TRIM_FRAMES * 2:]
    if len(trimmed) < 4 * RATE * 2:
        raise ValueError("Approved recording is too short after the exact three-second cut.")
    clips = {"selected-fart-long.wav": trimmed, "selected-fart-short.wav": short_pcm(trimmed)}
    audio.mkdir(parents=True, exist_ok=True)
    for name, pcm in clips.items():
        write_pcm(audio / name, pcm)
    metadata = {
        "selection": 4,
        "title": "Morning Fart",
        "source": "https://soundza.com/sound/morning-fart",
        "sourceFile": args.source.name,
        "sourceSha256": SOURCE_SHA256,
        "sampleRate": RATE,
        "trimStartSeconds": 3,
        "trimStartFrame": TRIM_FRAMES,
        "decodedSourceFrames": len(original) // 2,
        "processing": "Decode to mono 24 kHz PCM16; omit exactly the first 3 seconds. No stretching, pitch change, leveling or fragment repetition. Short clip uses the first 0.65 seconds of the trimmed recording, with only a 12ms end fade.",
        "clips": {name: {"frames": len(pcm) // 2, "seconds": len(pcm) / (RATE * 2),
                         "sha256": hashlib.sha256((audio / name).read_bytes()).hexdigest()}
                  for name, pcm in clips.items()},
    }
    (audio / "selected-fart-source.json").write_text(json.dumps(metadata, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(metadata["clips"], indent=2))


if __name__ == "__main__":
    main()
