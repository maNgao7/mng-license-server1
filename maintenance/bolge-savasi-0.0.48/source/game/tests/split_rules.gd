extends SceneTree

const SplitWar: GDScript = preload("res://scripts/domain/split_war.gd")

var _checks: int = 0
var _failures: int = 0


func _init() -> void:
	call_deferred("_run")


func _run() -> void:
	_test_membership_and_routing()
	_test_burst_and_settings()
	_test_equal_teams()
	_test_front_progression()
	_test_boundary_hold()
	_test_field_time_does_not_award()
	_test_checkpoint()
	_test_milestones()
	_test_siege_progression()
	_test_siege_damage()
	_test_siege_migration()
	_test_siege_last_soldier()
	_test_relief_and_rounds()
	_test_defended_castle()
	_test_starting_troops()
	_test_broadcast_reset()
	_test_opening_and_users()
	_test_separate_gift_rows()
	_test_field()
	print("RealmSplitWar rules: %d checks, %d failures" % [_checks, _failures])
	quit(1 if _failures > 0 else 0)


func _check(condition: bool, message: String) -> void:
	_checks += 1
	if not condition:
		_failures += 1
		printerr("FAIL (check %d): %s" % [_checks, message])


func _test_membership_and_routing() -> void:
	var war: SplitWar = SplitWar.new()
	war.setup(300.0)
	var initial: Dictionary = war.state()
	_check(initial.phase == "ready" and initial.frontline == 0.0 and initial.winner == 0, "setup centers a ready front")
	for message: String in ["red", "blue", "kırmızı", "mavi", "katıl", "#1", "12", "01", "0", "3", "1 2"]:
		_check(not war.chat(message, "viewer"), "non-choice comment %s is ignored" % message)
	_check(not war.chat("1", " @"), "a choice needs a viewer identifier")
	_check(war.chat(" 2 ", "@Viewer") and war.chat("1", "another"), "only 1 and 2 select teams")
	_check(not war.chat("1", "viewer") and not war.chat("2", "VIEWER"), "first choice wins for a normalized viewer")
	var joined: Dictionary = war.state()
	_check(joined.red.members == 1 and joined.blue.members == 1, "membership counts are independent")
	_check(joined.red.troops == 0 and joined.blue.troops == 0 and joined.red.gifts == 0 and joined.blue.gifts == 0, "chat creates membership only")
	_check(not war.gift("Rose", 1, "same") and not war.gift("5654", 1, "same") and war.state() == joined, "only the two numeric gift IDs are accepted")
	_check(not war.gift("5655", 0, "same") and not war.gift("5655", -1, "same") and not war.gift("5655", 1, " "), "invalid counts and missing receipts are rejected")
	_check(war.gift("5655", 3, "same") and war.gift("5269", 2, "blue"), "gifts route by ID with no viewer or region argument")
	var gifted: Dictionary = war.state()
	_check(not war.gift("5655", 9, "same") and not war.gift("5269", 9, "same") and war.state() == gifted, "the same receipt cannot pay twice or on both sides")
	_check(gifted.red.troops == 0 and gifted.blue.troops == 0 and gifted.red.gifts == 3 and gifted.blue.gifts == 2, "gift counters use the normalized quantity")
	var anonymous: SplitWar = SplitWar.new()
	_check(anonymous.gift("5655", 3, "same") and anonymous.gift("5269", 2, "blue"), "gifts are accepted without any chat membership")
	_check(anonymous.state().red.troops == gifted.red.troops and anonymous.state().blue.troops == gifted.blue.troops, "membership cannot modify gift routing or strength")
	_check(anonymous.state().red.members == 0 and anonymous.state().blue.members == 0, "gifts cannot enroll viewers")
	_check(gifted.size() == 11 and gifted.red.size() == 10 and gifted.blue.size() == 10 and gifted.red.has_all(["gift_id","castle_hp","castle_max_hp"]) and gifted.blue.has_all(["gift_id","castle_hp","castle_max_hp"]), "state exposes only the public aggregate fields")
	gifted.red.troops = 100
	_check(war.state().red.troops == 0, "callers cannot mutate rules through a snapshot")
	war.tick(1000.0)
	_check(war.state().phase == "ready" and war.state().frontline == 0.0, "time, membership, and gifts cannot start combat")
	_check(war.start() and not war.start() and war.state().phase_elapsed == 0.0, "manual start begins the battle clock once")
	war.reset()
	_check(war.state().phase == "ready" and war.state().red.troops == 0 and war.state().red.members == 0 and war.state().red.gifts == 3, "reset clears battle without clearing the gift bar")
	_check(not war.gift("5655", 3, "same") and war.gift("5655", 3, "new"), "reset keeps receipt history and accepts a genuinely new gift")
	_check(war.chat("1", "viewer"), "a viewer can choose again in a clean round")
	war.reset()
	_check(war.gift("5655", 100, "hundred") and war.state().red.troops == 0 and war.settle_bar_rewards() and war.state().red.troops == 100, "100 roses advance the bar, then its milestone grants exactly 100 soldiers")


