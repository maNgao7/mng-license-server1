extends Node3D
## Presentation only. Caller owns quantities and applies them on impact(token).
## Amount affects only the bounded visual sample. No retired weapon resources.
signal impact(token: String)

const TRACK_LIMIT := 16
const WHOOSH_LIMIT := 2
const BOMB_LIMIT := 2
const ADD_LIMIT := 96
const POP_MIN := 6
const POP_LIMIT := 12
const TARGET_SAMPLES := 96
const BURST_SITES := 12
const SCRAPS_PER_SITE := 4
const PALETTE := [Color("ff496d"), Color("ffd34e"), Color("45d6df"), Color("8472ef")]
const FLIGHT := 0.65
const ROCKET_FLIGHT := 1.1
const TAIL := 0.85
var cloud: Node3D
var _tracks: Array[Dictionary] = []
var _models: Dictionary = {}
var _epoch := 0
var _impact_token := ""
var _impact_point := Vector3.ZERO
var _whoosh: AudioStreamWAV
var _bomb: AudioStreamWAV
var _bubbles: AudioStreamWAV
var _bomb_voices: Array[AudioStreamPlayer] = []
var _next_bomb := 0

func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	_models = {"pop_balloons": _model("bomb"), "pop_all": _model("rocket"), "add_balloons": _model("balloon")}
	_whoosh = _make_whoosh()
	_bomb = _make_bomb()
	_bubbles = _make_bubbles()
	for i in range(BOMB_LIMIT):
		var voice := AudioStreamPlayer.new()
		voice.stream = _bomb
		voice.volume_db = -9.0
		voice.max_polyphony = 1
		add_child(voice)
		_bomb_voices.append(voice)
	var scraps := _model("scraps")
	var flash := _air_mesh()
	for i in range(TRACK_LIMIT):
		var projectiles := _instances(_models.pop_balloons, ADD_LIMIT)
		var debris := _instances(scraps, BURST_SITES * SCRAPS_PER_SITE)
		var ring := MeshInstance3D.new()
		ring.mesh = flash
		ring.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(ring)
		var sound := AudioStreamPlayer.new()
		sound.stream = _whoosh
		sound.volume_db = -3.0
		sound.max_polyphony = 1
		# Never route this secondary layer into a primary sound channel.
		add_child(sound)
		_tracks.append({"busy": false, "pending": false, "age": 0.0,
			"token": "", "kind": "", "projectiles": projectiles,
			"debris": debris, "ring": ring, "sound": sound,
			"positions": PackedVector3Array(), "targets": PackedVector3Array(),
			"colors": PackedColorArray()})
		_tracks[-1].positions.resize(ADD_LIMIT)
	clear()

func launch(token: String, kind: String, amount: int) -> bool:
	if token.is_empty() or kind not in ["pop_balloons", "pop_all", "add_balloons"] or (kind != "pop_all" and amount <= 0) or not is_inside_tree():
		return false
	for track in _tracks:
		if track.busy and track.token == token:
			return false
	for track in _tracks:
		if track.busy:
			continue
		var bounds := _cloud_bounds()
		track.busy = true
		track.pending = true
		track.token = token
		track.kind = kind
		track.age = 0.0
		track.center = bounds.get_center()
		track.extent = bounds.size * 0.5 + Vector3.ONE * 2.0
		track.duration = ROCKET_FLIGHT if kind == "pop_all" else FLIGHT
		track.sample = 1 if kind == "pop_all" else clampi(amount, 1, ADD_LIMIT) if kind == "add_balloons" else clampi(amount, POP_MIN, POP_LIMIT)
		track.burst_sample = BURST_SITES if kind == "pop_all" else clampi(amount, 1, BURST_SITES)
		_sync_cloud()
		_capture_targets(track)
		track.projectiles.multimesh.mesh = _models[kind]
		track.projectiles.multimesh.visible_instance_count = track.sample
		track.projectiles.show()
		track.debris.hide()
		track.ring.hide()
		_draw_flight(track, 0.0)
		if kind in ["pop_all", "add_balloons"] and AudioServer.get_bus_index(&"Efekt") >= 0:
			var playing: Array[Dictionary] = []
			for other in _tracks:
				if other.sound.playing:
					playing.append(other)
			while playing.size() >= WHOOSH_LIMIT:
				var oldest: Dictionary = playing[0]
				for other in playing:
					if (oldest.kind == "pop_all" and other.kind == "add_balloons") or (other.kind == oldest.kind and other.age > oldest.age):
						oldest = other
				# Addition bubbles never steal a descending rocket's cue.
				if kind == "add_balloons" and oldest.kind == "pop_all":
					return true
				oldest.sound.stop()
				playing.erase(oldest)
			track.sound.bus = &"Efekt"
			track.sound.stream = _whoosh if kind == "pop_all" else _bubbles
			track.sound.volume_db = -3.0 if kind == "pop_all" else -12.0
			track.sound.play()
		return true
	return false

