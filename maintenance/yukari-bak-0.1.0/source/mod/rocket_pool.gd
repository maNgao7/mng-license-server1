extends Node3D
## One call = one visible projectile; tier 9's two muzzles call fire separately.
## Main owns cooldowns (single 0.6s, dual pair 0.5s) and projected muzzle rays.
## The visible helix and body roll are cosmetic; collision stays on that ray.
## Spiral amplitude grows after 2m, damps before nearby contacts, and is disabled
## beside solid geometry. Read-only lookahead never authorizes early damage.
## Cloud contract: raycast_segment(world_from, world_to, radius) returns the
## actual contact {point, center, color}; pop_quantity(world_point, amount)->int
## synchronously commits min(amount,count) with bounded representative work.
## Only the returned actual removal is forwarded, once, through balloon_hit.

signal balloon_hit(point: Vector3, color: Color, removed: int)

const RocketAudio = preload("res://mod/rocket_audio.gd")
const LIMIT: int = 20
const EXPLOSION_LIMIT: int = 8
const TRAIL_VOICES: int = 2
const IMPACT_VOICES: int = 4
const SPEED: float = 80.0
const LIFE: float = 4.0
const RADIUS: float = 0.08
const EXPLOSION_LIFE: float = 1.7
const SINGLE_TIER: int = 8
const DUAL_TIER: int = 9
const SINGLE_DAMAGE: int = 5000
const DUAL_DAMAGE: int = 7500
const HELIX_RADIUS: float = 0.62
const HELIX_TURNS: float = 3.0
const HELIX_START_DISTANCE: float = 2.0
const HELIX_FULL_DISTANCE: float = 6.0
const HELIX_CONTACT_DISTANCE: float = 8.0
const HELIX_STRAIGHT_DISTANCE: float = 1.0
const IMPACT_RADIUS: float = 12.0
const FRAGMENT_COUNT: int = 72
const SMOKE_COUNT: int = 18
const SPARK_COUNT: int = 24

class Rocket extends RefCounted:
	var active: bool = false
	var age: float = 0.0
	var amount: int = 0
	var origin: Vector3 = Vector3.ZERO
	var previous: Vector3 = Vector3.ZERO
	var point: Vector3 = Vector3.ZERO
	var direction: Vector3 = Vector3.FORWARD
	var right: Vector3 = Vector3.RIGHT
	var up: Vector3 = Vector3.UP
	var phase: float = 0.0
	var handedness: float = 1.0
	var visual_clearance: float = HELIX_CONTACT_DISTANCE
	var visual_wall_clear: bool = true
	var visual: Node3D
	var flame: MeshInstance3D
	var trail: GPUParticles3D
	var sound: AudioStreamPlayer3D

class Explosion extends RefCounted:
	var age: float = EXPLOSION_LIFE
	var visual: Node3D
	var particles: GPUParticles3D
	var smoke: GPUParticles3D
	var sparks: GPUParticles3D
	var palette: Gradient
	var ring: MeshInstance3D
	var second_ring: MeshInstance3D
	var flash: MeshInstance3D
	var ring_material: StandardMaterial3D
	var second_ring_material: StandardMaterial3D
	var flash_material: StandardMaterial3D

var cloud: Node3D
var player: CharacterBody3D
var _rockets: Array[Rocket] = []
var _explosions: Array[Explosion] = []
var _impact_sounds: Array[AudioStreamPlayer3D] = []
var _active: int = 0
var _next_explosion: int = 0
var _next_sound: int = 0
var _render_time: float = 0.0
var _step_time: float = 1.0 / 60.0
var _epoch: int = 0
var _launch_serial: int = 0
var _soft_texture: GradientTexture2D
var _helix_envelope: SphereShape3D

func _ready() -> void:
	# World coordinates remain stable if the owner has a transformed parent.
	top_level = true
	global_transform = Transform3D.IDENTITY
	_soft_texture = _make_soft_texture()
	_helix_envelope = SphereShape3D.new()
	_helix_envelope.radius = HELIX_RADIUS + 0.2
	_build_rockets()
	_build_explosions()
	for index in range(IMPACT_VOICES):
		var sound: AudioStreamPlayer3D = _voice(RocketAudio.impact(), -9.0)
		_impact_sounds.append(sound)
	clear()

