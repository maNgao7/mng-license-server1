extends SceneTree

const Military := preload("../mod/MilitaryLayer.gd")
const Fronts := preload("../mod/BattleFront.gd")
const Atlas := preload("../mod/TurkiyeMap.gd")
const OWNERS := ["west", "east", "north", "south"]
const COLORS := [Color.ROYAL_BLUE, Color.CRIMSON, Color.FOREST_GREEN, Color.GOLD]

class Board extends Control:
	var app: Control = self
	var regions: Array[Dictionary] = []
	var neighbors := {}
	var owners := {}
	var troops := {}
	var survivors := {}
	var battles: Array[Dictionary] = []
	var battle_speed := 1.0

	func is_paused() -> bool:
		return false

	func battle_speed_multiplier() -> float:
		return battle_speed

	func region_owner(id: int) -> String:
		return owners.get(id, "")

	func player_color(owner: String) -> Color:
		return COLORS[OWNERS.find(owner)]

	func player_view(owner: String) -> Dictionary:
		return {"troops": troops[owner], "regions": owners.keys().filter(func(id: int) -> bool: return owners[id] == owner)}

	func unit_counts(owner: String) -> Dictionary:
		return {"soldiers": troops[owner], "tanks": 3, "helicopters": 2, "jets": 1}

	func combat_unit_counts(owner: String) -> Dictionary:
		var units := unit_counts(owner)
		units.soldiers = survivors.get(owner, units.soldiers)
		return units

	func battle_views() -> Array[Dictionary]:
		return battles

	func battle_fronts() -> Array[Dictionary]:
		return visual_battle_fronts().filter(func(front: Dictionary) -> bool: return front.primary)

	func visual_battle_fronts() -> Array[Dictionary]:
		return Fronts.build(self)

	func world_point(point: Vector2) -> Vector3:
		return Vector3((point.x / 1920.0 - 0.5) * 26.0, 0.0, (point.y / 1080.0 - 0.5) * 16.0)

	func land_point(point: Vector3) -> Vector2:
		return Vector2((point.x / 26.0 + 0.5) * 1920.0, (point.z / 16.0 + 0.5) * 1080.0)

var _checks := 0
var _failures := 0


func _initialize() -> void:
	_run.call_deferred()


