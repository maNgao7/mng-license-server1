extends SceneTree
## Presentation-only checks plus the actual accepted-action entry, all headless.
const Notifications = preload("res://mod/action_notifications.gd")

class ObservedNotifications extends Notifications:
	var chime_calls := 0
	func _play_notification_chime() -> void:
		chime_calls += 1
		super._play_notification_chime()

var checks: Array[Dictionary] = []
const SENDER := {"username": "local_fixture", "nickname": "Yerel deneme"}
const GIFT := {"source": "gift", "giftId": "5655", "giftName": "Gül", "giftCount": 1}

func _initialize() -> void:
	_run.call_deferred()

func _check(ok: bool, title: String) -> void:
	checks.append({"name": title, "passed": ok})

func _receipt(feed, id: String, sender: Dictionary = SENDER, action: String = "add_balloons") -> bool:
	return feed.push_action(id, action, 1, sender, GIFT, "")

func _run() -> void:
	create_timer(25.0).timeout.connect(func(): quit(2))
	_check(DisplayServer.get_name() == "headless", "Narrow regression requires headless mode")
	var effects := AudioServer.get_bus_index("Efekt")
	var shot := AudioServer.get_bus_index("Atış")
	var saved_bus := [AudioServer.is_bus_mute(effects), AudioServer.get_bus_volume_db(effects), AudioServer.is_bus_mute(shot), AudioServer.get_bus_volume_db(shot)]
	var feed := ObservedNotifications.new()
	root.add_child(feed)
	feed.set_process(false)
	var stream: AudioStreamWAV = feed._chime.stream
	var data := stream.data
	var peak := 0
	for index in range(data.size() / 2):
		peak = maxi(peak, absi(data.decode_s16(index * 2)))
	_check(stream.mix_rate == 22050 and stream.format == AudioStreamWAV.FORMAT_16_BITS and not stream.stereo and stream.loop_mode == AudioStreamWAV.LOOP_DISABLED
		and stream.get_length() >= 0.10 and stream.get_length() <= 0.18 and peak > 1000 and peak < 14000 and data.decode_s16(0) == 0 and absi(data.decode_s16(data.size() - 2)) < 3,
		"Original PCM is a quiet 100–180 ms mono non-looping chime with smooth endpoints")
	_check(feed._chime.bus == &"Efekt" and feed._chime.max_polyphony == 1 and feed._chime.volume_db <= -8.0 and not feed._chime.playing, "Idle notifications have one quiet Efekt voice and no autoplay")
	_check(_receipt(feed, "first") and feed._cards.size() == 1 and feed.chime_calls == 1 and feed._chime.playing, "One accepted presented gift plays exactly one chime")
	_check(not _receipt(feed, "first") and not feed.push_action("empty", "add_balloons", 0, SENDER, GIFT, "") and feed.chime_calls == 1, "Duplicate and rejected receipts cannot sound again")
	var card = feed._cards[0].node
	for frame in range(12):
		feed._process(0.01)
		card.queue_redraw()
		feed._portrait_ready("", null)
	_check(feed.chime_calls == 1, "Frames, card redraw and delayed portrait updates never replay the sound")
	_receipt(feed, "second")
	_receipt(feed, "pending-a")
	_receipt(feed, "pending-b")
	_check(feed.chime_calls == 2 and feed._pending.size() == 1 and feed._pending[0].amount == 2, "Only presented cards sound; quantity streaks merge silently in the pending queue")
	feed._process(1.86)
	_check(feed.chime_calls == 3 and feed._cards.size() == 1 and feed._pending.is_empty(), "One merged queued card sounds once when it actually appears")
	feed._process(2.0)
	feed.push_action("follow", "add_balloons", 1, SENDER, {"source": "follow"}, "")
	feed.push_action("like", "add_balloons", 1, SENDER, {"source": "like"}, "")
	_receipt(feed, "expired")
	feed._process(6.0)
	_check(feed.chime_calls == 3 and feed._cards.is_empty() and feed._pending.is_empty(), "Follow, like and stale dropped cards do not trigger gift chimes")
	AudioServer.set_bus_mute(effects, true)
	_receipt(feed, "muted-gift")
	_check(feed.chime_calls == 4 and AudioServer.is_bus_mute(effects) and AudioServer.is_bus_mute(shot) == saved_bus[2] and AudioServer.get_bus_volume_db(shot) == saved_bus[3], "Muted Efekt remains muted; presenting a gift cannot change the independent shot channel")
	AudioServer.set_bus_mute(effects, saved_bus[0])
	feed._process(3.0)
	var player_id := feed._chime.get_instance_id()
	var stream_id := stream.get_instance_id()
	var before_burst := feed.chime_calls
	for index in range(200):
		_receipt(feed, "burst-%d" % index, {"username": "fixture-%d" % index}, "restart_round")
	_check(feed.chime_calls == before_burst + 2 and feed._cards.size() == 2 and feed._pending.size() == feed.MAX_PENDING
		and feed.find_children("*", "AudioStreamPlayer", true, false).size() == 1 and feed._chime.get_instance_id() == player_id and feed._chime.stream.get_instance_id() == stream_id and feed._chime.max_polyphony == 1,
		"A 200-gift burst reuses one cached stream and one non-stacking voice with bounded cards and backlog")
	feed._process(6.0)
	_check(feed.chime_calls == before_burst + 2 and feed._pending.is_empty(), "Overflow and expired burst visuals cannot replay extra chimes")
	var other := Notifications.new()
	root.add_child(other)
	other.set_process(false)
	_check(other._chime.stream == stream, "Multiple notification views reuse the single synthesized resource")
	other.queue_free()
	feed._chime.stop()
	feed._chime.stream = null
	feed.queue_free()
	_check([AudioServer.is_bus_mute(effects), AudioServer.get_bus_volume_db(effects), AudioServer.is_bus_mute(shot), AudioServer.get_bus_volume_db(shot)] == saved_bus,
		"All standalone notification presentations preserve the existing bus settings")
	# Real scene integration uses the same gift presentation API as accepted LIVE.
	var game = load("res://mod/main.tscn").instantiate()
	var prefix := "user://notification-chime-local-%d" % OS.get_process_id()
	game._settings_file = prefix + "-settings.json"
	game._wins_file = prefix + "-wins.json"
	game.state.balloons = 64
	root.add_child(game)
	current_scene = game
	game.set_process(false)
	game.set_physics_process(false)
	game.cloud.set_physics_process(false)
	game.player.set_blocked(true)
	game._notifications.set_process(false)
	# Opening the real scene legitimately applies its own saved/default preferences.
	var scene_bus := [AudioServer.is_bus_mute(effects), AudioServer.get_bus_volume_db(effects), AudioServer.is_bus_mute(shot), AudioServer.get_bus_volume_db(shot)]
	var metadata := {"sender": SENDER, "presentation": GIFT}
	_check(game._apply_action("upgrade_weapon", 1, "actual-chime-gift", "Yerel deneme", metadata)
		and game.state.weapon_tier == 1 and game._notifications._cards.size() == 1 and game._notifications._chime.playing,
		"Actual scene accepted gift entry upgrades once and presents one sounding notification")
	_check(not game._apply_action("upgrade_weapon", 1, "actual-chime-gift", "Yerel deneme", metadata)
		and game.state.weapon_tier == 1 and game._notifications._cards.size() == 1,
		"Replaying the accepted gift cannot create a second action or presented card")
	game._notifications.shutdown_audio()
	_check(not game._notifications._chime.playing and game._notifications._chime.stream == null, "Notification audio shuts down before mixer retirement")
	_check([AudioServer.is_bus_mute(effects), AudioServer.get_bus_volume_db(effects), AudioServer.is_bus_mute(shot), AudioServer.get_bus_volume_db(shot)] == scene_bus,
		"Actual accepted gift presentation never changes the scene's audio preferences")
	var result := {"passed": checks.all(func(check): return check.passed), "checks": checks, "syntheticOnly": true,
		"actualScene": "res://mod/main.tscn", "gpuUsed": false, "liveConnected": false, "listeningVerified": false,
		"chimeMs": stream.get_length() * 1000.0, "peakPcm": peak}
	print("BALLOON_NOTIFICATION_CHIME ", JSON.stringify(result))
	await game._quit_cleanly(0 if result.passed else 1)
