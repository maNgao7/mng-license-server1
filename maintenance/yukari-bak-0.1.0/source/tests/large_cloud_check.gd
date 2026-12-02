extends SceneTree
const Cloud = preload("res://mod/balloon_cloud.gd")
var checks: Array[Dictionary] = []
func _initialize() -> void:
	_run.call_deferred()
func _check(value: bool, name: String) -> void:
	checks.append({"passed": value, "name": name})

func _fifo_replay() -> Dictionary:
	# Exercise fresh-position exhaustion and FIFO reuse with the production
	# append/remove methods on 128 active / 256 authored positions. Never scan
	# half a million active slots on each of forty thousand synthetic hits.
	var fixture := Cloud.new()
	root.add_child(fixture)
	fixture.set_physics_process(false)
	fixture._packing.resize(256)
	fixture._scales.resize(256)
	fixture.reset_cloud(128)
	var active := {}
	for slot: int in fixture._slots:
		active[slot] = true
	var safe := true
	var max_free := 0
	var max_pending := 0
	var replay: Array[int] = []
	for hit in range(40020):
		var removed: int = fixture._slots[0]
		var expected: int = fixture._next_slot if fixture._next_slot < 256 else fixture._free_slots[fixture._free_head]
		var popped: bool = fixture.pop_index(0)
		active.erase(removed)
		fixture.set_count(128)
		var replacement: int = fixture._slots.back()
		safe = safe and popped and replacement == expected and replacement != removed and not active.has(replacement)
		active[replacement] = true
		max_free = maxi(max_free, fixture._free_slots.size())
		max_pending = maxi(max_pending, fixture._free_slots.size() - fixture._free_head)
		if hit < 512:
			replay.append(replacement)
	var fifo_seen: bool = fixture._next_slot == 256 and fixture._free_head > 0
	fixture.reset_cloud(128)
	for expected: int in replay:
		fixture.pop_index(0)
		fixture.set_count(128)
		safe = safe and fixture._slots.back() == expected
	var result := {"safe": safe, "fifoSeen": fifo_seen, "maxFree": max_free, "maxPending": max_pending, "active": active.size()}
	fixture.free()
	return result

func _run() -> void:
	create_timer(60.0).timeout.connect(func(): quit(2))
	var game = load("res://mod/main.tscn").instantiate()
	var prefix := "user://large-cloud-qa-%d" % OS.get_process_id()
	game._settings_file = prefix + "-settings.json"
	game._wins_file = prefix + "-wins.json"
	root.add_child(game)
	current_scene = game
	_check(game.state.height == 180.0 and game.house.position.y == 180.0 and game.state.balloons == 1000000 and game.player.flying, "Normal opening starts at 180 metres with a million balloons and a flying player")
	await create_timer(0.6).timeout
	_check(game.state.height == 180.0 and game.house.position.y == 180.0, "The full opening cloud keeps the house stable at its starting altitude")
	game.set_process(false)
	game.set_physics_process(false)
	game.player.set_process(false)
	game.cloud.set_physics_process(false)
	game.cloud.rotation = Vector3.ZERO
	var cloud = game.cloud
	_check(cloud.visible_count == 500000 and cloud.centers.size() == 500000, "The million-balloon opening draws 500000 actual visible centers")
	var front := 0
	for index in range(cloud.centers.size()):
		if cloud.centers[index].z > cloud.centers[front].z:
			front = index
	var slot: int = cloud._slots[front]
	var target: Vector3 = cloud.to_global(cloud.centers[front])
	game.pellets.fire(target + Vector3(0, 0, 2), Vector3.FORWARD, 0)
	await create_timer(0.10).timeout
	_check(game.state.balloons < 1000000 and cloud.count == game.state.balloons and cloud.visible_count == ceili(float(cloud.count) / 2.0), "Piercing hits apply weighted logical damage and leave real holes without instantly refilling representatives")
	_check(not cloud._slots.has(slot), "The hit authored balloon stays absent from the opening bunch")
	# Real geometry: the assisted envelope of a nearer side balloon must not
	# intercept the accurately aimed balloon immediately behind it.
	game.pellets.clear()
	cloud.reset_cloud(2)
	game.state.balloons = 2
	cloud.centers[0] = Vector3(0.90, 0, 1)
	cloud.centers[1] = Vector3(0, 0, 0)
	cloud._scales[cloud._slots[0]] = 1.0
	cloud._scales[cloud._slots[1]] = 1.0
	var side_slot: int = cloud._slots[0]
	var aimed_slot: int = cloud._slots[1]
	cloud._buckets.clear()
	for index in range(2):
		cloud._add_bucket(index, cloud.centers[index])
		cloud._write_instance(index)
	game.pellets.fire(cloud.to_global(Vector3(0, 0, 2.5)), Vector3.FORWARD, 0)
	await create_timer(0.10).timeout
	_check(cloud._slots.has(side_slot) and not cloud._slots.has(aimed_slot) and game.state.balloons == 1, "Exact aim pops its visible target, preserving the neighbouring assisted balloon")
	game.pellets.clear()
	cloud.reset_cloud(1000000)
	var fifo := _fifo_replay()
	_check(fifo.safe and fifo.fifoSeen and fifo.active == 128, "Forty thousand moderate capped replacements preserve fresh-slot order, FIFO reuse and deterministic replay")
	_check(fifo.maxPending <= 128 and fifo.maxFree <= 4096 + 128, "FIFO storage stays within the existing compaction budget with only 128 pending positions")
	var samples: Array[Vector3] = []
	for index in range(64):
		samples.append(cloud.centers[index * 7919])
	cloud._physics_process(0.05)
	var gap := INF
	var stable := true
	for index in range(samples.size()):
		stable = stable and cloud.centers[index * 7919] == samples[index]
		for other in range(index):
			var before: float = samples[index].distance_to(samples[other])
			var after: float = (cloud.global_basis * (samples[index] - samples[other])).length()
			gap = minf(gap, after - before)
	_check(stable and gap >= -0.0001 and cloud.scale.x >= 1.0 and cloud.scale.y >= 1.0 and cloud.scale.z >= 1.0,
		"Large-bunch wind keeps local coordinates static and shared stretch never reduces separation")
	cloud.set_count(0)
	_check(cloud._free_slots.size() <= cloud.LAYOUT_CAPACITY and cloud.visible_count == 0 and cloud.centers.is_empty(), "Emptying a previously capped cloud also keeps recycled storage bounded")
	game._reset_round()
	_check(game.state.height == 180.0 and game.house.position.y == 180.0 and game.state.balloons == 1000000 and cloud.count == 1000000 and cloud._grow_to == 500000 and cloud._free_head == 0, "Reset restores the airborne million immediately while bounded visible growth proceeds")
	var result := {"passed": checks.all(func(item): return item.passed), "checks": checks, "maxVisible": cloud.MAX_VISIBLE, "maxLogical": game.Rules.MAX_BALLOONS, "minimumGapMetres": gap, "syntheticOnly": true}
	print("BALLOON_LARGE_CLOUD ", JSON.stringify(result))
	for suffix: String in ["-settings.json", "-wins.json"]:
		if FileAccess.file_exists(prefix + suffix):
			DirAccess.remove_absolute(ProjectSettings.globalize_path(prefix + suffix))
	await game._quit_cleanly(0 if result.passed else 1)
