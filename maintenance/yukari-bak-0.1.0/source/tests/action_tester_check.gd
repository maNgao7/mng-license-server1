extends SceneTree

const Tester = preload("res://mod/action_tester.gd")
const Settings = preload("res://mod/interaction_settings.gd")
const InteractionsPanel = preload("res://mod/interactions_panel.gd")
const Notifications = preload("res://mod/action_notifications.gd")
var checks: Array[Dictionary] = []
var requests: Array[Dictionary] = []

func _initialize() -> void:
	_run.call_deferred()

func _check(ok: bool, title: String) -> void:
	checks.append({"name": title, "passed": ok})

func _run() -> void:
	create_timer(20.0).timeout.connect(func(): quit(1))
	var tester := Tester.new()
	root.add_child(tester)
	tester.test_requested.connect(func(action: String, amount: int): requests.append({"action": action, "amount": amount}))
	await process_frame
	_check(requests.is_empty(), "Ready never applies an action")
	_check(tester._action.item_count == 8 and tester._button.text == "Dene", "Eight named manual actions")
	for index in range(8):
		tester._action.select(index)
		tester._action.item_selected.emit(index)
		var maximum := 1000000 if index < 2 else 1 if index >= 5 else 3 if index == 4 else 4
		_check(tester._amount.min_value == 1 and tester._amount.max_value == maximum, "Action %d range" % index)
		tester._amount.get_line_edit().text = str(maximum + 10)
		tester._button.pressed.emit()
		_check(requests.back() == {"action": Settings.ACTIONS[index], "amount": maximum}, "Dene emits selected action with bounded quantity %d" % index)
	tester._action.select(4)
	tester._action.item_selected.emit(4)
	_check(tester._unit.text == "ahtapot" and "tur bitene kadar" in tester._description.text, "Helper units and lifetime explanation")
	tester.present_result("summon_helper", 3, 1, {"helpers": 2}, {"helpers": 3})
	_check("uygulanan 1 ahtapot" in tester._result.text and "2 → 3" in tester._result.text, "Result reports actual added slots")
	tester.present_result("summon_helper", 3, 0, {}, {})
	_check("Yeni ahtapot eklenmedi" in tester._result.text, "Refresh or full pool does not claim new slots")
	tester._action.select(1)
	tester._action.item_selected.emit(1)
	_check(tester._description.text == "Balon patlat seçilen miktarı isabette kademeli azaltır.", "Pop explanation describes synchronized impact batches")
	tester._amount.get_line_edit().text = "1000"
	tester._button.pressed.emit()
	_check(requests.back() == {"action": "pop_balloons", "amount": 1000}, "1000 balloon manual input")
	tester.present_result("pop_balloons", 1000, 250, {"balloons": 250}, {"balloons": 0})
	_check("istenen 1.000" in tester._result.text and "uygulanan 250 balon" in tester._result.text and "250 → 0" in tester._result.text, "Actual result differs truthfully from request")
	var panel := InteractionsPanel.new()
	root.add_child(panel)
	_check(not panel.values().like.enabled and not panel.values().follow.enabled, "LIVE defaults remain disabled")
	for invalid in [null, "bad", INF]:
		var normalized := Settings.normalize({"follow": {"action": "summon_helper", "amount": invalid}})
		_check(normalized.follow.amount == 3 and not normalized.follow.enabled, "Invalid helper amount cannot retain the ten-balloon default")
	panel.load_values({"like": {"enabled": true, "threshold": 10, "action": "summon_helper", "amount": 1000}})
	_check(panel.values().like.amount == 3 and panel._controls.like.unit.text == "ahtapot", "Helper settings normalize and display three-cap")
	panel._controls.like.action.select(0)
	panel._controls.like.action.item_selected.emit(0)
	_check(panel._controls.like.amount.max_value == 1000 and panel._controls.like.unit.text == "balon", "Legacy balloon range restores")
	_check(Settings.ACTIONS == ["add_balloons", "pop_balloons", "upgrade_weapon", "downgrade_weapon", "summon_helper", "pop_all", "restart_round", "grant_win"], "New actions append after the five saved indices")
	_check(Tester.LABELS == InteractionsPanel.LABELS, "Tester and interaction labels share action order")
	for index in range(5, 8):
		var action: String = Settings.ACTIONS[index]
		tester._action.select(index)
		tester._action.item_selected.emit(index)
		var unit: String = "WIN" if index == 7 else "eylem"
		_check(tester._unit.text == unit, "Special tester unit " + action)
		if action == "pop_all":
			_check("roket" in tester._description.text and "isabette" in tester._description.text, "Pop all describes rocket impact")
		elif action == "restart_round":
			_check("1.000.000" in tester._description.text and "ilk silah" in tester._description.text and "WIN skoru korunur" in tester._description.text, "Restart describes fresh round with retained WIN")
		else:
			_check("hemen" in tester._description.text and "10 saniyelik" in tester._description.text and "ikinci WIN verilmez" in tester._description.text, "Grant WIN describes immediate award and reunion without duplicate")
		for invalid in [null, "bad", INF, 100, 0, 2]:
			var normalized: Dictionary = Settings.normalize({"follow": {"action": action, "amount": invalid}})
			_check(normalized.follow.amount == 1 and not normalized.follow.enabled, "Special fallback amount is always one " + action)
		panel.load_values({"like": {"enabled": true, "threshold": 10, "action": action, "amount": 100}, "follow": {"enabled": true, "action": action}})
		for source in ["like", "follow"]:
			_check(panel.values()[source].amount == 1 and panel._controls[source].amount.max_value == 1 and panel._controls[source].unit.text == unit, "Special selector cap and unit " + source + action)
		tester.pending_result(action, 1)
		_check("animasyon bekleniyor" in tester._result.text and not "uygulanan" in tester._result.text, "Pending does not claim application " + action)
		tester._action.item_selected.emit(index)
		_check("animasyon bekleniyor" in tester._result.text, "Selection retains pending result " + action)
		await process_frame
		_check("animasyon bekleniyor" in tester._result.text, "No timer fabricates completion " + action)
		tester.present_result(action, 1, 1, {"wins": 7}, {"wins": 8 if action == "grant_win" else 7})
		_check("uygulanan 1 " + unit in tester._result.text and not "bekleniyor" in tester._result.text, "Main completion replaces pending " + action)
		if action == "grant_win":
			_check("WIN: 7 → 8" in tester._result.text and "animasyonu devam eder" in tester._result.text and "ikinci WIN verilmez" in tester._result.text, "Grant reports actual one WIN delta and ongoing animation")
	tester.present_result("grant_win", 1, 0, {"wins": 8}, {"wins": 8})
	_check("uygulanan 0 WIN" in tester._result.text and "WIN: 8 → 8" in tester._result.text and not "devam eder" in tester._result.text, "Unapplied grant never claims WIN or animation")
	tester.present_result("restart_round", 1, 1, {}, {"wins": 8})
	_check("WIN: 8" in tester._result.text, "After-only WIN snapshot remains visible")
	var notices := Notifications.new()
	root.add_child(notices)
	var sender := {"username": "fixture", "nickname": "Fixture", "avatarUrl": ""}
	_check(notices.push_action("fixture-helper", "summon_helper", 1, sender, {"source": "follow"}, ""), "Helper card accepts applied slot count without downloading portraits")
	var labels: Array[Node] = notices._cards[0].node.find_children("*", "Label", true, false)
	_check(labels.any(func(label): return label.text == "Yardımcı çağırdı: 1 ahtapot"), "Helper card uses applied amount")
	_check(not notices.push_action("fixture-helper", "summon_helper", 1, sender, {}, ""), "Repeated notification does not duplicate")
	for action in Settings.SPECIAL_ACTIONS:
		notices._process(2.0)
		var event_id: String = "fixture-" + action
		_check(notices.push_action(event_id, action, 1, sender, {"source": "follow"}, ""), "Special notification accepted " + action)
		_check(not notices.push_action(event_id, action, 1, sender, {}, ""), "Special notification replay ignored " + action)
		var special_labels: Array[Node] = notices._cards.back().node.find_children("*", "Label", true, false)
		var expected: String = {"pop_all": "Hepsini patlattı", "restart_round": "Baştan başlattı", "grant_win": "WIN +1"}[action]
		_check(special_labels.any(func(label): return label.text == expected), "Special applied notification text " + action)
	for action in Settings.SPECIAL_ACTIONS:
		for sequence in range(4):
			notices.push_action("dense-%s-%d" % [action, sequence], action, 1, sender, {"source": "gift", "giftId": "5655", "giftCount": 100}, "")
	_check(notices._pending.size() >= 9 and notices._pending.all(func(entry): return entry.amount == 1 and entry.context.giftCount == 100), "Dense special receipts stay separate with original gift counts")
	tester.free()
	panel.free()
	notices.free()
	await create_timer(0.18).timeout
	var passed := checks.all(func(check): return check.passed)
	print("BALLOON_ACTION_TESTER ", JSON.stringify({"passed": passed, "checks": checks, "syntheticOnly": true, "liveEventsTested": false}))
	quit(0 if passed else 1)
