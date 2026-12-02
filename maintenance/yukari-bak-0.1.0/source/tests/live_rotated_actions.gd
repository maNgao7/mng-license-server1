extends SceneTree
## Explicit public LIVE observation with isolated game settings/WIN storage.
func _initialize() -> void:
	_run.call_deferred()
func _run() -> void:
	var game = load("res://mod/main.tscn").instantiate()
	var prefix := "user://live-special-qa-%d" % OS.get_process_id()
	game._settings_file = prefix + ".json"
	game._wins_file = prefix + "-wins.json"
	root.add_child(game)
	current_scene = game
	game.player.set_blocked(true)
	# Leave real capacity for an incoming addition. This is a local fixture,
	# never a fabricated LIVE receipt or real-user score.
	game.state.balloons = 999000
	game.cloud.reset_cloud(999000)
	game._set_panel(true)
	game._name_input.text = OS.get_environment("BALLOON_QA_LIVE_USER")
	# Use only the naturally active low-value rose, rebinding locally each phase.
	for button in game._gift_selects:
		game._update_gift_button(button, {})
	for gift in game._gift_catalog:
		if str(gift.id) == "5655":
			game._update_gift_button(game._gift_selects[0], gift)
	var phases := [1, 5, 6, 4, 7, 0, 2, 3]
	var current_phase := -1
	game._interactions_panel.load_values({"like": {"enabled": false}, "follow": {"enabled": false}})
	game._connect_live()
	var connected := false
	var began := Time.get_ticks_msec()
	while Time.get_ticks_msec() - began < 85000:
		await create_timer(0.15).timeout
		connected = connected or game._connection.text == "Yayına bağlı"
		var phase: int = mini(7, int(float(Time.get_ticks_msec() - began) / 10000.0))
		if phase != current_phase:
			current_phase = phase
			var index: int = phases[phase]
			game._action_selects[0].select(index)
			game._action_selects[0].item_selected.emit(index)
			game._amounts[0].value = 200 if index == 0 else 100 if index == 1 else 1
			game._save_rules()
		if game._connection.text == "Bağlantı kurulamadı" and Time.get_ticks_msec() - began > 25000:
			break
	var loaded := 0
	for texture in game._notifications._portraits._cache.values():
		if texture is Texture2D:
			loaded += 1
	var result := {"connected": connected, "elapsedMs": Time.get_ticks_msec() - began, "initialFixtureBalloons": 999000, "finalBalloons": game.state.balloons, "popped": game.state.popped, "wins": game._wins, "committedReceipts": game.state._seen.size(), "pendingAnimations": game._pending_animations.size(), "deferred": game._deferred_actions.size(), "realPortraitsLoaded": loaded, "hudExact": game._balloon_counter.total == game.state.balloons, "testUserDataIsolated": true, "syntheticEventsInjected": 0}
	game._send({"type": "disconnect"})
	for suffix in [".json", ".json.tmp", "-wins.json", "-wins.json.tmp"]:
		DirAccess.remove_absolute(ProjectSettings.globalize_path(prefix + suffix))
	print("BALLOON_SPECIAL_LIVE ", JSON.stringify(result))
	await game._quit_cleanly(0 if connected and result.hudExact else 1)
