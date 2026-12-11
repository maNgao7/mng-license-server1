extends SceneTree
var app: Node
func _initialize() -> void:
	run.call_deferred()
func run() -> void:
	var account := ""
	for arg in OS.get_cmdline_user_args():
		if arg.begins_with("--live-account="):
			account = arg.trim_prefix("--live-account=")
	if account.is_empty() or not OS.get_environment("TIKMNG_ANIMAL_PROFILE").contains("live-proof-"):
		quit(1)
		return
	app = load("res://mod/LiveWar.gd").new()
	app.mod_root = "res://mod"
	root.add_child(app)
	var reply: Dictionary = await app.live.connect_account(account)
	var counts := {"chat": 0, "like": 0, "follow": 0, "gift": 0}
	var seen := {}
	app.live.poll.request_completed.connect(func(result: int, code: int, _headers: PackedStringArray, bytes: PackedByteArray):
		if result != HTTPRequest.RESULT_SUCCESS or code != 200:
			return
		var packet: Variant = JSON.parse_string(bytes.get_string_from_utf8())
		if not packet is Dictionary:
			return
		for row: Variant in packet.get("events", []):
			if not row is Dictionary or not row.get("value") is Dictionary:
				continue
			var event: Dictionary = row.value
			var receipt: String = str(event.get("eventId", ""))
			var kind: String = str(event.get("type", ""))
			if not receipt.is_empty() and not seen.has(receipt) and counts.has(kind):
				seen[receipt] = true
				counts[kind] += 1)
	var connected := false
	for second in 40:
		await create_timer(1.0).timeout
		connected = connected or app.live.status.get("status") == "connected"
		if second >= 10 and not str(reply.get("error", "")).is_empty():
			break
	var report := {"account": account, "connected": connected, "status": app.live.status,
		"connectionReply": reply, "eventsObserved": counts,
		"participants": app.rules.view_state().participants.size(), "giftReserveEmpty": app.gift_reserve.is_empty(),
		"giftEventsDeliveredToGame": counts.gift,
		"syntheticEventsInjected": false, "chatMessagesSent": false}
	var file := FileAccess.open(app.profile_dir.path_join("live-result.json"), FileAccess.WRITE)
	if file != null:
		file.store_string(JSON.stringify(report))
		file.close()
	print("FETIH_REAL_LIVE_RESULT: ", JSON.stringify(report))
	app.queue_free()
	await process_frame
	quit(0 if connected else 2)
