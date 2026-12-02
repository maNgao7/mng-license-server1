extends SceneTree
## Offline late-round integration. All-eight-tier piercing lives in
## penetration_check.gd; this fixture covers salvos, clipping and home gating.

const Cloud = preload("res://mod/balloon_cloud.gd")
const Pellets = preload("res://mod/pellet_pool.gd")
const Rules = preload("res://mod/flight_state.gd")
const STEP := 1.0 / 60.0
var checks: Array[Dictionary] = []
var timelines: Array[Dictionary] = []
var cloud: Node3D
var pellets: Node3D

class MotionSpy:
	extends "res://mod/balloon_motion.gd"
	var advance_calls := 0
	func advance(_slots: Array[int], _clock: float, _delta: float) -> bool:
		advance_calls += 1
		return false

func _initialize() -> void:
	_run.call_deferred()

func _check(ok: bool, title: String) -> void:
	checks.append({"name": title, "passed": ok})
	if not ok: printerr("LATE_ROUND_FAILED: ", title)

func _arrange(points: Array[Vector3]) -> void:
	pellets.clear()
	cloud.reset_cloud(points.size())
	cloud._buckets.clear()
	cloud._regions.clear()
	cloud._query_bounds_valid = false
	cloud._anchor_lift = 2.25
	for index in range(points.size()):
		cloud.centers[index] = points[index]
		cloud._packing[cloud._slots[index]] = points[index] - Vector3.UP * 2.25
		cloud._scales[cloud._slots[index]] = 1.0
		cloud._write_instance(index)
		cloud._add_bucket(index, points[index])

func _salvo(tier: int) -> void:
	var line: Array[Vector3] = []
	for index in range(70):
		# Deliberately overlapping seven-metre line stresses queued contacts,
		# rather than short-lived salvos traversing an artificial 90m remnant.
		line.append(Vector3(0, 40, -float(index) * 0.1))
	_arrange(line)
	var quantity: int = 64 if tier == 4 else 18
	var next_shot := 0.0
	var monotonic := true
	var bounded := true
	var no_instant_wipe := false
	var peak := 0
	var complete_frame := -1
	var counts: Array[Dictionary] = []
	for frame in range(150):
		if float(frame) * STEP + 0.000001 >= next_shot:
			for projectile in range(quantity):
				pellets.fire(Vector3(0, 40, 2), Vector3.FORWARD, tier)
			if frame == 0:
				_check(pellets.active_count() == quantity,
					"Tier %d retains its full %d-projectile salvo" % [tier, quantity])
			next_shot += Rules.COOLDOWNS[tier]
		peak = maxi(peak, pellets.active_count())
		var before: int = cloud.count
		pellets._physics_process(STEP)
		monotonic = monotonic and cloud.count <= before and cloud.count >= 0
		bounded = bounded and before - cloud.count <= maxi(1, ceili(float(before) * 0.025))
		if frame == 0: no_instant_wipe = cloud.count > 0 and cloud.count < 70
		counts.append({"frame": frame, "logical": cloud.count, "removed": before - cloud.count})
		if cloud.count == 0:
			complete_frame = frame
			break
	_check(no_instant_wipe and bounded and monotonic,
		"Tier %d cannot erase 70 inline balloons in one tick; every tick obeys the adaptive tail budget" % tier)
	_check(complete_frame >= 0 and float(complete_frame + 1) * STEP < 2.5 and peak <= pellets.LIMIT,
		"Tier %d regular 1/60 flight drains the tail within 2.5 seconds without exceeding the projectile pool" % tier)
	timelines.append({"tier": tier, "completeFrame": complete_frame, "peakPellets": peak, "counts": counts})

func _clipping() -> void:
	_arrange([Vector3(0, 40, 0), Vector3(0, 40, -3)])
	for pose in range(2):
		cloud.position = Vector3.ZERO if pose == 0 else Vector3(13, 7, -11)
		cloud.rotation = Vector3.ZERO if pose == 0 else Vector3(0.1, 0.35, -0.08)
		cloud.scale = Vector3.ONE if pose == 0 else Vector3(1.003, 1.002, 1.001)
		var hit: Dictionary = cloud.raycast_segment(cloud.to_global(Vector3(0, 40, 160)), cloud.to_global(Vector3(0, 40, -160)), 0.065)
		var inside: Dictionary = cloud.raycast_segment(cloud.to_global(Vector3(0, 40, 0)), cloud.to_global(Vector3(0, 40, -1)), 0.065)
		var miss: Dictionary = cloud.raycast_segment(cloud.to_global(Vector3(10, 40, 160)), cloud.to_global(Vector3(10, 40, -160)), 0.065)
		var beyond: Dictionary = cloud.raycast_segment(cloud.to_global(Vector3(0, 40, 160)), cloud.to_global(Vector3(0, 40, 150)), 0.065)
		_check(cloud._query_bounds_valid and not hit.is_empty() and hit.center.distance_to(cloud.to_global(Vector3(0, 40, 0))) < 0.001 and not inside.is_empty() and miss.is_empty() and beyond.is_empty(),
			"Small-cloud clipped AABB preserves nearest hits, start-inside hits and parallel/away misses under pose %d" % pose)
	cloud.position = Vector3.ZERO
	cloud.rotation = Vector3.ZERO
	cloud.scale = Vector3.ONE

