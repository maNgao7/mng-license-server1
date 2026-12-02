extends SceneTree

const FX := preload("res://mod/balloon_action_fx.gd")
const ADD_FX := preload("res://mod/balloon_add_effect.gd")
const POP_VISIBLE_LIMIT := FX.TRACK_LIMIT * (FX.BURST_SITES * (FX.SCRAPS_PER_SITE + 1) + 1)
const VISIBLE_LIMIT := FX.TRACK_LIMIT * FX.ADD_LIMIT
class TestFX extends FX:
	var bomb_calls := 0
	func _play_bomb() -> void:
		bomb_calls += 1
		super._play_bomb()

class TestCloud extends Node3D:
	var centers: Array[Vector3] = [Vector3(-8, 3, -8), Vector3(8, 22, 8)]
	var colors: Array[Color] = [Color("ff496d"), Color("45d6df")]
	var bounds_calls := 0
	var empty_bounds := AABB(Vector3(-0.5, 4.5, -0.5), Vector3.ONE)
	func visual_bounds() -> AABB:
		bounds_calls += 1
		if centers.is_empty():
			return empty_bounds
		return AABB(Vector3(-8, 3, -8), Vector3(16, 19, 16))

var failures: Array[String] = []
var checks := 0
var delivered: Dictionary = {}

func _wave(stream: AudioStreamWAV) -> Dictionary:
	var peak := 0.0
	var energy := 0.0
	for i in range(stream.data.size() / 2):
		var sample := float(stream.data.decode_s16(i * 2)) / 32768.0
		peak = maxf(peak, absf(sample))
		energy += sample * sample
	return {"peak": peak, "rms": sqrt(energy / float(stream.data.size() / 2)), "seconds": stream.get_length()}

func _bounded_tracks(fx: Node3D) -> bool:
	return _visible(fx) <= VISIBLE_LIMIT and fx._tracks.filter(func(t): return t.sound.playing).size() <= FX.WHOOSH_LIMIT and fx._bomb_voices.filter(func(v): return v.playing).size() <= FX.BOMB_LIMIT and fx.get_child_count() == 66

func _initialize() -> void:
	call_deferred("_run")

func _check(condition: bool, description: String) -> void:
	checks += 1
	if not condition:
		failures.append(description)
		push_error(description)

func _record(token: String) -> void:
	delivered[token] = int(delivered.get(token, 0)) + 1

func _visible(fx: Node3D) -> int:
	var count := 0
	for child in fx.get_children():
		if child is MultiMeshInstance3D and child.visible:
			count += child.multimesh.visible_instance_count if child.multimesh.visible_instance_count >= 0 else child.multimesh.instance_count
		elif child is MeshInstance3D and child.visible:
			count += 1
	return count

