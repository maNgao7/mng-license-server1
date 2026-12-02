extends SceneTree

var checks: Array[bool] = []

func _initialize() -> void:
	_run.call_deferred()

func _run() -> void:
	var game = load("res://mod/main.tscn").instantiate()
	game._settings_file = "user://settings-qa-isolated.json"
	# Keep the synthetic bridge fixture's original unassigned action order.
	var fixture := FileAccess.open(game._settings_file, FileAccess.WRITE)
	fixture.store_string(JSON.stringify({"schemaVersion": 3, "rules": []}))
	fixture.close()
	root.add_child(game)
	current_scene = game
	await create_timer(0.3).timeout
	game._set_panel(true)
	var ids := ["5655", "5269", "6064", "6247"]
	var amounts := [2, 3, 1, 1]
	for index in range(4):
		game._gift_selects[index].pressed.emit()
		checks.append(game._picker.visible and game._editing_gift == index)
		game._picker._search.text = ids[index]
		game._picker._search.text_changed.emit(ids[index])
		var matching_button: Button
		for button: Button in game._picker._grid.get_children():
			if str(button.get_meta("gift").id) == ids[index]:
				matching_button = button
				break
		checks.append(matching_button != null and matching_button.get_child(0).get_child(0).texture != null)
		if matching_button == null:
			await _finish(game)
			return
		matching_button.pressed.emit()
		checks.append(not game._picker.visible and str(game._gift_selects[index].get_meta("gift").id) == ids[index])
		game._amounts[index].value = amounts[index]
	# Search accepts Turkish names and an ASCII keyboard.
	game._gift_selects[0].pressed.emit()
	var escape := InputEventKey.new()
	escape.keycode = KEY_ESCAPE
	escape.pressed = true
	Input.parse_input_event(escape)
	await process_frame
	checks.append(not game._picker.visible and game._panel.visible)
	game._picker._filter("gul")
	checks.append(game._picker._matches.any(func(gift): return str(gift.id) == "5655"))
	game._name_input.text = "qa_demo"
	game._add_rule()
	var extra: Button = game._gift_selects.back()
	game._remove_rule(extra)
	checks.append(game._gift_selects.size() == 8 and game._action_selects.size() == 8 and game._amounts.size() == 8)
	for addition in [["5593", 100], ["5827", 1000]]:
		game._add_rule()
		var row: int = game._gift_selects.size() - 1
		game._gift_selects[row].pressed.emit()
		game._picker._filter(addition[0])
		for button: Button in game._picker._grid.get_children():
			if str(button.get_meta("gift").id) == addition[0]:
				button.pressed.emit()
				break
		game._amounts[row].value = addition[1]
	checks.append(game._save_rules())
	var saved: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(game._settings_file))
	checks.append(saved.rules[0].giftId == "5655" and int(saved.rules[0].amount) == 2)
	game._load_settings()
	checks.append(int(game._settings.schemaVersion) == 3 and game._settings.rules[4].action == "summon_helper" and game._settings.rules[5].action == "pop_all" and game._settings.rules[6].action == "restart_round" and game._settings.rules[7].action == "grant_win" and int(game._settings.rules[8].amount) == 100 and int(game._settings.rules[9].amount) == 1000)
	var previous: Dictionary = game._gift_selects[1].get_meta("gift")
	game._update_gift_button(game._gift_selects[1], game._gift_selects[0].get_meta("gift"))
	checks.append(not game._save_rules())
	game._update_gift_button(game._gift_selects[1], previous)
	# Keep headroom so the synthetic addition fixture still checks exact amounts.
	game.state.balloons = game.Rules.INITIAL_BALLOONS - 2000
	game.cloud.set_count(game.state.balloons)
	game._connect_live()
	var until := Time.get_ticks_msec() + 10000
	while Time.get_ticks_msec() < until and (game.state.balloons != game.Rules.INITIAL_BALLOONS - 2000 + 1291 or game.player.tier != 1):
		await create_timer(0.05).timeout
	checks.append(game._connection.text == "Yayına bağlı")
	checks.append(game.state.balloons == game.Rules.INITIAL_BALLOONS - 2000 + 1291 and game.cloud.count == game.Rules.INITIAL_BALLOONS - 2000 + 1291)
	checks.append(game.state.popped == 9 and game.player.tier == 1)
	game._ws.close()
	await create_timer(0.2).timeout
	checks.append(game._connection.text != "Yayına bağlı")
	until = Time.get_ticks_msec() + 8000
	while Time.get_ticks_msec() < until and game._connection.text != "Yayına bağlı":
		await create_timer(0.05).timeout
	checks.append(game._connection.text == "Yayına bağlı")
	await create_timer(1.2).timeout
	checks.append(game.state.balloons == game.Rules.INITIAL_BALLOONS - 2000 + 1291 and game.state.popped == 9 and game.player.tier == 1)
	await _finish(game)

func _finish(game: Node) -> void:
	var result := {"passed": not checks.has(false), "checks": checks.size(), "failures": [], "balloons": game.state.balloons, "syntheticOnly": true}
	for i in range(checks.size()):
		if not checks[i]:
			result.failures.append(i)
	var file := FileAccess.open(game._qa_path("ui-flow.json"), FileAccess.WRITE)
	file.store_string(JSON.stringify(result, "  "))
	file.close()
	DirAccess.remove_absolute(ProjectSettings.globalize_path(game._settings_file))
	print("BALLOON_UI_FLOW ", JSON.stringify(result))
	await game._quit_cleanly(0 if result.passed else 1)
