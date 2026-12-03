extends SceneTree

const Military := preload("../mod/MilitaryLayer.gd")
const Fronts := preload("../mod/BattleFront.gd")
const Atlas := preload("../mod/TurkiyeMap.gd")
const Perspective := preload("../mod/PerspectiveMap.gd")
const ARMIES := ["west", "east"]
const STEP := 1.0 / 60.0

class Armies extends Node:
	var owners := {}
	var counts := {}
	var survivors := {}
	var battle := {}

	func is_paused() -> bool:
		return false

	func region_owner(id: int) -> String:
		return owners.get(id, "")

	func unit_counts(owner: String) -> Dictionary:
		return counts[owner]

	func combat_unit_counts(owner: String) -> Dictionary:
		return survivors.get(owner, counts[owner])

	func player_color(owner: String) -> Color:
		return Color.ROYAL_BLUE if owner == "west" else Color.CRIMSON

	func player_view(owner: String) -> Dictionary:
		return {"regions": owners.keys().filter(func(id: int) -> bool: return owners[id] == owner),
			"troops": counts[owner].soldiers}

	func battle_views() -> Array:
		return [] if battle.is_empty() else [battle]

class SpeedArmies extends Armies:
	var speed := 2.0

	func battle_speed_multiplier() -> float:
		return speed

class Board extends Control:
	var app: Armies
	var regions: Array[Dictionary] = []
	var neighbors := {}

	func battle_fronts() -> Array:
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
	_check_distant_mixed()
	_check_ground_only_and_adjacent_air()
	_check_regional_assault()
	print("MIXED_BATTLE_VISUALS: %d checks, %d failures" % [_checks, _failures])
	quit(0 if _failures == 0 else 1)


func _make_board(app: Armies, end: int) -> Board:
	var board := Board.new()
	board.app = app
	board.add_child(app)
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
	app.owners = {0: "west", end: "east"}
	return board


func _battle(end: int, distant: bool) -> Dictionary:
	return {"id": "mixed", "attacker": "west", "defender": "east", "from_region": 0,
		"contact_from": 0, "to_region": end, "airborne": distant, "air_unit": "",
		"deployment": 5.0, "duration": 30.0, "elapsed": 1.0, "progress": 1.0 / 30.0,
		"attackerPower": 6000, "defenderPower": 4000, "control": 0.0}


func _add_layer(board: Board) -> Military:
	var layer := Military.new()
	board.add_child(layer)
	layer.configure(board)
	layer.set_process(false)
	return layer


