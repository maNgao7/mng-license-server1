extends SceneTree
var game
func _initialize() -> void:
	_run.call_deferred()
func _snap(name: String) -> void:
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png(game._qa_path(name + ".png"))
func _run() -> void:
	create_timer(50.0).timeout.connect(func(): quit(2))
	game = load("res://mod/main.tscn").instantiate()
	game._settings_file = "user://helper-visual-isolated.json"
	game._wins_file = "user://helper-visual-wins-isolated.json"
	root.add_child(game)
	current_scene = game
	while game._warming:
		await process_frame
	var resource_checks := {
		"helperAndMotionPackaged": ResourceLoader.exists("res://mod/octopus_helpers.gd") and ResourceLoader.exists("res://mod/weapon_motion.gd"),
		"nineWeaponMillionOpening": game.state.balloons == 1000000 and game.state.MAX_WEAPON_TIER == 8 and game.cloud.visible_count == 500000,
		"ceiling180": game.state.OPENING_LIFT_HEIGHT == 180.0,
		"progression": game.state.WEAPON_POP_TARGETS == [20, 2000, 15000, 75000, 200000, 400000, 600000, 900000],
		"testTabAndHelperOption": game._rule_tabs.get_tab_count() == 4 and game._action_tester._action.item_count == 8,
		"initiallyClean": game.helpers.active_count() == 0,
		"rocketPoolPackaged": ResourceLoader.exists("res://mod/art/blasters/blaster-7.glb") and ResourceLoader.exists("res://mod/art/blasters/blaster-8.glb") and ResourceLoader.exists("res://mod/rocket_pool.gd"),
	}
	game.set_process(false)
	game.set_physics_process(false)
	game.player.set_blocked(true)
	game.player.set_process(false)
	game.player.set_physics_process(false)
	game._story_label.hide()
	game.state.height = 180.0
	game.house.position.y = 180.0
	game.player.global_position = Vector3(1, 190, 32)
	game.player.camera.look_at(Vector3(0, 198, -7))
	game._update_hud()
	for tier in [2, 4]:
		game.player.tier = tier
		game.player.change_weapon()
		game.player.container.position = game.player.container_offset
		await create_timer(0.2).timeout
		await _snap("helper-weapon-%d" % tier)
	game._set_panel(true)
	game._rule_tabs.current_tab = 3
	await _snap("helper-tester")
	game._set_panel(false)
	game.helpers.summon({"username": "local-preview", "nickname": "Yardımcı · Deneme"}, 1)
	await create_timer(1.0).timeout
	game.player.container.hide()
	game.overview_active = true
	game.overview.current = true
	game.overview.global_position = Vector3(-6, 192, 9)
	game.overview.look_at(game.helpers.actors[0].root.global_position + Vector3(0, 1.1, 0))
	game.overview.fov = 50
	await _snap("helper-octopus")
	# Native stress: three helpers plus held minigun fire through the real pool.
	game.helpers.summon({"username": "local-second"}, 1)
	game.helpers.summon({"username": "local-third"}, 1)
	# Keep the dense bunch AND helpers in frame during the performance sample.
	game.overview.global_position = Vector3(0, 196, 45)
	game.overview.look_at(Vector3(0, 201, -6))
	game.overview.fov = 62
	await create_timer(0.25).timeout
	await _snap("helper-dense-stress")
	var samples: Array[float] = []
	var peak := 0
	var cooldown := 0.0
	var start := Time.get_ticks_msec()
	var last := Time.get_ticks_usec()
	var shots := 0
	while Time.get_ticks_msec() - start < 5000:
		await process_frame
		var now := Time.get_ticks_usec()
		var dt := float(now - last) / 1000000.0
		last = now
		samples.append(dt * 1000.0)
		cooldown -= dt
		if cooldown <= 0.0 and not game.cloud.centers.is_empty():
			cooldown = 0.032
			var target: Vector3 = game.cloud.to_global(game.cloud.centers[game.cloud.centers.size() / 2])
			if game.pellets.fire(target + Vector3(0, 0, 25), Vector3.FORWARD, 4):
				shots += 1
		peak = maxi(peak, game.pellets.active_count())
	samples.sort()
	var report := {"passed": peak <= 256 and game.helpers.shots_fired > 30 and shots > 50 and resource_checks.values().all(func(v): return v), "resources": resource_checks, "frames": samples.size(), "frameMsAverage": samples.reduce(func(a, b): return a + b, 0.0) / samples.size(), "frameMsP95": samples[int(samples.size() * 0.95)], "frameMsMax": samples.back(), "projectilePeak": peak, "helperShots": game.helpers.shots_fired, "minigunShots": shots, "balloons": game.state.balloons, "liveEventsTested": false}
	var file := FileAccess.open(game._qa_path("helper-performance.json"), FileAccess.WRITE)
	file.store_string(JSON.stringify(report, "  "))
	file.close()
	print("BALLOON_HELPER_VISUAL ", JSON.stringify(report))
	await game._quit_cleanly(0 if report.passed else 1)
