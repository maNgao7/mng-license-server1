extends "TurkiyeHarbor.gd"
## Reuse Türkiye's hulls and wake batching, on geometry-validated ocean loops.
## Pure scenery: no army, profile, live-event or combat state is written.

const WORLD_CENTERS := [Vector2(245, 490), Vector2(660, 490), Vector2(785, 770),
	Vector2(1170, 870), Vector2(1650, 530), Vector2(300, 840)]
var water: RefCounted
var clearances: Array[float] = []

func configure(canvas: Control, _atlas: Dictionary) -> void:
	name = "WorldOceanTraffic"
	_canvas = canvas
	water = canvas.base_map.get_meta("world_water")
	_paint = StandardMaterial3D.new()
	_paint.vertex_color_use_as_albedo = true
	_paint.roughness = 0.86
	# Reuse existing ship profiles and paints. Fleet size follows available safe water.
	for i in WORLD_CENTERS.size():
		var entry: Array = TRAFFIC[i % TRAFFIC.size()]
		var length := minf(float(entry[4]), 0.78)
		# Includes the full curved wake, hull, bob and raster sampling margin.
		var clearance: float = length * 1.65 * 1920.0 / canvas.BOARD_WIDTH + 6.0
		var center: Vector2 = water.safe_berth(WORLD_CENTERS[i], clearance + 65.0)
		if not center.is_finite():
			continue
		var route := _route(canvas, center, Vector2(58, 32))
		if not water.route_is_water(canvas, route, clearance):
			continue
		var ship := Vessel.new()
		ship.route = route
		ship.kind = entry[1]
		ship.length = length
		ship.speed = float(entry[5]) * 0.65
		ship.wake_tail = float(entry[8]) if entry.size() > 8 else 1.0
		ship.phase = TAU * float(entry[6])
		ship.distance = route.get_baked_length() * float(entry[6])
		ship.mesh = MeshInstance3D.new()
		ship.mesh.name = "World" + str(entry[0])
		ship.mesh.mesh = _ship_mesh(ship.kind, Color(entry[7]))
		ship.mesh.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(ship.mesh)
		_fleet.append(ship)
		clearances.append(clearance)
	_make_wakes()
	_process(0.0)

func _process(delta: float) -> void:
	if not is_instance_valid(_canvas) or not is_instance_valid(_canvas.app):
		return
	if _canvas.app.is_paused() or get_tree().paused:
		return
	_elapsed += delta
	for i in _fleet.size():
		var ship := _fleet[i]
		ship.distance = fposmod(ship.distance + delta * ship.speed, ship.route.get_baked_length())
		var at := _route_at(ship.route, ship.distance)
		var course := _heading(ship.route, ship.distance)
		var yaw := atan2(course.x, course.z)
		var swell := _elapsed * 1.6 + ship.phase
		ship.mesh.position = at + Vector3.UP * (WATER_Y + sin(swell) * 0.006)
		ship.mesh.rotation = Vector3(cos(swell * 0.73) * 0.016, yaw, sin(swell * 1.13) * 0.038)
		ship.mesh.scale = Vector3.ONE * ship.length
		var facing := Basis(Vector3.UP, yaw)
		_wake_batch.set_instance_transform(i, Transform3D(facing.scaled(Vector3.ONE * ship.length),
			at + Vector3.UP * (WATER_Y + 0.004)))
		var astern := _route_at(ship.route, ship.distance - ship.length * (0.43 + 0.50 * ship.wake_tail))
		var bend := clampf((astern - at).dot(facing.x) / ship.length, -0.26, 0.26)
		_wake_batch.set_instance_custom_data(i, Color(0.5 + bend, ship.phase / TAU, ship.wake_tail, 1.0))
