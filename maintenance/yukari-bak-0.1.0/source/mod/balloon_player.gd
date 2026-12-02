extends "res://objects/player.gd"

signal pellet_fired(origin: Vector3, direction: Vector3, tier: int)
signal weapon_changed(tier: int)
signal flight_changed(flying: bool)

const FlightRules = preload("res://mod/flight_state.gd")
const ToyBlaster = preload("res://mod/toy_blaster.gd")
const RocketAudio = preload("res://mod/rocket_audio.gd")
const LIGHT_SHOT := preload("res://mod/art/audio/shot-light.wav")
const HEAVY_SHOT := preload("res://mod/art/audio/shot-heavy.wav")
const SHOT_STREAMS := [LIGHT_SHOT, preload("res://mod/art/audio/shot-serial.wav"), preload("res://mod/art/audio/shot-carbine.wav"), HEAVY_SHOT, HEAVY_SHOT, preload("res://mod/art/audio/shot-rapid.wav"), preload("res://mod/art/audio/shot-rapid.wav"), preload("res://mod/art/audio/shot-rapid.wav")]
const SHOT_PITCH := [1.0, 1.055, 0.955, 0.98, 0.92, 1.07, 0.95, 0.86, 1.0, 0.95]
const SHOT_LEVEL := [0.0, -1.0, -2.8, -0.4, -1.5, -3.6, -5.0, -7.0, -5.0, -6.0]
const WALK_SPEED := 7.0
const FLY_SPEED := 11.0
const SPRINT_FACTOR := 2.0
const DOUBLE_SPACE_USEC := 350000
const VOID_RECOVERY_Y := -6.0
const GROUND_RECOVERY_Y := 1.3
var tier: int = 0
var controls_blocked: bool = false
var aim_cloud: Node3D
var flying := false
var _last_space_usec := -1
var _flight_vertical := 0.0
var _shot_players: Array[AudioStreamPlayer] = []
var _next_shot_voice := 0
var _rapid_fire_budget := 0.0
var _rapid_trigger_held := false
var _fire_pair := 0
var _burst_sequence := 0
var _rocket_shot: AudioStreamWAV
var _muzzle_flashes: Array[AnimatedSprite3D] = []
var _cached_muzzles: Array[Marker3D] = []
var _model_tier := -1
var window_focused := true
var _resume_requires_click := false
var _suppress_fire_until_release := false
var _recovery_position := Vector3.ZERO
var _weapon_cache_root: Node3D
var _weapon_models: Dictionary = {}

func _ready() -> void:
	# Keep the original garden approach, rather than the airborne house height.
	_recovery_position = Vector3(global_position.x, GROUND_RECOVERY_Y, global_position.z)
	# The game owns ESC menus; the starter's parallel ESC action would release
	# the cursor again in the same frame after closing the settings panel.
	InputMap.action_erase_events("mouse_capture_exit")
	container_offset = Vector3(0.72, -0.64, -1.8)
	movement_speed = 7
	number_of_jumps = 1
	_rocket_shot = RocketAudio.launch()
	_weapon_cache_root = Node3D.new()
	_weapon_cache_root.name = "InactiveWeaponCache"
	_weapon_cache_root.visible = false
	_weapon_cache_root.process_mode = Node.PROCESS_MODE_DISABLED
	container.get_parent().add_child(_weapon_cache_root)
	super._ready()
	camera.far = 1400.0
	rotation_target.x = 0.33
	camera.rotation.x = rotation_target.x
	$Head.position.y = 1.5
	$Head/Camera/SubViewportContainer/SubViewport/CameraItem.fov = 60.0
	$SoundFootsteps.volume_db = -20.0
	$SoundFootsteps.bus = &"Efekt"
	_muzzle_flashes.append(muzzle)
	for i in range(5):
		var flash := muzzle.duplicate() as AnimatedSprite3D
		flash.name = "PairedMuzzleFlash%d" % i
		flash.stop()
		flash.visible = false
		muzzle.get_parent().add_child(flash)
		_muzzle_flashes.append(flash)
	for i in range(8):
		var voice := AudioStreamPlayer.new()
		voice.bus = &"Atış"
		add_child(voice)
		_shot_players.append(voice)

func _input(event: InputEvent) -> void:
	if event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT and not event.pressed:
		_suppress_fire_until_release = false
	if not controls_blocked and window_focused:
		if mouse_captured and event is InputEventKey and event.pressed and not event.echo and event.is_action_pressed("jump"):
			var now := Time.get_ticks_usec()
			if _last_space_usec >= 0 and now - _last_space_usec <= DOUBLE_SPACE_USEC:
				_set_flying(not flying)
				_last_space_usec = -1
			else:
				_last_space_usec = now
		super._input(event)

