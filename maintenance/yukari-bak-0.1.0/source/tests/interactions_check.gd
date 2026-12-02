extends SceneTree

const Settings = preload("res://mod/interaction_settings.gd")
var checks: Array[Dictionary] = []

func _initialize() -> void:
	_run.call_deferred()

func _check(condition: bool, name: String) -> void:
	checks.append({"name": name, "passed": condition})

func _run() -> void:
	create_timer(20.0).timeout.connect(func(): quit(1))
	_check(not Settings.DEFAULTS.like.enabled and not Settings.DEFAULTS.follow.enabled, "Legacy or corrupt engagement rules fall back to disabled")
	for invalid in [null, "oops", [], {"like": "yes", "follow": 100}]:
		_check(Settings.normalize(invalid) == Settings.DEFAULTS, "Malformed interaction settings safely default")
	var bounded: Dictionary = Settings.normalize({"like": {"enabled": true, "threshold": 0, "action": "upgrade_weapon", "amount": 1000}, "follow": {"enabled": true, "action": "pop_balloons", "amount": 999999}})
	_check(bounded.like.threshold == 1 and bounded.like.amount == 9 and bounded.follow.amount == 1000, "Interactions keep legal threshold and action-specific quantity limits")
	var game = load("res://mod/main.tscn").instantiate()
	var prefix: String = "user://interactions-qa-%d" % OS.get_process_id()
	game._settings_file = prefix + ".json"
	game._wins_file = prefix + "-wins.json"
	var fixture := FileAccess.open(game._settings_file, FileAccess.WRITE)
	fixture.store_string(JSON.stringify({"schemaVersion": 3, "rules": [], "interactions": Settings.DEFAULTS}))
	fixture.close()
	root.add_child(game)
	current_scene = game
	await create_timer(0.75).timeout
	game.set_process(false)
	game._set_panel(true)
	_check(game._rule_tabs.get_tab_count() == 4, "B menu separates gifts, engagement, instructions and action testing")
	game._rule_tabs.current_tab = 1
	var panel = game._interactions_panel
	var likes: Dictionary = panel._controls.like
	var follows: Dictionary = panel._controls.follow
	_check(likes.action.disabled and follows.action.disabled, "Disabled engagement actions cannot be edited accidentally")
	likes.enabled.button_pressed = true
	likes.threshold.value = 25
	likes.action.select(1)
	likes.action.item_selected.emit(1)
	likes.amount.value = 7
	follows.enabled.button_pressed = true
	follows.action.select(2)
	follows.action.item_selected.emit(2)
	follows.amount.value = 2
	_check(not likes.action.disabled and not follows.action.disabled and follows.amount.max_value == 9, "Enabling each rule activates its controls with correct units")
	game._name_input.text = "@qa_events"
	_check(game._save_rules(), "Actual B menu saves selected gift and engagement rules together")
	var saved: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(game._settings_file))
	var expected := {"like": {"enabled": true, "threshold": 25, "action": "pop_balloons", "amount": 7}, "follow": {"enabled": true, "action": "upgrade_weapon", "amount": 2}}
	# JSON numbers load as floats; compare the same typed schema used on reload.
	_check(Settings.normalize(saved.interactions) == expected and saved.username == "qa_events", "Exact user choices persist in the saved profile")
	var kept_rules: Array = saved.rules.duplicate(true)
	game._change_preference("shot_volume", 32)
	game._save_preferences()
	var refreshed: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(game._settings_file))
	_check(Settings.normalize(refreshed.interactions) == expected and refreshed.rules == kept_rules, "ESC settings preserve engagement and gift rules")
	panel.load_values(Settings.DEFAULTS)
	game._load_settings()
	panel.load_values(game._interaction_values)
	_check(panel.values() == expected and likes.threshold.value == 25, "Saved event rules restore into the actual controls")
	follows.action.select(0)
	follows.action.item_selected.emit(0)
	follows.amount.value = 500
	_check(panel.values().follow.amount == 500 and follows.amount.max_value == 1000, "Switching from weapon levels back to balloons restores the larger range")
	likes.enabled.button_pressed = false
	_check(not panel.values().like.enabled and likes.threshold.value == 25, "Turning an interaction off preserves its configured threshold")
	game._preferences_timer.stop()
	for suffix in [".json", ".json.tmp", "-wins.json", "-wins.json.tmp"]:
		if FileAccess.file_exists(prefix + suffix):
			DirAccess.remove_absolute(ProjectSettings.globalize_path(prefix + suffix))
	var result := {"passed": checks.all(func(check): return check.passed), "checks": checks, "syntheticOnly": true, "liveEventsTested": false}
	var file := FileAccess.open(game._qa_path("interactions.json"), FileAccess.WRITE)
	file.store_string(JSON.stringify(result, "  "))
	file.close()
	print("BALLOON_INTERACTIONS ", JSON.stringify(result))
	await game._quit_cleanly(0 if result.passed else 1)
