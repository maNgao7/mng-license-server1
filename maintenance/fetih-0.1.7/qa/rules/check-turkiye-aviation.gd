extends SceneTree
## Synthetic gifts, save migration and full battles on the native Godot runtime.

const Rules = preload("../../mod/WarRules.gd")
const Actions = preload("../../mod/GiftActions.gd")

var checks := 0
var failures := 0

func _initialize() -> void:
	_coin_milestones()
	_soldier_milestones()
	_starter_units()
	_scaled_battle_clock()
	_legacy_save()
	_standalone_quantity_limit()
	_air_battle()
	_air_tank_support()
	_ground_on_distant_route()
	_large_force()
	if failures == 0:
		print("TURKIYE_AVIATION_OK: %d checks" % checks)
	quit(0 if failures == 0 else 1)

func check(condition: bool, label: String) -> void:
	checks += 1
	if not condition:
		failures += 1
		push_error(label)

func gift(owner: String, receipt: String, coins: int, count: int = 1, action: Dictionary = {}) -> Dictionary:
	var event := {"participantId": owner, "eventId": receipt, "coinValue": coins, "completedCount": count}
	event.merge(action)
	return event

func _soldier_milestones() -> void:
	for region_count in [15, 37]:
		var milestones := Rules.new(region_count, false, true)
		milestones.set_soldiers_per_coin(1)
		milestones.accept_event(gift("army", "before-tank", 149))
		check(milestones.unit_counts("army").tanks == 0, "no tank below 150 soldiers")
		var tank := milestones.accept_event(gift("army", "first-tank", 1, 1, {"bonusTanksPerGift": 2}))
		check(tank.automaticTanksAdded == 1 and tank.bonusTanksAdded == 2
			and milestones.unit_counts("army").tanks == 3, "150 soldiers combine one earned tank with two gift tanks")
		milestones.accept_event(gift("army", "before-heli", 149))
		check(milestones.unit_counts("army").helicopters == 0, "no helicopter below 300 soldiers")
		var helicopter := milestones.accept_event(gift("army", "first-heli", 1, 1, {"bonusHelicoptersPerGift": 2}))
		check(helicopter.automaticHelicoptersAdded == 1 and milestones.unit_counts("army").helicopters == 3,
			"300 soldiers combine one earned helicopter with two gift helicopters")
		var jet_gift := gift("army", "first-jet", 199, 2, {"soldiersPerGift": 1, "bonusJetsPerGift": 2})
		var jet := milestones.accept_event(jet_gift)
		check(jet.troopsAdded == 400 and jet.automaticTanksAdded == 2 and jet.automaticHelicoptersAdded == 1
			and jet.automaticJetsAdded == 1 and milestones.unit_counts("army").jets == 5,
			"700 soldiers combine coin, mapped soldiers and one earned jet with four gift jets")
		check(milestones.accept_event(jet_gift).duplicate and milestones.unit_counts("army").jets == 5,
			"replayed gift grants no soldiers or aircraft")
		var remaining := milestones.unit_counts("army", 299)
		check(remaining.soldiers == 299 and remaining.tanks == 2 and remaining.helicopters == 1 and remaining.jets == 2,
			"combat display derives units from remaining soldiers and scales the gifted units")

	var rules := Rules.new(15, false, true)
	rules.set_soldiers_per_coin(1)
	rules.accept_event(gift("army", "before-production", 695))
	rules.claim_region("army", 0)
	rules.add_headquarters("army", 0)
	rules.start_round()
	rules.tick(0.99)
	check(rules.unit_counts("army").soldiers == 695 and rules.unit_counts("army").jets == 1,
		"headquarters does not trickle soldiers, and the only jet is the starter")
	rules.tick(0.01)
	check(rules.unit_counts("army").soldiers == 700 and rules.unit_counts("army").jets == 2
		and rules.consume_headquarters_ticks().get(0) == 1,
		"one production second grants five soldiers, unlocks a jet and raises a visual pulse")
	var restored := Rules.new(15, false, true)
	check(restored.restore_state(rules.serialize_state()).ok and restored.unit_counts("army").jets == 2,
		"new aviation and headquarters semantics survive reload")
	var legacy := rules.serialize_state()
	legacy.erase("productionRemainderInSeconds")
	legacy.participants[0].factoryRemainder = 0.5
	check(restored.restore_state(legacy).ok and is_equal_approx(restored.get_participant("army").factoryRemainder, 0.1),
		"a fractional soldier in an old save converts to a fraction of a production second")


