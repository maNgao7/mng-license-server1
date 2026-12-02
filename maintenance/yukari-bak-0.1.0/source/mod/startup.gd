extends Node
## Keep the heavy scene's preload graph out of the first visible frame.
const Loading = preload("res://mod/loading_screen.gd")
const SCENE := "res://mod/main.tscn"
const TIMEOUT_MS := 90000
var marks: Dictionary = {}
var game: Node
var cover: Control
var _began := Time.get_ticks_msec()
var _finished := false

func _mark(stage: String) -> void:
	marks[stage] = Time.get_ticks_usec() / 1000.0
	print("STARTUP_STAGE ", stage, " ", marks[stage])

func _ready() -> void:
	_mark("shell_ready")
	var layer := CanvasLayer.new()
	layer.layer = 100
	add_child(layer)
	cover = Loading.new()
	layer.add_child(cover)
	get_tree().set_meta("startup_cover", cover)
	_load_game.call_deferred()
	if "--qa-startup" in OS.get_cmdline_user_args():
		var check: Node = load("res://tests/startup_check.gd").new()
		add_child(check)

func _load_game() -> void:
	if DisplayServer.get_name() == "headless":
		await get_tree().process_frame
		_mark("headless_frame_ready")
	else:
		await RenderingServer.frame_post_draw
		_mark("cover_drawn")
	cover.set_status("Mahalle ve modeller yükleniyor…")
	_mark("load_requested")
	# The first loading frame is already visible. Loading the short local script
	# graph here avoids the RefCounted leaks observed with threaded GDScript
	# loading in this runtime; the external launcher still watches a blocked load.
	var packed := ResourceLoader.load(SCENE) as PackedScene
	if packed == null:
		_fail("Ana sahne geçersiz.")
		return
	_mark("resources_loaded")
	game = packed.instantiate()
	if "--qa-startup" in OS.get_cmdline_user_args():
		game._settings_file = "user://startup-check-settings-isolated.json"
		game._wins_file = "user://startup-check-wins-isolated.json"
	elif "--qa-smoke" in OS.get_cmdline_user_args():
		game._settings_file = "user://startup-smoke-settings-isolated.json"
		game._wins_file = "user://startup-smoke-wins-isolated.json"
	cover.set_status("Mahalle ve balonlar hazırlanıyor…")
	if DisplayServer.get_name() == "headless":
		await get_tree().process_frame
	else:
		await RenderingServer.frame_post_draw
	_mark("instantiate_complete")
	# Enter the final parent once: detaching an already running game would call
	# its _exit_tree shutdown hook and close its owned WebSocket at handoff.
	get_tree().root.add_child(game)
	_mark("scene_added")
	while game._warming and not _finished:
		await get_tree().process_frame
	if _finished:
		return
	_finished = true
	get_tree().remove_meta("startup_cover")
	_mark("playable")
	get_tree().current_scene = game
	queue_free()

func _process(_delta: float) -> void:
	if not _finished and Time.get_ticks_msec() - _began > TIMEOUT_MS:
		_fail("Başlangıç 90 saniyede tamamlanamadı. Oyun günlüğünü kontrol et.")

func _fail(message: String) -> void:
	if _finished:
		return
	_finished = true
	push_error(message)
	cover.set_status(message)
	get_tree().quit(1)