func fire(origin: Vector3, direction: Vector3, tier: int) -> bool:
	if not is_inside_tree() or _active >= LIMIT or tier not in [SINGLE_TIER, DUAL_TIER]:
		return false
	if not origin.is_finite() or not direction.is_finite() or direction.length_squared() < 0.000001:
		return false
	if not is_finite(direction.length_squared()):
		return false
	if not is_instance_valid(cloud) or not cloud.has_method(&"raycast_segment") or not cloud.has_method(&"pop_quantity"):
		return false
	for rocket in _rockets:
		if rocket.active:
			continue
		rocket.active = true
		rocket.age = 0.0
		rocket.amount = SINGLE_DAMAGE if tier == SINGLE_TIER else DUAL_DAMAGE
		rocket.origin = origin
		rocket.visual_clearance = HELIX_CONTACT_DISTANCE
		rocket.visual_wall_clear = true
		rocket.previous = origin
		rocket.point = origin
		rocket.direction = direction.normalized()
		var reference: Vector3 = Vector3.RIGHT if absf(rocket.direction.dot(Vector3.UP)) > 0.95 else Vector3.UP
		rocket.right = rocket.direction.cross(reference).normalized()
		rocket.up = rocket.right.cross(rocket.direction).normalized()
		rocket.phase = float(_launch_serial % 2) * PI
		rocket.handedness = 1.0 if _launch_serial % 2 == 0 else -1.0
		_launch_serial += 1
		rocket.visual.position = origin
		rocket.visual.quaternion = Quaternion(Vector3.FORWARD, rocket.direction)
		rocket.visual.show()
		rocket.trail.emitting = true
		_active += 1
		_start_trail(rocket)
		set_physics_process(true)
		set_process(true)
		return true
	return false

func _physics_process(delta: float) -> void:
	if not is_finite(delta) or delta <= 0.0:
		return
	if not is_instance_valid(cloud):
		clear()
		return
	var epoch: int = _epoch
	var step: float = minf(delta, 0.1)
	_step_time = step
	_render_time = 0.0
	var space: PhysicsDirectSpaceState3D = get_world_3d().direct_space_state
	var exclude: Array[RID] = []
	if is_instance_valid(player):
		exclude.append(player.get_rid())
	for rocket in _rockets:
		if not rocket.active:
			continue
		var start: Vector3 = rocket.point
		var end: Vector3 = start + rocket.direction * SPEED * minf(step, LIFE - rocket.age)
		var query: PhysicsRayQueryParameters3D = PhysicsRayQueryParameters3D.create(start, end, 1, exclude)
		query.hit_from_inside = true
		var wall: Dictionary = space.intersect_ray(query)
		var travel_end: Vector3 = end if wall.is_empty() else wall["position"]
		# No inflated aim assist, target snapping or precomputed distant damage.
		var hit: Dictionary = cloud.raycast_segment(start, travel_end, RADIUS)
		if not hit.is_empty():
			var contact: Vector3 = hit["point"]
			var center: Vector3 = hit["center"]
			# The rounded projectile envelope must not wrap around/through walls.
			var sight: PhysicsRayQueryParameters3D = PhysicsRayQueryParameters3D.create(start, center, 1, exclude)
			sight.hit_from_inside = true
			if space.intersect_ray(sight).is_empty():
				var amount: int = rocket.amount
				var color: Color = hit["color"]
				_retire(rocket)
				# Exact authoritative count and one event, independent of FX capacity.
				var removed := 0
				if cloud.has_method("queue_blast"):
					cloud.queue_blast(contact, amount)
				else:
					removed = cloud.pop_quantity(contact, amount)
				_explode(contact, color)
				if removed > 0:
					balloon_hit.emit(contact, color, removed)
				# A listener may clear/reset the whole pool during this very signal.
				if epoch != _epoch:
					return
				continue
		if not wall.is_empty():
			_retire(rocket)
			_explode(travel_end, Color("d6e5e6"), false)
			continue
		rocket.age += delta
		if rocket.age >= LIFE:
			_retire(rocket)
			continue
		rocket.previous = start
		rocket.point = end
		_update_visual_clearance(rocket, space, exclude)
	if _active == 0:
		set_physics_process(false)

