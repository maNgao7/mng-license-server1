extends SceneTree
const Pellets = preload("res://mod/pellet_pool.gd")
var checks: Array[Dictionary] = []

class BusyCloud:
	extends Node3D
	var count := 1000000
	var visible_count := 10000
	var calls := 0
	func projectile_corridor() -> Dictionary:
		return {"valid":true,"bounds":AABB(Vector3(-10,20,-100),Vector3(20,20,100)),"inverse":global_transform.affine_inverse()}
	func raycast_segment(from: Vector3, to: Vector3, _radius: float) -> Dictionary:
		calls += 1
		if absf(from.x) > 10 or from.z > 0.01: return {}
		var point := from + (to-from).normalized()*0.01
		return {"point":point,"center":point,"color":Color.CORAL,"index":0}
	func pop_index(_index: int) -> bool:
		count -= 1
		return true

func _initialize() -> void:
	if DisplayServer.get_name() != "headless":
		root.mode = Window.MODE_WINDOWED
		root.size = Vector2i(640,400)
	_run.call_deferred()
func _check(ok: bool, title: String) -> void: checks.append({"passed":ok,"name":title})
func _run() -> void:
	var world := Node3D.new()
	root.add_child(world)
	var cloud := BusyCloud.new()
	world.add_child(cloud)
	var pool := Pellets.new()
	pool.cloud = cloud
	world.add_child(pool)
	pool.set_physics_process(false)
	pool.set_process(false)
	# Put the dense shots last so the ordinary reverse work cursor reaches them
	# first and exhausts its collision budget before the empty-air projectiles.
	for i in range(64): pool.fire(Vector3(30,30,1),Vector3.FORWARD,4)
	for i in range(96): pool.fire(Vector3(0,30,0),Vector3.FORWARD,4)
	pool._physics_process(1.0/60.0)
	var freely_moved := 0
	for i in range(64):
		if pool._positions[i].z < -0.5: freely_moved += 1
	_check(freely_moved == 64,"All 64 unobstructed pellets advance even when dense shots exhaust the contact budget")
	for frame in range(7):
		pool._physics_process(1.0/60.0)
		if pool.has_method("_process"): pool._process(1.0/60.0)
	var native := DisplayServer.get_name() != "headless"
	var frozen_visible := -1
	if native:
		await RenderingServer.frame_post_draw
		frozen_visible = 0
		for i in range(64,pool.active_count()):
			var pose: Transform3D = pool._instances.get_instance_transform(i)
			if pose.basis.get_scale().length() > 0.01 and pool._positions[i].z > -0.5: frozen_visible += 1
		_check(frozen_visible == 0,"Native GPU transforms hide stalled bright marbles while real contacts remain queued")
	_check(pool.active_count() == 160 and cloud.count < 1000000,"Visual smoothing retains bounded live piercing projectiles and real damage")
	pool.clear()
	pool.fire(Vector3(30,30,3),Vector3.FORWARD,4)
	pool._physics_process(1.0/60.0)
	var committed: Vector3 = pool._positions[0]
	var previous := Vector3(30,30,3)
	var smooth := true
	for i in range(4):
		pool._process(1.0/240.0)
		var draw: Vector3 = pool._draw_positions[0]
		smooth = smooth and draw.z <= previous.z and draw.z >= committed.z-0.000001
		previous = draw
	_check(smooth and previous.distance_to(committed)<0.00001,"Four rendered subframes move monotonically along the verified flight segment without extrapolation")
	_check(pool._positions[0] == committed,"Presentation interpolation cannot advance authoritative hits or projectile position")
	pool.clear()
	var wall := StaticBody3D.new()
	var collider := CollisionShape3D.new()
	var shape := BoxShape3D.new()
	shape.size = Vector3(4,4,0.15)
	collider.shape = shape
	wall.add_child(collider)
	wall.position = Vector3(30,30,0)
	world.add_child(wall)
	await physics_frame
	await physics_frame
	var before_calls: int = cloud.calls
	pool.fire(Vector3(30,30,2),Vector3.FORWARD,4)
	pool._physics_process(0.05)
	_check(pool.active_count()==0 and cloud.calls==before_calls,"The all-pellet empty-air pass still stops at a real wall without any cloud query or damage")
	_check(not pool.fire(Vector3.ZERO,Vector3(1.0e30,0,0),4),"Nonfinite normalized velocity cannot enter the renderer")
	_check(pool._draw_positions.is_empty() and pool._contacted.is_empty() and pool._pending_travel.is_empty(),"Slot removal clears all parallel visual and collision state")
	if native:
		var aligned := true
		var contained := true
		for direction: Vector3 in [Vector3(0.6,0,-1).normalized(),Vector3(0,0.8,-1).normalized(),Vector3.UP]:
			pool.clear()
			var origin := Vector3(30,60,10)
			pool.fire(origin,direction,4)
			pool._physics_process(1.0/60.0)
			pool._process(1.0/60.0)
			await RenderingServer.frame_post_draw
			var trail: Transform3D = pool._trails.get_instance_transform(0)
			aligned = aligned and absf(trail.basis.z.normalized().dot(direction))>0.999
			var half_length := trail.basis.z.length()
			var center_travel := (trail.origin-origin).dot(direction)
			contained = contained and center_travel-half_length>=-0.00001 and center_travel+half_length<=origin.distance_to(pool._positions[0])+0.00001
		_check(aligned and contained,"Native short trails follow angled and vertical shots entirely inside their verified past path")
	var result := {"passed":checks.all(func(c):return c.passed),"checks":checks,"freelyMoved":freely_moved,"frozenVisible":frozen_visible,"nativeVisualVerified":native,"syntheticOnly":true}
	var label := "before" if "--before" in OS.get_cmdline_user_args() else "after"
	FileAccess.open("res://qa/projectile-flow-"+label+".json",FileAccess.WRITE).store_string(JSON.stringify(result,"  "))
	print("BALLOON_PROJECTILE_FLOW ",JSON.stringify(result))
	pool.clear()
	world.queue_free()
	await process_frame
	quit(0 if result.passed else 1)
