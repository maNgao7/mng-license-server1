extends SceneTree
## Explicit, isolated real-LIVE check; never part of the offline release gate.

func _initialize() -> void:
	_run.call_deferred()

func _run() -> void:
	var game = load("res://mod/main.tscn").instantiate()
	var prefix := "user://live-hud-qa-%d" % OS.get_process_id()
	game._settings_file = prefix + "-settings.json"
	game._wins_file = prefix + "-wins.json"
	root.add_child(game)
	current_scene = game
	game.player.set_blocked(true)
	game._set_panel(true)
	game._name_input.text = OS.get_environment("BALLOON_QA_LIVE_USER")
	var rules := [{"giftId": "5655", "action": "add_balloons", "amount": 100}, {"giftId": "5269", "action": "pop_balloons", "amount": 50}]
	for index in range(2):
		for gift in game._gift_catalog:
			if str(gift.id) == rules[index].giftId:
				game._update_gift_button(game._gift_selects[index], gift)
		game._action_selects[index].select(index)
		game._amounts[index].value = rules[index].amount
	game._interactions_panel.load_values({"like": {"enabled": true, "threshold": 100, "action": "add_balloons", "amount": 1}, "follow": {"enabled": true, "action": "add_balloons", "amount": 10}})
	game._connect_live()
	var connected := false
	var started := Time.get_ticks_msec()
	var until := started + 75000
	while Time.get_ticks_msec() < until:
		await create_timer(0.1).timeout
		connected = connected or game._connection.text == "Yayına bağlı"
		if game._connection.text == "Bağlantı kurulamadı" and Time.get_ticks_msec() - started > 20000:
			break
	var portraits_loaded := 0
	for texture in game._notifications._portraits._cache.values():
		if texture is Texture2D:
			portraits_loaded += 1
	var result := {"connected": connected, "elapsedMs": Time.get_ticks_msec() - started, "initialBalloons": game.Rules.INITIAL_BALLOONS, "finalBalloons": game.state.balloons, "popped": game.state.popped, "weaponTier": game.player.tier, "hudExact": game._balloon_counter.total == game.state.balloons, "testUserDataIsolated": true, "syntheticEventsInjected": 0, "realNotificationCount": game._notifications._seen.size(), "realPortraitsLoaded": portraits_loaded}
	game._send({"type": "disconnect"})
	for file in [game._settings_file, game._wins_file]:
		if FileAccess.file_exists(file):
			DirAccess.remove_absolute(ProjectSettings.globalize_path(file))
	print("BALLOON_REAL_LIVE ", JSON.stringify(result))
	await game._quit_cleanly(0 if connected and result.hudExact else 1)