func _process(delta: float) -> void:
	if not is_finite(delta) or delta < 0.0:
		return
	_render_time += delta
	var weight: float = clampf(_render_time / maxf(0.00001, _step_time), 0.0, 1.0)
	for rocket in _rockets:
		if not rocket.active:
			continue
		var time: float = maxf(0.0, rocket.age - _step_time * (1.0 - weight))
		var base: Vector3 = rocket.previous.lerp(rocket.point, weight)
		var travelled: float = base.distance_to(rocket.origin)
		var clearance: float = rocket.visual_clearance + base.distance_to(rocket.point)
		rocket.visual.position = base + _helix_offset(rocket, time, travelled, clearance)
		var roll: float = rocket.phase + time * TAU * 2.6 * rocket.handedness
		rocket.visual.quaternion = Quaternion(Vector3.FORWARD, rocket.direction) * Quaternion(Vector3.FORWARD, roll)
		rocket.flame.scale = Vector3(1.0, 1.0, 3.1 + 0.45 * sin((rocket.age + _render_time) * 77.0))
	var effects: bool = false
	for explosion in _explosions:
		if explosion.age >= EXPLOSION_LIFE:
			continue
		explosion.age = minf(EXPLOSION_LIFE, explosion.age + delta)
		var progress: float = explosion.age / EXPLOSION_LIFE
		var wave: float = clampf(explosion.age / 0.65, 0.0, 1.0)
		explosion.ring.scale = Vector3.ONE * lerpf(0.35, IMPACT_RADIUS, 1.0 - pow(1.0 - wave, 2.0))
		explosion.ring_material.albedo_color.a = pow(1.0 - wave, 1.3) * 0.55
		explosion.second_ring.scale = Vector3.ONE * lerpf(0.25, IMPACT_RADIUS * 0.82, 1.0 - pow(1.0 - wave, 2.0))
		explosion.second_ring_material.albedo_color.a = pow(1.0 - wave, 1.5) * 0.35
		explosion.flash.scale = Vector3.ONE * (0.4 + minf(explosion.age / 0.2, 1.0) * 3.0)
		explosion.flash_material.albedo_color.a = pow(maxf(0.0, 1.0 - explosion.age / 0.24), 2.0) * 0.7
		explosion.visual.visible = progress < 1.0
		effects = effects or progress < 1.0
	if _active == 0 and not effects:
		set_process(false)

func _helix_offset(rocket: Rocket, time: float, travelled: float, clearance: float) -> Vector3:
	if not rocket.visual_wall_clear:
		return Vector3.ZERO
	var envelope: float = smoothstep(HELIX_START_DISTANCE, HELIX_FULL_DISTANCE, travelled)
	envelope *= smoothstep(HELIX_STRAIGHT_DISTANCE, HELIX_CONTACT_DISTANCE, clearance)
	var angle: float = rocket.phase + time * TAU * HELIX_TURNS * rocket.handedness
	return (rocket.right * cos(angle) + rocket.up * sin(angle)) * HELIX_RADIUS * envelope

func _update_visual_clearance(rocket: Rocket, space: PhysicsDirectSpaceState3D, exclude: Array[RID]) -> void:
	rocket.visual_clearance = HELIX_CONTACT_DISTANCE
	rocket.visual_wall_clear = true
	if rocket.point.distance_squared_to(rocket.origin) <= HELIX_START_DISTANCE * HELIX_START_DISTANCE:
		return
	# One fixed-length lookahead, only to damp presentation. No future contact
	# is retained as a hit: the next physics sweep must find the balloon again.
	var end: Vector3 = rocket.point + rocket.direction * HELIX_CONTACT_DISTANCE
	var query: PhysicsRayQueryParameters3D = PhysicsRayQueryParameters3D.create(rocket.point, end, 1, exclude)
	query.hit_from_inside = true
	var wall: Dictionary = space.intersect_ray(query)
	if not wall.is_empty():
		end = wall["position"]
		rocket.visual_clearance = rocket.point.distance_to(end)
	# Inflate only this cosmetic clearance check, never the authoritative ray.
	# A near-miss balloon also damps the spiral instead of letting the model
	# appear to hit a neighbouring balloon that the aim ray actually misses.
	var contact: Dictionary = cloud.raycast_segment(rocket.point, end, RADIUS + HELIX_RADIUS + 0.2)
	if not contact.is_empty():
		rocket.visual_clearance = minf(rocket.visual_clearance, rocket.point.distance_to(contact["point"]))
	# A nearby parallel wall/floor may not cross the forward ray. Test the
	# complete cosmetic radius so a wider spiral cannot draw through it.
	var room: PhysicsShapeQueryParameters3D = PhysicsShapeQueryParameters3D.new()
	_helix_envelope.radius = HELIX_RADIUS + 0.2 + rocket.previous.distance_to(rocket.point) * 0.5
	room.shape = _helix_envelope
	room.transform = Transform3D(Basis.IDENTITY, rocket.previous.lerp(rocket.point, 0.5))
	room.collision_mask = 1
	room.exclude = exclude
	rocket.visual_wall_clear = space.intersect_shape(room, 1).is_empty()

