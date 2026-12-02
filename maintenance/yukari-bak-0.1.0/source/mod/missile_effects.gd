extends Node3D

const LIMIT := 240
var _instances: MultiMesh
var _pieces: Array[Dictionary] = []
var _rings: Array[Dictionary] = []
var _ring_pool: Array[MeshInstance3D] = []
var _ring_mesh: TorusMesh
var _ring_material: StandardMaterial3D
var _voices: Array[AudioStreamPlayer3D] = []
var _rng := RandomNumberGenerator.new()
var explosions := 0

func _ready() -> void:
	_rng.randomize()
	var sphere := SphereMesh.new()
	sphere.radius = 1.0
	sphere.height = 2.0
	sphere.radial_segments = 14
	sphere.rings = 8
	var material := ShaderMaterial.new()
	material.shader = preload("res://mod/art/rocket_plume.gdshader")
	sphere.material = material
	_instances = MultiMesh.new()
	_instances.transform_format = MultiMesh.TRANSFORM_3D
	_instances.use_colors = true
	_instances.mesh = sphere
	_instances.instance_count = LIMIT
	_instances.visible_instance_count = 0
	var view := MultiMeshInstance3D.new()
	view.multimesh = _instances
	view.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(view)
	_ring_mesh = TorusMesh.new()
	_ring_mesh.inner_radius = 0.94
	_ring_mesh.outer_radius = 1.0
	_ring_mesh.rings = 40
	_ring_mesh.ring_segments = 6
	_ring_material = StandardMaterial3D.new()
	_ring_material.albedo_color = Color(1.0, 0.76, 0.32, 0.9)
	_ring_material.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	_ring_material.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	for index in range(4):
		var ring := MeshInstance3D.new()
		ring.mesh = _ring_mesh
		ring.rotation.x = PI / 2
		ring.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		ring.material_override = _ring_material
		add_child(ring)
		ring.hide()
		_ring_pool.append(ring)
	for index in range(4):
		var voice := AudioStreamPlayer3D.new()
		voice.bus = &"Efekt"
		voice.unit_size = 40.0
		voice.max_db = 0.0
		voice.volume_db = -3.0
		if ResourceLoader.exists("res://mod/art/audio/rocket-explosion.wav"):
			voice.stream = load("res://mod/art/audio/rocket-explosion.wav")
		add_child(voice)
		_voices.append(voice)

func burst(point: Vector3, with_sound: bool = true) -> void:
	explosions += 1
	var voice := _voices[(explosions - 1) % _voices.size()]
	voice.position = point
	if with_sound and voice.stream != null:
		voice.play()
	for index in range(mini(44, LIMIT - _pieces.size())):
		var direction := Vector3(_rng.randf_range(-1, 1), _rng.randf_range(-0.75, 1), _rng.randf_range(-1, 1)).normalized()
		var life := 0.14 if index == 0 else _rng.randf_range(0.7, 1.4)
		_pieces.append({"point": point, "velocity": direction * _rng.randf_range(4.0, 11.0), "age": 0.0, "life": life, "size": 1.1 if index == 0 else _rng.randf_range(0.35, 0.75), "flash": index == 0})
	if not _ring_pool.is_empty():
		# Keep mesh/material resources alive across impacts. Recreating the last
		# material of a shader variant can force a fresh driver compilation.
		var ring: MeshInstance3D = _ring_pool.pop_back()
		ring.position = point
		ring.scale = Vector3.ONE * 0.5
		ring.transparency = 0.0
		ring.show()
		_rings.append({"node": ring, "age": 0.0})
	_update_visuals()

func warmup_visual(point: Vector3) -> void:
	var recorded := explosions
	burst(point, false)
	explosions = recorded

func _physics_process(delta: float) -> void:
	var dt := clampf(delta, 0.0, 0.1)
	for index in range(_pieces.size() - 1, -1, -1):
		var piece: Dictionary = _pieces[index]
		piece.age += dt
		if piece.age >= piece.life:
			_pieces.remove_at(index)
			continue
		piece.point += piece.velocity * dt
		piece.velocity *= exp(-dt * 2.6)
	for index in range(_rings.size() - 1, -1, -1):
		var ring: Dictionary = _rings[index]
		ring.age += dt
		if ring.age >= 0.65:
			ring.node.hide()
			_ring_pool.append(ring.node)
			_rings.remove_at(index)
			continue
		ring.node.scale = Vector3.ONE * (0.5 + ring.age * 12.0)
		ring.node.transparency = ring.age / 0.65
	_update_visuals()

func _update_visuals() -> void:
	for index in range(_pieces.size()):
		var piece: Dictionary = _pieces[index]
		var fraction: float = piece.age / piece.life
		var color := Color("fff4cf") if piece.flash else Color("ff9b38").lerp(Color("677c85"), clampf(fraction * 2.0 - 0.15, 0.0, 1.0))
		color.a = (1.0 if piece.flash else 0.65) * (1.0 - smoothstep(0.30, 1.0, fraction))
		var size: float = piece.size * (1.0 + fraction * (3.0 if piece.flash else 1.6))
		_instances.set_instance_transform(index, Transform3D(Basis.IDENTITY.scaled(Vector3.ONE * size), piece.point))
		_instances.set_instance_color(index, color.srgb_to_linear())
	_instances.visible_instance_count = _pieces.size()

func clear() -> void:
	_pieces.clear()
	_instances.visible_instance_count = 0
	for ring in _rings:
		ring.node.hide()
		_ring_pool.append(ring.node)
	_rings.clear()
	for voice in _voices:
		voice.stop()

func shutdown() -> void:
	clear()
	for voice in _voices:
		voice.stream = null
