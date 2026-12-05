"""Verify the installed PCM starts exactly at 3s of the approved recording 04."""
from pathlib import Path
import array
import hashlib
import json
import subprocess
import sys
import tempfile
import wave

project = Path(__file__).resolve().parents[1]
source = project.parents[1] / "outputs/havuc-gezegeni-uzun-ses-secimi-20261203/04-morning-fart.mp3"
audio = project / "assets/audio"
expected_sha = "594aa7428cc560c9fa4464b068ff8792fb84681adf31fdd8f0d296113ed244f5"
assert hashlib.sha256(source.read_bytes()).hexdigest() == expected_sha, "Wrong source recording"


def pcm(path):
    with wave.open(str(path), "rb") as wav:
        assert (wav.getnchannels(), wav.getsampwidth(), wav.getframerate()) == (1, 2, 24000)
        return wav.readframes(wav.getnframes())


with tempfile.TemporaryDirectory(prefix="tikmng-source-check-") as temporary:
    decoded = Path(temporary) / "original.wav"
    subprocess.run(["C:/Users/User/AppData/Local/Microsoft/WinGet/Links/ffmpeg.exe",
                    "-hide_banner", "-loglevel", "error", "-y", "-i", str(source),
                    "-ac", "1", "-ar", "24000", "-c:a", "pcm_s16le", str(decoded)], check=True)
    expected = pcm(decoded)[3 * 24000 * 2:]
long = pcm(audio / "selected-fart-long.wav")
short = pcm(audio / "selected-fart-short.wav")
assert long == expected, "Long recording must preserve every sample after exactly 3 seconds"
assert len(short) == 15600 * 2, "Short recording must last 0.65 seconds"
assert short[:(15600 - 288) * 2] == expected[:(15600 - 288) * 2], "Short recording must use the same trimmed source"
tail = array.array("h")
tail.frombytes(short)
if sys.byteorder != "little":
    tail.byteswap()
assert tail[-1] == 0, "Short end fade must reach silence"
metadata = json.loads((audio / "selected-fart-source.json").read_text(encoding="utf-8"))
assert metadata["selection"] == 4 and metadata["trimStartFrame"] == 72000
assert metadata["sourceSha256"] == expected_sha
for name, record in metadata["clips"].items():
    assert record["sha256"] == hashlib.sha256((audio / name).read_bytes()).hexdigest()
print("Approved recording 04: exact 3s trim, unchanged long PCM and matching short clip verified.")
