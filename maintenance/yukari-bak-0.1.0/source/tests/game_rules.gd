extends SceneTree

const Rules = preload("res://mod/flight_state.gd")
const Cloud = preload("res://mod/balloon_cloud.gd")
var checks := 0
var failures: Array[String] = []

func check(value: bool, message: String) -> void:
	checks += 1
	if not value:
		failures.append(message)
		push_error(message)

func _initialize() -> void:
	_run.call_deferred()

func _run() -> void:
	var state = Rules.new()
	check(Rules.INITIAL_BALLOONS == 1000000 and Rules.MAX_BALLOONS == 1000000 and Rules.INITIAL_HEIGHT == 180.0 and Cloud.MAX_VISIBLE == 500000 and Cloud.LAYOUT_CAPACITY == 1000000, "Opening altitude and logical/visual/layout caps match the product contract")
	check(state.height == 180.0 and state.balloons == Rules.INITIAL_BALLOONS and state.target_height() == 180.0, "Opening starts airborne with one million logical balloons")
	state.step(1.0 / 60.0)
	check(state.height == 180.0 and state.vertical_speed == 0.0, "The airborne opening is already at stable equilibrium")
	for n in range(3600):
		state.step(1.0 / 60.0)
	check(absf(state.height - 180.0) < 0.0001 and state.balloons == Rules.INITIAL_BALLOONS, "An idle airborne opening remains stable at 180 metres")
	check(not state.apply_action("unknown", 1, "same"), "Unknown action rejected")
	check(state.apply_action("add_balloons", 100, "same"), "Invalid request does not consume a later valid ID")
	check(not state.apply_action("add_balloons", 100, "same"), "Repeated action ID applied once")
	for n in range(1200):
		state.step(1.0 / 60.0)
	check(absf(state.height - Rules.OPENING_LIFT_HEIGHT) < 0.05 and state.balloons == Rules.MAX_BALLOONS, "Adding above the million-balloon opening stays capped without boosting altitude")
	state.apply_action("pop_balloons", 101)
	check(state.target_height() < Rules.OPENING_LIFT_HEIGHT, "Popping below the opening total immediately lowers the target without a high-altitude dead zone")
	check(state.apply_action("pop_balloons", 1000000), "Large clear count safely clamps")
	for n in range(2400):
		state.step(1.0 / 60.0)
	check(state.height < 0.01 and state.balloons == 0, "House descends and lands without going through the ground")
	check(not state.apply_action("add_balloons", -1), "Negative amounts rejected")
	check(not state.apply_action("add_balloons", 0), "Zero amounts rejected")
	state.apply_action("add_balloons", 1000000)
	state.apply_action("add_balloons", 1000000)
	for n in range(600):
		state.step(0.25)
	check(state.balloons == 1000000 and state.height <= Rules.MAX_HEIGHT and is_finite(state.height), "Maximum balloon stress has finite bounded lift")
	state.apply_action("upgrade_weapon", 999)
	check(state.weapon_tier == Rules.MAX_WEAPON_TIER, "Weapon top tier is bounded")
	state.apply_action("downgrade_weapon", 999)
	check(state.weapon_tier == 0, "Weapon bottom tier is bounded")
	check(Rules.COOLDOWNS[5] < Rules.COOLDOWNS[0] and Rules.PELLETS[3] == 32 and Rules.PELLETS[4] == 64, "Single and dual shotguns emit thirty-two and sixty-four pellets per trigger")
	state.reset_round()
	check(state.height == 180.0 and state.vertical_speed == 0 and state.weapon_tier == 0 and state.balloons == Rules.INITIAL_BALLOONS, "Explicit reset restores the lowest weapon and airborne million")
	check(not state.apply_action("add_balloons", 100, "same"), "Reset cannot replay old LIVE delivery")
	var world := Node3D.new()
	root.add_child(world)
	var cloud := Cloud.new()
	world.add_child(cloud)
	cloud.set_count(256)
	check(cloud.visible_count == 256 and cloud.centers.size() == 256, "Visible balloon count is accurate within the contact-motion range")
	var minimum_spacing := INF
	var all_touch_neighbors := true
	for left in range(cloud.centers.size()):
		var nearest := INF
		for right in range(cloud.centers.size()):
			if left == right:
				continue
			var separation: Vector3 = (cloud.centers[left] - cloud.centers[right]) / Vector3(1, Cloud.ELONGATION, 1)
			var radius_sum: float = Cloud.RADIUS * (cloud._scales[cloud._slots[left]] + cloud._scales[cloud._slots[right]])
			nearest = minf(nearest, separation.length() - radius_sum)
		minimum_spacing = minf(minimum_spacing, nearest)
		if nearest > 0.003:
			all_touch_neighbors = false
	check(minimum_spacing >= 0.0, "Unequally inflated balloon envelopes never intersect")
	check(all_touch_neighbors, "Every balloon has a touching neighbor in the dense bunch")
	var inflation := Array(cloud._scales)
	check(inflation.min() < 0.90 and inflation.max() > 1.10, "Bunch uses visibly different inflation sizes")
	cloud._update_threads()
	check(cloud._ropes.visible_instance_count > 8 and cloud._ropes.visible_instance_count < 128, "Gathered strings represent the underside of the bunch")
	var original_centers: Array[Vector3] = cloud.centers.duplicate()
	var anchor: Vector3 = cloud.to_global(Vector3.ZERO)
	var wind_index := 0
	for index in range(cloud.centers.size()):
		if cloud.centers[index].length_squared() > cloud.centers[wind_index].length_squared():
			wind_index = index
	var original_tip: Vector3 = cloud.to_global(cloud.centers[wind_index])
	var furthest := 0.0
	var smooth_breeze := true
	var moving_hits := true
	var last_rotation: Vector3 = cloud.rotation
	for frame in range(600):
		cloud._physics_process(1.0 / 60.0)
		furthest = maxf(furthest, cloud.to_global(cloud.centers[wind_index]).distance_to(original_tip))
		smooth_breeze = smooth_breeze and cloud.rotation.distance_to(last_rotation) < 0.002
		last_rotation = cloud.rotation
		if frame % 120 == 0:
			var target: Vector3 = cloud.to_global(cloud.centers.back())
			moving_hits = moving_hits and not cloud.raycast_segment(target + Vector3(0, 0, 2), target - Vector3(0, 0, 2), 0.065).is_empty()
	check(furthest > 0.3 and smooth_breeze, "Breeze visibly sways the tethered bunch with no abrupt frame jumps")
	var different_motion := false
	var maximum_offset := 0.0
	var separation_after_wind := INF
	for index in range(cloud.centers.size()):
		var change: Vector3 = cloud.centers[index] - original_centers[index]
		maximum_offset = maxf(maximum_offset, change.length())
		if index > 0 and change.distance_to(cloud.centers[0] - original_centers[0]) > 0.001:
			different_motion = true
		for other in range(index):
			var difference: Vector3 = (cloud.centers[index] - cloud.centers[other]) / Vector3(1, Cloud.ELONGATION, 1)
			var radii: float = Cloud.RADIUS * (cloud._scales[cloud._slots[index]] + cloud._scales[cloud._slots[other]])
			separation_after_wind = minf(separation_after_wind, difference.length() - radii)
	check(different_motion and maximum_offset < 0.2 and cloud.to_global(Vector3.ZERO).is_equal_approx(anchor), "Each balloon has bounded independent spring movement while the roof tether stays fixed")
	check(separation_after_wind >= -0.003, "Neighbour contact constraints prevent visible balloon intersections during wind")
	check(moving_hits, "Visible wind-swept balloon positions remain hittable")
	cloud._breeze_time = TAU * 100.0 - 0.001
	cloud._physics_process(0.0)
	last_rotation = cloud.rotation
	cloud._physics_process(0.002)
	check(cloud.rotation.distance_to(last_rotation) < 0.0002, "Long-session breeze clock wraps continuously")
	for n in range(120):
		var index := (n * 37) % cloud.centers.size()
		var target: Vector3 = cloud.to_global(cloud.centers[index])
		var hit: Dictionary = cloud.raycast_segment(target + Vector3(0, 0, 2), target - Vector3(0, 0, 2), 0.065)
		check(not hit.is_empty(), "Spatial hit query finds a sphere after repeated swap-removal %d" % n)
		if not hit.is_empty():
			check(cloud.pop_index(int(hit.index)), "Balloon can be popped once %d" % n)
	check(cloud.count == 136 and cloud.visible_count == 136, "Pop count and drawn count remain aligned")
	check(cloud.raycast_segment(Vector3(100, 0, 0), Vector3(101, 0, 0)).is_empty(), "Misses do not pop remote balloons")
	check(cloud.raycast_segment(Vector3.ZERO, Vector3.ZERO).is_empty(), "Degenerate projectile segment is safe")
	cloud.set_count(1000000)
	check(cloud.count == 1000000 and cloud.visible_count == Cloud.MAX_VISIBLE, "Million logical balloons have a bounded visual pool")
	check(cloud.centers.size() == Cloud.MAX_VISIBLE, "No million-node physics or visual allocation")
	var recycled_slot: int = cloud._slots[0]
	var retained_point: Vector3 = cloud.centers[0]
	cloud.pop_index(0)
	check(cloud.count == 999998 and cloud.visible_count == 499999 and not cloud._slots.has(recycled_slot), "A weighted hit removes two logical balloons and one visible center without refilling")
	check(cloud.raycast_segment(retained_point, retained_point + Vector3.FORWARD * 0.01, 0.0).is_empty(), "The removed representative cannot remain as a ghost contact")
	cloud.reset_cloud(120)
	check(cloud.count == 120 and cloud.centers.size() == 120, "Reset rebuilds a fresh reference-shaped bunch")
	cloud.reset_cloud(1)
	var single: Vector3 = cloud.centers[0]
	check(cloud.raycast_segment(single + Vector3(0.28, -0.52, 1), single + Vector3(0.28, -0.52, -1), 0.0).is_empty(), "A pellet outside the tapered neck passes through empty air")
	check(not cloud.raycast_segment(single + Vector3(0, 0.50, 2), single + Vector3(0, 0.50, -2), 0.02).is_empty(), "Visible upper ellipsoid surface can be hit")
	check(cloud.raycast_segment(single + Vector3(0.65, 0, 0), single + Vector3(1.2, 0, 0), 0.02).is_empty(), "Pellet traveling away cannot hit a balloon behind it")
	cloud.set_count(0)
	check(cloud.visible_count == 0 and cloud.centers.is_empty(), "Empty bunch is safe")
	world.queue_free()
	await process_frame
	var output := {"passed": failures.is_empty(), "checks": checks, "failures": failures, "syntheticOnly": true}
	print("BALLOON_RULES ", JSON.stringify(output))
	quit(0 if failures.is_empty() else 1)
