extends "res://qa/check-missile-gift.gd"
## Reuse the synthetic gift fixture while measuring its isolated bus and the game mix.
## Pass --self-test and --capture=<path> as in the base fixture.

var _missile_pcm := AudioEffectCapture.new()
var _master_pcm := AudioEffectCapture.new()
var _missile_bus := -1


func donate(player: String, coins: int) -> bool:
	if _missile_bus < 0:
		_missile_bus = AudioServer.get_bus_index(&"TikMnG Missile")
		if _missile_bus >= 0:
			_missile_pcm.buffer_length = 4.0
			_master_pcm.buffer_length = 4.0
			AudioServer.add_bus_effect(_missile_bus, _missile_pcm)
			AudioServer.add_bus_effect(0, _master_pcm)
	return super.donate(player, coins)


func capture(label: String) -> void:
	await super.capture(label)
	var missile_peak := _peak(_missile_pcm)
	var master_peak := _peak(_master_pcm)
	var is_launch := label == "01-fuzeler"
	var minimum := 0.12 if is_launch else 0.36
	check(missile_peak > minimum and master_peak >= missile_peak - 0.025 and master_peak < 1.0,
		"audio reached the game mix with headroom during " + label)
	print("FETIH_MISSILE_GAME_PCM %s: missile %.4f FS, Master %.4f FS" % [label, missile_peak, master_peak])
	if not is_launch and _missile_bus >= 0:
		AudioServer.remove_bus_effect(_missile_bus, AudioServer.get_bus_effect_count(_missile_bus) - 1)
		AudioServer.remove_bus_effect(0, AudioServer.get_bus_effect_count(0) - 1)


func _peak(capture_effect: AudioEffectCapture) -> float:
	var peak := 0.0
	var count := capture_effect.get_frames_available()
	if count > 0:
		for frame in capture_effect.get_buffer(count):
			peak = maxf(peak, maxf(absf(frame.x), absf(frame.y)))
	return peak
