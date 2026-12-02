extends SceneTree
## Narrow headless regression through the real scene and ESC/B controls.
## Isolated files and 64 balloons; no bridge polling, GPU or real LIVE session.

const Preferences = preload("res://mod/game_preferences.gd")
const Interactions = preload("res://mod/interaction_settings.gd")
const Download = preload("res://mod/gift_image_download.gd")
const EXPECTED_PREFERENCES := {"shot_volume": 67.0, "effect_volume": 54.0, "quality": "high", "window_mode": "window", "window_maximized": false, "win_target": 10, "helper_duration": 30}
const EXPECTED_RULES := [
	{"giftId": "5655", "action": "add_balloons", "amount": 10000},
	{"giftId": "5658", "action": "add_balloons", "amount": 50000},
	{"giftId": "5269", "action": "pop_balloons", "amount": 10000},
	{"giftId": "17473", "action": "pop_balloons", "amount": 50000},
	{"giftId": "6427", "action": "add_balloons", "amount": 250000},
	{"giftId": "6104", "action": "pop_balloons", "amount": 250000},
	{"giftId": "5282", "action": "upgrade_weapon", "amount": 1},
	{"giftId": "8913", "action": "downgrade_weapon", "amount": 1},
	{"giftId": "6820", "action": "restart_round", "amount": 1},
	{"giftId": "7168", "action": "grant_win", "amount": 1},
	{"giftId": "7934", "action": "summon_helper", "amount": 1},
]
const EXPECTED_INTERACTIONS := {"like": {"enabled": true, "threshold": 100, "action": "add_balloons", "amount": 1000}, "follow": {"enabled": true, "action": "add_balloons", "amount": 1000}}

var checks: Array[Dictionary] = []
var _prefix: String
var _game

func _initialize() -> void:
	_run.call_deferred()

func _check(ok: bool, label: String) -> void:
	checks.append({"name": label, "passed": ok})
	if not ok:
		push_error(label)

func _write(path: String, value: Variant) -> void:
	var file := FileAccess.open(path, FileAccess.WRITE)
	file.store_string(JSON.stringify(value))
	file.close()

func _read(path: String) -> Dictionary:
	return JSON.parse_string(FileAccess.get_file_as_string(path))

func _json_value(value: Variant) -> Variant:
	# JSON numbers are floats; compare nested containers with the same representation.
	return JSON.parse_string(JSON.stringify(value))

func _round_snapshot() -> Array:
	return [_game.get_instance_id(), _game.state.get_instance_id(), _game._ws.get_instance_id(),
		_game._ws.get_ready_state(), _game._requested_live, _game.player.get_instance_id(),
		_game.house.get_instance_id(), _game.state.balloons, _game.cloud.count, _game.cloud.visible_count,
		_game.state.height, _game.state.vertical_speed, _game.state.weapon_tier, _game.state.weapon_progress,
		_game.state.revision, _game.state._seen.duplicate(), _game.home.phase, _game.home.elapsed,
		_game.home.route, _game._forced_win, _game._deferred_actions.duplicate(true),
		_game._deferred_ids.duplicate(), _game._pending_animations.duplicate(true),
		_game._animation_ids.duplicate(), _game.helpers.active_count(), _game.pellets._positions.duplicate()]

func _key(code: Key) -> void:
	for pressed: bool in [true, false]:
		var event := InputEventKey.new()
		event.keycode = code
		event.physical_keycode = code
		event.pressed = pressed
		Input.parse_input_event(event)
		Input.flush_buffered_events()
		await process_frame