func _coin_milestones() -> void:
	var rules := Rules.new(15, true)
	check(rules.unit_counts("a").jets == 0, "empty forces expose jets")
	var first := gift("a", "initial", 33, 3, {"bonusHelicoptersPerGift": 2, "soldiersPerGift": 1})
	var credited := rules.accept_event(first)
	check(credited.automaticHelicoptersAdded == 0 and credited.bonusHelicoptersAdded == 6
		and rules.unit_counts("a").soldiers == 4953, "mapped soldiers add to normal credit beside aircraft")
	check(rules.accept_event(first).duplicate, "same completion does not advance milestones")
	var restored := Rules.new(15, true)
	check(restored.restore_state(JSON.parse_string(JSON.stringify(rules.serialize_state()))).ok,
		"reload 99-coin remainder")
	var crossing := restored.accept_event(gift("a", "cross", 1, 1, {"bonusHelicoptersPerGift": 1}))
	check(crossing.automaticHelicoptersAdded == 1 and crossing.bonusHelicoptersAdded == 1
		and restored.unit_counts("a").helicopters == 8 and restored.unit_counts("a").soldiers == 5003,
		"100th coin and separately configured helicopter both grant once at 50 soldiers per coin")
	var multiple := restored.accept_event(gift("a", "large", 299))
	check(multiple.automaticHelicoptersAdded == 2 and restored.unit_counts("a").helicopters == 10,
		"one gift can cross several milestones and keeps its remainder")
	check(restored.claim_region("a", 14).ok and not restored.claim_region("a", 15).ok,
		"map-specific rules accept only their own region IDs")
	restored.start_round()
	restored.finish_round()
	var queued := restored.accept_event(gift("a", "queued", 1, 2, {"bonusJetsPerGift": 3}))
	check(queued.automaticHelicoptersAdded == 1 and queued.bonusJetsAdded == 6
		and restored.unit_counts("a").jets == 0 and restored.unit_counts("a").helicopters == 10,
		"results-phase milestones and jets wait for the next round")
	check(restored.reset_round().ok and restored.unit_counts("a").helicopters == 1
		and restored.unit_counts("a").jets == 6 and restored.view_state().pending == ["a"]
		and restored.get_region_owner(14).is_empty(), "reset transfers only pending units to a neutral map")
	check(restored.accept_event(gift("a", "next", 99)).automaticHelicoptersAdded == 1,
		"new round uses the post-queue coin remainder")
	check(restored.add_publisher_unit("a", "jet").error == "participant_not_placed",
		"publisher grant requires a placed army")
	restored.claim_region("a", 3)
	check(restored.add_publisher_unit("a", "jet").ok and restored.unit_counts("a").jets == 7,
		"publisher jet grant joins the placed owner")
	var actions := {"5": {"unit": "jet", "count": 3}, "6": {"unit": "jet", "count": 1001}}
	var overflow := {"7": {"unit": "jet", "count": Rules.MAX_INTEGER + 1}}
	check(Actions.normalize_actions(actions.merged(overflow)) == actions,
		"jet gift multipliers accept large counts and reject exact-integer overflow")

