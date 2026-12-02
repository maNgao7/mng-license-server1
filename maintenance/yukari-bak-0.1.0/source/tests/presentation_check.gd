extends SceneTree

var checks: Array[Dictionary] = []

func _initialize() -> void:
	_run.call_deferred()

func _check(ok: bool, title: String) -> void:
	checks.append({"name": title, "passed": ok})

func _run() -> void:
	create_timer(30.0).timeout.connect(func(): quit(1))
	var game = load("res://mod/main.tscn").instantiate()
	var prefix := "user://presentation-qa-%d" % OS.get_process_id()
	game._settings_file = prefix + "-settings.json"
	game._wins_file = prefix + "-wins.json"
	root.add_child(game)
	current_scene = game
	await process_frame
	game.set_process(false)
	game.set_physics_process(false)
	game.player.set_blocked(true)
	game.cloud.set_process(false)
	var meter = game._altitude_meter
	var counter = game._balloon_counter
	var progress = game._weapon_progress
	_check(game._preferences.win_target == 10, "The default WIN target is ten")
	game._wins = 11
	game._update_hud()
	_check(game._wins_label.text == "WIN · 11 / 10", "WIN can pass the target without changing the target or resetting wins")
	game._settings_panel.win_target.value = 25
	game._save_preferences()
	game._update_hud()
	var saved_preferences: Variant = JSON.parse_string(FileAccess.get_file_as_string(game._settings_file))
	_check(game._wins == 11 and game._wins_label.text == "WIN · 11 / 25" and saved_preferences.preferences.win_target == 25,
		"The editable target is applied and persisted without changing wins")
	game._settings_panel.win_target.value = 10
	game._save_preferences()
	var old_labels_found := false
	for node in game._hud.find_children("*", "Label", true, false):
		old_labels_found = old_labels_found or node.text in ["BALONLU EV", "GÖKYÜZÜNE BİR ADIM"]
	_check(not old_labels_found, "The old title and left statistics box are removed")
	for entry: Array in [[0, "0"], [9, "9"], [320, "320"], [999, "999"], [1000, "1.000"], [9999, "9.999"], [10000, "10.000"], [999999, "999.999"], [1000000, "1.000.000"]]:
		game.state.balloons = entry[0]
		game._update_hud()
		_check(counter.total == entry[0] and counter.readout.text == entry[1],
			"The exact logical balloon count is shown immediately as %s" % entry[1])
	_check(counter.readout.get_theme_font("font").font_weight == 900,
		"The main count uses the heavy display face")
	counter.present(1000)
	counter._process(0.016)
	_check(counter.readout.text == "1.000" and counter.readout.scale.x > 1.0,
		"Count changes are exact immediately and trigger a bounded visual pulse")
	for frame in range(100):
		counter.present(1000 + frame)
		counter._process(0.016)
	_check(counter.readout.text == "1.099" and counter.readout.scale.x <= 1.065,
		"Rapid updates keep the latest exact total without an animation queue")
	counter._process(0.3)
	_check(counter.readout.scale.is_equal_approx(Vector2.ONE), "The count pulse settles promptly")
	for metres: float in [0.0, 2.0, 20.0, 82.0, 180.0]:
		game.state.height = metres
		game.house.position.y = metres
		game._update_hud()
		var initial_y: float = meter.marker_position().y
		game.player.position.y += 20.0
		game._update_hud()
		_check(meter.height_metres == metres and meter.marker_position().y == initial_y,
			"At %.1f m the meter follows the house, independently of player flight" % metres)
		for frame in range(180):
			game._update_neighbor(1.0 / 60.0)
		var direction: Vector3 = (game.spouse.face_position() - game.neighbor._head.global_position).normalized()
		var facing: Vector3 = game.neighbor._head.global_basis.z.normalized()
		_check(facing.dot(direction) > 0.99 and facing.y > 0.0,
			"At %.1f m the garden actor looks upward at his wife's face" % metres)
	_check(meter._readout.text == "180,0 m", "Exact altitude uses a decimal comma and metre unit")
	for bad_height: float in [-50.0, INF, NAN, 10000.0]:
		meter.present(bad_height)
		_check(is_finite(meter.height_metres) and meter.height_metres >= 0.0 and meter.height_metres <= 180.0,
			"Invalid or out-of-range height cannot put the marker off the rail")
	for window_size: Vector2i in [Vector2i(960, 640), Vector2i(1280, 800), Vector2i(1920, 1080), Vector2i(2560, 1080)]:
		root.size = window_size
		await process_frame
		await process_frame
		var hud_rect: Rect2 = game._hud.get_global_rect()
		_check(hud_rect.encloses(meter.get_global_rect()) and meter.position.x > game._hud.size.x * 0.70,
			"Height scale remains inside the right edge at %s" % window_size)
		var content: Rect2 = counter._line.get_child(0).get_global_rect().merge(counter._line.get_child(1).get_global_rect())
		_check(hud_rect.encloses(content) and absf(content.get_center().x - hud_rect.get_center().x) < 2.0 and content.position.y > 90.0,
			"Even a million balloons stays centred below the top edge at %s" % window_size)
		_check(counter.readout.size.x >= counter.readout.get_minimum_size().x and content.size.x < hud_rect.size.x * 0.70,
			"The full seven-digit total is readable without clipping at %s" % window_size)
		_check(hud_rect.encloses(progress.get_global_rect()) and progress.get_global_rect().end.y <= counter.get_global_rect().position.y,
			"The upgrade track is centered above the balloon total at %s" % window_size)
		var shortcut: Button = game._hud.get_node("SettingsShortcut")
		_check(shortcut.size.y <= 34 and shortcut.size.x <= 124,
			"The ESC shortcut is compact at %s" % window_size)
		_check(meter.size.x <= 145 and meter.get_global_rect().end.x < hud_rect.end.x - 70,
			"The shorter altitude meter sits inset from the right edge at %s" % window_size)
		game._set_panel(true)
		for tab in range(3):
			game._rule_tabs.current_tab = tab
			await process_frame
			await process_frame
			var card: Control = game._panel.get_child(1).get_child(0)
			_check(hud_rect.encloses(card.get_global_rect()),
				"B menu tab %d including its save/close controls fits at %s" % [tab, window_size])
		game._set_panel(false)
	_check(counter.mouse_filter == Control.MOUSE_FILTER_IGNORE and counter.readout.mouse_filter == Control.MOUSE_FILTER_IGNORE,
		"The balloon counter cannot intercept mouse or shooting input")
	_check(meter.mouse_filter == Control.MOUSE_FILTER_IGNORE and meter._readout.mouse_filter == Control.MOUSE_FILTER_IGNORE,
		"The scale and number cannot capture shooting or mouse input")
	game._panel.show()
	game._update_hud()
	_check(not meter.visible and not counter.visible, "The B menu covers both gameplay counters")
	game._panel.hide()
	game._settings_panel.show()
	game._update_hud()
	_check(not meter.visible and not counter.visible, "The ESC menu covers both gameplay counters")
	game._settings_panel.hide()
	game._reset_round()
	game.state.apply_action("pop_balloons", 19)
	game.cloud.set_count(game.state.balloons)
	game.cloud.pop_index(0)
	game._on_balloon_hit(Vector3.ZERO, Color.RED, 1)
	_check(game.state.weapon_tier == 1 and game.player.tier == 1 and progress.title.text.contains("Seri atar"),
		"A real pellet-hit callback crosses the pop threshold and updates the actual weapon and HUD together")
	game._reset_round()
	for frame in range(180):
		game._update_neighbor(1.0 / 60.0)
	game._update_hud()
	_check(meter.visible and meter.height_metres == 180.0 and not game.reunion_neighbor.visible and counter.readout.text == "1.000.000",
		"New round restores the grounded house before lifting, exact million total and garden actor without changing the reunion")
	_check(game._wins == 11 and game._preferences.win_target == 10 and game.state.weapon_progress == 0,
		"A new round clears weapon progression but preserves WIN and its target")
	var result := {"passed": checks.all(func(check): return check.passed), "checks": checks, "syntheticOnly": true}
	print("BALLOON_PRESENTATION ", JSON.stringify(result))
	if "--capture" in OS.get_cmdline_user_args():
		root.mode = Window.MODE_WINDOWED
		root.size = Vector2i(1280, 800)
		game._story_clock = 0.0
		game._story_label.hide()
		game.player.camera.current = false
		game.player.get_node("Head/Camera/SubViewportContainer").hide()
		game.overview.current = true
		game.overview.global_position = Vector3(10, 5, 10)
		game.overview.look_at(Vector3(0, 5, -8))
		await process_frame
		await RenderingServer.frame_post_draw
		root.get_texture().get_image().save_png("res://qa/altitude-ground.png")
		game.state.height = 82.0
		game.house.position.y = 82.0
		game._update_hud()
		game.overview.global_position = Vector3(25, 101, 29)
		game.overview.look_at(Vector3(0, 90, -8))
		await process_frame
		await RenderingServer.frame_post_draw
		root.get_texture().get_image().save_png("res://qa/altitude-high.png")
		game.state.balloons = 1000000
		game.cloud.set_count(1000000)
		game._update_hud()
		await process_frame
		await RenderingServer.frame_post_draw
		root.get_texture().get_image().save_png("res://qa/counter-million.png")
		game.house.position.y = 2.0
		game.overview.global_position = Vector3(5.5, 2.5, 3)
		game.overview.look_at(game.neighbor.position + Vector3(0, 1.1, 0))
		game._hud.hide()
		await process_frame
		await RenderingServer.frame_post_draw
		root.get_texture().get_image().save_png("res://qa/elder-gaze.png")
	game._ws.close()
	for file in [game._settings_file, game._wins_file]:
		if FileAccess.file_exists(file):
			DirAccess.remove_absolute(ProjectSettings.globalize_path(file))
	game._quit_cleanly(0 if result.passed else 1)
