extends Node3D
## Bounded, timed round-local helpers. All damage still travels through PelletPool.
const Blaster = preload("res://mod/toy_blaster.gd")
const LIMIT := 3
const FIRE_INTERVAL := 0.14
var house: Node3D
var cloud: Node3D
var pellets: Node3D
var portraits: Node
var enabled := true
var duration_seconds: float = 30.0
var actors: Array[Dictionary] = []
var shots_fired := 0
var _clock := 0.0
var _rng := RandomNumberGenerator.new()

func _ready() -> void:
	_rng.randomize()
	if is_instance_valid(portraits):
		portraits.portrait_ready.connect(_portrait_ready)

func summon(sender: Dictionary, count: int = 1) -> int:
	if count < 1 or count > LIMIT:
		return 0
	var username := str(sender.get("username", "")).strip_edges().to_lower()
	if username.is_empty():
		username = "local-preview"
	var applied := 0
	for n in range(count):
		var key := username + ":" + str(n)
		var existing := -1
		for i in range(actors.size()):
			if actors[i].key == key:
				existing = i
				break
		if existing >= 0:
			_set_identity(actors[existing], sender)
			actors[existing].deadline = _clock + duration_seconds
			applied += 1
		elif actors.size() < LIMIT:
			var actor := _build_actor()
			actor["key"] = key
			actor["slot"] = _free_slot()
			actor["deadline"] = _clock + duration_seconds
			actor["fire_clock"] = FIRE_INTERVAL * (int(actor.slot) + 1) / 3.0
			actors.append(actor)
			actor.root.position = _station(actor.slot)
			_set_identity(actor, sender)
			applied += 1
	return applied

func active_count() -> int:
	return actors.size()

func clear() -> void:
	for index in range(actors.size() - 1, -1, -1):
		_remove_actor(index)
	shots_fired = 0
	_clock = 0.0

func _remove_actor(index: int) -> void:
	var body: Node3D = actors[index].root
	actors.remove_at(index)
	remove_child(body)
	body.queue_free()

func _free_slot() -> int:
	for slot in range(LIMIT):
		if not actors.any(func(actor: Dictionary): return int(actor.slot) == slot):
			return slot
	return -1

func _station(slot: int) -> Vector3:
	var altitude: float = house.global_position.y if is_instance_valid(house) else 0.0
	return Vector3([-12.0, 12.0, 0.0][slot], altitude + 9.5, 17.0 + slot * 2.0)

func _physics_process(delta: float) -> void:
	if actors.is_empty() or not is_finite(delta) or delta <= 0.0:
		return
	# Lifetime uses elapsed time, independently of firing and bounded movement.
	_clock += delta
	for index in range(actors.size() - 1, -1, -1):
		if _clock >= float(actors[index].deadline):
			_remove_actor(index)
	var dt: float = minf(delta, 0.1)
	for actor in actors:
		var body: Node3D = actor.root
		var station := _station(actor.slot) + Vector3(0, sin(_clock * 1.8 + actor.slot) * 0.25, 0)
		body.position = body.position.lerp(station, 1.0 - exp(-5.0 * dt))
		for i in range(actor.tails.size()):
			actor.tails[i].rotation.z = sin(_clock * 2.0 + i * 1.7) * 0.08
		if not enabled or not is_instance_valid(cloud) or not is_instance_valid(pellets):
			continue
		actor.fire_clock = maxf(0.0, float(actor.fire_clock) - dt)
		if cloud.centers.is_empty():
			continue
		if actor.fire_clock <= 0.0 or not actor.has("target"):
			# Prefer the near surface, but vary the target rather than shooting one hole.
			var best: Vector3 = cloud.to_global(cloud.centers[_rng.randi_range(0, cloud.centers.size() - 1)])
			for sample in range(8):
				var candidate: Vector3 = cloud.to_global(cloud.centers[_rng.randi_range(0, cloud.centers.size() - 1)])
				if body.position.distance_squared_to(candidate) < body.position.distance_squared_to(best):
					best = candidate
			actor["target"] = best
		var target: Vector3 = actor.target
		var toward := target - body.global_position
		# Keep the character upright. The weapon alone follows the elevation.
		var heading := atan2(-toward.x, -toward.z)
		body.rotation.y = lerp_angle(body.rotation.y, heading, 1.0 - exp(-14.0 * dt))
		actor.gun.look_at(target, Vector3.UP)
		if actor.fire_clock <= 0.0:
			actor.fire_clock = FIRE_INTERVAL
			var muzzle: Marker3D = actor.gun.get_node("MuzzleTip")
			var direction: Vector3 = (target - muzzle.global_position).normalized()
			var flat := Vector3(direction.x, 0, direction.z).normalized()
			if (-body.global_basis.z).dot(flat) > 0.85 and pellets.fire(muzzle.global_position, direction, 2):
				shots_fired += 1
				actor.gun.get_node("WeaponMotion").shot()
				var voice: AudioStreamPlayer3D = actor.voice
				voice.play()

