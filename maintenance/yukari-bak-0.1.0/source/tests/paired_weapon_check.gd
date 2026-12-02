extends SceneTree

const Rules = preload("res://mod/flight_state.gd")
var checks: Array[Dictionary] = []
var shots: Array[Dictionary] = []
var rates: Array[Dictionary] = []
var game
var player

func _initialize() -> void:
	_run.call_deferred()

func _check(value: bool, label: String) -> void:
	checks.append({"name": label, "passed": value})

func _release() -> void:
	Input.action_release("shoot")
	player._process(0.000001)

func _select(tier: int) -> void:
	_release()
	player.set_tier(tier)
	# A cold first scene frame may spend longer importing/preparing resources
	# than the tween duration. Wait on the actual model, not one wall-clock nap.
	for frame in range(120):
		if player._model_tier == tier and player.container.get_child_count() > 0:
			break
		await process_frame
	_check(player._model_tier == tier and player.container.get_child_count() > 0,
		"Tier %d model finishes changing before its fixture is exercised" % tier)
	player.set_window_focused(true)
	player.resume_controls()
	player.global_position = Vector3(0, 250, 30)
	player.rotation = Vector3.ZERO
	player.camera.rotation = Vector3.ZERO
	player._set_flying(true)
	player.velocity = Vector3.ZERO
	player.container.position = player.container_offset
	game.pellets.clear()
	shots.clear()

func _rotating_pairs(tier: int) -> void:
	await _select(tier)
	var model: Node3D = player.container.get_child(0)
	var sockets := model.find_children("MuzzleSocket_*", "Node3D", true, false)
	sockets.sort_custom(func(a, b): return String(a.name).naturalnocasecmp_to(String(b.name)) < 0)
	var motion = model.get_node("WeaponMotion")
	motion.set_process(false)
	var markers: Array[Marker3D] = player._muzzle_markers()
	var expected_count := 2 if tier == 6 else 6
	var per_bore := 1 if tier == 6 else 3
	_check(sockets.size() == expected_count and markers.size() == expected_count,
		"Tier %d has exactly %d authored sockets and cached markers" % [tier, expected_count])
	_check(motion.rotors.size() == expected_count and motion.tips.size() == expected_count * 2,
		"Tier %d counts only authored rotor and free-tip pivots" % tier)
	if sockets.size() != expected_count or markers.size() != expected_count:
		return
	var bind_positions: Array[Vector3] = []
	for index in range(expected_count):
		bind_positions.append(markers[index].global_position)
		_check(markers[index].get_parent() == sockets[index] and markers[index].transform.is_equal_approx(Transform3D.IDENTITY),
			"Tier %d marker %d is an identity child of its rotating bore" % [tier, index])
	motion.shot()
	motion._process(0.04)
	for index in range(expected_count):
		_check(markers[index].global_position.distance_to(sockets[index].global_position) < 0.00001
			and markers[index].global_position.distance_to(bind_positions[index]) > 0.0001
			and player._muzzle_markers()[index] == markers[index],
			"Tier %d cached marker %d follows actual rotor motion without a bind-pose copy" % [tier, index])
	for viewport_size in [Vector2i(1280, 720), Vector2i(1000, 800)]:
		root.content_scale_size = viewport_size
		await process_frame
		for fov in [56.0, 80.0]:
			player.camera.fov = fov
			# Every war-machine trigger must fire all six bores, three pellets each.
			for trigger in range(3):
				motion.shot()
				motion._process(0.025)
				var target: Vector3 = player.aim_point()
				var expected_origins: Array[Vector3] = []
				for bore in range(expected_count):
					expected_origins.append(player.muzzle_world_position(0.85, bore))
				var voice_before: int = player._next_shot_voice
				shots.clear()
				Input.action_press("shoot")
				player._process(0.000001)
				player.action_shoot()
				_check(shots.size() == expected_count * per_bore and player._next_shot_voice == (voice_before + 1) % 8,
					"Tier %d trigger %d emits its full salvo with one audio voice at %s FOV%d" % [tier, trigger, viewport_size, fov])
				if shots.size() == expected_count * per_bore:
					var origins_match := true
					var inside_cone := true
					var crossings: Array[Vector3] = []
					for pellet in range(shots.size()):
						var shot: Dictionary = shots[pellet]
						var bore: int = pellet / per_bore
						origins_match = origins_match and shot.origin.distance_to(expected_origins[bore]) < 0.00001
						var normal: Vector3 = player.camera.global_basis.z
						var travel: float = (target - shot.origin).dot(normal) / shot.direction.dot(normal)
						var crossing: Vector3 = shot.origin + shot.direction * travel
						if pellet % per_bore == 0:
							crossings.append(crossing)
						var cone_radius: float = -player.camera.to_local(target).z * Rules.SPREAD[tier]
						if pellet % per_bore == 0:
							inside_cone = inside_cone and travel > 0.0 and crossing.distance_to(target) <= cone_radius * (1.4 if tier == 7 else 1.05) + 0.0001
						else:
							var primary: Vector3 = shots[bore * per_bore].direction
							inside_cone = inside_cone and primary.angle_to(shot.direction) <= asin(0.024) + 0.0001
					var distinct: bool = true
					for bore in range(expected_count):
						for other in range(bore):
							distinct = distinct and expected_origins[bore].distance_to(expected_origins[other]) > 0.001 and crossings[bore].distance_to(crossings[other]) > 0.001
					_check(origins_match and distinct, "Tier %d salvo uses every distinct rotating muzzle projection" % tier)
					_check(inside_cone, "Tier %d complete salvo remains inside its bounded camera-facing cone" % tier)
				_release()

