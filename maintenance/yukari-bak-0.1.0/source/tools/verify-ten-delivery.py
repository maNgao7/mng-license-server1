"""Check the private ten-weapon preview without changing user records."""
import hashlib
import json
import shutil
from pathlib import Path

project = Path(__file__).resolve().parents[1]
out = project.parents[1] / "outputs/balloon-house-ten-weapons-20261202"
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


def report(name):
    text = clean(project / "qa" / name)
    rows = [json.loads(line.split(" ", 1)[1]) for line in text.splitlines() if line.startswith("BALLOON_")]
    assert rows and all(row["passed"] for row in rows), name
    return rows[-1]


gate = clean(project / "qa/ten-release-gate.log")
assert "local preview gate passed" in gate
checks = {}
for name in ["rules", "application", "shooting", "penetration", "aim", "home", "paired_weapon", "rocket_pool", "rocket_integration", "celebration_world", "dense_cloud", "growth_budget", "spatial_blast", "bindings_persistence", "catalog_helpers", "action_fx", "special_actions"]:
    data = report(name + "-gate.log")
    items = data.get("checks", [])
    checks[name] = len(items) if isinstance(items, list) else items
pack = report("ten-pack-weapons.log")
smoke = report("ten-pack-smoke.log")
window = report("borderless-native-gate.log")
assert len(pack["checks"]) == 10
launcher = json.loads(read(out / "desktop-launcher-check.json"))
assert launcher["passed"] and launcher["normalClose"] and launcher["bridgeClosed"]
clean(project / "qa/ten-pack-performance.log")
performance = json.loads(read(out / "packed-qa/sustained-fire-profile.json"))
assert performance["windowMode"] == 3 and performance["growth"]["completed"]
assert len(performance["results"]) == 6
assert all(row["maxMs"] < 50 for row in performance["results"])
assert performance["results"][-2]["popped"] >= 5000
assert performance["results"][-1]["popped"] >= 15000
assert all(row["maxPellets"] == 0 for row in performance["results"][-2:])
before = json.loads(read(out / "user-records-before.json"))
after = {name: digest(user / name) for name in before}
assert before == after, "A real user setting or WIN file changed during QA"
manifest = json.loads(read(desktop / "PREVIEW-MANIFEST.json"))
for entry in manifest["files"]:
    assert digest(desktop / entry["name"]) == entry["sha256"], entry["name"]
record = json.loads(read(desktop / "SOURCE-RECORD.json"))
assert record["currentPreview"]["weapons"] == 10
assert record["currentPreview"]["initialHeightMetres"] == 180
live = json.loads(read(project / "qa/requested-live-sloxy425.json"))
scene_live = json.loads(read(project / "qa/requested-live-scene-sloxy425.json"))
assert live["connected"] and live["actions"]["like"] > 0
assert scene_live["connected"] and scene_live["cloudCountMatches"]
for name in ("SOURCE-RECORD.json", "TECHNICAL-NOTES.md"):
    assert digest(project / name) == digest(desktop / name), name
for name in ["ten-weapon-4.png", "ten-weapon-7.png", "ten-weapon-8.png", "ten-weapon-9.png", "ten-high-world.png", "ten-win-confetti.png", "rocket-impact-proof.png", "rocket-local-hole-proof.png"]:
    shutil.copy2(project / "qa" / name, out / name)
result = {
    "passed": True, "game": "Yukarı Bak", "date": "2026-12-02",
    "stage": "private-desktop-preview", "weaponCount": 10,
    "logicalInitial": 1000000, "visibleCapacity": 500000, "initialHeightMetres": 180,
    "rocketDamagePerProjectile": [5000, 7500], "shotgunPellets": [32, 64],
    "warMachineProjectilesPerTrigger": 18, "helperSecondsDefault": 30,
    "fullGate": "apps/balloon-house/qa/ten-release-gate.log", "checks": checks,
    "packedWeaponsPassed": pack["passed"], "packedSmoke": smoke,
    "nativeWindow": window, "normalDesktopLauncher": launcher,
    "packedNativePerformance": performance,
    "realLiveBridge": live, "realLiveScene": scene_live,
    "realGiftObserved": False, "userRecordsUnchanged": before == after,
    "desktop": str(desktop),
    "packSha256": digest(desktop / "BalonluEv.pck"),
    "githubPublished": False, "renderChanged": False,
    "limits": ["Bounded local performance scenario, not an all-hardware guarantee", "Real LIVE gifts were not observed; local gift action tests are separate"],
}
(out / "delivery-verification.json").write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(json.dumps({"passed": True, "weapons": 10, "packSha256": result["packSha256"], "recordsUnchanged": True, "windowMode": performance["windowMode"], "outputPixels": performance["outputPixels"]}))
