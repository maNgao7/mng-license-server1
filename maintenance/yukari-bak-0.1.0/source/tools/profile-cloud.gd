extends SceneTree
func _initialize() -> void:
	_run.call_deferred()
func _run() -> void:
	var game = load("res://mod/main.tscn").instantiate()
	game._settings_file = "user://cloud-profile-settings.json"
	game._wins_file = "user://cloud-profile-wins.json"
	root.add_child(game)
	game.set_process(false)
	game.set_physics_process(false)
	game.player.set_blocked(true)
	game.cloud.set_physics_process(false)
	var cloud = game.cloud
	var target: Vector3 = cloud.to_global(cloud.centers[0])
	var before := Time.get_ticks_usec()
	for i in range(20):
		cloud.raycast_segment(target + Vector3(60, 100, 80), target)
	var ray_ms := (Time.get_ticks_usec() - before) / 20000.0
	before = Time.get_ticks_usec()
	for i in range(10):
		cloud._physics_process(0.05)
	var motion_ms := (Time.get_ticks_usec() - before) / 10000.0
	before = Time.get_ticks_usec()
	for i in range(100):
		cloud.pop_index(cloud.centers.size() - 1)
	var pop_ms := (Time.get_ticks_usec() - before) / 100000.0
	print("CLOUD_PROFILE ", JSON.stringify({"visible":cloud.visible_count,"diagonalRayMs":ray_ms,"motionStepMs":motion_ms,"popMs":pop_ms}))
	await game._quit_cleanly()