func _test_burst_and_settings() -> void:
	var war: SplitWar = SplitWar.new()
	war.setup(300.0, {"tank_threshold": 250, "helicopter_threshold": 625, "jet_threshold": 1250})
	_check(war.add_troops(1250,0), "manual red troop grant works independently")
	var red: Dictionary = war.state().red
	_check(red.troops == 1250 and red.tank == 5 and red.helicopter == 2 and red.jet == 1, "vehicle thresholds use current troops")
	war.configure({"tank_threshold": 0, "helicopter_threshold": 500.5, "jet_threshold": 2500})
	_check(war.add_troops(0,2000), "manual blue troop grant works independently")
	var configured: Dictionary = war.state()
	_check(configured.red.troops == 1250 and configured.red.tank == 5 and configured.red.helicopter == 2 and configured.red.jet == 0, "configuration preserves past grants and applies valid threshold changes")
	_check(configured.blue.troops == 2000, "manual blue troop grant applies the exact amount")
	war.setup(300.0)
	var burst_accepted: bool = true
	var replays_rejected: bool = true
	for i: int in range(1024):
		var gift_id: String = "5655" if i % 2 == 0 else "5269"
		var receipt: String = "burst:%d" % i
		burst_accepted = war.gift(gift_id, 1000000, receipt) and burst_accepted
		replays_rejected = not war.gift(gift_id, 1000000, receipt) and replays_rejected
	var burst: Dictionary = war.state()
	_check(burst_accepted and replays_rejected and burst.red.gifts == 512000000 and burst.red.troops == 0, "large batches update only the gift bar and block all replays")
	_check(burst.red.gift_id=="5655" and burst.blue.gift_id=="5269","independent gift identities")
	burst.red.erase("gift_id")
	burst.blue.erase("gift_id")
	_check(burst.red == burst.blue and burst.phase == "ready", "bursts are symmetric and leave manual start in control")
	_check(war.gift("5269", 9223372036854775807, "limit"), "an extreme count cannot overflow multiplication")
	_check(war.state().blue.troops == 0 and war.state().blue.gifts == war.MAX_COUNTER, "counters saturate at the JSON-safe integer limit")


func _test_equal_teams() -> void:
	var war: SplitWar = SplitWar.new()
	war.setup(300.0)
	war.chat("1", "red-viewer")
	war.gift("5655", 30, "red")
	war.gift("5269", 30, "blue")
	war.add_troops(3000,3000)
	war.start()
	war.tick(2.0)
	var battle: Dictionary = war.state()
	_check(battle.frontline == 0.0 and battle.red.troops == battle.blue.troops and battle.red.troops < 3000, "equal armies exchange equal losses without moving the front")
	_check(battle.red.tank == 6 and battle.blue.jet == 1 and battle.red.gifts == 30, "vehicle grants survive infantry losses and the gift tally stays cumulative")
	war.tick(war.BATTLE_SECONDS - 2.0)
	var result: Dictionary = war.state()
	_check(result.winner == 0 and result.phase == "battle" and result.red.castle_hp == 1000, "time alone cannot break a castle")
	war.reset()
	war.configure({"west_gift_id":"5827","east_gift_id":"5593","gift_troops":70})
	_check(not war.gift("5655",100,"old") and war.gift("5827",100,"new") and not war.gift("5827",100,"new"), "only selected gift counts once")
	_check(war.settle_bar_rewards() and war.state().red.troops == 70, "custom amount to west")
	war.start()
	war.tick(125.0)
	_check(war.state().red.wins == 1 and war.state().blue.castle_hp == 0, "west wins by razing east")
	_check(not war.start() and not war.chat("2","late") and war.gift("5593",1,"late") and not war.settle_bar_rewards(), "live bar remains open at victory")
	war.tick(5.0)
	_check(war.state().red.wins == 1, "no repeat score")


func _test_front_progression() -> void:
	var red: SplitWar = SplitWar.new()
	var blue: SplitWar = SplitWar.new()
	red.setup(300.0)
	blue.setup(300.0)
	red.add_troops(100000,0)
	blue.add_troops(0,100000)
	red.start()
	blue.start()
	red.tick(4.0)
	for i: int in range(40):
		blue.tick(0.1)
	var east: float = red.state().frontline
	_check(east > 0.0 and east <= 6.001 and is_equal_approx(east, -blue.state().frontline), "opposite forces advance at mirrored and bounded rates across frame partitions")
	_check(red.state().revision == blue.state().revision and red.state().phase_elapsed == 4.0, "fixed steps carry fractions and produce the same revision")
	red.add_troops(0,200000)
	red.tick(4.0)
	_check(red.state().frontline < east and red.state().phase == "battle", "a stronger counterforce pushes the front back gradually")
	blue.tick(1000000000.0)
	_check(blue.state().frontline == -150.0 and blue.state().winner == SplitWar.BLUE and blue.state().phase == "result", "a decisive advance clamps at the edge and wins for blue")
	red.tick(200.0)
	_check(red.state().winner == 0 and red.state().red.castle_hp > 0, "control alone never awards a win")
	var before: Dictionary = red.state()
	for delta: float in [NAN, INF, -1.0, 0.0]:
		red.tick(delta)
	_check(red.state() == before, "invalid or zero tick cannot corrupt state")


