extends SceneTree

var checks: Array[Dictionary] = []

func _initialize() -> void:
	_run.call_deferred()

func _check(ok: bool, title: String) -> void:
	checks.append({"name": title, "passed": ok})

func _run() -> void:
	var elder = preload("res://mod/elder_neighbor.gd").new()
	var spouse = preload("res://mod/waiting_spouse.gd").new()
	root.add_child(elder)
	root.add_child(spouse)
	_check(elder._built and spouse._built, "Both original GLBs import with their complete animation pivots")
	for actor in [elder, spouse]:
		var surfaces := 0
		var painted := true
		for node in actor.find_children("*", "MeshInstance3D", true, false):
			for surface in range(node.mesh.get_surface_count()):
				surfaces += 1
				var material = node.get_active_material(surface)
				painted = painted and material is StandardMaterial3D and material.vertex_color_use_as_albedo and not material.vertex_color_is_srgb
		_check(surfaces > 10 and painted, "All %s surfaces use their authored linear vertex colours" % actor.get_script().resource_path.get_file())
	var finite := true
	var level_feet := true
	var feet_above_ground := true
	for frame in range(3600):
		elder.rotation.y = float(frame) * 0.007
		elder.update_pose(["idle", "walk", "lock", "hug"][int(frame / 120.0) % 4], 1.0 / 60.0, float(frame % 55))
		spouse.update_pose(1.0 / 60.0, frame % 240 > 180, frame % 480 > 360)
		for actor in [elder, spouse]:
			for joint in actor._visual.find_children("*", "Node3D", true, false):
				finite = finite and joint.global_transform.is_finite()
		for foot in [elder._left_foot, elder._right_foot]:
			level_feet = level_feet and foot.global_basis.y.normalized().dot(Vector3.UP) > 0.99
			feet_above_ground = feet_above_ground and foot.global_position.y >= 0.06 and foot.global_position.y < 0.20
	_check(finite, "A minute of walk, wait, lock and greeting transitions keeps every joint finite")
	_check(level_feet and feet_above_ground, "Walking soles remain level and their ankles above the garden")
	elder.free()
	spouse.free()
	var toy = preload("res://mod/toy_blaster.gd")
	for tier in range(preload("res://mod/flight_state.gd").WEAPON_NAMES.size()):
		var model = toy.build(tier)
		root.add_child(model)
		var sockets: Array[Node] = model.find_children("MuzzleSocket" if tier < 4 or tier == 5 else "MuzzleSocket_*", "Node3D", true, false)
		var tips: Array[Node] = model.find_children("MuzzleTip*", "Marker3D", true, false)
		sockets.sort_custom(func(a, b): return String(a.name).naturalnocasecmp_to(String(b.name)) < 0)
		tips.sort_custom(func(a, b): return String(a.name).naturalnocasecmp_to(String(b.name)) < 0)
		var matches: bool = sockets.size() == [1, 1, 1, 1, 2, 1, 2, 6, 1, 2][tier] and tips.size() == sockets.size()
		for index in range(mini(sockets.size(), tips.size())):
			matches = matches and sockets[index].global_position.distance_to(tips[index].global_position) < 0.0001
		_check(matches, "Tier %d projectile origins match every modeled barrel lip" % (tier + 1))
		model.free()
	var result := {"passed": checks.all(func(check): return check.passed), "checks": checks, "syntheticOnly": true}
	print("BALLOON_CHARACTERS ", JSON.stringify(result))
	quit(0 if result.passed else 1)
