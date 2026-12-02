extends SceneTree
## Pool-owned regression; no LIVE, saved preferences or installed package writes.
## Uses analytic visible contacts plus real physics walls, then the normal scene.

const RocketPool = preload("res://mod/rocket_pool.gd")
const RocketAudio = preload("res://mod/rocket_audio.gd")

class ContractCloud extends Node3D:
	var count: int = 1000000
	var center: Vector3 = Vector3(0, 20, -12)
	var calls: Array[Dictionary] = []
	var queries: int = 0
	var available: bool = true
	func raycast_segment(start: Vector3, end: Vector3, radius: float) -> Dictionary:
		queries += 1
		if count <= 0 or not available:
			return {}
		var travel: Vector3 = end - start
		var offset: Vector3 = start - center
		var a: float = travel.length_squared()
		if a < 0.000001:
			return {}
		var b: float = offset.dot(travel)
		var c: float = offset.length_squared() - pow(0.56 + radius, 2.0)
		var discriminant: float = b * b - a * c
		if discriminant < 0.0:
			return {}
		var weight: float = 0.0 if c <= 0.0 else (-b - sqrt(discriminant)) / a
		if weight < 0.0 or weight > 1.0:
			return {}
		return {"index": 0, "point": start + travel * weight, "center": center, "color": Color.CORAL}
	func pop_quantity(point: Vector3, amount: int) -> int:
		var removed: int = mini(amount, count)
		count -= removed
		calls.append({"point": point, "amount": amount, "removed": removed})
		return removed

var checks: Array[Dictionary] = []
var events: Array[Dictionary] = []
var world: Node3D
var cloud: ContractCloud
var pool: Node3D
var normal_game: Node

func _initialize() -> void:
	_run.call_deferred()

func _check(condition: bool, label: String) -> void:
	checks.append({"name": label, "passed": condition})
	if not condition:
		printerr("ROCKET_POOL_CHECK_FAILED: ", label)

func _reset(count: int = 1000000) -> void:
	pool.clear()
	cloud.count = count
	cloud.available = true
	cloud.center = Vector3(0, 20, -12)
	cloud.calls.clear()
	cloud.queries = 0
	events.clear()

func _fire(origin: Vector3, direction: Vector3, tier: int) -> bool:
	var accepted: bool = pool.fire(origin, direction, tier)
	pool.set_physics_process(false)
	pool.set_process(false)
	return accepted

func _step(delta: float) -> void:
	pool._physics_process(delta)
	pool.set_physics_process(false)
	pool._process(delta)
	pool.set_process(false)

func _fly(duration: float) -> void:
	for frame in range(ceili(duration * 120.0)):
		_step(1.0 / 120.0)

func _wall(point: Vector3, size: Vector3) -> StaticBody3D:
	var body: StaticBody3D = StaticBody3D.new()
	var shape: BoxShape3D = BoxShape3D.new()
	shape.size = size
	var collider: CollisionShape3D = CollisionShape3D.new()
	collider.shape = shape
	body.add_child(collider)
	world.add_child(body)
	body.global_position = point
	return body