func _unhandled_input(event: InputEvent) -> void:
	if window_focused and not controls_blocked and not mouse_captured and event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT and event.pressed:
		_resume_requires_click = false
		_suppress_fire_until_release = true
		mouse_captured = true
		Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
		get_viewport().set_input_as_handled()

func set_window_focused(focused: bool) -> void:
	window_focused = focused
	if not focused:
		_resume_requires_click = true
		release_cursor()
		Input.action_release("shoot")
		Input.action_release("mouse_capture")

func release_cursor() -> void:
	mouse_captured = false
	Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
	input_mouse = Vector2.ZERO
	_last_space_usec = -1
	_flight_vertical = 0.0
	movement_velocity = Vector3.ZERO
	velocity.x = 0.0
	velocity.z = 0.0

func _process(delta: float) -> void:
	# Invalid timing must never reach native movement or weapon interpolation.
	delta = minf(delta, 0.1) if is_finite(delta) and delta > 0.0 else 0.0
	if tier in [6, 7] and not controls_blocked and window_focused and mouse_captured and not _suppress_fire_until_release and Input.is_action_pressed("shoot"):
		if _rapid_trigger_held:
			_rapid_fire_budget = maxf(_rapid_fire_budget - minf(delta, 0.05), -FlightRules.COOLDOWNS[tier] * 3.0)
		_rapid_trigger_held = true
	else:
		_rapid_fire_budget = 0.0
		_rapid_trigger_held = false
	if not _recover_if_unsafe() and delta > 0.0:
		super._process(delta)
		_recover_if_unsafe()
	container.position = container.position.clamp(container_offset - Vector3(0.12, 0.12, 0.16), container_offset + Vector3(0.12, 0.12, 0.16))
	if flying and is_on_floor() and _flight_vertical < 0:
		_set_flying(false)

func _recover_from_void() -> void:
	# Native movement may cross the void boundary within a single frame.
	_recover_if_unsafe()

func _recover_if_unsafe() -> bool:
	if global_transform.is_finite() and not is_zero_approx(global_basis.determinant()) and global_position.y >= VOID_RECOVERY_Y and velocity.is_finite() and movement_velocity.is_finite() and is_finite(gravity) and rotation_target.is_finite() and camera.transform.is_finite() and container.transform.is_finite():
		return false
	var yaw := rotation_target.y if is_finite(rotation_target.y) else 0.0
	var pitch := clampf(rotation_target.x, -PI * 0.5, PI * 0.5) if is_finite(rotation_target.x) else 0.33
	global_transform = Transform3D(Basis(Vector3.UP, yaw), _recovery_position)
	rotation_target = Vector3(pitch, yaw, 0.0)
	camera.transform = Transform3D(Basis(Vector3.RIGHT, pitch), Vector3.ZERO)
	container.transform = Transform3D(Basis.IDENTITY, container_offset)
	velocity = Vector3.ZERO
	movement_velocity = Vector3.ZERO
	gravity = 0.0
	input_mouse = Vector2.ZERO
	_flight_vertical = 0.0
	_last_space_usec = -1
	jumps_remaining = number_of_jumps
	previously_floored = false
	sound_footsteps.stream_paused = true
	reset_physics_interpolation()
	return true

func handle_controls(delta: float) -> void:
	movement_speed = (FLY_SPEED if flying else WALK_SPEED) * (SPRINT_FACTOR if Input.is_key_pressed(KEY_SHIFT) else 1.0)
	if controls_blocked or not window_focused or not mouse_captured:
		movement_velocity = Vector3.ZERO
		_flight_vertical = 0.0
		return
	# Native Kenney movement, gravity and look remain in the base controller.
	super.handle_controls(delta)
	_flight_vertical = float(Input.is_action_pressed("jump")) - float(Input.is_key_pressed(KEY_CTRL))
	if Input.is_mouse_button_pressed(MOUSE_BUTTON_RIGHT) and mouse_captured:
		camera.fov = lerpf(camera.fov, 56.0, minf(1, delta * 12))
	else:
		camera.fov = lerpf(camera.fov, 80.0, minf(1, delta * 12))

func _set_flying(value: bool) -> void:
	flying = value
	gravity = 0.0
	velocity.y = 0.0
	_flight_vertical = 0.0
	flight_changed.emit(flying)

func handle_gravity(delta: float) -> void:
	if flying:
		gravity = -_flight_vertical * movement_speed
	else:
		super.handle_gravity(delta)

func action_jump() -> void:
	if not flying:
		super.action_jump()

func action_weapon_toggle() -> void:
	# Weapon upgrades are controlled by the game, not the starter's free E cycle.
	pass

