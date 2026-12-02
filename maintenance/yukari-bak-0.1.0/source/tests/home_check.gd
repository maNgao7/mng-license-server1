extends SceneTree

const Return = preload("res://mod/home_return.gd")
var checks: Array[Dictionary] = []

func _initialize() -> void:
	_run.call_deferred()

func _check(condition: bool, title: String) -> void:
	checks.append({"name": title, "passed": condition})

func _drain_bulk(game: Node) -> void:
	var steps := 0
	while not game.cloud._queued_blasts.is_empty() and steps < 15000:
		game.cloud._physics_process(1.0 / 60.0)
		steps += 1
	_check(game.cloud._queued_blasts.is_empty(), "Home return waits until accepted damage has really removed the visible balloons")

func _run() -> void:
	create_timer(20.0).timeout.connect(func(): quit(1))
	var flow = Return.new()
	for frame in range(3600):
		flow.advance(0, 0, 1.0 / 60.0)
	_check(flow.phase == "waiting" and flow.wins_this_session == 0, "Idle startup cannot award a free win")
	flow.advance(12, 12, 0.1)
	_check(flow.armed and flow.phase == "waiting", "House ascent arms the home-return round")
	flow.advance(0.03, 0, 0.0)
	_check(flow.phase == "returning" and flow.remaining() == 10, "Landing starts at ten seconds")
	for frame in range(300):
		flow.advance(0, 0, 1.0 / 60.0)
	_check(absf(flow.progress() - 0.5) < 0.002 and flow.remaining() == 5, "Half of the return journey consumes five seconds")
	var saved_time: float = flow.elapsed
	var saved_route: float = flow.route
	flow.advance(0, 1, 0.1)
	for frame in range(120):
		flow.advance(2, 2, 1.0 / 60.0)
	_check(flow.phase == "paused" and flow.elapsed == saved_time and flow.route < saved_route, "Lift pauses the countdown while the neighbor slowly retreats")
	flow.advance(0, 0, 1.0 / 60.0)
	_check(flow.phase == "resuming" and flow.elapsed == saved_time, "Landing rejoins the saved position with the countdown still paused")
	for frame in range(125):
		flow.advance(0, 0, 1.0 / 60.0)
	_check(flow.elapsed >= saved_time and flow.elapsed < saved_time + 0.1, "Only after physically rejoining does the preserved countdown continue")
	while flow.elapsed < 9.0 and flow.phase != "locked":
		flow.advance(0, 0, 1.0 / 60.0)
	_check(flow.is_entering() and flow.remaining() == 1 and flow.phase == "returning", "He enters at one second remaining")
	while flow.phase != "locked":
		flow.advance(0, 0, 1.0 / 60.0)
	_check(flow.wins_this_session == 1 and flow.elapsed == 10.0, "Ten grounded walking seconds lock the door and record one win")
	flow.advance(0, 50, 0.1)
	_check(flow.phase == "locked" and flow.wins_this_session == 1, "Fresh lift cannot unlock a completed victory")
	for frame in range(200):
		flow.advance(0, 50, 1.0 / 60.0)
	_check(flow.reset_requested and flow.wins_this_session == 1, "Celebration requests the next round without double wins")
	flow.reset_round()
	_check(flow.phase == "waiting" and not flow.armed and not flow.reset_requested, "Next round has a clean waiting state")
	for round_index in range(15):
		flow.advance(2, 2, 0.1)
		for frame in range(180):
			flow.advance(0, 0, 1.0 / 60.0)
		var held: float = flow.elapsed
		for frame in range(90):
			flow.advance(2, 2, 1.0 / 60.0)
		var paused_ok: bool = is_equal_approx(flow.elapsed, held)
		var previous_route: float = flow.route
		var continuous := true
		for frame in range(720):
			flow.advance(0, 0, 1.0 / 60.0)
			continuous = continuous and absf(flow.route - previous_route) <= 0.00168
			previous_route = flow.route
			if flow.phase == "locked":
				break
		_check(paused_ok and continuous and flow.phase == "locked" and flow.wins_this_session == round_index + 2, "Round %d preserves time and route continuity through lift and landing" % (round_index + 1))
		flow.reset_round()
	if "--state-only" in OS.get_cmdline_user_args():
		var state_result := {"passed": checks.all(func(check): return check.passed), "checks": checks, "syntheticOnly": true}
		print("BALLOON_HOME_STATE ", JSON.stringify(state_result))
		quit(0 if state_result.passed else 1)
		return
	var game = load("res://mod/main.tscn").instantiate()
	var prefix: String = "user://home-qa-%d" % OS.get_process_id()
	game._settings_file = prefix + "-settings.json"
	game._wins_file = prefix + "-wins.json"
	game._socket_retry = 1000000.0
	root.add_child(game)
	current_scene = game
	await create_timer(0.75).timeout
	game.set_process(false)
	game.set_physics_process(false)
	game.player.set_process(false)
	game.cloud.set_physics_process(false)
	_check(game.neighbor.visible and game.spouse.visible and game.home.phase == "waiting" and game.house.position.y == 180.0 and game.state.height == 180.0 and game.state.balloons == game.Rules.INITIAL_BALLOONS and game.neighbor._built, "Actual scene starts with a modeled couple and a million logical balloons at the requested 180-metre maximum height")
	_check(game.spouse.get_parent() == game.house and game.spouse.position.is_equal_approx(Vector3(2.05, 4.48, 3.65)), "Wife stays attached to the upper window of the flying house")
	for phase in ["returning", "paused", "resuming"]:
		game._home_countdown.present(phase, 0.5, 5, 0)
		_check(game._home_countdown.visible == (phase == "returning") and (phase != "returning" or game._home_countdown._number.text == "5") and not game._home_countdown._heading.visible and not game._home_countdown._caption.visible, "The %s countdown only appears while the grounded walking clock runs" % phase)
	game._apply_action("pop_balloons", 1000000, "home-clear")
	_drain_bulk(game)
	game.state.height = 0
	game.state.vertical_speed = 0
	game._physics_process(1.0 / 60.0)
	var start: Vector3 = game.neighbor.position
	for frame in range(300):
		game._physics_process(1.0 / 60.0)
	var halfway: Vector3 = game.neighbor.position
	_check(halfway.z < start.z - 1 and halfway.y < 0.3, "Actual neighbor walks across the garden while countdown runs")
	game._apply_action("add_balloons", 500, "interrupt-home")
	game._physics_process(1.0 / 60.0)
	_check(game.home.phase == "paused" and game.neighbor.position.distance_to(halfway) < 0.025 and game.home.remaining() in [5, 6], "An interrupted return retreats smoothly without teleporting")
	game._apply_action("pop_balloons", 1000, "clear-again")
	_drain_bulk(game)
	game.state.height = 0
	game.state.vertical_speed = 0
	for frame in range(610):
		game._physics_process(1.0 / 60.0)
		if game.home.phase == "locked":
			break
	_check(game.home.phase == "locked" and game._wins == 1 and game.house.position.y == 0, "Actual ten-second return enters a grounded locked victory")
	_check(not game.neighbor.visible and not game.reunion_neighbor.visible, "Garden actor disappears inside before the closed-door reunion reveal")
	_check(game.neighbor.position.distance_to(Vector3(1.1, 0.59, -5.25)) < 0.02, "Walking ends exactly at the front doorway")
	_check(FileAccess.file_exists(game._wins_file), "Victory persists atomically to its own isolated file")
	game._wins = 0
	game._load_wins()
	_check(game._wins == 1, "Victory survives a fresh load without touching gift settings")
	_check(game._apply_action("add_balloons", 250, "after-win", "fixture"), "A LIVE action during victory is retained")
	_check(not game._apply_action("add_balloons", 250, "after-win", "fixture"), "Duplicate queued LIVE event is rejected")
	for frame in range(120):
		game._physics_process(1.0 / 60.0)
	_check(game.state.height == 0 and game._deferred_actions.size() == 1, "Locked house stays grounded despite incoming queued balloons")
	_check(game.reunion_neighbor.visible and game.reunion_neighbor.get_parent() == game.house and game.reunion_neighbor._mode == "hug" and game.spouse._hug_weight > 0.98, "After the door closes the couple embrace together in the upper window")
	_check(game.reunion_neighbor.position.z <= 3.2 and not game.reunion_neighbor._left_thigh.visible and not game.reunion_neighbor._right_thigh.visible, "The reunion stays inside the wall aperture with no legs outside the window")
	for frame in range(100):
		game._physics_process(1.0 / 60.0)
	_check(game.home.phase == "waiting" and game.state.balloons == mini(game.Rules.MAX_BALLOONS, game.Rules.INITIAL_BALLOONS + 250) and game._deferred_actions.is_empty() and game.state._seen.has("after-win"), "Automatic next round consumes the retained action once without exceeding the million-balloon cap")
	_check(not game._apply_action("add_balloons", 250, "after-win"), "Next-round reset cannot replay the retained event")
	game._reset_round()
	_check(game.state.balloons == game.Rules.INITIAL_BALLOONS and game.state.height == 180.0 and game.house.position.y == 180.0 and game.state.weapon_tier == 0 and game.state.weapon_progress == 0 and game._wins == 1 and not game.home.armed, "Manual reset preserves wins and restores the airborne opening with the lowest weapon and no XP")
	_check(not game.reunion_neighbor.visible and game.neighbor.visible and game.spouse.position.is_equal_approx(Vector3(2.05, 4.48, 3.65)), "New round restores one garden actor and the wife at her waiting window")
	_check(game.spouse._hug_weight == 0.0 and game.spouse._wave_weight == 0.0, "A new round cannot retain the prior embrace or victory greeting pose")
	for suffix in ["-settings.json", "-wins.json", "-settings.json.tmp", "-wins.json.tmp"]:
		var file_path: String = prefix + suffix
		if FileAccess.file_exists(file_path):
			DirAccess.remove_absolute(ProjectSettings.globalize_path(file_path))
	var result := {"passed": checks.all(func(check): return check.passed), "checks": checks, "syntheticOnly": true}
	var file := FileAccess.open(game._qa_path("home.json"), FileAccess.WRITE)
	file.store_string(JSON.stringify(result, "  "))
	file.close()
	print("BALLOON_HOME ", JSON.stringify(result))
	await game._quit_cleanly(0 if result.passed else 1)