func clear() -> void:
	_epoch += 1
	for rocket in _rockets:
		rocket.active = false
		rocket.visual.hide()
		rocket.trail.restart()
		rocket.trail.emitting = false
		rocket.sound.stop()
	for explosion in _explosions:
		explosion.age = EXPLOSION_LIFE
		explosion.visual.hide()
		explosion.particles.restart()
		explosion.particles.emitting = false
		explosion.smoke.restart()
		explosion.smoke.emitting = false
		explosion.sparks.restart()
		explosion.sparks.emitting = false
	for sound in _impact_sounds:
		sound.stop()
	_active = 0
	_next_explosion = 0
	_next_sound = 0
	_render_time = 0.0
	_launch_serial = 0
	set_process(false)
	set_physics_process(false)

func active_count() -> int:
	return _active

func warmup_visual(point: Vector3) -> void:
	if _active > 0 or _rockets.is_empty() or not point.is_finite():
		return
	# Hidden by the owner's loading cover; no travel, damage, event or audio.
	for rocket in _rockets:
		rocket.visual.position = point
		rocket.visual.show()
		rocket.trail.restart()
		rocket.trail.emitting = true
	for explosion in _explosions:
		explosion.visual.position = point
		explosion.visual.show()
		for emitter in [explosion.particles, explosion.smoke, explosion.sparks]:
			emitter.restart()
			emitter.emitting = true

func _retire(rocket: Rocket) -> void:
	rocket.active = false
	rocket.visual.hide()
	rocket.trail.emitting = false
	rocket.sound.stop()
	_active -= 1

func _start_trail(rocket: Rocket) -> void:
	if AudioServer.get_bus_index(&"Efekt") < 0:
		return
	var playing: int = 0
	for other in _rockets:
		if other.sound.playing:
			playing += 1
	if playing < TRAIL_VOICES:
		rocket.sound.bus = &"Efekt"
		rocket.sound.play()

func _explode(point: Vector3, color: Color = Color("ffd468"), balloon_contact: bool = true) -> void:
	var explosion: Explosion = _explosions[_next_explosion]
	_next_explosion = (_next_explosion + 1) % EXPLOSION_LIMIT
	explosion.age = 0.0
	explosion.visual.position = point
	# Keep the authoritative origin at contact. Render the thin air/latex layers
	# just outside the opaque surface so 500k balloons cannot hide the whole FX.
	var camera := get_viewport().get_camera_3d()
	var facing: Vector3 = (camera.global_position-point).normalized() if camera != null else Vector3.BACK
	var presentation_offset := facing * (2.4 if balloon_contact else 0.1)
	for layer in [explosion.ring,explosion.second_ring,explosion.flash,explosion.particles,explosion.smoke,explosion.sparks]:
		layer.position = presentation_offset
	explosion.ring.quaternion = Quaternion(Vector3.UP,facing)
	explosion.second_ring.quaternion = Quaternion(Vector3.UP,(facing+Vector3(0.2,0.3,0)).normalized())
	explosion.visual.show()
	explosion.ring.scale = Vector3.ONE * 0.25
	explosion.ring_material.albedo_color.a = 0.55
	explosion.second_ring.scale = Vector3.ONE * 0.25
	explosion.second_ring_material.albedo_color.a = 0.35
	explosion.flash.scale = Vector3.ONE * 0.25
	explosion.flash_material.albedo_color.a = 0.7
	explosion.palette.set_color(0, color)
	explosion.particles.restart()
	# Only real balloon contact emits coloured latex; terrain emits air/dust.
	explosion.particles.emitting = balloon_contact
	explosion.smoke.restart()
	explosion.smoke.emitting = true
	explosion.sparks.restart()
	explosion.sparks.emitting = true
	if AudioServer.get_bus_index(&"Efekt") >= 0:
		var sound: AudioStreamPlayer3D = _impact_sounds[_next_sound]
		_next_sound = (_next_sound + 1) % IMPACT_VOICES
		sound.stop()
		sound.position = point
		sound.bus = &"Efekt"
		sound.play()
	set_process(true)

