extends SceneTree
## Narrow synthetic module regression; no main scene, bridge, GPU or user saves.
const Picker = preload("res://mod/gift_picker.gd")
const Helpers = preload("res://mod/octopus_helpers.gd")
const Preferences = preload("res://mod/game_preferences.gd")
const SettingsPanel = preload("res://mod/settings_panel.gd")
const PelletPool = preload("res://mod/pellet_pool.gd")
const Rules = preload("res://mod/flight_state.gd")

class TargetCloud extends Node3D:
	# One analytical fixture target. Projectiles and contact handling are real.
	var centers: Array[Vector3] = [Vector3(-12, 14, -2)]
	var count: int:
		get:
			return centers.size()
	var visible_count: int:
		get:
			return centers.size()
	func raycast_segment(start: Vector3, end: Vector3, radius: float) -> Dictionary:
		if centers.is_empty():
			return {}
		var center: Vector3 = to_global(centers[0])
		var closest: Vector3 = Geometry3D.get_closest_point_to_segment(center, start, end)
		if closest.distance_to(center) > 0.56 + radius:
			return {}
		return {"index": 0, "center": center, "point": closest, "color": Color.ORANGE}
	func pop_index(index: int) -> bool:
		if index != 0 or centers.is_empty():
			return false
		centers.clear()
		return true

var checks: Array[Dictionary] = []
var changes: Array[Dictionary] = []
var selections: Array[Dictionary] = []
var contacts: int = 0

func _initialize() -> void:
	_run.call_deferred()

func _check(ok: bool, label: String) -> void:
	checks.append({"name": label, "passed": ok})
	if not ok:
		push_error(label)

func _run() -> void:
	if DisplayServer.get_name() != "headless":
		quit(2)
		return
	create_timer(25.0).timeout.connect(func(): quit(2))
	await _test_preferences()
	_test_catalog()
	_test_lifetimes()
	await _test_pellets()
	await process_frame
	var passed: bool = checks.all(func(check: Dictionary): return check.passed)
	print("BALLOON_CATALOG_HELPERS ", JSON.stringify({"passed": passed, "checks": checks, "syntheticOnly": true, "realLiveTested": false}))
	quit(0 if passed else 1)

func _test_preferences() -> void:
	_check(Preferences.DEFAULTS.helper_duration == 30, "Helper preference defaults to thirty seconds")
	for invalid: Variant in [null, {}, "30", true, INF, NAN]:
		_check(Preferences.normalize({"helper_duration": invalid}).helper_duration == 30, "Invalid helper duration uses the safe default: %s" % str(invalid))
	_check(Preferences.normalize({"helper_duration": -1}).helper_duration == 5 and Preferences.normalize({"helper_duration": 301}).helper_duration == 300, "Helper duration is bounded to five through three hundred seconds")
	var values: Dictionary = Preferences.normalize({"helper_duration": 61, "win_target": 27, "shot_volume": 42.0, "effect_volume": 63.0, "quality": "low", "window_mode": "window", "window_maximized": true})
	var before: Dictionary = values.duplicate(true)
	values.helper_duration = 92
	values = Preferences.normalize(values)
	before.helper_duration = 92
	_check(values == before, "Normalizing helper duration preserves every other known preference")
	values.shot_volume = 12
	values.win_target = 9
	_check(Preferences.normalize(values).helper_duration == 92, "Sound and WIN changes preserve the helper duration")
	var panel: Control = SettingsPanel.new()
	root.add_child(panel)
	panel.preference_changed.connect(func(key: String, value: Variant): changes.append({"key": key, "value": value}))
	panel.load_values(values)
	_check(changes.is_empty() and panel.helper_duration.value == 92, "Loading settings restores duration without emitting or overwriting preferences")
	_check(panel.helper_duration.min_value == 5 and panel.helper_duration.max_value == 300 and panel.helper_duration.step == 1 and panel.helper_duration.suffix == "sn", "Duration control uses independent whole seconds with explicit limits")
	panel.helper_duration.value = 120
	_check(changes == [{"key": "helper_duration", "value": 120}], "Editing duration emits only its own preference key")
	_check(panel.win_target.value == 9 and panel.shot_slider.value == 12 and panel.effect_slider.value == 63, "Duration edit preserves WIN and both audio controls")
	panel.win_target.value = 10
	panel.shot_slider.value = 55
	_check(panel.helper_duration.value == 120, "WIN and sound edits leave the duration control unchanged")
	panel.show()
	await process_frame
	await process_frame
	var card: Control = panel.get_child(1).get_child(0)
	_check(card.size.y <= panel.size.y and card.size.x <= panel.size.x, "Settings fit the compact viewport: card %s, viewport %s" % [card.size, panel.size])
	# JSON round-trip checks normalization only; main owns atomic schema-3 storage.
	var envelope: Dictionary = {"schemaVersion": 3, "username": "fixture-only", "rules": [{"giftId": "fixture-only", "action": "summon_helper", "amount": 2}], "interactions": {"like": {"enabled": false}}, "preferences": values}
	var restored: Dictionary = JSON.parse_string(JSON.stringify(envelope))
	restored.preferences = Preferences.normalize(restored.preferences)
	_check(restored.rules.size() == 1 and restored.rules[0].giftId == envelope.rules[0].giftId and restored.rules[0].action == "summon_helper" and int(restored.rules[0].amount) == 2 and restored.interactions == envelope.interactions and restored.username == envelope.username and restored.preferences.helper_duration == 92, "Schema-3 JSON round-trip retains selections beside normalized preferences")
	root.remove_child(panel)
	panel.queue_free()

