extends SceneTree
## Used against the exported PCK to reject stale imported shot audio.
func _initialize() -> void:
	var assets: Array[Dictionary] = []
	for name: String in ["shot-light", "shot-serial", "shot-carbine", "shot-heavy", "shot-rapid", "balloon-burst"]:
		var clip: AudioStreamWAV = load("res://mod/art/audio/%s.wav" % name)
		var hash := HashingContext.new()
		hash.start(HashingContext.HASH_SHA256)
		hash.update(clip.data)
		assets.append({"name": name, "format": clip.format, "rate": clip.mix_rate, "stereo": clip.stereo, "encodedBytes": clip.data.size(), "encodedSha256": hash.finish().hex_encode()})
	print("BALLOON_AUDIO_ASSETS ", JSON.stringify(assets))
	quit()
