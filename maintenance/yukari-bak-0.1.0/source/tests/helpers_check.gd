extends SceneTree
const Rules = preload("res://mod/flight_state.gd")
const Blaster = preload("res://mod/toy_blaster.gd")
var checks: Array[Dictionary] = []
func _initialize() -> void:
	_run.call_deferred()
func _check(ok: bool, label: String) -> void:
	checks.append({"name": label, "passed": ok})
	if not ok:
		push_error(label)
func _run() -> void:
	create_timer(30.0).timeout.connect(func(): quit(2))
	var state := Rules.new()
	_check(state.height == Rules.MAX_HEIGHT and state.target_height() == Rules.MAX_HEIGHT, "One million starts at the meter's 180m top")
	for i in range(3600):
		state.step(1.0 / 60.0)
	_check(state.height > 179.9 and state.height <= 180.0, "House reaches 180m without overshoot")
	_check(not state.apply_action("summon_helper", 4, "invalid") and state.apply_action("summon_helper", 3, "help") and not state.apply_action("summon_helper", 3, "help"), "Helper bounds and idempotence apply before actor creation")
	state.reset_round()
	_check(not state.apply_action("summon_helper", 1, "help"), "Round reset cannot replay a delivered helper gift")
	var model := Blaster.build(5)
	root.add_child(model)
	var motion = model.get_node("WeaponMotion")
	motion.set_process(false)
	var muzzle: Transform3D = model.get_node("MuzzleTip").transform
	var left: Node3D = model.get_node("TentacleTipLeft")
	var start: Vector3 = left.rotation
	motion._process(0.09)
	_check(left.rotation != start and motion.tips.size() == 2, "Two free tentacle tips animate")
	motion.shot()
	for i in range(8):
		motion._process(0.01)
	_check(motion.rotor_speed > 0.0 and absf(motion.rotor.rotation.z) > 0.01, "Minigun barrels spin while firing")
	for i in range(120):
		motion._process(0.01)
	_check(motion.rotor_speed == 0.0 and model.get_node("MuzzleTip").transform.is_equal_approx(muzzle), "Rotor slows to rest without moving the muzzle or grip origin")
	_check(absf(left.rotation.z - motion.rest[0].z) <= 0.121, "Free tips remain bounded below ten degrees")
	root.remove_child(model)
	model.queue_free()
	var game = load("res://mod/main.tscn").instantiate()
	var prefix := "user://helpers-qa-%d" % OS.get_process_id()
	game._settings_file = prefix + ".json"
	game._wins_file = prefix + "-wins.json"
	root.add_child(game)
	current_scene = game
	game.set_process(false)
	game.set_physics_process(false)
	game.player.set_blocked(true)
	game.cloud.set_physics_process(false)
	game.state.balloons = 320
	game.cloud.reset_cloud(320)
	_check(game.helpers.active_count() == 0, "Normal scene starts without test helpers")
	var sender := {"username": "qa-only", "nickname": "Deneme", "avatarUrl": ""}
	var event := {"sender": sender, "presentation": {"source": "test"}}
	_check(game._apply_action("summon_helper", 1, "qa-helper", "Deneme", event) and game.helpers.active_count() == 1, "Configured helper delivery creates one sender-owned actor")
	_check(not game._apply_action("summon_helper", 1, "qa-helper", "Deneme", event) and game.helpers.active_count() == 1, "Duplicate delivery does not produce a second actor")
	_check(game._apply_action("summon_helper", 1, "qa-renew", "Deneme", event) and game.helpers.active_count() == 1, "A new gift from the same sender renews one slot")
	game.helpers.summon({"username": "qa-second"}, 3)
	_check(game.helpers.active_count() == 3 and game.helpers.summon({"username": "qa-fourth"}, 1) == 0, "All sender combinations respect the three-actor bound")
	var actor: Dictionary = game.helpers.actors[0]
	var tail_mesh: Mesh = actor.tails[0].get_child(0).mesh
	var normals: PackedVector3Array = tail_mesh.surface_get_arrays(0)[Mesh.ARRAY_NORMAL]
	_check(normals[0].dot(Vector3.UP) > 0.0, "Procedural helper tentacles have outward normals for consistent lighting")
	_check(actor.label.text == "Deneme" and actor.photo.texture != null and is_equal_approx(actor.photo.texture.get_width() * actor.photo.pixel_size, 0.85), "Profile fallback preserves sender name and fixed world size")
	var image := Image.create(48, 48, false, Image.FORMAT_RGBA8)
	image.fill(Color.ORANGE)
	var portrait := ImageTexture.create_from_image(image)
	actor.url = "https://example.tiktokcdn.com/fixture.png"
	game.helpers._portrait_ready(actor.url, portrait)
	_check(actor.photo.texture == portrait and is_equal_approx(actor.photo.pixel_size * 48.0, 0.85), "Asynchronous portrait updates the correct helper without changing size")
	await create_timer(0.9).timeout
	_check(game.helpers.shots_fired > 0 and game.state.popped > 0 and game.state.balloons == game.cloud.count, "Helpers fire real piercing projectiles and actual contacts reduce the shared balloon total")
	_check(game.pellets.active_count() <= game.pellets.LIMIT, "Helpers share the bounded player projectile pool")
	game.helpers.enabled = false
	game.house.position.y = 100.0
	game.helpers.enabled = true
	await create_timer(0.6).timeout
	_check(game.helpers.actors[0].root.position.y > 100.0, "Helpers smoothly follow the house altitude")
	game.helpers.enabled = false
	game.pellets.clear()
	game.home.phase = "locked"
	_check(game._apply_action("summon_helper", 1, "qa-next-round", "Deneme", event) and game._deferred_actions.size() == 1, "Locked-round helper events wait for the next round")
	game._reset_round()
	_check(game.helpers.active_count() == 1 and game._deferred_actions.is_empty(), "Reset clears old actors and delivers each deferred helper once")
	game.helpers.clear()
	_check(game.helpers.active_count() == 0 and game.helpers.get_child_count() == 0, "Clear removes helpers immediately, leaving no orphan nodes")
	# Exercise the actual B-menu buttons, not just the isolated tester widget.
	game._set_panel(true)
	game._action_tester._action.select(1)
	game._action_tester._select_action(1)
	game._action_tester._amount.get_line_edit().text = "7"
	var before_test: int = game.state.balloons
	game._action_tester._button.pressed.emit()
	await create_timer(0.8).timeout
	var bulk_steps := 0
	while not game.cloud._queued_blasts.is_empty() and bulk_steps < 15000:
		game.cloud._physics_process(1.0 / 60.0)
		bulk_steps += 1
	_check(game.cloud._queued_blasts.is_empty(), "B-menu damage finishes bounded synchronized batches")
	_check(game.state.balloons == before_test - 7 and not game._panel.visible and game._action_tester._result.text.contains("uygulanan 7"), "B-menu Dene applies the exact pop amount, shows the actual result and reveals gameplay")
	game._action_selects[0].select(4)
	game._action_selects[0].item_selected.emit(4)
	game._amounts[0].get_line_edit().text = "2"
	var try_button: Button
	for child in game._gift_selects[0].get_parent().get_children():
		if child is Button and child.text == "Dene":
			try_button = child
	_check(try_button != null, "Configured gift rows expose a local test button")
	if try_button != null:
		try_button.pressed.emit()
	_check(game.helpers.active_count() == 2 and game._action_tester._result.text.contains("uygulanan 2") and game.helpers.actors[0].label.text == "Deneme", "Gift-row Dene uses its selected helper amount with a clearly local identity")
	game.helpers.clear()
	for suffix in [".json", ".json.tmp", "-wins.json", "-wins.json.tmp"]:
		DirAccess.remove_absolute(ProjectSettings.globalize_path(prefix + suffix))
	print("BALLOON_HELPERS ", JSON.stringify({"passed": checks.all(func(c): return c.passed), "checks": checks, "syntheticOnly": true, "liveEventsTested": false}))
	await game._quit_cleanly(0 if checks.all(func(c): return c.passed) else 1)