func pending_count() -> int:
	var result := 0
	for track in _tracks:
		if track.pending:
			result += 1
	return result

func impact_position(token: String) -> Vector3:
	# Read-only handoff for the caller during impact(token). No damage is applied.
	if not token.is_empty() and token == _impact_token:
		return _impact_point
	for track in _tracks:
		if not token.is_empty() and track.token == token:
			return to_global(track.focus)
	return global_position

func clear() -> void:
	_epoch += 1
	_impact_token = ""
	for voice in _bomb_voices:
		voice.stop()
	_next_bomb = 0
	for track in _tracks:
		track.busy = false
		track.pending = false
		track.token = ""
		track.projectiles.hide()
		track.debris.hide()
		track.ring.hide()
		track.sound.stop()

func _exit_tree() -> void:
	clear()

func _process(delta: float) -> void:
	_sync_cloud()
	var due: Array[Dictionary] = []
	var epoch := _epoch
	for track in _tracks:
		if not track.busy:
			continue
		track.age += maxf(delta, 0.0)
		if track.age < track.duration:
			_draw_flight(track, track.age / track.duration)
			continue
		if track.pending:
			track.pending = false
			due.append({"token": track.token, "kind": track.kind, "point": to_global(track.focus)})
			track.projectiles.hide()
			track.sound.stop()
		_draw_tail(track, (track.age - track.duration) / TAIL)
		if track.age >= track.duration + TAIL:
			track.busy = false
			track.projectiles.hide()
			track.debris.hide()
			track.ring.hide()
	# Update the whole pool before invoking caller code (which may clear/relaunch).
	for event in due:
		if epoch != _epoch:
			break
		if event.kind in ["pop_balloons", "pop_all"]:
			_play_bomb()
		# A long frame may free/reuse slots inside an earlier impact callback.
		_impact_token = event.token
		_impact_point = event.point
		impact.emit(event.token)
		_impact_token = ""

func _play_bomb() -> void:
	if AudioServer.get_bus_index(&"Efekt") < 0:
		return
	# Fixed round-robin pool: dense impacts replace a voice, never allocate one.
	var voice := _bomb_voices[_next_bomb]
	_next_bomb = (_next_bomb + 1) % BOMB_LIMIT
	voice.stop()
	voice.bus = &"Efekt"
	voice.play()

func _sync_cloud() -> void:
	if is_instance_valid(cloud) and cloud.is_inside_tree():
		global_transform = cloud.global_transform

func _cloud_bounds() -> AABB:
	# Empty real clouds supply their current compact envelope through this API.
	var bounds := AABB(Vector3.ONE * -0.75, Vector3.ONE * 1.5)
	if is_instance_valid(cloud):
		if cloud.has_method("visual_bounds"):
			return cloud.visual_bounds()
		var centers: Variant = cloud.get("centers")
		if centers is Array and not centers.is_empty():
			bounds = AABB(centers[0], Vector3.ZERO)
			for point: Vector3 in centers:
				bounds = bounds.expand(point)
	return bounds

