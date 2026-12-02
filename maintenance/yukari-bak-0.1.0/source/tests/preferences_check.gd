extends SceneTree
## Headless integration regression; no LIVE connection or production settings.
## Focus signals and capture clicks are synthetic: headless cannot prove native
## OS focus/capture or actual fullscreen presentation. ESC uses real input events.

const Preferences = preload("res://mod/game_preferences.gd")
const USERNAME := "qa_preferences_only"
const RULES := [
	{"giftId": "5655", "action": "add_balloons", "amount": 37},
	{"giftId": "5269", "action": "upgrade_weapon", "amount": 2},
]

var checks: Array[Dictionary] = []
var _game
var _settings_path: String
var _shots := 0
var _finishing := false

func _initialize() -> void:
	_run.call_deferred()

func _check(condition: bool, label: String) -> void:
	checks.append({"name": label, "passed": condition})

func _write_json(value: Variant) -> bool:
	var file := FileAccess.open(_settings_path, FileAccess.WRITE)
	if file == null:
		return false
	file.store_string(JSON.stringify(value))
	file.close()
	return true

func _saved() -> Dictionary:
	var value: Variant = JSON.parse_string(FileAccess.get_file_as_string(_settings_path))
	_check(value is Dictionary, "Saved preferences are a valid JSON object")
	return value if value is Dictionary else {}

func _start_game() -> void:
	_game = load("res://mod/main.tscn").instantiate()
	# Set BEFORE _ready: never even read the user's actual settings.
	_game._settings_file = _settings_path
	root.add_child(_game)
	current_scene = _game
	# Prevent bridge polling while keeping player, UI input and house physics live.
	_game.set_process(false)

func _escape() -> void:
	for pressed: bool in [true, false]:
		var event := InputEventKey.new()
		event.keycode = KEY_ESCAPE
		event.physical_keycode = KEY_ESCAPE
		event.pressed = pressed
		Input.parse_input_event(event)
		Input.flush_buffered_events()
		await process_frame
	await process_frame

func _mouse_event(pressed: bool) -> InputEventMouseButton:
	var event := InputEventMouseButton.new()
	event.button_index = MOUSE_BUTTON_LEFT
	event.pressed = pressed
	event.position = Vector2(640, 400)
	return event

func _release_fire() -> void:
	Input.action_release("shoot")
	Input.action_release("mouse_capture")
	_game.player._input(_mouse_event(false))

func _attempt_shot() -> void:
	# A running cooldown must never make a broken firing guard pass this test.
	_game.player.blaster_cooldown.stop()
	Input.action_press("shoot")
	_game.player.action_shoot()
	Input.action_release("shoot")

func _run() -> void:
	if DisplayServer.get_name() != "headless":
		print("BALLOON_PREFERENCES requires --headless")
		quit(2)
		return
	_settings_path = "user://preferences-qa-%d-%d.json" % [OS.get_process_id(), Time.get_ticks_usec()]
	create_timer(30.0).timeout.connect(func():
		if not _finishing:
			_check(false, "Preferences regression completed within 30 seconds")
			_finish.call_deferred()
	)
	var initial := Preferences.DEFAULTS.duplicate()
	initial.window_maximized = false
	if not _write_json({"schemaVersion": 3, "username": USERNAME, "rules": RULES.duplicate(true), "preferences": initial}):
		_check(false, "Create isolated settings fixture")
		await _finish()
		return
	_start_game()
	await create_timer(0.2).timeout
	_check(_game._settings_file == _settings_path and _game._settings.username == USERNAME, "Startup reads the isolated profile")
	_check(_game._gift_selects.size() == 2, "Startup restores both saved gift rules")
	var rules_before: Array = _game._settings.rules.duplicate(true)
	_check(not _game._settings_panel.visible, "Preferences menu starts closed")
	await _escape()
	_check(_game._settings_panel.visible and _game.player.controls_blocked, "Real ESC opens preferences and blocks controls")
	_check(not _game.player.mouse_captured and Input.mouse_mode == Input.MOUSE_MODE_VISIBLE, "Opening preferences releases the cursor")
	_test_audio()
	await _test_quality()
	_test_window_mapping()
	await _test_persistence(rules_before)
	await _test_focus_and_firing()
	_test_corrupt_preferences()
	await _finish()

