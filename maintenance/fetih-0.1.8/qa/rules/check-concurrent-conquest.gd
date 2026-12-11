extends SceneTree
## Synthetic rules plus normal Main.tscn publisher-entry checks in an isolated
## profile. No real stream/account. --rules-only skips scene dependencies.

const RULES = preload("../../mod/WarRules.gd")
var checks: int = 0
var failures: Array[String] = []


func _initialize() -> void:
	run.call_deferred()


func check(condition: bool, label: String) -> void:
	checks += 1
	if not condition:
		failures.append(label)
		printerr("CONCURRENT_FAILED: ", label)


func gift(owner: String, soldiers: int, receipt: String = "") -> Dictionary:
	return {"eventId": "initial:" + owner if receipt.is_empty() else receipt,
		"participantId": owner, "username": owner, "nickname": "Ordu " + owner,
		"portraitUrl": "", "coinValue": soldiers, "completedCount": 1}


func make_rules(armies: Array, count: int = 20) -> RefCounted:
	var rules: RefCounted = RULES.new(count, false, true)
	rules.set_parallel_battles(true)
	rules.set_soldiers_per_coin(1)
	rules.set_vehicle_power(0, 0, 0)
	rules.set_battle_seconds(2.0)
	for index: int in range(armies.size()):
		var owner: String = str(index + 1)
		check(rules.accept_event(gift(owner, int(armies[index]))).ok, "seed army " + owner)
		check(rules.place_participant(owner, index).ok, "place army " + owner)
	return rules


func assert_pool(rules: RefCounted, label: String) -> void:
	var totals: Dictionary = {}
	var ids: Dictionary = {}
	for battle: Dictionary in rules.active_battles_view():
		check(not ids.has(battle.id), label + " unique battle ID")
		ids[battle.id] = true
		for side: String in ["actor", "target"]:
			var owner: String = str(battle[side + "Id"])
			if not totals.has(owner):
				totals[owner] = {}
			for unit: String in ["soldiers", "tanks", "helicopters", "jets", "factories", "headquarters"]:
				var value: int = int(battle[side + "Units"].get(unit, 0))
				check(value >= 0, label + " nonnegative " + unit)
				totals[owner][unit] = int(totals[owner].get(unit, 0)) + value
	for owner: String in totals:
		var pool: Dictionary = rules.unit_counts(owner)
		for unit: String in totals[owner]:
			check(int(totals[owner][unit]) == int(pool.get(unit, 0)), label + " exactly one pooled " + unit)


func test_parallel_and_gifts() -> void:
	var rules: RefCounted = make_rules([1000, 100, 100, 100])
	check(not rules.request_attack("1", 2).ok, "gifts/placement do not start round")
	rules.start_round()
	for target: int in [2, 3, 4]:
		check(rules.publisher_attack("1", target).ok, "attack-all front starts immediately")
	check(rules.active_battles_view().size() == 3, "three simultaneous fronts")
	check(not rules.request_attack("2", 1).ok and not rules.request_attack("1", 2).ok, "pair cannot be duplicated or reversed")
	assert_pool(rules, "initial split")
	var reinforcement: Dictionary = gift("1", 101, "during-battle")
	reinforcement.bonusTanksPerGift = 5
	reinforcement.bonusHelicoptersPerGift = 3
	reinforcement.bonusJetsPerGift = 2
	check(rules.accept_event(reinforcement).applied, "gift reinforces pooled army during all fronts")
	var before: Dictionary = rules.serialize_state()
	check(not rules.accept_event(reinforcement).applied and rules.serialize_state() == before, "gift replay is entire no-op")
	assert_pool(rules, "reinforced split")
	rules.tick(0.2)
	for front: Dictionary in rules.active_battles_view():
		check(float(front.elapsed) > 0.0, "all fronts advance together")
	var restored: RefCounted = RULES.new(20, false, true)
	check(restored.restore_state(JSON.parse_string(JSON.stringify(rules.serialize_state()))).ok, "shared fronts JSON roundtrip")
	check(restored.tick(4.0) == rules.tick(4.0), "restored concurrent results deterministic")
	check(rules.get_participant("1").troops == 801 and rules.get_participant("1").regions.size() == 4,
		"three fronts debit losses once and transfer land")
	check(rules.tick(10.0).is_empty(), "no double resolution")
	check(not restored.accept_event(reinforcement).applied, "replay blocked after restoration")


