extends SceneTree
var game
func _initialize() -> void:
	_run.call_deferred()
func _snap(filename: String) -> void:
	game._update_hud()
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png(game._qa_path(filename + ".png"))
func _run() -> void:
	create_timer(65.0).timeout.connect(func(): quit(2))
	game = load("res://mod/main.tscn").instantiate()
	var prefix := "user://special-visual-isolated-%d" % OS.get_process_id()
	game._settings_file = prefix + ".json"
	game._wins_file = prefix + "-wins.json"
	root.add_child(game)
	current_scene = game
	while game._warming:
		await process_frame
	game.set_process(false)
	game.set_physics_process(false)
	game.player.set_blocked(true)
	game._story_label.hide()
	game.state.height = 25.0
	game.house.position.y = 25.0
	var center: Vector3 = game.cloud.to_global(game.action_fx._cloud_bounds().get_center())
	game.overview_active = true
	game.overview.current = true
	game.overview.global_position = center + Vector3(48, 10, 75)
	game.overview.look_at(center)
	game.player.get_node("Head/Camera/SubViewportContainer").hide()
	game._test_action("pop_balloons", 1000)
	await create_timer(0.32).timeout
	await _snap("special-bombs")
	await create_timer(0.6).timeout
	var after_pop: int = game.state.balloons
	game._test_action("add_balloons", 500)
	await create_timer(0.32).timeout
	await _snap("special-incoming-balloons")
	await create_timer(0.6).timeout
	var after_add: int = game.state.balloons
	game._test_action("pop_all", 1)
	await create_timer(0.45).timeout
	await _snap("special-rocket")
	await create_timer(0.8).timeout
	await _snap("special-all-pop")
	var cleared: bool = game.state.balloons == 0 and game.cloud.count == 0
	game._test_action("restart_round", 1)
	var restarted: bool = game.state.balloons == 1000000 and game.state.weapon_tier == 0
	game.overview_active = false
	game.player.camera.current = true
	game._set_panel(true)
	game._rule_tabs.current_tab = 3
	game._action_tester._action.select(7)
	game._action_tester._select_action(7)
	await _snap("special-menu")
	game._set_panel(false)
	game.player.global_position = Vector3(13, 7, 20)
	game.player.camera.look_at(game.house.global_position + Vector3(0, 3, 1))
	game._test_action("grant_win", 1)
	game.set_physics_process(true)
	await create_timer(4.0).timeout
	await _snap("special-win-walk")
	await create_timer(7.4).timeout
	await _snap("special-win-reunion")
	var reunion: bool = game.reunion_neighbor.visible and game.home.phase == "locked"
	var one_win: bool = game._wins == 1
	await create_timer(3.0).timeout
	var result := {"passed": after_pop == 999000 and after_add == 999500 and cleared and restarted and reunion and one_win and not game._forced_win, "popRemaining": after_pop, "addRemaining": after_add, "allCleared": cleared, "restartExact": restarted, "reunionVisible": reunion, "oneWin": one_win, "returnedFromCinematic": not game._forced_win, "syntheticOnly": true, "realLiveTested": false}
	FileAccess.open(game._qa_path("special-visual.json"), FileAccess.WRITE).store_string(JSON.stringify(result, "  "))
	print("BALLOON_SPECIAL_VISUAL ", JSON.stringify(result))
	for suffix in [".json", ".json.tmp", "-wins.json", "-wins.json.tmp"]:
		DirAccess.remove_absolute(ProjectSettings.globalize_path(prefix + suffix))
	await game._quit_cleanly(0 if result.passed else 1)
