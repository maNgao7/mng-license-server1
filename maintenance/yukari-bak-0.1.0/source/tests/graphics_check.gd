extends SceneTree
## Isolated output-resolution regression. --capture uses a real GPU/window.
var checks: Array[Dictionary] = []
var observations: Array[Dictionary] = []
var game
var prefix: String

func _initialize() -> void:
	_run.call_deferred()

func _check(value: bool, label: String) -> void:
	checks.append({"name": label, "passed": value})

func _run() -> void:
	create_timer(60.0).timeout.connect(func(): quit(2))
	prefix = "user://graphics-qa-%d" % OS.get_process_id()
	var settings := {"schemaVersion": 3, "preferences": {"quality": "high", "window_mode": "window", "window_maximized": false}}
	var file := FileAccess.open(prefix + "-settings.json", FileAccess.WRITE)
	file.store_string(JSON.stringify(settings))
	file.close()
	game = load("res://mod/main.tscn").instantiate()
	game._settings_file = prefix + "-settings.json"
	game._wins_file = prefix + "-wins.json"
	root.add_child(game)
	current_scene = game
	await create_timer(1.2).timeout
	game.set_process(false)
	game.set_physics_process(false)
	game.player.set_process(false)
	game.player.set_blocked(true)
	game.player.global_position = Vector3(0, 14, 35)
	game.player.camera.look_at(Vector3(0, 12, -8))
	game._story_label.hide()
	var surface = game.player.get_node("Head/Camera/SubViewportContainer")
	var view: SubViewport = surface.get_node("SubViewport")
	var baseline := "--baseline" in OS.get_cmdline_user_args()
	var capture := "--capture" in OS.get_cmdline_user_args() and DisplayServer.get_name() != "headless"
	var player_id: int = game.player.get_instance_id()
	for pixels: Vector2i in [Vector2i(960, 640), Vector2i(1280, 800), Vector2i(1920, 1080), Vector2i(2560, 1440)]:
		root.mode = Window.MODE_WINDOWED
		root.size = pixels
		await process_frame
		await process_frame
		if capture:
			await RenderingServer.frame_post_draw
		var rendered := root.size
		if capture:
			rendered = root.get_texture().get_image().get_size()
		observations.append({"window": str(root.size), "logical": str(root.get_visible_rect().size), "output": str(rendered), "weapon": str(view.size), "weaponMsaa": view.msaa_3d})
		if not baseline:
			_check(view.size == rendered.max(Vector2i(2, 2)), "Weapon uses actual output pixels at %s" % pixels)
			_check(surface is TextureRect and surface.texture == view.get_texture(), "Exactly one view-model texture fills its existing overlay")
			_check(surface.get_global_rect().size.is_equal_approx(root.get_visible_rect().size), "Overlay fills the logical canvas without clipping or bars at %s" % pixels)
			_check(view.msaa_3d == Viewport.MSAA_4X and root.msaa_3d == Viewport.MSAA_4X, "High quality smooths weapon and world at %s" % pixels)
			_check(is_equal_approx(view.scaling_3d_scale, 1.0) and is_equal_approx(root.scaling_3d_scale, 1.0), "Neither viewport is upscaled from reduced 3D resolution")
			var marker: Marker3D = game.player._muzzle_marker()
			var gun_camera: Camera3D = view.get_node("CameraItem")
			var expected: Vector2 = gun_camera.unproject_position(marker.global_position) * root.get_visible_rect().size / Vector2(view.size)
			var actual: Vector2 = game.player.camera.unproject_position(game.player.muzzle_world_position())
			_check(expected.distance_to(actual) < 0.1, "Native-resolution muzzle still matches the view-model at %s" % pixels)
		if capture and pixels == Vector2i(2560, 1440):
			root.get_texture().get_image().save_png(game._qa_path("graphics-before.png" if baseline else "graphics-after.png"))
	if not baseline:
		for quality: String in ["low", "medium", "high"]:
			game._preferences.quality = quality
			game._apply_preferences()
			_check(view.msaa_3d == root.msaa_3d, "Changing quality updates both views without restarting: " + quality)
			_check(game.player.get_instance_id() == player_id, "Graphics changes preserve the running player: " + quality)
		surface.hide()
		await process_frame
		_check(not surface.is_visible_in_tree(), "Overview/menu can hide the gun without creating another window")
		surface.show()
		await process_frame
		_check(surface.visible and view.size == root.size.max(Vector2i(2, 2)), "View-model returns at the correct output resolution")
	var result := {"passed": checks.all(func(item): return item.passed), "checks": checks, "viewports": observations, "baseline": baseline, "rendered": capture, "syntheticOnly": true}
	var report := FileAccess.open(game._qa_path("graphics-before.json" if baseline else "graphics-check.json"), FileAccess.WRITE)
	report.store_string(JSON.stringify(result, "  "))
	report.close()
	for suffix: String in ["-settings.json", "-wins.json"]:
		if FileAccess.file_exists(prefix + suffix):
			DirAccess.remove_absolute(ProjectSettings.globalize_path(prefix + suffix))
	print("BALLOON_GRAPHICS ", JSON.stringify(result))
	await game._quit_cleanly(0 if result.passed else 1)
