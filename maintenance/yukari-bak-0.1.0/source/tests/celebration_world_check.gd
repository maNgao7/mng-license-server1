extends SceneTree
## Isolated headless regression: no main, player, balloon cloud, bridge or LIVE.
## Rendering and listening evidence belongs to the later native review.

const Countdown = preload("res://mod/home_countdown.gd")
const Neighborhood = preload("res://mod/neighborhood.gd")

class ObservedCountdown extends Countdown:
	var audio_events := 0

	func _play_win_chime() -> void:
		audio_events += 1
		super._play_win_chime()

var failures: Array[String] = []
var checks := 0


func _initialize() -> void:
	_run.call_deferred()


func _check(ok: bool, title: String) -> void:
	checks += 1
	if not ok:
		failures.append(title)
		push_error(title)


func _run() -> void:
	create_timer(35.0).timeout.connect(func(): quit(1))
	_check(DisplayServer.get_name() == "headless", "This narrow test runs headless")
	_check_countdown()
	_check_world()
	await process_frame
	print("BALLOON_CELEBRATION_WORLD ", JSON.stringify({"passed": failures.is_empty(),
		"checks": checks, "failures": failures, "native_visual_audio_tested": false,
		"live_tested": false}))
	quit(0 if failures.is_empty() else 1)


func _check_countdown() -> void:
	var wrapper := Control.new()
	wrapper.size = Vector2(1280, 720)
	root.add_child(wrapper)
	var ui := ObservedCountdown.new()
	wrapper.add_child(ui)
	ui.set_process(false)
	_check(not ui.visible and ui.audio_events == 0 and ui._confetti.is_empty(),
		"The countdown starts hidden with no celebration")
	_check(ui._chime.bus == &"Efekt" and AudioServer.get_bus_index(ui._chime.bus) >= 0
		and ui._chime.max_polyphony == 1 and not ui._chime.autoplay,
		"A single non-autoplay voice uses the existing Efekt bus")
	var stream: AudioStreamWAV = ui._chime.stream
	var samples: PackedByteArray = stream.data
	var peak := 0.0
	var energy := 0.0
	for i: int in range(samples.size() / 2):
		var sample := float(samples.decode_s16(i * 2)) / 32768.0
		peak = maxf(peak, absf(sample))
		energy += sample * sample
	var rms := sqrt(energy / float(samples.size() / 2))
	_check(peak < 0.5 and rms > 0.01 and rms < 0.12 and stream.get_length() <= 1.5
		and stream.loop_mode == AudioStreamWAV.LOOP_DISABLED and ui._chime.volume_db <= -8.0,
		"The short non-looping synthesized chime has gentle level and sample headroom")
	_check(samples.decode_s16(0) == 0 and absi(samples.decode_s16(samples.size() - 2)) <= 1,
		"The chime starts and ends without a PCM step")
	for seconds: int in range(10, 0, -1):
		ui.present("returning", 1.0 - seconds / 10.0, seconds, 4)
		_check(ui.visible and ui._number.text == str(seconds)
			and not ui._heading.visible and not ui._caption.visible
			and ui._confetti.is_empty() and ui.audio_events == 0,
			"Returning shows only the bare %d with no celebration" % seconds)
	ui.present("locked", 1.0, 0, 5)
	var original_children := ui.get_child_count()
	_check(ui.audio_events == 1 and ui._chime.playing and ui._number.text == "KAZANDIN"
		and ui._confetti.size() == 100, "First locked entry plays one chime and bursts 100 pieces")
	var bounded := true
	for particle: Dictionary in ui._confetti:
		bounded = bounded and particle.offset.length() <= 15.0
		bounded = bounded and particle.velocity.length() <= 311.0
		bounded = bounded and particle.life <= Countdown.CONFETTI_LIFETIME
		bounded = bounded and particle.dimensions.x <= 5.0 and particle.dimensions.y <= 10.0
	_check(bounded and Countdown.CONFETTI_LIFETIME <= 3.0,
		"The centered burst has bounded size, velocity, lifetime and count")
	ui._process(0.2)
	for frame: int in range(600):
		ui.present("locked", 1.0, 0, 5 + frame)
	_check(ui.audio_events == 1 and ui._confetti.size() == 100
		and is_equal_approx(ui._celebration_age, 0.2) and ui.get_child_count() == original_children,
		"Repeated locked presentation, including WIN changes, adds no sound, particles or nodes")
	ui._process(Countdown.CONFETTI_LIFETIME)
	ui.present("locked", 1.0, 0, 6)
	_check(ui._confetti.is_empty() and ui.audio_events == 1,
		"Particles expire while locked and cannot restart on the same entry")
	ui.present("waiting", 0.0, 10, 6)
	_check(not ui.visible and ui._confetti.is_empty() and not ui._chime.playing,
		"A new round clears celebration audio and particles")
	ui.present("locked", 1.0, 0, 7)
	_check(ui.audio_events == 2 and ui._confetti.size() == 100,
		"The next round can celebrate exactly once")
	ui.hide()
	_check(ui._confetti.is_empty() and not ui._chime.playing, "Direct hide clears particles and audio immediately")
	ui.present("locked", 1.0, 0, 7)
	_check(ui.visible and ui.audio_events == 2 and ui._confetti.is_empty(),
		"Showing the same locked entry after hiding does not replay")
	ui.present("waiting", 0.0, 10, 7)
	ui.present("locked", 1.0, 0, 8)
	wrapper.hide()
	_check(ui.audio_events == 3 and ui._confetti.is_empty() and not ui._chime.playing,
		"Hiding an ancestor also clears active celebration")
	wrapper.show()
	ui.present("locked", 1.0, 0, 8)
	_check(ui.audio_events == 3 and ui._confetti.is_empty(), "Ancestor visibility cannot replay a locked win")
	for phase: String in ["waiting", "paused", "resuming", "returning"]:
		ui.present(phase, 0.0, 10, 8)
		_check(ui._confetti.is_empty() and not ui._chime.playing,
			"Phase %s contains no stale celebration" % phase)
		ui.present("locked", 1.0, 0, 8)
	wrapper.free()
	print("CELEBRATION_CHIME ", JSON.stringify({"peak": peak, "rms": rms, "seconds": stream.get_length()}))


