"""Original short bubble formation sound for balloon additions."""
import hashlib
import json
from pathlib import Path
import wave
import numpy as np

project = Path(__file__).resolve().parents[1]
rate = 44100
time = np.arange(round(rate*0.085)) / rate
# Rounded attack, rising cavity resonance and a damped second harmonic.
envelope = (1-np.exp(-time/0.0018)) * np.exp(-time/0.014)
phase = 2*np.pi*(620*time + 4200*time*time)
audio = envelope*(np.sin(phase) + 0.18*np.sin(2.05*phase))
audio *= np.minimum(1.0, (time[-1]-time)/0.012)
audio *= 10**(-9/20)/max(abs(audio))
pcm = np.round(audio*32767).astype("<i2")
target = project / "mod/art/audio/bubble-add.wav"
with wave.open(str(target), "wb") as output:
    output.setnchannels(1)
    output.setsampwidth(2)
    output.setframerate(rate)
    output.writeframes(pcm.tobytes())
record = {"asset":"mod/art/audio/bubble-add.wav", "source":"Original procedural sound",
          "generator":"tools/make-bubble-add.py", "sampleRateHz":rate, "channels":1,
          "durationSeconds":len(pcm)/rate, "samplePeakDbfs":-9.0,
          "clippedSamples":int(np.count_nonzero(abs(pcm.astype(float)) >= 32767)),
          "sha256":hashlib.sha256(target.read_bytes()).hexdigest()}
(project / "mod/art/BUBBLE-SOUND-SOURCE.json").write_text(json.dumps(record, indent=2)+"\n", encoding="utf-8")
print(json.dumps(record))

# Separate soft bubble-pop timbre, with a rapidly falling cavity resonance.
pop_time = np.arange(round(rate*0.075)) / rate
pop_phase = 2*np.pi*(240*pop_time + 780*0.011*(1-np.exp(-pop_time/0.011)))
pop_envelope = (1-np.exp(-pop_time/0.0012))*np.exp(-pop_time/0.012)
pop = pop_envelope*(np.sin(pop_phase) + 0.10*np.sin(pop_phase*1.97))
pop *= np.minimum(1.0, (pop_time[-1]-pop_time)/0.012)
pop *= 10**(-7.5/20)/max(abs(pop))
pop_pcm = np.round(pop*32767).astype("<i2")
pop_target = project / "mod/art/audio/bubble-pop.wav"
with wave.open(str(pop_target), "wb") as output:
    output.setnchannels(1)
    output.setsampwidth(2)
    output.setframerate(rate)
    output.writeframes(pop_pcm.tobytes())
record["popAsset"] = {"asset":"mod/art/audio/bubble-pop.wav", "source":"Original procedural soft bubble pop",
    "generator":"tools/make-bubble-add.py", "sampleRateHz":rate, "channels":1,
    "durationSeconds":len(pop_pcm)/rate, "samplePeakDbfs":-7.5,
    "clippedSamples":int(np.count_nonzero(abs(pop_pcm.astype(float)) >= 32767)),
    "sha256":hashlib.sha256(pop_target.read_bytes()).hexdigest()}
(project / "mod/art/BUBBLE-SOUND-SOURCE.json").write_text(json.dumps(record, indent=2)+"\n", encoding="utf-8")
