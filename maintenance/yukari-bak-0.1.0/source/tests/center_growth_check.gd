extends SceneTree
var checks: Array[Dictionary] = []
func _initialize() -> void:
	_run.call_deferred()
func _check(ok: bool, text: String) -> void:
	checks.append({"passed": ok, "name": text})
	if not ok:
		push_error(text)
func _radius(cloud: Node3D) -> float:
	var radius := 0.0
	for slot: int in cloud._slots:
		radius = maxf(radius, cloud._packing[slot].length())
	return radius
func _prefix(cloud: Node3D) -> bool:
	for i in range(cloud._slots.size()):
		if cloud._slots[i] != i:
			return false
	return true
func _run() -> void:
	create_timer(25.0).timeout.connect(func(): quit(2))
	var game = load("res://mod/main.tscn").instantiate()
	var prefix := "user://center-growth-qa-%d" % OS.get_process_id()
	game._settings_file = prefix + ".json"
	game._wins_file = prefix + "-wins.json"
	game._socket_retry = 1000000.0
	root.add_child(game)
	current_scene = game
	game.set_process(false)
	game.set_physics_process(false)
	game.player.set_blocked(true)
	game.cloud.set_physics_process(false)
	game.action_fx.set_process(false)
	var cloud: Node3D = game.cloud
	cloud.reset_cloud(979)
	var fresh: Array = cloud.centers.duplicate()
	var compact_radius := _radius(cloud)
	cloud.reset_cloud(1000000)
	var large_radius := _radius(cloud)
	_check(large_radius > compact_radius * 1.5, "Small reference bunch occupies a compact central volume")
	game._manual_tests["staged-before-clear"] = true
	game._apply_action("pop_balloons", 5000, "staged-before-clear")
	_check(game.state.balloons == 1000000 and cloud.count == 1000000 and not cloud._queued_blasts.is_empty(), "Normal quantity pop reserves damage without decrementing before visible batches")
	game._apply_action("pop_all", 1, "clear-center-test", "", {}, true)
	game.action_fx._process(1.2)
	_check(game.state.balloons == 0 and cloud.centers.is_empty() and cloud._blast_jobs.is_empty() and cloud._queued_blasts.is_empty() and cloud._reserved_blast_damage == 0, "Normal all-pop empties the bunch and cancels older reserved damage")
	_check(game._pending_bulk_actions.is_empty() and game._manual_tests.is_empty() and game._action_tester._result.text.contains("uygulanan 0"), "Cancellation closes the older manual request without claiming another action's damage")
	game._apply_action("add_balloons", 979, "refill-center-test", "", {}, true)
	game.action_fx._process(0.7)
	_check(game.state.balloons == 979 and cloud.visible_count == 979 and cloud.count == 979, "Animated refill preserves the exact user-visible total")
	_check(_prefix(cloud) and cloud.centers == fresh, "Refill after a full clear starts at the same dense center as a fresh bunch")
	_check(is_equal_approx(_radius(cloud), compact_radius), "The 979-balloon refill cannot retain the old giant hollow radius")
	for cycle in range(4):
		cloud.reset_cloud(1000000)
		var capped_safe := true
		for hit in range(120):
			var removed: int = cloud._slots[0]
			var old_cell: Vector3i = cloud._cell(cloud.centers[0])
			cloud.pop_index(0)
			# Only the old spatial bucket can contain that retired authored point.
			for index: int in cloud._buckets.get(old_cell, []):
				if index < cloud._slots.size() and cloud._slots[index] == removed:
					capped_safe = false
		_check(capped_safe, "Normal capped hits still retire the balloon that was shot")
		_check(cloud.count == 999760 and cloud.visible_count == 499880, "One hundred twenty capped contacts remove two logical balloons per visible representative")
		cloud.set_count(0)
		cloud.set_count(979)
		_check(_prefix(cloud) and cloud.centers == fresh, "Each later empty/refill cycle restarts dense central growth")
	cloud.set_count(0)
	var previous := 0.0
	for total in [1, 2, 20, 100, 979, 1500]:
		cloud.set_count(total)
		var current := _radius(cloud)
		_check(_prefix(cloud) and current >= previous and cloud.count == total, "Incremental additions expand outward without creating a sparse shell")
		previous = current
	var minimum_gap := INF
	for slot: int in cloud._slots:
		for other: int in cloud.motion._neighbours[slot]:
			if other > slot and cloud.motion._active[other] != 0:
				var gap: float = cloud.motion._rest[slot].distance_to(cloud.motion._rest[other]) - cloud.motion._radii[slot] - cloud.motion._radii[other]
				minimum_gap = minf(minimum_gap, gap)
	_check(minimum_gap >= -0.004, "Dense refill preserves authored non-interpenetrating balloon contacts")
	game._pending_pop_count = 0
	game._pending_pop_point = Vector3.ZERO
	game._pending_pop_boost = 0.0
	game._queue_pop(Vector3.ZERO, 1, 4.0)
	game._play_pending_pop()
	var action_voice: AudioStreamPlayer3D = game._pop_sounds[(game._pop_index - 1) % game._pop_sounds.size()]
	_check(action_voice.volume_db == 4.0 and action_voice.max_db == 4.0 and action_voice.stream == game.POP_SOUND, "Special impact boosts the selected balloon pop by four dB with spatial headroom")
	game._queue_pop(Vector3.ZERO, 1)
	game._play_pending_pop()
	var regular: AudioStreamPlayer3D = game._pop_sounds[(game._pop_index - 1) % game._pop_sounds.size()]
	_check(regular.volume_db == 0.0 and regular.max_db == 0.0 and game._pending_pop_boost == 0.0, "Ordinary marble pops do not inherit the special-action gain")
	var result := {"passed": checks.all(func(c): return c.passed), "checks": checks, "compactRadius": compact_radius, "largeRadius": large_radius, "minimumGap": minimum_gap, "syntheticOnly": true}
	FileAccess.open(game._qa_path("center-growth.json"), FileAccess.WRITE).store_string(JSON.stringify(result, "  "))
	print("BALLOON_CENTER_GROWTH ", JSON.stringify(result))
	for suffix in [".json", ".json.tmp", "-wins.json", "-wins.json.tmp"]:
		DirAccess.remove_absolute(ProjectSettings.globalize_path(prefix + suffix))
	await game._quit_cleanly(0 if result.passed else 1)
