class_name ElderNeighbor
extends Node3D
## Visual actor only. +Z forward, metres, soles at local Y=0, height 1.96 m.
## Instantiate with new(), add_child(), then call update_pose() once per frame.
## The caller owns root position/yaw, visibility, the door and all game state.
## look_height is additional house height in metres; zero still glances skyward.

const ASSET_PATH := "res://mod/art/elder/elder_neighbor.glb"
const WALK_CYCLE_SECONDS := 1.3
const STRIDE_HALF_LENGTH := 0.19
const STANCE_FRACTION := 0.60
const THIGH_LENGTH := 0.35
const SHIN_LENGTH := 0.34
const UPPER_ARM_LENGTH := 0.235
const FOREARM_LENGTH := 0.245
const ANKLE_HEIGHT := 0.10
const CANE_REST := Vector3(-0.445, 0.0, 0.19)
const CANE_WRIST := Vector3(0.0, 0.86, 0.025)

var _visual: Node3D
var _hips: Node3D
var _spine: Node3D
var _head: Node3D
var _cane: Node3D
var _left_thigh: Node3D
var _left_shin: Node3D
var _left_foot: Node3D
var _left_toe: Node3D
var _right_thigh: Node3D
var _right_shin: Node3D
var _right_foot: Node3D
var _right_toe: Node3D
var _left_arm: Node3D
var _left_elbow: Node3D
var _left_hand: Node3D
var _right_arm: Node3D
var _right_elbow: Node3D
var _right_hand: Node3D
var _eyelid_left: Node3D
var _eyelid_right: Node3D
var _clock: float = 0.0
var _phase: float = 0.0
var _walk_weight: float = 0.0
var _look: float = 0.0
var _mode: String = "idle"
var _mode_age: float = 0.0
var _built: bool = false


func _ready() -> void:
	if _built:
		return
	# Runtime load deliberately permits main to parse this script before import.
	if not ResourceLoader.exists(ASSET_PATH):
		push_error("ElderNeighbor: import the supplied elder_neighbor.glb first.")
		return
	var scene: PackedScene = load(ASSET_PATH) as PackedScene
	if scene == null:
		push_error("ElderNeighbor: asset must import as a PackedScene.")
		return
	_visual = scene.instantiate() as Node3D
	add_child(_visual)
	preload("res://mod/character_materials.gd").apply(_visual)
	_hips = _joint("Pelvis")
	_spine = _joint("Spine")
	_head = _joint("Head")
	_cane = _joint("Cane")
	_left_thigh = _joint("Thigh_L")
	_left_shin = _joint("Shin_L")
	_left_foot = _joint("Foot_L")
	_left_toe = _joint("Toe_L")
	_right_thigh = _joint("Thigh_R")
	_right_shin = _joint("Shin_R")
	_right_foot = _joint("Foot_R")
	_right_toe = _joint("Toe_R")
	_left_arm = _joint("UpperArm_L")
	_left_elbow = _joint("Forearm_L")
	_left_hand = _joint("Hand_L")
	_right_arm = _joint("UpperArm_R")
	_right_elbow = _joint("Forearm_R")
	_right_hand = _joint("Hand_R")
	_eyelid_left = _joint("Blink_L")
	_eyelid_right = _joint("Blink_R")
	for joint: Node3D in [_hips, _spine, _head, _cane,
		_left_thigh, _left_shin, _left_foot, _left_toe, _right_thigh, _right_shin,
		_right_foot, _right_toe, _left_arm, _left_elbow, _left_hand, _right_arm,
		_right_elbow, _right_hand, _eyelid_left, _eyelid_right]:
		if joint == null:
			push_error("ElderNeighbor: supplied GLB has an incomplete pivot rig.")
			return
	_built = true
	update_pose("idle", 0.0)


