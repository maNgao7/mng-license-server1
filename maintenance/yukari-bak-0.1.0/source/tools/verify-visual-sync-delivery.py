"""Validate this private preview's actual package, records, LIVE and motion evidence."""
import hashlib
import json
import shutil
from pathlib import Path

project = Path(__file__).resolve().parents[1]
workspace = project.parents[1]
out = workspace / "outputs/balloon-house-visual-sync-20261202"
desktop = Path("C:/Users/User/Desktop/TikMnG Balonlu Ev Onizleme")
user = Path("C:/Users/User/AppData/Roaming/TikMnG/BalonluEv-Onizleme")


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def read(path):
    raw = path.read_bytes()
    return raw.decode("utf-16" if raw[:2] in (b"\xff\xfe", b"\xfe\xff") else "utf-8-sig")


def clean(path):
    text = read(path)
    assert "SCRIPT ERROR:" not in text and "ObjectDB instances were leaked" not in text, path
    assert not any(line.startswith("ERROR:") for line in text.splitlines()), path
    return text


gate = clean(project / "qa/visual-sync-release-gate.log")
assert "local preview gate passed" in gate
bulk = json.loads(read(project / "qa/bulk-sync-check.json"))
assert bulk["passed"] and bulk["maxVisibleError"] <= 1
packed = clean(project / "qa/visual-sync-pack-check.log")
reports = [json.loads(line.split(" ", 1)[1]) for line in packed.splitlines() if line.startswith("BALLOON_")]
assert reports and all(row["passed"] for row in reports)
motion = json.loads(read(out / "packed-qa/moving-fire-profile-packed.json"))
clean(project / "qa/visual-sync-pack-motion.log")
assert motion["passed"] and motion["performancePassed"] and motion["sourceStable"]
assert motion["discardedFrames"] == 0 and motion["frames"] > 0
assert all(row["synchronized"] and row["timing"]["maxMs"] < 50 for row in motion["results"])
live = json.loads(read(project / "qa/requested-live-scene-benyigit61.json"))
assert live["connected"] and live["cloudCountMatches"] and live["giftsObserved"] > 0
launcher = json.loads(read(out / "desktop-launcher-check.json"))
assert launcher["passed"] and launcher["normalClose"] and launcher["bridgeClosed"]
before = json.loads(read(out / "user-records-before.json"))
after = {name: digest(user / name) for name in before}
assert before == after, "User records changed during QA"
manifest = json.loads(read(desktop / "PREVIEW-MANIFEST.json"))
for entry in manifest["files"]:
    assert digest(desktop / entry["name"]) == entry["sha256"], entry["name"]
for name in ["SOURCE-RECORD.json", "TECHNICAL-NOTES.md"]:
    assert digest(desktop / name) == digest(project / name), name
for name in ["bulk-sync-check.json", "requested-live-scene-benyigit61.json", "visual-sync-release-gate.log", "moving-fire-profile-source.json", "moving-fire-profile-audio-fixed.json"]:
    shutil.copy2(project / "qa" / name, out / name)
result = {
    "passed": True, "date": "2026-12-02", "stage": "private-desktop-preview",
    "packSha256": digest(desktop / "BalonluEv.pck"), "recordsUnchanged": True,
    "bulkSynchronization": bulk, "packedRegressions": reports,
    "packedMovingFire": motion, "normalLauncher": launcher, "realLive": live,
    "features": ["visual and logical rocket damage commit together", "easier weapon progression", "persistent warmed weapon cache", "gift notification chime", "void recovery without scene reload"],
    "githubPublished": False, "renderChanged": False,
    "limits": ["Bounded local GPU test; no all-hardware or unlimited-session guarantee", "Offline trailer capture is separate from real-time performance evidence"],
}
(out / "delivery-verification.json").write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(json.dumps({"passed":True,"recordsUnchanged":True,"packSha256":result["packSha256"],"movingFrames":motion["frames"],"maxFrameMs":max(row["timing"]["maxMs"] for row in motion["results"]),"realGiftsObserved":live["giftsObserved"]}))
