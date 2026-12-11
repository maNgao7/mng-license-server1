extends SceneTree
## Isolated rules regression. No scene, LIVE, network or persistent player data.

const Rules = preload("../../mod/WarRules.gd")

var checks := 0
var failures := 0


func _initialize() -> void:
	_manual_levels()
	_clock_and_save()
	_legacy_and_validation()
	_destruction()
	_overflow()
	_free_participation_contract()
	if failures == 0:
		print("FETIH_HEADQUARTERS_LEVELS_OK: %d checks" % checks)
	else:
		printerr("FETIH_HEADQUARTERS_LEVELS_FAILED: %d / %d" % [failures, checks])
	quit(0 if failures == 0 else 1)


func check(condition: bool, label: String) -> bool:
	checks += 1
	if not condition:
		failures += 1
		printerr("HQ_LEVEL_FAIL: ", label)
	return condition


func event(id: String, receipt: String, kind: String = "chat") -> Dictionary:
	return {"eventId": receipt, "participantId": id, "username": id,
		"nickname": "QA " + id, "portraitUrl": "", "type": kind, "broadcastChannel": "hq_local_qa"}


func placed() -> RefCounted:
	var rules := Rules.new(15, false, true)
	check(rules.accept_chat_join(event("army", "join:army")).applied, "free chat join creates test army")
	check(rules.place_participant("army", 0).ok, "manual placement succeeds")
	return rules


func _manual_levels() -> void:
	var rules := placed()
	check(rules.region_headquarters_level(0) == 0 and rules.region_headquarters_level(-1) == 0
		and rules.headquarters_production_per_second("missing") == 0, "missing HQ has zero level and rate")
	var before: Dictionary = rules.serialize_state()
	check(not rules.add_headquarters("missing", 0).ok and not rules.add_headquarters("army", 1).ok
		and not rules.add_headquarters("army", 0, -1).ok and rules.serialize_state() == before,
		"invalid manual requests are atomic")
	var first: Dictionary = rules.add_headquarters("army", 0)
	check(first == {"ok": true, "waiting": false, "changed": true, "regionId": 0,
		"level": 1, "productionPerSecond": 5}, "first add returns level 1 and five soldiers per second")
	check(rules.get_participant("army").headquarters.size() == 1 and rules.unit_counts("army").headquarters == 1,
		"one actual building is created")
	var second: Dictionary = rules.add_headquarters("army", 0)
	check(second.level == 2 and second.productionPerSecond == 10 and second.changed
		and rules.region_headquarters_level(0) == 2 and rules.headquarters_production_per_second("army") == 10,
		"second manual add upgrades the existing building to level 2 and ten per second")
	check(rules.headquarters_production("army") == 10 and rules.headquarters_production("missing") == 0,
		"short production helper returns the same total nominal HQ rate")
	check(rules.get_participant("army").headquarters.size() == 1 and rules.unit_counts("army").headquarters == 1,
		"level two is still exactly one building")
	before = rules.serialize_state()
	rules.tick(10.0)
	check(rules.serialize_state() == before, "staging never produces troops")
	rules.start_round()
	rules.tick(0.99)
	check(rules.unit_counts("army").soldiers == 250, "upgraded standalone HQ waits for a whole second")
	rules.tick(0.01)
	check(rules.unit_counts("army").soldiers == 260 and rules.consume_headquarters_ticks() == {0: 1},
		"level two produces ten troops and one building pulse at one second")
	check(rules.claim_region("army", 3).ok, "secondary owned region is available")
	var third: Dictionary = rules.add_headquarters("army", 3)
	check(third.regionId == 0 and third.level == 3 and third.productionPerSecond == 15
		and rules.region_headquarters(3) == "" and rules.unit_counts("army").headquarters == 1,
		"request on another owned region upgrades the same base without creating a second building")
	rules.tick(1.0, 0.0)
	check(rules.unit_counts("army").soldiers == 275, "level three uses real seconds independently of battle speed")
	rules.finish_round()
	before = rules.serialize_state()
	check(not rules.add_headquarters("army", 0).ok and rules.serialize_state() == before,
		"results-phase upgrade is rejected atomically")