func update_pose(mode: String, delta: float, look_height: float = 0.0,
		look_target: Vector3 = Vector3.INF) -> void:
	if not _built:
		return
	if mode not in ["idle", "walk", "lock", "inside", "hug"]:
		mode = "idle"
	if mode != _mode:
		_mode = mode
		_mode_age = 0.0
	# Clamp hitches; pause/resume never snaps knees or advances a hidden timer.
	var dt: float = clampf(delta, 0.0, 0.10) if is_finite(delta) else 0.0
	_clock = fposmod(_clock + dt, 260.0)
	_mode_age += dt
	var blend: float = 1.0 - exp(-dt * 9.0)
	_walk_weight = lerpf(_walk_weight, 1.0 if mode == "walk" else 0.0, blend)
	if _walk_weight > 0.001:
		_phase = fposmod(_phase + dt * TAU / WALK_CYCLE_SECONDS, TAU)
	var height: float = clampf(look_height, 0.0, 80.0) if is_finite(look_height) else 0.0
	var desired_look: float = 0.10 + clampf(atan2(height, 6.0), 0.0, 0.42)
	if mode != "idle":
		desired_look = 0.015
	_look = lerpf(_look, desired_look, blend)
	var breath: float = sin(_clock * 1.65)
	_hips.position.y = 0.79 - 0.025 * _walk_weight
	_hips.rotation = Vector3(0.0, sin(_phase) * 0.025 * _walk_weight,
		sin(_phase) * 0.018 * _walk_weight)
	_spine.position = Vector3(0.0, 0.15 + breath * 0.0025, 0.0)
	_spine.rotation = Vector3(0.025 + 0.025 * _walk_weight,
		(-0.20 + 0.045 * sin(_clock * 0.46)) * (1.0 - _walk_weight),
		-0.012 * sin(_phase) * _walk_weight)
	_head.rotation = Vector3(-_look + breath * 0.008,
		0.0 if mode == "idle" else 0.035 * sin(_phase),
		0.025 * (1.0 - _walk_weight))
	if mode == "idle" and look_target.is_finite():
		# The face is authored along +Z. Solve in the breathing spine's space,
		# so neither body yaw nor a rising house can send his gaze sideways.
		var direction: Vector3 = _head.get_parent().global_basis.inverse() * (look_target - _head.global_position)
		if direction.length_squared() > 0.0001:
			var pitch := clampf(atan2(direction.y, Vector2(direction.x, direction.z).length()), -0.35, 1.43)
			var yaw := clampf(atan2(direction.x, direction.z), -1.25, 1.25)
			_head.rotation = Vector3(-pitch, yaw, 0.0)
	var blink_time: float = fposmod(_clock + 1.2, 4.7)
	var closure: float = sin(clampf(blink_time / 0.16, 0.0, 1.0) * PI) if blink_time < 0.16 else 0.0
	_eyelid_left.scale.y = maxf(0.015, closure)
	_eyelid_right.scale.y = maxf(0.015, closure)
	var left_target: Vector3 = _foot_target(_phase)
	var right_target: Vector3 = _foot_target(_phase + PI)
	_pose_leg(_left_thigh, _left_shin, _left_foot, left_target, 0.135)
	_pose_leg(_right_thigh, _right_shin, _right_foot, right_target, -0.135)
	_left_toe.rotation.x = maxf(0.0, left_target.y - ANKLE_HEIGHT) * 1.2
	_right_toe.rotation.x = maxf(0.0, right_target.y - ANKLE_HEIGHT) * 1.2
	_cane.position = CANE_REST + Vector3(0.0,
		(right_target.y - ANKLE_HEIGHT) * 0.70, right_target.z)
	_cane.rotation = Vector3(-right_target.z * 0.24, 0.0, 0.0)
	_cane.visible = mode != "hug"
	if mode == "hug":
		_spine.rotation = Vector3(0.04, 0.12, -0.08)
		_head.rotation = Vector3(0.015, 0.42, -0.14)
		var embrace := smoothstep(0.0, 0.55, _mode_age)
		_pose_arm(_left_arm, _left_elbow, _left_hand,
			Vector3(0.385, 0.805, 0.065).lerp(Vector3(0.50, 1.30, -0.07), embrace),
			1.0, Quaternion(Vector3.FORWARD, -0.35))
		_pose_arm(_right_arm, _right_elbow, _right_hand,
			Vector3(-0.385, 0.805, 0.065).lerp(Vector3(0.24, 1.11, 0.18), embrace),
			-1.0, Quaternion(Vector3.FORWARD, 0.4))
		return
	_pose_arm(_right_arm, _right_elbow, _right_hand,
		_cane.transform * CANE_WRIST, -1.0, _cane.basis.get_rotation_quaternion())
	var free_hand: Vector3 = Vector3(0.385, 0.805,
		0.065 - sin(_phase) * 0.11 * _walk_weight)
	var hand_twist: float = 0.0
	if mode == "lock":
		var reach: float = sin(clampf(_mode_age / 0.7, 0.0, 1.0) * PI)
		free_hand = free_hand.lerp(Vector3(0.16, 1.13, 0.37), reach)
		hand_twist = sin(_mode_age * TAU / 0.7) * 0.24 * reach
	_pose_arm(_left_arm, _left_elbow, _left_hand, free_hand,
		1.0, Quaternion(Vector3.FORWARD, hand_twist))