func _voice(stream: AudioStreamWAV, volume: float) -> AudioStreamPlayer3D:
	var sound: AudioStreamPlayer3D = AudioStreamPlayer3D.new()
	sound.stream = stream
	sound.volume_db = volume
	sound.max_distance = 180.0
	sound.unit_size = 8.0
	add_child(sound)
	return sound

func _material(color: Color, glow: bool = false) -> StandardMaterial3D:
	var material: StandardMaterial3D = StandardMaterial3D.new()
	material.albedo_color = color
	material.roughness = 0.38
	if glow:
		material.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		material.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	return material

func _make_soft_texture() -> GradientTexture2D:
	var gradient: Gradient = Gradient.new()
	gradient.offsets = PackedFloat32Array([0.0, 0.45, 1.0])
	gradient.colors = PackedColorArray([Color(1, 1, 1, 0.85), Color(1, 1, 1, 0.38), Color(1, 1, 1, 0)])
	var texture: GradientTexture2D = GradientTexture2D.new()
	texture.width = 64
	texture.height = 64
	texture.gradient = gradient
	texture.fill = GradientTexture2D.FILL_RADIAL
	texture.fill_from = Vector2(0.5, 0.5)
	texture.fill_to = Vector2(1.0, 0.5)
	return texture

func _piece(parent: Node3D, mesh: Mesh, point: Vector3, angles: Vector3 = Vector3.ZERO) -> MeshInstance3D:
	var view: MeshInstance3D = MeshInstance3D.new()
	view.mesh = mesh
	view.position = point
	view.rotation = angles
	view.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	parent.add_child(view)
	return view

func _build_rockets() -> void:
	var hull: CylinderMesh = CylinderMesh.new()
	hull.top_radius = 0.14
	hull.bottom_radius = 0.14
	hull.height = 0.64
	hull.radial_segments = 12
	hull.material = _material(Color("ef7c24"))
	var nose: CylinderMesh = CylinderMesh.new()
	nose.top_radius = 0.025
	nose.bottom_radius = 0.142
	nose.height = 0.27
	nose.cap_top = false
	nose.radial_segments = 12
	nose.material = _material(Color("384551"))
	var band: CylinderMesh = CylinderMesh.new()
	band.top_radius = 0.145
	band.bottom_radius = 0.145
	band.height = 0.065
	band.radial_segments = 12
	band.material = _material(Color("f5dd9c"))
	var fin: BoxMesh = BoxMesh.new()
	fin.size = Vector3(0.22, 0.025, 0.26)
	fin.material = _material(Color("a44820"))
	var flame: SphereMesh = SphereMesh.new()
	flame.radius = 0.115
	flame.height = 0.23
	flame.radial_segments = 10
	flame.rings = 5
	flame.material = _material(Color(1.0, 0.62, 0.13, 0.85), true)
	var core: SphereMesh = SphereMesh.new()
	core.radius = 0.065
	core.height = 0.13
	core.radial_segments = 8
	core.rings = 4
	core.material = _material(Color("fff0b3"), true)
	for index in range(LIMIT):
		var rocket: Rocket = Rocket.new()
		rocket.visual = Node3D.new()
		rocket.visual.name = "Rocket_%02d" % index
		add_child(rocket.visual)
		_piece(rocket.visual, hull, Vector3.ZERO, Vector3(-PI / 2.0, 0, 0))
		_piece(rocket.visual, nose, Vector3(0, 0, -0.455), Vector3(-PI / 2.0, 0, 0))
		_piece(rocket.visual, band, Vector3(0, 0, -0.24), Vector3(-PI / 2.0, 0, 0))
		for side in range(4):
			var angle: float = side * PI / 2.0
			_piece(rocket.visual, fin, Vector3(cos(angle) * 0.17, sin(angle) * 0.17, 0.22), Vector3(0, 0, angle))
		rocket.flame = _piece(rocket.visual, flame, Vector3(0, 0, 0.55))
		rocket.flame.scale = Vector3(1, 1, 3.1)
		var glow: MeshInstance3D = _piece(rocket.flame, core, Vector3(0, 0, -0.02))
		glow.scale = Vector3(1, 1, 1.8)
		rocket.trail = _particles(rocket.visual, 16, 0.32, false)
		rocket.trail.position.z = 0.40
		rocket.sound = _voice(RocketAudio.trail(), -24.0)
		# The voice follows this rocket, never a listener or another effect.
		rocket.sound.reparent(rocket.visual, false)
		_rockets.append(rocket)

