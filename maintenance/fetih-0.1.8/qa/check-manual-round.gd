extends SceneTree

var failures := 0
func _initialize() -> void:
	run.call_deferred()
func check(ok: bool, label: String) -> void:
	if not ok:
		failures += 1
		printerr("MANUAL_ROUND_FAIL: " + label)
func run() -> void:
	if "--self-test" not in OS.get_cmdline_user_args():
		quit(1)
		return
	var app: Node = load("res://mod/LiveWar.gd").new()
	app.mod_root = "res://mod"
	root.add_child(app)
	app.set_process(false)
	for who in ["one", "two", "waiting"]:
		app.accept_live_event({"type": "chat", "eventId": "join-" + who,
			"username": who, "nickname": who, "comment": "katıl"})
	check(app.rules.round_phase() == "staging", "free participation does not start combat")
	check(app.grant_publisher_soldiers("one", 750).ok, "manual reserve adds troops")
	check(app.drop_army("one", 0).ok and app.drop_army("two", 1).ok, "publisher places both armies")
	var region_center: Vector2 = app.canvas.project_map_point(app.canvas.regions[0].center)
	check(app.canvas._can_drop_data(region_center, {"tikmng_soldiers": 50}), "owned region accepts manual troop drag")
	app.canvas._drop_data(region_center, {"tikmng_soldiers": 50})
	check(app.rules.get_participant("one").troops == 1050, "map drop grants exact amount")
	check(not app.canvas._can_drop_data(region_center, {"tikmng_soldiers": 50, "giftId": "5655"}), "mixed gift/drag payload rejected")
	app.test_mode = false
	check(app._save_state(), "save manual troops")
	var filename: String = app.profile_dir.path_join("world-v1.json")
	var saved: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(filename))
	var map_save: Dictionary = saved.mapWorlds[app.map_id]
	map_save.giftReserve = {"legacy": {"grant": {"eventId": "legacy", "participantId": "one", "username": "one",
		"coinValue": 1000, "completedCount": 1000}, "action": "missile", "amount": 5000, "rate": 50}}
	map_save.unknownGifts = {"old-unknown": {"type": "gift", "username": "gift_only"}}
	map_save.pendingMissiles = {"one": 999}
	map_save.pendingSurrounding = {"one": true}
	for player: Dictionary in map_save.rules.participants:
		if player.id == "waiting":
			player.headquartersRequested = true
	check(app._write_json(filename, saved), "write isolated old-version fixture")
	app._read_state()
	check(app.gift_reserve.is_empty() and app.unknown_gifts.is_empty(), "old pending gifts do not return")
	check(app.pending_missiles.is_empty() and app.pending_surrounding.is_empty(), "old gift attacks do not resume")
	check(app.rules.get_participant("one").troops == 1050, "old gifts do not alter existing army")
	check(not app.rules.get_participant("waiting").headquartersRequested, "old deferred gift HQ cannot build on placement")
	check(app._switch_map("world"), "world map opens")
	check(app.rules.view_state().participants.is_empty(), "other map starts clean")
	check(app._switch_map("turkiye"), "Turkey map returns")
	check(app.rules.get_participant("one").troops == 1050, "manual army survives map switch")
	check(app.start_region_attack(0, 1), "manual publisher action starts combat")
	check(app.rules.round_phase() == "running", "combat running")
	check(app.rules.pause_round().ok and app.rules.resume_round().ok, "pause and resume unchanged")
	app.rules.tick(200.0)
	app._refresh()
	app._finish_round()
	check(app.rules.round_phase() == "staging", "finish creates new staging round")
	check(app.region_owner(0).is_empty() and app.region_owner(1).is_empty(), "new round has clean map")
	check(app.rules.get_participant("waiting").get("troops") == 250, "unplaced participant preserved")
	app.victory_scene.dismiss()
	app.queue_free()
	await process_frame
	if failures == 0:
		print("FETIH_MANUAL_ROUND_OK")
	quit(0 if failures == 0 else 1)