func _run() -> void:
	if DisplayServer.get_name() != "headless":
		quit(2)
		return
	create_timer(30.0).timeout.connect(func(): quit(2))
	_prefix = "user://install-win-qa-%d-%d" % [OS.get_process_id(), Time.get_ticks_usec()]
	_test_loader()
	_game = load("res://mod/main.tscn").instantiate()
	_game._settings_file = _prefix + "-settings.json"
	_game._wins_file = _prefix + "-wins.json"
	_game._socket_retry = 1000000.0
	_game.state.balloons = 64
	root.add_child(_game)
	current_scene = _game
	_game.set_process(false)
	_game.set_physics_process(false)
	_game.cloud.set_physics_process(false)
	_game.player.set_process(false)
	_game.helpers.set_process(false)
	_game.helpers.set_physics_process(false)
	_game.pellets.set_process(false)
	_game.pellets.set_physics_process(false)
	_check(_game._name_input.text.is_empty() and _game._requested_live.is_empty() and _game._wins == 0, "New install has no account, auto-connect or distributed WIN total")
	_check(_game._gift_selects.size() == 11 and _game._interactions_panel.values() == EXPECTED_INTERACTIONS and _game._preferences == EXPECTED_PREFERENCES, "Actual game controls load all eleven rules and the saved install preferences/interactions")
	_check(not FileAccess.file_exists(_game._settings_file) and not FileAccess.file_exists(_game._wins_file), "Startup reads defaults without creating or overwriting player files")
	await _key(KEY_ESCAPE)
	_check(_game._settings_panel.visible, "Real ESC opens the WIN settings")
	await _test_wins()
	await _key(KEY_ESCAPE)
	await _key(KEY_B)
	_check(_game._panel.visible, "Real B opens the gift panel")
	_test_download()
	_game._preferences_timer.stop()
	for suffix in ["-loader.json", "-settings.json", "-settings.json.tmp", "-wins.json", "-wins.json.tmp", "-image.png", "-image.png.tmp"]:
		var path: String = _prefix + suffix
		if FileAccess.file_exists(path):
			_check(DirAccess.remove_absolute(ProjectSettings.globalize_path(path)) == OK, "Remove isolated fixture " + suffix)
	var result := {"passed": checks.all(func(check: Dictionary): return check.passed), "checks": checks, "syntheticOnly": true, "gpuTested": false, "liveTested": false}
	print("BALLOON_INSTALL_WIN ", JSON.stringify(result))
	await _game._quit_cleanly(0 if result.passed else 1)

func _test_loader() -> void:
	var loader = load("res://mod/main.gd").new()
	loader._settings_file = _prefix + "-loader.json"
	var defaults := _read(loader.INSTALL_DEFAULTS_FILE)
	_check(defaults.size() == 3 and defaults.has_all(["preferences", "rules", "interactions"]), "Shipped preset has only preferences, rules and interactions; no identity/account/WIN record")
	_check(defaults == _json_value({"preferences": EXPECTED_PREFERENCES, "rules": EXPECTED_RULES, "interactions": EXPECTED_INTERACTIONS}), "Shipped preset exactly matches the approved saved gameplay values")
	loader._load_settings()
	_check(loader._settings == defaults and loader._wins == 0 and not FileAccess.file_exists(loader._settings_file), "Missing save loads the preset in memory only")
	for schema in [1, 2, 3]:
		var existing := {"schemaVersion": schema, "username": "qa_existing_only", "rules": [], "preferences": {"shot_volume": 12, "win_target": 15}, "interactions": Interactions.DEFAULTS.duplicate(true)}
		_write(loader._settings_file, existing)
		var before := FileAccess.get_sha256(loader._settings_file)
		loader._load_settings()
		_check(loader._settings == _json_value(existing) and loader._preferences.shot_volume == 12 and loader._preferences.win_target == 15 and loader._interaction_values == Interactions.DEFAULTS, "Existing schema %d preserves empty rules, disabled interactions, account and preferences" % schema)
		_check(FileAccess.get_sha256(loader._settings_file) == before, "Loading schema %d never writes the player save" % schema)
	_write(loader._settings_file, {"schemaVersion": 3, "rules": [{"giftId": "5655", "action": "pop_balloons", "amount": 7}], "preferences": {"win_target": 1000}})
	loader._load_settings()
	_check(loader._settings.rules.size() == 1 and loader._settings.rules[0].action == "pop_balloons" and loader._preferences.win_target == 1000 and loader._interaction_values == Interactions.DEFAULTS, "Existing custom rules and omitted interactions never inherit new-install bindings")
	for invalid: Variant in [null, [], {"schemaVersion": 99, "rules": []}, {"schemaVersion": 3, "rules": [false]}]:
		_write(loader._settings_file, invalid)
		loader._load_settings()
		_check(loader._settings.is_empty() and loader._preferences == Preferences.DEFAULTS and loader._interaction_values == Interactions.DEFAULTS, "Invalid existing save safely clears stale state without activating preset rules")
	loader.free()

