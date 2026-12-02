extends SceneTree
## Native offline source/PCK probe: up to 12 measured seconds / 900 frames.
## No frame discard. Real player movement, aiming, firing, model tween and GPU.
## BALLOON_QA_DIR redirects artifacts; -- --probe-label=source selects filename.

const TIERS := [3, 4, 6, 7, 9]
const MAX_FRAMES := 900
const MAX_SECONDS := 12.0
var game: Node
var results: Array[Dictionary] = []
var prefix := ""
var label := "source"
var started := 0
var measured_start := 0
var shot_events := 0
var shot_frame := -1
var current_frame := -1
var first_fire_usec := 0
var hashes: Dictionary = {}
var initial_point := Vector3.ZERO
var folder := ""
var finished := false

func _initialize() -> void:
	started = Time.get_ticks_usec()
	_run.call_deferred()

func _sources() -> Dictionary:
	var value := {}
	for path in ["mod/main.gd", "mod/balloon_cloud.gd", "mod/balloon_motion.gd", "mod/balloon_player.gd", "mod/pellet_pool.gd", "mod/rocket_pool.gd", "mod/flight_state.gd", "mod/toy_blaster.gd", "mod/balloon_burst.gd", "mod/art/latex_fragment.gdshader", "tools/moving-fire-profile.gd"]:
		value[path] = FileAccess.get_sha256("res://" + path)
	return value

func _shot(_origin: Vector3, _direction: Vector3, _tier: int) -> void:
	shot_events += 1
	if shot_frame < 0:
		shot_frame = current_frame
		first_fire_usec = Time.get_ticks_usec()

func _stats(values: Array[float]) -> Dictionary:
	if values.is_empty(): return {}
	var sorted := values.duplicate()
	sorted.sort()
	var total := 0.0
	for value in values: total += value
	return {"averageMs": total / values.size(), "p95Ms": sorted[mini(sorted.size()-1, int(sorted.size()*0.95))], "maxMs": sorted.back()}

func _release() -> void:
	for action in ["shoot", "move_left", "move_right", "move_forward", "move_back", "jump"]:
		Input.action_release(action)

func _aim(phase: float) -> void:
	var bounds: AABB = game.cloud.visual_bounds()
	var center := bounds.get_center()
	# Sweep across the actual surface while Kenney's controller moves the player.
	var target: Vector3 = game.cloud.to_global(center + Vector3(sin(phase*1.7)*bounds.size.x*0.13, sin(phase*1.1)*bounds.size.y*0.08, bounds.size.z*0.28))
	var flat := Vector3(target.x, game.player.global_position.y, target.z)
	game.player.look_at(flat)
	game.player.camera.look_at(target)
	game.player.rotation_target.x = game.player.camera.rotation.x
	game.player.rotation_target.y = game.player.rotation.y