func _run() -> void:
	var cloud := TestCloud.new()
	root.add_child(cloud)
	var camera := Camera3D.new()
	root.add_child(camera)
	camera.fov = 62.0
	camera.position = Vector3(25, 19, 29)
	camera.look_at(Vector3(0, 8, -8))
	camera.make_current()
	var fx := TestFX.new()
	fx.cloud = cloud
	root.add_child(fx)
	fx.set_process(false)
	fx.impact.connect(_record)
	var peak := 0.0
	var energy := 0.0
	for i in range(fx._whoosh.data.size() / 2):
		var sample := float(fx._whoosh.data.decode_s16(i * 2)) / 32768.0
		peak = maxf(peak, absf(sample))
		energy += sample * sample
	var rms := sqrt(energy / float(fx._whoosh.data.size() / 2))
	_check(peak < 0.5 and rms > 0.01, "Descending sound is non-silent with clean sample headroom")
	var puff := _wave(fx._bomb)
	var bubbles := _wave(fx._bubbles)
	_check(puff.peak < 0.45 and puff.rms > 0.02 and puff.rms < 0.12 and puff.seconds <= 0.20, "Air puff is brief and audible with secondary-layer headroom")
	_check(bubbles.peak < 0.4 and bubbles.rms > 0.03 and absf(bubbles.seconds - FX.FLIGHT) <= 1.0 / fx._bubbles.mix_rate, "Local rising bubble phrase is bounded to normal flight within one PCM sample")
	for stream in [fx._bomb, fx._bubbles]:
		_check(stream.data.decode_s16(0) == 0 and absi(stream.data.decode_s16(stream.data.size() - 2)) <= 1, "Local procedural audio has click-free endpoints")
	var secondary_bound: float = 2.0 * puff.peak * db_to_linear(-9.0) + 2.0 * maxf(peak * db_to_linear(-3.0), bubbles.peak * db_to_linear(-12.0))
	_check(secondary_bound < 0.5 and fx._bomb_voices.all(func(v): return v.volume_db <= -9.0), "Worst coherent local layers leave over 6 dB headroom before Master")
	print("ACTION_WAVES " + JSON.stringify({"puff": puff, "bubbles": bubbles, "local_mix_peak_bound": secondary_bound}))
	_check(fx.pending_count() == 0 and _visible(fx) == 0, "Pool starts idle")
	_check(not fx.launch("", "pop_all", 1) and not fx.launch("bad", "unknown", 1) and not fx.launch("zero", "pop_balloons", 0), "Invalid requests are refused")
	var kinds := ["pop_balloons", "pop_all", "add_balloons"]
	for i in range(16):
		_check(fx.launch("token-%d" % i, kinds[i % 3], 1000000), "Accept concurrent token %d" % i)
	_check(fx.pending_count() == 16 and not fx.launch("overflow", "pop_all", 1), "Sixteen track bound refuses overload")
	_check(not fx.launch("token-0", "pop_balloons", 1), "Active duplicate cannot create another signal")
	_check(_bounded_tracks(fx) and fx._bomb_voices.size() == 2, "Fixed node pool bounds all mixed visual and audio layers")
	_check(not delivered.has("overflow"), "Rejected presentation explicitly returns control without a phantom gameplay impact")
	var rocket: Dictionary = fx._tracks[13]
	var rocket_start: Vector3 = rocket.positions[0]
	_check(rocket_start.y > 22.0 + 8.0, "Action rocket starts above cloud bounds")
	var playing := fx._tracks.filter(func(t): return t.sound.playing).size()
	_check(rocket.sound.bus == &"Efekt" and playing == 2 and rocket.sound.volume_db >= -8.0, "Descending sounds remain audible on Efekt with at most two simultaneous voices")
	var first: Dictionary = fx._tracks[0]
	var local_before: Vector3 = first.positions[0]
	cloud.position += Vector3(17, 30, -6)
	fx._process(0.0)
	_check(fx.global_transform.is_equal_approx(cloud.global_transform) and first.positions[0].is_equal_approx(local_before), "In-flight FX follow moving cloud without local jump")
	fx._process(0.64)
	_check(delivered.is_empty(), "No early gameplay impact")
	_check(fx.bomb_calls == 0 and fx._bomb_voices.all(func(v): return not v.playing), "Launch and flight never trigger bomb audio")
	fx._process(0.02)
	_check(delivered.size() == 11 and fx.pending_count() == 5, "Bomb/add impacts at 0.65s while rockets remain pending")
	_check(fx.bomb_calls == 6, "One bomb notification per physical pop action impact, never per balloon or add")
	_check(fx._bomb_voices.all(func(v): return v.playing and v.bus == &"Efekt" and v.max_polyphony == 1), "Impact bomb audio uses two monophonic Efekt voices")
	_check(_bounded_tracks(fx), "Mixed flight and burst remain bounded")
	fx._process(0.43)
	_check(fx.pending_count() == 5, "Rocket waits until 1.1 seconds")
	fx._process(0.02)
	_check(delivered.size() == 16 and fx.pending_count() == 0, "Every accepted concurrent token reaches impact")
	_check(fx.bomb_calls == 11, "Rocket impacts each trigger one bomb layer")
	for token in delivered:
		_check(delivered[token] == 1, "Exactly one impact for %s" % token)
	_check(not rocket.sound.playing and _bounded_tracks(fx), "Impact stops whoosh; burst stays bounded")
	fx._process(2.0)
	_check(_visible(fx) == 0 and delivered.size() == 16, "Tails expire without repeated signals")
	_check(fx.bomb_calls == 11, "Tails cannot repeat bomb audio")
	for cycle in range(4):
		for i in range(16):
			_check(fx.launch("reuse-%d-%d" % [cycle, i], kinds[i % 3], 3), "Pool slot reusable")
		fx._process(3.0)
		_check(_visible(fx) == 0 and fx.get_child_count() == 66, "Long delta finishes all tracks without allocations")
	var before := delivered.size()
	fx.launch("cancel-bomb", "pop_balloons", 8)
	fx.launch("cancel-rocket", "pop_all", 1)
	fx.launch("cancel-add", "add_balloons", 80)
	fx.clear()
	_check(fx._bomb_voices.all(func(v): return not v.playing), "Clear stops active bomb layers")
	var bombs_before := fx.bomb_calls
	fx._process(10.0)
	_check(fx.bomb_calls == bombs_before, "Canceled pending impacts cannot trigger bomb audio")
	_check(delivered.size() == before and fx.pending_count() == 0 and _visible(fx) == 0, "Clear cancels every pending token and visual")
	for track in fx._tracks:
		_check(not track.sound.playing, "Clear stops every independent whoosh")
	_test_intensity_and_arrival(fx, cloud, camera)
	_test_spiral_rockets(fx, cloud, camera)
	_test_settling()
	fx.launch("orphan", "pop_all", 1)
	cloud.free()
	fx._process(1.11)
	_check(delivered.get("orphan", 0) == 1, "Cloud removal cannot strand accepted token")
	fx.clear()
	# Caller may synchronously reset the round in the first impact callback.
	var on_impact := func(token: String) -> void:
		if token == "reset-first":
			fx.clear()
	fx.impact.connect(on_impact)
	fx.launch("reset-first", "pop_balloons", 1)
	fx.launch("reset-canceled", "pop_all", 1)
	bombs_before = fx.bomb_calls
	fx._process(1.11)
	_check(delivered.get("reset-first", 0) == 1 and not delivered.has("reset-canceled"), "Reentrant clear cancels same-frame queued impacts")
	_check(fx.bomb_calls == bombs_before + 1 and fx._bomb_voices.all(func(v): return not v.playing), "Reentrant clear stops first bomb and suppresses canceled same-frame bomb")
	for i in range(16):
		_check(fx.launch("all-rockets-%d" % i, "pop_all", 0), "Pop-all ignores logical amount")
	fx._process(1.1)
	_check(_visible(fx) == POP_VISIBLE_LIMIT and fx.pending_count() == 0 and _bounded_tracks(fx), "Sixteen staggered pop tails fit the measured fixed mesh budget")
	fx.clear()
	bombs_before = fx.bomb_calls
	fx.launch("add-only", "add_balloons", 500)
	fx._process(0.65)
	_check(delivered.get("add-only", 0) == 1 and fx.bomb_calls == bombs_before and fx._bomb_voices.all(func(v): return not v.playing), "Add-only impact never plays a bomb")
	fx.clear()
	fx.launch("sides", "add_balloons", 999)
	var sides: Dictionary = fx._tracks[0]
	_check(Array(sides.positions).slice(0,sides.sample).all(func(point): return point.distance_to(sides.center)<0.41) and sides.positions[0].y<sides.center.y, "Every balloon begins at one compact lower origin instead of distant side streams")
	fx.clear()
	fx.set_process(true)
	fx.launch("automatic", "pop_all", 1)
	await create_timer(1.25).timeout
	_check(delivered.get("automatic", 0) == 1 and fx.pending_count() == 0, "Normal scene processing eventually emits accepted impact")
	fx.set_process(false)
	fx.clear()
	fx.launch("exit-bomb", "pop_balloons", 1)
	fx._process(0.65)
	_check(fx._bomb_voices.any(func(v): return v.playing), "Exit test starts an active bomb")
	root.remove_child(fx)
	_check(fx._bomb_voices.all(func(v): return not v.playing) and fx._tracks.all(func(t): return not t.sound.playing), "Tree exit stops bomb and whoosh layers")
	fx.free()
	# Let the audio mixer drain stop commands before the engine exits.
	await create_timer(0.15).timeout
	print("BALLOON_ACTION_FX_CHECK " + JSON.stringify({"passed": failures.is_empty(), "checks": checks, "failures": failures}))
	quit(0 if failures.is_empty() else 1)

