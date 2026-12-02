extends SceneTree

func _initialize() -> void:
	_run.call_deferred()

func _run() -> void:
	var defaults: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://mod/art/install-defaults.json"))
	var script = load("res://mod/settings_panel.gd")
	var panel = script.new()
	root.add_child(panel)
	await process_frame
	var checks := {
		"gift_png_exact": FileAccess.get_sha256("res://mod/art/ready-gift-image.png.bin") == "081e8f0cd41cbf237684fd7807b1504090e8f8c1710ac4517b53040abe1da2f8",
		"identity_free": not defaults.has("username") and not defaults.has("wins") and defaults.size() == 3,
		"eleven_bindings": defaults.rules.size() == 11,
		"gifts_match": defaults.rules[0].giftId == "5655" and defaults.rules[0].amount == 10000 and defaults.rules[2].giftId == "5269" and defaults.rules[2].amount == 10000,
		"saved_preferences": defaults.preferences.shot_volume == 67 and defaults.preferences.effect_volume == 54 and defaults.preferences.win_target == 10,
		"target_1000_allowed": panel.win_target.max_value >= 1000 and panel.win_target.min_value == 1,
		"total_controls": panel.win_total.max_value == 1000000000 and panel.win_minus != null and panel.win_plus != null and panel.win_apply != null,
		"channels_saved": defaults.interactions.like.enabled and defaults.interactions.like.threshold == 100 and defaults.interactions.follow.enabled
	}
	var passed := checks.values().all(func(value): return value == true)
	print("BALLOON_PUBLIC_PACK ", JSON.stringify({"passed": passed, "checks": checks, "realLiveTested": false}))
	panel.queue_free()
	await process_frame
	quit(0 if passed else 1)
