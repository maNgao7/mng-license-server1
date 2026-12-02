extends SceneTree

const Rules = preload("res://mod/flight_state.gd")

var checks: int = 0
var failures: Array[String] = []

func _initialize() -> void:
	_run.call_deferred()

func _check(value: bool, message: String) -> void:
	checks += 1
	if not value:
		failures.append(message)
		push_error(message)

func _thresholds() -> void:
	var state: Rules = Rules.new()
	_check(state.weapon_tier == 0 and state.weapon_progress == 0 and state.weapon_target() == 20 and state.weapon_progress_ratio() == 0.0, "Opening has an empty first-level XP bar")
	state.apply_action("add_balloons", 1000)
	_check(state.weapon_progress == 0 and state.popped == 0 and state.revision == 1, "Adding balloons grants no XP and keeps one action revision")
	_check(Rules.WEAPON_POP_TARGETS == [20, 400, 1600, 4000, 8000, 14000, 24000, 40000, 60000], "All nine requested incremental progression targets are preserved")
	var cumulative := [20, 420, 2020, 6020, 14020, 28020, 52020, 92020, 152020]
	var total_popped: int = 0
	for tier in range(Rules.WEAPON_POP_TARGETS.size()):
		var target: int = Rules.WEAPON_POP_TARGETS[tier]
		# Later tiers require real additions between pops; one opening is only 1m.
		state.apply_action("add_balloons", Rules.MAX_BALLOONS)
		var previous_revision: int = state.revision
		_check(state.weapon_target() == target, "Tier %d exposes its own threshold" % tier)
		state.apply_action("pop_balloons", target - 1)
		total_popped += target - 1
		_check(state.weapon_tier == tier and state.weapon_progress == target - 1 and is_equal_approx(state.weapon_progress_ratio(), float(target - 1) / target), "Tier %d does not upgrade below its threshold" % tier)
		state.apply_action("pop_balloons", 1)
		total_popped += 1
		_check(state.weapon_tier == tier + 1 and state.weapon_progress == 0 and state.popped == total_popped and state.revision == previous_revision + 2, "Tier %d spends exactly its threshold without extra revisions" % tier)
		_check(total_popped == cumulative[tier], "Tier %d has the expected cumulative threshold" % tier)
	_check(state.weapon_tier == Rules.MAX_WEAPON_TIER and state.weapon_target() == 0 and state.weapon_progress_ratio() == 1.0, "Max tier exposes a completed bar with no further target")

func _carry_and_limits() -> void:
	var state: Rules = Rules.new()
	state.apply_action("pop_balloons", 25)
	_check(state.weapon_tier == 1 and state.weapon_progress == 5 and is_equal_approx(state.weapon_progress_ratio(), 0.0125), "Excess XP carries into the next level")
	state.apply_action("pop_balloons", 2050)
	_check(state.weapon_tier == 3 and state.weapon_progress == 55 and state.popped == 2075 and state.revision == 2, "One pop spends multiple increasing thresholds and retains the remainder")
	state = Rules.new()
	state.balloons = 320 # Small remaining-bunch fixture, independent of opening size.
	state.apply_action("pop_balloons", Rules.MAX_BALLOONS)
	_check(state.balloons == 0 and state.popped == 320 and state.weapon_tier == 1 and state.weapon_progress == 300 and state.revision == 1, "Over-request earns XP only for the 320 remaining balloons")
	state.apply_action("pop_balloons", 1, "empty-pop")
	_check(state.popped == 320 and state.weapon_tier == 1 and state.weapon_progress == 300 and state.revision == 2, "An accepted empty pop grants no XP and keeps existing revision semantics")
	state.apply_action("add_balloons", 1)
	var previous_revision: int = state.revision
	_check(not state.apply_action("pop_balloons", 1, "empty-pop") and state.balloons == 1 and state.revision == previous_revision, "Empty-pop IDs cannot be reused after balloons arrive")
	state = Rules.new()
	state.apply_action("add_balloons", Rules.MAX_BALLOONS)
	state.apply_action("pop_balloons", Rules.MAX_BALLOONS)
	_check(state.balloons == 0 and state.popped == Rules.MAX_BALLOONS and state.weapon_tier == Rules.MAX_WEAPON_TIER and state.weapon_progress == 0 and state.revision == 2 and state.weapon_progress_ratio() == 1.0, "A million actual pops reach the dual rocket and discard excess XP")
	state.apply_action("add_balloons", 1)
	state.apply_action("pop_balloons", 1)
	_check(state.weapon_progress == 0 and state.popped == Rules.MAX_BALLOONS + 1, "Further max-tier pops keep counting without accumulating XP")
	previous_revision = state.revision
	_check(not state.apply_action("pop_balloons", 0) and not state.apply_action("pop_balloons", -1) and not state.apply_action("pop_balloons", Rules.MAX_BALLOONS + 1) and not state.apply_action("unknown", 1), "Invalid actions remain rejected")
	_check(state.revision == previous_revision and state.weapon_progress == 0, "Rejected actions do not change revision or XP")