func _burst_origin(track: Dictionary, site: int) -> Vector3:
	var origin: Vector3 = track.targets[site]
	if track.kind == "pop_balloons" and site > 0:
		var angle := float(site) * 2.39996
		var spread := 0.75 * sqrt(float(site) / BURST_SITES)
		origin += track.right * cos(angle) * spread + track.up * sin(angle) * spread
	return origin

func _capture_targets(track: Dictionary) -> void:
	# Freeze presentation samples before the caller removes/rebuilds the cloud.
	track.targets.clear()
	track.colors.clear()
	var centers: Variant = cloud.get("centers") if is_instance_valid(cloud) else null
	var colors: Variant = cloud.get("colors") if is_instance_valid(cloud) else null
	var camera := get_viewport().get_camera_3d()
	var frame := Basis.IDENTITY
	if camera != null:
		frame = global_basis.inverse() * camera.global_basis
	track.right = frame.x.normalized()
	track.up = frame.y.normalized()
	track.front = frame.z.normalized()
	track.origin = to_local(camera.global_position) if camera != null else track.center + track.front * (track.extent.length() + 16.0)
	track.focus = track.center
	if track.kind == "add_balloons" and is_instance_valid(cloud) and cloud.has_method("addition_origin"):
		track.center = cloud.addition_origin()
		track.focus = track.center
	var focus_color: Color = PALETTE[0]
	if track.kind == "pop_balloons" and centers is Array and not centers.is_empty():
		# Constant work even with 500k representatives; never sweep/query damage.
		var toward_camera: Vector3 = (track.origin - track.center).normalized()
		var aim: Vector3 = track.center + toward_camera * track.extent.length() * 0.45
		var nearest := INF
		for sample in range(mini(TARGET_SAMPLES, centers.size())):
			var index := int(float(sample) * centers.size() / mini(TARGET_SAMPLES, centers.size()))
			var point: Vector3 = centers[index]
			var distance := point.distance_squared_to(aim)
			if distance < nearest:
				nearest = distance
				track.focus = point
				if colors is Array and index < colors.size():
					focus_color = colors[index]
	for i in range(BURST_SITES):
		var angle := float(i) * 2.39996
		var point: Vector3 = track.center + Vector3(cos(angle), sin(angle * 1.7) * 0.6, sin(angle)) * track.extent * 0.55
		var color: Color = PALETTE[i % PALETTE.size()]
		if track.kind == "pop_balloons":
			point = track.focus
			color = focus_color
		elif centers is Array and not centers.is_empty():
			var index := mini(centers.size() - 1, int(float(i) * centers.size() / BURST_SITES))
			point = centers[index]
			if colors is Array and index < colors.size():
				color = colors[index]
		track.targets.append(point)
		track.colors.append(color)
	track.starts = PackedVector3Array()
	for i in range(track.sample if track.kind == "pop_balloons" else 0):
		var lane := i % 3
		var row := i / 3
		var side := -1.0 if lane == 0 else 1.0 if lane == 1 else 0.0
		track.starts.append(track.origin + track.front * (3.5 + row * 0.5) + track.right * side * (2.0 + row * 0.65) + track.up * (0.25 + row * 0.35 + (1.2 if lane == 2 else 0.0)))