func _starter_units() -> void:
	var rules := Rules.new(15, false, true)
	rules.set_soldiers_per_coin(1)
	rules.accept_event(gift("first", "eligible", 50))
	check(not rules.get_participant("first").starterGranted and rules.unit_counts("first").jets == 0,
		"waiting at 50 does not grant the starter")
	rules.place_participant("first", 0)
	var first := rules.get_participant("first")
	check(first.starterGranted and first.bonusTanks == 1 and first.bonusHelicopters == 1 and first.bonusJets == 1,
		"first placement at 50 adds all three actual bonus units")
	rules.claim_region("first", 4)
	rules.add_publisher_unit("first", "tank")
	check(rules.unit_counts("first").tanks == 2 and rules.unit_counts("first").jets == 1,
		"expansion and publisher grants cannot duplicate the starter")
	rules.accept_event(gift("late", "below", 49))
	rules.place_participant("late", 1)
	check(not rules.get_participant("late").starterGranted and rules.unit_counts("late").tanks == 0,
		"placement below 50 defers the starter")
	var qualifying := gift("late", "qualifying", 1)
	var awarded := rules.accept_event(qualifying)
	check(awarded.bonusTanksAdded == 1 and awarded.bonusHelicoptersAdded == 1 and awarded.bonusJetsAdded == 1
		and awarded.automaticTanksAdded == 0 and rules.accept_event(qualifying).duplicate,
		"qualifying gift reports the actual starter bonus separately from automatic units")

	rules.accept_event(gift("factory", "factory", 45, 1, {"bonusFactoriesPerGift": 1}))
	rules.place_participant("factory", 2)
	rules.accept_event(gift("strong", "attacker", 1000))
	rules.place_participant("strong", 3)
	rules.start_round()
	rules.tick(1.0, 8.0)
	check(rules.get_participant("factory").starterGranted and rules.unit_counts("factory").jets == 1,
		"production reaching 50 grants the starter")
	rules.request_attack("strong", 1)
	check(rules.tick(60.0).size() == 1 and rules.get_participant("first").troopRegion == -1
		and rules.get_participant("first").starterGranted and rules.unit_counts("first").jets == 0,
		"elimination clears starter units while preserving the marker")
	var restored := Rules.new(15, false, true)
	check(restored.restore_state(JSON.parse_string(JSON.stringify(rules.serialize_state()))).ok,
		"starter marker survives JSON reload")
	restored.accept_event(gift("first", "return", 50))
	check(restored.view_state().pending.has("first") and restored.place_participant("first", 5).ok
		and restored.get_participant("first").starterGranted
		and restored.unit_counts("first").jets == 0,
		"a revived donor can immediately place with fresh troops and cannot collect a second starter")

	var legacy := Rules.new(15)
	legacy.accept_event(gift("placed", "old-placed", 2, 1, {"bonusJetsPerGift": 1}))
	legacy.place_participant("placed", 0)
	legacy.accept_event(gift("waiting", "old-waiting", 1))
	check(restored.restore_state(legacy.serialize_state()).ok
		and restored.get_participant("placed").starterGranted and not restored.get_participant("waiting").starterGranted,
		"legacy snapshot marks placed armies as used and leaves waiting armies eligible")
	restored.accept_event(gift("placed", "post-migration", 1))
	check(restored.unit_counts("placed").jets == 1 and restored.place_participant("waiting", 1).ok
		and restored.unit_counts("waiting").jets == 1, "legacy bonuses stay intact and waiting placement awards the starter")

func _scaled_battle_clock() -> void:
	var rules := Rules.new(15, false, true)
	rules.set_soldiers_per_coin(1)
	rules.set_vehicle_power(0, 0, 0)
	rules.set_battle_seconds(4.0)
	rules.accept_event(gift("a", "factory-a", 1000, 1, {"bonusFactoriesPerGift": 1}))
	rules.accept_event(gift("b", "factory-b", 40, 1, {"bonusFactoriesPerGift": 1}))
	rules.accept_event(gift("waiting", "factory-waiting", 50, 1, {"bonusFactoriesPerGift": 1}))
	rules.place_participant("a", 0)
	rules.place_participant("b", 14)
	rules.add_headquarters("a", 0)
	rules.start_round()
	rules.request_attack("a", 2, {"from": 0, "to": 14, "airborne": true})
	var slowed := Rules.new(15, false, true)
	slowed.restore_state(rules.serialize_state())
	check(slowed.tick(1.0, 0.0).is_empty() and slowed.active_battles_view()[0].elapsed == 0.0
		and slowed.unit_counts("a").soldiers == 1010, "zero battle speed still allows production")
	check(slowed.tick(2.0, 0.5).is_empty() and slowed.active_battles_view()[0].elapsed == 1.0
		and slowed.unit_counts("a").soldiers == 1030, "half-speed travel still produces for every real second")
	check(rules.tick(0.75, 2.0).is_empty() and rules.active_battles_view()[0].elapsed == 1.5
		and rules.active_battles_view()[0].frontControl == 0.0 and rules.unit_counts("a").soldiers == 1000,
		"battle speed advances deployment while production waits for one real second")
	var result := rules.tick(2.5, 2.0)
	check(result.size() == 1 and result[0].actorTroops == 1020 and result[0].targetTroops == 50,
		"battle resolution includes two real seconds of pre-resolution production")
	check(rules.unit_counts("a").soldiers == 980 and rules.unit_counts("b").soldiers == 0
		and rules.unit_counts("waiting").soldiers == 65 and rules.get_participant("a").factoryRemainder == 0.25,
		"post-battle remainder produces only for the winner and the waiting factory runs in real time")

