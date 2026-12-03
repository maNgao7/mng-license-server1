extends SceneTree
## Run headlessly in the Fetih project with --script res://qa/rules/check-missile-rules.gd.

const WarRules = preload("../../mod/WarRules.gd")

var checks := 0
var failures := 0


func _initialize() -> void:
	_test_staging_salvo()
	_test_partial_capture()
	_test_live_battles()
	_test_phase_and_actor_guards()
	_test_damage_bounds()
	if failures == 0:
		print("FETIH_MISSILE_RULES_OK: ", checks, " deterministic checks")
	quit(0 if failures == 0 else 1)


func _check(condition: bool, label: String) -> void:
	checks += 1
	if not condition:
		failures += 1
		printerr("FAIL: ", label)


func _new_rules() -> RefCounted:
	var rules := WarRules.new(12, false, true)
	rules.set_soldiers_per_coin(1)
	return rules


func _event(id: String, troops: int, suffix := "initial") -> Dictionary:
	return {"eventId": id + ":" + suffix, "participantId": id, "username": id,
		"nickname": "Player " + id, "coinValue": troops, "completedCount": 1}


func _place(rules: RefCounted, id: String, troops: int, region: int, extras: Dictionary = {}) -> void:
	_check(rules.accept_event(_event(id, troops).merged(extras)).applied
		and rules.place_participant(id, region).ok, "place fixture " + id)


func _test_staging_salvo() -> void:
	var rules := _new_rules()
	_place(rules, "donor", 0, 2, {"headquartersPerGift": 1})
	_place(rules, "strong", 1001, 1, {"bonusTanksPerGift": 10,
		"bonusHelicoptersPerGift": 5, "bonusJetsPerGift": 3, "bonusFactoriesPerGift": 2})
	_place(rules, "weak", 40, 6, {"bonusTanksPerGift": 4, "bonusFactoriesPerGift": 2})
	_place(rules, "other", 300, 9)
	for region in [3, 5]:
		rules.claim_region("strong", region)
	rules.claim_region("weak", 4)
	rules.claim_region("donor", 0)
	rules.add_headquarters("weak", 6)

	var result: Dictionary = rules.resolve_missile_strike("donor",
		{6: "weak", 5: "strong", 4: "weak", 3: "strong", 1: "strong", 2: "donor",
			9: "weak", "9": "other", 9.5: "other", 10: null, 11: "", -1: "other"}, 45)
	_check(result == {"ok": true, "hitRegions": [1, 3, 4, 5, 6],
		"defeated": {"weak": [4, 6]}, "destroyedHeadquarters": [6],
		"cancelledBattles": [], "troopsLost": 740}, "staging salvo exact result and stale target filtering")
	var strong: Dictionary = rules.get_participant("strong")
	_check(strong.troops == 301 and strong.regions == [1, 3, 5]
		and strong.bonusTanks == 3 and strong.bonusHelicopters == 2 and strong.bonusJets == 1
		and strong.factories == 2, "three regions share one hit and mobile bonuses fall proportionately")
	var donor: Dictionary = rules.get_participant("donor")
	var weak: Dictionary = rules.get_participant("weak")
	_check(donor.regions == [0, 2, 4, 6] and donor.garrisonOrder == [2, 0, 6, 4]
		and donor.troopRegion == 2 and donor.troops == 0, "capture preserves donor base, troops and acquisition order")
	_check(weak.troopRegion == -1 and weak.regions.is_empty() and weak.garrisonOrder.is_empty()
		and weak.troops == 0 and weak.bonusTanks == 0 and weak.factories == 0
		and rules.region_headquarters(6).is_empty(), "full defeat clears the loser and their production")
	_check(rules.get_region_owner(9) == "other" and rules.get_participant("other").troops == 300
		and rules.round_phase() == "staging" and rules.view_state().results.is_empty(),
		"unmatched owner and staging phase are preserved")
	result.defeated.weak.clear()
	_check(rules.get_participant("donor").regions == [0, 2, 4, 6], "capture list is isolated from board state")
	_check(rules.accept_event(_event("weak", 40)).duplicate and rules.get_participant("weak").troops == 0,
		"impact preserves original gift receipts")
	_check(rules.accept_event(_event("weak", 50, "return")).applied and rules.view_state().pending == ["weak"]
		and rules.get_participant("weak").number == weak.number, "full defeat allows fresh credit to return the same donor")


