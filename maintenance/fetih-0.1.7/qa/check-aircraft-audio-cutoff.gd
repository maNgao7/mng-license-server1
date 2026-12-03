extends SceneTree

class TestApp extends Node:
	var stopped := false

	func is_paused() -> bool:
		return stopped


class TestMilitary extends Node3D:
	signal jet_passed(position: Vector3)
	signal jet_audio_reset
	signal tank_fired(position: Vector3)
	var jets := PackedVector3Array([Vector3(0, 0, -4)])
	var helicopters := PackedVector3Array([Vector3(0, 0, -4)])

	func jet_audio_positions() -> PackedVector3Array:
		return jets

	func helicopter_audio_positions() -> PackedVector3Array:
		return helicopters


class TestCannon extends Node:
	var shots := 0

	func play_tank_fire(_position: Vector3) -> void:
		shots += 1


class TestBoard extends Control:
	var zoom_factor := 4.0
	var app := TestApp.new()
	var military := TestMilitary.new()
	var eye := Camera3D.new()
	var native_attack := TestCannon.new()
	var regions: Array = []

	func map_point(_position: Vector2) -> Vector2:
		return Vector2.ZERO

	func battle_fronts() -> Array:
		return [{"source": Vector2(-1, 0), "target": Vector2(1, 0)}]


const NEAR := Vector3(0, 0, -4)
const STEP := 1.0 / 60.0

var failures := 0
var board := TestBoard.new()
var rotor: Node
var jet: Node


func _initialize() -> void:
	run.call_deferred()


func run() -> void:
	root.add_child(board)
	board.add_child(board.app)
	board.add_child(board.native_attack)
	var stage := SubViewport.new()
	stage.size = Vector2i(1280, 800)
	stage.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	board.add_child(stage)
	stage.add_child(board.eye)
	stage.add_child(board.military)
	board.eye.fov = 55.0
	board.eye.make_current()
	rotor = load("res://mod/RotorAudio.gd").new()
	board.add_child(rotor)
	rotor.configure(board)
	jet = rotor.get_child(0)
	rotor.set_process(false)
	jet.set_process(false)

	board.zoom_factor = 1.0
	tick(6)
	check(silent(), "overview mutes both engines even with a battle front")
	board.military.tank_fired.emit(NEAR)
	check(board.native_attack.shots == 1, "cannon still receives tank fire at overview")
	board.zoom_factor = 4.0
	tick()
	var first_level := levels()
	tick(12)
	var close_level := levels()
	check(both_playing() and close_level.x > first_level.x and close_level.y > first_level.y,
		"both sounds fade in on approach")
	board.eye.position.z = 3.0
	tick()
	var step_level := levels()
	tick(8)
	var mid_level := levels()
	check(both_playing() and step_level.x < close_level.x and step_level.y < close_level.y
		and mid_level.x < step_level.x and mid_level.y < step_level.y,
		"both sounds fade with distance across frames at fixed zoom")
	board.eye.position.z = 6.0
	tick()
	check(silent(), "centered aircraft at the distance cutoff stop both players in one frame")
	board.eye.position.z = 0.0
	tick()
	check(both_playing(), "returning near starts fresh playback")
	board.zoom_factor = 1.0
	tick()
	check(silent(), "zooming to overview cuts already-playing engines in one frame")
	board.zoom_factor = 4.0
	tick()
	var screen := stage.get_visible_rect()
	var just_outside := board.eye.project_position(Vector2(screen.end.x + 8.0, screen.get_center().y), 4.0)
	board.eye.position.x = -just_outside.x
	tick()
	check(silent(), "panning aircraft just out of frame cuts both sounds")
	board.eye.position.x = 0.0
	tick()
	var other_camera := Camera3D.new()
	stage.add_child(other_camera)
	other_camera.make_current()
	tick()
	check(silent(), "switching to another camera cuts both sounds")
	board.eye.make_current()
	tick()
	stage.render_target_update_mode = SubViewport.UPDATE_DISABLED
	tick()
	check(silent(), "disabling the viewport cuts both sounds")
	stage.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	tick()
	board.app.stopped = true
	tick()
	check(rotor.voice.stream_paused and jet.voice.stream_paused, "pause freezes both playing sources")
	board.zoom_factor = 1.0
	tick()
	board.app.stopped = false
	tick()
	check(silent(), "overview during pause clears playback before unpause")
	board.zoom_factor = 4.0
	tick()
	board.military.jets.clear()
	board.military.helicopters.clear()
	tick()
	check(silent(), "removal of both source types cuts playback")

	board.military.jet_passed.emit(NEAR)
	board.eye.position.z = 6.0
	tick()
	board.eye.position.z = 0.0
	tick()
	check(silent(), "queued flyby is discarded if camera leaves before playback")
	board.military.jet_passed.emit(NEAR)
	tick()
	check(jet.voice.playing and not rotor.voice.playing, "a new nearby pass starts only the jet")
	board.military.jet_audio_reset.emit()
	check(silent(), "round reset stops an active flyby immediately")

	await check_bus_samples()
	print("FETIH_AIRCRAFT_AUDIO_%s: %d failures" % ["OK" if failures == 0 else "FAILED", failures])
	board.queue_free()
	await process_frame
	quit(int(failures != 0))


func check_bus_samples() -> void:
	var captures: Dictionary = {}
	for voice: AudioStreamPlayer in [rotor.voice, jet.voice]:
		var capture := AudioEffectCapture.new()
		capture.buffer_length = 1.0
		AudioServer.add_bus_effect(AudioServer.get_bus_index(voice.bus), capture)
		captures[voice.bus] = capture
	board.military.jets = PackedVector3Array([NEAR])
	board.military.helicopters = PackedVector3Array([NEAR])
	tick(30)
	await create_timer(0.45).timeout
	for bus in captures:
		var near_peak := peak(captures[bus])
		check(near_peak > 0.01, "%s close PCM peak = %.6f" % [bus, near_peak])
	board.zoom_factor = 1.0
	tick()
	# Let the mixer finish its current buffer before measuring the following samples.
	await create_timer(0.06).timeout
	for capture: AudioEffectCapture in captures.values():
		capture.clear_buffer()
	await create_timer(0.2).timeout
	for bus in captures:
		var overview_peak := peak(captures[bus])
		check(overview_peak == 0.0, "%s overview PCM peak = %.6f after mixer buffer" % [bus, overview_peak])


func peak(capture: AudioEffectCapture) -> float:
	var maximum := 0.0
	var count := capture.get_frames_available()
	if count > 0:
		for sample in capture.get_buffer(count):
			maximum = maxf(maximum, maxf(absf(sample.x), absf(sample.y)))
	return maximum


func tick(frames := 1) -> void:
	for frame in frames:
		rotor._process(STEP)
		jet._process(STEP)


func levels() -> Vector2:
	return Vector2(db_to_linear(rotor.voice.volume_db), db_to_linear(jet.voice.volume_db))


func both_playing() -> bool:
	return rotor.voice.playing and jet.voice.playing


func silent() -> bool:
	return not rotor.voice.playing and not jet.voice.playing


func check(ok: bool, label: String) -> void:
	print("%s: %s" % ["PASS" if ok else "FAIL", label])
	failures += int(not ok)
