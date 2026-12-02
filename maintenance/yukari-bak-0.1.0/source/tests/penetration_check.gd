extends SceneTree

const Cloud = preload("res://mod/balloon_cloud.gd")
const Pellets = preload("res://mod/pellet_pool.gd")
var checks: Array[Dictionary] = []
var hits: Array[Vector3] = []
var cloud: Node3D
var pellets: Node3D

func _initialize() -> void:
	_run.call_deferred()

func _check(value: bool, label: String) -> void:
	checks.append({"name": label, "passed": value})

func _arrange(points: Array[Vector3]) -> void:
	pellets.clear()
	hits.clear()
	cloud.reset_cloud(points.size())
	cloud._buckets.clear()
	cloud._regions.clear()
	cloud._query_bounds_valid = false
	for index in range(points.size()):
		cloud.centers[index] = points[index]
		# Keep authored positions consistent when normal batch shrinking reflows
		# the small fixture. Runtime packing itself is not modified on disk.
		cloud._anchor_lift = 2.25
		cloud._packing[cloud._slots[index]] = points[index] - Vector3(0, 2.25, 0)
		cloud._scales[cloud._slots[index]] = 1.0
		cloud._write_instance(index)
		cloud._add_bucket(index, points[index])

func _run() -> void:
	create_timer(20.0).timeout.connect(func(): quit(2))
	var world := Node3D.new()
	root.add_child(world)
	cloud = Cloud.new()
	world.add_child(cloud)
	cloud.set_physics_process(false)
	pellets = Pellets.new()
	pellets.cloud = cloud
	world.add_child(pellets)
	pellets.set_physics_process(false)
	pellets.balloon_hit.connect(func(point: Vector3, _color: Color, _amount: int): hits.append(point))
	var line: Array[Vector3] = [Vector3(0, 5, 0), Vector3(0, 5, -2), Vector3(0, 5, -4)]
	# All eight normal tiers share piercing; rockets have their own pool.
	for tier in range(8):
		_arrange(line)
		pellets.fire(Vector3(0, 5, 3), Vector3.FORWARD, tier)
		var preserved := true
		var ordered := true
		var progressive := false
		for frame in range(30):
			var before: int = hits.size()
			pellets._physics_process(1.0 / 60.0)
			if hits.size() > 0 and hits.size() < line.size():
				preserved = preserved and pellets.active_count() == 1
				progressive = true
			ordered = ordered and hits.size() - before <= 1
			if cloud.count == 0: break
		for index in range(1, hits.size()):
			ordered = ordered and hits[index - 1].z > hits[index].z
		_check(progressive and preserved and ordered and hits.size() == 3 and cloud.count == 0,
			"Tier %d keeps one projectile through front and rear balloons in progressive real flight order" % tier)
	_arrange(line)
	var wall := StaticBody3D.new()
	var collider := CollisionShape3D.new()
	var shape := BoxShape3D.new()
	shape.size = Vector3(4, 4, 0.15)
	collider.shape = shape
	wall.add_child(collider)
	world.add_child(wall)
	wall.position = Vector3(0, 5, -1)
	await physics_frame
	await physics_frame
	pellets.fire(Vector3(0, 5, 3), Vector3.FORWARD, 2)
	for frame in range(20):
		pellets._physics_process(1.0 / 60.0)
		if pellets.active_count() == 0: break
	_check(hits.size() == 1 and cloud.count == 2 and pellets.active_count() == 0,
		"Progressive flight pops the foreground balloon but stops at a wall before rear balloons")
	wall.queue_free()
	await physics_frame
	_arrange([Vector3(0.90, 5, 1), Vector3(0, 5, 0)])
	var side_slot: int = cloud._slots[0]
	pellets.fire(Vector3(0, 5, 2.5), Vector3.FORWARD, 2)
	pellets._physics_process(0.07)
	_check(hits.size() == 1 and cloud._slots.has(side_slot),
		"Piercing preserves exact reticle priority over a neighbouring assist balloon")
	var dense: Array[Vector3] = []
	for index in range(80):
		dense.append(Vector3(0, 5, -float(index) * 0.1))
	_arrange(dense)
	pellets.fire(Vector3(0, 5, 3), Vector3.FORWARD, 4)
	pellets._physics_process(1.0 / 60.0)
	_check(hits.size() <= ceili(80.0 * 0.025) and cloud.count > 0 and pellets.active_count() == 1,
		"An artificial overlapping fixture obeys the adaptive tail contact budget")
	for frame in range(149):
		pellets._physics_process(1.0 / 60.0)
		if cloud.count == 0: break
	_check(hits.size() == 80 and cloud.count == 0,
		"Budgeted work resumes at its contact point without skipping the remaining balloons")
	pellets.clear()
	_check(pellets.active_count() == 0, "Round cleanup removes every persistent piercing projectile")
	var result := {"passed": checks.all(func(item): return item.passed), "checks": checks, "syntheticOnly": true}
	var report := FileAccess.open("res://qa/penetration-check.json", FileAccess.WRITE)
	report.store_string(JSON.stringify(result, "  "))
	report.close()
	print("BALLOON_PENETRATION ", JSON.stringify(result))
	world.queue_free()
	await process_frame
	quit(0 if result.passed else 1)
