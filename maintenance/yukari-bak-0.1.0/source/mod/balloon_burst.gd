extends Node3D

const LIMIT := 256
var _pieces: Array[Dictionary] = []
var _instances: MultiMesh
var _rng := RandomNumberGenerator.new()

func _ready() -> void:
	_rng.randomize()
	var surface := SurfaceTool.new()
	surface.begin(Mesh.PRIMITIVE_TRIANGLES)
	for segment in range(7):
		var a := float(segment) / 7
		var b := float(segment + 1) / 7
		var corners := [_skin_point(a, -1), _skin_point(a, 1), _skin_point(b, -1), _skin_point(b, 1)]
		for index in [0, 1, 2, 1, 3, 2]:
			surface.add_vertex(corners[index])
	surface.generate_normals()
	var mesh := surface.commit()
	var material := ShaderMaterial.new()
	material.shader = preload("res://mod/art/latex_fragment.gdshader")
	mesh.surface_set_material(0, material)
	_instances = MultiMesh.new()
	_instances.transform_format = MultiMesh.TRANSFORM_3D
	_instances.use_colors = true
	_instances.mesh = mesh
	_instances.instance_count = LIMIT
	_instances.visible_instance_count = 0
	var visual := MultiMeshInstance3D.new()
	visual.multimesh = _instances
	visual.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(visual)

func _skin_point(along: float, side: float) -> Vector3:
	var width := sin((along * 0.85 + 0.05) * PI) * 0.43
	return Vector3(side * width, along - 0.5, sin(along * PI * 1.6) * 0.24 + side * along * 0.06)

func burst(point: Vector3, color: Color, count: int = 1) -> void:
	var amount := mini(28, 12 + maxi(0, count - 1) * 2)
	for index in range(mini(amount, LIMIT - _pieces.size())):
		var direction := Vector3(_rng.randf_range(-1, 1), _rng.randf_range(-0.45, 1), _rng.randf_range(-1, 1)).normalized()
		var piece := {
			"point": point + direction * 0.22,
			"velocity": direction * _rng.randf_range(2.5, 6.0) + Vector3.UP * 0.6,
			"spin": Vector3(_rng.randf_range(-7, 7), _rng.randf_range(-7, 7), _rng.randf_range(-7, 7)),
			"angles": direction * PI,
			"scale": Vector3(_rng.randf_range(0.16, 0.32), _rng.randf_range(0.25, 0.45), _rng.randf_range(0.18, 0.32)),
			"color": color.srgb_to_linear(),
			"life": _rng.randf_range(0.75, 1.05)
		}
		_pieces.append(piece)
		_write(_pieces.size() - 1)
	_instances.visible_instance_count = _pieces.size()

func _physics_process(delta: float) -> void:
	for index in range(_pieces.size() - 1, -1, -1):
		var piece: Dictionary = _pieces[index]
		piece.life -= delta
		if piece.life <= 0:
			var last := _pieces.size() - 1
			if index != last:
				_pieces[index] = _pieces[last]
				_write(index)
			_pieces.pop_back()
			continue
		piece.velocity = (piece.velocity + Vector3(0, -6.5, 0) * delta) * exp(-delta * 1.7)
		piece.point += piece.velocity * delta
		piece.angles += piece.spin * delta
		_write(index)
	_instances.visible_instance_count = _pieces.size()

func _write(index: int) -> void:
	var piece: Dictionary = _pieces[index]
	var basis := Basis.from_euler(piece.angles).scaled(piece.scale)
	_instances.set_instance_transform(index, Transform3D(basis, piece.point))
	var color: Color = piece.color
	color.a = clampf(float(piece.life) / 0.22, 0, 1)
	_instances.set_instance_color(index, color)

func clear() -> void:
	_pieces.clear()
	_instances.visible_instance_count = 0