func _test_boundary_hold() -> void:
	var war: SplitWar = SplitWar.new()
	war.setup(300.0)
	war.add_troops(0, 220)
	war.start()
	war.tick(40.0, true)
	_check(war.state().frontline == -150.0 and war.state().hold_remaining == 0.0, "empty territory advances to the boundary but waits for the field formation")
	war.tick(.25, true, SplitWar.BLUE)
	_check(war.state().hold_remaining == 10.0 and war.state().hold_team == SplitWar.BLUE, "blue starts ten seconds on reaching the boundary")
	war.tick(5.0, true, SplitWar.BLUE)
	var saved: Dictionary=JSON.parse_string(JSON.stringify(war.checkpoint()))
	_check(saved.version == 9 and saved.castle_hp[0] == 500 and not saved.single_gift, "classic retains v9 and 25 HP per quarter second")
	var restored: SplitWar = SplitWar.new()
	var v5 := saved.duplicate(true)
	v5.version = 5
	v5.erase("castle_hp")
	v5.erase("gift_ids")
	v5.settings.erase("gift_troops")
	_check(restored.restore(v5) and restored.state().red.castle_hp == 500, "old countdown migrates into damage")
	_check(restored.restore(saved) and restored.state().hold_remaining == 5.0 and restored.state().red.castle_hp == 500, "boundary countdown survives current checkpoint")
	war.gift("5655", 100, "defense")
	_check(war.settle_bar_rewards() and war.state().hold_remaining == 0.0 and war.advance_team() == 0 and war.state().red.castle_hp == 500, "earned gift support cancels the countdown immediately")
	war.tick(5.0, true, SplitWar.BLUE)
	_check(war.state().phase == "battle" and war.state().blue.wins == 0, "continued fighting does not award a victory")
	restored.tick(4.75, true, SplitWar.BLUE)
	_check(restored.state().phase == "battle" and restored.state().hold_remaining == .25, "no award before the final step")
	restored.tick(.25, true, SplitWar.BLUE)
	restored.tick(20.0, true, SplitWar.BLUE)
	_check(restored.state().phase == "result" and restored.state().winner == SplitWar.BLUE and restored.state().blue.wins == 1, "completed hold awards exactly one victory")
	restored.reset()
	_check(restored.state().blue.wins == 1 and restored.state().hold_team == 0 and restored.state().red.castle_hp == 1000, "wins remain after starting a clean round")
	var old: Dictionary = restored.checkpoint()
	old.version = 4
	_check(war.restore(old) and war.state().phase == "ready" and war.state().blue.wins == 0, "old saved rounds continue to load")


func _test_field_time_does_not_award() -> void:
	var war: SplitWar = SplitWar.new()
	war.setup(300.0)
	war.add_troops(100000, 1000)
	war.start()
	war.tick(war.BATTLE_SECONDS * 3.0, true)
	_check(war.state().phase == "battle" and war.state().winner == 0 and war.state().blue.wins == 0, "field tests cannot award a win from elapsed time")
	_check(war.state().hold_team == 0, "field tests keep the front without a boundary countdown while both forces remain")


func _test_checkpoint() -> void:
	var war: SplitWar = SplitWar.new()
	war.setup(320.0)
	war.chat("2", "private-viewer-key")
	war.gift("5655", 100, "private-receipt")
	war.settle_bar_rewards()
	war.add_troops(15000,15000)
	war.start()
	war.tick(3.125)
	var saved: Dictionary = war.checkpoint()
	var serialized: String = JSON.stringify(saved, "", true, true)
	_check(not serialized.contains("private-viewer-key") and not serialized.contains("private-receipt"), "checkpoint keeps only hashed identifiers")
	var decoded: Dictionary = JSON.parse_string(serialized)
	var restored: SplitWar = SplitWar.new()
	_check(restored.restore(decoded) and restored.state() == war.state(), "JSON checkpoint restores the exact public state")
	_check(not restored.chat("1", "private-viewer-key") and not restored.gift("5269", 100, "private-receipt"), "restored choices and receipts remain idempotent")
	decoded["troops"][0] = 0
	decoded["choices"].clear()
	_check(restored.state() == war.state(), "restore does not retain caller-owned data")
	war.tick(0.125)
	restored.tick(0.125)
	_check(restored.state() == war.state() and restored.state().phase_elapsed == 3.25, "restore retains fractional combat time")
	var before: Dictionary = restored.checkpoint()
	var bad: Dictionary = before.duplicate(true)
	bad["receipts"].append(bad["receipts"][0])
	_check(not restored.restore(bad) and restored.checkpoint() == before, "a malformed receipt list is rejected atomically")
	bad = before.duplicate(true)
	bad["receipts"].resize(war.MAX_RECEIPTS + 1)
	_check(not restored.restore(bad) and restored.checkpoint() == before, "restore rejects a ledger above capacity")
	restored.reset()
	var ready: SplitWar = SplitWar.new()
	_check(ready.restore(restored.checkpoint()) and not ready.gift("5655", 100, "private-receipt"), "a checkpoint saved after reset still blocks old bridge receipts")
	_check(ready.gift("5269", 1, "truly-new") and ready.state().blue.gifts == 1 and ready.state().blue.troops == 0, "a new receipt after restore affects only the bar")