func _contracts() -> void:
	_check(pool.LIMIT == 20 and pool.EXPLOSION_LIMIT == 8, "Fixed 20 projectile / 8 impact slots")
	_check(pool.SPEED == 80.0 and pool.LIFE == 4.0 and pool.SPEED * pool.LIFE > 160.0, "80m/s flight has four-second lifetime and exceeds 160m reach")
	_check(pool.active_count() == 0 and pool._rockets.size() == 20 and pool._explosions.size() == 8, "Prewarmed pool starts empty without allocating per-shot nodes")
	for tier in [-1, 0, 7, 10]:
		_check(not _fire(Vector3(0, 20, 0), Vector3.FORWARD, tier), "Reject unrelated tier %d" % tier)
	_check(not _fire(Vector3(INF, 0, 0), Vector3.FORWARD, 8), "Reject nonfinite muzzle")
	_check(not _fire(Vector3.ZERO, Vector3(NAN, 0, 0), 8), "Reject nonfinite direction")
	_check(not _fire(Vector3.ZERO, Vector3.ZERO, 8), "Reject zero direction")
	_check(not _fire(Vector3.ZERO, Vector3(1.0e20, 0, 0), 8), "Reject overflowing direction magnitude")
	pool.warmup_visual(Vector3(1, 2, 3))
	_check(pool.active_count() == 0 and cloud.calls.is_empty() and events.is_empty(), "Covered warmup does not create gameplay or audio")
	_reset()
	_check(_fire(Vector3(0, 20, 0), Vector3.FORWARD * 3, 8), "Single rocket accepted from world muzzle")
	_check(cloud.count == 1000000 and cloud.calls.is_empty(), "Fire never applies immediate hitscan damage")
	_step(0.1)
	_check(cloud.count == 1000000 and events.is_empty() and pool.active_count() == 1, "In-flight rocket does not damage before arrival")
	_check(pool._rockets[0].point.is_equal_approx(Vector3(0, 20, -8)), "Normalized projectile travels exactly 80m/s")
	_fly(0.1)
	_check(cloud.count == 995000 and cloud.calls.size() == 1, "Tier 8 removes exactly 5000 in one batch")
	_check(events.size() == 1 and events[0].removed == 5000 and events[0].count_at_signal == 995000, "One signal observes immediately committed actual count")
	_check(events.size() == 1 and events[0].point.distance_to(cloud.center) <= 0.641 and events[0].color == Color.CORAL, "Signal preserves actual world contact and balloon color")
	_check(cloud.calls.size() == 1 and events.size() == 1 and cloud.calls[0].point == events[0].point, "pop_quantity receives the actual contact forwarded by the single authoritative event")
	_fly(0.2)
	_check(events.size() == 1 and cloud.calls.size() == 1 and pool.active_count() == 0, "Retired projectile cannot apply duplicate damage")
	_reset(123)
	_fire(Vector3(0, 20, 0), Vector3.FORWARD, 8)
	_fly(0.3)
	_check(cloud.count == 0 and events.size() == 1 and events[0].removed == 123, "Single rocket reports min(5000,remaining)")
	_reset(100000)
	_fire(Vector3(-0.15, 20, 0), Vector3(0.15, 0, -12), 9)
	_fire(Vector3(0.15, 20, 0), Vector3(-0.15, 0, -12), 9)
	_check(pool.active_count() == 2 and cloud.count == 100000, "Tier 9 uses two distinct visible traveling projectiles")
	_fly(0.3)
	_check(cloud.count == 85000 and cloud.calls.size() == 2 and events.size() == 2, "Dual tier 9 commits 7500 per rocket, exactly two impact events")
	_check(events.size() == 2 and events[0].removed == 7500 and events[1].removed == 7500, "Each rocket's damage is 7500, not split across the pair")
	_reset(10000)
	_fire(Vector3(0, 20, 0), Vector3.FORWARD, 9)
	_fire(Vector3(0, 20, 0), Vector3.FORWARD, 9)
	_fly(0.3)
	_check(cloud.count == 0 and events.size() == 2 and events[0].removed + events[1].removed == 10000, "Dual hits clamp independently to the remaining authoritative count")
	_reset()
	_fire(Vector3(0.70, 20, 0), Vector3.FORWARD, 8)
	_fly(0.3)
	_check(cloud.calls.is_empty() and events.is_empty(), "Visible near miss gets no inflated aim assist or balloon damage")
	_reset()
	_fire(Vector3(0, 20, 0), Vector3.FORWARD, 8)
	cloud.center.x = 4.0
	_fly(0.3)
	_check(cloud.calls.is_empty(), "Balloon moving away before arrival cannot receive a precomputed hit")
	_reset()
	cloud.available = false
	_fire(Vector3(0, 20, 0), Vector3.FORWARD, 8)
	_fly(2.1)
	_check(pool.active_count() == 1 and pool._rockets[0].point.z < -160.0, "Empty-air rocket remains visible past 160m")
	_fly(2.0)
	_check(pool.active_count() == 0 and cloud.calls.is_empty() and events.is_empty(), "Miss expires after four seconds without balloon damage")
	_reset()
	cloud.available = false
	var nodes: int = pool.get_child_count()
	for index in range(pool.LIMIT):
		_check(_fire(Vector3(index, 20, 0), Vector3.FORWARD, 8), "Pool accepts projectile slot %d" % index)
	_check(not _fire(Vector3(0, 20, 0), Vector3.FORWARD, 9) and pool.active_count() == pool.LIMIT, "Full pool rejects shot 21 without replacing accepted rockets")
	_check(pool.get_child_count() == nodes, "Firing full pool allocates no additional world nodes")
	_step(NAN)
	_step(-1.0)
	_check(pool.active_count() == pool.LIMIT, "Invalid frame deltas do not alter gameplay")
	pool.clear()
	_fly(0.3)
	_check(pool.active_count() == 0 and events.is_empty() and cloud.calls.is_empty(), "Clear cancels all pending damage")
	_check(pool._rockets.all(func(rocket): return not rocket.visual.visible and not rocket.sound.playing and not rocket.trail.emitting), "Clear hides every rocket and stops every exhaust voice/emitter")
	_check(pool._explosions.all(func(explosion): return not explosion.visual.visible and not explosion.particles.emitting and not explosion.smoke.emitting and not explosion.sparks.emitting), "Clear hides every bounded explosion and all three particle layers")
	_reset()
	for index in range(pool.LIMIT):
		_fire(Vector3(0, 20, 0), Vector3.FORWARD, 9)
	_fly(0.3)
	_check(events.size() == pool.LIMIT and cloud.count == 850000 and pool._explosions.size() == 8, "20 simultaneous authoritative impacts retain all damage within eight reused visual bursts")
	_check(pool.get_child_count() == nodes and pool._explosions.all(func(explosion): return explosion.particles.amount == pool.FRAGMENT_COUNT), "Burst particle and node work is bounded independently of damage quantity")
	_reset()
	var reset_on_hit: Callable = func(_point: Vector3, _color: Color, _removed: int): pool.clear()
	pool.balloon_hit.connect(reset_on_hit)
	_fire(Vector3(0, 20, 0), Vector3.FORWARD, 9)
	_fire(Vector3(0, 20, 0), Vector3.FORWARD, 9)
	_fly(0.3)
	pool.balloon_hit.disconnect(reset_on_hit)
	_check(cloud.count == 992500 and events.size() == 1 and pool.active_count() == 0, "Synchronous round reset in hit listener cancels remaining old-round rockets")
	_reset()
	_fire(Vector3(0, 20, 0), Vector3.FORWARD, 8)
	_step(0.05)
	pool._process(0.025)
	_check(pool._rockets[0].visual.position.z <= 0.0 and pool._rockets[0].visual.position.z >= pool._rockets[0].point.z, "Rendered flight interpolates between physics samples")
	_reset()
	var old_cloud: Node3D = pool.cloud
	pool.cloud = null
	_check(not _fire(Vector3.ZERO, Vector3.FORWARD, 8), "Missing cloud rejects a shot without consuming capacity")
	pool.cloud = old_cloud