func _cadence(tier: int, fps: int) -> void:
	await _select(tier)
	var cooldown: float = Rules.COOLDOWNS[tier]
	var per_trigger: int = 2 if tier == 6 else 18
	Input.action_press("shoot")
	# A long idle frame must not be accumulated as held-trigger credit.
	player._process(0.4)
	_check(shots.size() == per_trigger, "Tier %d first click after idle is one complete trigger at %d FPS" % [tier, fps])
	var max_per_frame := 0
	for frame in range(fps):
		var before := shots.size()
		player._process(1.0 / fps)
		game.pellets._physics_process(1.0 / fps)
		max_per_frame = maxi(max_per_frame, shots.size() - before)
	var triggers := int(shots.size() / per_trigger)
	var expected_triggers := 1 + int(floor(1.0 / cooldown))
	_check(absi(triggers - expected_triggers) <= 1 and shots.size() % per_trigger == 0 and max_per_frame <= per_trigger * 3,
		"Tier %d sustained cadence stays within one scheduled trigger and three salvos per frame at %d FPS" % [tier, fps])
	_check(game.pellets.active_count() <= 384 and player._shot_players.size() == 8,
		"Tier %d sustained fire stays inside projectile and audio pools at %d FPS" % [tier, fps])
	rates.append({"tier": tier, "fps": fps, "seconds": 1.0, "triggers": triggers, "expectedTriggers": expected_triggers, "pelletsPerTrigger": per_trigger, "maxPelletsPerFrame": max_per_frame, "activePellets": game.pellets.active_count()})
	var before := shots.size()
	player._process(3.0)
	_check(shots.size() - before <= per_trigger * 3 and (shots.size() - before) % per_trigger == 0,
		"Tier %d stalled frame cannot create an unbounded catch-up burst at %d FPS" % [tier, fps])
	_release()
	player._process(3.0)
	_check(player._rapid_fire_budget == 0.0 and not player._rapid_trigger_held,
		"Tier %d idle drops fractional fire credit at %d FPS" % [tier, fps])
	before = shots.size()
	Input.action_press("shoot")
	player._process(0.4)
	_check(shots.size() == before + per_trigger, "Tier %d next click after a stall is one complete salvo at %d FPS" % [tier, fps])
	_release()