func _test_catalog() -> void:
	var raw: Array = JSON.parse_string(FileAccess.get_file_as_string("res://mod/art/gifts.json"))
	var original: Array = raw.duplicate(true)
	var grouped: Array = Picker.deduplicate_catalog(raw)
	_check(raw == original, "Catalog grouping does not mutate production rows")
	_check(raw.size() == 905 and grouped.size() == 870, "Actual catalog collapses thirty exact visual groups into 870 cards")
	var ids: Dictionary = {}
	var alias_groups: int = 0
	var sorted: bool = true
	var unique_ids: bool = true
	for index in range(grouped.size()):
		var gift: Dictionary = grouped[index]
		var aliases: Array[String] = Picker.alias_ids(gift)
		if aliases.size() > 1:
			alias_groups += 1
		for id: String in aliases:
			unique_ids = unique_ids and not ids.has(id)
			ids[id] = gift.id
		if index > 0:
			var previous: Dictionary = grouped[index - 1]
			sorted = sorted and (int(previous.coins) < int(gift.coins) or (int(previous.coins) == int(gift.coins) and Picker.normalize(previous.name) <= Picker.normalize(gift.name)))
	_check(ids.size() == 905 and alias_groups == 30, "All 905 real IDs survive with thirty explicit alias groups")
	_check(unique_ids, "Every real gift ID belongs to exactly one alias group")
	_check(ids.get("10716") == ids.get("7832") and ids.get("12495") == ids.get("10300") and ids.get("5486") == ids.get("7264"), "Actual kiss, butterfly and bear variants retain their routeable IDs")
	_check(ids.get("6890") != ids.get("15231") and ids.get("5660") != ids.get("5924"), "Same name and coins with different pictures remain separate real gifts")
	_check(sorted, "Cards sort by coins and normalized gift name")
	_check(Picker.deduplicate_catalog(grouped) == grouped, "Grouping an already grouped catalog preserves canonical IDs and aliases")
	var sample: Dictionary = raw[0].duplicate(true)
	var duplicate: Dictionary = sample.duplicate(true)
	duplicate.id = "fixture-different-price"
	duplicate.coins = int(sample.coins) + 1
	_check(Picker.deduplicate_catalog([sample, sample.duplicate(true), duplicate]).size() == 2, "Identical IDs deduplicate while different coin values remain separate")
	_check(Picker.deduplicate_catalog([{"id": "fixture-a", "name": "Missing", "coins": 1}, {"id": "fixture-b", "name": "Missing", "coins": 1}]).size() == 2, "Missing pictures never provide evidence to merge different IDs")
	var picker: Control = Picker.new()
	picker.catalog = raw
	root.add_child(picker)
	picker.selected.connect(func(gift: Dictionary): selections.append(gift))
	picker.open_for("Yerel fixture")
	_check(selections.is_empty() and picker.catalog.size() == 870, "Opening the normal picker groups cards without selecting or assigning a gift")
	picker._filter("10716")
	_check(picker._matches.size() == 1 and picker._grid.get_child_count() == 1, "Searching a noncanonical ID finds its visible card")
	var button: Button = picker._grid.get_child(0)
	_check(button.tooltip_text.contains("10716") and button.tooltip_text.contains("7832"), "Card tooltip exposes every real ID in its alias group")
	button.pressed.emit()
	_check(selections.size() == 1 and "10716" in Picker.alias_ids(selections[0]) and not picker.visible, "Explicit card selection emits the full alias group")
	_check(Picker.icon_for(selections[0]) != null, "Grouped card retains its existing packaged image")
	picker.open_for("Yerel fixture")
	picker._filter("opucuk atmak")
	_check(picker._matches.size() == 1, "Turkish accent-insensitive name search still finds the grouped gift")
	root.remove_child(picker)
	picker.queue_free()

