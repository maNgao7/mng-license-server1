extends SceneTree

var checks: Array[Dictionary] = []

func _initialize() -> void:
	_run.call_deferred()

func _check(condition: bool, name: String) -> void:
	checks.append({"name": name, "passed": condition})

func _key(code: Key, pressed: bool) -> void:
	var event := InputEventKey.new()
	event.keycode = code
	event.physical_keycode = code
	event.pressed = pressed
	Input.parse_input_event(event)

func _tap_space() -> void:
	_key(KEY_SPACE, true)
	await create_timer(0.035).timeout
	_key(KEY_SPACE, false)

func _run() -> void:
	var game = load("res://mod/main.tscn").instantiate()
	root.add_child(game)
	current_scene = game
	var player: CharacterBody3D = game.player
	await create_timer(0.7).timeout
	_check(player.flying and player.position.y > 175.0,"The airborne opening enables flight at house height")
	player._set_flying(false)
	player.position = Vector3(0, 0.2, 16.5)
	await create_timer(0.25).timeout
	Input.action_press("move_right")
	await create_timer(0.25).timeout
	var walking: float = absf(player.velocity.x)
	_key(KEY_SHIFT, true)
	await create_timer(0.3).timeout
	_check(absf(player.velocity.x) > walking * 1.7, "Shift accelerates running through the native movement controller")
	_key(KEY_SHIFT, false)
	Input.action_release("move_right")
	await create_timer(0.2).timeout
	await _tap_space()
	_check(not player.flying, "One Space keeps the native jump")
	await create_timer(0.065).timeout
	await _tap_space()
	_check(player.flying, "Second Space enables flight")
	await create_timer(0.15).timeout
	var hover_y: float = player.position.y
	await create_timer(0.25).timeout
	_check(absf(player.position.y - hover_y) < 0.015, "Flight hovers after releasing Space")
	_key(KEY_SPACE, true)
	await create_timer(0.22).timeout
	_key(KEY_SPACE, false)
	_check(player.position.y > hover_y + 1.8, "Held Space ascends")
	var before_descend: float = player.position.y
	_key(KEY_CTRL, true)
	await create_timer(0.12).timeout
	_key(KEY_CTRL, false)
	_check(player.position.y < before_descend - 0.9, "Control descends")
	Input.action_press("move_right")
	await create_timer(0.25).timeout
	var slow_flight: float = absf(player.velocity.x)
	_key(KEY_SHIFT, true)
	await create_timer(0.25).timeout
	_check(absf(player.velocity.x) > slow_flight * 1.7, "Shift accelerates flight")
	_key(KEY_SHIFT, false)
	Input.action_release("move_right")
	game._set_panel(true)
	await _tap_space()
	await create_timer(0.065).timeout
	await _tap_space()
	_check(player.flying, "Typing in a panel cannot toggle flight")
	await create_timer(0.2).timeout
	hover_y = player.position.y
	await create_timer(0.15).timeout
	_check(absf(player.position.y - hover_y) < 0.015, "Opening the panel keeps the airborne player hovering")
	game._set_panel(false)
	await _tap_space()
	await create_timer(0.065).timeout
	await _tap_space()
	_check(not player.flying, "Double Space also returns to gravity")
	var result := {"passed": checks.all(func(check): return check.passed), "checks": checks, "syntheticOnly": true}
	var file := FileAccess.open(game._qa_path("controls.json"), FileAccess.WRITE)
	file.store_string(JSON.stringify(result, "  "))
	file.close()
	print("BALLOON_CONTROLS ", JSON.stringify(result))
	await game._quit_cleanly(0 if result.passed else 1)