func _test_intensity_and_arrival(fx: Node3D, cloud: Node3D, camera: Camera3D) -> void:
	var centers: Array[Vector3] = cloud.centers.duplicate()
	var colors: Array[Color] = cloud.colors.duplicate()
	var previous := 0
	var amounts: Array[int] = []
	for amount in range(1, 201):
		amounts.append(amount)
	amounts.append_array([1000, 1000000, 9223372036854775807])
	for amount in amounts:
		fx.clear()
		fx.launch("density", "add_balloons", amount)
		var track: Dictionary = fx._tracks[0]
		var balloons: int = track.sample
		_check(balloons >= previous and balloons <= mini(amount, 96), "Visible intensity grows monotonically without exceeding amount/cap: %d" % amount)
		_check(track.projectiles.multimesh.instance_count == 96 and track.projectiles.multimesh.mesh == fx._models.add_balloons and _bounded_tracks(fx), "Individual balloon density cannot allocate another node or voice")
		previous = balloons
	_check(previous == 96, "Large additions show exactly ninety-six individual balloons")
	fx.clear()
	for i in range(16):
		fx.launch("dense-%d" % i, "add_balloons", 1000000)
	_check(_visible(fx) == 1536 and _bounded_tracks(fx), "Worst incoming addition: 1536 individual balloons across sixteen fixed tracks")
	fx._process(0.64)
	_check(not delivered.has("dense-0"), "Dense visual arrivals cannot apply gameplay early")
	fx._process(0.01)
	_check(fx.pending_count() == 0 and delivered.get("dense-0", 0) == 1 and delivered.get("dense-15", 0) == 1, "All dense additions emit exactly at 0.65s, independent of sampling")
	fx.clear()
	# Use the actual main.gd overview pose and FOV, transformed with the cloud.
	camera.global_position = cloud.to_global(Vector3(25, 19, 29))
	camera.look_at(cloud.to_global(Vector3(0, 8, -8)))
	fx.launch("camera-arrival", "add_balloons", 1000000)
	var arrival: Dictionary = fx._tracks[0]
	var start: PackedVector3Array = arrival.positions.duplicate()
	var screen_center := camera.unproject_position(cloud.to_global(arrival.center))
	var screen_first := camera.unproject_position(cloud.to_global(start[0]))
	_check(Array(start).slice(0,arrival.sample).all(func(point): return point.distance_to(arrival.center)<0.41) and screen_first.y>screen_center.y, "Actual overview shows one compact origin below the growth center")
	fx._process(0.30)
	var halfway: PackedVector3Array = arrival.positions.duplicate()
	fx._process(0.19)
	_check(arrival.positions[0].distance_to(halfway[0]) > 0.1 and arrival.positions[0].distance_to(start[0]) > 0.3, "The central balloon inflates upward continuously inside its local envelope")
	var early: Vector3 = arrival.positions[0]
	var late: Vector3 = arrival.positions[95]
	fx._process(0.04)
	_check(arrival.positions[0].distance_to(early) < 0.08 and arrival.positions[95].distance_to(late) > 0.1, "Center wave settles while outer wave keeps arriving")
	_check(not delivered.has("camera-arrival") and cloud.centers == centers and cloud.colors == colors, "Visual integration cannot mutate logical cloud or deliver before deadline")
	fx._process(0.12)
	_check(delivered.get("camera-arrival", 0) == 1 and arrival.projectiles.visible, "0.65s gameplay impact retains a short settling overlap")
	var entry: Vector3 = arrival.center
	var previous_radius := 0.0
	for i in range(arrival.sample):
		var offset: Vector3 = arrival.positions[i] - entry
		var radius := Vector2(offset.x,offset.z).length()
		_check(radius < 3.3 and radius + 0.08 >= previous_radius, "Ordered center-out settling stays in a compact envelope: %d" % i)
		previous_radius = radius
	fx._process(0.20)
	_check(not arrival.projectiles.visible, "Settling overlap disappears within 0.2s")
	fx.clear()
	fx.launch("microburst", "pop_balloons", 1000000)
	var pop: Dictionary = fx._tracks[0]
	_check(centers.has(pop.focus) and Array(pop.targets).all(func(point): return point == pop.focus) and pop.colors[0] == colors[centers.find(pop.focus)], "Pop freezes one actual local balloon center and its latex color")
	fx._process(0.64)
	_check(not delivered.has("microburst"), "Pop cannot arrive early")
	fx._process(0.01)
	_check(delivered.get("microburst", 0) == 1 and pop.debris.multimesh.visible_instance_count == 48 and pop.projectiles.visible, "Exact normal deadline starts bounded rubber microbursts and fleeting shells")
	fx._process(0.25)
	_check(not pop.ring.visible and not pop.projectiles.visible and pop.debris.visible, "Air shock and balloon shells vanish promptly; rubber continues to flutter")
	fx._process(1.0)
	_check(_visible(fx) == 0, "All microburst fragments expire on a long frame")
	fx.clear()
	fx.launch("exact-rocket", "pop_all", 1)
	fx._process(1.09)
	_check(not delivered.has("exact-rocket"), "Pop-all cannot arrive early")
	fx._process(0.01)
	_check(delivered.get("exact-rocket", 0) == 1, "Pop-all still emits exactly at 1.1s")
	fx.clear()
	fx.launch("priority-rocket-0", "pop_all", 1)
	fx.launch("priority-rocket-1", "pop_all", 1)
	fx.launch("quiet-add", "add_balloons", 96)
	_check(fx._tracks[0].sound.playing and fx._tracks[1].sound.playing and not fx._tracks[2].sound.playing, "Muted secondary bubbles cannot steal rocket cues or reject addition")
	fx._process(0.65)
	_check(delivered.get("quiet-add", 0) == 1 and _bounded_tracks(fx), "Suppressed sound never suppresses gameplay impact")
	fx.clear()
	fx.launch("negative-delta", "add_balloons", 1)
	fx._process(-10.0)
	_check(fx._tracks[0].age == 0.0 and not delivered.has("negative-delta"), "Negative delta cannot advance accepted action")
	fx.clear()
	var replacement := func(token: String) -> void:
		if token == "replace-now":
			fx.clear()
			fx.launch("replacement", "add_balloons", 1000000)
	fx.impact.connect(replacement)
	fx.launch("replace-now", "pop_balloons", 1)
	fx.launch("replace-cancel", "pop_balloons", 1)
	fx._process(0.65)
	_check(delivered.get("replace-now", 0) == 1 and not delivered.has("replace-cancel") and fx.pending_count() == 1, "Synchronous reset/relaunch cancels old same-frame delivery but preserves replacement")
	fx._process(0.65)
	_check(delivered.get("replacement", 0) == 1 and fx.pending_count() == 0, "Replacement retains its own full deadline and exact-once impact")
	fx.impact.disconnect(replacement)
	fx.clear()
	var effect_bus := AudioServer.get_bus_index(&"Efekt")
	AudioServer.set_bus_name(effect_bus, &"TestMissingEffects")
	fx.launch("no-bus-pop", "pop_balloons", 1000000)
	fx.launch("no-bus-add", "add_balloons", 1000000)
	fx._process(0.65)
	_check(delivered.get("no-bus-pop", 0) == 1 and delivered.get("no-bus-add", 0) == 1 and fx._bomb_voices.all(func(v): return not v.playing) and fx._tracks.all(func(t): return not t.sound.playing), "Missing optional audio bus never strands accepted gameplay impacts")
	AudioServer.set_bus_name(effect_bus, &"Efekt")
	fx.clear()
	_check(cloud.centers == centers and cloud.colors == colors, "Full FX stress leaves cloud geometry and colors unchanged")
	print("ACTION_BOUNDS " + JSON.stringify({"tracks": 16, "nodes": fx.get_child_count(), "add_balloons_per_track": 96, "all_add_balloons": 1536, "gift_rockets_per_track": [6, 12], "pop_sites_per_track": 12, "scraps_per_track": 48, "max_visible_instances": VISIBLE_LIMIT, "max_pop_instances": POP_VISIBLE_LIMIT, "flight_voices": 2, "puff_voices": 2, "normal_seconds": 0.65, "pop_all_seconds": 1.1}))

