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
	var ids := ["5655", "5269", "5593", "5827", "5868", "6064", "6246", "6247"]
	game.state.apply_action("upgrade_weapon", 2)
	game.player.set_tier(2)
	game._interactions_panel.load_values({"like": {"enabled": false}, "follow": {"enabled": false}})
	var connected := false
	var began := Time.get_ticks_msec()
	var phase_results: Dictionary = {}
	for action_index in [6, 1]:
		for index in range(8):
			for gift in game._gift_catalog:
				if str(gift.id) == ids[index]:
					game._update_gift_button(game._gift_selects[index], gift)
			game._action_selects[index].select(action_index)
			game._action_selects[index].item_selected.emit(action_index)
			game._amounts[index].value = 100 if action_index == 1 else 1
		game._save_rules()
		if action_index == 6:
			game._connect_live()
		var receipts_before: int = game.state._seen.size()
		var deadline := Time.get_ticks_msec() + 30000
		while Time.get_ticks_msec() < deadline:
			await create_timer(0.15).timeout
			connected = connected or game._connection.text == "Yayına bağlı"
			if game.state._seen.size() > receipts_before:
				await create_timer(0.8).timeout
				break
		phase_results[game.ACTIONS[action_index]] = {"receipts": game.state._seen.size() - receipts_before, "balloons": game.state.balloons, "tier": game.state.weapon_tier, "popped": game.state.popped}
	var loaded := 0
	for texture in game._notifications._portraits._cache.values():
		if texture is Texture2D:
			loaded += 1
	var result := {"phases": phase_results, "connected": connected, "elapsedMs": Time.get_ticks_msec() - began, "initialFixtureBalloons": 999000, "finalBalloons": game.state.balloons, "popped": game.state.popped, "wins": game._wins, "committedReceipts": game.state._seen.size(), "pendingAnimations": game._pending_animations.size(), "deferred": game._deferred_actions.size(), "realPortraitsLoaded": loaded, "hudExact": game._balloon_counter.total == game.state.balloons, "testUserDataIsolated": true, "syntheticEventsInjected": 0}
	game._send({"type": "disconnect"})
	for suffix in [".json", ".json.tmp", "-wins.json", "-wins.json.tmp"]:
		DirAccess.remove_absolute(ProjectSettings.globalize_path(prefix + suffix))
	print("BALLOON_SPECIAL_LIVE ", JSON.stringify(result))
	await game._quit_cleanly(0 if connected and result.hudExact else 1)