func _test_wins() -> void:
	var panel = _game._settings_panel
	_check(panel.win_total.min_value == 0 and panel.win_total.max_value == _game.MAX_WINS and panel.win_minus.disabled, "WIN correction exposes explicit zero-to-billion limits")
	_check(_game._apply_action("upgrade_weapon", 1, "install-win-accepted"), "Normal action entry accepts a progression event")
	_game._apply_action("summon_helper", 1, "install-win-helper")
	_game.pellets.fire(Vector3(0, 10, 10), Vector3.FORWARD, 0)
	_game.home.phase = "locked"
	_game.home.elapsed = 10.0
	_check(_game._apply_action("add_balloons", 7, "install-win-queued"), "Normal action entry retains a pending transition event")
	var before := _round_snapshot()
	panel.win_plus.pressed.emit()
	_check(_game._wins == 1 and _game._wins_label.text == "WIN · 1 / 10" and int(_read(_game._wins_file).wins) == 1, "Plus immediately updates HUD, field and the atomic WIN record")
	panel.win_minus.pressed.emit()
	_check(_game._wins == 0 and panel.win_total.value == 0 and panel.win_minus.disabled, "Minus reaches zero and disables further subtraction")
	for goal in [15, 1000]:
		panel.win_target.get_line_edit().text = str(goal)
		panel.win_target.apply()
		_check(_game._preferences.win_target == goal and _game._wins_label.text == "WIN · 0 / %d" % goal, "Typed target %d immediately updates the HUD" % goal)
	panel.win_total.get_line_edit().text = "27"
	panel.win_apply.pressed.emit()
	_check(_game._wins == 27 and panel.win_total.value == 27 and _game._wins_label.text == "WIN · 27 / 1000", "Direct typed correction commits through the actual Apply button")
	panel.win_total.get_line_edit().text = "35"
	_game._update_hud()
	_check(panel.win_total.get_line_edit().text == "35" and _game._wins == 27, "Regular HUD refresh preserves an uncommitted correction draft")
	panel.win_apply.pressed.emit()
	_check(_game._wins == 35, "The preserved correction draft can still be applied")
	for invalid: Variant in [NAN, INF, -INF, "50", true, null]:
		var hash_before := FileAccess.get_sha256(_game._wins_file)
		_check(not _game._change_win_total(invalid) and _game._wins == 35 and FileAccess.get_sha256(_game._wins_file) == hash_before, "Invalid WIN correction is rejected without changing disk or HUD")
	_check(_game._change_win_total(-999.0) and _game._wins == 0, "Negative WIN corrections clamp to zero")
	_check(_game._change_win_total(1e30) and _game._wins == _game.MAX_WINS and panel.win_plus.disabled, "Huge finite correction clamps before integer conversion")
	panel.win_total.get_line_edit().text = "15"
	panel.win_apply.pressed.emit()
	_check(_game._wins == 15 and not panel.win_plus.disabled, "Direct correction can lower the previous maximum")
	var wins_file: String = _game._wins_file
	var saved_bytes := FileAccess.get_sha256(wins_file)
	_game._wins_file = _prefix + "-missing/wins.json"
	panel.win_plus.pressed.emit()
	_check(_game._wins == 15 and panel.win_total.value == 15 and _game._wins_label.text == "WIN · 15 / 1000" and FileAccess.get_sha256(wins_file) == saved_bytes, "Failed atomic save preserves the previous total, HUD, field and disk")
	_game._wins_file = wins_file
	_check(_round_snapshot() == before, "All WIN edits preserve the current balloons, weapon, helpers, projectile, home phase, sole socket and pending/seen events")
	_check(not _game._apply_action("upgrade_weapon", 1, "install-win-accepted") and not _game._apply_action("add_balloons", 7, "install-win-queued"), "WIN correction never reauthorizes accepted or queued event IDs")
	_check(not FileAccess.file_exists(wins_file + ".tmp"), "Atomic WIN replacement leaves no temporary file")
	_check(_game._save_preferences(), "Goal persists through the existing schema-3 settings path")
	var settings := _read(_game._settings_file)
	_check(settings.rules == _json_value(EXPECTED_RULES) and settings.interactions == _json_value(EXPECTED_INTERACTIONS) and settings.preferences.win_target == 1000 and not settings.has("username") and not settings.has("wins"), "Goal save preserves defaults without introducing an account or WIN total into preferences")
	var loader = load("res://mod/main.gd").new()
	loader._wins_file = wins_file
	loader._settings_file = _game._settings_file
	loader._load_wins()
	loader._load_settings()
	_check(loader._wins == 15 and loader._preferences.win_target == 1000, "Fresh loaders restore the corrected WIN and independent target")
	for bad: Variant in [null, {"schemaVersion": 2, "wins": 20}, {"schemaVersion": 1, "wins": "20"}, {"schemaVersion": 1, "wins": true}]:
		_write(wins_file, bad)
		loader._load_wins()
		_check(loader._wins == 0, "Corrupt WIN record falls back to zero instead of retaining an old total")
	_write(wins_file, {"schemaVersion": 1, "wins": 1e30})
	loader._load_wins()
	_check(loader._wins == _game.MAX_WINS, "Huge saved WIN count is bounded before integer conversion")
	loader.free()
	_game._save_wins()
	_game.home.phase = "waiting"
	_game.home.elapsed = 0.0
	_game._requested_live = ""

