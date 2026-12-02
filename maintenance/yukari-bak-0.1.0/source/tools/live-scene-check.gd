extends SceneTree
func _initialize() -> void: _run.call_deferred()
func _run() -> void:
	create_timer(70.0).timeout.connect(func():quit(2))
	var game = load("res://mod/main.tscn").instantiate()
	var prefix := "user://requested-live-%d"%OS.get_process_id()
	game._settings_file = prefix+".json"
	game._wins_file = prefix+"-wins.json"
	root.add_child(game)
	while game._warming: await process_frame
	game.player.set_blocked(true)
	game.state.balloons = 999000
	game.cloud.set_count(999000)
	var account := OS.get_environment("BALLOON_LIVE_ACCOUNT")
	if account.is_empty(): account = "sloxy425"
	game._name_input.text = account
	game._interaction_values = {"like":{"enabled":true,"threshold":100,"action":"pop_balloons","amount":1},"follow":{"enabled":true,"action":"add_balloons","amount":10}}
	game._interactions_panel.load_values(game._interaction_values)
	# Temporary selections exercise the normal saved configuration, never real settings.
	var rose: Dictionary = {}
	for gift in game._gift_catalog:
		if "5655" in game.GiftPicker.alias_ids(gift): rose=gift;break
	if not rose.is_empty():
		game._update_gift_button(game._gift_selects[1],rose)
		game._amounts[1].value = 100
	var actions: Dictionary = {}
	var quantities: Dictionary = {}
	game.action_applied.connect(func(_action,amount,source):
		actions[source] = int(actions.get(source,0))+1
		quantities[source] = int(quantities.get(source,0))+amount)
	game._connect_live()
	var connected := false
	for frame in range(450):
		await create_timer(.1).timeout
		connected = connected or game._connection.text == "Yayına bağlı"
	var result := {"account":account,"connected":connected,"realLive":true,"actionsApplied":actions,"acceptedQuantities":quantities,"finalBalloons":game.state.balloons,"cloudCountMatches":game.cloud.count==game.state.balloons,"giftsObserved":int(actions.get("gift",0)),"isolatedSettings":true}
	print("BALLOON_REQUESTED_LIVE ",JSON.stringify(result))
	FileAccess.open(game._qa_path("requested-live-scene-"+account+".json"),FileAccess.WRITE).store_string(JSON.stringify(result,"  "))
	game._preferences_timer.stop()
	for suffix in [".json",".json.tmp","-wins.json","-wins.json.tmp"]:
		DirAccess.remove_absolute(ProjectSettings.globalize_path(prefix+suffix))
	await game._quit_cleanly()