func _check_world() -> void:
	var scenery := Neighborhood.new()
	root.add_child(scenery)
	var result: Dictionary = scenery.build()
	var house: Node3D = result.house
	var grounded: Node3D = scenery.get_node("GroundedWorld")
	var landscape: Node3D = grounded.get_node("DistantLandscape")
	var ground: MeshInstance3D = landscape.get_node("ContinuousGroundAndHills")
	var material: StandardMaterial3D = ground.material_override
	var environment: Environment = grounded.get_node("SuburbanDaylight").environment
	var sky_material: ProceduralSkyMaterial = environment.sky.sky_material
	_check(landscape.get_parent() == grounded and landscape.get_child_count() == 1
		and landscape.find_children("*", "CollisionObject3D", true, false).is_empty()
		and landscape.find_children("*", "CollisionShape3D", true, false).is_empty()
		and not landscape.is_processing() and not ground.is_processing(),
		"The distant landscape is stationary, visual-only and contains one mesh")
	var arrays: Array = ground.mesh.surface_get_arrays(0)
	var vertices: PackedVector3Array = arrays[Mesh.ARRAY_VERTEX]
	var indices: PackedInt32Array = arrays[Mesh.ARRAY_INDEX]
	var normals: PackedVector3Array = arrays[Mesh.ARRAY_NORMAL]
	var bounds := ground.mesh.get_aabb()
	_check(ground.mesh.get_surface_count() == 1 and indices.size() / 3 <= 4000
		and ground.cast_shadow == GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		and material.transparency == BaseMaterial3D.TRANSPARENCY_DISABLED,
		"Distant ground and low hills cost one opaque draw, fewer than 4k triangles and no shadow pass")
	_check(bounds.size.x >= 24000.0 and bounds.size.z >= 24000.0
		and bounds.size.y > 20.0 and bounds.size.y < 80.0,
		"Ground extends well beyond 1400/2000 m clipping, with restrained low hill relief")
	var flat_center := true
	for i: int in range(vertices.size()):
		if Vector2(vertices[i].x, vertices[i].z).length() <= 320.01:
			flat_center = flat_center and is_zero_approx(vertices[i].y)
		flat_center = flat_center and normals[i].is_finite() and normals[i].y > 0.0
	_check(flat_center and is_equal_approx(landscape.position.y, -0.065),
		"The visual floor remains below the original playable floor and the neighborhood has no new relief")
	var edges: Dictionary = {}
	for i: int in range(0, indices.size(), 3):
		for corner: int in range(3):
			var a := indices[i + corner]
			var b := indices[i + (corner + 1) % 3]
			var key := Vector2i(mini(a, b), maxi(a, b))
			edges[key] = int(edges.get(key, 0)) + 1
	var continuous := true
	var outer_edges := 0
	for edge: Vector2i in edges:
		if edges[edge] == 1:
			outer_edges += 1
			continuous = continuous and Vector2(vertices[edge.x].x, vertices[edge.x].z).length() > 11999.0
			continuous = continuous and Vector2(vertices[edge.y].x, vertices[edge.y].z).length() > 11999.0
		else:
			continuous = continuous and edges[edge] == 2
	_check(continuous and outer_edges == 128, "Wrapped terrain has no cracks, center hole or open hillside seam")
	_check(environment.fog_enabled and environment.fog_mode == Environment.FOG_MODE_DEPTH
		and environment.fog_depth_begin >= 200.0 and environment.fog_depth_end < 1400.0
		and environment.fog_density == 1.0 and environment.fog_sky_affect == 0.0
		and environment.fog_light_color == sky_material.ground_bottom_color
		and sky_material.ground_horizon_color == sky_material.sky_horizon_color,
		"Distance haze finishes before clipping and matches the sky's lower hemisphere")
	var faces := ground.mesh.get_faces()
	var covered := true
	# Actual player flight altitude and the 180 m house's overview position.
	for camera: Vector3 in [Vector3(0, 180, 18), Vector3(25, 199, 29)]:
		for sector: int in range(16):
			var angle := TAU * sector / 16.0
			for radius: float in [0.0, 450.0, 1000.0]:
				var target := landscape.position + Vector3(cos(angle) * radius, -80.0, sin(angle) * radius)
				covered = covered and camera.distance_to(target) < 1400.0
				covered = covered and _hits_mesh(faces, ground.to_local(camera), ground.to_local(target))
	_check(covered, "High player/overview look-down rays meet real terrain in all sixteen directions")
	var stationary := landscape.global_transform
	var collision: CollisionShape3D = grounded.get_node("GroundAndGardenCollision").get_child(0)
	_check(collision.position == Vector3(0, -0.5, -10) and collision.shape.size == Vector3(180, 1, 160)
		and house.position == Neighborhood.HOUSE_ORIGIN, "Original floor collision and house placement are preserved")
	house.position.y = 180.0
	_check(landscape.global_transform == stationary, "The ground and hills do not rise with FlyingHouse")
	var children := scenery.get_child_count()
	_check(scenery.build().house == house and scenery.get_child_count() == children
		and grounded.get_node("DistantLandscape") == landscape, "Building twice cannot duplicate distant scenery")
	print("CELEBRATION_WORLD_BUDGET ", JSON.stringify({"draws": 1, "triangles": indices.size() / 3,
		"radius_m": bounds.size.x * 0.5, "max_hill_m": bounds.size.y}))
	scenery.free()


func _hits_mesh(faces: PackedVector3Array, start: Vector3, end: Vector3) -> bool:
	for i: int in range(0, faces.size(), 3):
		if Geometry3D.segment_intersects_triangle(start, end, faces[i], faces[i + 1], faces[i + 2]) != null:
			return true
	return false