func _blocking() -> void:
	var wall: StaticBody3D = _wall(Vector3(0, 20, -6), Vector3(4, 4, 0.2))
	await physics_frame
	await physics_frame
	_fire(Vector3(0, 20, 0), Vector3.FORWARD, 9)
	_fly(0.3)
	_check(cloud.count == 1000000 and cloud.calls.is_empty() and events.is_empty() and pool.active_count() == 0, "Wall before balloon stops projectile and never applies area damage")
	_check(pool._explosions.any(func(explosion): return explosion.visual.visible), "Wall impact still produces bounded presentation")
	_check(pool._explosions.all(func(explosion): return not explosion.particles.emitting), "Wall impact emits no coloured balloon fragments")
	wall.free()
	_reset()
	var shooter: CharacterBody3D = CharacterBody3D.new()
	var collider: CollisionShape3D = CollisionShape3D.new()
	var shape: SphereShape3D = SphereShape3D.new()
	shape.radius = 2.0
	collider.shape = shape
	shooter.add_child(collider)
	world.add_child(shooter)
	shooter.global_position = Vector3(0, 20, 0)
	pool.player = shooter
	await physics_frame
	await physics_frame
	_fire(Vector3(0, 20, 0), Vector3.FORWARD, 8)
	_fly(0.3)
	_check(events.size() == 1 and cloud.count == 995000, "Shooter's collision body is excluded from both wall sightlines")
	pool.player = null
	shooter.free()
	_reset()
	wall = _wall(Vector3(0, 20, 0), Vector3(2, 2, 2))
	await physics_frame
	await physics_frame
	_fire(Vector3(0, 20, 0), Vector3.FORWARD, 8)
	_fly(0.3)
	_check(pool.active_count() == 0 and events.is_empty(), "Muzzle inside solid terrain cannot shoot through its far side")
	wall.free()
	_reset()
	# An inflated sphere may touch on the near side while its real center is
	# behind the wall. The second center sightline must still reject damage.
	wall = _wall(Vector3(0, 20, -11.8), Vector3(4, 4, 0.1))
	await physics_frame
	await physics_frame
	_fire(Vector3(0, 20, 0), Vector3.FORWARD, 8)
	_fly(0.3)
	_check(cloud.calls.is_empty() and events.is_empty(), "Rounded rocket contact cannot reach a balloon center behind a wall")
	wall.free()
	_reset()
	wall = _wall(Vector3(0, 20, -18), Vector3(4, 4, 0.2))
	await physics_frame
	await physics_frame
	_fire(Vector3(0, 20, 0), Vector3.FORWARD, 8)
	_fly(0.3)
	_check(cloud.count == 995000 and events.size() == 1, "Wall after visible balloon does not suppress a valid first hit")
	wall.free()
	_reset()
	cloud.center = Vector3(0, -12, 0)
	wall = _wall(Vector3(0, -6, 0), Vector3(4, 0.2, 4))
	await physics_frame
	await physics_frame
	_fire(Vector3.ZERO, Vector3.DOWN, 8)
	_fly(0.3)
	_check(cloud.calls.is_empty() and events.is_empty() and pool.active_count() == 0, "Terrain blocks a downward rocket without balloon damage")
	wall.free()
	_reset()

