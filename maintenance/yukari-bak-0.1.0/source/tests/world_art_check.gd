extends SceneTree
## Isolated scenery test: no main scene, generated GLBs, bridge, or LIVE session.
## Optional -- --world-art-visual captures the existing gameplay camera angles.

const Neighborhood = preload("res://mod/neighborhood.gd")
var checks: Array[Dictionary] = []


func _initialize() -> void:
	_run.call_deferred()


func _check(ok: bool, title: String) -> void:
	checks.append({"name": title, "passed": ok})
	if not ok:
		push_error(title)


func _run() -> void:
	create_timer(40.0).timeout.connect(func(): quit(1))
	var scenery := Neighborhood.new()
	root.add_child(scenery)
	var result: Dictionary = scenery.build()
	var house: Node3D = result.house
	var grounded: Node3D = scenery.get_node("GroundedWorld")
	var sign_root: Node3D = house.get_node_or_null("TikMnGWoodenSign")
	_check(sign_root != null and sign_root.get_parent() == house, "The wooden sign is a direct FlyingHouse child")
	if sign_root == null:
		quit(1)
		return
	var letters: MeshInstance3D = sign_root.get_node("TikMnGLettering")
	_check(letters.mesh is TextMesh and letters.mesh.text == "TikMnG" and letters.mesh.depth > 0,
		"TikMnG uses readable, extruded geometry")
	_check(sign_root.has_node("HangerLeft") and sign_root.has_node("HangerRight"), "Two small hangers attach the plaque")
	_check(sign_root.find_children("*", "CollisionObject3D", true, false).is_empty(), "The sign adds no physics")
	var plaque: MultiMeshInstance3D = sign_root.get_node("Batch_sign_plaque_sign_edge")
	var bounds: AABB = plaque.get_aabb()
	bounds.position += sign_root.position
	_check(bounds.position.y > 7.125 and bounds.position.x > -0.1 and bounds.end.z > 3.4,
		"The plaque is on the front green gable, above the fascia and right window")
	var round_window := Rect2(Vector2(-2.65, 7.48), Vector2(1.1, 1.1))
	var spouse_window := Rect2(Vector2(0.755, 4.305), Vector2(2.59, 2.18))
	var sign_face := Rect2(Vector2(bounds.position.x, bounds.position.y), Vector2(bounds.size.x, bounds.size.y))
	_check(not sign_face.intersects(round_window) and not sign_face.intersects(spouse_window),
		"The sign does not cover either the round window or the wife's rectangular window")
	_check(house.position == Neighborhood.HOUSE_ORIGIN and house.scale == Vector3.ONE,
		"Original house origin and size are preserved")
	var collision: StaticBody3D = house.get_node("ClosedHouseCollision")
	_check(collision.get_child_count() == 2
		and collision.get_child(0).position == Vector3(0, 3.74, -0.5)
		and collision.get_child(0).shape.size == Vector3(8.4, 6.62, 7.4)
		and collision.get_child(1).position == Vector3(-2.1, 3.74, 3.65)
		and collision.get_child(1).shape.size == Vector3(3.9, 6.62, 1.0), "Both original house collision boxes are unchanged")
	var portals: Array[Node3D] = []
	for name: String in ["WestMountainTunnel", "EastMountainTunnel"]:
		var portal: Node3D = grounded.get_node_or_null(name)
		_check(portal != null, name + " exists in GroundedWorld")
		if portal == null:
			continue
		portals.append(portal)
		var road: MeshInstance3D = portal.get_node("ConnectedRoad")
		var road_bounds: AABB = road.mesh.get_aabb()
		var joint: Vector3 = portal.to_global(Vector3(0, 0.012, 54))
		_check(is_equal_approx(absf(joint.x), 90.0) and is_equal_approx(joint.z, 16.5)
			and is_equal_approx(road_bounds.end.z, 54.0) and is_equal_approx(road_bounds.position.z, -24.0),
			name + " joins the existing main road exactly and continues 24 m inside the mountain")
		_check(portal.get_node("RecessedBore").mesh.get_aabb().size.z == 24.0
			and portal.get_node("TunnelDarkness").position == Vector3.ZERO, name + " has a recessed arch interior")
		var open := true
		var clearance: Array[Vector2] = [Vector2(0, 7.4)]
		for x: float in [-3.8, 0, 3.8]:
			for y: float in [0.6, 2.4, 4.6]:
				clearance.append(Vector2(x, y))
		for sample: Vector2 in clearance:
			var ray_start := portal.to_global(Vector3(sample.x, sample.y, 8))
			var ray_end := portal.to_global(Vector3(sample.x, sample.y, -22))
			for mesh: MeshInstance3D in portal.find_children("*", "MeshInstance3D", true, false):
				if mesh.name != "TunnelDarkness":
					open = open and not _intersects_mesh(mesh, ray_start, ray_end)
			for mesh: MeshInstance3D in grounded.get_node("DistantMountains").get_children():
				open = open and not _intersects_mesh(mesh, ray_start, ray_end)
		_check(open, name + " keeps the bore clear across ten width/height samples, including the crown")
		_check(portal.find_children("*", "CollisionObject3D", true, false).is_empty()
			and portal.find_children("*", "CSGShape3D", true, false).is_empty(), name + " uses no new physics or runtime CSG")
	var poses: Array[Transform3D] = []
	for portal: Node3D in portals:
		poses.append(portal.global_transform)
	var local_sign := sign_root.transform
	for altitude: float in [0, 2, 180]:
		house.position.y = altitude
		_check(sign_root.transform == local_sign
			and sign_root.global_position.is_equal_approx(house.to_global(local_sign.origin)),
			"The entire sign follows the house at %.0f m" % altitude)
		for i: int in range(portals.size()):
			_check(portals[i].global_transform == poses[i], "Portals stay grounded at %.0f m" % altitude)
	house.position = Neighborhood.HOUSE_ORIGIN
	var art_triangles := _triangle_count(sign_root) + _triangle_count(grounded.get_node("DistantMountains"))
	var art_draws := _draw_count(sign_root) + _draw_count(grounded.get_node("DistantMountains"))
	print("WORLD_ART_COUNTS sign=", _triangle_count(sign_root), " mountains=", _triangle_count(grounded.get_node("DistantMountains")))
	for portal: Node3D in portals:
		print("WORLD_ART_COUNTS ", portal.name, "=", _triangle_count(portal))
		art_triangles += _triangle_count(portal)
		art_draws += _draw_count(portal)
	_check(art_triangles < 34000 and art_draws <= 44, "World art fits 34k triangles and 44 opaque draws")
	var original_children := scenery.get_child_count()
	_check(scenery.build().house == house and scenery.get_child_count() == original_children,
		"Repeated build does not duplicate the sign, mountains, or portals")
	# During authoring this opt-in comparison verifies every pre-existing house
	# visual instance, house transform, and every collision against a local snapshot.
	var baseline_path := OS.get_environment("BALLOON_ART_BASELINE")
	if not baseline_path.is_empty():
		var baseline_script := GDScript.new()
		baseline_script.source_code = FileAccess.get_file_as_string(baseline_path)
		_check(baseline_script.reload() == OK, "The pre-edit baseline compiles")
		var baseline = baseline_script.new()
		root.add_child(baseline)
		baseline.build()
		_check(_protected_snapshot(scenery) == _protected_snapshot(baseline),
			"Every original house mesh, instance transform, and scene collision matches the pre-edit baseline")
		baseline.free()
	if "--world-art-visual" in OS.get_cmdline_user_args() and DisplayServer.get_name() != "headless":
		await _capture(scenery, house)
	var passed := checks.all(func(check: Dictionary): return check.passed)
	print("BALLOON_WORLD_ART ", JSON.stringify({"passed": passed, "checks": checks,
		"art_triangles": art_triangles, "art_draws": art_draws, "live_tested": false}))
	scenery.free()
	await process_frame
	# Let font atlas / procedural texture releases reach the render thread before
	# shutting down the optional desktop capture. Headless remains a quick check.
	if DisplayServer.get_name() != "headless":
		await create_timer(0.15).timeout
		await RenderingServer.frame_post_draw
	quit(0 if passed else 1)


