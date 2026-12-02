extends SceneTree
var checks: Array[Dictionary] = []
var game: Node
var total := 0
var sync_ok := true
var max_visible_error := 0
func _initialize() -> void: _run.call_deferred()
func _check(ok: bool, name: String) -> void: checks.append({"passed":ok,"name":name})
func _batch(_point: Vector3, _color: Color, amount: int, _token: String, _done: bool) -> void:
	total += amount
	sync_ok = sync_ok and game.state.balloons == game.cloud.count
	max_visible_error = maxi(max_visible_error,absi(game.cloud.visible_count*game.cloud._visual_weight-game.cloud.count))
func _drain(limit: int = 15000) -> int:
	var steps := 0
	while not game.cloud._queued_blasts.is_empty() and steps < limit:
		game.cloud._physics_process(1.0 / 60.0)
		steps += 1
	return steps
func _run() -> void:
	create_timer(55).timeout.connect(func():quit(2))
	game = load("res://mod/main.tscn").instantiate()
	var prefix := "user://bulk-sync-%d"%OS.get_process_id()
	game._settings_file = prefix+"-settings.json"
	game._wins_file = prefix+"-wins.json"
	root.add_child(game)
	game.set_physics_process(false)
	game.cloud.set_physics_process(false)
	game.pellets.set_physics_process(false)
	game.player.set_process(false)
	game.cloud.blast_applied.connect(_batch)
	var point: Vector3 = game.cloud.to_global(game.cloud.centers[0])
	var reserved := 0
	for hit in range(133): reserved += game.cloud.queue_blast(point,7500)
	reserved += game.cloud.queue_blast(point,1904)
	_check(reserved == 999404 and game.state.balloons == 1000000 and game.cloud.visible_count == 500000,"Rapid rocket requests reserve 999404 without falsely reducing the displayed count")
	var steps := _drain()
	_check(steps < 15000 and game.cloud._queued_blasts.is_empty(),"All queued rocket waves finish within bounded updates")
	_check(total == 999404 and game.state.balloons == 596 and game.cloud.count == 596 and game.cloud.visible_count == 298,"596 remaining means 298 weighted representatives, never the old giant cloud")
	_check(sync_ok and max_visible_error <= 1,"Every real deletion batch keeps state, cloud and visible count synchronized")
	var before: int = game.state.balloons
	_check(game._apply_action("pop_balloons",200,"sync-gift") and not game._apply_action("pop_balloons",200,"sync-gift"),"A queued gift is accepted once and duplicate delivery cannot reserve twice")
	_check(game.state.balloons == before,"Gift acceptance cannot jump the counter ahead of visible damage")
	_drain()
	_check(game.state.balloons == before-200 and game.cloud.count == game.state.balloons,"Gift damage commits exactly its selected quantity during visual removal")
	game.cloud.queue_blast(point,396)
	var zero_with_visual := false
	var last: int = game.cloud.count
	while not game.cloud._queued_blasts.is_empty():
		game.cloud._physics_process(1.0 / 60.0)
		zero_with_visual = zero_with_visual or (game.cloud.count == 0 and game.cloud.visible_count > 0)
		sync_ok = sync_ok and game.cloud.count <= last
		last = game.cloud.count
	_check(not zero_with_visual and sync_ok and game.state.balloons == 0 and game.cloud.visible_count == 0,"The final wave decreases monotonically and zero is shown only when every representative is gone")
	game._reset_round()
	game.cloud.queue_blast(point,5000,"stale-before-reset")
	game._reset_round()
	_check(game.cloud._queued_blasts.is_empty() and game.cloud._reserved_blast_damage == 0 and game.state.balloons == 1000000,"Restart cancels all old damage reservations and preserves a clean million-balloon round")
	game._preferences_timer.stop()
	for suffix in ["-settings.json","-settings.json.tmp","-wins.json","-wins.json.tmp"]:
		DirAccess.remove_absolute(ProjectSettings.globalize_path(prefix+suffix))
	var result := {"passed":checks.all(func(c):return c.passed),"checks":checks,"steps":steps,"maxVisibleError":max_visible_error,"liveTested":false}
	FileAccess.open(game._qa_path("bulk-sync-check.json"),FileAccess.WRITE).store_string(JSON.stringify(result,"  "))
	print("BALLOON_BULK_SYNC ",JSON.stringify(result))
	await game._quit_cleanly(0 if result.passed else 1)
