extends SceneTree
## Native, offline probe. Run against source or the failing PCK with --script
## <absolute path>. BALLOON_QA_DIR selects output outside a read-only PCK.
## -- --probe-label=before --probe-frames=36 --probe-budget=38
## No discarded frames: frame 0 includes setup, first burst and first draw.
## Physics calls are the real game methods, stepped explicitly at 1/60 s;
## wall rays, cloud queries, damage callbacks, sounds and rendering stay real.

const STEP := 1.0 / 60.0
const PROBE_SEED := 27419
var game: Node
var results: Array[Dictionary] = []
var frame_limit := 36
var budget := 38.0
var label := "baseline"
var started := 0
var frame_hits := 0
var frame_removed := 0
var hit_events: Array[Dictionary] = []
var current_frame := -1
var scenario_id := ""
var log_file: FileAccess
var output_path := ""
var setup_ms := 0.0
var original_anchor := 0.0
var timed_out := false

func _aim_cloud() -> void:
	var bounds: AABB = game.cloud.visual_bounds()
	var aim := bounds.get_center()
	game.player.global_position = game.cloud.to_global(aim + Vector3(0, 0, bounds.size.z * 0.5 + 8.0)) - Vector3(0, 1.5, 0)
	game.player.camera.look_at(game.cloud.to_global(aim))

func _initialize() -> void:
	started = Time.get_ticks_usec()
	_run.call_deferred()

func _elapsed() -> float:
	return (Time.get_ticks_usec() - started) / 1000000.0

func _record(message: String, value: Variant) -> void:
	var line := message + " " + JSON.stringify(value)
	print(line)
	if log_file != null:
		log_file.store_line(line)
		log_file.flush()

func _hit(_point: Vector3, _color: Color, removed: int) -> void:
	frame_hits += 1
	frame_removed += removed
	if hit_events.size() < 5000:
		hit_events.append({"frame": current_frame, "removed": removed,
			"remaining": game.cloud.count, "visible": game.cloud.visible_count})

func _sources() -> Dictionary:
	var hashes := {}
	for path in ["mod/balloon_cloud.gd", "mod/balloon_motion.gd",
			"mod/pellet_pool.gd", "mod/balloon_player.gd", "mod/flight_state.gd"]:
		var source: String = "res://" + path
		hashes[path] = FileAccess.get_sha256(source)
	return hashes

func _run() -> void:
	for arg in OS.get_cmdline_user_args():
		if arg.begins_with("--probe-label="): label = arg.get_slice("=", 1)
		if arg.begins_with("--probe-frames="): frame_limit = clampi(int(arg.get_slice("=", 1)), 1, 180)
		if arg.begins_with("--probe-budget="): budget = clampf(float(arg.get_slice("=", 1)), 5.0, 40.0)
	var folder := OS.get_environment("BALLOON_QA_DIR")
	if folder.is_empty(): folder = ProjectSettings.globalize_path("res://qa")
	DirAccess.make_dir_recursive_absolute(folder)
	output_path = folder.path_join("reproduce-fire-stalls-" + label + ".json")
	log_file = FileAccess.open(folder.path_join("reproduce-fire-stalls-" + label + ".log"), FileAccess.WRITE)
	if DisplayServer.get_name() == "headless":
		_record("PROBE_ERROR", "Native display required; do not use --headless")
		quit(2)
		return
	Engine.max_fps = 60
	game = load("res://mod/main.tscn").instantiate()
	# Unique nonexistent paths prevent loading or overwriting real preferences/WIN.
	var unique := str(OS.get_process_id()) + "-" + str(Time.get_ticks_usec())
	game._settings_file = "user://fire-stalls-settings-" + unique + ".json"
	game._wins_file = "user://fire-stalls-wins-" + unique + ".json"
	# Block local bridge polling before the first _process, including warmup.
	game._socket_retry = 1000000.0
	root.add_child(game)
	while game._warming:
		await process_frame
		if _elapsed() > budget:
			timed_out = true
			await _finish()
			return
	game.set_physics_process(false)
	game.set_process_input(false)
	game.set_process_unhandled_key_input(false)
	game.player.set_process(false)
	game.player.set_physics_process(false)
	game.player.set_process_input(false)
	game.player.set_process_unhandled_input(false)
	game.player.release_cursor()
	game.cloud.set_physics_process(false)
	game.pellets.set_physics_process(false)
	game.rockets.set_physics_process(false)
	game.state.height = 180.0
	game.house.position.y = 180.0
	game.player.flying = true
	original_anchor = game.cloud._anchor_lift
	game.pellets.balloon_hit.connect(_hit)
	_record("PROBE_METHOD", {"seed": PROBE_SEED, "delta": STEP,
		"framesPerScenario": frame_limit, "budgetSeconds": budget,
		"startupSeconds": _elapsed(), "sourceHashes": _sources(),
		"liveTested": false, "directFireBurst": true, "discardedFrames": 0})
	# Depleted first: the initial million is still intact at this point.
	for shape in ["depleted_million_6100", "weighted_12020", "fresh_6100", "fresh_70"]:
		for tier in [3, 4, 7]:
			if _elapsed() >= budget:
				timed_out = true
				break
			await _scenario(shape, tier)
		if timed_out: break
	await _finish()