func _intersects_mesh(instance: MeshInstance3D, a: Vector3, b: Vector3) -> bool:
	var start := instance.to_local(a)
	var end := instance.to_local(b)
	var faces := instance.mesh.get_faces()
	for i: int in range(0, faces.size(), 3):
		if Geometry3D.segment_intersects_triangle(start, end, faces[i], faces[i + 1], faces[i + 2]) != null:
			return true
	return false


func _triangle_count(node: Node) -> int:
	var count := 0
	if node is MeshInstance3D and node.mesh != null:
		count += node.mesh.get_faces().size() / 3
	elif node is MultiMeshInstance3D:
		count += node.multimesh.mesh.get_faces().size() / 3 * node.multimesh.instance_count
	for child: Node in node.get_children():
		count += _triangle_count(child)
	return count


func _draw_count(node: Node) -> int:
	var count := 1 if node is GeometryInstance3D else 0
	for child: Node in node.get_children():
		count += _draw_count(child)
	return count


func _protected_snapshot(scenery: Node) -> Array:
	var snapshot: Array = []
	for node: Node in scenery.find_children("*", "", true, false):
		var parts: PackedStringArray = []
		var ancestor: Node = node
		while ancestor != scenery:
			parts.insert(0, String(ancestor.name) if not String(ancestor.name).begins_with("@")
				else ancestor.get_class() + str(ancestor.get_index()))
			ancestor = ancestor.get_parent()
		var path := "/".join(parts)
		if "TikMnGWoodenSign" in path:
			continue
		if node is CollisionShape3D:
			var shape_size: Variant = node.shape.size if node.shape is BoxShape3D else Vector2(node.shape.radius, node.shape.height)
			snapshot.append([path, node.global_transform, shape_size])
		elif node is MultiMeshInstance3D and (path.begins_with("FlyingHouse/")
			or "Street/" in path or "StreetOpposite/" in path or "Lane/" in path):
			var transforms: Array = []
			for i: int in range(node.multimesh.instance_count):
				transforms.append(node.multimesh.get_instance_transform(i))
			snapshot.append([path, node.transform, node.multimesh.mesh.get_faces(), transforms])
		elif node is Node3D and node.name == "FlyingHouse":
			snapshot.append([path, node.transform])
	return snapshot


