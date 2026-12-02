extends SceneTree
func _initialize() -> void: _run.call_deferred()
func _run() -> void:
	var game=load("res://mod/main.tscn").instantiate()
	game._settings_file="user://rocket-proof-isolated-settings.json"
	game._wins_file="user://rocket-proof-isolated-wins.json"
	root.add_child(game)
	while game._warming: await process_frame
	game.set_physics_process(false)
	game._story_clock=0.0
	game.cloud.set_physics_process(false)
	game.player.set_blocked(true)
	game.player.get_node("Head/Camera/SubViewportContainer").hide()
	game.overview.current=true
	var front:=0
	for i in range(game.cloud.centers.size()):
		if game.cloud.centers[i].z>game.cloud.centers[front].z:front=i
	var target:Vector3=game.cloud.to_global(game.cloud.centers[front])
	game.overview.global_position=target+Vector3(2,3,45)
	game.overview.look_at(target)
	game.rockets.fire(target+Vector3(0,0,25),Vector3.FORWARD,8)
	for i in range(100):
		await process_frame
		if game.rockets._explosions[0].age<.15:break
	for frame in range(18):await process_frame
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png(game._qa_path("rocket-impact-proof.png"))
	for i in range(30):
		game.cloud._advance_blasts()
		await process_frame
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png(game._qa_path("rocket-local-hole-proof.png"))
	print("ROCKET_PROOF ",JSON.stringify({"explosionAge":game.rockets._explosions[0].age,"popped":game.state.popped,"count":game.state.balloons}))
	await game._quit_cleanly()
