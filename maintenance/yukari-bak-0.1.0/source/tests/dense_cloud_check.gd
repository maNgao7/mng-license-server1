extends SceneTree
## Integration / tests/dense_cloud_check.gd / blocking local regression.
## Geometry and bounded work only; appearance is reviewed in the native game.

const Cloud = preload("res://mod/balloon_cloud.gd")

class AuditedCloud extends Cloud:
	var removals := 0
	var thread_updates := 0
	func _remove_at(index: int, destroyed: bool = false) -> void:
		removals += 1
		super._remove_at(index, destroyed)
	func _update_threads() -> void:
		thread_updates += 1
		super._update_threads()

var checks: Array[Dictionary] = []

func _initialize() -> void:
	_run.call_deferred()

func _check(ok: bool, label: String) -> void:
	checks.append({"name": label, "passed": ok})
	if not ok:
		printerr("DENSE_CLOUD_FAILED: ", label)

func _pending(cloud: Node3D) -> int:
	var total := 0
	for batch: Dictionary in cloud._retired:
		total += batch.points.size() - int(batch.cursor)
	return total

func _lookup_valid(cloud: Node3D) -> bool:
	for index in range(cloud.centers.size()):
		if not cloud._buckets.get(cloud._cell(cloud.centers[index]), []).has(index):
			return false
	return true

func _query_valid(cloud: Node3D, index: int) -> bool:
	var point: Vector3 = cloud.to_global(cloud.centers[index])
	var hit: Dictionary = cloud.raycast_segment(point, point + cloud.global_basis.z * 0.2, 0.01)
	return not hit.is_empty() and int(hit.index) >= 0 and int(hit.index) < cloud.visible_count and hit.center.is_equal_approx(cloud.to_global(cloud.centers[int(hit.index)]))

func _drain_blasts(cloud: Node3D) -> Dictionary:
	var ticks: int = 0
	var peak: int = 0
	while not cloud._blast_jobs.is_empty() and ticks < 20000:
		cloud.removals = 0
		cloud._physics_process(0.05)
		peak = maxi(peak, cloud.removals)
		ticks += 1
	return {"complete": cloud._blast_jobs.is_empty(), "ticks": ticks, "peak": peak}