func _replay_and_reset() -> void:
	var state: Rules = Rules.new()
	_check(state.apply_action("pop_balloons", 25, "delivered-pop"), "First configured pop is accepted")
	_check(not state.apply_action("pop_balloons", 25, "delivered-pop"), "Duplicate pop is rejected")
	_check(state.balloons == Rules.INITIAL_BALLOONS - 25 and state.popped == 25 and state.weapon_tier == 1 and state.weapon_progress == 5 and state.revision == 1, "Duplicate action changes no balloons, pop count, XP, tier or revision")
	state.apply_action("upgrade_weapon", 2, "delivered-upgrade")
	state.apply_action("pop_balloons", 7, "later-pop")
	state.reset_round(true)
	_check(state.balloons == Rules.INITIAL_BALLOONS and state.height == 180.0 and state.vertical_speed == 0.0 and state.popped == 0 and state.weapon_tier == 3 and state.weapon_progress == 7 and state.revision == 4, "Successful-round reset restores the airborne opening and preserves tier and XP")
	_check(not state.apply_action("pop_balloons", 25, "delivered-pop") and not state.apply_action("upgrade_weapon", 2, "delivered-upgrade") and not state.apply_action("pop_balloons", 7, "later-pop"), "Round reset retains delivered IDs for pops and explicit upgrades")
	_check(state.weapon_tier == 3 and state.weapon_progress == 7 and state.popped == 0 and state.revision == 4, "Replays after a successful round cannot change preserved progression")
	_check(state.apply_action("restart_round", 1, "explicit-restart") and state.weapon_tier == 0 and state.weapon_progress == 0 and state.height == 180.0 and state.revision == 5, "Explicit restart clears the weapon and XP while restoring 180-metre altitude")
	_check(not state.apply_action("pop_balloons", 25, "delivered-pop") and not state.apply_action("restart_round", 1, "explicit-restart"), "Explicit restart also preserves replay protection")
	_check(state.apply_action("pop_balloons", 20, "new-round-pop") and state.weapon_tier == 1 and state.weapon_progress == 0 and state.revision == 6, "Fresh events can progress after an explicit restart")

func _explicit_tiers() -> void:
	var state: Rules = Rules.new()
	state.apply_action("pop_balloons", 19)
	state.apply_action("downgrade_weapon", 1, "floor-noop")
	_check(state.weapon_tier == 0 and state.weapon_progress == 19 and state.revision == 2, "A tier-floor no-op preserves current XP and still counts as an action")
	state.apply_action("upgrade_weapon", 2, "gift-upgrade")
	_check(state.weapon_tier == 2 and state.weapon_progress == 0 and state.weapon_target() == Rules.WEAPON_POP_TARGETS[2] and state.revision == 3, "Explicit multi-tier upgrade clears current XP")
	state.apply_action("pop_balloons", 99)
	_check(not state.apply_action("upgrade_weapon", 2, "gift-upgrade") and state.weapon_tier == 2 and state.weapon_progress == 99 and state.revision == 4, "Duplicate explicit upgrade cannot clear newly earned XP")
	state.apply_action("downgrade_weapon", 1, "gift-downgrade")
	_check(state.weapon_tier == 1 and state.weapon_progress == 0 and state.weapon_target() == 400, "Explicit downgrade clears XP that could immediately undo it")
	state.apply_action("pop_balloons", 1)
	_check(state.weapon_tier == 1 and state.weapon_progress == 1, "First pop after downgrade does not restore the old tier")
	_check(not state.apply_action("downgrade_weapon", 1, "gift-downgrade") and state.weapon_progress == 1 and state.revision == 6, "Duplicate downgrade cannot clear new XP or increment revision")
	state.apply_action("upgrade_weapon", Rules.MAX_BALLOONS)
	state.apply_action("upgrade_weapon", 1)
	_check(state.weapon_tier == 9 and state.weapon_progress == 0 and state.revision == 8, "Explicit upgrades are bounded at the tenth weapon")
	state.apply_action("downgrade_weapon", 1)
	state.apply_action("pop_balloons", 1)
	_check(state.weapon_tier == 8 and state.weapon_progress == 1 and state.weapon_target() == 60000, "Downgrade from dual rocket starts single-rocket XP afresh")
	state.apply_action("downgrade_weapon", 1)
	_check(state.weapon_tier == 7 and state.weapon_progress == 0 and state.weapon_target() == 40000, "War machine uses its incremental rocket target after downgrade")
	state.apply_action("downgrade_weapon", 1)
	state.apply_action("pop_balloons", 1)
	_check(state.weapon_tier == 6 and state.weapon_progress == 1 and state.weapon_target() == 24000, "Downgrade from the war machine starts dual-minigun XP afresh")
	state.apply_action("downgrade_weapon", 1)
	_check(state.weapon_tier == 5 and state.weapon_progress == 0 and state.weapon_target() == 14000, "Downgrade to the original minigun starts its incremental target without restoring old XP")
	state.apply_action("downgrade_weapon", 1)
	_check(state.weapon_tier == 4 and state.weapon_progress == 0 and state.weapon_target() == 8000, "Inserted dual shotgun starts its own progression without old minigun XP")
	state.apply_action("downgrade_weapon", Rules.MAX_BALLOONS)
	_check(state.weapon_tier == 0 and state.weapon_progress == 0 and state.weapon_target() == 20, "Explicit multi-tier downgrade is bounded at zero and clears XP")

