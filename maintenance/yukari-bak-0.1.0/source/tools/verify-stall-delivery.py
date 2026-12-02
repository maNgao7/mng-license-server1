"""Read-only verification of the late-round fix and its desktop package."""
import hashlib
import json
import shutil
from pathlib import Path

project = Path(__file__).resolve().parents[1]
out = project.parents[1] / "outputs/balloon-house-stall-fix-20261202"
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


assert "local preview gate passed" in clean(project / "qa/stall-fix-release-gate.log")
packed_log = clean(project / "qa/stall-fix-pack-regression.log")
reports = [json.loads(line.split(" ", 1)[1]) for line in packed_log.splitlines() if line.startswith("BALLOON_")]
assert reports and all(row["passed"] for row in reports)
native = json.loads(read(out / "packed-qa/reproduce-fire-stalls-packed.json"))
clean(project / "qa/stall-fix-pack-native.log")
assert not native["timedOut"] and len(native["scenarios"]) == 12
summaries = [row["summary"] for row in native["scenarios"]]
assert all(row["cloudPhysicsMsMax"] < 5 for row in summaries), summaries
assert all(row["pelletPhysicsMsMax"] < 8 for row in summaries), summaries
assert all(row["transitionFrameMs"] < 30 for row in summaries if "transitionFrameMs" in row), summaries
tail = [row for row in native["scenarios"] if row["summary"]["scenario"].startswith("fresh_70")]
assert all(max(frame["removed"] for frame in row["frames"]) <= 2 for row in tail)
launcher = json.loads(read(out / "desktop-launcher-check.json"))
assert launcher["passed"] and launcher["bridgeClosed"] and launcher["normalClose"]
before = json.loads(read(out / "user-records-before.json"))
after = {name: digest(user / name) for name in before}
assert before == after, "User WIN or preferences changed during verification"
manifest = json.loads(read(desktop / "PREVIEW-MANIFEST.json"))
for entry in manifest["files"]:
    assert digest(desktop / entry["name"]) == entry["sha256"], entry["name"]
record = json.loads(read(desktop / "SOURCE-RECORD.json"))
assert record["currentPreview"]["lateRoundFix"]["returnRequiresZeroBalloons"]
assert digest(project / "SOURCE-RECORD.json") == digest(desktop / "SOURCE-RECORD.json")
assert digest(project / "TECHNICAL-NOTES.md") == digest(desktop / "TECHNICAL-NOTES.md")
for name in ["reproduce-fire-stalls-before.json", "reproduce-fire-stalls-after.json", "small-cpu-before.log", "small-cpu-after.log", "late-round-check.json", "stall-fix-release-gate.log"]:
    shutil.copy2(project / "qa" / name, out / name)
result = {
    "passed": True, "date": "2026-12-02", "stage": "private-desktop-preview",
    "fix": record["currentPreview"]["lateRoundFix"],
    "packSha256": digest(desktop / "BalonluEv.pck"),
    "desktop": str(desktop), "recordsUnchanged": before == after,
    "packedRegression": reports, "packedNative": native,
    "normalLauncher": launcher, "githubPublished": False, "renderChanged": False,
    "liveTestedThisFix": False,
    "limits": ["Bounded local scenario; not an all-hardware guarantee", "Native raw frame-zero samples include synthetic resets/setup and are retained separately from actual hit/transition timings"],
}
(out / "delivery-verification.json").write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(json.dumps({"passed": True, "packSha256": result["packSha256"], "recordsUnchanged": True, "nativeScenarios": 12, "peakCloudPhysicsMs": max(row["cloudPhysicsMsMax"] for row in summaries)}))
