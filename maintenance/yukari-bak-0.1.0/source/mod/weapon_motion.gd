extends Node
## Only the authored free ends and barrel rotor move. Grip and muzzle stay fixed.
var tips: Array[Node3D] = []
var rest: Array[Vector3] = []
var rotor: Node3D
var rotors: Array[Node3D] = []
var clock := 0.0
var firing_time := 0.0
var rotor_speed := 0.0

func setup(model: Node3D) -> void:
	for part in model.find_children("TentacleTip*", "Node3D", true, false):
		if part is MeshInstance3D:
			continue
		var tip := part as Node3D
		tips.append(tip)
		rest.append(tip.rotation)
	for part in model.find_children("MinigunRotor*", "Node3D", true, false):
		if part is MeshInstance3D:
			continue
		rotors.append(part as Node3D)
	rotor = rotors[0] if not rotors.is_empty() else null

func shot() -> void:
	firing_time = 0.14

func _process(delta: float) -> void:
	clock += minf(delta, 0.1)
	firing_time = maxf(0.0, firing_time - delta)
	for i in range(tips.size()):
		# Under 10 degrees at the distal pivots, with opposite phases.
		tips[i].rotation = rest[i] + Vector3(0, 0, sin(clock * 2.3 + i * 2.2) * 0.12)
	if not rotors.is_empty():
		rotor_speed = move_toward(rotor_speed, 38.0 if firing_time > 0.0 else 0.0, delta * 100.0)
		for barrel in rotors:
			barrel.rotation.z = fmod(barrel.rotation.z - rotor_speed * minf(delta, 0.1), TAU)