func action_shoot() -> void:
	if controls_blocked or not window_focused or not mouse_captured or _suppress_fire_until_release or not Input.is_action_pressed("shoot") or _model_tier != tier:
		_rapid_fire_budget = 0.0
		return
	if tier in [6, 7]:
		# Carry fractional time; high levels are not quantized to one timer/frame.
		# At most three pairs catch up after a slow frame, never an unbounded burst.
		var bursts := 0
		while _rapid_fire_budget <= 0.0 and bursts < 3:
			_rapid_fire_budget += FlightRules.COOLDOWNS[tier]
			_fire_burst()
			bursts += 1
		return
	if not blaster_cooldown.is_stopped():
		return
	blaster_cooldown.start(FlightRules.COOLDOWNS[tier])
	_fire_burst()

func _fire_burst() -> void:
	var target := aim_point()
	var target_depth: float = -camera.to_local(target).z
	var depth := minf(0.85, maxf(0.01, target_depth * 0.45))
	var markers := _muzzle_markers()
	var indices: Array[int] = [0]
	if tier in [4, 6, 9]:
		indices.assign([0, 1])
	elif tier == 7:
		indices.assign([0, 1, 2, 3, 4, 5])
	var emitted := false
	for index in indices:
		if index >= markers.size():
			continue
		var origin := muzzle_world_position(depth, index)
		var clearance := PhysicsRayQueryParameters3D.create(camera.global_position, origin, 1, [get_rid()])
		if not get_world_3d().direct_space_state.intersect_ray(clearance).is_empty():
			continue
		var lane_target := target
		if tier in [4, 6, 7, 9]:
			# A small camera-facing fan gives every barrel its own flight lane.
			# Scale by distance so it stays inside the same narrow look cone.
			var side := -1.0 if index % 2 == 0 else 1.0
			var phase := float(_burst_sequence % 7) / 6.0 - 0.5
			var width: float = FlightRules.SPREAD[tier] * maxf(0.05, target_depth)
			lane_target += camera.global_basis.x * side * width * (0.6 + absf(phase) * 0.6)
			lane_target += camera.global_basis.y * width * phase * 0.6
			if tier == 7:
				lane_target += camera.global_basis.y * width * (float(index / 2) - 1.0) * 0.65
		var forward := (lane_target - origin).normalized()
		var flash := _muzzle_flashes[index]
		flash.visible = true
		flash.global_position = markers[index].global_position
		flash.scale = Vector3.ONE * 0.11
		flash.frame = 0
		flash.play("default")
		var count: int = 3 if tier == 7 else 32 if tier == 4 else 1 if tier >= 5 else FlightRules.PELLETS[tier]
		for n in range(count):
			var direction := forward
			var angle := float(n) * 2.399963 + randf_range(-0.12, 0.12)
			var spread: float = FlightRules.SPREAD[tier] * (0.4 if tier in [4, 7] else 1.0) * sqrt(float(n) / maxf(1, count - 1))
			direction += camera.global_basis.x * cos(angle) * spread
			direction += camera.global_basis.y * sin(angle) * spread
			pellet_fired.emit(origin, direction.normalized(), tier)
			emitted = true
	if emitted:
		_burst_sequence += 1
		_play_shot()
		container.position.z += 0.035 if tier < 5 else 0.018
		if tier == 7:
			_fire_pair = (_fire_pair + 1) % 3

func _muzzle_markers() -> Array[Marker3D]:
	return _cached_muzzles

func _muzzle_marker() -> Marker3D:
	var markers := _muzzle_markers()
	return markers[0] if not markers.is_empty() else null

func muzzle_world_position(depth: float = 0.85, muzzle_index: int = 0) -> Vector3:
	var markers := _muzzle_markers()
	if muzzle_index < 0 or muzzle_index >= markers.size():
		return camera.global_position - camera.global_basis.z * depth
	var gun_camera: Camera3D = $Head/Camera/SubViewportContainer/SubViewport/CameraItem
	var point := gun_camera.unproject_position(markers[muzzle_index].global_position)
	point *= camera.get_viewport().get_visible_rect().size / gun_camera.get_viewport().get_visible_rect().size
	return camera.project_position(point, depth)

func aim_point() -> Vector3:
	var center: Vector2 = camera.get_viewport().get_visible_rect().size * 0.5
	var start: Vector3 = camera.project_ray_origin(center)
	var end: Vector3 = start + camera.project_ray_normal(center) * 160.0
	var query := PhysicsRayQueryParameters3D.create(start, end, 1, [get_rid()])
	var wall := get_world_3d().direct_space_state.intersect_ray(query)
	if not wall.is_empty():
		end = wall.position
	if is_instance_valid(aim_cloud):
		var balloon: Dictionary = aim_cloud.raycast_segment(start, end, 0.01)
		if not balloon.is_empty():
			end = balloon.point
	return end