func _test_lifetimes() -> void:
	var helpers: Node3D = Helpers.new()
	var house: Node3D = Node3D.new()
	root.add_child(house)
	helpers.house = house
	root.add_child(helpers)
	helpers.set_physics_process(false)
	helpers.enabled = false
	_check(helpers.duration_seconds == 30.0 and helpers.active_count() == 0, "Helpers start empty with a thirty-second duration")
	var rules: RefCounted = Rules.new()
	rules.apply_action("summon_helper", 1, "fixture-helper-first")
	_check(helpers.summon({"username": "fixture-a"}) == 1, "Normal summon creates a helper")
	var first: Dictionary = helpers.actors[0]
	_check(first.root.is_visible_in_tree(), "Fire-disabled helper remains visible")
	helpers._physics_process(12.0)
	_check(helpers.active_count() == 1 and is_equal_approx(float(first.deadline) - helpers._clock, 18.0), "TTL advances by full elapsed time without cloud or pellets and with firing disabled")
	if rules.apply_action("summon_helper", 1, "fixture-helper-first"):
		helpers.summon({"username": "fixture-a"})
	_check(float(first.deadline) == 30.0, "Existing delivery gate prevents a repeated event from refreshing helper TTL")
	_check(helpers.summon({"username": "FIXTURE-A", "nickname": "Renewed"}) == 1 and helpers.active_count() == 1 and helpers.actors[0].root == first.root, "A new summon from the same sender refreshes its existing actor")
	_check(is_equal_approx(float(first.deadline), 42.0) and first.label.text == "Renewed", "Refresh starts a fresh duration and updates only the sender identity")
	helpers._physics_process(18.1)
	_check(helpers.active_count() == 1, "Refreshed helper survives its original expiry")
	helpers._physics_process(11.9)
	_check(helpers.active_count() == 0 and first.root.get_parent() == null, "Refreshed helper expires at its new deadline and detaches immediately")
	helpers.clear()
	rules.reset_round()
	_check(not rules.apply_action("summon_helper", 1, "fixture-helper-first"), "Expiry and round reset cannot authorize a delivered helper event again")
	helpers.summon({"username": "fixture-a"})
	helpers._physics_process(10.0)
	helpers.summon({"username": "fixture-b"})
	helpers._physics_process(10.0)
	helpers.summon({"username": "fixture-c"})
	var b: Dictionary = helpers.actors[1]
	var c: Dictionary = helpers.actors[2]
	_check(helpers.active_count() == 3 and helpers.summon({"username": "fixture-overflow"}) == 0, "Three active helpers block additional senders without replacing existing actors")
	helpers._physics_process(10.01)
	_check(helpers.active_count() == 2 and helpers.actors[0].root == b.root and helpers.actors[1].root == c.root, "Expiry removes only its own helper and preserves surviving roots")
	_check(helpers.summon({"username": "fixture-d"}) == 1 and helpers.actors[2].slot == 0 and b.slot == 1 and c.slot == 2, "Summon reclaims the vacant station without overlapping surviving slots")
	var c_deadline: float = c.deadline
	helpers.summon({"username": "fixture-b"})
	_check(is_equal_approx(float(b.deadline), helpers._clock + 30.0) and float(c.deadline) == c_deadline, "Refresh at capacity only extends the matching sender deadline")
	house.position.y = 90.0
	helpers._physics_process(0.1)
	_check(b.root.position.y > 20.0 and b.root.is_visible_in_tree(), "Disabled helpers still follow the house while their lifetime runs")
	helpers._physics_process(20.0)
	_check(helpers.active_count() == 2 and c.root.get_parent() == null, "Later expiry preserves helpers summoned or refreshed after it")
	_check(helpers.summon({"username": "fixture-e"}) == 1 and helpers.actors[2].slot == 2, "A second reclaimed slot stays unique after array indices shift")
	var before_clock: float = helpers._clock
	for invalid: float in [NAN, INF, -1.0, 0.0]:
		helpers._physics_process(invalid)
	_check(helpers._clock == before_clock and helpers.active_count() == 3, "Invalid elapsed time cannot corrupt deadlines or delete actors")
	helpers.clear()
	_check(helpers.active_count() == 0 and helpers.get_child_count() == 0 and helpers._clock == 0.0, "Round cleanup detaches all actors and clears lifetime state")
	helpers.duration_seconds = 5.0
	helpers.enabled = true
	helpers.summon({"username": "fixture-short"}, 3)
	_check(helpers.active_count() == 3 and helpers.actors.all(func(actor: Dictionary): return float(actor.deadline) == 5.0), "Adjusted duration applies to every newly summoned helper")
	helpers._physics_process(5.0)
	_check(helpers.active_count() == 0 and helpers.get_child_count() == 0, "Expiry works with firing enabled but unavailable dependencies")
	root.remove_child(helpers)
	helpers.queue_free()
	root.remove_child(house)
	house.queue_free()

