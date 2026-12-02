extends SceneTree
var checks: Array[Dictionary] = []
var samples: Array[Dictionary] = []
func _initialize() -> void: _run.call_deferred()
func _check(ok: bool, name: String) -> void: checks.append({"passed": ok, "name": name})
func _sample(stage: String) -> void:
	samples.append({"stage": stage, "mode": root.mode, "size": str(root.size)})
func _run() -> void:
	if DisplayServer.get_name() == "headless":
		quit(2)
		return
	_sample("before scene")
	var pixels := DisplayServer.screen_get_size(root.current_screen)
	_check(root.mode == Window.MODE_FULLSCREEN and root.size == pixels, "The first native window already fills the screen without exclusive fullscreen")
	var prefix := "user://borderless-startup-%d" % OS.get_process_id()
	var game = load("res://mod/main.tscn").instantiate()
	game._settings_file = prefix + "-settings.json"
	game._wins_file = prefix + "-wins.json"
	# Exercise a real saved borderless preference. New-install defaults now
	# deliberately use the user's approved compact window preset.
	var fixture := FileAccess.open(game._settings_file, FileAccess.WRITE)
	fixture.store_string(JSON.stringify({"schemaVersion": 3, "rules": [], "preferences": {"window_mode": "borderless"}}))
	fixture.close()
	root.add_child(game)
	var shrank := false
	while game._warming:
		await process_frame
		shrank = shrank or root.mode != Window.MODE_FULLSCREEN or root.size != pixels
	_sample("after loading")
	_check(not shrank and game._preferences.window_mode == "borderless", "Loading-to-game handoff never shrinks the borderless window")
	var player_id: int = game.player.get_instance_id()
	var count: int = game.state.balloons
	game._change_preference("window_mode", "window")
	await process_frame
	_sample("window choice")
	_check(root.mode == Window.MODE_WINDOWED and not root.unresizable and root.size.x < pixels.x, "ESC's compact resizable window option still works without restarting")
	game._change_preference("window_mode", "borderless")
	await process_frame
	_sample("borderless choice")
	_check(root.mode == Window.MODE_FULLSCREEN and root.size == pixels and game.player.get_instance_id() == player_id and game.state.balloons == count,
		"Returning to borderless preserves the same running player and game count")
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png(game._qa_path("borderless-opening.png"))
	game._preferences_timer.stop()
	for suffix in ["-settings.json", "-settings.json.tmp", "-wins.json", "-wins.json.tmp"]:
		DirAccess.remove_absolute(ProjectSettings.globalize_path(prefix + suffix))
	var result := {"passed": checks.all(func(c): return c.passed), "checks": checks, "windows": samples, "nativeGpu": true, "liveTested": false}
	print("BALLOON_BORDERLESS_STARTUP ", JSON.stringify(result))
	FileAccess.open(game._qa_path("borderless-opening.json"),FileAccess.WRITE).store_string(JSON.stringify(result,"  "))
	await game._quit_cleanly(0 if result.passed else 1)