func _test_partial_capture() -> void:
	var rules := _new_rules()
	_place(rules, "donor", 200, 0)
	_place(rules, "rival", 48, 4, {"bonusFactoriesPerGift": 1})
	_place(rules, "other", 30, 7)
	rules.claim_region("rival", 1)
	rules.claim_region("rival", 2)
	var targets := {4: "rival", 1: "rival", 2: "rival"}
	rules.clear_region(2)
	rules.claim_region("other", 2)
	rules.claim_region("rival", 6)
	rules.claim_region("rival", 5)
	rules.add_headquarters("rival", 4)
	# Older saves can have regional HQs beyond the base, including pending ones.
	var snapshot: Dictionary = rules.serialize_state()
	snapshot.participants[1].headquarters.append_array([
		{"regionId": 1, "minLocalTroops": 3000, "ready": false},
		{"regionId": 5, "minLocalTroops": 0, "ready": true}])
	_check(rules.restore_state(snapshot).ok and rules.region_headquarters(1) == "pending", "legacy HQ fixture loads")
	rules.start_round()
	_check(rules.request_attack("rival", 3, {"from": 1, "to": 2, "airborne": false}).ok,
		"rival starts active battle from a targeted province")
	var result: Dictionary = rules.resolve_missile_strike("donor", targets, 48)
	_check(result == {"ok": true, "hitRegions": [1, 4], "defeated": {"rival": [1, 4]},
		"destroyedHeadquarters": [4], "cancelledBattles": ["1"], "troopsLost": 48},
		"partial capture transfers only matching tiles and cancels the zero-army battle")
	var rival: Dictionary = rules.get_participant("rival")
	_check(rival.regions == [5, 6] and rival.garrisonOrder == [6, 5] and rival.troopRegion == 6
		and rival.troops == 0 and rival.factories == 0 and rules.active_battles_view().is_empty(),
		"off-target rival stays placed at its first remaining garrison")
	_check(rules.get_participant("donor").garrisonOrder == [0, 4, 1]
		and rules.get_region_owner(1) == "donor" and rules.get_region_owner(2) == "other"
		and rules.get_region_owner(4) == "donor"
		and rules.get_region_owner(5) == "rival" and rules.get_region_owner(6) == "rival",
		"owner map and both garrison orders agree after the partial transfer")
	_check(rules.region_headquarters(1).is_empty() and rules.region_headquarters(4).is_empty()
		and rules.region_headquarters(5) == "ready", "transferred HQs clear and off-target HQ stays intact")
	var restored := _new_rules()
	_check(restored.restore_state(JSON.parse_string(JSON.stringify(rules.serialize_state()))).ok
		and restored.serialize_state() == rules.serialize_state(), "partial capture round-trips through the existing save schema")
	_check(restored.tick(1.0).is_empty() and restored.region_troops(6) == 5
		and restored.region_troops(5) == 0, "retained HQ reinforces the relocated base without reviving the cancelled battle")
	var second: Dictionary = restored.resolve_missile_strike("donor", {5: "rival"}, 5)
	_check(second.defeated == {"rival": [5]} and restored.get_participant("rival").troopRegion == 6
		and restored.get_region_owner(6) == "rival", "a later non-base capture keeps the surviving base")


