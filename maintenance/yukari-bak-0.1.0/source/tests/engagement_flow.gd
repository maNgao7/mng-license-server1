extends SceneTree

func _initialize() -> void:
	_run.call_deferred()

func _run() -> void:
	var game = load("res://mod/main.tscn").instantiate()
	game._settings_file = "user://engagement-flow-qa-%d.json" % OS.get_process_id()
	game._wins_file = "user://engagement-flow-wins-qa-%d.json" % OS.get_process_id()
	root.add_child(game)
	current_scene = game
	await create_timer(0.3).timeout
	game._set_panel(true)
	game._rule_tabs.current_tab = 1
	game._interactions_panel.load_values({"like": {"enabled": true, "threshold": 10, "action": "pop_balloons", "amount": 2}, "follow": {"enabled": true, "action": "upgrade_weapon", "amount": 2}})
	game._name_input.text = "qa_demo"
	game._connect_live()
	var until := Time.get_ticks_msec() + 8000
	while Time.get_ticks_msec() < until and (game.state.popped != 6 or game.player.tier != 2):
		await create_timer(0.05).timeout
	var checks := [game.state.popped == 6, game.state.balloons == game.Rules.INITIAL_BALLOONS - 6, game.player.tier == 2]
	var before_revision: int = game.state.revision
	game._ws.close()
	game._socket_retry = 0
	await create_timer(2.0).timeout
	checks.append(game.state.revision == before_revision and game.state.popped == 6 and game.player.tier == 2)
	var result := {"passed": checks.all(func(check): return check), "checks": checks, "popped": game.state.popped, "weaponTier": game.player.tier, "syntheticOnly": true}
	for path in [game._settings_file, game._wins_file]:
		if FileAccess.file_exists(path):
			DirAccess.remove_absolute(ProjectSettings.globalize_path(path))
	print("BALLOON_ENGAGEMENT_BRIDGE ", JSON.stringify(result))
	await game._quit_cleanly(0 if result.passed else 1)