func _test_pellets() -> void:
	var world: Node3D = Node3D.new()
	root.add_child(world)
	var cloud: TargetCloud = TargetCloud.new()
	world.add_child(cloud)
	var pellets: Node3D = PelletPool.new()
	pellets.cloud = cloud
	world.add_child(pellets)
	pellets.set_physics_process(false)
	pellets.balloon_hit.connect(func(_point: Vector3, _color: Color, removed: int): contacts += removed)
	var helpers: Node3D = Helpers.new()
	helpers.cloud = cloud
	helpers.pellets = pellets
	helpers.duration_seconds = 5.0
	world.add_child(helpers)
	helpers.set_physics_process(false)
	await physics_frame
	await physics_frame
	helpers.summon({"username": "fixture-projectile"})
	for step in range(20):
		helpers._physics_process(0.05)
		if helpers.shots_fired > 0:
			break
	_check(helpers.shots_fired > 0 and pellets.active_count() > 0 and contacts == 0 and cloud.centers.size() == 1, "Helpers launch real pooled pellets without applying instant damage")
	var in_flight: int = pellets.active_count()
	helpers._physics_process(5.0)
	_check(helpers.active_count() == 0 and pellets.active_count() == in_flight, "Expiring a helper leaves its already launched projectiles intact")
	for step in range(60):
		pellets._physics_process(0.01)
	_check(contacts == 1 and cloud.centers.is_empty(), "Real pellet contact delivers damage after its originating helper has expired")
	helpers.summon({"username": "fixture-empty-cloud"})
	helpers._physics_process(4.9)
	_check(helpers.active_count() == 1 and helpers.actors[0].root.is_visible_in_tree(), "Helper remains visible while waiting in an empty cloud")
	helpers._physics_process(0.11)
	_check(helpers.active_count() == 0, "An empty cloud cannot freeze helper expiry")
	pellets.clear()
	for index in range(PelletPool.LIMIT + 44):
		pellets.fire(Vector3.ZERO, Vector3.FORWARD, 2)
	_check(pellets.active_count() == PelletPool.LIMIT, "Helpers retain the existing bounded shared projectile pool")
	pellets.clear()
	helpers.clear()
	root.remove_child(world)
	world.queue_free()