func _test_milestones() -> void:
	var war: SplitWar = SplitWar.new()
	war.setup(300.0)
	war.gift("5655",99,"red-first")
	war.gift("5269",99,"blue-first")
	_check(not war.settle_bar_rewards(),"two incomplete bars remain independent")
	war.gift("5655",202,"red-next")
	_check(war.state().red.troops == 0 and war.state().red.gifts == 301,"gift callback affects only bar")
	_check(war.settle_bar_rewards() and war.state().red.troops == 300 and war.state().blue.troops == 0,"all crossed milestones grant exact team amount")
	_check(not war.settle_bar_rewards(),"settlement is idempotent")
	var previous: Dictionary = war.checkpoint()
	var migrated: Dictionary = previous.duplicate(true)
	migrated.version = 1
	migrated.erase("claimed_bar_milestones")
	var legacy: SplitWar = SplitWar.new()
	_check(legacy.restore(migrated) and legacy.state().red.gifts == 301 and legacy.state().red.troops == 0 and not legacy.settle_bar_rewards(),"migration preserves old bar without regranting old troops")
	var restored: SplitWar = SplitWar.new()
	_check(restored.restore(previous) and not restored.settle_bar_rewards() and restored.state().red.troops == 300,"restart cannot regrant a settled milestone")
	war.start()
	war.tick(war.BATTLE_SECONDS)
	_check(war.gift("5269",1,"blue-after-round") and not war.settle_bar_rewards(),"bar continues while result is shown")
	war.reset()
	_check(war.settle_bar_rewards() and war.state().blue.troops == 100 and war.state().red.troops == 0,"only pending bar milestones carry to the next round")
	war.reset_gifts()
	_check(war.state().blue.gifts == 0 and war.state().blue.troops == 100 and not war.gift("5269",1,"blue-after-round"),"resetting the bar preserves armies and receipts")

func _test_field() -> void:
	var war: RealmSplitWar = SplitWar.new()
	war.setup(300.0)
	war.add_troops(3000,3000)
	_check(not war.field_loss(0,1), "no field losses before battle")
	war.start()
	war.tick(1.5, true)
	_check(war.state().red.troops == 3000, "no duplicate timed casualties on an active field")
	_check(war.field_loss(0, 0, 501) and war.state().red.tank == 6, "crossing a troop threshold keeps armor")
	_check(war.field_loss(0, 1) and war.state().red.tank == 5 and war.state().red.troops == 2499, "armor lost independently")
	_check(war.field_loss(0, 3) and not war.field_loss(0, 3), "no negative stock")
	war.add_troops(500,0)
	_check(war.state().red.tank == 6 and war.state().red.jet == 0, "one fresh threshold grants one additional tank")
	var restored: RealmSplitWar = SplitWar.new()
	_check(restored.restore(JSON.parse_string(JSON.stringify(war.checkpoint()))) and restored.state()==war.state(),"motor pool survives reload")
	var legacy: Dictionary = war.checkpoint()
	legacy.version=3
	legacy.erase("mobilized")
	legacy.erase("destroyed")
	_check(restored.restore(legacy) and restored.state().red.tank==5, "v3 imports surviving army once")

func _test_siege_progression()->void:
	var war:RealmSplitWar=SplitWar.new()
	war.setup(300.0,{"siege_progression":true,"gift_troops":100})
	_check(war.start(false) and not war.has_opening_armies(), "custom simulation starts without opening support")
	for i:int in 3:
		var id:="progress"+str(i)
		_check(war.gift("5655",1,id) and not war.gift("5655",1,id) and war.settle_bar_rewards(),"a gift pays once")
		var west:Dictionary=war.state().red
		_check(west.tank==1 and west.helicopter==int(i>=1) and west.jet==int(i>=2),"staged support %s"%i)
	for step:int in 560:
		war.tick(.25)
		if war.state().phase=="result":break
	_check(war.state().winner==1 and war.state().red.wins==1,"siege wins once")
	war.gift("5269",2,"between")
	_check(not war.restart_if_due() and not war.settle_bar_rewards(),"during collapse the gift waits")
	war.tick(1.99)
	_check(not war.restart_if_due(),"do not restart early")
	var reload_war:RealmSplitWar=SplitWar.new()
	_check(reload_war.restore(war.checkpoint()),"restore during result")
	war=reload_war
	war.tick(.02)
	_check(not war.restart_if_due() and war.next_round() and not war.next_round(),"one Enter restart")
	_check(war.state().red.troops==1000 and war.state().blue.troops==1200 and war.state().red.wins==1 and not war.gift("5269",2,"between"),"late gift enters clean round once")
	_check(war.state().blue.tank==4 and war.state().blue.helicopter==3 and war.state().blue.jet==1, "only the 200 pending soldiers unlock extras")
	var restored:RealmSplitWar=SplitWar.new()
	_check(restored.restore(war.checkpoint()) and restored.state()==war.state(),"save includes gift mode")