func _test_audio() -> void:
	var shot := AudioServer.get_bus_index(&"Atış")
	var effect := AudioServer.get_bus_index(&"Efekt")
	var balloon := AudioServer.get_bus_index(&"Balon")
	_check(shot >= 0 and effect >= 0 and balloon >= 0, "Independent shot/effect/balloon buses exist")
	if shot < 0 or effect < 0 or balloon < 0:
		return
	var panel = _game._settings_panel
	panel.shot_slider.value = 41
	panel.effect_slider.value = 67
	_check(is_equal_approx(AudioServer.get_bus_volume_db(shot), linear_to_db(0.41) - 1.5), "Shot slider applies its live gain")
	_check(is_equal_approx(AudioServer.get_bus_volume_db(effect), linear_to_db(0.67)), "Effect slider applies its independent live gain")
	var effect_db := AudioServer.get_bus_volume_db(effect)
	panel.shot_slider.value = 0
	_check(AudioServer.is_bus_mute(shot) and not AudioServer.is_bus_mute(effect), "Muting shots preserves effects")
	_check(is_equal_approx(AudioServer.get_bus_volume_db(effect), effect_db), "Shot mute leaves effect gain unchanged")
	panel.shot_slider.value = 73
	var shot_db := AudioServer.get_bus_volume_db(shot)
	panel.effect_slider.value = 0
	_check(AudioServer.is_bus_mute(effect) and not AudioServer.is_bus_mute(shot), "Muting effects preserves shots")
	_check(is_equal_approx(AudioServer.get_bus_volume_db(shot), shot_db), "Effect mute leaves shot gain unchanged")
	_check(AudioServer.get_bus_send(balloon) == &"Efekt" and AudioServer.get_bus_send(shot) == &"Master", "Balon inherits Efekt while shots bypass it")
	_check(_game.player.sound_footsteps.bus == &"Efekt", "Footsteps inherit the effect slider")
	for voice in _game.player._shot_players:
		_check(voice.bus == &"Atış", "Shot voice routes through Atış")
	for voice in _game._pop_sounds + _game._bubble_sounds:
		_check(voice.bus == &"Balon", "Balloon voice inherits Efekt through Balon")
	for voice in root.get_node("Audio").get_children():
		if voice is AudioStreamPlayer:
			_check(voice.bus == &"Efekt", "Shared landing/jump effects inherit Efekt")
	panel.effect_slider.value = 55
	_check(not AudioServer.is_bus_mute(effect) and not AudioServer.is_bus_mute(shot), "Raising sliders restores both buses")

func _test_quality() -> void:
	var player_id: int = _game.player.get_instance_id()
	var cloud_id: int = _game.cloud.get_instance_id()
	var sun := _game.find_child("LateMorningSun", true, false) as DirectionalLight3D
	_check(sun != null, "Live quality has an existing sun to update")
	for spec in [[0, "low", Viewport.MSAA_DISABLED, false], [2, "high", Viewport.MSAA_4X, true], [1, "medium", Viewport.MSAA_2X, true]]:
		_game._settings_panel.quality_select.select(spec[0])
		_game._settings_panel.quality_select.item_selected.emit(spec[0])
		_check(_game._preferences.quality == spec[1] and root.msaa_3d == spec[2], "Quality selector changes live viewport: " + spec[1])
		if sun != null:
			_check(sun.shadow_enabled == spec[3], "Quality changes live sun shadows: " + spec[1])
			if spec[1] != "low":
				_check(is_equal_approx(sun.directional_shadow_max_distance, 60.0 if spec[1] == "medium" else 140.0), "Quality changes shadow distance: " + spec[1])
		_check(_game.player.get_node("Head/Camera/SubViewportContainer/SubViewport").msaa_3d == spec[2], "Quality also updates view-model edges: " + spec[1])
		_check(_game.player.get_instance_id() == player_id and _game.cloud.get_instance_id() == cloud_id, "Quality preserves player and cloud: " + spec[1])
	_game.state.height = 80.0
	_game.state.vertical_speed = 0.0
	var before: float = _game.state.height
	_game._apply_action("add_balloons", 200, "qa-preferences-house")
	await create_timer(0.12).timeout
	_check(_game._settings_panel.visible and _game.state.height > before, "Open settings keeps house simulation running")