func _test_live_battles() -> void:
	var rules := _new_rules()
	rules.set_vehicle_power(0, 0, 0)
	_place(rules, "donor", 900, 0)
	_place(rules, "strong", 1200, 1)
	_place(rules, "doomed_attacker", 40, 2)
	_place(rules, "doomed_defender", 20, 3, {"headquartersPerGift": 1})
	_place(rules, "spare_attacker", 75, 4)
	_place(rules, "spare_defender", 20, 5)
	rules.start_round()
	_check(rules.request_attack("donor", 2).ok and rules.request_attack("doomed_attacker", 4).ok
		and rules.request_attack("spare_attacker", 6).ok, "three disjoint battles begin")
	rules.tick(1.0)
	rules.accept_event(_event("strong", 800, "reinforcement"))
	rules.tick(1.0)
	var battles_before: Array = rules.active_battles_view()
	var result: Dictionary = rules.resolve_missile_strike("donor",
		{3: "doomed_defender", 2: "doomed_attacker", 1: "strong"}, 45)
	var battles: Array = rules.active_battles_view()
	_check(result.cancelledBattles == ["2"] and result.destroyedHeadquarters == [3]
		and result.troopsLost == 1470 and rules.consume_headquarters_ticks().is_empty(),
		"two defeated sides cancel their shared battle once and remove the destroyed HQ pulse")
	_check(battles.size() == 2 and battles[0].id == 1 and battles[1] == battles_before[2],
		"the hit survivor's battle and disjoint battle both stay active")
	if battles.size() != 2:
		return
	_check(battles[0].actorTroops == 900 and battles[0].targetTroops == 600
		and battles[0].targetPower == 600.0 and battles[0].elapsed == 2.0
		and battles[0].frontControl == battles_before[0].frontControl,
		"ongoing battle reads actual post-impact reserves without resetting progress")
	_check(WarRules.remaining_combat_troops(battles[0], battles[0].actorTroops, battles[0].targetTroops)
		== [660, 360], "battle projection uses reduced reserves once")
	rules.tick(1.0)
	var advanced: Dictionary = rules.active_battles_view()[0]
	_check(advanced.elapsed == 3.0 and advanced.frontControl > battles[0].frontControl,
		"front advances for the new leader after impact")
	var settled: Array = rules.tick(30.0)
	var expected := {1: [900, 600, 300], 3: [75, 20, 55]}
	for battle in settled:
		_check(expected.get(battle.battleId) == [battle.actorTroops, battle.targetTroops, battle.survivors],
			"battle settles with current reserves: " + str(battle.battleId))
		expected.erase(battle.battleId)
	_check(expected.is_empty() and settled.size() == 2 and rules.active_battles_view().is_empty()
		and rules.get_participant("donor").troops == 300, "no later losses or history for the cancelled battle")


func _test_phase_and_actor_guards() -> void:
	var rules := _new_rules()
	_place(rules, "donor", 50, 0)
	_place(rules, "enemy", 50, 1)
	rules.accept_event(_event("waiting", 50))
	var before: Dictionary = rules.serialize_state()
	for actor in ["missing", "waiting"]:
		_check(not rules.resolve_missile_strike(actor, {1: "enemy"}, 50).ok
			and rules.serialize_state() == before, "salvo rejected without owned base: " + actor)
	_check(not rules.resolve_missile_strike("donor", {1: "enemy"}, -1).ok
		and rules.serialize_state() == before, "negative damage rejected atomically")
	for targets in [{}, {0: "donor", 1: "stale", 2: "enemy"}]:
		_check(rules.resolve_missile_strike("donor", targets, 50) ==
			{"ok": true, "hitRegions": [], "defeated": {}, "destroyedHeadquarters": [],
			"cancelledBattles": [], "troopsLost": 0} and rules.serialize_state() == before,
			"no eligible targets succeeds without changing state")
	rules.start_round()
	rules.request_attack("enemy", 1)
	rules.pause_round()
	before = rules.serialize_state()
	_check(not rules.resolve_missile_strike("donor", {1: "enemy"}, 50).ok
		and rules.serialize_state() == before, "paused strike rejected without cancelling combat")
	rules.finish_round()
	rules.accept_event(_event("enemy", 7, "next"))
	before = rules.serialize_state()
	_check(not rules.resolve_missile_strike("donor", {1: "enemy"}, 50).ok
		and rules.serialize_state() == before, "results and queued credit stay intact")


func _test_damage_bounds() -> void:
	for example in [[0, 0, 0], [1, 0, 0], [1, 1, 1], [9, 0, 6], [11, 10, 10],
			[11, 100, 11], [9007199254740987, 0, 6305039478318690]]:
		var rules := _new_rules()
		_place(rules, "donor", 50, 0)
		_place(rules, "enemy", example[0], 1, {"headquartersPerGift": 1})
		var result: Dictionary = rules.resolve_missile_strike("donor", {1: "enemy"}, example[1])
		_check(result.hitRegions == [1] and result.troopsLost == example[2]
			and rules.get_participant("enemy").troops == example[0] - example[2]
			and rules.get_region_owner(1) == ("donor" if example[0] == example[2] else "enemy"),
			"exact floor, fixed damage and troop cap: " + str(example))