func _cleanup_paths() -> void:
	await _select(7)
	Input.action_press("shoot")
	player._process(0.000001)
	player.set_blocked(true)
	var before := shots.size()
	player._process(0.5)
	_check(shots.size() == before and player._rapid_fire_budget == 0.0 and not player._rapid_trigger_held,
		"Blocking controls clears held-trigger credit and prevents paired fire")
	_release()
	player.resume_controls()
	Input.action_press("shoot")
	player._process(0.000001)
	player.set_window_focused(false)
	before = shots.size()
	player._process(0.5)
	_check(shots.size() == before and not Input.is_action_pressed("shoot") and player._rapid_fire_budget == 0.0 and not player._rapid_trigger_held,
		"Focus loss releases the trigger and clears fire credit by the next frame")
	player.set_window_focused(true)
	Input.action_press("shoot")
	player._process(0.5)
	_check(shots.size() == before and not player.mouse_captured, "Focus return alone cannot resume held rapid fire")
	var click := InputEventMouseButton.new()
	click.button_index = MOUSE_BUTTON_LEFT
	click.pressed = true
	player._unhandled_input(click)
	player._process(0.5)
	_check(shots.size() == before and player._suppress_fire_until_release, "The cursor recapture click cannot fire a pair")
	click.pressed = false
	player._input(click)
	_release()
	Input.action_press("shoot")
	player._process(0.000001)
	_check(shots.size() == before + 18, "An explicit fresh click after focus recovery emits one eighteen-pellet salvo")
	_release()
	# A logical tier can change before its model tween finishes. Never shoot
	# the old six-bore model using the new two-bore cadence.
	player.set_tier(6)
	before = shots.size()
	Input.action_press("shoot")
	player._process(0.000001)
	_check(player._model_tier == 7 and shots.size() == before and player._rapid_fire_budget == 0.0,
		"A pending tier/model tween suppresses firing from the previous model")
	_release()
	await create_timer(0.16).timeout
	Input.action_press("shoot")
	player._process(0.000001)
	_check(shots.size() == before + 2 and shots.back().tier == 6, "The replacement model resumes with one pair at its own tier")
	var old_markers: Array[Marker3D] = player._muzzle_markers().duplicate()
	game._apply_action("restart_round", 1, "paired-explicit-restart")
	before = shots.size()
	player._process(0.000001)
	_check(game.pellets.active_count() == 0 and shots.size() == before and player._rapid_fire_budget == 0.0,
		"Round reset clears active pellets and pending rapid credit while the old model is replaced")
	_release()
	await create_timer(0.16).timeout
	_check(player.tier == 0 and player._model_tier == 0 and player._fire_pair == 0 and player._muzzle_markers().size() == 1
		and old_markers.all(func(marker): return is_instance_valid(marker) and not player.container.is_ancestor_of(marker)),
		"Explicit restart restores one tier-zero muzzle, pair zero and no stale cached marker")
	player.stop_shot_audio()
	_check(player._shot_players.all(func(voice): return not voice.playing and voice.stream == null), "Shot audio cleanup releases every bounded voice")

func _run() -> void:
	create_timer(30.0).timeout.connect(func(): quit(2))
	game = load("res://mod/main.tscn").instantiate()
	var prefix := "user://paired-weapon-qa-%d" % OS.get_process_id()
	game._settings_file = prefix + "-settings.json"
	game._wins_file = prefix + "-wins.json"
	root.add_child(game)
	current_scene = game
	game.set_process(false)
	game.set_physics_process(false)
	player = game.player
	player.set_process(false)
	player.set_physics_process(false)
	player.aim_cloud = null
	game.cloud.set_physics_process(false)
	game.cloud.reset_cloud(0)
	game.pellets.set_physics_process(false)
	player.pellet_fired.connect(func(origin: Vector3, direction: Vector3, tier: int): shots.append({"origin": origin, "direction": direction, "tier": tier}))
	await _rotating_pairs(6)
	await _rotating_pairs(7)
	for tier in [6, 7]:
		for fps in [30, 60, 144]:
			await _cadence(tier, fps)
	await _cleanup_paths()
	_check(game._requested_live.is_empty() and not game._was_open, "No LIVE session was opened")
	_release()
	game.pellets.clear()
	game._preferences_timer.stop()
	for suffix in ["-settings.json", "-settings.json.tmp", "-wins.json", "-wins.json.tmp"]:
		if FileAccess.file_exists(prefix + suffix):
			DirAccess.remove_absolute(ProjectSettings.globalize_path(prefix + suffix))
	var result := {"passed": checks.all(func(item): return item.passed), "checks": checks, "rates": rates, "syntheticOnly": true, "liveEventsTested": false}
	var report := FileAccess.open(game._qa_path("paired-weapon-check.json"), FileAccess.WRITE)
	report.store_string(JSON.stringify(result, "  "))
	report.close()
	print("BALLOON_PAIRED_WEAPON ", JSON.stringify(result))
	await game._quit_cleanly(0 if result.passed else 1)