func _test_window_mapping() -> void:
	# Explicit expected constants, independent of the implementation's choices.
	for spec in [["borderless", Window.MODE_FULLSCREEN], ["fullscreen", Window.MODE_EXCLUSIVE_FULLSCREEN], ["window", Window.MODE_WINDOWED]]:
		for maximized: bool in [false, true]:
			var value := Preferences.normalize({"window_mode": spec[0], "window_maximized": maximized})
			var expected: int = Window.MODE_MAXIMIZED if spec[0] == "window" and maximized else spec[1]
			_check(Preferences.engine_window_mode(value) == expected, "Exact window mapping: %s, maximized=%s" % [spec[0], maximized])
	for index: int in range(3):
		_game._settings_panel.window_select.select(index)
		_game._settings_panel.window_select.item_selected.emit(index)
		_check(_game._preferences.window_mode == ["borderless", "fullscreen", "window"][index] and not _game._preferences.window_maximized, "Window selector maps its choice and clears maximization: %d" % index)

func _test_persistence(rules_before: Array) -> void:
	var expected: Dictionary = _game._preferences.duplicate(true)
	_check(_game._save_preferences(), "Preferences save succeeds")
	var saved := _saved()
	_check(int(saved.get("schemaVersion", 0)) == 3, "Preferences persist schema 3")
	_check(saved.get("username") == USERNAME and saved.get("rules") == rules_before, "Saving preferences preserves username and gift rules")
	_check(Preferences.normalize(saved.get("preferences")) == expected, "All preference values persist through the JSON loader")
	_check(not FileAccess.file_exists(_settings_path + ".tmp"), "Atomic settings save leaves no temporary file")
	await _escape()
	_check(not _game._settings_panel.visible and not _game.player.controls_blocked, "Real ESC closes preferences and releases the control block")
	_check(_game._preferences_timer.is_stopped(), "Closing preferences flushes pending save")
	_game._name_input.text = "@qa_preferences_changed"
	_game._amounts[0].value = 73
	_check(_game._save_rules(), "Gift rule save succeeds with existing preferences")
	saved = _saved()
	_check(Preferences.normalize(saved.get("preferences")) == expected, "_save_rules preserves all preferences")
	_check(saved.get("username") == "qa_preferences_changed" and int(saved.get("rules", [{}])[0].get("amount", 0)) == 73, "Rule edits and username persist alongside preferences")
	var expected_rules: Array = saved.get("rules", []).duplicate(true)
	_game._preferences_timer.stop()
	_release_fire()
	current_scene = null
	_game.free()
	_start_game()
	await create_timer(0.2).timeout
	_check(_game._preferences == expected, "Fresh scene reloads preferences from the isolated file")
	_check(_game._settings.get("rules") == expected_rules and _game._name_input.text == "qa_preferences_changed", "Fresh scene preserves edited gift rules and username")
	_check(root.msaa_3d == Viewport.MSAA_2X, "Fresh scene reapplies saved medium quality")
	_check(_game._settings_panel.shot_slider.value == 73 and _game._settings_panel.effect_slider.value == 55, "Reloaded panel reflects both saved volumes")

