extends SceneTree
var game
func _initialize() -> void:
	_run.call_deferred()
func _snap(name: String) -> void:
	game._update_hud()
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png(game._qa_path(name + ".png"))
func _run() -> void:
	create_timer(40.0).timeout.connect(func(): quit(2))
	game = load("res://mod/main.tscn").instantiate()
	var prefix := "user://center-visual-isolated-%d" % OS.get_process_id()
	game._settings_file = prefix + ".json"
	game._wins_file = prefix + "-wins.json"
	root.add_child(game)
	current_scene = game
	while game._warming:
		await process_frame
	print("CENTER_STAGE ready")
	game.tree_exiting.connect(func(): print("CENTER_STAGE exiting ", game._quitting, " ", get_stack()))
	game.set_process(false)
	game.set_physics_process(false)
	game.player.set_blocked(true)
	game.cloud.set_physics_process(false)
	game._story_label.hide()
	game.overview_active = true
	game.overview.current = true
	game.overview.global_position = Vector3(24, 25, 42)
	game.overview.look_at(game.house.global_position + Vector3(0, 12, 0))
	game.player.get_node("Head/Camera/SubViewportContainer").hide()
	print("CENTER_STAGE setup")
	game._apply_action("pop_all", 1, "native-center-empty", "", {}, true)
	print("CENTER_STAGE launched")
	await create_timer(1.3).timeout
	print("CENTER_STAGE empty")
	game._apply_action("add_balloons", 979, "native-center-979", "", {}, true)
	await create_timer(0.8).timeout
	await _snap("center-refill-979")
	var central := true
	for i in range(game.cloud._slots.size()):
		central = central and game.cloud._slots[i] == i
	var master := AudioServer.get_bus_index(&"Master")
	var recorder := AudioEffectRecord.new()
	recorder.format = AudioStreamWAV.FORMAT_16_BITS
	var slot := AudioServer.get_bus_effect_count(master)
	AudioServer.add_bus_effect(master, recorder)
	recorder.set_recording_active(true)
	game._apply_action("pop_balloons", 50, "native-bomb-and-pop", "", {}, true)
	await create_timer(0.70).timeout
	var boom_active: bool = game.action_fx._bomb_voices.any(func(v): return v.playing)
	var pop_voice: AudioStreamPlayer3D = game._pop_sounds[(game._pop_index - 1) % game._pop_sounds.size()]
	var louder_pop: bool = pop_voice.volume_db == 6.0 and pop_voice.max_db == 4.0
	await create_timer(0.6).timeout
	recorder.set_recording_active(false)
	var recording := recorder.get_recording()
	AudioServer.remove_bus_effect(master, slot)
	var peak := 0.0
	var energy := 0.0
	for i in range(recording.data.size() / 2):
		var sample := float(recording.data.decode_s16(i * 2)) / 32768.0
		peak = maxf(peak, absf(sample))
		energy += sample * sample
	var rms := sqrt(energy / maxi(1, recording.data.size() / 2))
	recording.save_to_wav(game._qa_path("bomb-and-selected-pop.wav"))
	var result := {"passed": central and game.state.balloons == 929 and boom_active and louder_pop and peak > 0.03 and peak < 0.99, "centralSlots": central, "refillTotal": 979, "afterPopTotal": game.state.balloons, "bombAtImpact": boom_active, "selectedPopBoosted": louder_pop, "mixedPeak": peak, "mixedRms": rms, "syntheticOnly": true}
	FileAccess.open(game._qa_path("center-visual-audio.json"), FileAccess.WRITE).store_string(JSON.stringify(result, "  "))
	print("BALLOON_CENTER_VISUAL_AUDIO ", JSON.stringify(result))
	for suffix in [".json", ".json.tmp", "-wins.json", "-wins.json.tmp"]:
		DirAccess.remove_absolute(ProjectSettings.globalize_path(prefix + suffix))
	await game._quit_cleanly(0 if result.passed else 1)