func _draw_flight(track: Dictionary, t: float) -> void:
	if track.kind == "add_balloons":
		_draw_add(track, t)
		return
	if track.kind == "pop_balloons":
		for i in range(track.sample):
			var point := _spiral_point(track, i, t)
			var tangent := _spiral_point(track, i, minf(1.0, t + 0.002)) - _spiral_point(track, i, maxf(0.0, t - 0.002))
			var forward: Vector3 = tangent.normalized() if tangent.length_squared() > 0.000001 else -track.front
			var right: Vector3 = forward.cross(track.up)
			if right.length_squared() < 0.000001:
				right = forward.cross(track.right)
			right = right.normalized()
			# Model nose is +Y; it follows the curve's tangent, including each coil.
			var basis := Basis(right, forward, right.cross(forward).normalized())
			track.positions[i] = point
			track.projectiles.multimesh.set_instance_transform(i, Transform3D(basis.scaled(Vector3.ONE * 0.85), point))
			track.projectiles.multimesh.set_instance_color(i, PALETTE[i % PALETTE.size()])
		return
	var center: Vector3 = track.center
	var extent: Vector3 = track.extent
	for i in range(track.sample):
		var angle := TAU * float(i) / float(track.sample) + 0.45
		var side := Vector3(cos(angle), sin(angle) * 0.55, sin(angle))
		var start := center + side * (extent.length() + 7.0)
		var destination := center + side * extent * 0.65
		var basis := Basis.IDENTITY
		var size := 0.85
		if track.kind == "pop_all":
			start = center + Vector3(extent.x + 8.0, extent.y + 18.0, 0)
			destination = center
			size = 2.5
			basis = Basis(Vector3.FORWARD, -0.1 * (1.0 - t))
		var point := start.lerp(destination, t * t if track.kind == "pop_all" else t)
		if track.kind != "pop_all":
			point.y += sin(t * PI) * 2.3
		# CPU mirror also works with the headless dummy rendering server.
		track.positions[i] = point
		track.projectiles.multimesh.set_instance_transform(i, Transform3D(basis.scaled(Vector3.ONE * size), point))
		track.projectiles.multimesh.set_instance_color(i, PALETTE[i % PALETTE.size()] if track.kind == "add_balloons" else Color.WHITE)

func _spiral_point(track: Dictionary, index: int, t: float) -> Vector3:
	var start: Vector3 = track.starts[index]
	var end: Vector3 = track.focus
	var axis := (end - start).normalized()
	if axis.length_squared() < 0.000001:
		axis = -track.front
	var across: Vector3 = axis.cross(track.up)
	if across.length_squared() < 0.000001:
		across = axis.cross(track.right)
	across = across.normalized()
	var around := across.cross(axis).normalized()
	var phase := float(index) * TAU / POP_MIN + t * TAU * 1.6
	var radius := sin(t * PI) * (1.15 + float(index / 3) * 0.18)
	return start.lerp(end, t) + (across * cos(phase) + around * sin(phase)) * radius

func _draw_add(track: Dictionary, t: float) -> void:
	# Follow real destruction even if another shot lands during the cue. This
	# read is O(1), cloud-local, and shares the actual refill's latest origin.
	if is_instance_valid(cloud) and cloud.has_method("addition_origin"):
		track.center = cloud.addition_origin()
		track.focus = track.center
	var spread: float = clampf(minf(track.extent.x, track.extent.z) * 0.12, 0.75, 2.4)
	for i in range(track.sample):
		# Inflate at the wound, then expand in concentric rising waves. All
		# samples start within 0.4m of it, independent of camera/cloud size.
		var wave: int = i / 8
		var fraction: float = float(i) / maxf(1.0, float(track.sample - 1))
		var angle: float = float(i) * 2.39996
		var radius: float = spread * sqrt(fraction)
		var outward: Vector3 = Vector3(cos(angle), 0, sin(angle)) * radius
		var start: Vector3 = track.center + outward * 0.025 - Vector3.UP * 0.35
		var destination: Vector3 = track.center + outward + Vector3.UP * (0.15 + fraction * 1.65)
		var arrival: float = 0.70 + float(wave) * 0.022
		var delay: float = float(wave) * 0.009
		var u: float = clampf((t - delay) / (arrival - delay), 0.0, 1.0)
		var ease: float = u * u * (3.0 - 2.0 * u)
		var point: Vector3 = start.lerp(destination, ease)
		var merge: float = smoothstep(arrival - 0.06, 1.06, t)
		var size: float = lerpf(0.08, 0.64, smoothstep(0.0, 0.35, u)) * lerpf(1.0, 0.90, merge)
		var basis: Basis = Basis(track.front, sin(u * PI) * sin(angle) * 0.08)
		track.positions[i] = point
		track.projectiles.multimesh.set_instance_transform(i, Transform3D(basis.scaled(Vector3.ONE * size), point))
		var color: Color = PALETTE[i % PALETTE.size()]
		color.a = smoothstep(0.0, 0.12, u) * (1.0 - merge * 0.7) * (1.0 - smoothstep(1.0, 1.22, t))
		track.projectiles.multimesh.set_instance_color(i, color)