func _helix_and_cadence() -> void:
	_reset()
	cloud.available = false
	var origin: Vector3 = Vector3(0, 20, 0)
	_fire(origin, Vector3.FORWARD, 9)
	_fire(origin, Vector3.FORWARD, 9)
	_check(pool._rockets[0].visual.position == origin and pool._rockets[1].visual.position == origin, "Both visible rockets begin exactly at their supplied muzzle without a helix jump")
	var narrow: bool = true
	var looking: bool = true
	var straight: bool = true
	var distinct: bool = false
	var obvious: bool = false
	var muzzle_straight: bool = true
	var starts: Quaternion = pool._rockets[0].visual.quaternion
	for frame in range(30):
		_step(1.0 / 120.0)
		for rocket in [pool._rockets[0], pool._rockets[1]]:
			var offset: Vector3 = rocket.visual.position - rocket.point
			narrow = narrow and offset.length() <= pool.HELIX_RADIUS + 0.0001 and absf(offset.dot(rocket.direction)) < 0.0001
			if rocket.point.distance_to(origin) <= 2.0:
				muzzle_straight = muzzle_straight and offset.length() < 0.0001
			if rocket.point.distance_to(origin) >= 6.0 and offset.length() >= 0.4:
				obvious = true
			looking = looking and (rocket.visual.quaternion * Vector3.FORWARD).dot(rocket.direction) > 0.9999
			straight = straight and absf(rocket.point.x) < 0.0001 and absf(rocket.point.y - 20.0) < 0.0001
		if pool._rockets[0].visual.position.distance_to(pool._rockets[1].visual.position) > 0.10:
			distinct = true
	_check(narrow, "Helical visuals remain within 62cm perpendicular to the supplied aim rays")
	_check(muzzle_straight, "First two metres stay exactly on the projected muzzle ray")
	_check(obvious, "Clear-space flight grows into an obvious 0.4-0.7m spiral after the muzzle")
	_check(looking, "Rolling rocket noses keep exactly the same look direction")
	_check(straight, "Cosmetic helix never changes authoritative swept collision travel")
	_check(distinct, "Dual rockets visibly follow different spiral phases even with identical supplied rays")
	_check(not starts.is_equal_approx(pool._rockets[0].visual.quaternion), "Rocket body genuinely spins during flight")
	_check(events.is_empty() and cloud.calls.is_empty(), "Helix and spin never synthesize balloon hits")
	_reset()
	cloud.available = false
	_fire(Vector3.ZERO, Vector3.UP, 8)
	_step(0.1)
	_check(pool._rockets[0].visual.transform.is_finite() and pool._rockets[0].visual.position.distance_to(pool._rockets[0].point) <= 0.621, "Vertical shots have a finite bounded 62cm helix frame")
	_reset()
	cloud.available = false
	_fire(Vector3.ZERO, Vector3.DOWN, 8)
	_step(0.1)
	_check(pool._rockets[0].visual.transform.is_finite(), "Downward shots also retain a finite spinning frame")
	for fps in [30, 60, 144]:
		for tier in [8, 9]:
			_reset()
			cloud.available = false
			var cadence: float = 0.6 if tier == 8 else 0.5
			var count: int = 1 if tier == 8 else 2
			var next: float = 0.0
			var accepted: int = 0
			var peak: int = 0
			for frame in range(fps * 6):
				var time: float = float(frame) / fps
				if time + 0.000001 >= next:
					for muzzle in range(count):
						if _fire(Vector3(muzzle, 20, 0), Vector3.FORWARD, tier):
							accepted += 1
					next += cadence
				peak = maxi(peak, pool.active_count())
				_step(1.0 / fps)
			var expected: int = 10 if tier == 8 else 24
			_check(accepted == expected and peak <= 20, "Tier %d at %.1fs cadence / %d FPS accepts every shot within 20 prewarmed slots" % [tier, cadence, fps])
			_check(cloud.calls.is_empty() and events.is_empty(), "Sustained missed cadence at tier %d / %d FPS creates no damage" % [tier, fps])
	_reset()