func _large_tail() -> void:
	cloud.reset_cloud(6010)
	cloud.set_count(6000)
	var saved_motion: RefCounted = cloud.motion
	var spy := MotionSpy.new()
	cloud.motion = spy
	for frame in range(12): cloud._physics_process(STEP)
	_check(spy.advance_calls == 0 and cloud._layout_count == 6010 and cloud._balloons.mesh is QuadMesh and cloud._knots.visible_instance_count == 0,
		"The 6000 boundary invokes neither the contact solver nor synchronous compaction or detailed meshes")
	cloud.motion = saved_motion

func _descent() -> void:
	var state := Rules.new()
	state.balloons = 70
	state.height = 180.0
	var gentle := true
	var previous := state.height
	for frame in range(3600):
		state.step(STEP)
		gentle = gentle and is_finite(state.height) and state.height >= 0.0 and state.height <= previous + 0.000001 and previous - state.height <= 8.0 * STEP + 0.000001
		previous = state.height
	_check(gentle and absf(state.height - state.target_height()) < 0.01 and state.target_height() > 0.0,
		"A 70-balloon house descends gently with bounded per-frame travel toward a positive target")
	state.balloons = 1
	_check(state.target_height() > 0.0, "The final balloon retains positive lift instead of the former 120-balloon ground threshold")
	state.balloons = 0
	for frame in range(1200): state.step(STEP)
	_check(state.target_height() == 0.0 and state.height < 0.001 and state.height >= 0.0,
		"Only an empty cloud settles to ground without undershoot")

func _run() -> void:
	create_timer(35.0).timeout.connect(func(): quit(2))
	var world := Node3D.new()
	root.add_child(world)
	cloud = Cloud.new()
	world.add_child(cloud)
	cloud.set_physics_process(false)
	pellets = Pellets.new()
	pellets.cloud = cloud
	world.add_child(pellets)
	pellets.set_physics_process(false)
	_salvo(4)
	_salvo(7)
	_clipping()
	_large_tail()
	_descent()
	var game = load("res://mod/main.tscn").instantiate()
	var prefix := "user://late-round-%d-%d" % [OS.get_process_id(), Time.get_ticks_usec()]
	game._settings_file = prefix + "-settings.json"
	game._wins_file = prefix + "-wins.json"
	game._socket_retry = 1000000.0
	game.state.balloons = 70
	game.state.height = 0.0
	root.add_child(game)
	while game._warming: await process_frame
	game.set_process(false)
	game.set_physics_process(false)
	game.player.set_process(false)
	game.player.set_physics_process(false)
	game.cloud.set_physics_process(false)
	game.pellets.set_physics_process(false)
	var initial_wins: int = game._wins
	for remaining in [70, 1]:
		game.home.reset_round()
		game.home.arm()
		game.state.balloons = remaining
		game.state.vertical_speed = 0.0
		for frame in range(720):
			# Force grounded contact for longer than a complete return countdown.
			game.state.height = 0.0
			game._physics_process(STEP)
		_check(game.home.phase == "waiting" and game.home.elapsed == 0.0 and game._wins == initial_wins and game.home.wins_this_session == 0,
			"Actual main scene at height zero with %d balloons cannot start countdown or award WIN" % remaining)
	game.state.balloons = 0
	game.state.height = 0.0
	game.state.vertical_speed = 0.0
	game._physics_process(STEP)
	_check(game.home.phase == "returning" and game.home.elapsed > 0.0 and game._wins == initial_wins,
		"Actual main starts its return countdown only after the final balloon is gone")
	game._preferences_timer.stop()
	for suffix in ["-settings.json", "-settings.json.tmp", "-wins.json", "-wins.json.tmp"]:
		if FileAccess.file_exists(prefix + suffix):
			DirAccess.remove_absolute(ProjectSettings.globalize_path(prefix + suffix))
	var result := {"passed": checks.all(func(item): return item.passed), "checks": checks,
		"timelines": timelines, "syntheticOnly": true, "liveEventsTested": false}
	var file := FileAccess.open(game._qa_path("late-round-check.json"), FileAccess.WRITE)
	file.store_string(JSON.stringify(result, "  "))
	file.close()
	print("BALLOON_LATE_ROUND ", JSON.stringify(result))
	world.queue_free()
	await game._quit_cleanly(0 if result.passed else 1)
