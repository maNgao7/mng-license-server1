extends SceneTree

func _initialize() -> void:
	_run.call_deferred()

func _run() -> void:
	var game = load("res://mod/main.tscn").instantiate()
	game._settings_file = "user://reunion-visual-isolated.json"
	game._wins_file = "user://reunion-visual-wins-isolated.json"
	root.add_child(game)
	current_scene = game
	await create_timer(0.8).timeout
	game.set_process(false)
	game.set_physics_process(false)
	game.player.set_process(false)
	game.player.set_physics_process(false)
	game.player.set_blocked(true)
	game._hud.hide()
	game.house.position.y = 0
	game.home.phase = "locked"
	game.home.elapsed = 10
	game.home.route = 1
	game.home.celebration_time = 1.2
	for frame in range(120):
		game._update_neighbor(1.0 / 60.0)
	game.overview.current = true
	game.player.camera.current = false
	game.player.get_node("Head/Camera/SubViewportContainer").hide()
	game.overview.global_position = Vector3(3.3, 5.7, -0.9)
	game.overview.look_at(Vector3(2.05, 5.2, -4.35))
	await RenderingServer.frame_post_draw
	get_root().get_texture().get_image().save_png(game._qa_path("reunion-detail.png"))
	await game._quit_cleanly()
