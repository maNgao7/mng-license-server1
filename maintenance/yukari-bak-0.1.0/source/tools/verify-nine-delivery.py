"""Verify local delivery evidence; never edits game/user settings or publishes."""
import hashlib
import json
import shutil
from pathlib import Path

project = Path(__file__).resolve().parents[1]
workspace = project.parents[1]
out = workspace / "outputs/balloon-house-nine-weapons-20261202"
desktop = Path("C:/Users/User/Desktop/TikMnG Balonlu Ev Onizleme")
user = Path("C:/Users/User/AppData/Roaming/TikMnG/BalonluEv-Onizleme")


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def report(name):
    raw = (project / "qa" / name).read_bytes()
    text = raw.decode("utf-16" if raw[:2] in [b"\xff\xfe", b"\xfe\xff"] else "utf-8-sig")
    assert "SCRIPT ERROR:" not in text and not any(x.startswith("ERROR:") for x in text.splitlines()), name
    rows = [json.loads(x.split(" ", 1)[1]) for x in text.splitlines() if x.startswith("BALLOON_")]
    assert rows and all(row["passed"] for row in rows), name
    return rows[-1]


gate = (project / "qa/nine-borderless-release-gate.log").read_text(encoding="utf-8")
assert "local preview gate passed" in gate
checks = {}
for name in ["rules", "application", "selected_audio", "shooting", "aim", "preferences", "paired_weapon", "rocket_pool", "rocket_integration", "dense_cloud", "cloud_dda", "growth_budget", "action_fx", "center_growth"]:
    data = report(name + "-gate.log")
    items = data.get("checks", [])
    checks[name] = len(items) if isinstance(items, list) else items
pack = report("nine-pack-weapons-final.log")
native_window = report("borderless-native-gate.log")
launcher = json.loads((out / "desktop-launcher-check.json").read_text(encoding="utf-8-sig"))
assert launcher["passed"] and launcher["normalClose"] and launcher["bridgeClosed"]
performance = json.loads((out / "packed-qa/sustained-fire-profile.json").read_text(encoding="utf-8"))
assert performance["windowMode"] == 3 and performance["growth"]["completed"]
assert len(performance["results"]) == 5
assert performance["results"][3]["popped"] >= 10000
assert performance["results"][4]["popped"] >= 50000
assert performance["results"][3]["maxPellets"] == 0 and performance["results"][4]["maxPellets"] == 0
perf_log = (project / "qa/nine-pack-performance.log").read_text(encoding="utf-8")
assert "ERROR:" not in perf_log and "leaked" not in perf_log
before = json.loads((out / "user-records-before.json").read_text(encoding="utf-8"))
window_change = json.loads((out / "requested-window-change.json").read_text(encoding="utf-8"))
after = {name: digest(user / name) for name in before}
assert after["home-wins-v1.json"] == before["home-wins-v1.json"]
assert after["settings-v1.json"] == window_change["afterSha256"]
assert window_change["otherSettingsUnchanged"]
manifest = json.loads((desktop / "PREVIEW-MANIFEST.json").read_text(encoding="utf-8"))
entry = next(x for x in manifest["files"] if x["name"] == "BalonluEv.pck")
assert digest(desktop / "BalonluEv.pck") == entry["sha256"]
for name in ["SOURCE-RECORD.json", "TECHNICAL-NOTES.md"]:
    shutil.copy2(project / name, desktop / name)
for source, target in [("dense-500k-overview.png", "Balon-Kumesi.png"), ("dense-500k-detail.png", "Balon-Yakin.png"), ("weapon-6.png", "Savas-Makinesi.png"), ("weapon-7.png", "Roketatar.png"), ("weapon-8.png", "Cift-Roketatar.png"), ("borderless-opening.png", "Pencereli-Tam-Ekran.png")]:
    shutil.copy2(project / "qa" / source, out / target)
result = {
    "passed": True,
    "game": "Yukarı Bak",
    "date": "2026-12-02",
    "stage": "private-desktop-preview",
    "weaponCount": len(pack["checks"]),
    "logicalInitial": 1000000,
    "visibleCapacity": 500000,
    "fullGate": "apps/balloon-house/qa/nine-borderless-release-gate.log",
    "checks": checks,
    "packedWeaponsPassed": pack["passed"],
    "nativeWindow": native_window,
    "normalDesktopLauncher": launcher,
    "packedNativePerformance": performance,
    "desktop": str(desktop),
    "packSha256": entry["sha256"],
    "userRequestedWindowChange": window_change,
    "winsUnchanged": after["home-wins-v1.json"] == before["home-wins-v1.json"],
    "realLiveGiftTested": False,
    "githubPublished": False,
    "renderChanged": False,
    "limits": ["Local bounded GPU scenario; no all-hardware or unlimited-session stutter guarantee", "Original selected seven-tier clips retained; new rocket audio is original synthesis"],
}
(out / "delivery-verification.json").write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(json.dumps({"passed": True, "weapons": result["weaponCount"], "packSha256": entry["sha256"], "windowMode": performance["windowMode"], "outputPixels": performance["outputPixels"]}, ensure_ascii=False))