func _game_entry() -> void:
	var game: Variant = load("res://mod/main.tscn").instantiate()
	var prefix: String = "user://progression-qa-%d" % OS.get_process_id()
	game._settings_file = prefix + ".json"
	game._wins_file = prefix + "-wins.json"
	game._socket_retry = 1000000.0
	root.add_child(game)
	current_scene = game
	# Exercise the normal scene without polling a local bridge or starting LIVE.
	game.set_process(false)
	game.set_physics_process(false)
	game.cloud.set_physics_process(false)
	await physics_frame
	_check(game.state.weapon_tier == 0 and game.state.weapon_progress == 0 and game.state.balloons == Rules.INITIAL_BALLOONS, "Normal game entry starts at tier zero with no XP")
	# The small bunch stays one-to-one. A piercing pellet now earns progression
	# for every real contact along its path, rather than only its first balloon.
	game.state.balloons = 320
	game.cloud.reset_cloud(320)
	_check(game._apply_action("pop_balloons", 19, "configured-pop") and game.state.weapon_progress == 0 and game.state.balloons == 320, "Normal configured pop waits for actual visible removals before granting XP")
	var bulk_steps := 0
	while not game.cloud._queued_blasts.is_empty() and bulk_steps < 15000:
		game.cloud._physics_process(1.0 / 60.0)
		bulk_steps += 1
	_check(game.cloud._queued_blasts.is_empty() and game.state.weapon_progress == 19 and game.state.balloons == 301, "Budgeted configured pop grants XP for exactly nineteen actual removals")
	var previous_revision: int = game.state.revision
	_check(not game._apply_action("pop_balloons", 19, "configured-pop") and game.state.revision == previous_revision, "Normal configured pop path rejects repeated delivery")
	var highest: Vector3 = game.cloud.centers[0]
	for center: Vector3 in game.cloud.centers:
		if center.y > highest.y:
			highest = center
	var target: Vector3 = game.cloud.to_global(highest)
	var observed := {"pops": 0}
	game.pellets.balloon_hit.connect(func(_point: Vector3, _color: Color, amount: int): observed.pops += amount)
	_check(game.pellets.fire(target + Vector3.UP * 2.0, Vector3.DOWN, 0), "Normal projectile pool accepts a player pellet")
	await create_timer(0.15).timeout
	_check(observed.pops > 0 and game.state.popped == 19 + observed.pops and game.state.weapon_tier == 1 and game.state.weapon_progress == observed.pops - 1 and game.state.revision == previous_revision + observed.pops, "Real piercing contacts complete the level and carry every additional hit through the normal handler")
	_check(game.state.balloons == game.cloud.count and game.state.balloons == 320 - game.state.popped, "Player piercing hits keep logical and visible cloud totals aligned")
	game.player.set_window_focused(true)
	game.player.resume_controls()
	# The normal opening now flies. Explicitly land this walking fixture so the
	# original native forward-movement regression still exercises ground mode.
	game.player._set_flying(false)
	game.player.global_position.y = 1.5
	game.player.velocity = Vector3.ZERO
	await physics_frame
	var before: Vector3 = game.player.global_position
	Input.action_press("move_forward")
	await create_timer(0.15).timeout
	Input.action_release("move_forward")
	var after: Vector3 = game.player.global_position
	_check(Vector2(after.x - before.x, after.z - before.z).length() > 0.1 and not game.player.flying, "Native forward movement remains active after pop-driven leveling")
	game._preferences_timer.stop()
	for suffix: String in [".json", ".json.tmp", "-wins.json", "-wins.json.tmp"]:
		if FileAccess.file_exists(prefix + suffix):
			DirAccess.remove_absolute(ProjectSettings.globalize_path(prefix + suffix))
	var result: Dictionary = {"passed": failures.is_empty(), "checks": checks, "failures": failures, "syntheticOnly": true, "liveEventsTested": false}
	print("BALLOON_PROGRESSION ", JSON.stringify(result))
	await game._quit_cleanly(0 if failures.is_empty() else 1)

func _run() -> void:
	create_timer(20.0).timeout.connect(func(): quit(1))
	_thresholds()
	_carry_and_limits()
	_replay_and_reset()
	_explicit_tiers()
	if "--state-only" in OS.get_cmdline_user_args():
		var result := {"passed": failures.is_empty(), "checks": checks, "failures": failures, "syntheticOnly": true, "liveEventsTested": false, "stateOnly": true}
		print("BALLOON_PROGRESSION ", JSON.stringify(result))
		quit(0 if failures.is_empty() else 1)
		return
	await _game_entry()