func _test_download() -> void:
	var button := _game._panel.find_child("DownloadGiftImage", true, false) as Button
	_check(button != null and button.text == "Hazır hediye görseli indir", "B gift tab exposes the requested download action")
	if button == null:
		return
	var before := _round_snapshot()
	var settings_hash := FileAccess.get_sha256(_game._settings_file)
	button.pressed.emit()
	_check(_game._gift_image_download.visible and _game._gift_image_download.file_mode == FileDialog.FILE_MODE_SAVE_FILE, "Actual download button opens a local Save PNG dialog")
	var path := ProjectSettings.globalize_path(_prefix + "-image.png")
	_game._gift_image_download.file_selected.emit(path)
	var image_sha256 := FileAccess.get_sha256(Download.SOURCE)
	_check(not image_sha256.is_empty() and FileAccess.get_sha256(path) == image_sha256, "Downloaded PNG is byte-for-byte identical to the current supplied source (no stale fixture hash)")
	_check(not FileAccess.file_exists(path + ".tmp"), "Image download leaves no temporary file")
	var failure_path := ProjectSettings.globalize_path(_prefix + "-missing/image.png")
	_check(not _game._gift_image_download._save_image(failure_path) and _game._toast.text.contains("kaydedilemedi"), "Image write failure produces a visible error")
	_game._gift_image_download.hide()
	_check(_round_snapshot() == before and FileAccess.get_sha256(_game._settings_file) == settings_hash, "Downloading never changes the round, LIVE socket, event IDs or saved settings")
	var preset := FileAccess.get_file_as_string("res://export_presets.cfg")
	_check(preset.contains("mod/art/ready-gift-image.png.bin") and preset.contains("mod/art/*.json"), "Export configuration includes the exact PNG bytes and install defaults")
