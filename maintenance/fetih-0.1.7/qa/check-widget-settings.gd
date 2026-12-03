extends SceneTree
const Rules = preload("res://mod/WarRules.gd")
var failures := 0
var app: Node

func _initialize() -> void:
	run.call_deferred()

func check(ok: bool, message: String) -> void:
	if not ok:
		failures += 1
		printerr("WIDGET_SETTINGS_FAIL: ", message)

func factory_event(id: String, count := 1) -> Dictionary:
	return {"participantId": "qa_factory", "eventId": id, "coinValue": 0,
		"completedCount": count, "bonusFactoriesPerGift": 1}

func run() -> void:
	var profile := OS.get_environment("TIKMNG_ANIMAL_PROFILE")
	if not profile.get_file().begins_with("widgets-017-") or "--self-test" not in OS.get_cmdline_user_args():
		quit(1)
		return
	app = load("res://mod/LiveWar.gd").new()
	app.mod_root = "res://mod"
	root.add_child(app)
	app.set_process(false)
	app.test_mode = false
	await process_frame
	app.settings.giftActions["5660"] = {"unit": "factory", "count": 1}
	for number in range(1, 4):
		var event := {"type": "gift", "username": "factory_viewer", "eventId": "approved-factory-" + str(number),
			"giftId": "5660", "giftCoinValue": 1, "repeatCount": 1}
		check(app.accept_live_event(event), "normal factory gift waits for approval")
		app._approve_gifts("factory_viewer")
		check(app.rules.unit_counts("factory_viewer").factories == number, "approved factories stack on the sender")
		if number == 1:
			app.rules.start_round()
		var troops := int(app.rules.unit_counts("factory_viewer").soldiers)
		app.rules.tick(1.0)
		check(app.rules.unit_counts("factory_viewer").soldiers - troops == number * 5, "normal gift path stacks production")
		check(app.accept_live_event(event), "replayed factory receipt acknowledged")
		app._approve_gifts("factory_viewer")
		check(app.rules.unit_counts("factory_viewer").factories == number, "replayed factory grants nothing twice")
	var army := Rules.new(app.canvas.regions.size(), false, true)
	for number in range(1, 4):
		check(army.accept_event(factory_event("factory-" + str(number))).applied, "factory gift applied")
		var before := int(army.unit_counts("qa_factory").soldiers)
		if number == 1:
			army.start_round()
		army.tick(1.0)
		check(army.unit_counts("qa_factory").factories == number, "factory count stacks")
		check(army.unit_counts("qa_factory").soldiers - before == number * 5, "each factory adds five soldiers per real second")
	check(army.accept_event(factory_event("factory-3")).duplicate, "replayed gift cannot add another factory")
	var clone := Rules.new(app.canvas.regions.size(), false, true)
	check(clone.restore_state(JSON.parse_string(JSON.stringify(army.serialize_state()))).ok, "factory count survives save")
	var previous := int(clone.unit_counts("qa_factory").soldiers)
	clone.tick(1.0)
	check(clone.unit_counts("qa_factory").soldiers - previous == 15, "restored three factories keep rate")
	clone.pause_round()
	clone.tick(20.0)
	check(clone.unit_counts("qa_factory").soldiers - previous == 15, "paused factory produces nothing")
	app.country_leaders = {"qa_winner": {"uniqueId": "qa_winner", "displayName": "Deneme", "wins": 8}}
	app.rules = army
	app._refresh()
	check(app._save_state(), "fixture state saved")
	var state_file := profile.path_join("world-v1.json")
	var saved: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(state_file))
	app._settings_dialog()
	var slider: HSlider = app.dialog.find_child("VehicleVolume", true, false)
	check(slider != null, "volume slider exists")
	slider.value = 35
	var rotor := AudioServer.get_bus_index(&"TikMnG Rotor")
	var jets := AudioServer.get_bus_index(&"TikMnG Jets")
	var combat := AudioServer.get_bus_index(&"TikMnG Combat")
	check(is_equal_approx(db_to_linear(AudioServer.get_bus_volume_db(rotor)), 0.35), "rotor gain follows slider")
	check(is_equal_approx(AudioServer.get_bus_volume_db(rotor), AudioServer.get_bus_volume_db(jets)), "jet volume follows slider")
	check(is_equal_approx(AudioServer.get_bus_volume_db(rotor), AudioServer.get_bus_volume_db(combat)), "tank volume follows slider")
	slider.value = 0
	check(AudioServer.is_bus_mute(rotor) and AudioServer.is_bus_mute(jets), "zero mutes vehicles")
	slider.value = 35
	var save_button: Button
	for node: Node in app.dialog.find_children("*", "Button", true, false):
		if node.text == "Ayarları kaydet":
			save_button = node
	check(save_button != null, "settings save button")
	save_button.pressed.emit()
	app.settings.vehicleVolume = 100
	app._read_settings()
	app._apply_vehicle_volume()
	check(app.settings.vehicleVolume == 35 and not AudioServer.is_bus_mute(rotor), "saved volume reloads and unmutes")
	app._settings_dialog()
	var reset: Button = app.dialog.find_child("ResetWinnerWidget", true, false)
	check(reset != null, "widget reset is in settings")
	reset.pressed.emit()
	var confirm: ConfirmationDialog
	for child: Node in app.dialog.get_children():
		if child is ConfirmationDialog and child.title == "Kazananlar widget’ını sıfırla":
			confirm = child
	check(confirm != null, "reset requires explicit confirmation")
	confirm.canceled.emit()
	await process_frame
	check(app.country_leaders.size() == 1, "cancel preserves winner")
	var block := state_file + ".tmp"
	check(DirAccess.make_dir_absolute(block) == OK, "blocked write fixture")
	check(not app._reset_winner_widget() and app.country_leaders.size() == 1, "failed write preserves in-memory winner")
	check(DirAccess.remove_absolute(block) == OK, "remove owned blocker")
	saved = JSON.parse_string(FileAccess.get_file_as_string(state_file))
	reset.pressed.emit()
	for child: Node in app.dialog.get_children():
		if child is ConfirmationDialog and child.title == "Kazananlar widget’ını sıfırla":
			confirm = child
	confirm.confirmed.emit()
	await process_frame
	var cleared: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(state_file))
	check(cleared.countryLeaders.is_empty() and app.country_leaders.is_empty(), "winner reset saved")
	saved.countryLeaders = {}
	check(saved == cleared, "reset preserves every other saved world field")
	check(app._save_state(), "normal checkpoint after reset succeeds")
	app._read_state()
	check(app.country_leaders.is_empty(), "winner reset survives normal checkpoint and reload")
	app._settings_dialog()
	var scroll: ScrollContainer = app.dialog.find_child("SettingsContent", true, false)
	await process_frame
	await process_frame
	scroll.scroll_vertical = 450
	await process_frame
	await RenderingServer.frame_post_draw
	get_root().get_texture().get_image().save_png(profile.path_join("settings-widgets.png"))
	app.dialog.hide()
	app.queue_free()
	await process_frame
	print("FETIH_WIDGET_SETTINGS_OK: failures=", failures)
	quit(1 if failures else 0)