func _clock_and_save() -> void:
	var rules := placed()
	rules.add_headquarters("army", 0)
	rules.add_headquarters("army", 0)
	rules.start_round()
	rules.tick(0.5)
	var saved: Dictionary = rules.serialize_state()
	var restored := Rules.new(15, false, true)
	check(restored.restore_state(JSON.parse_string(JSON.stringify(saved))).ok
		and restored.serialize_state() == saved and restored.region_headquarters_level(0) == 2,
		"level and half-second remainder survive JSON save/reload")
	rules.tick(0.5)
	restored.tick(0.5)
	check(restored.serialize_state() == rules.serialize_state() and restored.unit_counts("army").soldiers == 260,
		"restored level-two HQ completes exactly ten troops at one second")
	restored.pause_round()
	saved = restored.serialize_state()
	restored.tick(60.0)
	check(restored.serialize_state() == saved, "paused HQ produces nothing and does not accumulate time")
	check(restored.add_headquarters("army", 0).level == 3, "publisher may upgrade an HQ while paused")
	saved = restored.serialize_state()
	restored.tick(60.0)
	check(restored.serialize_state() == saved and restored.headquarters_production_per_second("army") == 15,
		"nominal upgraded rate remains visible while paused without production")
	restored.resume_round()
	restored.tick(1.0)
	check(restored.unit_counts("army").soldiers == 275, "resume produces at the upgraded rate without catching up paused time")
	var legacy_mode := Rules.new(15)
	legacy_mode.accept_chat_join(event("legacy", "join:legacy"))
	legacy_mode.place_participant("legacy", 1)
	legacy_mode.add_headquarters("legacy", 1)
	legacy_mode.add_headquarters("legacy", 1)
	legacy_mode.start_round()
	legacy_mode.tick(0.5)
	check(legacy_mode.unit_counts("legacy").soldiers == 255,
		"legacy continuous production also uses levels rather than building count")


func _legacy_and_validation() -> void:
	var rules := placed()
	rules.add_headquarters("army", 0)
	var legacy: Dictionary = rules.serialize_state()
	legacy.participants[0].headquarters[0].erase("level")
	var restored := Rules.new(15, false, true)
	check(restored.restore_state(JSON.parse_string(JSON.stringify(legacy))).ok
		and restored.region_headquarters_level(0) == 1
		and restored.get_participant("army").headquarters[0].level == 1,
		"old schema-1 HQ without level restores to level one")
	restored.start_round()
	restored.tick(1.0)
	check(restored.unit_counts("army").soldiers == 255, "legacy level-one HQ still produces five troops per second")
	check(restored.add_headquarters("army", 0).level == 2, "migrated HQ can be upgraded normally")
	for invalid in [0, -1, 1.5, "2", true, null, Rules.MAX_HEADQUARTERS_LEVEL + 1, Rules.MAX_INTEGER, INF, NAN]:
		var corrupt := legacy.duplicate(true)
		corrupt.participants[0].headquarters[0].level = invalid
		var rejected := Rules.new(15, false, true)
		check(not rejected.restore_state(corrupt).ok and rejected.region_headquarters_level(0) == 0,
			"invalid HQ level resets safely: " + str(invalid))
	legacy.participants[0].headquarters[0] = {"regionId": 0, "minLocalTroops": 1000, "ready": false, "level": 3}
	check(restored.restore_state(legacy).ok and restored.region_headquarters_level(0) == 3
		and restored.headquarters_production_per_second("army") == 0, "pending legacy HQ retains level without production")
	var completed: Dictionary = restored.add_headquarters("army", 0)
	check(completed.level == 4 and completed.productionPerSecond == 20 and not completed.waiting
		and restored.region_headquarters(0) == "ready", "manual upgrade completes and levels the existing pending building")
	legacy.erase("productionRemainderInSeconds")
	legacy.participants[0].headquarters[0].ready = true
	legacy.participants[0].factoryRemainder = 0.75
	check(restored.restore_state(legacy).ok
		and is_equal_approx(restored.get_participant("army").factoryRemainder, 0.05),
		"old fractional-soldier remainder migrates using the level-weighted production rate")


func _destruction() -> void:
	var rules := placed()
	rules.add_headquarters("army", 0)
	rules.add_headquarters("army", 0)
	rules.start_round()
	rules.tick(1.0)
	check(rules.clear_region(0).ok and rules.region_headquarters_level(0) == 0
		and rules.headquarters_production_per_second("army") == 0 and rules.unit_counts("army").headquarters == 0
		and rules.get_participant("army").headquarters.is_empty(), "removing the base removes all its levels and building count")
	check(rules.consume_headquarters_ticks().is_empty(), "destruction removes queued production pulses")
	var soldiers: int = rules.unit_counts("army").soldiers
	rules.tick(2.0)
	check(rules.unit_counts("army").soldiers == soldiers, "destroyed HQ has no lingering production")
	check(rules.place_participant("army", 2).ok and rules.add_headquarters("army", 2).level == 1,
		"replacement base starts with a fresh level-one building")
	rules.add_headquarters("army", 2)
	rules.accept_chat_join(event("rival", "join:rival"))
	rules.place_participant("rival", 4)
	var strike: Dictionary = rules.resolve_missile_strike("rival", {2: "army"}, Rules.MAX_INTEGER)
	check(strike.ok and strike.destroyedHeadquarters == [2] and rules.region_headquarters_level(2) == 0
		and rules.headquarters_production_per_second("army") == 0
		and rules.headquarters_production_per_second("rival") == 0, "capture destroys upgraded HQ levels instead of transferring their production")
	var restored := Rules.new(15, false, true)
	check(restored.restore_state(rules.serialize_state()).ok and restored.unit_counts("rival").headquarters == 0,
		"destroyed levels remain absent after reload")
	rules.finish_round()
	rules.reset_round()
	check(rules.region_headquarters_level(2) == 0 and rules.headquarters_production_per_second("army") == 0,
		"round reset cannot resurrect HQ levels")
	var old := placed()
	old.claim_region("army", 1)
	var snapshot: Dictionary = old.serialize_state()
	snapshot.participants[0].headquarters = [
		{"regionId": 0, "minLocalTroops": 0, "ready": true, "level": 2},
		{"regionId": 1, "minLocalTroops": 0, "ready": true, "level": 3}]
	check(old.restore_state(snapshot).ok and old.unit_counts("army").headquarters == 2
		and old.headquarters_production_per_second("army") == 25, "legacy multiple buildings keep their own levels and actual count")
	check(old.clear_region(1).ok and old.region_headquarters_level(1) == 0
		and old.unit_counts("army").headquarters == 1 and old.headquarters_production_per_second("army") == 10,
		"clearing a legacy secondary HQ removes only that building's levels")