func _test_settling() -> void:
	var glints := ADD_FX.new()
	root.add_child(glints)
	glints.set_physics_process(false)
	glints.burst([])
	_check(glints.bursts == 0 and glints._mesh.visible_instance_count == 0, "Empty settling request stays silent and idle")
	var points: Array[Vector3] = []
	for i in range(1000):
		points.append(Vector3(i, 0, 0))
	for i in range(4):
		glints.burst(points)
	_check(glints._pieces.size() == 48 and glints.get_child_count() == 1 and glints._mesh.visible_instance_count == 48, "Oversized settling input samples at most eight points / forty-eight bubbles")
	glints._physics_process(0.25)
	_check(glints._pieces.size() == 48, "Settling bubbles remain alive during integration")
	glints.warmup_visual(Vector3.ZERO)
	_check(glints._pieces.size() == 48, "Warmup respects the same fixed live capacity")
	glints._physics_process(1.0)
	_check(glints._pieces.is_empty() and glints._mesh.visible_instance_count == 0, "Long-frame settling finishes instead of leaving stale glints")
	glints.burst(points)
	glints.clear()
	_check(glints._mesh.visible_instance_count == 0, "Round clear removes every settling bubble")
	glints.free()

func _test_spiral_rockets(fx: Node3D, cloud: Node3D, camera: Camera3D) -> void:
	var centers: Array[Vector3] = cloud.centers.duplicate()
	var colors: Array[Color] = cloud.colors.duplicate()
	var camera_pose := camera.global_transform
	var cloud_pose := cloud.global_transform
	cloud.rotation = Vector3(0.1, 0.3, -0.08)
	camera.global_position = cloud.to_global(Vector3(0, 2, 28))
	camera.look_at(cloud.to_global(Vector3(0, 12, 0)))
	for amount in [1, 6, 7, 12, 1000, 1000000, 9223372036854775807]:
		fx.clear()
		fx.launch("rocket-density", "pop_balloons", amount)
		var track: Dictionary = fx._tracks[0]
		_check(track.sample >= 6 and track.sample <= 12 and centers.has(track.focus), "Gift rocket sample remains 6..12 and targets a real balloon: %d" % amount)
		_check(Array(track.targets).all(func(point): return point == track.focus), "All gift rockets share the frozen local focus")
	fx.clear()
	fx.launch("spiral-path", "pop_balloons", 1000000)
	var flight: Dictionary = fx._tracks[0]
	var frozen_focus: Vector3 = flight.focus
	var frozen_starts: PackedVector3Array = flight.starts.duplicate()
	var frozen_origin: Vector3 = flight.origin
	_check(frozen_origin.is_equal_approx(cloud.to_local(camera.global_position)), "Gift presentation origin uses the current camera in cloud-local space")
	for i in range(flight.sample):
		var from_player: Vector3 = flight.starts[i] - frozen_origin
		_check(from_player.dot(flight.front) >= 3.49 and flight.positions[i].is_equal_approx(flight.starts[i]), "Rocket begins behind the player camera plane: %d" % i)
		var side: float = from_player.dot(flight.right)
		_check(side < -1.99 if i % 3 == 0 else side > 1.99 if i % 3 == 1 else absf(side) < 0.001, "Rocket uses left/right/rear incoming lane: %d" % i)
		_check(fx._spiral_point(flight, i, 1.0).is_equal_approx(frozen_focus), "Every helix ends at the actual local balloon point: %d" % i)
	var axis: Vector3 = (frozen_focus - frozen_starts[0]).normalized()
	var across: Vector3 = axis.cross(flight.up).normalized()
	var around := across.cross(axis).normalized()
	var last_angle := 0.0
	var turn := 0.0
	for step in range(1, 25):
		var t := float(step) / 25.0
		var point: Vector3 = fx._spiral_point(flight, 0, t)
		var offset := point - frozen_starts[0].lerp(frozen_focus, t)
		var angle := atan2(offset.dot(around), offset.dot(across))
		if step > 1:
			turn += wrapf(angle - last_angle, -PI, PI)
		last_angle = angle
		_check(absf(offset.dot(axis)) < 0.001 and offset.length() < 1.8 and offset.length() > 0.05, "Helix coils across its travel axis inside a bounded radius")
	_check(turn > TAU and turn < TAU * 1.7, "Gift path visibly completes more than a full helical turn")
	camera.position += Vector3(30, 15, -20)
	camera.rotation += Vector3(0.2, -0.8, 0.1)
	cloud.position += Vector3(4, 7, -2)
	fx._process(0.25)
	_check(flight.focus == frozen_focus and flight.starts == frozen_starts and flight.origin == frozen_origin, "Camera motion and rising house never retarget an accepted local strike")
	_check(fx.impact_position("spiral-path").is_equal_approx(cloud.to_global(frozen_focus)), "Read-only impact API follows cloud motion using the frozen real balloon")
	var observed: Array[Vector3] = []
	var on_strike := func(token: String) -> void:
		if token == "spiral-path":
			observed.append(fx.impact_position(token))
	fx.impact.connect(on_strike)
	fx._process(0.39)
	_check(not delivered.has("spiral-path"), "Local spiral cannot apply quantity before 0.65s")
	fx._process(0.01)
	_check(delivered.get("spiral-path", 0) == 1 and observed.size() == 1 and observed[0].is_equal_approx(cloud.to_global(frozen_focus)), "Caller reads exact frozen world impact point during the unchanged 0.65s callback")
	fx.impact.disconnect(on_strike)
	_check(flight.ring.position.is_equal_approx(frozen_focus), "Soft air flash stays at the strike point instead of the entire cloud center")
	for site in range(flight.burst_sample):
		_check(fx._burst_origin(flight, site).distance_to(frozen_focus) <= 0.751, "Colorful latex microbursts stay within 0.75m of the local strike")
	var flash_colors: PackedColorArray = flight.ring.mesh.surface_get_arrays(0)[Mesh.ARRAY_COLOR]
	var low_alpha := true
	for color in flash_colors:
		low_alpha = low_alpha and color.a <= 0.121
	_check(low_alpha and not flight.ring.mesh is TorusMesh, "Air flash is a feathered low-alpha disk, never an opaque halo")
	fx._process(0.13)
	_check(not flight.ring.visible, "Local air flash disappears within 0.12s")
	fx.clear()
	_check(fx.impact_position("spiral-path") == fx.global_position and fx.impact_position("") == fx.global_position, "Clear retires target references instead of returning the previous round's focus")
	cloud.global_transform = cloud_pose
	camera.global_transform = camera_pose
	_check(cloud.centers == centers and cloud.colors == colors, "Spiral and impact presentation never alter cloud quantity, positions or colors")
	# A caller harness owns configured amounts; visual sample counts never enter it.
	var requested: Dictionary = {}
	var committed: Array[int] = [0]
	var on_quantity := func(token: String) -> void:
		if requested.has(token):
			committed[0] += int(requested[token])
	fx.impact.connect(on_quantity)
	var expected := 0
	for i in range(16):
		var token := "exact-quantity-%d" % i
		var amount := 1 + i * 6137
		requested[token] = amount
		expected += amount
		_check(fx.launch(token, "pop_balloons", amount), "Accept configured quantity independently of rocket sample")
	_check(not fx.launch("quantity-overflow", "pop_balloons", 777), "Seventeenth visual explicitly declines so caller can commit its original quantity")
	# Same fallback contract as the caller: saturation skips presentation only.
	committed[0] += 777
	expected += 777
	fx._process(0.64)
	_check(committed[0] == 777, "Caller fallback does not advance any in-flight configured quantity")
	fx._process(0.01)
	_check(committed[0] == expected and fx.pending_count() == 0 and _bounded_tracks(fx), "All configured quantities commit once despite 6..12 presentation samples and saturation")
	fx._process(2.0)
	_check(committed[0] == expected and _visible(fx) == 0, "Local fragment tails cannot repeat quantities")
	fx.impact.disconnect(on_quantity)
	fx.clear()
	# Long frames free visual slots before callbacks; new launches cannot erase
	# a later accepted event's frozen target before its caller reads the API.
	fx.launch("reuse-origin", "pop_balloons", 1)
	fx.launch("reuse-later", "pop_balloons", 1)
	var expected_point: Vector3 = fx.impact_position("reuse-later")
	var read_points: Array[Vector3] = []
	var reuse_slot := func(token: String) -> void:
		if token == "reuse-origin":
			for i in range(16):
				fx.launch("reentrant-slot-%d" % i, "add_balloons", 96)
		elif token == "reuse-later":
			read_points.append(fx.impact_position(token))
	fx.impact.connect(reuse_slot)
	fx._process(3.0)
	_check(read_points.size() == 1 and read_points[0].is_equal_approx(expected_point) and fx.pending_count() == 16, "Frozen impact API survives all slots being reused by an earlier same-frame callback")
	fx.impact.disconnect(reuse_slot)
	fx.clear()
	# Empty/reset clouds must consult the current compact bounds, not a stale focus.
	cloud.centers.clear()
	cloud.colors.clear()
	var bounds_calls: int = cloud.bounds_calls
	fx.launch("empty-add", "add_balloons", 1000000)
	var empty: Dictionary = fx._tracks[0]
	_check(cloud.bounds_calls == bounds_calls + 1 and empty.center.is_equal_approx(cloud.empty_bounds.get_center()) and empty.extent.length() < 5.0, "Empty addition uses current compact visual_bounds rather than the old dense-cloud anchor")
	fx._process(0.65)
	_check(delivered.get("empty-add", 0) == 1 and empty.positions[0].distance_to(empty.center) < 3.0, "Empty cloud still accepts addition and integrates near its new compact center")
	fx.clear()
	cloud.centers.assign(centers)
	cloud.colors.assign(colors)
	fx._sync_cloud()
