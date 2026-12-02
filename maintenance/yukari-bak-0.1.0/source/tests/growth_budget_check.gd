extends SceneTree
const Cloud = preload("res://mod/balloon_cloud.gd")
var checks: Array[Dictionary] = []
func _initialize() -> void:
	_run.call_deferred()
func _check(ok: bool, name: String) -> void:
	checks.append({"passed": ok, "name": name})
func _run() -> void:
	var cloud := Cloud.new()
	root.add_child(cloud)
	cloud.set_physics_process(false)
	cloud.animate_count(1000000)
	_check(cloud.count == 1000000 and cloud.visible_count > 0 and cloud.visible_count <= 2048 and cloud._grow_to == 500000,
		"A million-balloon addition applies its exact count immediately with only one bounded visible batch")
	var previous: int = cloud.visible_count
	cloud._physics_process(0.016)
	_check(cloud.visible_count > previous and cloud.visible_count - previous <= 2048, "One update grows at most 2048 visible balloons")
	cloud.set_count(999999)
	_check(cloud.count == 999999 and cloud._grow_to == 500000, "A hit during growth changes count once without synchronously filling the remaining cloud")
	cloud.set_count(0)
	_check(cloud.count == 0 and cloud.visible_count == 0 and cloud._grow_to == -1, "An all-pop cancels pending visible growth")
	cloud._physics_process(0.016)
	_check(cloud.visible_count == 0, "Canceled growth cannot resurrect old balloons")
	cloud.reset_cloud(1000000, true)
	_check(cloud.count == 1000000 and cloud._slots[0] == 0 and cloud.visible_count <= 2048, "Restart begins fresh from the dense center with a bounded batch")
	cloud.animate_count(979)
	_check(cloud.count == 979 and cloud.visible_count <= 979, "Smaller authoritative quantity supersedes pending growth")
	var turns := 0
	while cloud._grow_to >= 0 and turns < 20:
		cloud._physics_process(0.016)
		turns += 1
	_check(cloud.count == 979 and cloud.visible_count == 490 and cloud.centers.size() == 490, "A weighted replacement converges to ceil of the exact logical total")
	cloud.reset_cloud(0)
	cloud.animate_count(979)
	_check(cloud.count == 979 and cloud.visible_count == 979 and cloud._slots[978] == 978, "Ordinary small additions retain immediate compact central growth")
	var result := {"passed": checks.all(func(c): return c.passed), "checks": checks, "syntheticOnly": true}
	print("BALLOON_GROWTH_BUDGET ", JSON.stringify(result))
	cloud.queue_free()
	await process_frame
	quit(0 if result.passed else 1)
