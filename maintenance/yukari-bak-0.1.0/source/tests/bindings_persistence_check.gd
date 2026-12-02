extends SceneTree
var checks: Array[Dictionary] = []
func _initialize() -> void: _run.call_deferred()
func _check(ok: bool,name: String) -> void: checks.append({"passed":ok,"name":name})
func _run() -> void:
	create_timer(25.0).timeout.connect(func():quit(2))
	var game = load("res://mod/main.tscn").instantiate()
	var prefix := "user://bindings-persistence-%d"%OS.get_process_id()
	game._settings_file = prefix+".json"
	game._wins_file = prefix+"-wins.json"
	# Existing-player fixture: this test edits one rule, independent of install presets.
	var fixture := FileAccess.open(game._settings_file, FileAccess.WRITE)
	fixture.store_string(JSON.stringify({"schemaVersion": 3, "rules": []}))
	fixture.close()
	root.add_child(game)
	game.set_process(false)
	game.set_physics_process(false)
	game.player.set_blocked(true)
	var grouped: Dictionary = {}
	for gift in game._gift_catalog:
		if game.GiftPicker.alias_ids(gift).size() > 1:
			grouped = gift
			break
	_check(not grouped.is_empty(),"The shipped catalog contains canonical gift groups with preserved aliases")
	game._name_input.text = "qa_persistence"
	game._update_gift_button(game._gift_selects[0],grouped)
	game._amounts[0].value = 123
	game._change_preference("helper_duration",42)
	_check(game._save_rules(),"Chosen gift/action amounts and helper duration save through the normal atomic path")
	var saved: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(game._settings_file))
	_check(saved.schemaVersion == 3 and saved.rules[0].giftId == grouped.id and int(saved.rules[0].amount) == 123 and float(saved.preferences.helper_duration) == 42,
		"Saved settings retain canonical gift ID, exact action quantity and helper seconds")
	var rules: Array = game._configured_gift_rules()
	var ids: Array[String] = []
	for rule in rules: ids.append(str(rule.giftId))
	var aliases: Array[String] = game.GiftPicker.alias_ids(grouped)
	_check(aliases.all(func(id):return id in ids) and ids.size() == aliases.size(),
		"Every real alias routes to the selected action exactly once")
	game._load_settings()
	_check(int(game._settings.rules[0].amount) == 123 and game._preferences.helper_duration == 42,
		"Reloading restores the selected action and helper duration")
	game._preferences_timer.stop()
	for suffix in [".json",".json.tmp","-wins.json","-wins.json.tmp"]:
		DirAccess.remove_absolute(ProjectSettings.globalize_path(prefix+suffix))
	var result := {"passed":checks.all(func(c):return c.passed),"checks":checks,"liveTested":false}
	print("BALLOON_BINDINGS_PERSISTENCE ",JSON.stringify(result))
	await game._quit_cleanly(0 if result.passed else 1)