func _test_siege_damage() -> void:
	# Times start at first confirmed range, after the acquisition step.
	var timings: Dictionary = {1: 93.75, 100: 44.25, 1000: 30.0, 10000: 20.25, 1000000: 9.75}
	for count: int in timings:
		var attack: RealmSplitWar = SplitWar.new()
		attack.setup(300.0, {"siege_progression": true})
		attack.add_troops(count, 0)
		attack.start(false)
		attack.tick(.25, true, 1)
		var seconds: float = timings[count]
		_check(attack.state().hold_remaining == seconds, "siege duration for %d survivors" % count)
		attack.tick(seconds - .25, true, 1)
		_check(attack.state().phase == "battle" and attack.state().hold_remaining == .25, "no early win for %d" % count)
		attack.tick(.25, true, 1)
		_check(attack.state().winner == 1 and attack.state().red.wins == 1, "last salvo wins for %d" % count)

	var war: RealmSplitWar = SplitWar.new()
	war.setup(300.0, {"siege_progression": true})
	war.start()
	_check(war.state().red.castle_hp == 1000000 and war.state().blue.castle_hp == 1000000, "both opening forts have full default HP")
	war.field_loss(1, 0, 1000)
	war.tick(.75, true, 1)
	_check(war.field_loss(0, 0, 900) and war.state().hold_remaining == 43.75, "casualties change the pending salvo despite opening armor")
	war.tick(.25, true, 1)
	_check(war.state().blue.castle_hp == 982775, "first hit uses 100 survivors")
	war.add_troops(900, 0)
	war.tick(.75, true, 1)
	_check(war.state().blue.castle_hp == 957475, "reinforcements affect only future damage")
	war.configure({"east_hp": 300017})
	_check(war.state().blue.castle_hp == 257492, "changing max HP keeps mixed salvo damage")
	war.tick(.5, true, 1)
	var copy: RealmSplitWar = SplitWar.new()
	_check(copy.restore(JSON.parse_string(JSON.stringify(war.checkpoint()))) and copy.state() == war.state(), "mixed damage and partial salvo round trip")
	_check(copy.field_loss(0, 0, 1000) and copy.state().hold_team == 0 and copy.checkpoint().salvo_phase == 0, "last attacker lost clears the hold immediately")
	copy.add_troops(1, 0)
	copy.tick(.75, true, 1)
	_check(copy.state().blue.castle_hp == 257492, "new squad cannot inherit the unfinished shot")
	copy.tick(.25, true, 1)
	_check(copy.state().blue.castle_hp == 249492, "one survivor deals a fresh salvo")


func _test_siege_migration() -> void:
	var war: RealmSplitWar = SplitWar.new()
	war.setup(300.0, {"siege_progression": true, "west_hp": 1000, "east_hp": 1517})
	war.add_troops(0, 1000)
	war.start(false)
	war.tick(.75, true, 2)
	var old: Dictionary = JSON.parse_string(JSON.stringify(war.checkpoint()))
	old.version = 9
	old.castle_hp = [625, 1492]
	old.hold_steps = 15
	var restored: RealmSplitWar = SplitWar.new()
	_check(restored.restore(old), "v9 mid-salvo save loads")
	var state: Dictionary = restored.state()
	_check(state.red.castle_max_hp == 1000000 and state.red.castle_hp == 625000, "scale legacy default and partial HP proportionally")
	_check(state.blue.castle_max_hp == 1517 and state.blue.castle_hp == 1492, "custom max and previous damage stay exact")
	_check(state.hold_team == 2 and state.hold_remaining == 18.25, "unfinished volley survives migration")
	var v10: Dictionary = old.duplicate(true)
	v10.version = 10
	v10.settings.west_hp = 250000
	v10.castle_hp[0] = 156250
	v10.hold_steps = 3750
	_check(restored.restore(v10) and restored.state() == state, "v10 scales the same damage fraction and preserves the custom side")
	var current: Dictionary = restored.checkpoint()
	_check(current.version == 12 and current.hold_steps == 15000 and current.salvo_phase == 2, "migrated hold matches actual damage")
	_check(restored.restore(current) and restored.state() == state, "migration runs once")
	for source: Dictionary in [v10, current]:
		var empty: Dictionary = source.duplicate(true)
		empty.troops[1] = 0
		empty.mobilized[1] = 0
		_check(not restored.restore(empty) and restored.checkpoint() == current, "reject a hold without attackers since v10")
	var stale: Dictionary = old.duplicate(true)
	stale.troops[1] = 0
	var retired: RealmSplitWar = SplitWar.new()
	_check(retired.restore(stale) and retired.state().hold_team == 0 and retired.checkpoint().salvo_phase == 0 and retired.state().red.castle_hp == 625000, "old last-loss save retains completed damage only")
	for field: String in ["hold_steps", "salvo_phase"]:
		for source: Dictionary in [old, v10, current]:
			var invalid: Dictionary = source.duplicate(true)
			invalid[field] += 1
			_check(not restored.restore(invalid) and restored.checkpoint() == current, "reject inconsistent %s before committing" % field)
	restored.tick(.25, true, 2)
	_check(restored.state().red.castle_hp == 599700, "next hit lands on time with current strength")
	var custom: Dictionary = war.checkpoint()
	custom.version = 10
	_check(restored.restore(custom) and restored.state() == war.state(), "explicit 1,000 in v10 stays custom")
	war.configure({"east_hp": 250000})
	_check(restored.restore(war.checkpoint()) and restored.state() == war.state(), "explicit 250,000 in v11 stays custom")
	v10.erase("salvo_phase")
	v10.hold_team = 0
	v10.hold_steps = 0
	v10.settings.erase("west_hp")
	v10.settings.east_hp = 250000
	v10.castle_hp = [250000, 187500]
	_check(restored.restore(v10) and restored.state().red.castle_hp == 1000000 and restored.state().blue.castle_hp == 750000, "migrate implicit and explicit v10 defaults without a hold")
	v10.phase = "result"
	v10.winner = 2
	v10.wins = [0, 1]
	v10.castle_hp[0] = 0
	_check(restored.restore(v10) and restored.state().red.castle_hp == 0 and restored.state().blue.wins == 1, "migration keeps a fallen castle and its score")
	_check(restored.next_round() and restored.state().red.castle_hp == 1000000 and restored.state().blue.castle_hp == 1000000, "repair migrated forts only on Enter")