func _draw_tail(track: Dictionary, t: float) -> void:
	t = clampf(t, 0.0, 1.0)
	if track.kind == "add_balloons":
		# A short settling overlap bridges local inflation into the real cloud.
		track.projectiles.visible = t < 0.22
		if t < 0.22:
			_draw_add(track, 1.0 + t)
		return
	track.debris.show()
	var seconds := t * TAIL
	var air_life := 0.18 if track.kind == "pop_all" else 0.12
	track.ring.visible = seconds < air_life
	track.ring.position = track.focus
	track.ring.basis = Basis(track.right, track.up, track.front).orthonormalized()
	track.ring.scale = Vector3.ONE * (0.18 + minf(seconds / air_life, 1.0) * (1.8 if track.kind == "pop_all" else 0.9))
	track.ring.transparency = clampf(seconds / air_life, 0.0, 1.0)
	track.projectiles.multimesh.mesh = _models.add_balloons
	track.projectiles.multimesh.visible_instance_count = track.burst_sample
	track.projectiles.visible = seconds < 0.24
	track.debris.multimesh.visible_instance_count = track.burst_sample * SCRAPS_PER_SITE
	for site in range(track.burst_sample):
		var age := seconds - float(site) * 0.014
		var origin := _burst_origin(track, site)
		var color: Color = track.colors[site]
		# A fleeting stretched balloon gives way to independent curled rubber tabs.
		var shell := 1.0 + maxf(age, 0.0) * 3.0
		if age > 0.035:
			shell *= 1.0 - smoothstep(0.035, 0.075, age)
		track.projectiles.multimesh.set_instance_transform(site, Transform3D(Basis.IDENTITY.scaled(Vector3(0.95, 1.12, 0.95) * maxf(0.0001, shell)), origin))
		track.projectiles.multimesh.set_instance_color(site, color)
		for j in range(SCRAPS_PER_SITE):
			var index := site * SCRAPS_PER_SITE + j
			var a := float(index) * 2.39996
			var travel := maxf(age - 0.035, 0.0)
			var direction := Vector3(cos(a), 0.3 + sin(a * 1.7) * 0.55, sin(a)).normalized()
			var point := origin + direction * (0.16 + 3.8 * travel / (1.0 + travel * 2.0))
			point.y -= travel * travel * 2.6
			var size := (0.38 + float(j % 3) * 0.08) * (1.0 - smoothstep(0.28, 0.65, travel))
			if age < 0.035:
				size = 0.0001
			var basis := Basis.from_euler(Vector3(a + travel * 8.0, a * 0.7, sin(travel * 16.0 + a) * 0.6))
			color.a = 1.0 - smoothstep(0.35, 0.65, travel)
			track.debris.multimesh.set_instance_transform(index, Transform3D(basis.scaled(Vector3.ONE * maxf(size, 0.0001)), point))
			track.debris.multimesh.set_instance_color(index, color)

func _instances(mesh: Mesh, capacity: int) -> MultiMeshInstance3D:
	var node := MultiMeshInstance3D.new()
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_colors = true
	mm.mesh = mesh
	mm.instance_count = capacity
	node.multimesh = mm
	node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(node)
	return node