func _play_shot() -> void:
	if container.get_child_count() > 0:
		var motion := container.get_child(0).get_node_or_null("WeaponMotion")
		if motion != null:
			motion.shot()
	var voice := _shot_players[_next_shot_voice]
	_next_shot_voice = (_next_shot_voice + 1) % _shot_players.size()
	voice.stream = _rocket_shot if tier >= 8 else SHOT_STREAMS[tier]
	voice.pitch_scale = SHOT_PITCH[tier] * randf_range(0.985, 1.015)
	voice.volume_db = SHOT_LEVEL[tier]
	voice.play()

func stop_shot_audio() -> void:
	for voice in _shot_players:
		voice.stop()
		voice.stream = null

func set_tier(value: int) -> void:
	var next := clampi(value, 0, FlightRules.MAX_WEAPON_TIER)
	if next == tier:
		return
	tier = next
	initiate_change_weapon(0)
	Audio.play("sounds/weapon_change.ogg")
	weapon_changed.emit(tier)

func initiate_change_weapon(index) -> void:
	weapon_index = index
	if is_instance_valid(tween):
		tween.kill()
	tween = get_tree().create_tween()
	tween.set_ease(Tween.EASE_OUT_IN)
	tween.tween_property(container, "position", container_offset - Vector3(0, 1, 0), 0.1)
	tween.tween_callback(change_weapon)

func _park_weapon(model: Node3D) -> void:
	if model.get_parent() == null:
		_weapon_cache_root.add_child(model)
	elif model.get_parent() != _weapon_cache_root:
		model.reparent(_weapon_cache_root, false)
	model.visible = false
	model.process_mode = Node.PROCESS_MODE_DISABLED

func cache_warmed_model(value: int, model: Node3D) -> void:
	if value < 0 or value > FlightRules.MAX_WEAPON_TIER or not is_instance_valid(model):
		return
	var previous: Node3D = _weapon_models.get(value)
	if previous == model:
		return
	# A warmup may replace the initial tier's already-built fallback, while the
	# loading cover is still up. Normal tier changes never destroy a model.
	if is_instance_valid(previous):
		previous.get_parent().remove_child(previous)
		previous.queue_free()
	_weapon_models[value] = model
	_park_weapon(model)
	if _model_tier == value:
		change_weapon()

func change_weapon() -> void:
	_rapid_fire_budget = 0.0
	_rapid_trigger_held = false
	_fire_pair = 0
	_burst_sequence = 0
	_cached_muzzles.clear()
	for flash in _muzzle_flashes:
		flash.stop()
		flash.visible = false
	weapon = weapons[0]
	for child in container.get_children():
		_park_weapon(child as Node3D)
	var model: Node3D = _weapon_models.get(tier)
	if not is_instance_valid(model):
		model = ToyBlaster.build(tier)
		_weapon_models[tier] = model
	if model.get_parent() == null:
		container.add_child(model)
	else:
		model.reparent(container, false)
	model.visible = true
	model.process_mode = Node.PROCESS_MODE_INHERIT
	var motion := model.get_node_or_null("WeaponMotion")
	if motion != null:
		motion.clock = 0.0
		motion.firing_time = 0.0
		motion.rotor_speed = 0.0
		motion.set_process(true)
		motion._process(0.0)
	for marker in container.get_child(0).find_children("MuzzleTip*", "Marker3D", true, false):
		_cached_muzzles.append(marker as Marker3D)
	_cached_muzzles.sort_custom(func(a, b): return String(a.name).naturalnocasecmp_to(String(b.name)) < 0)
	_model_tier = tier
	raycast.target_position = Vector3(0, 0, -160)
	if is_instance_valid(crosshair):
		crosshair.texture = weapon.crosshair

func set_blocked(blocked: bool) -> void:
	_last_space_usec = -1
	controls_blocked = blocked
	if blocked:
		_rapid_fire_budget = 0.0
		_rapid_trigger_held = false
		release_cursor()
	elif window_focused and not _resume_requires_click:
		mouse_captured = true
		Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
		_suppress_fire_until_release = Input.is_mouse_button_pressed(MOUSE_BUTTON_LEFT)

func resume_controls() -> void:
	# Only an explicit menu close/click may capture after an OS focus change.
	_resume_requires_click = false
	set_blocked(false)

func _exit_tree() -> void:
	_weapon_models.clear()
	_cached_muzzles.clear()
	if is_instance_valid(tween):
		tween.kill()
		tween = null
