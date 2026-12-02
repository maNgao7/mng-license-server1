extends SceneTree
## Integration / tests/cloud_dda_check.gd / blocking local regression.
## Compare bucket traversal with a brute-force reference on small geometry.

const Cloud = preload("res://mod/balloon_cloud.gd")
var checks: Array[Dictionary] = []
var comparisons := 0

func _initialize() -> void:
	_run.call_deferred()

func _check(ok: bool, label: String) -> void:
	checks.append({"name": label, "passed": ok})
	if not ok:
		printerr("CLOUD_DDA_FAILED: ", label)

func _skin(point: Vector3, radius: float) -> float:
	var lower := clampf(-point.y / radius, 0.0, 1.0)
	var waist := 1.0 - 0.58 * pow(lower, 3.0)
	return (point.x * point.x + point.z * point.z) / (waist * waist) + point.y * point.y - radius * radius

func _brute(cloud: Node3D, from: Vector3, to: Vector3, pellet_radius: float) -> Dictionary:
	var start: Vector3 = cloud.to_local(from)
	var segment: Vector3 = cloud.to_local(to) - start
	if segment.length() < 0.0001:
		return {}
	var axis := Vector3(1, Cloud.ELONGATION, 1)
	var direction: Vector3 = segment / axis
	var a := direction.length_squared()
	var best := INF
	var found := -1
	for index in range(cloud.centers.size()):
		var offset: Vector3 = (start - cloud.centers[index]) / axis
		var radius: float = Cloud.RADIUS * cloud._scales[cloud._slots[index]] + pellet_radius
		var b := offset.dot(direction)
		var c := offset.length_squared() - radius * radius
		var discriminant := b * b - a * c
		if discriminant < 0.0:
			continue
		var low := maxf(0.0, (-b - sqrt(discriminant)) / a)
		var high := minf(1.0, (-b + sqrt(discriminant)) / a)
		if low > high:
			continue
		# Independent convex minimization and bisection over the tapered skin.
		var entry := low
		if _skin(offset + direction * low, radius) > 0.000001:
			var left := low
			var right := high
			for iteration in range(48):
				var l := lerpf(left, right, 0.381966)
				var r := lerpf(left, right, 0.618034)
				if _skin(offset + direction * l, radius) < _skin(offset + direction * r, radius):
					right = r
				else:
					left = l
			high = (left + right) * 0.5
			if _skin(offset + direction * high, radius) > 0.000001:
				continue
			for iteration in range(32):
				var middle := (low + high) * 0.5
				if _skin(offset + direction * middle, radius) <= 0.0:
					high = middle
				else:
					low = middle
			entry = high
		if entry < best:
			best = entry
			found = index
	return {} if found < 0 else {"index": found, "point": cloud.to_global(start + segment * best)}

func _compare(cloud: Node3D, start: Vector3, end: Vector3, radius: float, label: String) -> void:
	var from: Vector3 = cloud.to_global(start)
	var to: Vector3 = cloud.to_global(end)
	var expected := _brute(cloud, from, to, radius)
	var actual: Dictionary = cloud.raycast_segment(from, to, radius)
	comparisons += 1
	var same: bool = actual.is_empty() == expected.is_empty()
	if same and not expected.is_empty():
		same = actual.index == expected.index and actual.point.distance_to(expected.point) < 0.005 and actual.center.is_equal_approx(cloud.to_global(cloud.centers[int(actual.index)]))
	_check(same, label)

func _run() -> void:
	create_timer(45.0).timeout.connect(func(): quit(2))
	var cloud := Cloud.new()
	root.add_child(cloud)
	cloud.set_physics_process(false)
	cloud.reset_cloud(64)
	cloud._buckets.clear()
	var rng := RandomNumberGenerator.new()
	rng.seed = 20261202
	for index in range(64):
		var point := Vector3(rng.randf_range(-8, 8), rng.randf_range(2, 12), rng.randf_range(-8, 8))
		if index == 0:
			point = Vector3(0, 5, 0)
		cloud.centers[index] = point
		cloud._packing[cloud._slots[index]] = point - Vector3.UP * cloud._anchor_lift
		cloud._scales[cloud._slots[index]] = 1.0 if index == 0 else rng.randf_range(0.85, 1.13)
		cloud._add_bucket(index, point)
		cloud._write_instance(index)
	# Positive/negative axis travel, cell edges/corners, start-inside, misses,
	# tapered-neck clearance and long diagonals do not depend on visual ordering.
	var rays := [
		[Vector3(0, 5, 20), Vector3(0, 5, -20)],
		[Vector3(0, 5, -20), Vector3(0, 5, 20)],
		[Vector3(20, 5, 0), Vector3(-20, 5, 0)],
		[Vector3(0, 25, 0), Vector3(0, -5, 0)],
		[Vector3(0, 5, 0), Vector3(0, 5, -2)],
		[Vector3(0.28, 4.48, 1), Vector3(0.28, 4.48, -1)],
		[Vector3(1.25, 1.25, 1.25), Vector3(-12.5, 15, -12.5)],
		[Vector3(-80, -80, -80), Vector3(80, 80, 80)],
		[Vector3(40, 40, 40), Vector3(41, 40, 40)],
		[Vector3.ZERO, Vector3.ZERO],
	]
	for pose in range(2):
		cloud.position = Vector3.ZERO if pose == 0 else Vector3(13, 31, -17)
		cloud.rotation = Vector3.ZERO if pose == 0 else Vector3(0.12, -0.35, 0.08)
		cloud.scale = Vector3.ONE if pose == 0 else Vector3(1.003, 1.002, 1.001)
		for index in range(rays.size()):
			_compare(cloud, rays[index][0], rays[index][1], 0.0 if index == 5 else 0.065, "Reference edge ray %d agrees under root pose %d" % [index, pose])
		for index in range(64):
			var center: Vector3 = cloud.centers[index]
			var direction := Vector3(rng.randf_range(-1, 1), rng.randf_range(-1, 1), rng.randf_range(-1, 1)).normalized()
			_compare(cloud, center + direction * 18.0, center - direction * 2.0, [0.0, 0.01, 0.065, 0.38][index % 4], "Seeded ray %d agrees under root pose %d" % [index, pose])
	# Stale high indices and old cells must never impersonate a current center.
	var key: Vector3i = cloud._cell(Vector3(0, 5, 0))
	cloud._buckets[key].append(900000)
	cloud._buckets[key].append(63)
	_compare(cloud, Vector3(0, 5, 20), Vector3(0, 5, -20), 0.065, "Stale bucket entries cannot become false contacts")
	for hit in range(16):
		cloud.pop_index(0)
		_compare(cloud, cloud.centers[0] + Vector3(0, 0, 4), cloud.centers[0] - Vector3(0, 0, 4), 0.065, "Swap-removal %d preserves conservative nearest-contact equivalence" % hit)
	cloud.set_count(0)
	_check(cloud.raycast_segment(Vector3.ZERO, Vector3.UP).is_empty(), "Empty-cloud DDA is safe")
	var result := {"passed": checks.all(func(item): return item.passed), "checks": checks, "comparisons": comparisons, "seed": 20261202, "syntheticOnly": true, "liveEventsTested": false}
	print("BALLOON_CLOUD_DDA ", JSON.stringify(result))
	cloud.queue_free()
	await process_frame
	quit(0 if result.passed else 1)