func test_independent_pairs() -> void:
	var rules: RefCounted = make_rules([100, 30, 200, 50])
	rules.start_round()
	check(rules.request_attack("1", 2).ok and rules.request_attack("3", 4).ok, "independent pairs start in same frame")
	var resolved: Array = rules.tick(3.0)
	check(resolved.size() == 2 and rules.get_participant("1").troops == 70 and rules.get_participant("3").troops == 150,
		"independent pairs neither block nor spend each other's pools")


func test_partial_defeat_and_contested_capture() -> void:
	var rules: RefCounted = make_rules([100, 1000, 10])
	rules.start_round()
	rules.request_attack("1", 2)
	rules.request_attack("1", 3)
	var resolved: Array = rules.tick(3.0)
	check(resolved.size() == 2 and rules.get_participant("1").troops == 40, "losing one front leaves survivors on another")
	check(rules.get_region_owner(0) == "1" and rules.get_region_owner(2) == "1", "front defeat cannot steal a surviving owner's land")
	check(rules.get_participant("2").troops == 950, "only allocated 50 attack the stronger army")
	var contested: RefCounted = make_rules([500, 100, 500])
	contested.start_round()
	contested.request_attack("1", 2)
	contested.request_attack("3", 2)
	var wins: Array = contested.tick(3.0)
	var transfers: int = 0
	for result: Dictionary in wins:
		transfers += result.transferredRegions.size()
	check(transfers == 1 and contested.get_region_owner(1) == "1", "same target transfers once in battle-ID order")
	check(contested.get_participant("2").troopRegion == -1 and contested.get_participant("2").bonusJets == 0,
		"defeated identity unplaced and mobile units cleared")
	check(contested.accept_event(gift("2", 25, "returning")).applied and contested.get_participant("2").troopRegion == -1,
		"fresh gifts after defeat wait for manual placement")
	check(contested.restore_state(contested.serialize_state()).ok, "partial and contested results remain save compatible")


func test_production_pause_reset_and_cancellation() -> void:
	var rules: RefCounted = make_rules([1000, 100, 100, 100])
	rules.add_headquarters("1", 0)
	rules.start_round()
	for target: int in [2, 3, 4]:
		rules.request_attack("1", target)
	rules.tick(1.0, 0.0)
	check(rules.get_participant("1").troops == 1005, "HQ produces once per owner even at zero battle speed")
	rules.tick(1.0)
	check(rules.get_participant("1").troops == 1010, "HQ not cloned across three moving fronts")
	var ticks: Dictionary = rules.consume_headquarters_ticks()
	check(int(ticks.get(0, 0)) == 2, "HQ production pulses not multiplied by fronts")
	rules.pause_round()
	var paused: Dictionary = rules.serialize_state()
	rules.tick(10.0)
	check(rules.serialize_state() == paused, "pause freezes all fronts and production")
	check(rules.accept_event(gift("1", 10, "pause-gift")).applied, "paused gift keeps previous behavior")
	rules.resume_round()
	var removed: Dictionary = rules.clear_region(0)
	check(removed.cancelledBattles.size() == 3 and rules.active_battles_view().is_empty(), "clearing base cancels every affected front")
	rules.finish_round()
	rules.accept_event(gift("2", 33, "next-round"))
	rules.reset_round(true, true)
	check(rules.round_phase() == "staging" and rules.active_battles_view().is_empty(), "clean reset never auto-starts")
	check(rules.get_participant("2").troops == 33 and rules.get_participant("2").regions.is_empty(), "only next-round credit returns for placed owner")
	check(not rules.accept_event(gift("2", 33, "next-round")).applied, "reset retains replay receipts")
	var missile: RefCounted = make_rules([100, 100, 100])
	missile.start_round()
	missile.request_attack("2", 1)
	missile.request_attack("2", 3)
	var impact: Dictionary = missile.resolve_missile_strike("1", {1: "2"}, 1000)
	check(impact.cancelledBattles.size() == 2 and missile.tick(5.0).is_empty(), "missile defeat cancels all fronts without late resolution")


func test_small_and_large_pools() -> void:
	for soldiers: int in [1, 2, 3, 7, 111, 9007199254740000]:
		var rules: RefCounted = make_rules([soldiers, 10, 20, 30])
		rules.start_round()
		for target: int in [2, 3, 4]:
			rules.request_attack("1", target)
		assert_pool(rules, "pool " + str(soldiers))
		var before: int = soldiers + 60
		rules.tick(4.0)
		var after: int = 0
		for participant: Dictionary in rules.view_state().participants:
			check(int(participant.troops) >= 0, "no negative pool after simultaneous debit")
			after += int(participant.troops)
		check(after <= before, "simultaneous combat cannot create soldiers")
		check(rules.restore_state(rules.serialize_state()).ok, "valid save after very small/large pool")


