extends SceneTree
const Rules = preload("res://mod/flight_state.gd")
var checks: Array[Dictionary] = []
var bulk_drains_completed := true
func _initialize() -> void:
	_run.call_deferred()
func _check(ok: bool, label: String) -> void:
	checks.append({"name": label, "passed": ok})
	if not ok:
		push_error(label)
func _advance(game: Node, seconds: float) -> void:
	for i in range(ceili(seconds / 0.05)):
		game.action_fx._process(0.05)
		game._physics_process(0.05)
		game.cloud._physics_process(0.05)
func _drain_bulk(game: Node) -> void:
	var steps := 0
	while not game.cloud._queued_blasts.is_empty() and steps < 15000:
		game.cloud._physics_process(1.0 / 60.0)
		steps += 1
	bulk_drains_completed = bulk_drains_completed and game.cloud._queued_blasts.is_empty()
func _run() -> void:
	create_timer(40.0).timeout.connect(func(): quit(2))
	var rule := Rules.new()
	for action in Rules.SPECIAL_ACTIONS:
		_check(not rule.apply_action(action, 0) and not rule.apply_action(action, 2), action + " rejects ambiguous quantities")
	var game = load("res://mod/main.tscn").instantiate()
	var prefix := "user://special-action-qa-%d" % OS.get_process_id()
	game._settings_file = prefix + ".json"
	game._wins_file = prefix + "-wins.json"
	game._socket_retry = 1000000.0
	root.add_child(game)
	current_scene = game
	game.set_process(false)
	game.set_physics_process(false)
	game.player.set_blocked(true)
	game.player.set_process(false)
	game.player.set_physics_process(false)
	game.cloud.set_physics_process(false)
	game.pellets.set_physics_process(false)
	game.helpers.enabled = false
	game.action_fx.set_process(false)
	_check(game.ACTIONS.size() == 8 and game._action_tester._action.item_count == 8, "All eight actions are available in the normal B menu")
	_check(game._apply_action("pop_balloons", 123, "bomb-exact", "", {}, true), "Bomb action is accepted")
	_check(game.state.balloons == 1000000 and game._pending_animations.size() == 1, "Bomb damage waits for visible impact")
	_check(not game._apply_action("pop_balloons", 123, "bomb-exact", "", {}, true), "Duplicate is blocked while its bomb is in flight")
	_advance(game, 0.75)
	_drain_bulk(game)
	_check(game.state.balloons == 999877 and game.state.popped == 123 and game.cloud.count == 999877, "Bomb impact removes exactly the configured logical count")
	_check(not game._apply_action("pop_balloons", 123, "bomb-exact", "", {}, true), "Duplicate remains blocked after impact")
	game._apply_action("add_balloons", 70, "add-exact", "", {}, true)
	_advance(game, 0.3)
	_check(game.state.balloons == 999877, "Incoming balloons do not count before joining the bunch")
	_advance(game, 0.4)
	_check(game.state.balloons == 999947 and game.cloud.count == 999947, "Incoming balloons add exactly seventy once")
	game._apply_action("add_balloons", 1000, "add-cap", "", {}, true)
	_advance(game, 0.75)
	_check(game.state.balloons == 1000000, "Animated addition respects the million-balloon capacity")
	game._apply_action("pop_all", 1, "sky-rocket", "", {}, true)
	_advance(game, 0.6)
	_check(game.state.balloons == 1000000 and game.action_fx.pending_count() == 1, "All-pop rocket has a separate visible descent")
	_advance(game, 0.6)
	_check(game.state.balloons == 0 and game.cloud.count == 0, "Rocket impact clears every remaining balloon")
	game._reset_round()
	_check(not game._apply_action("pop_all", 1, "sky-rocket"), "A reset cannot replay the all-pop gift")
	game.state.apply_action("upgrade_weapon", 3)
	game.player.set_tier(3)
	game.state.height = 80
	game.house.position.y = 80
	var wins: int = game._wins
	game._apply_action("pop_balloons", 100, "before-restart", "", {}, true)
	var stale_token: String = game._pending_animations.keys()[0]
	_check(game._apply_action("restart_round", 1, "restart-1"), "Restart gift is accepted immediately")
	_check(game.state.balloons == 1000000 and game.state.weapon_tier == 0 and game.state.weapon_progress == 0 and game.state.height == 180.0 and game._wins == wins, "Explicit restart restores the lowest weapon and airborne million while preserving WIN")
	game._on_action_impact(stale_token)
	_check(game.state.balloons == 1000000, "Canceled old impact token cannot damage the new round")
	_advance(game, 0.75)
	_drain_bulk(game)
	_check(game.state.balloons == 999900 and game._pending_animations.is_empty(), "Accepted in-flight delivery survives restart and applies once under its new token")
	_check(not game._apply_action("restart_round", 1, "restart-1"), "Restart event stays idempotent after resetting state")
	game._reset_round()
	game.state.height = 180
	game.house.position.y = 180
	game._apply_action("upgrade_weapon", 4, "win-weapon-fixture")
	game._apply_action("pop_balloons", 17, "win-xp-fixture")
	_drain_bulk(game)
	var kept_tier: int = game.state.weapon_tier
	var kept_xp: int = game.state.weapon_progress
	_check(kept_tier == 4 and kept_xp == 17, "WIN fixture enters with a nonzero weapon tier and real pop-earned XP")
	game.helpers.summon({"username": "test-only"}, 1)
	_check(game._apply_action("grant_win", 1, "gift-win-1"), "WIN action starts automatically")
	_check(game._wins == wins + 1 and game.state.balloons == 0 and game.helpers.active_count() == 0 and game._forced_win, "WIN awards exactly one immediately and clears balloons/helpers")
	_check(game.player.controls_blocked and game.overview.current, "WIN uses the dedicated follow camera")
	_check(not game._apply_action("grant_win", 1, "gift-win-1"), "WIN replay cannot award a second point")
	game._apply_action("add_balloons", 200, "during-win-add", "", {}, true)
	game._apply_action("pop_balloons", 50, "during-win-pop", "", {}, true)
	_check(game._deferred_actions.size() == 2 and game.state.balloons == 0, "Other gift actions wait safely during the WIN animation")
	_advance(game, 2.25)
	_check(game.state.height == 0.0 and game.home.route > 0.0 and game.home.route < 0.1, "WIN descends smoothly then begins the original garden walk")
	_advance(game, 10.0)
	_check(game.home.phase == "locked" and game._wins == wins + 1 and not game.neighbor.visible, "Door entry completes without a second natural WIN award")
	_advance(game, 0.8)
	_check(game.reunion_neighbor.visible, "The neighbor appears indoors beside his spouse for the reunion")
	_advance(game, 3.4)
	_drain_bulk(game)
	_check(not game._forced_win and game._wins == wins + 1 and game._deferred_actions.is_empty() and game._pending_animations.is_empty(), "WIN celebration returns cleanly and drains deferred actions")
	_check(game.state.balloons == 999950 and game.cloud.count == 999950, "Deferred add/pop deliveries apply exact bounded quantities in the next round")
	_check(game.state.weapon_tier == kept_tier and game.state.weapon_progress == kept_xp + 50, "Normal WIN preserves weapon and XP before applying the next round's deferred pops")
	_check(game.player.camera.current and not game.overview.current, "Original player camera is restored after the cinematic")
	var saved: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(game._wins_file))
	_check(saved.schemaVersion == 1 and int(saved.wins) == wins + 1, "WIN gift is stored using the existing atomic schema")
	game._apply_action("grant_win", 1, "gift-win-2")
	game._apply_action("restart_round", 1, "interrupt-win")
	_check(not game._forced_win and game._wins == wins + 2 and game.state.balloons == 1000000 and game.state.weapon_tier == 0 and game.state.weapon_progress == 0 and game.state.height == 180.0, "Explicit restart interrupts WIN, resets progression and restores altitude without losing its awarded point")
	for i in range(100):
		game._apply_action("pop_balloons", 1, "dense-%d" % i, "", {}, true)
	_check(game.action_fx.pending_count() <= 16 and game._pending_animations.size() <= 16, "Dense action bursts keep the fixed presentation bound")
	_advance(game, 1.0)
	_drain_bulk(game)
	_check(game.state.balloons == 999900 and game._pending_animations.is_empty(), "Presentation saturation does not drop or double any of a hundred actions")
	game._reset_round()
	game._set_panel(true)
	game._action_tester._action.select(1)
	game._action_tester._select_action(1)
	game._action_tester._amount.get_line_edit().text = "7"
	game._action_tester._button.pressed.emit()
	_check(game._action_tester._result.text.contains("animasyon") and game.state.balloons == 1000000, "Manual Dene reports an animation as pending")
	_advance(game, 0.75)
	_drain_bulk(game)
	_check(game._action_tester._result.text.contains("uygulanan 7") and game.state.balloons == 999993 and game._manual_tests.is_empty(), "Manual Dene reports actual application only at impact")
	for suffix in [".json", ".json.tmp", "-wins.json", "-wins.json.tmp"]:
		DirAccess.remove_absolute(ProjectSettings.globalize_path(prefix + suffix))
	_check(bulk_drains_completed, "Every accepted bulk action completes within the bounded fixture drain")
	var result := {"passed": checks.all(func(c): return c.passed), "checks": checks, "syntheticOnly": true, "realLiveTested": false}
	FileAccess.open(game._qa_path("special-actions.json"), FileAccess.WRITE).store_string(JSON.stringify(result, "  "))
	print("BALLOON_SPECIAL_ACTIONS ", JSON.stringify(result))
	await game._quit_cleanly(0 if result.passed else 1)
