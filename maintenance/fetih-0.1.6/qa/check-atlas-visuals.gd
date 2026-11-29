extends SceneTree
## Narrow visual regression. Requires an isolated atlas-visual-* profile and --self-test.
## Optional --capture-dir=<absolute path>, graphical Compatibility renderer for PNG proof.

var app: Node
var failures := 0
var capture_dir := ""

func _initialize() -> void:
	run.call_deferred()

func run() -> void:
	if not OS.get_environment("TIKMNG_ANIMAL_PROFILE").get_file().begins_with("atlas-visual-") \
		or "--self-test" not in OS.get_cmdline_user_args():
		printerr("Atlas visual QA requires an isolated atlas-visual-* profile and --self-test")
		quit(1)
		return
	for argument in OS.get_cmdline_user_args():
		if argument.begins_with("--capture-dir="):
			capture_dir = argument.trim_prefix("--capture-dir=")
	root.size = Vector2i(1280, 800)
	app = load("res://mod/LiveWar.gd").new()
	app.mod_root = "res://mod"
	root.add_child(app)
	app.set_process(false)
	await process_frame
	await process_frame
	var canvas: Control = app.canvas
	var surface: Node3D = canvas.territory_surface
	check(surface.surfaces.size() == canvas.regions.size(), "surface count follows current geometry")
	check(surface.atlas_mode, "both atlas maps use relief")
	check(app.rules.round_phase() == "staging", "visual setup leaves staging unchanged")
	for region in canvas.regions:
		check(region.polygon == region.display_polygon, "visuals do not expand picking geometry")
	canvas.reset_view()
	canvas.hovered = -1
	await capture("terrain-overview")
	var chosen: Dictionary = canvas.regions[0]
	for region in canvas.regions:
		if region.bounds.get_area() > chosen.bounds.get_area():
			chosen = region
	var event := {"type": "gift", "eventId": "atlas-visual-fixture", "username": "atlas_owner", "giftCoinValue": 1, "repeatCount": 1}
	check(app.accept_live_event(event), "isolated owner fixture accepted")
	app._approve_gifts("atlas_owner")
	app._approve_attack_request(event.eventId)
	check(app.drop_army("atlas_owner", chosen.id).ok, "native army placement works")
	# A known local source image exercises the same avatar_for / native mipmap path.
	app.avatars["atlas_owner"] = load("res://assets/art/fetih-startup.jpg")
	canvas._process(3.0)
	canvas.waves.clear()
	canvas._process(0.0)
	surface._process(0.0)
	var tile: Dictionary = surface.surface_by_region[chosen.id]
	check(tile.material.get_shader_parameter("has_portrait"), "native owner source reaches spatial surface")
	var center: Vector2 = tile.material.get_shader_parameter("portrait_center")
	var photo_size: Vector2 = tile.material.get_shader_parameter("portrait_size")
	var photo_ratio: Vector2 = tile.material.get_shader_parameter("portrait_ratio")
	var state_before := JSON.stringify(app.state)
	for focus in range(surface.Focus.size()):
		surface._set_focus(tile, focus, "atlas_owner", app.player_color("atlas_owner"))
		check(float(tile.border.material_override.get_shader_parameter("border_scale")) <= 1.30, "thin border in focus %d" % focus)
	canvas.selected_region = chosen.id
	canvas.hovered = chosen.id
	for zoom: float in [0.7, 1.0, 1.6, 2.25, 4.0, 6.0]:
		canvas.zoom_factor = zoom
		canvas._apply_transform()
		canvas._process(0.0)
		surface._process(0.0)
		var strength := float(tile.material.get_shader_parameter("portrait_strength"))
		check(is_equal_approx(strength, smoothstep(1.05, 2.25, zoom)), "gradual portrait LOD at %.2f" % zoom)
		check(tile.material.get_shader_parameter("portrait_center") == center \
			and tile.material.get_shader_parameter("portrait_size") == photo_size \
			and tile.material.get_shader_parameter("portrait_ratio") == photo_ratio, "photo UVs remain fixed at %.2f" % zoom)
	canvas.zoom_factor = 1.0
	canvas.pan_world = canvas.fit_center
	canvas._apply_transform()
	await capture("owned-far-selected")
	canvas.pan_world = canvas.world_point(chosen.center)
	canvas.zoom_factor = 1.6
	canvas._apply_transform()
	await capture("owned-blend-selected")
	canvas.zoom_factor = 2.5
	canvas._apply_transform()
	await capture("owned-close-selected")
	canvas.set_view_tilt(32.0)
	canvas.rotate_view(0.55)
	await capture("owned-tilted-selected")
	check(JSON.stringify(app.state) == state_before, "camera, terrain and focus do not change gameplay state")
	if app.map_id == "world":
		var water: RefCounted = canvas.base_map.get_meta("world_water")
		var ocean: MeshInstance3D = canvas.stage_view.get_node("WorldOcean")
		check(ocean.material_override.shader.resource_path.ends_with("TurkiyeSea.gdshader"), "world reuses Türkiye ocean shader")
		check(ocean.material_override.get_shader_parameter("has_shoreline"), "world coast field is enabled")
		var traffic: Node3D = canvas.stage_view.get_node("WorldOceanTraffic")
		check(not traffic._fleet.is_empty(), "safe moving ocean traffic exists")
		for i in traffic._fleet.size():
			var ship = traffic._fleet[i]
			check(water.route_is_water(canvas, ship.route, traffic.clearances[i]), "whole wake-safe route %d" % i)
			for step in 64:
				var at: Vector3 = ship.route.sample_baked(ship.route.get_baked_length() * step / 64.0, true)
				var point := Vector2((at.x / canvas.BOARD_WIDTH + 0.5) * 1920.0, (at.z / canvas.BOARD_HEIGHT + 0.5) * 1080.0)
				check(exact_water(water.land, point, traffic.clearances[i]), "exact polygon clearance on route %d" % i)
		var warships: Node3D = canvas.stage_view.get_node("WorldWarships")
		check(not warships._fleet.is_empty(), "shared warship silhouettes exist")
		for ship in warships._fleet:
			var clearance: float = (ship.hull_length * 0.92 + 0.15) * 1920.0 / canvas.BOARD_WIDTH
			check(exact_water(water.land, ship.anchor, clearance), "warship hull and wake remain offshore")
		var atlas: Dictionary = canvas.base_map.get_meta("world_visual_atlas")
		for endpoints in atlas.get("seaRoutes", []):
			for segment in water.sea_segments(load("res://mod/TurkiyeMap.gd").points(endpoints)):
				for point in segment:
					check(exact_water(water.land, point, 0.0), "route ink never paints over land")
	print("ATLAS_VISUAL_METRICS: map=%s regions=%d draws=%d primitives=%d" % [app.map_id, canvas.regions.size(),
		Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME), Performance.get_monitor(Performance.RENDER_TOTAL_PRIMITIVES_IN_FRAME)])
	app.queue_free()
	await process_frame
	print("FETIH_ATLAS_VISUALS: failures=%d" % failures)
	quit(0 if failures == 0 else 1)

func exact_water(polygons: Array[PackedVector2Array], point: Vector2, clearance: float) -> bool:
	for polygon in polygons:
		if Geometry2D.is_point_in_polygon(point, polygon):
			return false
		for i in polygon.size():
			if point.distance_to(Geometry2D.get_closest_point_to_segment(point, polygon[i], polygon[(i + 1) % polygon.size()])) < clearance:
				return false
	return true

func capture(label: String) -> void:
	app.canvas._process(0.0)
	app.canvas.territory_surface._process(0.0)
	await process_frame
	if capture_dir.is_empty() or DisplayServer.get_name() == "headless":
		return
	await RenderingServer.frame_post_draw
	DirAccess.make_dir_recursive_absolute(capture_dir)
	var image: Image = app.canvas.stage_view.get_texture().get_image()
	check(image.save_png(capture_dir.path_join(app.map_id + "-" + label + ".png")) == OK, "capture " + label)

func check(condition: bool, message: String) -> void:
	if not condition:
		failures += 1
		printerr("ATLAS_VISUAL_FAILED: " + message)