func _test_siege_last_soldier()->void:
	for side:int in 2:
		var war:RealmSplitWar=SplitWar.new()
		war.setup(300.0,{"siege_progression":true})
		war.add_troops(389158667,389158667)
		war.start(false)
		var defenders:=1-side
		var key:="blue" if side==0 else "red"
		_check(war.field_loss(defenders,0,389158667),"remove last defenders")
		var defeated:Dictionary=war.state()[key]
		_check(defeated.tank>0 and defeated.helicopter>0 and defeated.jet>0 and war.advance_team()==side+1,"support survives without infantry")
		_check(war.field_loss(defenders,1,1) and war.state()[key].tank==defeated.tank-1 and war.state()[key].jet==defeated.jet,"one specific tank destroyed")
		war.tick(1.0,true,0)
		_check(war.state()[key].castle_hp==1000000,"no siege damage before range")
		war.tick(.75,true,side+1)
		_check(war.state()[key].castle_hp==1000000 and war.state().hold_remaining==7.0,"two substeps cannot skip a volley")
		var copy:RealmSplitWar=SplitWar.new()
		_check(copy.restore(war.checkpoint()) and copy.state()==war.state(),"partial siege tick roundtrip")
		war=copy
		war.tick(.75,true,side+1)
		_check(war.state()[key].castle_hp==900000 and war.state().hold_remaining==6.25,"massive army hits once and prepares the second volley")
		var resumed:RealmSplitWar=SplitWar.new()
		_check(resumed.restore(war.checkpoint()),"mid-siege checkpoint")
		resumed.add_troops((defenders^1)*389158667,defenders*389158667)
		_check(resumed.state()[key].tank>0 and resumed.advance_team()==0,"equal relief halts the siege")
		resumed.tick(.5,true,side+1)
		_check(resumed.state()[key].castle_hp==900000 and resumed.state().hold_team==0 and resumed.checkpoint().salvo_phase==0,"reinforcements interrupt a stale volley")
		resumed.field_loss(defenders,0,389158667)
		resumed.tick(6.75,true,side+1)
		_check(resumed.state()[key].castle_hp==100000 and resumed.state().hold_remaining==.25,"returning attackers need nine new volleys")
		resumed.tick(.25,true,side+1)
		_check(resumed.state().winner==side+1 and resumed.state()[key].castle_hp==0,"resume to exactly one destruction")

func _test_opening_and_users()->void:
	var war:RealmSplitWar=SplitWar.new()
	war.setup(300.0,{"siege_progression":true,"west_hp":2325,"east_hp":50517,"west_reward":7,"east_reward":4,"west_chat":6,"east_chat":11})
	_check(war.start() and not war.start(),"opening cannot double")
	for team:Dictionary in [war.state().red,war.state().blue]:
		_check(team.troops==1000 and team.tank==3 and team.helicopter==2 and team.jet==1,"identical opening armies")
	_check(war.chat("1","@west") and not war.chat("2","WEST") and war.chat("2","east"),"one side per viewer")
	_check(war.gift("5655",2,"w1") and war.gift("5269",1,"e1") and war.settle_bar_rewards(),"two different gift actions")
	_check(war.state().red.troops==1020 and war.state().blue.troops==1015,"configured troops per viewer and gift")
	war.field_loss(1,0,1015)
	war.tick(1.0,true,1)
	_check(war.state().blue.castle_hp==25142 and war.state().red.castle_hp==2325,"separate capacities and damage")
	var resumed:RealmSplitWar=SplitWar.new()
	_check(resumed.restore(JSON.parse_string(JSON.stringify(war.checkpoint()))) and resumed.state()==war.state(),"restore damaged custom fort")
	resumed.tick(.75,true,1)
	resumed.tick(3.0,true,1)
	_check(not resumed.restart_if_due() and resumed.state().red.wins==1 and resumed.state().phase=="result","score stays until Enter")
	_check(resumed.next_round() and resumed.state().blue.castle_hp==50517 and resumed.state().blue.troops==1000 and resumed.state().red.wins==1,"Enter restores custom fort and new army")
	_check(resumed.chat("2","west") and resumed.state().blue.troops==1011,"new round clears voter choice")

func _test_separate_gift_rows()->void:
	var war:RealmSplitWar=SplitWar.new()
	var rows:Array=[[],[]]
	for side:int in 2:
		for i:int in 4:rows[side].append({"id":str(7100+side*10+i),"amount":i+side*10+1})
	war.setup(300,{"siege_progression":true,"gift_rows":rows})
	war.start()
	for team:Array in rows:
		for item:Dictionary in team:
			_check(war.gift(item.id,3,item.id) and not war.gift(item.id,3,item.id),"all 8 gifts routed once")
	var invalid:=rows.duplicate(true)
	invalid[1][3].id=rows[0][0].id
	war.configure({"gift_rows":invalid})
	_check(war.gift_rule("7113")==Vector2i(1,14),"duplicate choice cannot replace a working gift")
	rows[1][3].amount=900
	war.configure({"gift_rows":rows})
	var saved:RealmSplitWar=SplitWar.new()
	_check(saved.restore(JSON.parse_string(JSON.stringify(war.checkpoint()))),"pending gift rows reload")
	_check(saved.settle_bar_rewards() and not saved.settle_bar_rewards(),"different gift totals settle once")
	_check(saved.state().red.troops==1030 and saved.state().blue.troops==1150,"pending gains keep their original amounts")
	_check(saved.gift("7113",1,"next") and saved.settle_bar_rewards() and saved.state().blue.troops==2050,"new gift uses updated amount")
	_check(not saved.gift("5655",1,"old"),"old gift removed")


