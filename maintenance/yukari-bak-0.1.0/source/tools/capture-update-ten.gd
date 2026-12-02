extends SceneTree
func _initialize() -> void: _run.call_deferred()
func _capture(game: Node, name: String) -> void:
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png(game._qa_path(name+".png"))
func _run() -> void:
	create_timer(100.0).timeout.connect(func():quit(2))
	var game = load("res://mod/main.tscn").instantiate()
	var prefix := "user://ten-capture-%d" % OS.get_process_id()
	game._settings_file = prefix+"-settings.json"
	game._wins_file = prefix+"-wins.json"
	root.add_child(game)
	while game._warming: await process_frame
	game._story_clock = 0.0
	game.player._set_flying(true)
	game.player.global_position = game.cloud.to_global(Vector3(0,game.cloud._anchor_lift,135))-Vector3.UP*1.5
	game.player.rotation = Vector3.ZERO
	game.player.camera.look_at(game.cloud.to_global(Vector3(0,game.cloud._anchor_lift,0)))
	game.player.rotation_target.x = game.player.camera.rotation.x
	for tier in [3,4,7,8,9]:
		game.state.weapon_tier = tier
		game.state.weapon_progress = 0
		game.player.set_tier(tier)
		await create_timer(.25).timeout
		game._update_hud()
		await _capture(game,"ten-weapon-%d"%tier)
	game.player.set_window_focused(true)
	game.player.resume_controls()
	game.player._fire_burst()
	await create_timer(.25).timeout
	await _capture(game,"ten-rocket-flight")
	await create_timer(.5).timeout
	await _capture(game,"ten-rocket-impact")
	game._apply_action("pop_balloons",6000,"capture-pop","",{},true)
	await create_timer(.3).timeout
	await _capture(game,"ten-gift-rockets")
	await create_timer(.8).timeout
	game._apply_action("add_balloons",5000,"capture-add","",{},true)
	await create_timer(.35).timeout
	await _capture(game,"ten-add-flight")
	await create_timer(.8).timeout
	game.player.set_blocked(true)
	game.overview.current = true
	game.player.get_node("Head/Camera/SubViewportContainer").hide()
	game.overview.global_position = Vector3(0,430,270)
	game.overview.look_at(Vector3(0,0,-8))
	await _capture(game,"ten-high-world")
	game._apply_action("grant_win",1,"capture-win")
	await create_timer(12.3).timeout
	await _capture(game,"ten-win-confetti")
	game._preferences_timer.stop()
	for suffix in ["-settings.json","-settings.json.tmp","-wins.json","-wins.json.tmp"]:
		DirAccess.remove_absolute(ProjectSettings.globalize_path(prefix+suffix))
	await game._quit_cleanly()
