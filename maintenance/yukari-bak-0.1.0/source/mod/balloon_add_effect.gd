extends Node3D
## Small center-out settling glints. No gameplay or audio.
const LIMIT := 48
const POINT_LIMIT := 8
const LIFE := 0.65
const PALETTE := [Color("ff7796"), Color("ffe47d"), Color("72e9ef"), Color("b3a2ff")]
var _mesh: MultiMesh
var _pieces: Array[Dictionary] = []
var bursts := 0

func _ready() -> void:
	var sphere := SphereMesh.new()
	sphere.radius = 0.055
	sphere.height = 0.14
	sphere.radial_segments = 8
	sphere.rings = 4
	var paint := StandardMaterial3D.new()
	paint.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	paint.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	paint.vertex_color_use_as_albedo = true
	sphere.material = paint
	_mesh = MultiMesh.new()
	_mesh.transform_format = MultiMesh.TRANSFORM_3D
	_mesh.use_colors = true
	_mesh.mesh = sphere
	_mesh.instance_count = LIMIT
	_mesh.visible_instance_count = 0
	var instance := MultiMeshInstance3D.new()
	instance.multimesh = _mesh
	instance.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(instance)

func burst(points: Array[Vector3]) -> void:
	if points.is_empty():
		return
	bursts += 1
	var count := mini(POINT_LIMIT, points.size())
	var center := Vector3.ZERO
	for sample in range(count):
		center += points[int(float(sample) * points.size() / count)]
	center /= float(count)
	# Bound work as well as live storage, even if a caller supplies many points.
	for sample in range(count):
		var point: Vector3 = points[int(float(sample) * points.size() / count)]
		var outward := (point - center).normalized()
		for index in range(6):
			if _pieces.size() >= LIMIT:
				_pieces.pop_front()
			var angle := float(index) * TAU / 6.0
			var velocity := outward * 0.24 + Vector3(cos(angle) * 0.12, 0.32 + index * 0.035, sin(angle) * 0.12)
			_pieces.append({"point": point, "age": 0.0, "velocity": velocity, "phase": angle, "color": PALETTE[(sample + index) % PALETTE.size()]})
	_write()

func _physics_process(delta: float) -> void:
	for index in range(_pieces.size() - 1, -1, -1):
		_pieces[index].age += maxf(delta, 0.0)
		if _pieces[index].age >= LIFE:
			_pieces.remove_at(index)
	_write()

func _write() -> void:
	if _mesh == null:
		return
	_mesh.visible_instance_count = _pieces.size()
	for index in range(_pieces.size()):
		var piece: Dictionary = _pieces[index]
		var age: float = piece.age
		var alpha := sin(clampf(age / LIFE, 0.0, 1.0) * PI)
		var point: Vector3 = piece.point + piece.velocity * age
		point += Vector3(cos(age * 6.0 + piece.phase), 0, sin(age * 6.0 + piece.phase)) * age * 0.06
		_mesh.set_instance_transform(index, Transform3D(Basis.IDENTITY.scaled(Vector3.ONE * (0.65 + alpha)), to_local(point)))
		var color: Color = piece.color
		color.a = alpha * 0.45
		_mesh.set_instance_color(index, color)

func clear() -> void:
	_pieces.clear()
	_write()

func warmup_visual(point: Vector3) -> void:
	if _pieces.size() >= LIMIT:
		_pieces.pop_front()
	_pieces.append({"point": point, "age": 0.2, "velocity": Vector3.UP, "phase": 0.0, "color": PALETTE[1]})
	_write()
