extends SceneTree
const Cloud = preload("res://mod/balloon_cloud.gd")
var checks: Array[Dictionary] = []
func _initialize() -> void: _run.call_deferred()
func _check(ok: bool, name: String) -> void: checks.append({"passed":ok,"name":name})
func _run() -> void:
	var cloud := Cloud.new()
	root.add_child(cloud)
	cloud.set_physics_process(false)
	cloud.reset_cloud(1000000)
	_check(cloud.visible_count == 500000 and cloud._visual_weight == 2,"A million starts with half a million weighted visible balloons")
	var front := 0
	var back := 0
	for i in range(cloud.centers.size()):
		if cloud.centers[i].z > cloud.centers[front].z: front = i
		if cloud.centers[i].z < cloud.centers[back].z: back = i
	var far_slot: int = cloud._slots[back]
	var target: Vector3 = cloud.to_global(cloud.centers[front])
	var initial: int = cloud.visible_count
	_check(cloud.pop_quantity(target,5000) == 5000 and cloud.count == 995000,"Contact commits exactly 5000 logical balloons immediately")
	var peak := 0
	var steps := 0
	while not cloud._blast_jobs.is_empty() and steps < 1000:
		var before: int = cloud.visible_count
		cloud._advance_blasts()
		peak = maxi(peak,before-cloud.visible_count)
		steps += 1
	_check(cloud._blast_jobs.is_empty() and cloud.visible_count == initial-2500,"A bounded local hole removes exactly its weighted visual quantity")
	_check(peak <= 256,"No update removes more than 256 visual balloons")
	var far_index: int = cloud._slot_indices[far_slot]
	_check(far_index >= 0 and cloud._slots[far_index] == far_slot,"The opposite side of the bunch is untouched by the impact")
	var inside := cloud.raycast_segment(target,target+Vector3.FORWARD*.1)
	_check(inside.is_empty(),"The struck visible balloon is gone and cannot be hit as a ghost")
	cloud.reset_cloud(1000)
	var small: Vector3 = cloud.to_global(cloud.centers[0])
	cloud.pop_quantity(small,70)
	while not cloud._blast_jobs.is_empty(): cloud._advance_blasts()
	_check(cloud.count == 930 and cloud.visible_count == 930,"Small bunches keep one visible balloon per logical balloon")
	cloud.reset_cloud(1)
	_check(cloud.pop_index(0) and cloud.count == 0 and cloud.visible_count == 0,"The final normal shot clears the remaining balloon")
	var result := {"passed":checks.all(func(c):return c.passed),"checks":checks,"scanSteps":steps,"peakRemovals":peak,"liveTested":false}
	print("BALLOON_SPATIAL_BLAST ",JSON.stringify(result))
	cloud.queue_free()
	await process_frame
	quit(0 if result.passed else 1)
