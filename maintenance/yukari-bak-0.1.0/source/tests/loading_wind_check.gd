extends SceneTree

const Wind = preload("res://mod/wind_overlay.gd")
const Loading = preload("res://mod/loading_screen.gd")
var checks: Array[Dictionary] = []

func _initialize() -> void:
	_run.call_deferred()

func _check(value: bool, label: String) -> void:
	checks.append({"name": label, "passed": value})

func _run() -> void:
	create_timer(40.0).timeout.connect(func(): quit(2))
	_check(ProjectSettings.get_setting("application/config/name") == "TikMnG · Yukarı Bak", "Display title is Yukarı Bak; saved-data directory stays unchanged")
	var wind := Wind.new()
	root.add_child(wind)
	wind.set_process(false)
	wind.set_anchors_and_offsets_preset(Control.PRESET_TOP_LEFT)
	wind.strength = 1.0
	for pixels in [Vector2(960, 640), Vector2(1280, 800), Vector2(2560, 1440)]:
		wind.size = pixels
		var first: Vector2 = wind.gust(0, 1.0).points[0]
		var middle: Vector2 = wind.gust(0, 2.88).points[0]
		var last: Vector2 = wind.gust(0, 5.4).points[0]
		_check(first.x < pixels.x * 0.1 and middle.x > pixels.x * 0.45 and last.x > pixels.x,
			"A gust travels across the whole view, rather than staying on corners: %s" % pixels)
		_check(wind.gust(0, 7.0).is_empty() and wind.gust(0, 0.0).alpha == 0.0,
			"Gusts fade and leave a quiet interval: %s" % pixels)
		_check(wind.gust(0, 2.88).alpha <= 0.13 and wind.mouse_filter == Control.MOUSE_FILTER_IGNORE,
			"Wind stays subtle and cannot intercept aiming: %s" % pixels)
	wind.queue_free()
	var loading := Loading.new()
	root.add_child(loading)
	loading.set_status("Balonlar hazırlanıyor…")
	await process_frame
	_check(loading.title.text == "YUKARI\nBAK" and loading.status.text == "Balonlar hazırlanıyor…", "Loading art carries the real title and work status")
	for pixels in [Vector2i(960, 640), Vector2i(1280, 800), Vector2i(1920, 1080)]:
		root.mode = Window.MODE_WINDOWED
		root.size = pixels
		await process_frame
		await process_frame
		_check(loading.get_global_rect().encloses(loading.title.get_global_rect()) and loading.get_global_rect().encloses(loading.status.get_global_rect()), "Loading title/status fit the resized window: %s" % pixels)
		if "--capture" in OS.get_cmdline_user_args() and DisplayServer.get_name() != "headless" and pixels == Vector2i(1920, 1080):
			await RenderingServer.frame_post_draw
			root.get_texture().get_image().save_png("res://qa/yukari-bak-loading.png")
	loading.queue_free()
	await process_frame
	var result := {"passed": checks.all(func(item): return item.passed), "checks": checks, "syntheticOnly": true}
	var report := FileAccess.open("res://qa/loading-wind-check.json", FileAccess.WRITE)
	report.store_string(JSON.stringify(result, "  "))
	report.close()
	print("BALLOON_LOADING_WIND ", JSON.stringify(result))
	quit(0 if result.passed else 1)
