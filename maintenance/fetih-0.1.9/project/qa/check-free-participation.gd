extends SceneTree

var failures := 0
const Rules = preload("res://mod/WarRules.gd")

func _initialize() -> void:
	run.call_deferred()

func check(ok: bool, message: String) -> void:
	if not ok:
		failures += 1
		printerr("FREE_PARTICIPATION_FAILED: " + message)

func chat(receipt: String, who: String, command: String) -> Dictionary:
	return {"type": "chat", "eventId": receipt, "username": who, "nickname": who, "comment": command}

func engagement(kind: String, receipt: String, who: String, count: int = 1) -> Dictionary:
	return {"type": kind, "eventId": receipt, "username": who, "nickname": who,
		"broadcastChannel": "local-test", "likeCount": count}

func run() -> void:
	if "--self-test" not in OS.get_cmdline_user_args():
		quit(1)
		return
	var app: Node = load("res://mod/LiveWar.gd").new()
	app.mod_root = "res://mod"
	root.add_child(app)
	await process_frame
	for i in 6:
		var command: String = ["katıl", "katil", "KATİL", "KATIL", "Katil", "Katıl"][i]
		var who := "participant_%d" % i
		check(app.accept_live_event(chat("join-%d" % i, who, command)), "join accepted " + command)
		check(app.rules.get_participant(who).get("troops") == 250, "all six joins grant 250")
		check(app.accept_live_event(chat("join-%d" % i, who, command)), "join replay acknowledged")
		check(app.accept_live_event(chat("join-new-%d" % i, who, command)), "fresh repeated command acknowledged")
		check(app.rules.get_participant(who).get("troops") == 250, "repeat join gives no extra troops")
	check(app.accept_live_event(engagement("like", "like-99", "likes", 99)), "99 likes accepted")
	check(app.rules.get_participant("likes").is_empty(), "99 likes do not create a reward")
	check(app.accept_live_event(engagement("like", "like-1", "likes", 1)), "threshold reached")
	check(app.rules.get_participant("likes").get("troops") == 250, "100 likes grant 250")
	check(app.accept_live_event(engagement("like", "like-100", "likes", 100)), "next threshold reached")
	check(app.rules.get_participant("likes").get("troops") == 500, "next 100 likes grant next 250")
	app.accept_live_event(engagement("like", "like-100", "likes", 100))
	check(app.rules.get_participant("likes").get("troops") == 500, "like replay has no effect")
	app.accept_live_event(engagement("follow", "follow-1", "follower"))
	app.accept_live_event(engagement("follow", "follow-2", "follower"))
	check(app.rules.get_participant("follower").get("troops") == 250, "follow reward once per person/channel")
	app.accept_live_event(chat("follower-chat", "follower", "katıl"))
	check(app.rules.get_participant("follower").get("troops") == 500, "independent free sources each grant 250")
	var saved: Dictionary = app.rules.serialize_state()
	var restored := Rules.new(app.canvas.regions.size(), false, true)
	check(restored.restore_state(saved).ok, "rules save restores")
	var follow_event := {"type": "follow", "eventId": "follow-after-restart", "participantId": "follower",
		"username": "follower", "nickname": "follower", "portraitUrl": "", "broadcastChannel": "local-test"}
	check(not restored.accept_engagement(follow_event, Rules.DEFAULT_ENGAGEMENT_ACTIONS.follow).applied,
		"reopening does not grant follow twice")
	var before: Dictionary = app.rules.serialize_state()
	for count in [1, 50, 100, 1000000]:
		for gift in ["5655", "5269", "6820", "11046", "unknown"]:
			check(app.accept_live_event({"type": "gift", "eventId": "gift-%s-%d" % [gift, count],
				"username": "gift_only", "giftId": gift, "giftCoinValue": 1000, "repeatCount": count}), "gift ignored")
	check(app.rules.serialize_state() == before, "all gifts leave entire rules state unchanged")
	check(app.gift_reserve.is_empty() and app.unknown_gifts.is_empty(), "no gift identity reserve")
	check(app.rules.get_participant("gift_only").is_empty(), "gift does not join a participant")
	app.gift_reserve["old-gift"] = {"grant": {"participantId": "gift_only"}}
	app._approve_gifts("gift_only")
	app._approve_attack_request("old-gift")
	app._commit_gifts(["old-gift"])
	app._refresh_reserve()
	check(app.rules.serialize_state() == before, "legacy approval entry points cannot grant troops")
	check(app.gift_reserve.is_empty(), "legacy gift reserve discarded")
	check(not app.save_gift_actions({"5655": {"unit": "soldiers", "count": 1000}}), "gift rules cannot be enabled")
	check(app.can_grant_soldiers("participant_0", 50), "manual grant target accepted")
	check(not app.can_grant_soldiers("gift_only", 50), "manual grant cannot join unknown identity")
	check(app.grant_publisher_soldiers("participant_0", 400).ok, "manual grant applied")
	check(app.rules.get_participant("participant_0").get("troops") == 650, "manual amount exact")
	check(app.rules.get_participant("participant_0").get("coinTotal") == 0, "manual grant is not coin credit")
	check(not app.grant_publisher_soldiers("participant_0", 0).ok, "zero manual grant rejected")
	check(not app.grant_publisher_soldiers("participant_0", -1).ok, "negative manual grant rejected")
	check(app.rules.unit_counts("participant_0").tanks >= 4, "soldier-based vehicles preserved")
	check(app.drop_army("participant_0", 0).ok, "army can be placed")
	check(app.drop_army("participant_1", 1).ok, "opponent can be placed")
	check(app.rules.start_round().ok, "round starts")
	check(app.rules.finish_round().ok, "round finishes")
	check(not app.can_grant_soldiers("participant_0", 50), "finished round does not accept manual credit")
	check(app.rules.reset_round().ok, "new round resets")
	app._settings_dialog()
	await process_frame
	check(is_instance_valid(app.private_gift_status_label), "private receiver status shown in settings")
	check(app.private_gift_status_label.text.contains("Beklemede"), "receiver initially awaits live connection")
	app.live.status = {"status": "connected", "privateGiftReceiver": {"active": true, "receivedPackets": 10}}
	app._live_status()
	check(app.private_gift_status_label.text.contains("Etkin"), "receiver status activates with bridge")
	check(not app.private_gift_status_label.text.contains("http") and not app.private_gift_status_label.text.contains("10"), "no receiver URL or event count displayed")
	app.live.status = {"status": "disconnected"}
	app._live_status()
	check(app.private_gift_status_label.text.contains("Beklemede"), "receiver status clears when disconnected")
	app.dialog.hide()
	app.queue_free()
	await process_frame
	if failures == 0:
		print("FETIH_FREE_PARTICIPATION_OK")
	quit(0 if failures == 0 else 1)