func _run() -> void:
	create_timer(90.0).timeout.connect(func(): quit(2))
	var cloud := AuditedCloud.new()
	root.add_child(cloud)
	cloud.set_physics_process(false)
	_check(Cloud.MAX_VISIBLE == 500000 and Cloud.LAYOUT_CAPACITY == 1000000 and cloud._packing.size() == 1000000 and cloud._scales.size() == 1000000,
		"The dense cloud has 500000 visible slots and a full million-position asset")
	var original := FileAccess.get_file_as_bytes("res://mod/art/bunch-layout.bin")
	var expanded := FileAccess.get_file_as_bytes(Cloud.LAYOUT_PATH)
	_check(original.size() == 40000 * 16 and expanded.size() == 1000000 * 16 and expanded.slice(0, original.size()) == original,
		"The new asset preserves the original 40000 authored positions byte for byte")
	cloud.reset_cloud(1000000)
	_check(cloud.count == 1000000 and cloud.visible_count == 500000 and cloud.centers.size() == 500000 and cloud._slots.size() == 500000 and cloud.colors.size() == 500000,
		"A million logical balloons produce 500000 actual visible centers")
	_check(cloud._balloons.instance_count == 500000 and cloud._balloons.visible_instance_count == 500000 and cloud._balloons.mesh is QuadMesh,
		"Large clouds render every visible center through GPU quad impostors")
	_check(cloud._knots.instance_count == 6000 and cloud._knots.visible_instance_count == 0 and cloud._ropes.instance_count == 128,
		"Large clouds hide capped knots and retain the 128-rope pool")
	var samples := [0, 5999, 6000, 39999, 40000, 249999, 499999]
	var positions: Array[Vector3] = []
	for index: int in samples:
		positions.append(cloud.centers[index])
		_check(cloud._slots[index] == index and _query_valid(cloud, index),
			"Dense center %d has its own authored slot and valid query contact" % index)
		# Godot's headless dummy renderer does not retain GPU instance transforms.
		if DisplayServer.get_name() != "headless":
			_check(cloud._balloons.get_instance_transform(index).origin.is_equal_approx(cloud.centers[index]),
				"Rendered instance %d matches its authoritative center" % index)
	var thread_before: int = cloud.thread_updates
	cloud._physics_process(0.1)
	cloud._physics_process(0.1)
	_check(cloud.thread_updates == thread_before, "Dirty ropes are not rebuilt before the 0.25-second interval")
	cloud._physics_process(0.05)
	_check(cloud.thread_updates == thread_before + 1 and cloud._ropes.visible_instance_count > 0 and cloud._ropes.visible_instance_count <= 128,
		"Dirty ropes refresh at 0.25 seconds inside their fixed visible cap")
	var static_centers := true
	for i in range(samples.size()):
		static_centers = static_centers and cloud.centers[samples[i]] == positions[i]
	_check(static_centers and cloud.scale.x >= 1.0 and cloud.scale.y >= 1.0 and cloud.scale.z >= 1.0 and cloud.scale.is_finite(),
		"Large wind moves the shared root without rewriting centers or compressing spacing")
	var stable: Transform3D = cloud.transform
	cloud._physics_process(NAN)
	_check(cloud.transform.is_equal_approx(stable), "A non-finite update cannot corrupt the dense root")
	cloud.removals = 0
	var front: int = 0
	var back: int = 0
	for index in range(cloud.centers.size()):
		if cloud.centers[index].z > cloud.centers[front].z:
			front = index
		if cloud.centers[index].z < cloud.centers[back].z:
			back = index
	var contact: Vector3 = cloud.to_global(cloud.centers[front])
	var opposite_slot: int = cloud._slots[back]
	_check(cloud.pop_quantity(contact, 10000) == 10000 and cloud.count == 990000 and cloud.visible_count >= 495000 and cloud.visible_count <= 500000,
		"A 10000-pop commits its full authoritative count synchronously")
	_check(not cloud._blast_jobs.is_empty(), "The remaining local visual hole is staged instead of truncating distant centers")
	var first_blast: Dictionary = _drain_blasts(cloud)
	_check(first_blast.complete and first_blast.peak <= 256 and cloud.visible_count == 495000 and cloud.centers.size() == 495000, "Weighted visual damage drains to the exact target with at most 256 removals per tick")
	var opposite_index: int = cloud._slot_indices[opposite_slot]
	_check(opposite_index >= 0 and cloud._slots[opposite_index] == opposite_slot, "A local rocket hole preserves the opposite side of the cloud")
	cloud.removals = 0
	_check(cloud.pop_quantity(contact, 965000) == 965000 and cloud.count == 25000 and cloud.visible_count >= 12500 and not cloud._blast_jobs.is_empty(), "Large logical shrink is exact while weighted local holes continue asynchronously")
	var second_blast: Dictionary = _drain_blasts(cloud)
	_check(second_blast.complete and second_blast.peak <= 256 and cloud.centers.size() == 12500 and cloud._slots.size() == 12500 and cloud.colors.size() == 12500 and cloud._balloons.visible_instance_count == 12500, "Large staged shrink finishes at ceil of the weighted logical count without tail truncation")
	cloud.set_count(27000)
	_check(cloud.visible_count == 13500 and _lookup_valid(cloud) and _query_valid(cloud, 13499), "New weighted centers remain queryable after asynchronous damage drains")
	cloud.pop_quantity(cloud.to_global(cloud.centers[0]), 5000)
	cloud.set_count(0)
	cloud._physics_process(0.05)
	_check(cloud.count == 0 and cloud.visible_count == 0 and cloud.centers.is_empty() and cloud._slots.is_empty() and cloud.colors.is_empty() and cloud._balloons.visible_instance_count == 0 and cloud._knots.visible_instance_count == 0 and cloud._ropes.visible_instance_count == 0,
		"Clearing during staged damage leaves no drawn balloons, knots or ropes")
	_check(cloud._blast_jobs.is_empty(), "Clear cancels pending visual blast work")
	_check(cloud.raycast_segment(Vector3.ZERO, Vector3.UP * 1000.0).is_empty() and cloud.pop_quantity(Vector3.ZERO, 25000) == 0,
		"Queries and repeated quantity pops are safe immediately after clear")
	cloud.set_count(6000)
	cloud._physics_process(0.05)
	_check(cloud.count == 6000 and cloud._balloons.mesh is QuadMesh and cloud._knots.visible_instance_count == 0 and _lookup_valid(cloud),
		"Refilling to 6000 retains bounded lightweight rendering and correct lookup buckets")
	cloud.reset_cloud(23)
	_check(cloud._retired.is_empty() and cloud._free_head == 0 and cloud._slots[0] == 0 and _lookup_valid(cloud),
		"Reset cancels old cleanup and restarts dense central growth")
	_check(cloud.pop_quantity(cloud.to_global(cloud.centers[0]), 10) == 10 and cloud.count == 13, "Small quantity hits commit their exact logical amount")
	var small_blast: Dictionary = _drain_blasts(cloud)
	_check(small_blast.complete and cloud.visible_count == 13 and _lookup_valid(cloud), "A fresh small fixture keeps one visible balloon per logical balloon after staged work")
	_check(cloud.pop_quantity(Vector3.ZERO, 0) == 0 and cloud.pop_quantity(Vector3.ZERO, -4) == 0 and cloud.count == 13,
		"Zero and negative quantities change nothing")
	_check(cloud.pop_quantity(Vector3.ZERO, 1000000) == 13 and cloud.count == 0 and cloud.visible_count == 0,
		"Over-request removes exactly the remaining count")
	cloud.reset_cloud(1000000)
	_check(cloud.visible_count == 500000 and cloud._retired.is_empty() and cloud._free_head == 0 and cloud._slots[499999] == 499999 and _query_valid(cloud, 499999),
		"Reset after bulk clear rebuilds all 500000 visible centers with fresh lookup state")
	var result := {"passed": checks.all(func(item): return item.passed), "checks": checks, "renderedTransformsTested": DisplayServer.get_name() != "headless", "syntheticOnly": true, "liveEventsTested": false}
	print("BALLOON_DENSE_CLOUD ", JSON.stringify(result))
	cloud.queue_free()
	await process_frame
	quit(0 if result.passed else 1)