func _particles(parent: Node3D, amount: int, lifetime: float, burst: bool) -> GPUParticles3D:
	var particles: GPUParticles3D = GPUParticles3D.new()
	particles.amount = amount
	particles.lifetime = lifetime
	particles.one_shot = burst
	particles.explosiveness = 1.0 if burst else 0.0
	particles.local_coords = false
	particles.fixed_fps = 30
	particles.visibility_aabb = AABB(Vector3.ONE * -12.0, Vector3.ONE * 24.0)
	particles.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	var process: ParticleProcessMaterial = ParticleProcessMaterial.new()
	process.direction = Vector3(0, 0, 1)
	process.spread = 180.0 if burst else 16.0
	process.initial_velocity_min = 2.0 if burst else 1.0
	process.initial_velocity_max = 7.0 if burst else 3.5
	process.gravity = Vector3(0, -1.2 if burst else 0.3, 0)
	process.scale_min = 0.035 if burst else 0.05
	process.scale_max = 0.12 if burst else 0.14
	var gradient: Gradient = Gradient.new()
	gradient.colors = PackedColorArray([Color(1.0, 0.82, 0.30, 0.8), Color(0.75, 0.80, 0.84, 0.22), Color(0.75, 0.80, 0.84, 0.0)])
	gradient.offsets = PackedFloat32Array([0.0, 0.25, 1.0])
	var ramp: GradientTexture1D = GradientTexture1D.new()
	ramp.gradient = gradient
	process.color_ramp = ramp
	particles.process_material = process
	var mote: SphereMesh = SphereMesh.new()
	mote.radius = 1.0
	mote.height = 2.0
	mote.radial_segments = 6
	mote.rings = 3
	var material: StandardMaterial3D = _material(Color.WHITE, true)
	material.vertex_color_use_as_albedo = true
	mote.material = material
	particles.draw_pass_1 = mote
	particles.emitting = false
	parent.add_child(particles)
	return particles

