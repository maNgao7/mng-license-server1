extends SceneTree

func _initialize() -> void:
	_run.call_deferred()

func _run() -> void:
	var game = load("res://mod/main.tscn").instantiate()
	root.add_child(game)
	current_scene = game
	await create_timer(1.0).timeout
	# Keep this a near-field audio regression even with the new 120 m opening;
	# the separate smoke test covers long-distance marble flight from the garden.
	game.player._set_flying(true)
	game.player.global_position = Vector3(0, game.Rules.INITIAL_HEIGHT + 6.0, 18)
	var master := AudioServer.get_bus_index(&"Master")
	var recording := AudioEffectRecord.new()
	var effect_slot := AudioServer.get_bus_effect_count(master)
	AudioServer.add_bus_effect(master, recording)
	recording.set_recording_active(true)
	var passed := true
	# Leave room below the logical cap for addition/audio fixtures.
	game.state.balloons -= 100
	game.cloud.set_count(game.state.balloons)
	var previous_bubbles: int = game._bubble_index
	game._apply_action("add_balloons", 1, "qa-one-bubble")
	await create_timer(0.14).timeout
	passed = passed and game._bubble_index == previous_bubbles + 1
	game._apply_action("add_balloons", 20, "qa-many-bubbles")
	await create_timer(0.5).timeout
	passed = passed and game._bubble_index == previous_bubbles + 21
	game._apply_action("add_balloons", 20, "qa-many-bubbles")
	await create_timer(0.14).timeout
	passed = passed and game._bubble_index == previous_bubbles + 21
	# Keep source and listener near each other while checking four sound tiers.
	# Grounded lift is covered separately; it must not move the target between
	# tier assertions in this deliberately short audio capture.
	game.set_physics_process(false)
	game.cloud.set_physics_process(false)
	var tier_pops: Array[Dictionary] = []
	for level in [0, 2, 3, 4]:
		game.player.set_tier(level)
		await create_timer(0.35).timeout
		var nearest: Vector3 = game.cloud.centers[0]
		for point: Vector3 in game.cloud.centers:
			if point.z > nearest.z:
				nearest = point
		game.player.global_position = game.cloud.to_global(nearest) + Vector3(0, -1.5, 12)
		game.player.camera.look_at(game.cloud.to_global(nearest))
		var previous: int = game.state.popped
		Input.action_press("shoot")
		await create_timer(0.28 if level == 4 else 0.06).timeout
		Input.action_release("shoot")
		await create_timer(0.88).timeout
		# The frozen story normally dispatches this queue on its physics tick.
		# Flush its real audio path explicitly for this stationary-source capture.
		game._play_pending_pop()
		await create_timer(0.12).timeout
		passed = passed and game.state.popped > previous
		tier_pops.append({"tier": level, "popped": game.state.popped - previous})
	for voice: AudioStreamPlayer3D in game._pop_sounds:
		passed = passed and (voice.stream == null or voice.stream == game.POP_SOUND) and voice.pitch_scale == 1.0
	recording.set_recording_active(false)
	var clip := recording.get_recording()
	passed = passed and clip != null and clip.get_length() > 4.0 and game._pop_index >= 4
	if clip != null:
		passed = clip.save_to_wav(game._qa_path("game-sound.wav")) == OK and passed
	AudioServer.remove_bus_effect(master, effect_slot)
	print("BALLOON_SOUND ", JSON.stringify({"passed": passed, "pops": game.state.popped, "audibleGroups": game._pop_index, "tierPops": tier_pops}))
	await game._quit_cleanly(0 if passed else 1)
