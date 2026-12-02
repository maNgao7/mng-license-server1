extends SceneTree
func _initialize() -> void: _run.call_deferred()
func _run() -> void:
	root.size=Vector2i(1280,800)
	var game=load("res://mod/main.tscn").instantiate()
	game._settings_file="user://dense-capture-settings-isolated.json"
	game._wins_file="user://dense-capture-wins-isolated.json"
	root.add_child(game)
	while game._warming: await process_frame
	game.set_physics_process(false)
	game.player.set_blocked(true)
	game.state.height=5.0
	game.house.position.y=5.0
	game.overview_active=true
	game.overview.current=true
	game.player.get_node("Head/Camera/SubViewportContainer").hide()
	game._story_clock=0.0
	game.overview.global_position=game.house.global_position+Vector3(190,150,310)
	game.overview.look_at(game.cloud.to_global(Vector3(0,95,0)))
	game._update_hud()
	await create_timer(0.5).timeout
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png(game._qa_path("dense-500k-overview.png"))
	game.overview.global_position=game.cloud.to_global(Vector3(45,game.cloud._anchor_lift+25,110))
	game.overview.look_at(game.cloud.to_global(Vector3(0,game.cloud._anchor_lift+25,0)))
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png(game._qa_path("dense-500k-detail.png"))
	await game._quit_cleanly()
