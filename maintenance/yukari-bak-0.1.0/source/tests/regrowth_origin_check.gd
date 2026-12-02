extends SceneTree

var checks: Array[Dictionary] = []
var game: Node
var refill_timing: Dictionary = {}

func _initialize() -> void:
	_run.call_deferred()

func _check(ok: bool, name: String) -> void:
	checks.append({"passed": ok, "name": name})
	if not ok:
		push_error(name)

func _shoot_slots(slots: Array[int]) -> void:
	for slot: int in slots:
		var index: int = game.cloud._slot_indices[slot]
		if index < 0 or index >= game.cloud.centers.size():
			continue
		var point: Vector3 = game.cloud.to_global(game.cloud.centers[index])
		var color: Color = game.cloud.colors[index]
		var before: int = game.cloud.count
		game.cloud.pop_index(index)
		game._on_balloon_hit(point, color, before - game.cloud.count)

func _local_slots(point: Vector3, limit: int) -> Array[int]:
	var cloud: Node3D = game.cloud
	var cell: Vector3i = cloud._cell(point)
	var nearby: Array[Dictionary] = []
	for x in range(-2, 3):
		for y in range(-2, 3):
			for z in range(-2, 3):
				for index: int in cloud._buckets.get(cell + Vector3i(x, y, z), []):
					nearby.append({"slot": cloud._slots[index], "d": point.distance_squared_to(cloud.centers[index])})
	nearby.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return a.d < b.d)
	var result: Array[int] = []
	for item: Dictionary in nearby.slice(0, limit):
		result.append(int(item.slot))
	# The last real shot is at the center of this local wound.
	result.reverse()
	return result

func _free_index_valid(cloud: Node3D) -> bool:
	for slot: int in cloud._recent_holes:
		var index: int = cloud._recent_holes[slot].index
		if index < cloud._free_head or index >= cloud._free_slots.size() or cloud._free_slots[index] != slot:
			return false
	return true

func _active_add() -> Dictionary:
	for track: Dictionary in game.action_fx._tracks:
		if track.pending and track.kind == "add_balloons":
			return track
	return {}