func _joint(joint_name: String) -> Node3D:
	return _visual.find_child(joint_name, true, false) as Node3D

func set_window_bust(enabled: bool) -> void:
	if not _built:
		return
	_left_thigh.visible = not enabled
	_right_thigh.visible = not enabled
	var pelvis_mesh := _visual.find_child("Pelvis_Sculpt", true, false) as Node3D
	if pelvis_mesh != null:
		pelvis_mesh.visible = not enabled


func _foot_target(phase: float) -> Vector3:
	var cycle: float = fposmod(phase / TAU, 1.0)
	var forward: float
	var lift: float = 0.0
	if cycle < STANCE_FRACTION:
		forward = lerpf(STRIDE_HALF_LENGTH, -STRIDE_HALF_LENGTH, cycle / STANCE_FRACTION)
	else:
		var swing: float = (cycle - STANCE_FRACTION) / (1.0 - STANCE_FRACTION)
		forward = lerpf(-STRIDE_HALF_LENGTH, STRIDE_HALF_LENGTH, smoothstep(0.0, 1.0, swing))
		lift = sin(swing * PI) * 0.065
	return Vector3(0.0, ANKLE_HEIGHT + lift * _walk_weight, forward * _walk_weight)


func _pose_leg(thigh: Node3D, shin: Node3D, foot: Node3D,
		target: Vector3, side: float) -> void:
	# Solve against the actual hip transform, including pelvic sway. Knee pole +Z.
	var point: Vector3 = _hips.to_local(to_global(Vector3(side, target.y, target.z))) - thigh.position
	var distance: float = clampf(point.length(), 0.08, THIGH_LENGTH + SHIN_LENGTH - 0.001)
	var down_angle: float = atan2(-point.z, -point.y)
	var hip_angle: float = acos(clampf((THIGH_LENGTH * THIGH_LENGTH + distance * distance
		- SHIN_LENGTH * SHIN_LENGTH) / (2.0 * THIGH_LENGTH * distance), -1.0, 1.0))
	var knee_angle: float = PI - acos(clampf((THIGH_LENGTH * THIGH_LENGTH
		+ SHIN_LENGTH * SHIN_LENGTH - distance * distance)
		/ (2.0 * THIGH_LENGTH * SHIN_LENGTH), -1.0, 1.0))
	thigh.rotation = Vector3(down_angle - hip_angle, 0.0, 0.0)
	shin.rotation = Vector3(knee_angle, 0.0, 0.0)
	# Cancel parent rotations so the entire sole stays level during stance.
	foot.quaternion = (quaternion.inverse() * shin.global_basis.get_rotation_quaternion()).inverse()


func _pose_arm(upper: Node3D, forearm: Node3D, hand: Node3D,
		target: Vector3, side: float, hand_rotation: Quaternion) -> void:
	var parent: Node3D = upper.get_parent() as Node3D
	var point: Vector3 = parent.to_local(to_global(target)) - upper.position
	var distance: float = clampf(point.length(), 0.06, UPPER_ARM_LENGTH + FOREARM_LENGTH - 0.001)
	var direction: Vector3 = point.normalized()
	var pole: Vector3 = Vector3(side * 0.8, -0.12, -0.6)
	pole = (pole - direction * pole.dot(direction)).normalized()
	var along: float = (UPPER_ARM_LENGTH * UPPER_ARM_LENGTH - FOREARM_LENGTH * FOREARM_LENGTH
		+ distance * distance) / (2.0 * distance)
	var bend: float = sqrt(maxf(0.0, UPPER_ARM_LENGTH * UPPER_ARM_LENGTH - along * along))
	var elbow: Vector3 = direction * along + pole * bend
	upper.quaternion = Quaternion(Vector3.DOWN, elbow.normalized())
	var lower_direction: Vector3 = upper.quaternion.inverse() * (direction * distance - elbow)
	forearm.quaternion = Quaternion(Vector3.DOWN, lower_direction.normalized())
	# The palm follows the cane exactly, independently of the breathing torso.
	hand.quaternion = forearm.global_basis.get_rotation_quaternion().inverse() * global_basis.get_rotation_quaternion() * hand_rotation