func _ground_on_distant_route() -> void:
	var rules := Rules.new(15, false, true)
	rules.set_soldiers_per_coin(1)
	rules.accept_event(gift("a", "tank", 40, 1, {"bonusTanksPerGift": 1}))
	rules.accept_event(gift("b", "defender", 45))
	rules.place_participant("a", 0)
	rules.place_participant("b", 14)
	rules.start_round()
	check(rules.air_unit("a").is_empty() and rules.request_attack("a", 2, {"from": 0, "to": 14, "airborne": true}).ok,
		"standalone allows a distant attack with zero aircraft")
	var restored := Rules.new(15, false, true)
	check(restored.restore_state(rules.serialize_state()).ok
		and not restored.active_battles_view()[0].has("airUnit"), "distant route can be saved without an aircraft")
	restored.accept_event(gift("a", "reinforce", 4))
	var battle: Dictionary = restored.active_battles_view()[0]
	check(battle.actorPower == 88.0 and battle.targetPower == 45.0,
		"ground tanks and reinforcements count toward power on a distant route")
	var result := restored.tick(20.0)
	check(result.size() == 1 and result[0].winnerId == "a" and result[0].survivors == 22
		and restored.get_region_owner(14) == "a" and not restored.get_participant("a").starterGranted,
		"distant capture uses the displayed combat power and does not award an ineligible starter")

func _legacy_save() -> void:
	var old := Rules.new()
	old.accept_event(gift("legacy", "old", 99, 1, {"bonusHelicoptersPerGift": 2}))
	old.claim_region("legacy", 36)
	var snapshot := old.serialize_state()
	for field in ["automaticHelicopters", "nextAutomaticHelicopters", "bonusJets", "nextBonusJets"]:
		snapshot.participants[0].erase(field)
	var restored := Rules.new(37, true)
	check(restored.restore_state(snapshot).ok and restored.get_region_owner(36) == "legacy"
		and restored.unit_counts("legacy").jets == 0 and restored.unit_counts("legacy").helicopters == 5,
		"schema 1 keeps the original owners, earned vehicles and gift bonuses")
	check(restored.accept_event(gift("legacy", "old", 99)).duplicate
		and restored.accept_event(gift("legacy", "new", 1)).automaticHelicoptersAdded == 1
		and restored.unit_counts("legacy").helicopters == 6, "migration credits only new milestones")
	var again := Rules.new(37, true)
	check(again.restore_state(restored.serialize_state()).ok and again.unit_counts("legacy").helicopters == 6,
		"reopening migrated state never re-awards its historical vehicles")
	again.start_round()
	again.finish_round()
	again.reset_round()
	check(again.get_participant("legacy").is_empty(), "empty new round does not repopulate old armies")
	again.accept_event(gift("legacy", "rejoin-first", 99))
	again.claim_region("legacy", 36)
	again.start_round()
	again.finish_round()
	again.reset_round()
	check(again.accept_event(gift("legacy", "rejoin-second", 1)).automaticHelicoptersAdded == 1,
		"retired player's remainder survives a clean round without restoring their army")

func _standalone_quantity_limit() -> void:
	var old := Rules.new(15)
	old.set_soldiers_per_coin(1)
	var capped := gift("old", "legacy-cap", 150, 1, {"bonusTanksPerGift": Rules.MAX_INTEGER, "bonusFactoriesPerGift": 1})
	old.accept_event(capped)
	old.place_participant("old", 0)
	var rules := Rules.new(15, false, true)
	check(rules.restore_state(old.serialize_state()).ok and rules.unit_counts("old").tanks == Rules.MAX_INTEGER
		and rules.get_participant("old").bonusTanks == Rules.MAX_INTEGER - 1 and rules.accept_event(capped).duplicate,
		"a valid old capped save keeps its visible total and receipts under the lower milestone")
	rules.start_round()
	rules.tick(60.0, 2.0)
	var snapshot := rules.serialize_state()
	check(rules.unit_counts("old").soldiers == 299 and rules.unit_counts("old").tanks == Rules.MAX_INTEGER,
		"production saturates before the next automatic tank would overflow")
	check(not rules.accept_event(gift("old", "excess", 1)).ok and not rules.add_publisher_unit("old", "tank").ok
		and rules.serialize_state() == snapshot, "overflowing gift and manual grant are atomic")

