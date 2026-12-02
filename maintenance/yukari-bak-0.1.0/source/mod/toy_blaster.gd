extends RefCounted

const Motion = preload("res://mod/weapon_motion.gd")

const MODELS := [
	preload("res://mod/art/blasters/blaster-0.glb"),
	preload("res://mod/art/blasters/blaster-1.glb"),
	preload("res://mod/art/blasters/blaster-2.glb"),
	preload("res://mod/art/blasters/blaster-3.glb"),
	preload("res://mod/art/blasters/blaster-dual-shotgun.glb"),
	preload("res://mod/art/blasters/blaster-4.glb"),
	preload("res://mod/art/blasters/blaster-5.glb"),
	preload("res://mod/art/blasters/blaster-6.glb"),
	preload("res://mod/art/blasters/blaster-7.glb"),
	preload("res://mod/art/blasters/blaster-8.glb"),
]

# Authored launch origins, checked against each GLB MuzzleSocket.
# Twin: right bore. Rotary: upper bore. All face -Z.
const MUZZLE_POSITIONS: Array[Vector3] = [
	Vector3(0, 0.1473, -0.7664), Vector3(0, 0.1395, -0.8834),
	Vector3(0, 0.1278, -0.8756), Vector3(0.1677, 0.1512, -0.9926),
	Vector3(0, 0.1317, -1.0082),
]

static func build(tier: int) -> Node3D:
	var model: Node3D = MODELS[clampi(tier, 0, MODELS.size() - 1)].instantiate()
	var original_index := tier if tier < 4 else 4 if tier == 5 else -1
	if original_index >= 0:
		var muzzle := Marker3D.new()
		muzzle.name = "MuzzleTip"
		muzzle.position = MUZZLE_POSITIONS[original_index]
		model.add_child(muzzle)
	else:
		var sockets := model.find_children("MuzzleSocket_*", "Node3D", true, false)
		sockets.sort_custom(func(a, b): return String(a.name).naturalnocasecmp_to(String(b.name)) < 0)
		for index in range(sockets.size()):
			var muzzle := Marker3D.new()
			muzzle.name = "MuzzleTip" if index == 0 else "MuzzleTip%d" % index
			# Keep the marker on its actual rotating bore, including nested scale.
			# A bind-pose copy on the root would drift away as the rotor turns.
			sockets[index].add_child(muzzle)
	_present(model)
	var motion := Motion.new()
	motion.name = "WeaponMotion"
	model.add_child(motion)
	motion.setup(model)
	return model

static func _present(node: Node) -> void:
	if node is MeshInstance3D:
		node.layers = 2
		node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	for child in node.get_children():
		_present(child)