func _spiral_arrival() -> void:
	_reset()
	var origin: Vector3 = Vector3(0, 20, 0)
	cloud.center = origin + Vector3.FORWARD * 24.0
	_fire(origin, Vector3.FORWARD, 8)
	var broad_before_approach: bool = false
	var straight_before_arrival: bool = false
	var no_early_damage: bool = true
	var expected_contact: Dictionary = cloud.raycast_segment(origin, cloud.center, pool.RADIUS)
	cloud.queries = 0
	var steps: int = 0
	for frame in range(60):
		_step(1.0 / 120.0)
		steps += 1
		if pool.active_count() == 0:
			break
		var rocket = pool._rockets[0]
		var distance: float = rocket.point.distance_to(rocket.visual.position)
		if rocket.point.distance_to(origin) >= 6.0 and rocket.visual_clearance >= pool.HELIX_CONTACT_DISTANCE:
			broad_before_approach = broad_before_approach or distance >= 0.4
		if rocket.visual_clearance < pool.HELIX_STRAIGHT_DISTANCE:
			straight_before_arrival = straight_before_arrival or distance < 0.001
		no_early_damage = no_early_damage and cloud.calls.is_empty() and events.is_empty() and cloud.count == 1000000
	_check(broad_before_approach, "Long clear approach shows the full broad spiral before the target envelope")
	_check(straight_before_arrival, "Spiral collapses to the true collision ray before actual balloon contact")
	_check(no_early_damage, "Read-only lookahead never damages balloons or emits a future impact")
	_check(cloud.queries <= steps * 2, "Each projectile tick uses at most two bounded cloud segment queries")
	_check(events.size() == 1 and events[0].point.distance_to(expected_contact.point) < 0.0001 and events[0].removed == 5000, "Spiral arrival emits exactly once at the true 5000-damage contact")
	_check(pool._explosions[0].visual.position.distance_to(expected_contact.point) < 0.0001 and not pool._rockets[0].visual.visible, "Contact flash hides the rocket exactly at the authoritative impact point")
	_reset()
	cloud.center = origin + Vector3.FORWARD * 16.0
	_fire(origin, Vector3.FORWARD, 8)
	_step(0.1)
	_check(pool._rockets[0].visual_clearance < pool.HELIX_CONTACT_DISTANCE and cloud.calls.is_empty(), "Approaching balloon reduces cosmetic clearance without accepting a future hit")
	cloud.center.x += 4.0
	_fly(0.3)
	_check(events.is_empty() and cloud.calls.is_empty(), "A balloon moving away after lookahead receives no stale spiral damage")
	_reset()
	cloud.available = false
	var wall: StaticBody3D = _wall(Vector3(0.55, 20, -10), Vector3(0.1, 5, 12))
	await physics_frame
	await physics_frame
	_fire(origin, Vector3.FORWARD, 9)
	_fly(0.12)
	var rocket = pool._rockets[0]
	_check(not rocket.visual_wall_clear and rocket.visual.position.distance_to(rocket.point) < 0.001, "Parallel solid geometry suppresses the wide spiral without redirecting collision")
	_check(pool.active_count() == 1 and cloud.calls.is_empty(), "Cosmetic wall clearance neither destroys the projectile nor invents damage")
	wall.free()
	_reset()
	cloud.available = false
	wall = _wall(Vector3(0, 20, -24), Vector3(5, 5, 0.2))
	await physics_frame
	await physics_frame
	_fire(origin, Vector3.FORWARD, 9)
	var aligned: bool = false
	for frame in range(60):
		_step(1.0 / 120.0)
		if pool.active_count() == 0:
			break
		rocket = pool._rockets[0]
		if rocket.visual_clearance < 1.0:
			aligned = aligned or rocket.visual.position.distance_to(rocket.point) < 0.001
	_check(aligned and pool.active_count() == 0, "Wide spiral straightens before a real wall arrival and retires there")
	_check(events.is_empty() and cloud.calls.is_empty() and absf(pool._explosions[0].visual.position.z + 23.9) < 0.001, "Wall flash remains at the real wall surface with zero balloon damage")
	wall.free()
	_reset()

