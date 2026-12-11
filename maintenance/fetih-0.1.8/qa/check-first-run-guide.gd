extends SceneTree
const Guide = preload("res://mod/FirstRunGuide.gd")
func _initialize() -> void:
	run.call_deferred()
func run() -> void:
	if "--self-test" not in OS.get_cmdline_user_args() or OS.get_environment("TIKMNG_ANIMAL_PROFILE").is_empty():
		quit(1)
		return
	var app: Node = load("res://mod/LiveWar.gd").new()
	app.mod_root = "res://mod"
	root.add_child(app)
	await process_frame
	var before: Dictionary = app.rules.serialize_state()
	if not Guide.should_show(app.profile_dir):
		quit(1)
		return
	var guide: Control = Guide.show_once(app, true)
	await process_frame
	await process_frame
	if guide == null or guide.panel.size.x < 360 or guide.close_button == null:
		quit(1)
		return
	if DisplayServer.get_name() != "headless":
		await RenderingServer.frame_post_draw
		root.get_texture().get_image().save_png(app.profile_dir.path_join("first-run-guide.png"))
	guide.dismiss()
	await process_frame
	if Guide.should_show(app.profile_dir) or app.rules.serialize_state() != before:
		quit(1)
		return
	app.queue_free()
	await process_frame
	print("FETIH_FIRST_RUN_GUIDE_OK")
	quit(0)