func _run() -> void:
	var board := Board.new()
	root.add_child(board)
	var atlas: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://assets/maps/turkiye.json"))
	for data: Dictionary in atlas.regions:
		var polygon := Atlas.points(data.polygon)
		var bounds := Rect2(polygon[0], Vector2.ZERO)
		for point in polygon:
			bounds = bounds.expand(point)
		var id := board.regions.size()
		board.regions.append({"id": id, "polygon": polygon, "bounds": bounds, "center": Atlas.point(data.center)})
		board.neighbors[id] = data.neighbors
	var layer := Military.new()
	board.add_child(layer)
	layer.configure(board)
	layer.set_process(false)
	var batch: MultiMesh = layer._infantry_reserves
	_check(batch.mesh == layer._models[&"Soldier"].get_node("Infantry").mesh, "reserve batch uses the authored soldier mesh")
	_check(batch.instance_count == 180, "one fixed-capacity batch holds all additional infantry")
	board.owners = {0: "west", 2: "east", 1: "east", 3: "east"}
	board.troops = {"west": 1, "east": 50}
	layer._sync_units()
	_check(batch.visible_instance_count == 0 and _soldiers(layer, "west") == 1 and _soldiers(layer, "east") == 1,
		"one-soldier and starter armies keep their original representation")
	var vehicles := _vehicle_posts(layer)
	var before := layer._battle_clock
	board.battle_speed = 3.0
	layer._process(0.1)
	_check(is_equal_approx(layer._battle_clock - before, 0.3), "infantry movement and firing share the 3× combat clock")
	board.battle_speed = 1.0
	board.troops = {"west": 50000, "east": 2700}
	layer._sync_units()
	var idle_count := batch.visible_instance_count
	_check(idle_count >= 95 and idle_count <= 126, "large idle armies visibly increase density")
	_check(_vehicle_posts(layer) == vehicles, "more infantry preserves vehicle allocations, models and idle posts")
	_check_positions(board, batch)
	if DisplayServer.get_name() != "headless":
		var idle := batch.buffer
		layer._sync_units()
		_check(batch.buffer == idle, "idle formations hold their slots between synchronizations")

	board.owners.merge({7: "north", 14: "south", 6: "south", 13: "south"})
	board.troops.merge({"north": 50000, "south": 50000})
	board.battles = [_battle("adjacent", "west", "east", 0, 2, false), _battle("distant", "north", "south", 7, 14, true)]
	layer._sync_units()
	_check(board.visual_battle_fronts().size() == 6 and layer.battle_formations.size() == 2,
		"adjacent and distant battles keep one model formation per battle while visual fronts span six holdings")
	_check(batch.visible_instance_count == batch.instance_count, "multiple dense fronts share the global cap")
	var distributed := _check_positions(board, batch)
	if DisplayServer.get_name() != "headless":
		_check(distributed.size() == board.owners.size(), "reserves cover the primary, secondary and home holdings")
		_check(distributed.get(0, 0) > distributed.get(1, 0) + distributed.get(2, 0) + distributed.get(3, 0),
			"larger combat armies get more slots when the global cap is saturated")
	var combat_count := batch.visible_instance_count
	_check_mobilization(board, layer)
	board.survivors = {"west": 4200, "east": 0, "north": 50000, "south": 600}
	layer._sync_units()
	_check(_soldiers(layer, "east") == 0 and batch.visible_instance_count < combat_count,
		"projected losses shrink the reserves and zero survivors leave no standing infantry")
	_check(batch.visible_instance_count >= 110, "combat survivors at high strength still field dense formations")
	_check_positions(board, batch)

	board.battles.remove_at(0)
	board.troops.west = 4200
	board.troops.east = 0
	for id in [1, 2, 3]:
		board.owners[id] = "west"
	layer._sync_units()
	_check(layer.battle_formations.size() == 1 and not layer.battle_formations.has("adjacent"),
		"one victory dismisses only the resolved battle")
	_check(_soldiers(layer, "west") == 18 and batch.visible_instance_count >= 110,
		"victory keeps dense infantry using the winner's persisted survivor count")
	distributed = _check_positions(board, batch)
	if DisplayServer.get_name() != "headless":
		_check(distributed.get(1, 0) > 0 and distributed.get(2, 0) > 0 and distributed.get(3, 0) > 0,
			"victorious troops occupy newly owned land immediately")
	board.battles.clear()
	board.owners.clear()
	layer._sync_units()
	_check(batch.visible_instance_count == 0 and layer._active.is_empty() and layer._infantry_orders.is_empty()
		and layer._infantry_flashes.visible_instance_count == 0 and layer._infantry_tracers.visible_instance_count == 0,
		"a clean round clears all soldiers and their fire")
	board.free()
	await _capture_game_camera()
	print("INFANTRY_DENSITY: %d checks, %d failures (large idle reserves: %d, capped combat reserves: %d)"
		% [_checks, _failures, idle_count, combat_count])
	quit(int(_failures > 0))