func _impact_effects() -> void:
	_reset()
	var point: Vector3 = Vector3(2, 20, -3)
	var nodes: int = pool.get_child_count()
	var particle_budget: int = 0
	for explosion in pool._explosions:
		particle_budget += explosion.particles.amount + explosion.smoke.amount + explosion.sparks.amount
	_check(particle_budget == 8 * (72 + 18 + 24), "Eight impact slots preallocate a total of 912 GPU particles across all layers")
	_check(pool._explosions.all(func(explosion): return explosion.particles.one_shot and explosion.smoke.one_shot and explosion.sparks.one_shot), "Every impact emitter is one-shot, never an accumulating loop")
	for index in range(40):
		pool._explode(point, Color.CORAL)
		pool.set_process(false)
	_check(pool.get_child_count() == nodes and pool._explosions.size() == 8, "40 overlapping local bursts reuse only the eight prewarmed effect slots")
	_check(pool._explosions.all(func(explosion): return explosion.visual.position == point), "All effect layers remain centered on the supplied actual local impact")
	_check(pool._explosions.all(func(explosion): return explosion.palette.get_color(0) == Color.CORAL), "Balloon fragments include the contacted balloon's real colour")
	_check(events.is_empty() and cloud.calls.is_empty(), "Even saturated beautiful FX cannot apply gameplay damage")
	pool._process(0.42)
	pool.set_process(false)
	var explosion = pool._explosions[0]
	var diameter: float = explosion.ring.scale.x * 2.0
	_check(diameter >= 12.0 and diameter <= 26.0, "Local expanding shockwave reaches a visible bounded impact diameter")
	_check(explosion.visual.position == point and explosion.ring.scale.x <= pool.IMPACT_RADIUS, "Large shockwave grows only around its actual impact within 8.5m radius")
	_check(explosion.flash_material.albedo_color.a == 0.0 and explosion.smoke.emitting, "Brief soft flash fades while the bounded smoke layer continues")
	_check(explosion.smoke.draw_pass_1 is QuadMesh and explosion.smoke.draw_pass_1.material.albedo_texture == pool._soft_texture, "Soft smoke uses a cached original radial alpha texture and GPU billboards")
	_check(explosion.particles.draw_pass_1 is BoxMesh, "Latex fragments have flat coloured geometry rather than thousands of balloon bodies")
	pool._process(2.0)
	pool.set_process(false)
	_check(pool._explosions.all(func(effect): return not effect.visual.visible), "All expanded impact presentation expires within the bounded lifetime")
	pool.clear()
	pool.warmup_visual(point)
	_check(pool._rockets.all(func(rocket): return rocket.visual.visible and rocket.trail.emitting), "Warmup covers every one of the 20 projectile trail slots")
	_check(pool._explosions.all(func(effect): return effect.visual.visible and effect.particles.emitting and effect.smoke.emitting and effect.sparks.emitting), "Warmup covers all eight impact slots and every new material/particle pass")
	_check(pool.active_count() == 0 and events.is_empty() and cloud.calls.is_empty(), "Full prewarm produces no live projectile, authoritative count or hit signal")
	_reset()

