class_name WaitingSpouse
extends Node3D
## Visual actor only; attach to FlyingHouse at Vector3(2.05, 4.48, 3.65).
## Local +Z faces OUT of the front window. The caller owns completion/state.
## Call update_pose(delta, completed) once per frame; no autonomous processing.

const ASSET_PATH := "res://mod/art/elder/waiting_spouse.glb"
const UPPER_ARM_LENGTH := 0.260
const FOREARM_LENGTH := 0.250

var _visual: Node3D
var _spine: Node3D
var _head: Node3D
var _left_arm: Node3D
var _left_elbow: Node3D
var _left_hand: Node3D
var _right_arm: Node3D
var _right_elbow: Node3D
var _right_hand: Node3D
var _blink_left: Node3D
var _blink_right: Node3D
var _clock: float = 0.0
var _wave_weight: float = 0.0
var _hug_weight: float = 0.0
var _built: bool = false


func _ready() -> void:
	if _built:
		return
	if not ResourceLoader.exists(ASSET_PATH):
		push_error("WaitingSpouse: import the supplied waiting_spouse.glb first.")
		return
	var scene: PackedScene = load(ASSET_PATH) as PackedScene
	if scene == null:
		push_error("WaitingSpouse: asset must import as a PackedScene.")
		return
	_visual = scene.instantiate() as Node3D
	add_child(_visual)
	preload("res://mod/character_materials.gd").apply(_visual)
	_spine = _joint("Spine")
	_head = _joint("Head")
	_left_arm = _joint("UpperArm_L")
	_left_elbow = _joint("Forearm_L")
	_left_hand = _joint("Hand_L")
	_right_arm = _joint("UpperArm_R")
	_right_elbow = _joint("Forearm_R")
	_right_hand = _joint("Hand_R")
	_blink_left = _joint("Blink_L")
	_blink_right = _joint("Blink_R")
	for joint: Node3D in [_spine, _head, _left_arm, _left_elbow,
		_left_hand, _right_arm, _right_elbow, _right_hand, _blink_left, _blink_right]:
		if joint == null:
			push_error("WaitingSpouse: supplied GLB has an incomplete pivot rig.")
			return
	_built = true
	update_pose(0.0)


func face_position() -> Vector3:
	return _head.global_position if _built else global_position + Vector3.UP * 0.7


func update_pose(delta: float, completed: bool = false, hugging: bool = false) -> void:
	if not _built:
		return
	var dt: float = clampf(delta, 0.0, 0.10) if is_finite(delta) else 0.0
	_clock = fposmod(_clock + dt, 260.0)
	_wave_weight = lerpf(_wave_weight, 1.0 if completed else 0.0, 1.0 - exp(-dt * 5.5))
	_hug_weight = lerpf(_hug_weight, 1.0 if hugging else 0.0, 1.0 - exp(-dt * 5.5))
	var breath: float = sin(_clock * 1.7)
	# Lean around the waist, then look down from the neck. Never move the caller's
	# attachment, house, collision, countdown, visibility or player controller.
	_spine.rotation = Vector3(0.19 + breath * 0.007 - _wave_weight * 0.025,
		0.015 * sin(_clock * 0.43), 0.008 * breath)
	_head.rotation = Vector3(0.32 - _wave_weight * 0.10 + 0.012 * breath,
		-0.12 + 0.055 * sin(_clock * 0.52), -0.035 + _wave_weight * 0.04)
	var blink_time: float = fposmod(_clock + 2.1, 5.3)
	var closure: float = sin(clampf(blink_time / 0.17, 0.0, 1.0) * PI) if blink_time < 0.17 else 0.0
	_blink_left.scale.y = maxf(0.015, closure)
	_blink_right.scale.y = maxf(0.015, closure)
	var rest_rotation := Quaternion(Vector3.RIGHT, -PI * 0.5)
	if _hug_weight > 0.001:
		_spine.rotation = _spine.rotation.lerp(Vector3(0.08, -0.16, 0.10), _hug_weight)
		_head.rotation = _head.rotation.lerp(Vector3(0.02, -0.48, 0.15), _hug_weight)
		_pose_arm(_left_arm, _left_elbow, _left_hand,
			Vector3(0.35, 0.085, 0.10).lerp(Vector3(-0.24, 0.28, 0.22), _hug_weight),
			1.0, rest_rotation)
		_pose_arm(_right_arm, _right_elbow, _right_hand,
			Vector3(-0.35, 0.09, 0.11).lerp(Vector3(-0.50, 0.54, -0.10), _hug_weight),
			-1.0, rest_rotation)
		return
	_pose_arm(_left_arm, _left_elbow, _left_hand,
		Vector3(0.35, 0.085, 0.10), 1.0, rest_rotation)
	var wave: float = sin(_clock * 5.5)
	var hand_target := Vector3(-0.35, 0.09, 0.11).lerp(
		Vector3(-0.40 + wave * 0.025, 0.79 + 0.012 * breath, 0.11), _wave_weight)
	var greeting := Quaternion(Vector3.BACK, PI + wave * 0.23)
	_pose_arm(_right_arm, _right_elbow, _right_hand, hand_target,
		-1.0, rest_rotation.slerp(greeting, _wave_weight))


func _joint(joint_name: String) -> Node3D:
	return _visual.find_child(joint_name, true, false) as Node3D

func reset_waiting_pose() -> void:
	_hug_weight = 0.0
	_wave_weight = 0.0
	update_pose(0.0)


func _pose_arm(upper: Node3D, forearm: Node3D, hand: Node3D,
		target: Vector3, side: float, hand_rotation: Quaternion) -> void:
	var parent: Node3D = upper.get_parent() as Node3D
	var point: Vector3 = parent.to_local(to_global(target)) - upper.position
	var distance: float = clampf(point.length(), 0.06, UPPER_ARM_LENGTH + FOREARM_LENGTH - 0.001)
	var direction: Vector3 = point.normalized()
	var pole := Vector3(side * 0.8, -0.12, -0.6)
	pole = (pole - direction * pole.dot(direction)).normalized()
	var along: float = (UPPER_ARM_LENGTH * UPPER_ARM_LENGTH - FOREARM_LENGTH * FOREARM_LENGTH
		+ distance * distance) / (2.0 * distance)
	var bend: float = sqrt(maxf(0.0, UPPER_ARM_LENGTH * UPPER_ARM_LENGTH - along * along))
	var elbow: Vector3 = direction * along + pole * bend
	upper.quaternion = Quaternion(Vector3.DOWN, elbow.normalized())
	var lower_direction: Vector3 = upper.quaternion.inverse() * (direction * distance - elbow)
	forearm.quaternion = Quaternion(Vector3.DOWN, lower_direction.normalized())
	hand.quaternion = forearm.global_basis.get_rotation_quaternion().inverse() * global_basis.get_rotation_quaternion() * hand_rotation
