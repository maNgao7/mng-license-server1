extends SceneTree
## Run against the exported PCK, independently of editor imports.

func _initialize() -> void:
	var rules = load("res://mod/flight_state.gd")
	var factory = load("res://mod/toy_blaster.gd")
	var cloud = load("res://mod/balloon_cloud.gd")
	var prefs = load("res://mod/game_preferences.gd")
	var checks: Array[Dictionary] = []
	var passed: bool = rules != null and factory != null
	if passed:
		passed = rules.WEAPON_NAMES.size() == 10 and factory.MODELS.size() == 10 and rules.INITIAL_HEIGHT == rules.MAX_HEIGHT
		passed = passed and cloud.MAX_VISIBLE == 500000 and prefs.DEFAULTS.window_mode == "borderless" and int(ProjectSettings.get_setting("display/window/size/mode")) == Window.MODE_FULLSCREEN
		var provenance: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://mod/art/DENSE-BALLOONS-SOURCE.json"))
		passed = passed and FileAccess.get_sha256(cloud.LAYOUT_PATH) == provenance.sha256
		for tier in range(10):
			var model: Node3D = factory.build(tier)
			var actual: int = model.find_children("MuzzleTip*", "Marker3D", true, false).size()
			var expected: int = 6 if tier == 7 else 2 if tier in [4, 6, 9] else 1
			checks.append({"tier": tier + 1, "name": rules.WEAPON_NAMES[tier], "muzzles": actual, "passed": actual == expected})
			passed = passed and actual == expected
			model.free()
	print("BALLOON_EXPORTED_WEAPONS ", JSON.stringify({"passed": passed, "checks": checks, "liveTested": false}))
	quit(0 if passed else 1)