func _audio() -> void:
	for factory in [RocketAudio.launch, RocketAudio.trail, RocketAudio.impact]:
		var sample: AudioStreamWAV = factory.call()
		_check(sample.mix_rate == 22050 and sample.format == AudioStreamWAV.FORMAT_16_BITS and not sample.data.is_empty(), "Original air synthesis produces a finite mono PCM stream")
		_check(sample == factory.call(), "Procedural sound factories cache instead of synthesizing each shot")
		_check(sample.data.decode_s16(0) == 0 and absi(sample.data.decode_s16(sample.data.size() - 2)) <= 1, "Sound envelopes start/end without discontinuity")
		var peak: int = 0
		var energy: float = 0.0
		for index in range(0, sample.data.size(), 2):
			var pcm: int = sample.data.decode_s16(index)
			peak = maxi(peak, absi(pcm))
			energy += float(pcm) * pcm
		_check(peak < 29000 and energy > 1000000.0, "Original procedural sample has audible energy with unclipped PCM headroom")
	_check(RocketAudio.launch() != RocketAudio.impact() and RocketAudio.trail().loop_mode == AudioStreamWAV.LOOP_FORWARD, "Launch, looping exhaust and impact remain separate resources")
	_check(RocketAudio.impact().get_length() >= 0.85 and RocketAudio.launch().get_length() >= 0.55, "Improved toy rocket has a layered air launch and a longer soft impact tail")
	var effect_bus: int = AudioServer.get_bus_index(&"Efekt")
	if effect_bus < 0:
		AudioServer.add_bus()
		effect_bus = AudioServer.bus_count - 1
		AudioServer.set_bus_name(effect_bus, &"Efekt")
	for index in range(pool.LIMIT):
		_fire(Vector3(0, 20, 0), Vector3.FORWARD, 9)
	var voices: int = 0
	for rocket in pool._rockets:
		if rocket.sound.playing:
			voices += 1
			_check(rocket.sound.bus == &"Efekt", "Exhaust audio uses only Efekt bus")
	_check(voices <= 2, "At most two simultaneous exhaust voices")
	_fly(0.3)
	_check(pool._impact_sounds.size() == 4 and pool._impact_sounds.all(func(sound): return sound.bus == &"Efekt"), "Impact audio stays in four preallocated Efekt voices")
	_reset()

func _normal_entry() -> void:
	var game: Node = load("res://mod/main.tscn").instantiate()
	normal_game = game
	var prefix: String = "user://rocket-pool-qa-%d" % OS.get_process_id()
	game.set("_settings_file", prefix + "-settings.json")
	game.set("_wins_file", prefix + "-wins.json")
	root.add_child(game)
	current_scene = game
	game.set_process(false)
	await create_timer(0.7).timeout
	var actual_cloud: Node3D = game.get("cloud")
	_check(actual_cloud.has_method(&"queue_blast"), "Normal game entry provides synchronized bounded blast contract")
	if actual_cloud.has_method(&"queue_blast"):
		actual_cloud.set_physics_process(false)
		actual_cloud.rotation = Vector3.ZERO
		actual_cloud.reset_cloud(30000)
		game.state.balloons = 30000
		actual_cloud.global_position = Vector3(0, 300, -12) - actual_cloud.centers[0]
		var real_pool: Node3D = RocketPool.new()
		real_pool.cloud = actual_cloud
		game.add_child(real_pool)
		var actual_events: Array[int] = []
		actual_cloud.blast_applied.connect(func(_point: Vector3, _color: Color, removed: int, _token: String, _done: bool): actual_events.append(removed))
		var center: Vector3 = actual_cloud.to_global(actual_cloud.centers[0])
		real_pool.fire(center + Vector3(0, 0, 4), Vector3.FORWARD, 9)
		_check(actual_cloud.count == 30000, "Normal scene's cloud remains unchanged before real rocket arrives")
		await create_timer(0.2).timeout
		_check(actual_cloud.count == 30000 and actual_events.is_empty() and not actual_cloud._queued_blasts.is_empty(), "Contact reserves 7500 without displaying damage ahead of visible removal")
		var steps := 0
		while not actual_cloud._queued_blasts.is_empty() and steps < 15000:
			actual_cloud._physics_process(1.0 / 60.0)
			steps += 1
		var removed_total := 0
		for amount in actual_events: removed_total += amount
		_check(actual_cloud.count == 22500 and game.state.balloons == 22500 and removed_total == 7500 and actual_cloud._queued_blasts.is_empty(), "Normal scene commits exactly 7500 across synchronized visible batches")
		real_pool.clear()
		real_pool.queue_free()
	var timer: Timer = game.get("_preferences_timer")
	if is_instance_valid(timer):
		timer.stop()
	for suffix in ["-settings.json", "-settings.json.tmp", "-wins.json", "-wins.json.tmp"]:
		if FileAccess.file_exists(prefix + suffix):
			DirAccess.remove_absolute(ProjectSettings.globalize_path(prefix + suffix))
	await process_frame