func _part(tool: SurfaceTool, mesh: Mesh, offset: Vector3, size: Vector3, color: Color) -> void:
	var arrays := mesh.surface_get_arrays(0)
	var vertices: PackedVector3Array = arrays[Mesh.ARRAY_VERTEX]
	var normals: PackedVector3Array = arrays[Mesh.ARRAY_NORMAL]
	var indices: PackedInt32Array = arrays[Mesh.ARRAY_INDEX]
	for index in indices:
		tool.set_color(color)
		tool.set_normal((normals[index] / size).normalized())
		tool.add_vertex(vertices[index] * size + offset)

func _model(kind: String) -> ArrayMesh:
	var tool := SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	var sphere := SphereMesh.new()
	sphere.radius = 0.5
	sphere.height = 1.0
	sphere.radial_segments = 12
	sphere.rings = 6
	var box := BoxMesh.new()
	var cone := CylinderMesh.new()
	cone.top_radius = 0.0
	cone.bottom_radius = 0.5
	cone.height = 1.0
	cone.radial_segments = 12
	match kind:
		"bomb":
			# Gift-only mini rocket, +Y nose. No weapon model or gameplay dependency.
			_part(tool, sphere, Vector3.ZERO, Vector3(0.36, 1.0, 0.36), Color("e9f4f9"))
			_part(tool, cone, Vector3(0, 0.55, 0), Vector3(0.42, 0.45, 0.42), Color.WHITE)
			_part(tool, box, Vector3(0, -0.3, 0), Vector3(0.64, 0.3, 0.07), Color.WHITE)
			_part(tool, box, Vector3(0, -0.3, 0), Vector3(0.07, 0.3, 0.64), Color.WHITE)
			_part(tool, sphere, Vector3(0, -0.72, 0), Vector3(0.14, 0.48, 0.14), Color("ffe39c"))
		"rocket":
			_part(tool, sphere, Vector3.ZERO, Vector3(0.7, 2.2, 0.7), Color("e9f4e7"))
			_part(tool, cone, Vector3(0, -0.9, 0), Vector3(0.8, -0.8, 0.8), Color("ff496d"))
			_part(tool, box, Vector3(0, 0.6, 0), Vector3(1.45, 0.55, 0.14), Color("45d6df"))
			_part(tool, box, Vector3(0, 0.6, 0), Vector3(0.14, 0.55, 1.45), Color("45d6df"))
			_part(tool, sphere, Vector3(0, 1.55, 0), Vector3(0.25, 0.9, 0.25), Color("ffd34e"))
		"balloon":
			_part(tool, sphere, Vector3.ZERO, Vector3(0.9, 1.2, 0.9), Color.WHITE)
			_part(tool, cone, Vector3(0, -0.65, 0), Vector3(0.14, 0.16, 0.14), Color.WHITE)
			_part(tool, box, Vector3(0, -1.05, 0), Vector3(0.018, 0.65, 0.018), Color("e8dfcc"))
		"scraps":
			# One curved torn membrane per instance, never radial bomb-shaped lumps.
			for segment in range(6):
				var a := float(segment) / 6.0
				var b := float(segment + 1) / 6.0
				var corners := [_skin(a, -1.0), _skin(a, 1.0), _skin(b, -1.0), _skin(b, 1.0)]
				for index in [0, 1, 2, 1, 3, 2]:
					tool.set_color(Color.WHITE)
					tool.add_vertex(corners[index])
	if kind == "scraps":
		tool.generate_normals()
	var mesh := tool.commit()
	var material := StandardMaterial3D.new()
	material.vertex_color_use_as_albedo = true
	material.roughness = 0.32
	material.cull_mode = BaseMaterial3D.CULL_DISABLED
	if kind in ["balloon", "scraps"]:
		material.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mesh.surface_set_material(0, material)
	return mesh

func _skin(along: float, side: float) -> Vector3:
	var width := sin((along * 0.86 + 0.07) * PI) * (0.32 + sin(along * 21.0) * 0.035)
	return Vector3(side * width, along - 0.5, sin(along * PI * 1.7) * 0.28 + side * along * 0.09)