func _test_focus_and_firing() -> void:
	var player = _game.player
	player.pellet_fired.connect(func(_origin: Vector3, _direction: Vector3, _tier: int): _shots += 1)
	player._set_flying(true)
	player.position = Vector3(0, 7, 16.5)
	player.camera.look_at(Vector3(0, 60, -80))
	player.set_window_focused(true)
	player.resume_controls()
	_release_fire()
	await create_timer(0.12).timeout
	_attempt_shot()
	_check(_shots > 0, "Positive control: focused player can actually fire")
	await _escape()
	var before := _shots
	_attempt_shot()
	Input.action_press("shoot")
	await create_timer(0.1).timeout
	_release_fire()
	_check(_game._settings_panel.visible and _shots == before, "ESC preferences blocks direct and held firing")
	await _escape()
	Input.action_press("move_right")
	await create_timer(0.1).timeout
	_check(player.movement_velocity.length() > 0.1, "Positive control: focused movement works")
	Input.action_press("shoot")
	player.input_mouse = Vector2(3, 2)
	_game.get_window().focus_exited.emit()
	_check(not player.window_focused and not player.mouse_captured and Input.mouse_mode == Input.MOUSE_MODE_VISIBLE, "Focus loss releases the mouse through the real window signal")
	_check(not Input.is_action_pressed("shoot") and player.input_mouse == Vector2.ZERO, "Focus loss clears held shooting and mouse motion")
	var position_before: Vector3 = player.position
	before = _shots
	_attempt_shot()
	player._unhandled_input(_mouse_event(true))
	await create_timer(0.12).timeout
	_check(_shots == before and not player.mouse_captured, "Unfocused shooting and capture clicks are ignored")
	_check(player.position.distance_to(position_before) < 0.01 and player.movement_velocity.is_zero_approx(), "Focus loss stops movement even with movement input held")
	_game.get_window().focus_entered.emit()
	Input.action_press("shoot")
	await create_timer(0.1).timeout
	_check(player.window_focused and not player.mouse_captured and Input.mouse_mode == Input.MOUSE_MODE_VISIBLE, "Focus regain keeps cursor released until deliberate click")
	_check(_shots == before and player.position.distance_to(position_before) < 0.01, "Focus regain alone cannot resume firing or movement")
	Input.action_release("move_right")
	# Direct handler invocation is intentional: headless has no physical capture.
	# Keep shoot held to prove the capture press cannot emit an accidental pellet.
	player.blaster_cooldown.stop()
	player._unhandled_input(_mouse_event(true))
	player.action_shoot()
	await create_timer(0.1).timeout
	_check(player.mouse_captured, "Deliberate click restores logical mouse capture")
	_check(_shots == before, "Capture click and its held press never shoot")
	_release_fire()
	_attempt_shot()
	_check(_shots > before, "A fresh press after releasing the capture click can shoot")

func _test_corrupt_preferences() -> void:
	_game._preferences_timer.stop()
	var envelope: Dictionary = _game._settings.duplicate(true)
	for bad in [null, "broken", [], {"shot_volume": "loud", "effect_volume": false, "quality": "ultra", "window_mode": "invalid", "window_maximized": "yes"}]:
		envelope["preferences"] = bad
		_check(_write_json(envelope), "Write isolated corrupt preference fixture")
		_game._load_settings()
		_check(_game._preferences == Preferences.DEFAULTS, "Corrupt preferences fall back safely: " + str(bad))
		_check(_game._settings.get("rules") == envelope.rules and _game._settings.get("username") == envelope.username, "Corrupt preferences preserve valid profile and gift rules")
	_check(Preferences.normalize({"shot_volume": NAN, "effect_volume": INF}) == Preferences.DEFAULTS, "Non-finite volumes fall back to safe defaults")
	var clamped := Preferences.normalize({"shot_volume": -10, "effect_volume": 150})
	_check(clamped.shot_volume == 0 and clamped.effect_volume == 100, "Out-of-range volumes clamp safely")
	var file := FileAccess.open(_settings_path, FileAccess.WRITE)
	if file != null:
		file.store_string("{broken JSON")
		file.close()
	var loader = load("res://mod/main.gd").new()
	loader._settings_file = _settings_path
	loader._load_settings()
	_check(loader._preferences == Preferences.DEFAULTS and loader._settings.is_empty(), "Fresh loader tolerates corrupt settings JSON")
	loader.free()

func _finish() -> void:
	if _finishing:
		return
	_finishing = true
	for action in ["shoot", "mouse_capture", "move_right", "mouse_capture_exit"]:
		Input.action_release(action)
	if is_instance_valid(_game):
		_game._preferences_timer.stop()
		_game.player.release_cursor()
	for path in [_settings_path, _settings_path + ".tmp"]:
		if not path.is_empty() and FileAccess.file_exists(path):
			_check(DirAccess.remove_absolute(ProjectSettings.globalize_path(path)) == OK, "Remove isolated settings fixture")
	var result := {"passed": checks.all(func(check): return check.passed), "checks": checks, "syntheticOnly": true, "physicalMouseCaptureTested": false, "nativeWindowModesTested": false, "liveGiftTested": false}
	if is_instance_valid(_game):
		var file := FileAccess.open(_game._qa_path("preferences.json"), FileAccess.WRITE)
		if file != null:
			file.store_string(JSON.stringify(result, "  "))
			file.close()
		else:
			result.passed = false
	print("BALLOON_PREFERENCES ", JSON.stringify(result))
	if is_instance_valid(_game):
		await _game._quit_cleanly(0 if result.passed else 1)
	else:
		quit(1)