func _run() -> void:
	world = Node3D.new()
	root.add_child(world)
	world.position = Vector3(50, 0, 50)
	cloud = ContractCloud.new()
	world.add_child(cloud)
	pool = RocketPool.new()
	pool.cloud = cloud
	world.add_child(pool)
	pool.balloon_hit.connect(func(point: Vector3, color: Color, removed: int): events.append({"point": point, "color": color, "removed": removed, "count_at_signal": cloud.count}))
	if "--rocket-visual" in OS.get_cmdline_user_args():
		await _visual_preview()
		return
	_contracts()
	await _blocking()
	_helix_and_cadence()
	await _spiral_arrival()
	_impact_effects()
	_audio()
	pool.clear()
	world.queue_free()
	await process_frame
	if "--rocket-unit-only" not in OS.get_cmdline_user_args():
		await _normal_entry()
	var passed: bool = checks.all(func(check: Dictionary) -> bool: return check.passed)
	print("BALLOON_ROCKET_POOL ", JSON.stringify({"passed": passed, "checks": checks, "syntheticOnly": true}))
	if is_instance_valid(normal_game):
		await normal_game._quit_cleanly(0 if passed else 1)
		return
	var audio: Node = root.get_node_or_null("Audio")
	if audio != null and audio.has_method("shutdown"):
		audio.shutdown()
	quit(0 if passed else 1)

func _visual_preview() -> void:
	world.position = Vector3.ZERO
	var camera: Camera3D = Camera3D.new()
	world.add_child(camera)
	camera.position = Vector3(1.1, 20.75, 1.8)
	camera.look_at(Vector3(0, 20, -1.0))
	camera.current = true
	var light: DirectionalLight3D = DirectionalLight3D.new()
	light.rotation_degrees = Vector3(-35, -25, 0)
	world.add_child(light)
	var environment: WorldEnvironment = WorldEnvironment.new()
	var settings: Environment = Environment.new()
	settings.background_mode = Environment.BG_COLOR
	settings.background_color = Color("183c4a")
	settings.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	settings.ambient_light_color = Color("d6efff")
	settings.ambient_light_energy = 0.7
	environment.environment = settings
	world.add_child(environment)
	_reset()
	_fire(Vector3(-0.38, 20, -1.0), Vector3(0.2, 0.1, -1), 9)
	_fire(Vector3(0.38, 20, -1.0), Vector3(-0.2, 0.1, -1), 9)
	pool._explode(Vector3(0, 19.6, -5.0))
	pool.set_process(false)
	await create_timer(0.13).timeout
	pool._process(0.13)
	pool.set_process(false)
	await RenderingServer.frame_post_draw
	var path: String = "user://rocket-pool-visual-%d.png" % OS.get_process_id()
	var capture: Image = root.get_texture().get_image()
	var saved: Error = capture.save_png(path)
	print("ROCKET_POOL_VISUAL ", JSON.stringify({"saved": saved == OK, "path": ProjectSettings.globalize_path(path)}))
	pool.clear()
	world.queue_free()
	await process_frame
	var audio: Node = root.get_node_or_null("Audio")
	if audio != null and audio.has_method("shutdown"):
		audio.shutdown()
	quit(0 if saved == OK else 1)
