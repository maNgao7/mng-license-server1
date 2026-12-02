extends Node
## Runs through project.godot's normal entry, without bridge or LIVE actions.
var checks: Array[Dictionary] = []
var _began := Time.get_ticks_msec()

func _ready() -> void:
	_run.call_deferred()

func _check(value: bool, label: String) -> void:
	checks.append({"name": label, "passed": value})

func _run() -> void:
	var headless: bool = DisplayServer.get_name() == "headless"
	var shell := get_parent()
	var marks: Dictionary = shell.marks
	var settings_before := FileAccess.get_file_as_string("user://settings-v1.json") if FileAccess.file_exists("user://settings-v1.json") else ""
	var wins_before := FileAccess.get_file_as_string("user://home-wins-v1.json") if FileAccess.file_exists("user://home-wins-v1.json") else ""
	var settings_seed := settings_before if not settings_before.is_empty() else '{"schemaVersion":3,"rules":[]}'
	var seed := FileAccess.open("user://startup-check-settings-isolated.json", FileAccess.WRITE)
	seed.store_string(settings_seed)
	seed.close()
	seed = FileAccess.open("user://startup-check-wins-isolated.json", FileAccess.WRITE)
	seed.store_string('{"schemaVersion":1,"wins":7}')
	seed.close()
	# The shell is discarded after handoff; keep the check alive independently.
	reparent(get_tree().root)
	while not marks.has("scene_added"):
		await get_tree().process_frame
	var game: Node = shell.game
	var exits := {"count": 0}
	game.tree_exiting.connect(func(): exits.count += 1)
	if headless:
		_check(marks.get("headless_frame_ready", INF) < marks.load_requested, "Headless startup yields one frame before loading heavy scene resources")
	else:
		_check(marks.cover_drawn < marks.load_requested, "Loading art was drawn before heavy scene resource request")
	_check(is_instance_valid(shell.cover), "One shared cover survives world construction")
	var warmup_stayed_frozen := true
	while game._warming:
		warmup_stayed_frozen = warmup_stayed_frozen and game._story_clock == 9.0 and game.state.height == 180.0
		await get_tree().process_frame
	if not headless:
		_check(warmup_stayed_frozen, "Story and airborne altitude remain frozen throughout warmup")
	while not marks.has("playable"):
		await get_tree().process_frame
	var snapshot: Dictionary = game.get_meta("startup_snapshot", {})
	if headless:
		# Dummy rendering intentionally skips GPU warmup and its production snapshot.
		# Observe the first playable frame without claiming a rendered warmup.
		snapshot = {"balloons": game.state.balloons, "visible": game.cloud.visible_count, "height": game.state.height, "storyClock": game._story_clock, "wins": game._wins, "pellets": game.pellets.active_count(), "explosions": 0}
	_check(snapshot.get("balloons") == game.Rules.INITIAL_BALLOONS and snapshot.get("visible") == game.cloud.MAX_VISIBLE, "Opening preserves one million logical balloons with 500,000 visible centers")
	_check(snapshot.get("height") == 180.0 and (snapshot.get("storyClock") > 8.0 if headless else snapshot.get("storyClock") == 9.0) and game.player.flying, "Opening begins at 180 metres with a flying player and its opening story")
	_check(snapshot.get("pellets") == 0 and snapshot.get("explosions") == 0, "Warmup leaves no projectile or legacy explosion count")
	if not headless:
		_check(game.get_meta("warm_effect_visible", false), "Warmup effects were in front of the active camera")
	_check(game._settings_file == "user://startup-check-settings-isolated.json" and game._wins_file == "user://startup-check-wins-isolated.json", "Source check uses separate settings and WIN paths")
	_check(game.is_processing() and not game._warming, "Normal game processing resumes")
	_check(game._requested_live.is_empty() and not game._was_open, "No LIVE connection was opened")
	_check(snapshot.get("wins") == 7, "Existing WIN seed is loaded, not reset")
	_check((FileAccess.get_file_as_string("user://settings-v1.json") if FileAccess.file_exists("user://settings-v1.json") else "") == settings_before and (FileAccess.get_file_as_string("user://home-wins-v1.json") if FileAccess.file_exists("user://home-wins-v1.json") else "") == wins_before, "Real settings and WIN bytes remain unchanged")
	_check(not get_tree().has_meta("startup_cover"), "Shared cover ownership is released")
	_check(game.get_parent() == get_tree().root and exits.count == 0,
		"Startup handoff never removes the running game or invokes its connection shutdown hook")
	_check(marks.playable - marks.load_requested < 90000, "Normal startup completes inside the existing 90-second engine budget")
	var stage: Dictionary = game.startup_marks
	var result := {"passed": checks.all(func(item): return item.passed), "checks": checks,
		"singleGodotLaunch": true, "normalProjectEntry": true, "sourceOnly": true,
		"marksMsSinceEngineStart": marks, "mainMarksMsSinceEngineStart": stage,
		"startupSnapshot": snapshot, "renderedWarmupTested": not headless,
		"settingsBeforeSha256": settings_before.sha256_text(), "winsBeforeSha256": wins_before.sha256_text(),
		"resourceLoadMs": marks.resources_loaded - marks.load_requested,
		"worldAndObjectsBuildMs": stage.build_complete - stage.build_begin,
		"warmupMs": stage.warm_complete - stage.warm_begin if stage.has("warm_complete") else null,
		"oldBaseline": {"type": "source-derived counterfactual; not an old executable timing",
			"removedFixedWaitMs": 950, "previousCoverBlockedBy": "main preload graph + full _ready world/object construction",
			"historicalWallClockMs": null},
		"limits": ["Warm filesystem/shader caches possible; no cold-cache comparison", "No LIVE, bridge, packaged build or first-hit latency test", "90s in-engine timeout plus 120s external process watchdog; forced failure not exercised"]}
	var file := FileAccess.open("res://qa/startup-check.json", FileAccess.WRITE)
	file.store_string(JSON.stringify(result, "  "))
	file.close()
	print("BALLOON_STARTUP_CHECK ", JSON.stringify(result))
	for path in [game._settings_file, game._wins_file]:
		DirAccess.remove_absolute(ProjectSettings.globalize_path(path))
	await game._quit_cleanly(0 if result.passed else 1)

func _process(_delta: float) -> void:
	if Time.get_ticks_msec() - _began > 100000:
		push_error("Startup check timed out")
		get_tree().quit(2)
