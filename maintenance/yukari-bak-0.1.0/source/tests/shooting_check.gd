extends SceneTree

var checks: Array[Dictionary] = []
var shots: Array[Dictionary] = []

func _initialize() -> void:
	_run.call_deferred()

func _check(condition: bool, name: String) -> void:
	checks.append({"name": name, "passed": condition})

func _run() -> void:
	var game = load("res://mod/main.tscn").instantiate()
	var prefix := "user://shooting-qa-%d" % OS.get_process_id()
	game._settings_file = prefix + "-settings.json"
	game._wins_file = prefix + "-wins.json"
	root.add_child(game)
	current_scene = game
	game.set_process(false)
	await create_timer(0.7).timeout
	var player = game.player
	player.set_process(false)
	player.resume_controls()
	player.pellet_fired.connect(func(origin: Vector3, direction: Vector3, tier: int): shots.append({"origin": origin, "direction": direction, "tier": tier}))
	for tier in range(preload("res://mod/flight_state.gd").WEAPON_NAMES.size()):
		player.set_tier(tier)
		await create_timer(maxf(0.24, player.blaster_cooldown.time_left + 0.02)).timeout
		var tip: Marker3D = player._muzzle_marker()
		var gun_camera: Camera3D = player.get_node("Head/Camera/SubViewportContainer/SubViewport/CameraItem")
		var projected_tip := gun_camera.unproject_position(tip.global_position) / gun_camera.get_viewport().get_visible_rect().size
		var projected_shot: Vector2 = player.camera.unproject_position(player.muzzle_world_position()) / player.camera.get_viewport().get_visible_rect().size
		_check(projected_tip.distance_to(projected_shot) < 0.0001, "Projectile origin matches the rendered muzzle, tier %d" % tier)
		var local_muzzle: Vector3 = player.camera.to_local(player.muzzle_world_position())
		_check(local_muzzle.x > 0.05 if tier < 4 or tier == 5 else Vector2(local_muzzle.x, local_muzzle.y).length() > 0.05, "Projectile origin stays off the center reticle, tier %d" % tier)
		shots.clear()
		Input.action_press("shoot")
		player.action_shoot()
		player.action_shoot()
		Input.action_release("shoot")
		_check(shots.size() == [1, 1, 1, 32, 64, 1, 2, 18, 1, 2][tier], "Native shoot action emits one trigger's projectiles and rejects another during cooldown, tier %d" % tier)
		if tier == 3 and shots.size() == 32:
			_check(shots[0].direction.dot(shots.back().direction) < 0.9985, "Thirty-two shotgun pellets cover a spread cone")
		if tier == 4 and shots.size() == 64:
			_check(shots.slice(0, 32).all(func(shot): return shot.origin.is_equal_approx(shots[0].origin)) and shots.slice(32).all(func(shot): return shot.origin.is_equal_approx(shots[32].origin)) and shots[0].origin.distance_to(shots[32].origin) > 0.001, "Dual shotgun launches thirty-two pellets from each of two distinct bores")
		if tier == 7 and shots.size() == 18:
			var origins: Array[Vector3] = []
			var triples: bool = true
			for bore in range(6):
				var origin: Vector3 = shots[bore * 3].origin
				triples = triples and origin not in origins and shots[bore * 3 + 1].origin.is_equal_approx(origin) and shots[bore * 3 + 2].origin.is_equal_approx(origin)
				origins.append(origin)
			_check(triples, "War machine launches three pellets from every one of its six bores on one trigger")
	game.pellets.clear()
	game.cloud.set_physics_process(false)
	game.cloud.rotation = Vector3.ZERO
	game.cloud.reset_cloud(1)
	game.cloud.global_position = Vector3(0, 15, -8) - game.cloud.centers[0]
	game.state.balloons = 1
	var center: Vector3 = game.cloud.to_global(game.cloud.centers[0])
	var start := center + Vector3(0.78, 0, 3)
	var end := center + Vector3(0.78, 0, -3)
	_check(game.cloud.raycast_segment(start, end, 0.065).is_empty(), "Near-miss path clears the visible rubber")
	game.pellets.fire(start, Vector3.FORWARD, 0)
	await create_timer(0.12).timeout
	_check(game.state.balloons == 0, "Near-miss assist pops a balloon as the pellet passes beside it")
	_check(not game.burst_effect._pieces.is_empty(), "Balloon hit produces moving latex fragments")
	game.cloud.reset_cloud(1)
	game.state.balloons = 1
	var barrier := StaticBody3D.new()
	var collider := CollisionShape3D.new()
	var shape := BoxShape3D.new()
	shape.size = Vector3(4, 4, 0.1)
	collider.shape = shape
	barrier.add_child(collider)
	game.add_child(barrier)
	barrier.global_position = center + Vector3(0, 0, 1.5)
	await physics_frame
	game.pellets.fire(start, Vector3.FORWARD, 0)
	await create_timer(0.12).timeout
	_check(game.state.balloons == 1, "A solid obstacle still blocks an assisted shot")
	barrier.queue_free()
	for index in range(100):
		game.burst_effect.burst(center, Color("ef4050"), 3)
	_check(game.burst_effect._pieces.size() <= game.burst_effect.LIMIT, "Rapid burst effects stay inside their fixed pool")
	await create_timer(1.2).timeout
	_check(game.burst_effect._pieces.is_empty(), "Latex pieces expire without accumulating")
	var result := {"passed": checks.all(func(check): return check.passed), "checks": checks, "syntheticOnly": true}
	var file := FileAccess.open(game._qa_path("shooting.json"), FileAccess.WRITE)
	file.store_string(JSON.stringify(result, "  "))
	file.close()
	print("BALLOON_SHOOTING ", JSON.stringify(result))
	game._preferences_timer.stop()
	for suffix in ["-settings.json", "-settings.json.tmp", "-wins.json", "-wins.json.tmp"]:
		if FileAccess.file_exists(prefix + suffix):
			DirAccess.remove_absolute(ProjectSettings.globalize_path(prefix + suffix))
	await game._quit_cleanly(0 if result.passed else 1)
