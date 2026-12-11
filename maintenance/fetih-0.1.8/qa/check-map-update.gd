extends SceneTree

const SWORDS = preload("../mod/BattleSwords.gd")
const ATLAS = preload("../mod/TurkiyeMap.gd")
var failures := 0
var checks := 0

func _initialize() -> void:
	run.call_deferred()

func check(value: bool, label: String) -> void:
	checks += 1
	if not value:
		failures += 1
		printerr("MAP_UPDATE_FAILED: " + label)

func area(polygon: PackedVector2Array) -> float:
	var result := 0.0
	for i in polygon.size():
		result += polygon[i].cross(polygon[(i + 1) % polygon.size()])
	return absf(result * 0.5)

func atlas_checks() -> void:
	for map_id: String in ["turkiye", "world"]:
		var data: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://assets/maps/" + map_id + ".json"))
		var count := 20 if map_id == "turkiye" else 18
		check(data.regions.size() == count, map_id + " region count")
		check(int(data.topologyVersion) == 2 and data.legacyRegionGroups.size() == count, map_id + " versioned topology")
		var coverage := {}
		for i in count:
			var region: Dictionary = data.regions[i]
			var polygon := ATLAS.points(region.polygon)
			check(not Geometry2D.triangulate_polygon(polygon).is_empty(), "simple connected polygon " + str(i))
			check(Geometry2D.is_point_in_polygon(ATLAS.point(region.center), polygon), "interior number marker " + str(i))
			for legacy in data.legacyRegionGroups[i]:
				coverage[int(legacy)] = int(coverage.get(int(legacy), 0)) + 1
			for neighbor in region.neighbors:
				check(int(neighbor) != i and int(neighbor) >= 0 and int(neighbor) < count
					and data.regions[int(neighbor)].neighbors.any(func(other: Variant) -> bool: return int(other) == i), "reciprocal adjacency")
			for j in range(i + 1, count):
				var overlap := 0.0
				for piece in Geometry2D.intersect_polygons(polygon, ATLAS.points(data.regions[j].polygon)):
					overlap += area(piece)
				check(overlap < 0.6, "%s %d/%d no overlapping ownership: %.3f" % [map_id, i, j, overlap])
		check(coverage.size() == (15 if map_id == "turkiye" else 34), map_id + " complete old coverage")
		for legacy in coverage:
			check(coverage[legacy] == (2 if map_id == "turkiye" and legacy in [5, 7, 8, 12, 14] else 1), "exact split/merge membership")
		if map_id == "world":
			var expected := [[0, 1], [2, 3], [4], [5, 6], [7, 8], [9], [10, 11, 12, 13, 14, 15, 24],
				[16], [17], [18, 19], [20], [21], [22, 23], [25], [26], [27, 30], [28, 29], [31, 32, 33]]
			for i in expected.size():
				var actual: Array = data.legacyRegionGroups[i].map(func(value: Variant) -> int: return int(value))
				check(actual == expected[i], "exact user merge group " + str(i))
		var reached := {0: true}
		var queue := [0]
		while not queue.is_empty():
			for neighbor in data.regions[queue.pop_front()].neighbors:
				if not reached.has(int(neighbor)):
					reached[int(neighbor)] = true
					queue.append(int(neighbor))
		check(reached.size() == count, map_id + " navigation still connects every region")

func scene_checks() -> void:
	var profile := OS.get_environment("TIKMNG_ANIMAL_PROFILE")
	if not profile.get_file().begins_with("map-update-") or "--self-test" not in OS.get_cmdline_user_args():
		check(false, "isolated profile required")
		return
	var app: Node = load("res://mod/LiveWar.gd").new()
	app.mod_root = "res://mod"
	root.add_child(app)
	app.set_process(false)
	await process_frame
	app.rules.set_battle_seconds(20.0)
	for i in 4:
		var owner := "map_qa_" + str(i)
		check(app.accept_live_event({"type": "chat", "eventId": "visual:" + owner, "username": owner,
			"comment": "katıl"}), "free participation fixture")
		if i == 0:
			check(app.grant_publisher_soldiers(owner, 9750).ok, "manual army strength")
		check(app.drop_army(owner, i).ok, "normal placement")
	check(app.start_surrounding_attack(0, false), "simultaneous attack from ordinary publisher action")
	var layer: Node3D = app.canvas.military
	var previous_elapsed := 0.0
	for elapsed in [0.0, 1.0, 5.0, 10.0]:
		if elapsed > 0.0:
			app.rules.tick(elapsed - previous_elapsed)
		previous_elapsed = elapsed
		app.canvas._process(0.0)
		layer._process(0.16)
		var front_ids := {}
		var counts := {}
		for entry in layer._active.values():
			var key: String = entry.owner + ":" + str(entry.kind)
			counts[key] = int(counts.get(key, 0)) + 1
			check(counts[key] <= layer.PLAYER_LIMITS[entry.kind], "parallel fronts never clone owner model budget")
			var pose: Dictionary = entry.pose
			if entry.owner == "map_qa_0" and entry.kind == &"Helicopter" and pose.mode == &"deploy":
				front_ids[str(pose.battle)] = true
				var front: Dictionary = {}
				for candidate in app.canvas.battle_fronts():
					if candidate.id == pose.battle:
						front = candidate
				if not front.is_empty():
					var direction: Vector3 = layer._world_direction(front.direction if entry.owner == front.winner else -front.direction)
					check(pose.facing.dot(direction) > 0.99, "helicopter always faces its own attacked front")
					if front.travel >= 1.0:
						var at := Vector2((pose.target.x / 26.0 + 0.5) * 1920.0, (pose.target.z / 16.0 + 0.5) * 1080.0)
						check(at.dot(front.direction) <= float(front.formation_threshold) - 2.9,
							"winning helicopter never stages beyond captured territory")
		check(front_ids.size() == 3, "one owner's helicopters cover all three live fronts")
	for elapsed in [0.05, 0.5, 0.8]:
		var sample := SWORDS.sample(Vector2.ZERO, Vector2(100, 0), elapsed)
		check(sample.position.x > 0 and sample.position.x < 101, "sword moves only source to target")
	check(SWORDS.sample(Vector2.ZERO, Vector2(100, 0), 0.5).scale > SWORDS.sample(Vector2.ZERO, Vector2(100, 0), 0.02).scale, "sword grows toward middle")
	check(SWORDS.sample(Vector2.ZERO, Vector2(100, 0), 0.8).scale < SWORDS.sample(Vector2.ZERO, Vector2(100, 0), 0.4).scale, "sword shrinks on arrival")
	app.queue_free()
	await process_frame
	await process_frame

func run() -> void:
	atlas_checks()
	await scene_checks()
	print("FETIH_MAP_UPDATE: %d checks; failures=%d" % [checks, failures])
	quit(0 if failures == 0 else 1)