func _check_distant_mixed() -> void:
	var app := SpeedArmies.new()
	var board := _make_board(app, 14)
	app.counts = {"west": {"soldiers": 4200, "tanks": 8, "helicopters": 3, "jets": 2},
		"east": {"soldiers": 2700, "tanks": 5, "helicopters": 2, "jets": 1}}
	app.battle = _battle(14, true)
	app.battle.air_unit = "jet"
	var layer := _add_layer(board)
	layer._process(STEP)
	var launch := _formation_ground(layer, board, 14)
	for owner in ARMIES:
		_check(launch[owner][&"Tank"] >= 2 and launch[owner][&"Soldier"] >= 3, "both armies stage in groups on their own land")
	for field in ["helicopters", "jets"]:
		_check(layer.battle_formations.mixed[field].size() >= 2, "earned aircraft on both sides mobilize alongside ground forces")
	for entry: Dictionary in layer._active.values():
		_check(not entry.has("shot_at"), "approaching units wait for the combat window")

	app.battle.elapsed = 12.0
	app.battle.progress = 0.4
	app.battle.control = 0.37
	var fired := {}
	for _frame in 330:
		layer._process(STEP)
		for entry: Dictionary in layer._active.values():
			if entry.has("shot_at"):
				fired[[entry.owner, entry.kind]] = true
	for owner in ARMIES:
		for kind in [&"Tank", &"Soldier", &"Helicopter", &"Jet"]:
			_check(fired.has([owner, kind]), "distant %s %s fires" % [owner, kind])
	_formation_ground(layer, board, 14)

	app.battle.elapsed = 27.0
	app.battle.progress = 0.9
	app.battle.control = -0.64
	app.survivors = {"west": {"soldiers": 420, "tanks": 1, "helicopters": 0, "jets": 0},
		"east": {"soldiers": 350, "tanks": 2, "helicopters": 1, "jets": 0}}
	layer._sync_units()
	layer._process(STEP)
	var late := _formation_ground(layer, board, 14)
	for owner in ARMIES:
		_check(late[owner][&"Tank"] > 0 and late[owner][&"Tank"] < launch[owner][&"Tank"], "late tank formation shrinks")
		_check(late[owner][&"Soldier"] >= 3 and late[owner][&"Soldier"] < launch[owner][&"Soldier"],
			"late infantry remains grouped after losses")
	var falls := {}
	_check(layer._dying.size() <= Military.CASUALTY_LIMIT, "casualties respect their visual budget")
	for entry: Dictionary in layer._dying:
		if entry.kind in [&"Helicopter", &"Jet"]:
			falls[entry.kind] = entry
	var elapsed := layer.clock
	var battle_elapsed := layer._battle_clock
	layer._process(0.12)
	_check(is_equal_approx(layer.clock - elapsed, 0.12) and is_equal_approx(layer._battle_clock - battle_elapsed, 0.24),
		"2x advances only the battle clock")
	for kind in [&"Helicopter", &"Jet"]:
		var entry: Dictionary = falls.get(kind, {})
		_check(not entry.is_empty() and entry.node.position.y < entry.loss_position.y, "lost %s falls" % kind)
	_check(layer.battle_formations.mixed.helicopters.size() == 1 and layer.battle_formations.mixed.jets.is_empty(),
		"the surviving formation matches real aircraft inventory")

	app.speed = 50.0
	battle_elapsed = layer._battle_clock
	layer._process(0.06)
	_check(is_equal_approx(layer._battle_clock - battle_elapsed, 0.18), "speed is bounded at 3x")
	app.owners.clear()
	app.battle.clear()
	layer._sync_units()
	_check(layer.battle_formations.is_empty() and layer._active.is_empty() and layer._dying.is_empty(), "reset clears models and effects")
	board.free()


func _check_ground_only_and_adjacent_air() -> void:
	var app := Armies.new()
	var board := _make_board(app, 14)
	app.counts = {"west": {"soldiers": 500, "tanks": 2}, "east": {"soldiers": 600, "tanks": 3}}
	app.battle = _battle(14, true)
	var layer := _add_layer(board)
	layer._process(STEP)
	_check(is_equal_approx(layer.clock, layer._battle_clock), "controllers without the speed API use 1x")
	_formation_ground(layer, board, 14)
	_check(layer.battle_formations.mixed.helicopters.is_empty() and layer.battle_formations.mixed.jets.is_empty(),
		"ground-only distant battle creates no aircraft")
	board.free()

	app = Armies.new()
	board = _make_board(app, 2)
	app.counts = {"west": {"soldiers": 1500, "tanks": 3, "helicopters": 1, "jets": 1},
		"east": {"soldiers": 1700, "tanks": 3, "helicopters": 1, "jets": 1}}
	app.battle = _battle(2, false)
	app.battle.elapsed = 11.0
	layer = _add_layer(board)
	var fired := {}
	for _frame in 420:
		layer._process(STEP)
		for entry: Dictionary in layer._active.values():
			if entry.has("shot_at"):
				fired[[entry.owner, entry.kind]] = true
	for owner in ARMIES:
		for kind in [&"Tank", &"Soldier", &"Helicopter", &"Jet"]:
			_check(fired.has([owner, kind]), "adjacent %s %s fires" % [owner, kind])
	board.free()


