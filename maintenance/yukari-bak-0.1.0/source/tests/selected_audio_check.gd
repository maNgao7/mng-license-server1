extends SceneTree

var checks: Array[Dictionary] = []
var game
var prefix: String

func _initialize() -> void:
	_run.call_deferred()

func _check(value: bool, label: String) -> void:
	checks.append({"name": label, "passed": value})

func _run() -> void:
	create_timer(25.0).timeout.connect(func(): quit(2))
	game = load("res://mod/main.tscn").instantiate()
	prefix = "user://selected-audio-qa-%d" % OS.get_process_id()
	game._settings_file = prefix + "-settings.json"
	game._wins_file = prefix + "-wins.json"
	root.add_child(game)
	current_scene = game
	game.set_process(false)
	await create_timer(0.9).timeout
	game.set_physics_process(false)
	game.player.set_process(false)
	game.player.set_physics_process(false)
	game.player.set_blocked(true)
	game.cloud.set_physics_process(false)
	game.pellets.set_physics_process(false)
	game.pellets.clear()
	for tier in range(preload("res://mod/flight_state.gd").WEAPON_NAMES.size()):
		game.player.set_tier(tier)
		game.player._play_shot()
		var voice: AudioStreamPlayer = game.player._shot_players[(game.player._next_shot_voice + 7) % 8]
		var expected: AudioStreamWAV = game.player._rocket_shot if tier >= 8 else game.player.SHOT_STREAMS[tier]
		_check(voice.stream == expected and voice.bus == &"Atış",
			"Tier %d uses its authored shot on the separate shot volume channel" % tier)
		_check(voice.stream.format == AudioStreamWAV.FORMAT_16_BITS, "Tier %d preserves selected transient detail as PCM16" % tier)
		_check(voice.stream.get_length() > 0.02 and voice.stream.get_length() < (0.6 if tier >= 8 else 0.17),
			"Tier %d keeps a bounded onset/body without a long sound backlog" % tier)
	game.player.stop_shot_audio()
	_check(game.player._shot_players.size() == 8 and game.player._shot_players.all(func(voice): return voice.stream == null and not voice.playing),
		"All ten tiers share eight bounded shot voices, released on audio cleanup")
	var before: int = game._pop_index
	game._play_pending_pop()
	_check(game._pop_index == before, "Empty/stale deferred audio flush cannot replay a pop")
	game.cloud.reset_cloud(1)
	game.state.balloons = 1
	game.cloud.rotation = Vector3.ZERO
	var target: Vector3 = game.cloud.to_global(game.cloud.centers[0])
	game.pellets.fire(target + Vector3(0, 0, 3), Vector3.FORWARD, 0)
	_check(game._pop_index == before and game.state.balloons == 1, "Launching a pellet does not play a balloon pop before impact")
	for step in range(10):
		game.pellets._physics_process(1.0 / 60.0)
	_check(game.state.balloons == 0 and game._pending_pop_count == 1,
		"Actual pellet contact removes the balloon and queues its matching audio")
	await process_frame
	await process_frame
	_check(game._pop_index == before + 1 and game._pending_pop_count == 0,
		"The hit sound flushes without another gameplay physics tick")
	var pop: AudioStreamPlayer3D = game._pop_sounds[before % 8]
	_check(pop.stream == game.POP_SOUND and pop.pitch_scale == 1.0 and pop.bus == &"Balon",
		"Balloon uses the exact selected hard-pop clip, fixed pitch and its own volume bus")
	_check(pop.stream.get_length() < 0.25, "Balloon pop has no long silent notification tail")
	_check(pop.stream.format == AudioStreamWAV.FORMAT_16_BITS, "Selected balloon pop is imported without lossy compression")
	game._play_pending_pop()
	_check(game._pop_index == before + 1, "A later fallback flush never doubles the same hit")
	before = game._pop_index
	game._queue_pop(target, 64)
	game._queue_pop(target + Vector3.RIGHT, 5)
	await process_frame
	await process_frame
	_check(game._pop_index == before + 1 and game._pending_pop_count == 0,
		"Same-frame shotgun impacts share one pop instead of a delayed sound backlog")
	_check(game.player.SHOT_STREAMS.size() == 8 and game.player._rocket_shot != null and game.player.SHOT_PITCH.size() == 10 and game.player.SHOT_LEVEL.size() == 10,
		"Eight selected-source tiers and two rocket tiers have their own clip, pitch and channel level")
	var original_paths := ["shot-light.wav", "shot-serial.wav", "shot-carbine.wav", "shot-heavy.wav", "shot-rapid.wav"]
	for original in range(original_paths.size()):
		var tier: int = original if original < 4 else 5
		_check(game.player.SHOT_STREAMS[tier].resource_path.get_file() == original_paths[original], "Original weapon %d preserves its selected clip at tier %d" % [original, tier])
	_check(game.player.SHOT_STREAMS[4] == game.player.SHOT_STREAMS[3], "Inserted dual shotgun reuses the approved shotgun character")
	game._preferences_timer.stop()
	for suffix in ["-settings.json", "-settings.json.tmp", "-wins.json", "-wins.json.tmp"]:
		if FileAccess.file_exists(prefix + suffix):
			DirAccess.remove_absolute(ProjectSettings.globalize_path(prefix + suffix))
	var result := {"passed": checks.all(func(item): return item.passed), "checks": checks, "syntheticOnly": true}
	var report := FileAccess.open(game._qa_path("selected-audio-check.json"), FileAccess.WRITE)
	report.store_string(JSON.stringify(result, "  "))
	report.close()
	print("BALLOON_SELECTED_AUDIO ", JSON.stringify(result))
	await game._quit_cleanly(0 if result.passed else 1)