func _test_relief_and_rounds()->void:
	for ratio:Array in [[200000,100000],[1628056,142318]]:
		var front:RealmSplitWar=SplitWar.new()
		front.setup(300.,{"siege_progression":true})
		front.add_troops(0,ratio[1])
		front.start(false)
		front.tick(.5,true,2)
		front.add_troops(ratio[0],0)
		front.tick(4.,true,0)
		_check(front.checkpoint().front>-.9 and front.state().blue.troops==ratio[1] and front.advance_team()==1,"late relief pushes before defenders reach zero")
		var before:float=front.checkpoint().front
		front.field_loss(1,0,ratio[1]-1)
		front.tick(1.,true,0)
		_check(front.checkpoint().front>before and front.state().blue.troops==1,"defending single soldier cannot lock movement")
	var loop:RealmSplitWar=SplitWar.new()
	loop.setup(300.,{"siege_progression":true,"west_hp":1000,"east_hp":1000})
	loop.start()
	for n:int in 100:
		var side:=n%2
		var id:="5655" if side==0 else "5269"
		var receipt:="round-"+str(n)
		_check(loop.gift(id,1,receipt) and loop.settle_bar_rewards(),"one anonymous credit per round")
		_check(loop.field_loss(1-side,0,1000),"eliminate defenders before attacking the fort")
		loop.tick(1.,true,side+1)
		_check(loop.state().winner==side+1 and loop.next_round(),"single victory and round reset")
		_check(not loop.gift(id,1,receipt) and loop.state().red.troops==1000 and loop.state().blue.tank==3,"receipt survives clean round")
	_check(loop.state().red.wins==50 and loop.state().blue.wins==50,"100 alternating rounds")


func _test_defended_castle() -> void:
	for defender: int in 2:
		var war: RealmSplitWar = SplitWar.new()
		war.setup(300.0, {"siege_progression": true, "starting_troops": 10000})
		war.start()
		_check(war.troop_count(0) == 10000 and war.troop_count(1) == 10000, "explicit 10,000 opening on both sides")
		var team := 2 - defender
		var key := "red" if defender == 0 else "blue"
		war.field_loss(defender, 0, 9999)
		war.tick(1.0, true)
		_check(war.advance_team() == team and absf(war.state().frontline) > 0, "advantage still moves the front")
		war.tick(30.0, true, team)
		_check(war.state()[key].castle_hp == 1000000 and war.state().hold_team == 0 and war.state().hold_remaining == 0, "one defender blocks every shot and hold at range")
		war.field_loss(defender, 0)
		war.tick(1.5, true, team)
		var hp: int = war.state()[key].castle_hp
		_check(hp < 1000000 and war.checkpoint().salvo_phase == 2, "one hit and a partial salvo after elimination")
		var gift_id := "5655" if defender == 0 else "5269"
		_check(war.gift(gift_id, 1, "relief") and war.settle_bar_rewards(), "one defender arrives by gift")
		_check(war.advance_team() == team and war.state().hold_team == 0 and war.checkpoint().salvo_phase == 0, "relief immediately cancels a stronger attacker's shot")
		war.tick(2.0, true, team)
		_check(war.state()[key].castle_hp == hp and war.state().hold_team == 0, "continued arrival cannot bypass relief")
		war.field_loss(defender, 0)
		war.tick(.75, true, team)
		_check(war.state()[key].castle_hp == hp, "reacquisition starts a fresh salvo")
		war.tick(.25, true, team)
		_check(war.state()[key].castle_hp < hp, "fire resumes when undefended")

	# Old mobile fronts allowed an active hold against a weaker infantry line.
	var old: RealmSplitWar = SplitWar.new()
	old.setup(300.0, {"siege_progression": true, "starting_troops": 1000, "east_reward": 17})
	old.start()
	old.field_loss(1, 0, 1000)
	old.tick(1.5, true, 1)
	var saved: Dictionary = JSON.parse_string(JSON.stringify(old.checkpoint()))
	saved.settings.erase("starting_troops")
	saved.troops[1] = 1
	var resumed: RealmSplitWar = SplitWar.new()
	_check(resumed.restore(saved) and resumed.starting_troops() == 1000 and not resumed.start(), "legacy battle loads with the 1,000 default and no additional opening")
	_check(resumed.state().red.troops == 1000 and resumed.state().red.tank == 3 and resumed.state().blue.troops == 1 and resumed.gift_rule("5269").y == 17, "legacy armies and gift settings survive")
	_check(resumed.state().hold_team == 0 and resumed.checkpoint().hold_steps == 0 and resumed.checkpoint().salvo_phase == 0, "discard obsolete defended hold")
	resumed.tick(2.0, true, 1)
	_check(resumed.state().blue.castle_hp == saved.castle_hp[1] and resumed.advance_team() == 1, "legacy damage stays without another hit")
	# Keep defenders alive through several simulated casualty steps at the boundary.
	resumed.add_troops(0, 400)
	resumed.tick(2.0)
	_check(resumed.troop_count(1) > 0 and resumed.state().hold_team == 0 and resumed.state().blue.castle_hp == saved.castle_hp[1], "simulated combat obeys the infantry gate")