func _check_mobilization(board: Board, layer: Military) -> void:
	var batch: MultiMesh = layer._infantry_reserves
	var rendered := DisplayServer.get_name() != "headless"
	for battle in board.battles:
		battle.elapsed = 0.0
	layer._process(1.0 / 60.0)
	var core := {}
	var reserve_starts := {}
	var orders := {}
	for order: Dictionary in layer._infantry_orders:
		orders[order.instance] = order
		if rendered:
			reserve_starts[order.instance] = batch.get_instance_transform(order.instance).origin
	for key in layer._active:
		var entry: Dictionary = layer._active[key]
		if entry.kind == &"Soldier":
			core[key] = entry.node.position
	_check(orders.size() == batch.visible_instance_count and not core.is_empty(),
		"every visible reserve has an active order in the two battles")
	var core_land := true
	var reserve_land := true
	var waits_for_combat := true
	var facing := true
	for step in range(1, 61):
		for battle in board.battles:
			battle.elapsed = 4.99 * float(step) / 60.0
		layer._process(1.0 / 60.0)
		for key in core:
			var entry: Dictionary = layer._active[key]
			core_land = core_land and _on_own_land(board, entry.pose, entry.node.position, entry.owner)
			waits_for_combat = waits_for_combat and not entry.has("shot_at")
		waits_for_combat = waits_for_combat and layer._infantry_flashes.visible_instance_count == 0
		if rendered:
			for slot in orders:
				var order: Dictionary = orders[slot]
				var pose := batch.get_instance_transform(slot)
				var owner: String = board.owners[order.region]
				reserve_land = reserve_land and _on_own_land(board, order, pose.origin, owner)
				var aim: Vector3 = order.facing
				facing = facing and pose.basis.z.dot(aim) > 0.94
	_check(waits_for_combat, "all rifle effects wait for the combat window")
	_check(core_land, "core infantry advance on their own land on both routes")
	var core_moved := true
	for key in core:
		var entry: Dictionary = layer._active[key]
		var movement: Vector3 = (entry.node.position - core[key]).slide(Vector3.UP)
		core_moved = core_moved and movement.length() > 0.025 and entry.node.basis.z.dot(entry.pose.facing) > 0.94
	_check(core_moved, "every core model marches and faces the enemy, including troops on secondary holdings")
	if rendered:
		var reserves_moved := true
		for slot in orders:
			var movement: Vector3 = (batch.get_instance_transform(slot).origin - reserve_starts[slot]).slide(Vector3.UP)
			reserves_moved = reserves_moved and movement.length() > 0.025
		_check(reserve_land and facing and reserves_moved, "each batched soldier marches on its own land and aims across the front")

	for battle in board.battles:
		battle.elapsed = 12.0
	var flashed := {}
	var saw_tracers := false
	for _frame in 150:
		layer._process(1.0 / 60.0)
		saw_tracers = saw_tracers or layer._infantry_tracers.visible_instance_count > 0
		if not rendered:
			continue
		var muzzles := {}
		for slot in orders:
			var tip := batch.get_instance_transform(slot) * layer._infantry_muzzle
			muzzles[Vector3i((tip * 2000.0).round())] = slot
		for index in layer._infantry_flashes.visible_instance_count:
			var tip := layer._infantry_flashes.get_instance_transform(index).origin
			var key := Vector3i((tip * 2000.0).round())
			if muzzles.has(key):
				flashed[muzzles[key]] = true
	var core_fired := true
	for key in core:
		core_fired = core_fired and layer._active[key].has("shot_at")
	_check(core_fired and saw_tracers, "all core models fire and the batch emits independent tracers")
	if rendered:
		_check(flashed.size() == orders.size(), "every additional soldier fires from its authored muzzle")


func _on_own_land(board: Board, order: Dictionary, at: Vector3, owner: String) -> bool:
	var region: Dictionary = board.regions[order.region]
	return board.owners[order.region] == owner and Geometry2D.is_point_in_polygon(board.land_point(at), region.polygon)


func _battle(id: String, attacker: String, defender: String, source: int, target: int, distant: bool) -> Dictionary:
	return {"id": id, "attacker": attacker, "defender": defender, "from_region": source, "contact_from": source,
		"to_region": target, "airborne": distant, "deployment": 5.0, "duration": 30.0, "elapsed": 12.0,
		"progress": 0.4, "control": 0.37}


func _soldiers(layer: Military, owner: String) -> int:
	return layer._active.values().filter(func(entry: Dictionary) -> bool: return entry.owner == owner and entry.kind == &"Soldier").size()


func _vehicle_posts(layer: Military) -> Dictionary:
	var vehicles := {}
	for key in layer._active:
		var entry: Dictionary = layer._active[key]
		if entry.kind != &"Soldier":
			vehicles[key] = [entry.node, entry.pose.region, entry.pose.get("target", Vector3.ZERO)]
	return vehicles


func _check_positions(board: Board, batch: MultiMesh) -> Dictionary:
	var counts := {}
	# The dummy renderer has no MultiMesh transform or color storage.
	if DisplayServer.get_name() == "headless":
		return counts
	var positions := {}
	var on_land := true
	var correct_colors := true
	for index in batch.visible_instance_count:
		var point := board.land_point(batch.get_instance_transform(index).origin)
		positions[Vector2i(point.round())] = true
		var placed := false
		for id: int in board.owners:
			if not Geometry2D.is_point_in_polygon(point, board.regions[id].polygon):
				continue
			placed = true
			counts[id] = int(counts.get(id, 0)) + 1
			var expected := Color.WHITE.lerp(board.player_color(board.owners[id]), 0.52).darkened(0.13)
			var actual := batch.get_instance_color(index)
			var error := Vector3(actual.r - expected.r, actual.g - expected.g, actual.b - expected.b)
			correct_colors = correct_colors and error.abs().length() < 0.01
			break
		on_land = on_land and placed
	_check(on_land, "all reserves are inside owned regions")
	_check(correct_colors, "batch colors agree with current land ownership")
	_check(positions.size() == batch.visible_instance_count, "reserves have unique posts")
	return counts