func _air_battle() -> void:
	var rules := Rules.new(15, true)
	rules.set_battle_seconds(36.0)
	rules.accept_event(gift("a", "a-base", 20))
	rules.accept_event(gift("b", "b-base", 18))
	rules.claim_region("a", 0)
	rules.claim_region("b", 14)
	rules.start_round()
	var air := {"from": 0, "to": 14, "airborne": true}
	check(not rules.request_attack("a", 2, air).ok, "air route requires an aircraft even with ground tanks")
	check(rules.accept_event(gift("a", "jets", 0, 2, {"bonusJetsPerGift": 2})).bonusJetsAdded == 4
		and rules.army_power("a") == 2000.0, "jets are independent of coins and contribute force up to the troop cap")
	check(rules.request_attack("a", 2, air).ok, "jet alone opens an air route")
	var saved := Rules.new(15, true)
	check(saved.restore_state(rules.serialize_state()).ok
		and saved.active_battles_view()[0].airUnit == "jet", "saved battle retains its aircraft")
	var deployment := Rules.deployment_seconds(36.0, true)
	check(saved.tick(deployment).is_empty() and saved.active_battles_view()[0].frontControl == 0.0,
		"air deployment uses the existing slow approach")
	saved.tick(16.0 - deployment)
	check(saved.active_battles_view()[0].frontControl > 0.0, "stronger attacker advances after deployment")
	saved.accept_event(gift("b", "b-reinforce", 20, 9, {"bonusJetsPerGift": 1}))
	check(saved.tick(7.0).is_empty() and saved.active_battles_view()[0].frontControl < 0.0,
		"defender's reinforcements reverse the front")
	saved.accept_event(gift("a", "a-reinforce", 400, 1, {"bonusJetsPerGift": 30}))
	check(saved.tick(13.0).is_empty(), "late reinforcement must push the front before resolution")
	var result := saved.tick(60.0)
	check(result.size() == 1 and result[0].winnerId == "a" and saved.get_region_owner(14) == "a",
		"air battle resolves after the front swings back and transfers the region")
	check(saved.unit_counts("b").jets == 0 and saved.unit_counts("a").jets > 0 and saved.unit_counts("a").jets < 34,
		"loser clears jets and winner keeps only surviving jets")
	check(Rules.new(15, true).restore_state(saved.serialize_state()).ok, "resolved battle and attrition validate on reload")

func _air_tank_support() -> void:
	var rules := Rules.new(15, true)
	rules.set_soldiers_per_coin(1)
	rules.accept_event(gift("a", "tank-at-home", 1000, 1, {"bonusTanksPerGift": 25}))
	rules.accept_event(gift("b", "tank-defends", 1500, 1, {"bonusTanksPerGift": 2}))
	rules.place_participant("a", 0)
	rules.place_participant("b", 14)
	rules.start_round()
	var target: Dictionary = rules.get_participant("b")
	check(rules.request_attack("a", int(target.number), {"from": 0, "to": 14, "airborne": true}).ok,
		"legacy air assault starts with automatic aircraft")
	var battle: Dictionary = rules.active_battles_view()[0]
	check(rules.army_power("a") > rules.army_power("b") and battle.actorPower == 1000.0
		and battle.targetPower == 1700.0, "ground tank support stays with defender during an air assault")
	var resolved := rules.tick(60.0)
	check(resolved.size() == 1 and resolved[0].winnerId == "b", "air battle result uses the same power as its moving front")

func _large_force() -> void:
	var rules := Rules.new(15, true)
	rules.accept_event(gift("a", "huge", 200000000, 1, {"bonusJetsPerGift": 1}))
	rules.accept_event(gift("b", "small", 10))
	rules.claim_region("a", 0)
	rules.claim_region("b", 1)
	rules.start_round()
	rules.request_attack("a", 2)
	var result := rules.tick(60.0)
	check(result.size() == 1 and result[0].survivors == 9999999500
		and rules.unit_counts("a").jets == 1, "armies above 32-bit retain exact survivor quantities")