func _capture(scenery: Node3D, house: Node3D) -> void:
	root.mode = Window.MODE_WINDOWED
	root.size = Vector2i(1440, 900)
	house.position.y = 2.0
	var camera := Camera3D.new()
	camera.fov = 62
	camera.far = 500
	camera.current = true
	scenery.add_child(camera)
	var shots: Array[Array] = [
		["world-art-overview.png", Vector3(25, 21, 29), Vector3(0, 10, -8)],
		["world-art-sign.png", Vector3(4.8, 10.8, 3.5), Vector3(0.8, 8.4, -4.4)],
		["world-art-west-tunnel.png", Vector3(-103, 8, 32), Vector3(-144, 4, 16.5)],
		["world-art-east-tunnel.png", Vector3(103, 8, 32), Vector3(144, 4, 16.5)],
		["world-art-mountains.png", Vector3(34, 45, 70), Vector3(-24, 15, -65)],
	]
	await create_timer(0.5).timeout
	for shot: Array in shots:
		camera.position = shot[1]
		camera.look_at(shot[2])
		await process_frame
		await RenderingServer.frame_post_draw
		var path := ProjectSettings.globalize_path("res://qa/" + shot[0])
		_check(root.get_texture().get_image().save_png(path) == OK, "Saved " + shot[0])