func _run() -> void:
	for arg in OS.get_cmdline_user_args():
		if arg.begins_with("--probe-label="): label = arg.get_slice("=", 1).validate_filename()
	folder = OS.get_environment("BALLOON_QA_DIR")
	if folder.is_empty(): folder = ProjectSettings.globalize_path("res://qa")
	DirAccess.make_dir_recursive_absolute(folder)
	if DisplayServer.get_name() == "headless":
		printerr("MOVING_FIRE_ERROR: native display required")
		quit(2)
		return
	create_timer(60.0).timeout.connect(func():
		if not finished:
			printerr("MOVING_FIRE_ERROR: startup/probe watchdog expired")
			_release()
			quit(2))
	hashes = _sources()
	game = load("res://mod/main.tscn").instantiate()
	prefix = "user://moving-fire-%d-%d" % [OS.get_process_id(), Time.get_ticks_usec()]
	game._settings_file = prefix + "-settings.json"
	game._wins_file = prefix + "-wins.json"
	game._socket_retry = 1000000.0
	root.add_child(game)
	while game._warming: await process_frame
	# Keep the exact window/output warmed by main. A post-warm resize would
	# measure OS/viewport reallocation together with the first gameplay frame.
	Engine.max_fps = 120
	game.set_process_input(false)
	game.set_process_unhandled_key_input(false)
	game.player.set_process_input(false)
	game.player.set_process_unhandled_input(false)
	game.overview_active = false
	game.overview.current = false
	game.player.camera.current = true
	game.player._set_flying(true)
	var bounds: AABB = game.cloud.visual_bounds()
	game.player.global_position = game.cloud.to_global(bounds.get_center() + Vector3(0, 0, bounds.size.z*0.5+7.0)) - Vector3(0, 1.5, 0)
	initial_point = game.player.global_position
	game.player.pellet_fired.connect(_shot)
	_release()
	seed(27419)
	var startup_seconds := (Time.get_ticks_usec()-started)/1000000.0
	print("MOVING_FIRE_METHOD ", JSON.stringify({"tiers": TIERS, "maxSeconds": MAX_SECONDS, "maxFrames": MAX_FRAMES, "discardedFrames": 0, "startupSeconds": startup_seconds, "nativePlayerController": true, "liveTested": false}))
	measured_start = Time.get_ticks_usec()
	var total_frames := 0
	for tier in TIERS:
		var phase_start := Time.get_ticks_usec()
		var frame_start := phase_start
		var position_before: Vector3 = game.player.global_position
		var basis_before: Basis = game.player.camera.global_basis
		var popped_before: int = game.state.popped
		shot_events = 0
		shot_frame = -1
		first_fire_usec = 0
		current_frame = 0
		var model_was: int = game.player._model_tier
		game.state.weapon_tier = tier
		game.state.weapon_progress = 0
		var tier_call := Time.get_ticks_usec()
		game.player.set_tier(tier)
		var set_tier_ms := (Time.get_ticks_usec()-tier_call)/1000.0
		game.player.blaster_cooldown.stop()
		game.player.window_focused = true
		game.player._resume_requires_click = false
		game.player.set_blocked(false)
		game.player._suppress_fire_until_release = false
		Input.action_press("shoot")
		Input.action_press("move_right")
		var frames: Array[Dictionary] = []
		var times: Array[float] = []
		var model_frame := -1
		var peak_pellets := 0
		var peak_rockets := 0
		var sync_ok := true
		for frame in range(180):
			if total_frames >= MAX_FRAMES or (Time.get_ticks_usec()-measured_start)/1000000.0 >= MAX_SECONDS: break
			current_frame = frame
			var phase := (Time.get_ticks_usec()-measured_start)/1000000.0
			_aim(phase)
			await RenderingServer.frame_post_draw
			var now := Time.get_ticks_usec()
			var ms := (now-frame_start)/1000.0
			times.append(ms)
			if model_frame < 0 and game.player._model_tier == tier: model_frame = frame
			peak_pellets = maxi(peak_pellets, game.pellets.active_count())
			peak_rockets = maxi(peak_rockets, game.rockets.active_count())
			sync_ok = sync_ok and game.state.balloons == game.cloud.count and absi(game.cloud.visible_count*game.cloud._visual_weight-game.cloud.count) <= 1
			frames.append({"frame": frame, "ms": ms, "processMs": Performance.get_monitor(Performance.TIME_PROCESS)*1000.0, "physicsMs": Performance.get_monitor(Performance.TIME_PHYSICS_PROCESS)*1000.0, "modelTier": game.player._model_tier, "shotEvents": shot_events, "logical": game.cloud.count, "visible": game.cloud.visible_count, "player": str(game.player.global_position), "camera": str(game.player.camera.global_rotation)})
			total_frames += 1
			frame_start = now
			if (now-phase_start)/1000000.0 >= MAX_SECONDS/TIERS.size(): break
		_release()
		var moved: float = position_before.distance_to(game.player.global_position)
		var turned: float = basis_before.get_rotation_quaternion().angle_to(game.player.camera.global_basis.get_rotation_quaternion())
		var data := {"tier": tier, "name": game.Rules.WEAPON_NAMES[tier], "frames": frames, "frameCount": frames.size(), "timing": _stats(times), "modelWas": model_was, "modelReadyFrame": model_frame, "setTierMs": set_tier_ms, "firstShotFrame": shot_frame, "firstShotLatencyMs": (first_fire_usec-phase_start)/1000.0 if first_fire_usec > 0 else -1.0, "shotEvents": shot_events, "actualRemoved": game.state.popped-popped_before, "movementMetres": moved, "cameraRadians": turned, "peakPellets": peak_pellets, "peakRockets": peak_rockets, "synchronized": sync_ok}
		results.append(data)
		var brief := data.duplicate()
		brief.erase("frames")
		var peak_frames := frames.duplicate()
		peak_frames.sort_custom(func(a, b): return a.ms > b.ms)
		brief["peakFrames"] = peak_frames.slice(0, mini(3, peak_frames.size()))
		print("MOVING_FIRE_TIER ", JSON.stringify(brief))
	await _finish(startup_seconds, total_frames)

func _finish(startup_seconds: float, total_frames: int) -> void:
	finished = true
	_release()
	game.player.set_process(false)
	game.player.release_cursor()
	game._preferences_timer.stop()
	var after := _sources()
	var covered := results.size() == TIERS.size() and results.all(func(item): return item.frameCount > 0 and item.shotEvents > 0 and item.actualRemoved > 0 and item.movementMetres > 1.0 and item.cameraRadians > 0.01 and item.synchronized and item.modelReadyFrame >= 0)
	var performance_passed := results.size() == TIERS.size() and results.all(func(item): return not item.timing.is_empty() and item.timing.maxMs < 50.0)
	var result := {"passed": covered and hashes == after and performance_passed, "coveragePassed": covered, "performancePassed": performance_passed, "performanceCriterion": "Every measured frame strictly below 50 ms; no cold frames discarded", "sourceStable": hashes == after, "sourceHashes": hashes, "sourceHashesAfter": after, "results": results, "frames": total_frames, "measuredSeconds": (Time.get_ticks_usec()-measured_start)/1000000.0, "startupSeconds": startup_seconds, "discardedFrames": 0, "windowSize": str(root.size), "outputPixels": str(root.get_texture().get_size()), "windowMode": root.mode, "gpu": RenderingServer.get_video_adapter_name(), "engine": Engine.get_version_info().string, "localSyntheticOnly": true, "liveTested": false, "gpuTimingMeasured": false}
	var path := folder.path_join("moving-fire-profile-"+label+".json")
	FileAccess.open(path, FileAccess.WRITE).store_string(JSON.stringify(result, "  "))
	print("MOVING_FIRE_RESULT ", JSON.stringify({"passed": result.passed, "sourceStable": result.sourceStable, "frames": total_frames, "measuredSeconds": result.measuredSeconds, "report": path}))
	game.tree_exited.connect(func():
		for suffix in ["-settings.json", "-settings.json.tmp", "-wins.json", "-wins.json.tmp"]:
			if FileAccess.file_exists(prefix+suffix): DirAccess.remove_absolute(ProjectSettings.globalize_path(prefix+suffix)))
	await game._quit_cleanly(0 if result.passed else 1)