func _test_starting_troops() -> void:
	var war: RealmSplitWar = SplitWar.new()
	war.setup(300.0, {"starting_troops": 5})
	_check(war.starting_troops() == 0 and not war.checkpoint().settings.has("starting_troops") and war.start() and war.troop_count(0) == 0, "classic has no opening setting")
	war.setup(300.0, {"siege_progression": true, "east_hp": 1000})
	_check(war.starting_troops() == 1000 and war.state().phase == "ready" and war.troop_count(0) == 0, "default opening waits for start")
	war.configure({"starting_troops": 1})
	var ready := war.checkpoint()
	for invalid: Variant in [0, -1, 1000001, 1.5, "10", null]:
		war.configure({"starting_troops": invalid})
		var bad: Dictionary = JSON.parse_string(JSON.stringify(ready))
		bad.settings.starting_troops = invalid
		_check(not war.restore(bad) and war.checkpoint() == ready, "invalid opening ignored in configuration and rejected in saves")
	_check(war.start() and not war.start(), "minimum opening applies once")
	for team: Dictionary in [war.state().red, war.state().blue]:
		_check(team.troops == 1 and team.tank == 3 and team.helicopter == 2 and team.jet == 1, "minimum opening still includes full support")
	war.field_loss(1, 1, 3)
	war.field_loss(1, 2, 2)
	war.configure({"starting_troops": 1000000})
	_check(war.troop_count(1) == 1 and war.state().blue.tank == 0 and war.state().blue.helicopter == 0, "changing next opening cannot replenish current losses")
	var copy: RealmSplitWar = SplitWar.new()
	_check(copy.restore(JSON.parse_string(JSON.stringify(war.checkpoint()))) and copy.state() == war.state() and copy.starting_troops() == 1000000, "tiny army, vehicle losses and next maximum survive reload")
	copy.field_loss(1, 0)
	copy.tick(1.0, true, 1)
	_check(copy.next_round() and not copy.next_round(), "new size applies exactly once on next round")
	for team: Dictionary in [copy.state().red, copy.state().blue]:
		_check(team.troops == 1000000 and team.tank == 3 and team.helicopter == 2 and team.jet == 1, "maximum opening grants no threshold bonuses")
	copy.add_troops(99, 300)
	_check(copy.state().red.tank == 3 and copy.state().blue.tank == 4 and copy.state().blue.helicopter == 3 and copy.state().blue.jet == 2, "only additional soldiers count towards thresholds")
	copy.add_troops(1, 100)
	_check(copy.state().red.tank == 4 and copy.state().blue.tank == 5, "threshold cycle repeats after opening")
	var current := copy.checkpoint()
	for wrong: int in [-1, 999999, 1000001]:
		var bad := current.duplicate(true)
		bad.opening[0] = wrong
		_check(not copy.restore(bad) and copy.checkpoint() == current, "reject invalid or unequal recorded openings atomically")
	_check(war.restore(current) and war.state() == copy.state() and not war.start(), "maximum opening and extras survive without duplicate credit")


func _test_broadcast_reset() -> void:
	var war: RealmSplitWar = SplitWar.new()
	war.setup(300.0, {"siege_progression": true, "starting_troops": 57, "east_hp": 1000, "east_reward": 11})
	war.start()
	war.chat("1", "voter")
	war.gift("5655", 5, "paid")
	war.settle_bar_rewards()
	war.field_loss(1, 0, 57)
	war.tick(1.0, true, 1)
	_check(war.state().winner == 1 and war.gift("5269", 2, "waiting"), "gift accepted during results")
	war.reset()
	war.configure({"east_reward": 19})
	war.tick(600.0)
	_check(not war.settle_bar_rewards() and war.pending_troops(1) == 22 and war.state().phase == "ready" and not war.has_opening_armies(), "ready saves and time cannot deploy queued gifts or start")
	for team: Dictionary in [war.state().red, war.state().blue]:
		_check(team.troops == 0 and team.tank == 0 and team.members == 0 and team.castle_hp == team.castle_max_hp, "broadcast reset clears field, votes and damage")
	var resumed: RealmSplitWar = SplitWar.new()
	_check(resumed.restore(JSON.parse_string(JSON.stringify(war.checkpoint()))) and resumed.state().red.wins == 1 and resumed.state().red.gifts == 5, "ready save retains score and gift totals")
	_check(not resumed.gift("5655", 5, "paid") and not resumed.gift("5269", 2, "waiting") and resumed.gift("5269", 1, "new"), "paid and pending receipts both block replay")
	_check(resumed.start() and not resumed.start() and not resumed.settle_bar_rewards(), "explicit start settles only pending events once")
	_check(resumed.troop_count(0) == 57 and resumed.troop_count(1) == 57 + 22 + 19 and resumed.pending_troops(1) == 0, "each pending gift retains its accepted price")
	resumed.reset()
	_check(resumed.start() and resumed.troop_count(1) == 57 and resumed.chat("2", "voter"), "no settled reward returns on a second reset")