func _overflow() -> void:
	var rules := placed()
	rules.add_headquarters("army", 0)
	var capped: Dictionary = rules.serialize_state()
	capped.participants[0].headquarters[0].level = Rules.MAX_HEADQUARTERS_LEVEL
	check(rules.restore_state(capped).ok
		and rules.headquarters_production_per_second("army") == Rules.MAX_HEADQUARTERS_LEVEL * 5,
		"largest exact HQ production rate is accepted")
	var before: Dictionary = rules.serialize_state()
	var overflow: Dictionary = rules.add_headquarters("army", 0)
	check(not overflow.ok and overflow.error == "quantity_overflow" and rules.serialize_state() == before,
		"manual level/rate overflow is rejected atomically")
	rules.start_round()
	rules.tick(1.0)
	check(rules.unit_counts("army").soldiers == Rules.MAX_INTEGER,
		"production saturates the exact troop cap without overflowing")
	var bad := capped.duplicate(true)
	bad.participants[0].regions.append(1)
	bad.participants[0].garrisonOrder.append(1)
	bad.regions[1].ownerId = "army"
	bad.participants[0].headquarters.append({"regionId": 1, "minLocalTroops": 0, "ready": true, "level": 1})
	check(not rules.restore_state(bad).ok, "combined legacy HQ levels cannot overflow the production rate")
	bad = capped.duplicate(true)
	bad.participants[0].factories = 1
	check(not rules.restore_state(bad).ok, "HQ levels and factories cannot overflow their shared production rate")
	bad.participants[0].headquarters[0].level -= 1
	check(rules.restore_state(bad).ok, "largest safe mixed factory/HQ rate is accepted")
	before = rules.serialize_state()
	check(not rules.add_headquarters("army", 0).ok and rules.serialize_state() == before,
		"manual upgrade accounts for existing factory production before mutation")


func _free_participation_contract() -> void:
	var rules := placed()
	check(Rules.CHAT_JOIN_SOLDIERS == 250 and rules.get_participant("army").troops == 250
		and not rules.accept_chat_join(event("army", "join:second")).applied, "free join remains 250 once per participant")
	var config: Dictionary = Rules.normalize_engagement_actions({})
	check(config.like.threshold == 100 and config.like.soldiers == 250 and config.follow.soldiers == 250,
		"free like and follow defaults remain unchanged")
	var likes := event("army", "likes:99", "like")
	likes.likeCount = 99
	check(not rules.accept_engagement(likes, config.like).applied
		and rules.accept_engagement(likes, config.like).duplicate, "like partial progress and replay dedupe remain intact")
	likes.eventId = "likes:100"
	likes.likeCount = 1
	check(rules.accept_engagement(likes, config.like).troopsAdded == 250, "100 personal likes grant 250 soldiers")
	likes.eventId = "likes:200"
	likes.likeCount = 100
	check(rules.accept_engagement(likes, config.like).troopsAdded == 250, "a new personal like threshold grants again")
	var follow := event("army", "follow:first", "follow")
	check(rules.accept_engagement(follow, config.follow).troopsAdded == 250, "free follow grants 250 soldiers")
	follow.eventId = "follow:new-delivery"
	check(rules.accept_engagement(follow, config.follow).duplicate, "same-channel follow remains deduped across different receipts")
	check(rules.add_publisher_soldiers("army", 50, "publisher:hq-qa").troopsAdded == 50
		and rules.add_publisher_soldiers("army", 50, "publisher:hq-qa").duplicate,
		"publisher manual soldiers and receipt dedupe remain unchanged")
	rules.add_headquarters("army", 0)
	rules.add_headquarters("army", 0)
	var restored := Rules.new(15, false, true)
	check(restored.restore_state(JSON.parse_string(JSON.stringify(rules.serialize_state()))).ok,
		"free grants and HQ levels persist together")
	follow.eventId = "follow:after-reload"
	check(restored.accept_engagement(follow, config.follow).duplicate and restored.region_headquarters_level(0) == 2
		and restored.get_participant("army").coinTotal == 0 and restored.unit_counts("army").soldiers == 1050,
		"followGranted, free grants, manual soldiers and level two survive reload without coin credit")
