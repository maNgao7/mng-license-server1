extends SceneTree
func _initialize() -> void:
	_run.call_deferred()
func _run() -> void:
	create_timer(120.0).timeout.connect(func(): quit(2))
	root.size = Vector2i(1280, 800)
	var game = load("res://mod/main.tscn").instantiate()
	game._settings_file = "user://sustained-final-settings-isolated.json"
	game._wins_file = "user://sustained-final-wins-isolated.json"
	root.add_child(game)
	while game._warming: await process_frame
	game.set_physics_process(false)
	game.state.height = 180.0
	game.house.position.y = 180.0
	game.player.flying = true
	game.player.global_position = game.cloud.to_global(Vector3(0, game.cloud._anchor_lift, 135)) - Vector3(0, 1.5, 0)
	game.player.camera.look_at(game.cloud.to_global(Vector3(0, game.cloud._anchor_lift, 0)))
	game.player.rotation_target.x = game.player.camera.rotation.x
	game.player.rotation_target.y = game.player.rotation.y
	var results: Array = []
	for tier in range(4, game.Rules.WEAPON_NAMES.size()):
		Input.action_release("shoot")
		game.pellets.clear()
		game.rockets.clear()
		game.state.weapon_tier = tier
		game.state.weapon_progress = 0
		game.player.set_tier(tier)
		await create_timer(0.3).timeout
		game.player.set_blocked(false)
		var before_pop: int = game.state.popped
		var frames: Array[float] = []
		var max_pellets := 0
		var max_rockets := 0
		Input.action_press("shoot")
		for frame in range(480 if tier >= 8 else 180):
			var before := Time.get_ticks_usec()
			await RenderingServer.frame_post_draw
			var ms := (Time.get_ticks_usec() - before) / 1000.0
			if frame >= 30: frames.append(ms)
			max_pellets = maxi(max_pellets, game.pellets.active_count())
			max_rockets = maxi(max_rockets, game.rockets.active_count())
		Input.action_release("shoot")
		frames.sort()
		var sum := 0.0
		for ms in frames: sum += ms
		var data := {"tier":tier,"name":game.Rules.WEAPON_NAMES[tier],"averageMs":sum/frames.size(),"p95Ms":frames[int(frames.size()*.95)],"maxMs":frames.back(),"visible":game.cloud.visible_count,"popped":game.state.popped-before_pop,"maxPellets":max_pellets,"maxRockets":max_rockets}
		results.append(data)
		print("SUSTAINED_TIER ",JSON.stringify(data))
	game.pellets.clear()
	game.rockets.clear()
	game.cloud.animate_count(0)
	var growth: Array[float] = []
	var requested := Time.get_ticks_usec()
	game.cloud.animate_count(1000000)
	var request_ms := (Time.get_ticks_usec() - requested) / 1000.0
	for frame in range(1800):
		var before := Time.get_ticks_usec()
		await RenderingServer.frame_post_draw
		growth.append((Time.get_ticks_usec() - before) / 1000.0)
		if game.cloud._grow_to < 0: break
	var complete: bool = game.cloud.visible_count == 500000 and game.cloud.count == 1000000
	growth.sort()
	var total := 0.0
	for ms in growth: total += ms
	var addition := {"requestMs":request_ms,"frames":growth.size(),"averageMs":total/growth.size(),"p95Ms":growth[int(growth.size()*.95)],"maxMs":growth.back(),"completed":complete,"visible":game.cloud.visible_count}
	print("SUSTAINED_GROWTH ",JSON.stringify(addition))
	var result := {"results":results,"growth":addition,"windowSize":str(root.size),"outputPixels":str(root.get_texture().get_image().get_size()),"windowMode":root.mode,"gpu":RenderingServer.get_video_adapter_name(),"liveTested":false}
	var file := FileAccess.open(game._qa_path("sustained-fire-profile.json"),FileAccess.WRITE)
	file.store_string(JSON.stringify(result,"  "))
	await game._quit_cleanly()
