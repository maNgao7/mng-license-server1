extends SceneTree

func _initialize() -> void:
	create_timer(45.0).timeout.connect(func(): quit(1))
	_run.call_deferred()

func _run() -> void:
	var game = load("res://mod/main.tscn").instantiate()
	game._settings_file = "user://physics-performance-isolated.json"
	game._wins_file = "user://physics-performance-wins-isolated.json"
	if "--low-opening" in OS.get_cmdline_user_args():
		game.state.height = 2.0
		game.state.balloons = 320
	if "--small-cloud" in OS.get_cmdline_user_args():
		game.state.balloons = 320
	root.add_child(game)
	current_scene = game
	game.player.set_blocked(true)
	game.overview_active = true
	game.overview.current = true
	game.player.camera.current = false
	game.player.get_node("Head/Camera/SubViewportContainer").hide()
	game.state.balloons = game.Rules.MAX_BALLOONS
	game.cloud.set_count(game.Rules.MAX_BALLOONS)
	await create_timer(3.0).timeout
	if "--shadows4k" in OS.get_cmdline_user_args():
		RenderingServer.directional_shadow_atlas_set_size(4096, true)
		await create_timer(1.0).timeout
	if "--hide-hud" in OS.get_cmdline_user_args():
		game._hud.hide()
	var hit_times: Array[float] = []
	game.pellets.balloon_hit.disconnect(game._on_balloon_hit)
	game.pellets.balloon_hit.connect(func(point: Vector3, color: Color, removed: int):
		var started := Time.get_ticks_usec()
		game._on_balloon_hit(point, color, removed)
		hit_times.append(float(Time.get_ticks_usec() - started) / 1000.0)
	)
	var samples: Array[float] = []
	var long_frames: Array[Dictionary] = []
	var began := Time.get_ticks_usec()
	var next_shot := began
	var peak_pellets := 0
	var bounded := true
	var fired := [0, 0]
	while Time.get_ticks_usec() - began < 6000000:
		var before := Time.get_ticks_usec()
		var phase := 0 if before - began < 3000000 else 1
		var tier := 2 if phase == 0 else 4
		if before >= next_shot and not game.cloud.centers.is_empty():
			var target: Vector3 = game.cloud.to_global(game.cloud.centers[(samples.size() * 73) % game.cloud.centers.size()])
			if game.pellets.fire(target + Vector3(0, 0, 5), Vector3.FORWARD, tier):
				fired[phase] += 1
			next_shot = before + int(game.Rules.COOLDOWNS[tier] * 1000000.0)
		await process_frame
		peak_pellets = maxi(peak_pellets, game.pellets.active_count())
		bounded = bounded and peak_pellets <= game.pellets.LIMIT and game.cloud.visible_count <= game.cloud.MAX_VISIBLE and game.state.balloons <= game.Rules.MAX_BALLOONS
		var elapsed := float(Time.get_ticks_usec() - before) / 1000.0
		samples.append(elapsed)
		if elapsed > 50.0:
			long_frames.append({"frame": samples.size(), "ms": elapsed, "popped": game.state.popped, "tier": tier})
	samples.sort()
	var total := 0.0
	for sample in samples:
		total += sample
	var result := {"averageMs": total / samples.size(), "p95Ms": samples[int(samples.size() * 0.95)], "maximumMs": samples.back(), "frames": samples.size(), "visibleBalloons": game.cloud.visible_count, "logicalBalloons": game.state.balloons, "durationSeconds": float(Time.get_ticks_usec() - began) / 1000000.0, "shotsByTier": fired, "peakPellets": peak_pellets, "boundedPools": bounded, "popped": game.state.popped, "gpu": RenderingServer.get_video_adapter_name(), "syntheticOnly": true}
	var motion = game.cloud.motion
	var minimum_gap := INF
	var maximum_offset := 0.0
	for slot in game.cloud._slots:
		maximum_offset = maxf(maximum_offset, motion.offsets[slot].length())
		for other in motion._neighbours[slot]:
			if other > slot and motion._active[other] != 0:
				var distance: float = (motion._rest[slot] + motion.offsets[slot] - motion._rest[other] - motion.offsets[other]).length()
				minimum_gap = minf(minimum_gap, distance - motion._radii[slot] - motion._radii[other])
	result["minimumEnvelopeGapMetres"] = minimum_gap
	result["maximumIndividualOffsetMetres"] = maximum_offset
	result["longFrames"] = long_frames
	result["lastCloudBlastMs"] = game.cloud.last_blast_microseconds / 1000.0
	result["maximumHitHandlerMs"] = hit_times.max() if not hit_times.is_empty() else 0.0
	result["warmCamera"] = game.get_meta("warm_camera_position", "unknown")
	result["warmPoint"] = game.get_meta("warm_effect_position", "unknown")
	result["warmVisible"] = game.get_meta("warm_effect_visible", false)
	result["passed"] = result.averageMs < 35.0 and result.p95Ms < 50.0 and result.maximumMs < 180.0 and fired[0] >= 20 and fired[1] >= 40 and result.popped > 0 and bounded and game.pellets.MAX_CONTACTS_PER_STEP == 32 and minimum_gap > -0.004 and maximum_offset < 0.2
	var file := FileAccess.open(game._qa_path("physics-performance.json"), FileAccess.WRITE)
	file.store_string(JSON.stringify(result, "  "))
	file.close()
	print("BALLOON_PHYSICS_PERFORMANCE ", JSON.stringify(result))
	await game._quit_cleanly(0 if result.passed else 1)