func _run() -> void:
	create_timer(75.0).timeout.connect(func() -> void: quit(2))
	game = load("res://mod/main.tscn").instantiate()
	var prefix: String = "user://regrowth-origin-%d" % OS.get_process_id()
	game._settings_file = prefix + "-settings.json"
	game._wins_file = prefix + "-wins.json"
	game._socket_retry = 1000000.0
	root.add_child(game)
	current_scene = game
	game.set_process(false)
	game.set_physics_process(false)
	game.player.set_process(false)
	game.player.set_blocked(true)
	game.pellets.set_physics_process(false)
	game.cloud.set_physics_process(false)
	game.action_fx.set_process(false)
	var cloud: Node3D = game.cloud
	var corridor: Dictionary = cloud.projectile_corridor()
	_check(corridor.valid == cloud._query_bounds_valid and corridor.bounds == cloud._query_bounds and corridor.inverse == cloud.global_transform.affine_inverse(), "Read-only projectile corridor exposes the current local bounds and inverse transform")
	var left: Vector3 = cloud.centers[0]
	var right: Vector3 = left
	for sample in range(96):
		var point: Vector3 = cloud.centers[sample * mini(40000, cloud.centers.size()) / 96]
		if point.x < left.x: left = point
		if point.x > right.x: right = point
	var older: Array[int] = _local_slots(left, 24)
	var latest: Array[int] = _local_slots(right, 32)
	_check(left.distance_to(right) > 12.0 and older.size() == 24 and latest.size() == 32, "Fixture contains two separate real damage regions")
	_shoot_slots(older)
	_shoot_slots(latest)
	var before: int = game.state.balloons
	var visible_before: int = cloud.visible_count
	var origin: Vector3 = cloud.addition_origin()
	cloud._physics_process(1.0 / 60.0)
	_check(latest.all(func(slot: int) -> bool: return cloud._slot_indices[slot] == -1) and cloud.count == before and cloud.visible_count == visible_before, "Normal shots stay destroyed through an idle update until an explicit addition")
	_check(game._apply_action("add_balloons", 12, "regrowth-local", "", {}, true) and not game._apply_action("add_balloons", 12, "regrowth-local", "", {}, true), "Normal action entry accepts an addition once and rejects an in-flight duplicate")
	var track: Dictionary = _active_add()
	var starts: PackedVector3Array = track.positions.duplicate()
	var starts_local: bool = true
	for index in range(track.sample):
		starts_local = starts_local and starts[index].distance_to(origin) < 0.41
	_check(starts_local and track.center.is_equal_approx(origin), "Every cue sample emerges at the latest destroyed area, with no distant side entry")
	game.action_fx._process(0.3)
	var rising: bool = true
	for index in range(track.sample):
		var point: Vector3 = track.positions[index]
		rising = rising and point.y >= starts[index].y and point.distance_to(origin) < 3.1
	_check(rising and game.state.balloons == before, "Compact center-out cue rises bottom-up without applying quantities before impact")
	# A shot during flight must retarget both the visual and the real addition.
	var during: Array[int] = _local_slots(right + Vector3.UP * 2.0, 1)
	_shoot_slots(during)
	before = game.state.balloons
	origin = cloud.addition_origin()
	game.action_fx._process(0.34)
	_check(track.center.is_equal_approx(origin) and game.state.balloons == before, "A newer real shot during flight becomes the shared origin without early delivery")
	cloud._prepare_refill()
	var expected: Array = cloud._refill_slots.slice(0, 6)
	visible_before = cloud.visible_count
	game.action_fx._process(0.02)
	var inserted: Array = cloud._slots.slice(visible_before)
	_check(inserted == expected and inserted.all(func(slot: int) -> bool: return not older.has(slot)), "Impact refills nearby concentric bottom-up fronts before older FIFO holes on the opposite side")
	_check(game.state.balloons == before + 12 and cloud.count == game.state.balloons and cloud.visible_count == visible_before + 6 and not cloud._prefer_freed and _free_index_valid(cloud), "Exact weighted count and free-slot indices remain synchronized after a small addition")
	game.action_fx._process(3.0)
	_check(not game._apply_action("add_balloons", 12, "regrowth-local", "", {}, true) and game.state.balloons == before + 12, "Expired presentation and a delivered duplicate cannot repeat an addition")
	origin = cloud.addition_origin()
	_check(game._apply_action("pop_balloons", 7, "regrowth-odd-blast") and cloud.addition_origin() == origin, "A reserved odd blast does not invent a destroyed origin before actual removal")
	var steps: int = 0
	while not cloud._queued_blasts.is_empty() and steps < 100:
		cloud._physics_process(1.0 / 60.0)
		steps += 1
	_check(steps < 100 and game.state.balloons == before + 5 and cloud.count == game.state.balloons and absi(cloud.visible_count * 2 - cloud.count) <= 1 and _free_index_valid(cloud), "Queued real damage updates regrowth bookkeeping while preserving odd logical counts and bulk synchronization")
	var weighted_generation: int = cloud._refill_generation
	var weighted_head: int = cloud._refill_head
	visible_before = cloud.visible_count
	before = cloud.count
	game._apply_action("add_balloons", 1, "regrowth-weighted-one", "", {}, true)
	game.action_fx._process(0.66)
	_check(cloud.count == before + 1 and game.state.balloons == cloud.count and cloud.visible_count == visible_before and cloud._refill_generation == weighted_generation and cloud._refill_head == weighted_head, "A weighted +1 needing no new representative skips refill preparation entirely")
	# Exercise wrapping and partial refills without building/scanning a giant pool.
	cloud.reset_cloud(10000)
	for hit in range(cloud.RECENT_HOLE_LIMIT + 137):
		cloud.pop_index(0)
	_check(cloud._hole_history.size() == cloud.RECENT_HOLE_LIMIT and cloud._recent_holes.size() == cloud.RECENT_HOLE_LIMIT and _free_index_valid(cloud), "Recent-hole history is bounded after more than 2048 real destructions")
	var prepare_started: int = Time.get_ticks_usec()
	cloud._prepare_refill()
	refill_timing["cold2048Usec"] = Time.get_ticks_usec() - prepare_started
	var cold_max: int = int(refill_timing.cold2048Usec)
	var cold_total: int = 0
	# Force cache misses on the same 2048-hole fixture to measure cold rebuilds
	# separately from the hot repeated-call and real +1 workloads below.
	for sample in range(32):
		cloud._refill_generation = -1
		prepare_started = Time.get_ticks_usec()
		cloud._prepare_refill()
		var elapsed: int = Time.get_ticks_usec() - prepare_started
		cold_max = maxi(cold_max, elapsed)
		cold_total += elapsed
	refill_timing.merge({"coldSamples": 32, "coldMaxUsec": cold_max, "coldTotalUsec": cold_total})
	var bounded: bool = cloud._refill_slots.size() == cloud.RECENT_HOLE_LIMIT
	var previous_shell: int = -1
	var previous_y: float = -INF
	origin = cloud.addition_origin() - Vector3.UP * cloud._anchor_lift
	for slot: int in cloud._refill_slots:
		var offset: Vector3 = cloud._packing[slot] - origin
		var shell: int = floori(offset.length() / cloud.CELL)
		bounded = bounded and shell >= previous_shell and (shell != previous_shell or offset.y >= previous_y)
		previous_shell = shell
		previous_y = offset.y
	_check(bounded, "Refill ordering scans only bounded history and grows center-out then bottom-up within each band")
	var repeat_total: int = 0
	var repeat_max: int = 0
	for repeat in range(64):
		prepare_started = Time.get_ticks_usec()
		cloud._prepare_refill()
		var elapsed: int = Time.get_ticks_usec() - prepare_started
		repeat_total += elapsed
		repeat_max = maxi(repeat_max, elapsed)
	var burst_before: int = cloud.count
	var burst_start: int = cloud.centers.size()
	var expected_burst: Array = cloud._refill_slots.slice(0, 512)
	var burst_total: int = 0
	var burst_max: int = 0
	for event in range(512):
		prepare_started = Time.get_ticks_usec()
		cloud.animate_count(cloud.count + 1)
		var elapsed: int = Time.get_ticks_usec() - prepare_started
		burst_total += elapsed
		burst_max = maxi(burst_max, elapsed)
	refill_timing.merge({"repeatCalls": 64, "repeatMaxUsec": repeat_max, "repeatTotalUsec": repeat_total, "smallAddEvents": 512, "smallAddMaxUsec": burst_max, "smallAddTotalUsec": burst_total})
	_check(cloud.count == burst_before + 512 and cloud._slots.slice(burst_start) == expected_burst and _free_index_valid(cloud), "A burst of 512 single-balloon additions consumes the same local front exactly once")
	_check(cloud._refill_slots.size() == cloud.RECENT_HOLE_LIMIT and cloud._refill_head == 512 and cloud._refill_generation == cloud._hole_serial, "Small additions retain one cached 2048-hole ordering and advance its cursor without re-sorting")
	var cached_head: int = cloud._refill_head
	var cached_origin: Vector3 = cloud._refill_origin
	cloud._anchor_lift += 0.5
	cloud._last_destroyed_point.y += 0.5
	cloud._prepare_refill()
	_check(cloud._refill_head == cached_head and cloud._refill_origin.is_equal_approx(cached_origin), "Anchor-only relayout does not invalidate the packing-space refill cache")
	cloud._anchor_lift -= 0.5
	cloud._last_destroyed_point.y -= 0.5
	var new_hole: int = cloud._slots[0]
	cloud.pop_index(0)
	cloud._prepare_refill()
	_check(cloud._refill_head == 0 and cloud._refill_generation == cloud._hole_serial and cloud._refill_slots.has(new_hole), "New real damage invalidates the generation and includes its new hole")
	cloud._last_destroyed_point += Vector3.UP * cloud.CELL
	cloud._prepare_refill()
	_check(cloud._refill_origin.is_equal_approx(cloud.addition_origin() - Vector3.UP * cloud._anchor_lift) and cloud._refill_head == 0, "An actual origin change also invalidates an otherwise matching generation")
	var refill_total: int = cloud.count + 1200
	cloud.animate_count(refill_total)
	var unique: Dictionary = {}
	for slot: int in cloud._slots: unique[slot] = true
	_check(unique.size() == cloud.visible_count and cloud.count == refill_total and _free_index_valid(cloud), "Arbitrary nearby-hole reuse has no duplicate active slots or stale free-queue positions")
	# Reach the legacy FIFO compaction branch without filling a million reserve
	# positions just to exhaust the allocator in this bookkeeping regression.
	cloud.reset_cloud(10000)
	for hit in range(4500): cloud.pop_index(0)
	cloud._next_slot = cloud._packing.size()
	cloud.set_count(9600)
	_check(cloud._free_head < 4096 and _free_index_valid(cloud), "Legacy FIFO compaction keeps bounded recent-hole indices synchronized")
	cloud.animate_count(10000)
	unique.clear()
	for slot: int in cloud._slots: unique[slot] = true
	_check(unique.size() == 10000 and cloud._recent_holes.is_empty(), "Explicit local refill remains safe after FIFO indices have been compacted")
	cloud.reset_cloud(1024)
	var recycled: int = cloud._slots[0]
	var cycles_ok: bool = true
	for cycle in range(cloud.RECENT_HOLE_LIMIT + 9):
		cloud.pop_index(cloud._slot_indices[recycled])
		cloud.animate_count(1024)
		cycles_ok = cycles_ok and cloud._slot_indices[recycled] >= 0 and cloud._recent_holes.is_empty()
	_check(cycles_ok and cloud._hole_history.size() == cloud.RECENT_HOLE_LIMIT, "Repeated reuse of the same wound survives ring wrap without stale generations or duplicate slots")
	cloud.pop_index(0)
	cloud.set_count(70)
	_check(cloud._recent_holes.is_empty() and not cloud._has_destroyed_point and cloud._slots.back() == 69, "Compact remapping clears obsolete origins and freed-slot references")
	cloud.reset_cloud(0)
	game.state.balloons = 0
	_check(game._apply_action("add_balloons", 979, "regrowth-empty", "", {}, true), "Empty-cloud refill enters through the normal action path")
	game.action_fx._process(0.66)
	var prefix_ok: bool = true
	for index in range(cloud._slots.size()): prefix_ok = prefix_ok and cloud._slots[index] == index
	var minimum_gap: float = INF
	for slot: int in cloud._slots:
		for other: int in cloud.motion._neighbours[slot]:
			if other > slot and cloud.motion._active[other] != 0:
				minimum_gap = minf(minimum_gap, cloud.motion._rest[slot].distance_to(cloud.motion._rest[other]) - cloud.motion._radii[slot] - cloud.motion._radii[other])
	_check(prefix_ok and cloud.count == 979 and game.state.balloons == 979 and cloud.visible_count == 979 and minimum_gap >= -0.004, "Empty refill retains compact authored center, exact counts and non-interpenetrating contacts")
	game._reset_round()
	_check(cloud._recent_holes.is_empty() and not cloud._has_destroyed_point and cloud._queued_blasts.is_empty() and game.action_fx.pending_count() == 0 and cloud.visible_count <= 2048 and cloud.count == 1000000, "Normal round reset clears regrowth, old impacts and reserved damage while keeping bounded million-balloon growth")
	_check(not game._apply_action("add_balloons", 12, "regrowth-local", "", {}, true), "Reset preserves delivered event idempotence")
	game._preferences_timer.stop()
	for suffix in ["-settings.json", "-settings.json.tmp", "-wins.json", "-wins.json.tmp"]:
		DirAccess.remove_absolute(ProjectSettings.globalize_path(prefix + suffix))
	var result: Dictionary = {"passed": checks.all(func(c: Dictionary) -> bool: return c.passed), "checks": checks, "refillTiming": refill_timing, "syntheticOnly": true, "liveTested": false}
	print("BALLOON_REGROWTH_ORIGIN ", JSON.stringify(result))
	await game._quit_cleanly(0 if result.passed else 1)