func _set_identity(actor: Dictionary, sender: Dictionary) -> void:
	actor["url"] = str(sender.get("avatarUrl", sender.get("avatar", "")))
	actor.label.text = str(sender.get("nickname", sender.get("username", "Deneme"))).left(24)
	if actor.label.text.is_empty():
		actor.label.text = "Deneme"
	actor.photo.texture = preload("res://mod/art/icon.svg")
	actor.photo.pixel_size = 0.85 / float(actor.photo.texture.get_width())
	if is_instance_valid(portraits) and not actor.url.is_empty():
		var texture: Texture2D = portraits.read(actor.url)
		if texture != null:
			actor.photo.texture = texture
			actor.photo.pixel_size = 0.85 / float(texture.get_width())

func _portrait_ready(url: String, texture: Texture2D) -> void:
	if texture == null:
		return
	for actor in actors:
		if actor.url == url:
			actor.photo.texture = texture
			actor.photo.pixel_size = 0.85 / float(texture.get_width())

func _material(color: Color, roughness: float = 0.38) -> StandardMaterial3D:
	var mat := StandardMaterial3D.new()
	mat.albedo_color = color
	mat.roughness = roughness
	return mat

func _sphere(parent: Node3D, at: Vector3, shape: Vector3, mat: Material) -> MeshInstance3D:
	var view := MeshInstance3D.new()
	var mesh := SphereMesh.new()
	mesh.radial_segments = 24
	mesh.rings = 12
	view.mesh = mesh
	view.material_override = mat
	view.position = at
	view.scale = shape
	parent.add_child(view)
	return view

func _tail(parent: Node3D, angle: float, mat: Material, cream: Material) -> Node3D:
	var pivot := Node3D.new()
	pivot.rotation.y = angle
	parent.add_child(pivot)
	var tool := SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	var rings: Array[PackedVector3Array] = []
	for j in range(13):
		var t := float(j) / 12.0
		var center := Vector3(0.3 + t * 0.75, 0.55 - sin(t * PI * 0.7) * 0.65, -sin(t * PI) * 0.15)
		var ring := PackedVector3Array()
		for k in range(12):
			var a := float(k) * TAU / 12.0
			ring.append(center + Vector3(0, cos(a), sin(a)) * lerpf(0.18, 0.018, t))
		rings.append(ring)
	for j in range(12):
		for k in range(12):
			var n := (k + 1) % 12
			for vertex in [rings[j][k], rings[j + 1][k], rings[j][n], rings[j][n], rings[j + 1][k], rings[j + 1][n]]:
				tool.add_vertex(vertex)
	tool.generate_normals()
	var view := MeshInstance3D.new()
	view.mesh = tool.commit()
	view.material_override = mat
	pivot.add_child(view)
	for j in range(4):
		var t := 0.22 + j * 0.17
		_sphere(pivot, Vector3(0.3 + t * 0.75, 0.47 - sin(t * PI * 0.7) * 0.65, -sin(t * PI) * 0.15), Vector3(0.11, 0.035, 0.10) * (1.0 - t * 0.65), cream)
	return pivot

func _build_actor() -> Dictionary:
	var body := Node3D.new()
	body.name = "AhtapotYardimci"
	add_child(body)
	var orange := _material(Color("ef7d32"))
	var cream := _material(Color("ffd5a0"))
	var black := _material(Color("163e43"), 0.2)
	_sphere(body, Vector3(0, 1.2, 0.2), Vector3(1.15, 1.30, 1.05), orange)
	for x in [-0.22, 0.22]:
		_sphere(body, Vector3(x, 1.25, -0.26), Vector3(0.31, 0.36, 0.13), cream)
		_sphere(body, Vector3(x, 1.25, -0.327), Vector3(0.14, 0.20, 0.065), black)
		_sphere(body, Vector3(x - 0.025, 1.29, -0.362), Vector3(0.042, 0.06, 0.025), cream)
	var tails: Array[Node3D] = []
	for n in range(6):
		tails.append(_tail(body, n * TAU / 6.0, orange, cream))
	var gun := Blaster.build(2)
	gun.position = Vector3(0.3, 0.58, -0.25)
	gun.rotation.y = -0.12
	body.add_child(gun)
	_set_world_layers(gun)
	var photo := Sprite3D.new()
	photo.name = "SenderPortrait"
	photo.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	photo.position = Vector3(0, 2.55, 0)
	photo.pixel_size = 0.006
	photo.fixed_size = false
	body.add_child(photo)
	var label := Label3D.new()
	label.position = Vector3(0, 3.20, 0)
	label.font_size = 30
	label.pixel_size = 0.007
	label.outline_size = 5
	label.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	body.add_child(label)
	var voice := AudioStreamPlayer3D.new()
	voice.stream = preload("res://mod/art/audio/shot-carbine.wav")
	voice.bus = &"Atış"
	voice.volume_db = -13.0
	voice.max_distance = 70.0
	voice.unit_size = 5.0
	body.add_child(voice)
	return {"root": body, "gun": gun, "photo": photo, "label": label, "tails": tails, "voice": voice, "url": ""}

func _set_world_layers(node: Node) -> void:
	if node is MeshInstance3D:
		node.layers = 1
	for child in node.get_children():
		_set_world_layers(child)