func _impact_layers(explosion: Explosion) -> void:
	explosion.particles = _particles(explosion.visual, FRAGMENT_COUNT, 1.15, true)
	var fragments: ParticleProcessMaterial = explosion.particles.process_material
	fragments.initial_velocity_min = 4.0
	fragments.initial_velocity_max = 8.0
	fragments.damping_min = 1.5
	fragments.damping_max = 2.5
	fragments.gravity = Vector3(0, -3.0, 0)
	fragments.scale_min = 0.65
	fragments.scale_max = 1.65
	fragments.angular_velocity_min = -300.0
	fragments.angular_velocity_max = 300.0
	explosion.palette = Gradient.new()
	explosion.palette.offsets = PackedFloat32Array([0.0, 0.18, 0.38, 0.58, 0.78, 1.0])
	explosion.palette.colors = PackedColorArray([Color("ff694e"), Color("ffcc42"), Color("38cddd"), Color("9d69e8"), Color("f04787"), Color("8de687")])
	var palette: GradientTexture1D = GradientTexture1D.new()
	palette.gradient = explosion.palette
	fragments.color_initial_ramp = palette
	var fade: Gradient = Gradient.new()
	fade.offsets = PackedFloat32Array([0, 0.65, 1])
	fade.colors = PackedColorArray([Color.WHITE, Color.WHITE, Color(1, 1, 1, 0)])
	var fade_ramp: GradientTexture1D = GradientTexture1D.new()
	fade_ramp.gradient = fade
	fragments.color_ramp = fade_ramp
	var latex: BoxMesh = BoxMesh.new()
	latex.size = Vector3(0.25, 0.035, 0.16)
	var latex_material: StandardMaterial3D = _material(Color.WHITE, true)
	latex_material.vertex_color_use_as_albedo = true
	latex_material.cull_mode = BaseMaterial3D.CULL_DISABLED
	latex.material = latex_material
	explosion.particles.draw_pass_1 = latex

	explosion.smoke = _particles(explosion.visual, SMOKE_COUNT, 1.55, true)
	var smoke: ParticleProcessMaterial = explosion.smoke.process_material
	smoke.initial_velocity_min = 1.5
	smoke.initial_velocity_max = 3.2
	smoke.damping_min = 0.5
	smoke.damping_max = 1.0
	smoke.gravity = Vector3(0, 0.9, 0)
	smoke.scale_min = 0.5
	smoke.scale_max = 1.25
	var growth: Curve = Curve.new()
	growth.add_point(Vector2(0, 0.2))
	growth.add_point(Vector2(0.4, 0.8))
	growth.add_point(Vector2(1, 1))
	var size_ramp: CurveTexture = CurveTexture.new()
	size_ramp.curve = growth
	smoke.scale_curve = size_ramp
	var smoke_color: Gradient = Gradient.new()
	smoke_color.offsets = PackedFloat32Array([0, 0.15, 0.55, 1])
	smoke_color.colors = PackedColorArray([Color(0.95, 0.88, 0.72, 0), Color(0.9, 0.9, 0.86, 0.4), Color(0.78, 0.84, 0.86, 0.22), Color(0.78, 0.84, 0.86, 0)])
	var smoke_ramp: GradientTexture1D = GradientTexture1D.new()
	smoke_ramp.gradient = smoke_color
	smoke.color_ramp = smoke_ramp
	var puff: QuadMesh = QuadMesh.new()
	puff.size = Vector2.ONE * 2.4
	var soft: StandardMaterial3D = _material(Color.WHITE, true)
	soft.albedo_texture = _soft_texture
	soft.vertex_color_use_as_albedo = true
	soft.billboard_mode = BaseMaterial3D.BILLBOARD_PARTICLES
	puff.material = soft
	explosion.smoke.draw_pass_1 = puff

	explosion.sparks = _particles(explosion.visual, SPARK_COUNT, 0.45, true)
	var sparks: ParticleProcessMaterial = explosion.sparks.process_material
	sparks.initial_velocity_min = 5.0
	sparks.initial_velocity_max = 10.0
	sparks.damping_min = 3.0
	sparks.damping_max = 5.0
	sparks.scale_min = 0.07
	sparks.scale_max = 0.18

func _build_explosions() -> void:
	var ring: TorusMesh = TorusMesh.new()
	ring.inner_radius = 0.93
	ring.outer_radius = 1.0
	ring.rings = 32
	ring.ring_segments = 6
	var flash: QuadMesh = QuadMesh.new()
	flash.size = Vector2.ONE * 2.0
	for index in range(EXPLOSION_LIMIT):
		var explosion: Explosion = Explosion.new()
		explosion.visual = Node3D.new()
		explosion.visual.name = "RocketImpact_%02d" % index
		add_child(explosion.visual)
		explosion.ring = _piece(explosion.visual, ring, Vector3.ZERO)
		explosion.ring_material = _material(Color(1.0, 0.78, 0.30, 0.65), true)
		explosion.ring.material_override = explosion.ring_material
		explosion.second_ring = _piece(explosion.visual, ring, Vector3.ZERO, Vector3(PI * 0.36, 0.2, 0.3))
		explosion.second_ring_material = _material(Color(0.72, 0.94, 1.0, 0.35), true)
		explosion.second_ring.material_override = explosion.second_ring_material
		explosion.flash = _piece(explosion.visual, flash, Vector3.ZERO)
		explosion.flash_material = _material(Color(1.0, 0.91, 0.63, 0.65), true)
		explosion.flash_material.albedo_texture = _soft_texture
		explosion.flash_material.billboard_mode = BaseMaterial3D.BILLBOARD_ENABLED
		explosion.flash.material_override = explosion.flash_material
		_impact_layers(explosion)
		_explosions.append(explosion)
