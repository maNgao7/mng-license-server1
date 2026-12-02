extends SceneTree
var checks: Array[Dictionary] = []
func _initialize() -> void: _run.call_deferred()
func _check(ok: bool, name: String) -> void: checks.append({"passed": ok, "name": name})
func _run() -> void:
	var game = load("res://mod/main.tscn").instantiate()
	var prefix := "user://rocket-integration-%d" % OS.get_process_id()
	game._settings_file = prefix + "-settings.json"
	game._wins_file = prefix + "-wins.json"
	game._socket_retry = 1000000.0
	root.add_child(game)
	game.set_process(false)
	game.set_physics_process(false)
	game.player.set_process(false)
	game.player.set_blocked(true)
	game.cloud.set_physics_process(false)
	game.cloud.rotation = Vector3.ZERO
	game.rockets.set_physics_process(false)
	for tier in [8, 9]:
		game.state.reset_round()
		game.cloud.reset_cloud(1000000)
		game.rockets.clear()
		var target: Vector3 = game.cloud.to_global(game.cloud.centers[499999])
		var projectiles := 1 if tier == 8 else 2
		for n in range(projectiles):
			game._on_pellet_fired(target + Vector3(0, 0, 3), Vector3.FORWARD, tier)
		_check(game.state.balloons == 1000000 and game.pellets.active_count() == 0 and game.rockets.active_count() == projectiles,
			"Tier %d launches real pooled rockets without damage before arrival or marble projectiles" % tier)
		for step in range(20):
			game.rockets._physics_process(0.05)
		_check(game.state.balloons == 1000000 and game.cloud.count == 1000000 and game.state.popped == 0 and not game.cloud._queued_blasts.is_empty(),
			"Tier %d reserves contact damage without decrementing before visual batches" % tier)
		var steps := 0
		while not game.cloud._queued_blasts.is_empty() and steps < 15000:
			game.cloud._physics_process(1.0 / 60.0)
			steps += 1
		var expected := 5000 if tier == 8 else 15000
		_check(game.cloud._queued_blasts.is_empty() and game.state.balloons == 1000000 - expected and game.state.popped == expected and game.cloud.count == game.state.balloons and game.rockets.active_count() == 0,
			"Tier %d contacts update the authoritative game and cloud by exactly %d once" % [tier, expected])
		game.rockets._physics_process(0.1)
		_check(game.state.popped == expected, "Retired tier %d rockets cannot apply damage twice" % tier)
	game._reset_round()
	_check(game.rockets.active_count() == 0 and game.pellets.active_count() == 0 and game.state.weapon_tier == 0, "A new round clears both projectile pools and the weapon tier")
	for suffix in ["-settings.json", "-settings.json.tmp", "-wins.json", "-wins.json.tmp"]:
		DirAccess.remove_absolute(ProjectSettings.globalize_path(prefix + suffix))
	var result := {"passed": checks.all(func(c): return c.passed), "checks": checks, "liveTested": false}
	print("BALLOON_ROCKET_INTEGRATION ", JSON.stringify(result))
	await game._quit_cleanly(0 if result.passed else 1)