func test_topology(live_script: GDScript) -> void:
	var old: RefCounted = make_rules([1000, 200, 50], 15)
	old.claim_region("1", 7)
	old.add_headquarters("1", 7)
	old.start_round()
	old.request_attack("1", 2)
	old.tick(0.2)
	var source: Dictionary = {"schemaVersion": 1, "rules": old.serialize_state(),
		"surroundingOrders": {"1": ["2", "3"]}, "battleRoutes": {"1": {"from": 7, "to": 1, "contact": 0}}}
	var original: Dictionary = source.duplicate(true)
	var groups: Array = []
	for region: int in range(15):
		groups.append([region])
		if region in [7, 8, 5, 12, 14]:
			groups.append([region])
	var atlas: Dictionary = {"topologyVersion": 2, "regions": range(20), "legacyRegionGroups": groups}
	var migration: Dictionary = live_script.migrate_saved_topology(source, atlas, "turkiye")
	check(migration.ok and migration.migrated and source == original, "Turkey 15->20 pure migration preserves original")
	if migration.ok:
		var restored: RefCounted = RULES.new(20, false, true)
		check(restored.restore_state(migration.data.rules).ok, "migrated holdings/fronts validate on new map")
		check(restored.get_participant("1").troops == old.get_participant("1").troops
			and restored.get_participant("1").number == 1 and restored.get_participant("1").nickname == "Ordu 1",
			"migration preserves army totals, number and identity")
		check(restored.get_participant("1").regions.size() == 3 and restored.get_participant("1").headquarters.size() == 1,
			"split expands holdings without cloning HQ")
		check(restored.active_battles_view()[0].elapsed == old.active_battles_view()[0].elapsed, "migration preserves battle progress")
		check(live_script.migrate_saved_topology(migration.data, atlas, "turkiye").ok, "topology 2 reload is idempotent")
	var world: RefCounted = RULES.new(34, false, true)
	world.set_soldiers_per_coin(1)
	world.accept_event(gift("same", 123))
	for region: int in range(34):
		world.claim_region("same", region)
	var merged: Array = []
	for region: int in range(16):
		merged.append([region * 2, region * 2 + 1])
	merged.append([32])
	merged.append([33])
	var world_atlas: Dictionary = {"topologyVersion": 2, "regions": range(18), "legacyRegionGroups": merged}
	var world_source: Dictionary = {"schemaVersion": 1, "rules": world.serialize_state()}
	var world_result: Dictionary = live_script.migrate_saved_topology(world_source, world_atlas, "world")
	check(world_result.ok and world_result.data.rules.participants[0].troops == 123
		and world_result.data.rules.participants[0].regions.size() == 18, "unambiguous world 34->18 merge preserves pooled army")
	world.clear_region(1)
	world_source.rules = world.serialize_state()
	check(not live_script.migrate_saved_topology(world_source, world_atlas, "world").ok, "owned/neutral merged region rejected")
	world.accept_event(gift("other", 30))
	world.claim_region("other", 1)
	world_source.rules = world.serialize_state()
	check(not live_script.migrate_saved_topology(world_source, world_atlas, "world").ok, "mixed-owner merged region rejected")
	var unknown: Dictionary = source.merged({"topologyVersion": 9})
	check(not live_script.migrate_saved_topology(unknown, atlas, "turkiye").ok, "unknown saved topology rejected")
	var incomplete: Dictionary = atlas.duplicate(true)
	incomplete.legacyRegionGroups[18] = [13]
	incomplete.legacyRegionGroups[19] = [13]
	check(not live_script.migrate_saved_topology(source, incomplete, "turkiye").ok, "incomplete legacy mapping rejected")