func _scenario(shape: String, tier: int) -> void:
	current_frame = -1
	scenario_id = "%s_tier%d" % [shape, tier]
	hit_events = []
	var before_setup := Time.get_ticks_usec()
	game.pellets.clear()
	game.rockets.clear()
	game.burst_effect.clear()
	game.cloud._breeze_time = 0.0
	game.cloud.rotation = Vector3.ZERO
	if shape == "depleted_million_6100":
		if tier != 3: game.cloud.reset_cloud(1000000)
		# Actual depletion API, preserving whatever layout policy this build has.
		game.cloud.set_count(6100)
	elif shape == "weighted_12020":
		game.cloud.reset_cloud(0)
		game.cloud._visual_weight = 2
		game.cloud.set_count(12020)
	else:
		game.cloud.reset_cloud(6100 if shape == "fresh_6100" else 70)
	game.state.balloons = game.cloud.count
	game.state.weapon_tier = tier
	game.state.weapon_progress = 0
	game.state.popped = 0
	game.player.set_tier(tier)
	if is_instance_valid(game.player.tween): game.player.tween.kill()
	game.player.change_weapon()
	game.player.container.position = game.player.container_offset
	_aim_cloud()
	game.player.camera.current = true
	game.overview.current = false
	game.overview_active = false
	seed(PROBE_SEED + tier)
	setup_ms = (Time.get_ticks_usec() - before_setup) / 1000.0
	var initial := {"logical": game.cloud.count, "visible": game.cloud.visible_count,
		"layoutCount": game.cloud._layout_count, "anchorLift": game.cloud._anchor_lift,
		"originalMillionAnchor": original_anchor, "weight": game.cloud._visual_weight,
		"retiredBatches": game.cloud._retired.size()}
	var frames: Array[Dictionary] = []
	var next_shot := 0.0
	var shots := 0
	var first_shot_ms := -1.0
	var crossing_frame := -1
	var first_hit_frame := -1
	var previous_visible: int = game.cloud.visible_count
	var aimed_layout: int = game.cloud._layout_count
	var frame_start := before_setup
	for frame in range(frame_limit):
		current_frame = frame
		frame_hits = 0
		frame_removed = 0
		var fire_ms := 0.0
		var reaimed := false
		# A compaction changes the target's position. Follow it before firing
		# again so the comparison includes hits strictly below the boundary.
		if aimed_layout != game.cloud._layout_count and game.cloud.count > 0:
			_aim_cloud()
			aimed_layout = game.cloud._layout_count
			reaimed = true
		if frame * STEP + 0.000001 >= next_shot:
			var fire_start := Time.get_ticks_usec()
			game.player._fire_burst()
			fire_ms = (Time.get_ticks_usec() - fire_start) / 1000.0
			if shots == 0: first_shot_ms = fire_ms
			shots += 1
			next_shot += game.Rules.COOLDOWNS[tier]
		var tick := Time.get_ticks_usec()
		game.cloud._physics_process(STEP)
		var cloud_ms := (Time.get_ticks_usec() - tick) / 1000.0
		tick = Time.get_ticks_usec()
		game.pellets._physics_process(STEP)
		var pellet_ms := (Time.get_ticks_usec() - tick) / 1000.0
		var draw_start := Time.get_ticks_usec()
		await RenderingServer.frame_post_draw
		var now := Time.get_ticks_usec()
		if first_hit_frame < 0 and frame_hits > 0: first_hit_frame = frame
		if crossing_frame < 0 and previous_visible > 6000 and game.cloud.visible_count <= 6000:
			crossing_frame = frame
		var row := {"frame": frame, "frameMs": (now - frame_start) / 1000.0,
			"drawWaitMs": (now - draw_start) / 1000.0, "fireMs": fire_ms,
			"cloudPhysicsMs": cloud_ms, "pelletPhysicsMs": pellet_ms,
			"engineProcessMs": Performance.get_monitor(Performance.TIME_PROCESS) * 1000.0,
			"enginePhysicsMs": Performance.get_monitor(Performance.TIME_PHYSICS_PROCESS) * 1000.0,
			"logical": game.cloud.count, "visible": game.cloud.visible_count,
			"hits": frame_hits, "removed": frame_removed, "activePellets": game.pellets.active_count(),
			"triangles": Performance.get_monitor(Performance.RENDER_TOTAL_PRIMITIVES_IN_FRAME),
			"layoutCount": game.cloud._layout_count, "tier": game.player.tier, "reaimed": reaimed}
		frames.append(row)
		previous_visible = game.cloud.visible_count
		frame_start = now
		if _elapsed() >= budget:
			timed_out = true
			break
	var summary := {"scenario": scenario_id, "initial": initial, "setupMs": setup_ms,
		"firstShotMs": first_shot_ms, "firstHitFrame": first_hit_frame,
		"crossing6000Frame": crossing_frame, "shots": shots, "frames": frames.size(),
		"finalLogical": game.cloud.count, "finalVisible": game.cloud.visible_count}
	for metric in ["frameMs", "drawWaitMs", "cloudPhysicsMs", "pelletPhysicsMs", "fireMs"]:
		var maximum := -1.0
		var maximum_frame := -1
		for row in frames:
			if float(row[metric]) > maximum:
				maximum = float(row[metric])
				maximum_frame = row.frame
		summary[metric + "Max"] = maximum
		summary[metric + "MaxFrame"] = maximum_frame
	if crossing_frame >= 0:
		summary["transitionDrawWaitMs"] = frames[crossing_frame].drawWaitMs
		summary["transitionFrameMs"] = frames[crossing_frame].frameMs
	_record("FIRE_STALL_SCENARIO", summary)
	results.append({"summary": summary, "frames": frames, "hitTimeline": hit_events})

func _finish() -> void:
	var report := {"schemaVersion": 1, "label": label, "liveTested": false,
		"native": DisplayServer.get_name(), "gpu": RenderingServer.get_video_adapter_name(),
		"engine": Engine.get_version_info(), "sourceHashes": _sources(),
		"elapsedSeconds": _elapsed(), "timedOut": timed_out,
		"method": "Fixed 1/60 real cloud/pellet physics; direct _fire_burst at game cooldown. Native frame_post_draw intervals include setup at frame0; no warmup frames discarded. drawWaitMs is wall wait, not GPU timer. Engine physics excludes explicitly timed calls.",
		"settingsFile": game._settings_file, "winsFile": game._wins_file,
		"windowSize": str(root.size), "windowMode": root.mode,
		"scenarios": results}
	var file := FileAccess.open(output_path, FileAccess.WRITE)
	file.store_string(JSON.stringify(report, "  "))
	file.close()
	_record("FIRE_STALL_COMPLETE", {"json": output_path, "scenarios": results.size(),
		"seconds": _elapsed(), "timedOut": timed_out})
	if log_file != null: log_file.close()
	await game._quit_cleanly(3 if timed_out else 0)