func _capture_game_camera() -> void:
	var folder := ""
	for arg in OS.get_cmdline_user_args():
		if arg.begins_with("--capture="):
			folder = arg.trim_prefix("--capture=")
	if folder.is_empty():
		return
	var profile := OS.get_environment("TIKMNG_ANIMAL_PROFILE")
	if DisplayServer.get_name() == "headless" or not profile.get_file().begins_with("infantry-preview-") \
			or "--self-test" not in OS.get_cmdline_user_args():
		_check(false, "camera capture requires GL, --self-test and an isolated infantry-preview-* profile")
		return
	DirAccess.make_dir_recursive_absolute(folder)
	await _capture_battle(folder, 2, "land")
	await _capture_battle(folder, 14, "distant")


func _capture_battle(folder: String, target: int, label: String) -> void:
	var app: Node = load("res://mod/LiveWar.gd").new()
	app.mod_root = "res://mod"
	root.add_child(app)
	app.set_process(false)
	await process_frame
	var board: Control = app.canvas
	board.set_process(false)
	var layer: Military = board.military
	layer.set_process(false)
	for id in ["west", "east"]:
		var credit: Dictionary = app.rules.accept_event({"eventId": "camera-" + id, "participantId": id,
			"username": id, "completedCount": 1, "coinValue": 350 if id == "west" else 145})
		_check(credit.ok, "camera fixture receives a synthetic troop grant")
	_check(app.drop_army("west", 0).ok and app.drop_army("east", target).ok, "camera fixture armies are placed")
	app._process(0.0)
	board._process(0.0)
	layer._sync_units()
	layer._process(0.01)
	_check(layer._infantry_reserves.visible_instance_count > 0, "real board shows reserves before attack")
	var zoom_center: Vector2 = board.regions[0].center.lerp(board.regions[target].center, 0.36 if target == 2 else 0.0)
	board.pan_world = board.world_point(zoom_center)
	board.zoom_factor = 2.85
	board.set_view_tilt(57.0)
	await _capture_frame(folder, label + "-idle")
	if not app.start_region_attack(0, target):
		_check(false, "real board starts the requested attack")
		app.free()
		return
	board._process(0.0)
	var fronts: Array = board.battle_fronts()
	_check(fronts.size() == 1 and fronts[0].airborne == (target == 14), "camera uses the requested route")
	for _frame in 24:
		_step_camera_battle(app, board, layer)
	await _capture_frame(folder, label + "-advance")
	for _frame in 90:
		_step_camera_battle(app, board, layer)
	var firing := false
	for _frame in 90:
		_step_camera_battle(app, board, layer)
		if layer._infantry_flashes.visible_instance_count >= 3 and layer._infantry_tracers.visible_instance_count >= 3:
			firing = true
			break
	_check(firing, "real board renders batched volleys")
	await _capture_frame(folder, label + "-fire")
	board.reset_view()
	await _capture_frame(folder, label + "-overview")
	for _frame in 25:
		app._process(2.0)
		if app.battle_views().is_empty():
			break
	board._process(0.0)
	layer._process(0.01)
	_check(app.battle_views().is_empty() and layer._infantry_orders.is_empty()
		and layer._infantry_flashes.visible_instance_count == 0, "resolved battle returns to garrison density")
	app.free()
	await process_frame


func _step_camera_battle(app: Node, board: Control, layer: Military) -> void:
	app._process(1.0 / 60.0)
	board._process(1.0 / 60.0)
	layer._process(1.0 / 60.0)


func _capture_frame(folder: String, label: String) -> void:
	for _frame in 3:
		await RenderingServer.frame_post_draw
	var frame := root.get_texture().get_image()
	_check(frame != null and frame.save_png(folder.path_join(label + ".png")) == OK, "capture " + label)


func _check(condition: bool, label: String) -> void:
	_checks += 1
	if not condition:
		_failures += 1
		push_error(label)