func test_normal_entry() -> void:
	var profile: String = OS.get_environment("TIKMNG_ANIMAL_PROFILE")
	if not profile.get_file().begins_with("concurrent-conquest-"):
		check(false, "scene checks require isolated concurrent-conquest-* profile")
		return
	var scene: Node = load("res://Main.tscn").instantiate()
	root.add_child(scene)
	await process_frame
	await process_frame
	var app: Node = null
	for child: Node in scene.get_children():
		if child.get_script() != null and child.get_script().resource_path.ends_with("LiveWar.gd"):
			app = child
	check(app != null, "normal Main.tscn boot reaches LiveWar")
	if app == null:
		scene.free()
		return
	app.set_process(false)
	app.test_mode = false
	check(app.rules.round_phase() == "staging" and app.battle_views().is_empty(), "normal startup waits on clean board")
	app.rules.set_vehicle_power(0, 0, 0)
	app.rules.set_battle_seconds(2.0)
	for index: int in range(4):
		var owner: String = "publisher_" + str(index)
		check(app.accept_live_event({"type": "chat", "username": owner, "eventId": "ui:" + owner,
			"comment": "katıl"}), "normal gift adapter accepts " + owner)
		if index == 0:
			check(app.grant_publisher_soldiers(owner, 750).ok, "manual army reserve")
		check(app.drop_army(owner, index).ok, "publisher places " + owner)
	check(app.rules.round_phase() == "staging", "ordinary gifts never start a battle")
	check(app.start_surrounding_attack(0, false), "normal Her yere saldır action starts campaign")
	var fronts: Array = app.battle_views()
	check(fronts.size() == 3 and app.rules.round_phase() == "running", "all eligible targets launch in the same publisher action")
	var allocated: int = 0
	for front: Dictionary in fronts:
		allocated += int(front.attackerTroops)
		check(front.has_all(["id", "attackerPower", "defenderPower", "attackerUnits", "defenderUnits",
			"from_region", "to_region", "contact_from", "contact_regions", "target_regions"]), "render field contract")
	check(allocated == app.rules.get_participant("publisher_0").troops, "normal views share one owner army")
	check(app.accept_live_event({"type": "gift", "username": "publisher_0", "eventId": "ui:reinforce",
		"giftCoinValue": 2, "repeatCount": 1}), "battle gift held for approval")
	check(app.rules.get_participant("publisher_0").troops == 1000, "unapproved battle gift not spent")
	app._approve_gifts("publisher_0")
	check(app.rules.get_participant("publisher_0").troops == 1000, "gift approval is disabled")
	check(app.grant_publisher_soldiers("publisher_0", 100).ok, "manual publisher reinforcements")
	check(app.rules.get_participant("publisher_0").troops == 1100, "manual troops join shared pool once")
	app.rules.tick(4.0)
	app._process(0.31)
	check(app.rules.get_participant("publisher_0").regions.size() == 4 and app.battle_views().is_empty(), "normal campaign finishes occupied targets")
	check(app.surrounding_orders.is_empty(), "finished campaign queue clears")
	# Exercise the real loader/writer, leaving the source bytes untouched.
	var saved_path: String = profile.path_join("world-v1.json")
	var saved_bytes: String = FileAccess.get_file_as_string(saved_path)
	var valid_map: Dictionary = app.map_worlds[app.map_id].duplicate(true)
	app.map_worlds[app.map_id].topologyVersion = 9
	app._restore_map_state()
	check(app.topology_save_blocked and not app._save_state(), "unsafe map cannot overwrite its source save")
	check(FileAccess.get_file_as_string(saved_path) == saved_bytes, "blocked writer preserves exact source bytes")
	check(app._archive_topology_before_reset() and not app.topology_save_blocked, "explicit reset can archive and recover an incompatible map")
	var backups: Array = Array(DirAccess.get_files_at(profile)).filter(func(name: String) -> bool: return name.begins_with("world-before-map-016-"))
	check(not backups.is_empty() and FileAccess.get_file_as_string(profile.path_join(backups[-1])) == saved_bytes, "recovery archive retains complete original document")
	app.map_worlds[app.map_id] = valid_map
	app._restore_map_state()
	check(not app.topology_save_blocked, "valid topology restores after blocked attempt")
	app._finish_round()
	check(app.rules.round_phase() == "staging" and app.battle_views().is_empty()
		and app.rules.get_participant("publisher_0").is_empty(), "normal finish stages a clean empty round")
	await process_frame
	await process_frame
	app.victory_scene.dismiss()
	for child in app.victory_scene.get_children():
		if child is AudioStreamPlayer:
			child.stop()
	await create_timer(0.12).timeout
	scene.free()
	await process_frame


func run() -> void:
	test_parallel_and_gifts()
	test_independent_pairs()
	test_partial_defeat_and_contested_capture()
	test_production_pause_reset_and_cancellation()
	test_small_and_large_pools()
	if "--rules-only" not in OS.get_cmdline_user_args():
		var live_script: GDScript = load("res://mod/LiveWar.gd")
		check(live_script != null and live_script.can_instantiate(), "LiveWar compiles for integration")
		if live_script != null and live_script.can_instantiate():
			test_topology(live_script)
			await test_normal_entry()
	if failures.is_empty():
		print("FETIH_CONCURRENT_CONQUEST_OK: ", checks, " checks; Godot ", Engine.get_version_info().string)
		quit(0)
	else:
		printerr("FETIH_CONCURRENT_CONQUEST_FAILED: ", failures.size(), " / ", checks)
		quit(1)
