extends SceneTree
## Actual scene, small local balloon fixture; no renderer, bridge or LIVE session.

var checks: Array[Dictionary] = []

func _initialize() -> void:
	_run.call_deferred()

func _check(ok: bool, title: String) -> void:
	checks.append({"name": title, "passed": ok})

func _snapshot(game) -> Array:
	return [game.get_instance_id(), game.state.get_instance_id(), game._ws.get_instance_id(),
		game.house.get_instance_id(), game.state.balloons, game.state.height, game.state.popped,
		game.state.weapon_tier, game.state.weapon_progress, game._wins, game.home.phase,
		game.home.elapsed, game._deferred_actions.duplicate(true), game.state._seen.duplicate()]

func _key(code: Key, pressed: bool) -> void:
	var event := InputEventKey.new()
	event.keycode = code
	event.physical_keycode = code
	event.pressed = pressed
	Input.parse_input_event(event)

func _run() -> void:
	create_timer(25.0).timeout.connect(func(): quit(2))
	_check(DisplayServer.get_name() == "headless", "Narrow regression requires headless mode")
	var game = load("res://mod/main.tscn").instantiate()
	var prefix := "user://player-recovery-local-%d" % OS.get_process_id()
	game._settings_file = prefix + "-settings.json"
	game._wins_file = prefix + "-wins.json"
	game.state.balloons = 64
	root.add_child(game)
	current_scene = game
	game.set_process(false)
	game.set_physics_process(false)
	game.cloud.set_physics_process(false)
	var player = game.player
	player.set_process(false)
	player.set_window_focused(true)
	player.resume_controls()
	await create_timer(0.2).timeout
	_check(game._apply_action("upgrade_weapon", 1, "recovery-accepted-once"), "Normal action entry accepts a local progression event")
	await create_timer(0.15).timeout
	var before := _snapshot(game)
	var expected := Vector3(0.0, 1.3, 18.0)
	var original_children := root.get_child_count()
	for flight in [false, true]:
		player._set_flying(flight)
		player.position = Vector3(20000.0, -15.0, 20000.0)
		player.velocity = Vector3(90.0, -4000.0, -80.0)
		player.movement_velocity = Vector3(30.0, 0.0, 20.0)
		player.gravity = 4000.0
		player.rotation_target = Vector3(0.2, 0.7, 0.0)
		player.rotation = Vector3(0.8, 0.7, -0.9)
		player._process(1.0 / 60.0)
		_check(player.global_position.is_equal_approx(expected) and player.velocity == Vector3.ZERO and player.movement_velocity == Vector3.ZERO and player.gravity == 0.0,
			"Void recovery returns %s to the original above-ground garden approach with no residual velocity" % ("flight" if flight else "walking"))
		_check(player.flying == flight and player.global_basis.y.is_equal_approx(Vector3.UP) and player.rotation_target.is_equal_approx(Vector3(0.2, 0.7, 0.0)), "Recovery retains flight mode and finite aim while removing body tilt")
		await process_frame
		_check(current_scene == game and _snapshot(game) == before and root.get_child_count() == original_children, "Recovery preserves the actual scene, round, progression, accepted IDs and sole socket")
	# Cross the starter's reload threshold during its own native movement call.
	player._set_flying(false)
	player.position = Vector3(20000.0, -5.0, 20000.0)
	player.velocity = Vector3(0.0, -4000.0, 0.0)
	player.gravity = 4000.0
	await process_frame
	player._process(1.0 / 60.0)
	_check(player.global_position.is_equal_approx(expected) and current_scene == game, "A single fast native movement step across -10 uses the recovery hook instead of reloading")
	await process_frame
	_check(current_scene == game and _snapshot(game) == before and not game._apply_action("upgrade_weapon", 1, "recovery-accepted-once"), "After the deferred frame, the same scene and duplicate-event rejection remain intact")
	# Invalid look/velocity state is repaired before native transforms or rays run.
	player.rotation_target = Vector3(NAN, INF, NAN)
	player.movement_velocity = Vector3(INF, 0.0, NAN)
	player.gravity = INF
	player._process(1.0 / 60.0)
	_check(player.global_transform.is_finite() and player.rotation_target.is_finite() and player.camera.transform.is_finite() and player.container.transform.is_finite() and player.velocity == Vector3.ZERO,
		"Invalid motion and rotation are cleared before entering native movement")
	var stable_pose: Transform3D = player.global_transform
	for invalid_delta in [NAN, INF, -INF, -0.1, 0.0]:
		player._process(invalid_delta)
	_check(player.global_transform == stable_pose and player.velocity.is_finite() and player.container.transform.is_finite(), "Non-finite, negative and zero deltas cannot poison movement or the view model")
	# Walk and jump using the normal input/controller path over real world collision.
	player.rotation_target = Vector3(0.2, 0.0, 0.0)
	player.rotation = Vector3.ZERO
	player.position = Vector3(0.0, 0.15, 18.0)
	await physics_frame
	Input.action_press("move_right")
	var motion_samples: Array[int] = []
	for frame in range(24):
		await process_frame
		var started := Time.get_ticks_usec()
		player._process(1.0 / 60.0)
		motion_samples.append(Time.get_ticks_usec() - started)
	Input.action_release("move_right")
	_check(player.position.x > 0.1 and player.velocity.x > 1.0 and player.is_on_floor(), "WASD still walks over the actual neighborhood floor after recovery")
	_check(player.container.position.distance_to(player.container_offset) > 0.005 and player.container.position.is_finite(), "Native velocity-driven gun sway still moves the view model while walking")
	player.action_jump()
	_check(player.gravity < 0.0, "The native grounded jump remains available")
	player._set_flying(true)
	_key(KEY_SPACE, true)
	var hover_y: float = player.position.y
	for frame in range(12):
		await process_frame
		player._process(1.0 / 60.0)
	_key(KEY_SPACE, false)
	_check(player.flying and player.position.y > hover_y + 0.2, "Held Space still ascends in preserved flight mode")
	player._process(1.0)
	_check(player.global_transform.is_finite() and player.velocity.is_finite() and player.container.transform.is_finite(), "A long frame keeps native movement and weapon interpolation finite")
	var weapon_motion = player.container.get_child(0).get_node("WeaponMotion")
	_check(weapon_motion.is_processing() and player.container.get_child_count() > 0 and not player._muzzle_markers().is_empty(), "Authored gun motion, weapon model and real muzzle sockets remain enabled")
	_check(_snapshot(game) == before and game.Rules.MAX_HEIGHT == 180.0, "Player motion does not change the house altitude limit or match state")
	motion_samples.sort()
	var result := {"passed": checks.all(func(check): return check.passed), "checks": checks, "syntheticOnly": true,
		"actualScene": "res://mod/main.tscn", "balloonFixture": 64, "gpuUsed": false, "liveConnected": false,
		"motionMicros": {"samples": motion_samples.size(), "median": motion_samples[motion_samples.size() / 2], "max": motion_samples.back()}}
	print("BALLOON_PLAYER_RECOVERY ", JSON.stringify(result))
	await game._quit_cleanly(0 if result.passed else 1)
