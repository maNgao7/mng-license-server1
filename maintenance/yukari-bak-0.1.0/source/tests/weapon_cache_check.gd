extends SceneTree
## Real player scene; no main warmup, GPU, balloon cloud or bridge.
const Factory = preload("res://mod/toy_blaster.gd")
var checks: Array[Dictionary] = []

func _initialize() -> void:
	_run.call_deferred()

func _check(ok: bool, title: String) -> void:
	checks.append({"name": title, "passed": ok})

func _run() -> void:
	create_timer(20.0).timeout.connect(func(): quit(2))
	_check(DisplayServer.get_name() == "headless", "Weapon cache regression requires headless mode")
	var stage := Node3D.new()
	root.add_child(stage)
	var player = load("res://objects/player.tscn").instantiate()
	player.set_script(load("res://mod/balloon_player.gd"))
	player.weapons.assign([preload("res://weapons/blaster-repeater.tres"), preload("res://weapons/blaster.tres")])
	player.position.y = 180.0
	player._set_flying(true)
	stage.add_child(player)
	player.set_process(false)
	player.set_blocked(true)
	await create_timer(0.15).timeout
	var fallback_ids: Dictionary = {}
	for value in range(10):
		player.tier = value
		player.change_weapon()
		fallback_ids[value] = player.container.get_child(0).get_instance_id()
	_check(player._weapon_models.size() == 10 and player._weapon_cache_root.get_child_count() == 9, "Headless fallback builds each missing tier once and parks the other nine models")
	var stable := true
	var inactive := true
	var switch_us: Array[int] = []
	for pass_index in range(3):
		for value in range(10):
			player.tier = value
			var started := Time.get_ticks_usec()
			player.change_weapon()
			switch_us.append(Time.get_ticks_usec() - started)
			stable = stable and player.container.get_child_count() == 1 and player.container.get_child(0).get_instance_id() == fallback_ids[value]
			for index in player._weapon_models:
				var model: Node3D = player._weapon_models[index]
				inactive = inactive and (model.get_parent() == player.container and model.can_process() and model.visible if index == value else model.get_parent() == player._weapon_cache_root and not model.can_process() and not model.visible and not model.get_node("WeaponMotion").can_process())
	_check(stable, "Thirty repeated tier changes reuse the exact fallback instances without rebuilding or freeing")
	_check(inactive, "Only the selected model is visible and processing; all parked motion is disabled")
	# Same public handoff the main scene uses after each sequential GPU draw.
	var warm_parent := Node3D.new()
	stage.add_child(warm_parent)
	var warmed_ids: Dictionary = {}
	for value in range(10):
		var model := Factory.build(value)
		warm_parent.add_child(model)
		warmed_ids[value] = model.get_instance_id()
		player.cache_warmed_model(value, model)
	_check(warm_parent.get_child_count() == 0 and player._weapon_models.size() == 10, "Warmup handoff reparents models out of the temporary warmer into the persistent cache")
	await process_frame
	var warm_stable := true
	var motion_reset := true
	var bore_follows := true
	var animated_bore := false
	for value in [9, 7, 4, 3, 6, 0, 7, 4, 9, 3]:
		player.tier = value
		player.change_weapon()
		var model: Node3D = player.container.get_child(0)
		warm_stable = warm_stable and model.get_instance_id() == warmed_ids[value]
		var motion = model.get_node("WeaponMotion")
		motion_reset = motion_reset and motion.clock == 0.0 and motion.firing_time == 0.0 and motion.rotor_speed == 0.0 and motion.can_process() and motion.is_processing()
		var markers: Array[Marker3D] = player._muzzle_markers()
		var positions: Array[Vector3] = []
		for marker in markers:
			positions.append(marker.global_position)
			bore_follows = bore_follows and model.is_ancestor_of(marker)
		motion.shot()
		motion._process(0.04)
		for index in range(markers.size()):
			var marker := markers[index]
			if String(marker.get_parent().name).begins_with("MuzzleSocket_"):
				bore_follows = bore_follows and marker.transform.is_equal_approx(Transform3D.IDENTITY) and marker.global_position.distance_to(marker.get_parent().global_position) < 0.00001
				animated_bore = animated_bore or marker.global_position.distance_to(positions[index]) > 0.0001
	_check(warm_stable, "Repeated shotgun, dual shotgun, rotary and rocket selections reuse the exact warmed instances")
	_check(motion_reset, "Each activation restores running authored motion without stale firing or spin speed")
	_check(bore_follows and animated_bore, "Cached muzzle markers remain attached to their real animated sockets")
	var cached_models: Array = player._weapon_models.values()
	player.stop_shot_audio()
	player.sound_footsteps.stop()
	player.sound_footsteps.stream = null
	stage.queue_free()
	await process_frame
	_check(cached_models.all(func(model): return not is_instance_valid(model)), "Freeing the parent scene automatically frees every active and cached model")
	switch_us.sort()
	var result := {"passed": checks.all(func(check): return check.passed), "checks": checks, "syntheticOnly": true, "gpuUsed": false,
		"cachedSwitchMicros": {"samples": switch_us.size(), "median": switch_us[switch_us.size() / 2], "max": switch_us.back()}}
	print("BALLOON_WEAPON_CACHE ", JSON.stringify(result))
	root.get_node("Audio").shutdown()
	var deadline := Time.get_ticks_usec() + 150000
	while Time.get_ticks_usec() < deadline:
		await process_frame
	quit(0 if result.passed else 1)