func _check_regional_assault() -> void:
	var app := Armies.new()
	var board := _make_board(app, 14)
	app.counts = {"west": {"soldiers": 3200, "tanks": 5, "helicopters": 2, "jets": 3},
		"east": {"soldiers": 2700, "tanks": 4, "helicopters": 2, "jets": 2}}
	app.battle = _battle(14, true)
	app.battle.elapsed = 17.0
	app.battle.progress = 17.0 / 30.0
	app.battle.control = 0.51
	var layer := _add_layer(board)
	layer._process(STEP)
	var single_counts := _visible_inventory(layer)

	for id in range(1, 15):
		app.owners[id] = "east"
	app.battle.target_regions = [14, 9, 2, 2, -1, 15, 0, 1, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13]
	var fronts := board.visual_battle_fronts()
	var camera_map := Perspective.new()
	camera_map.add_child(camera_map.world)
	camera_map.cached_fronts = fronts
	_check(camera_map.battle_fronts().size() == 1 and camera_map.visual_battle_fronts().size() == 14,
		"one native battle and one visual assault for every valid enemy holding")
	_check(camera_map.battle_fronts()[0].id == "mixed", "native effects keep the original battle identity")
	camera_map.free()
	var ids := {}
	for front: Dictionary in fronts:
		var assault: Dictionary = front.assault
		var id: int = assault.region
		_check(front.battle_id == "mixed" and front.elapsed == app.battle.elapsed and front.progress == app.battle.progress,
			"regional fronts share the rule clock and battle progress")
		_check(not ids.has(id) and front.id == ("mixed" if id == 14 else "mixed:%d" % id), "stable front ID for each holding")
		ids[id] = front.id
		_check(not assault.points.is_empty(), "each attacked holding has impact positions")
		for point: Vector2 in assault.points:
			_check(Geometry2D.is_point_in_polygon(point, board.regions[id].polygon), "regional impact is on the attacked land")

	layer._sync_units()
	layer._process(STEP)
	_check(_visible_inventory(layer) == single_counts and layer.battle_formations.size() == 1,
		"extra fronts stay within the original armies' model counts")
	var strikes := {}
	for entry: Dictionary in layer._active.values():
		if entry.owner != "west" or entry.kind != &"Jet":
			continue
		for region_id: int in ids:
			if Geometry2D.is_point_in_polygon(board.land_point(entry.pose.impact), board.regions[region_id].polygon):
				strikes[region_id] = true
	_check(strikes.size() == 3, "the same three attack jets strike three different holdings")
	var smoke: MultiMesh = layer.battle_smoke.batch.multimesh
	_check(smoke.visible_instance_count >= 13 and smoke.visible_instance_count <= smoke.instance_count,
		"secondary assault smoke renders beyond the native emitter limit within its pool")
	app.battle.control = -0.45
	app.battle.target_regions.reverse()
	for front: Dictionary in board.visual_battle_fronts():
		_check(front.id == ids[front.assault.region], "a reversal or reordered holdings keeps each effect ID")
	layer._process(STEP)
	_check(smoke.visible_instance_count >= 14 and smoke.visible_instance_count <= smoke.instance_count,
		"the original target still has an assault effect during the counterattack")
	_check(app.owners.size() == 15 and app.battle_views().size() == 1, "visuals leave ownership and the single battle intact")
	board.free()


func _visible_inventory(layer: Military) -> Dictionary:
	var counts := {"west": {}, "east": {}}
	for entry: Dictionary in layer._active.values():
		var owner: Dictionary = counts[entry.owner]
		owner[entry.kind] = int(owner.get(entry.kind, 0)) + 1
	return counts


func _formation_ground(layer: Military, board: Board, end: int) -> Dictionary:
	var counts := {"west": {&"Tank": 0, &"Soldier": 0}, "east": {&"Tank": 0, &"Soldier": 0}}
	for entry: Dictionary in layer._active.values():
		if entry.kind not in [&"Tank", &"Soldier"]:
			continue
		var id := 0 if entry.owner == "west" else end
		var opposite := end if entry.owner == "west" else 0
		_check(entry.pose.mode == &"distant_support" and entry.node.visible, "ground model holds a visible combat post")
		_check(Geometry2D.is_point_in_polygon(board.land_point(entry.node.position), board.regions[id].polygon),
			"distant ground model stays inside its own land")
		_check(Geometry2D.is_point_in_polygon(board.land_point(entry.pose.impact), board.regions[opposite].polygon),
			"distant impact reaches opposing land")
		counts[entry.owner][entry.kind] += 1
	return counts


func _check(condition: bool, label: String) -> void:
	_checks += 1
	if not condition:
		_failures += 1
		push_error(label)
