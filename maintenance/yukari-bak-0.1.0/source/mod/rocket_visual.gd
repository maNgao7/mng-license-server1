extends Node3D
## A reusable world projectile; its visible nose and velocity face local -Z.

var _flame: MeshInstance3D
var _clock := 0.0

func _ready() -> void:
	var hull := CylinderMesh.new()
	hull.top_radius = 0.125
	hull.bottom_radius = 0.125
	hull.height = 0.62
	hull.radial_segments = 16
	_mesh(hull, Vector3.ZERO, Color("e9e2cc"), Vector3(-PI / 2, 0, 0))
	var nose := CylinderMesh.new()
	nose.top_radius = 0.0
	nose.bottom_radius = 0.128
	nose.height = 0.28
	nose.radial_segments = 16
	_mesh(nose, Vector3(0, 0, -0.45), Color("d5523e"), Vector3(-PI / 2, 0, 0))
	for angle in [0.0, PI / 2, PI, PI * 1.5]:
		var fin := BoxMesh.new()
		fin.size = Vector3(0.25, 0.025, 0.27)
		_mesh(fin, Vector3(cos(angle) * 0.15, sin(angle) * 0.15, 0.23), Color("285f67"), Vector3(0, 0, angle))
	var fire := SphereMesh.new()
	fire.radius = 0.11
	fire.height = 0.22
	_flame = _mesh(fire, Vector3(0, 0, 0.43), Color("ffd373"))
	_flame.material_override.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED

func _mesh(mesh: Mesh, at: Vector3, color: Color, angles := Vector3.ZERO) -> MeshInstance3D:
	var instance := MeshInstance3D.new()
	instance.mesh = mesh
	instance.position = at
	instance.rotation = angles
	instance.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	var material := StandardMaterial3D.new()
	material.albedo_color = color
	material.roughness = 0.38
	instance.material_override = material
	add_child(instance)
	return instance

func show_at(point: Vector3, direction: Vector3, delta: float) -> void:
	position = point
	quaternion = Quaternion(Vector3.FORWARD, direction.normalized())
	_clock += delta
	_flame.scale = Vector3(0.85, 0.85, 2.6 + 0.35 * sin(_clock * 55.0))
	visible = true