func _air_mesh() -> ArrayMesh:
	# Vertex-alpha radial falloff: one small feathered flash, no opaque halo.
	var tool := SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	for ring in range(2):
		for segment in range(24):
			var corners: Array[Vector3] = []
			var alphas: Array[float] = []
			for edge in [ring, ring + 1]:
				var radius := float(edge) * 0.5
				for end in [segment, segment + 1]:
					var angle := float(end) * TAU / 24.0
					corners.append(Vector3(cos(angle), sin(angle), 0) * radius)
					alphas.append(0.12 if edge == 0 else 0.035 if edge == 1 else 0.0)
			for index in [0, 1, 2, 1, 3, 2]:
				tool.set_normal(Vector3.BACK)
				tool.set_color(Color(0.76, 0.94, 1.0, alphas[index]))
				tool.add_vertex(corners[index])
	var mesh := tool.commit()
	var material := StandardMaterial3D.new()
	material.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	material.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	material.vertex_color_use_as_albedo = true
	material.cull_mode = BaseMaterial3D.CULL_DISABLED
	mesh.surface_set_material(0, material)
	return mesh

func _make_bomb() -> AudioStreamWAV:
	# Secondary airy latex release; main owns the selected strong balloon pop.
	var rate := 22050
	var duration := 0.18
	var data := PackedByteArray()
	data.resize(int(rate * duration) * 2)
	var rng := RandomNumberGenerator.new()
	rng.seed = 73129
	var low := 0.0
	for i in range(data.size() / 2):
		var seconds := float(i) / rate
		var t := seconds / duration
		low = lerpf(low, rng.randf_range(-1.0, 1.0), 0.22)
		var envelope := (1.0 - exp(-seconds * 650.0)) * exp(-seconds * 23.0) * pow(1.0 - t, 2.0)
		var phase := TAU * (420.0 * seconds - 650.0 * seconds * seconds)
		var sample := (sin(phase) * 0.12 + low * 0.66) * envelope * 0.5
		data.encode_s16(i * 2, int(sample * 32767.0))
	var stream := AudioStreamWAV.new()
	stream.format = AudioStreamWAV.FORMAT_16_BITS
	stream.mix_rate = rate
	stream.data = data
	return stream

func _make_bubbles() -> AudioStreamWAV:
	# One locally generated rising bubble phrase, not a voice per drawn balloon.
	var rate := 22050
	var data := PackedByteArray()
	data.resize(int(rate * FLIGHT) * 2)
	for i in range(data.size() / 2):
		var seconds := float(i) / rate
		var sample := 0.0
		for bubble in range(5):
			var age := seconds - (0.025 + bubble * 0.105)
			if age < 0.0 or age > 0.12:
				continue
			var pitch := 490.0 + bubble * 85.0
			var envelope := sin(PI * age / 0.12) * exp(-age * 23.0)
			sample += sin(TAU * (pitch * age + 920.0 * age * age)) * envelope * 0.30
		data.encode_s16(i * 2, int(clampf(sample, -0.4, 0.4) * 32767.0))
	var stream := AudioStreamWAV.new()
	stream.format = AudioStreamWAV.FORMAT_16_BITS
	stream.mix_rate = rate
	stream.data = data
	return stream

func _make_whoosh() -> AudioStreamWAV:
	# Original soft filtered air, no gunshot, speech, sample or primary audio edits.
	var rate := 22050
	var data := PackedByteArray()
	data.resize(int(rate * ROCKET_FLIGHT) * 2)
	var rng := RandomNumberGenerator.new()
	rng.seed = 91843
	var low := 0.0
	for i in range(data.size() / 2):
		var t := float(i) / float(data.size() / 2)
		low = lerpf(low, rng.randf_range(-1.0, 1.0), 0.10 + t * 0.12)
		var envelope := sin(PI * t) * sin(PI * t)
		data.encode_s16(i * 2, int(low * envelope * 14000.0))
	var stream := AudioStreamWAV.new()
	stream.format = AudioStreamWAV.FORMAT_16_BITS
	stream.mix_rate = rate
	stream.data = data
	return stream
