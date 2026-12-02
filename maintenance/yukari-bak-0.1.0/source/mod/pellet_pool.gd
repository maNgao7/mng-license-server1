extends Node3D

signal balloon_hit(point: Vector3, color: Color, removed: int)

const Rules = preload("res://mod/flight_state.gd")
const LIMIT := 384
const HIT_ASSIST := 0.30
# Per physics step, not a lifetime damage cap. Unfinished travel resumes from
# the contact point, so a dense line cannot stall the frame or skip balloons.
const MAX_CONTACTS_PER_STEP := 32
const MAX_TOTAL_CONTACTS_PER_STEP := 64
const WORK_BUDGET_USEC := 2000
var cloud: Node3D
var player: CharacterBody3D
var _positions: Array[Vector3] = []
var _velocities: Array[Vector3] = []
var _lifetimes: Array[float] = []
var _tiers: Array[int] = []
var _instances: MultiMesh
var _pending_travel: Array[float] = []
var _work_cursor := -1
var _trails: MultiMesh
var _render_from: Array[Vector3] = []
var _draw_positions: Array[Vector3] = []
var _motion_start: Array[Vector3] = []
var _contacted: Array[bool] = []
var _still_time: Array[float] = []
var _origins: Array[Vector3] = []
var _trail_bases: Array[Basis] = []
var _render_alpha := 1.0
var _render_step := 1.0 / 60.0

func _ready() -> void:
	var mesh := SphereMesh.new()
	mesh.radius = 1.0
	mesh.height = 2.0
	mesh.radial_segments = 10
	mesh.rings = 5
	var material := StandardMaterial3D.new()
	material.vertex_color_use_as_albedo = true
	material.roughness = 0.18
	material.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mesh.material = material
	_instances = MultiMesh.new()
	_instances.transform_format = MultiMesh.TRANSFORM_3D
	_instances.use_colors = true
	_instances.mesh = mesh
	_instances.instance_count = LIMIT
	_instances.visible_instance_count = 0
	var view := MultiMeshInstance3D.new()
	view.multimesh = _instances
	view.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(view)
	# A short, dim tail makes direction readable without long laser beams.
	# Both GPU pools are fixed-size; no per-shot node/tween allocation.
	var trail_mesh := SphereMesh.new()
	trail_mesh.radius = 1.0
	trail_mesh.height = 2.0
	trail_mesh.radial_segments = 6
	trail_mesh.rings = 3
	var trail_material := StandardMaterial3D.new()
	trail_material.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	trail_material.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	trail_material.albedo_color = Color(1.0,0.86,0.48,0.35)
	trail_mesh.material = trail_material
	_trails = MultiMesh.new()
	_trails.transform_format = MultiMesh.TRANSFORM_3D
	_trails.mesh = trail_mesh
	_trails.instance_count = LIMIT
	_trails.visible_instance_count = 0
	var trail_view := MultiMeshInstance3D.new()
	trail_view.multimesh = _trails
	trail_view.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(trail_view)

func fire(origin: Vector3, direction: Vector3, tier: int) -> bool:
	if _positions.size() >= LIMIT or tier < 0 or tier > 7 or not origin.is_finite() or not direction.is_finite() or not is_finite(direction.length_squared()) or direction.length_squared() < 0.000001:
		return false
	_positions.append(origin)
	# Faster final-tier marbles retain >160m reach with shorter empty-air life;
	# the existing 256-slot pool stays bounded even under paired rapid fire.
	var speed := 260.0 if tier == 7 else 130.0 if tier == 6 else 105.0
	_velocities.append(direction.normalized() * speed)
	_lifetimes.append(0.65 if tier == 7 else 1.6 if tier == 6 else 2.5)
	_tiers.append(tier)
	_pending_travel.append(0.0)
	_render_from.append(origin)
	_draw_positions.append(origin)
	_motion_start.append(origin)
	_contacted.append(false)
	_still_time.append(0.0)
	_origins.append(origin)
	var unit := direction.normalized()
	_trail_bases.append(Basis.looking_at(unit,Vector3.RIGHT if absf(unit.y)>0.99 else Vector3.UP))
	var index := _positions.size() - 1
	_instances.set_instance_color(index, Color("fff1a3"))
	_write(index)
	_instances.visible_instance_count = _positions.size()
	_trails.visible_instance_count = _positions.size()
	return true

func _physics_process(delta: float) -> void:
	if not is_instance_valid(cloud) or not is_finite(delta) or delta <= 0.0:
		return
	delta = minf(delta, 0.1)
	# Lifetime is real simulation time even when dense contact work is deferred.
	for index in range(_positions.size() - 1, -1, -1):
		_lifetimes[index] -= delta
		_pending_travel[index] = minf(0.1, _pending_travel[index] + delta)
		if _lifetimes[index] <= 0.0: _remove(index)
	for index in range(_positions.size()):
		_motion_start[index] = _positions[index]
		_render_from[index] = _draw_positions[index]
	var exclusions: Array[RID] = []
	if is_instance_valid(player): exclusions.append(player.get_rid())
	# Empty-air travel must never wait behind another pellet's dense contacts.
	# The cloud exports a cached conservative box, once per tick. Advance only
	# the proven empty part of each path, including a real wall sweep.
	var corridor: Dictionary = cloud.projectile_corridor() if cloud.has_method("projectile_corridor") else {}
	if not corridor.is_empty():
		if corridor.valid:
			var inverse: Transform3D = corridor.inverse
			var inverse_scale := inverse.basis.get_scale().abs()
			# Bounds enclose balloon centers, not their rubber envelopes. Include
			# the full authored surface and the existing near-miss assist too.
			corridor["expanded_bounds"] = corridor.bounds.grow((1.25+0.065+HIT_ASSIST*2.0)*inverse_scale[inverse_scale.max_axis_index()])
		for index in range(_positions.size()-1,-1,-1):
			_advance_free_air(index,corridor,exclusions)
	var deadline := Time.get_ticks_usec() + WORK_BUDGET_USEC
	var total_contacts := 0
	# Strong salvos still pierce in their real flight order. At the tail of a
	# round their queued contacts are spread across ticks instead of erasing
	# the entire remaining bunch in one rendered frame.
	var contact_budget: int = MAX_TOTAL_CONTACTS_PER_STEP
	if cloud.visible_count <= 2000:
		contact_budget = mini(contact_budget, maxi(1, ceili(float(cloud.visible_count) * 0.025)))
	var remaining := _positions.size()
	while remaining > 0 and not _positions.is_empty():
		if _work_cursor < 0 or _work_cursor >= _positions.size(): _work_cursor = _positions.size()-1
		var index := _work_cursor
		_work_cursor -= 1
		remaining -= 1
		if _pending_travel[index] <= 0.000001: continue
		var start := _positions[index]
		var end := start + _velocities[index] * _pending_travel[index]
		var radius := 0.065
		var query := PhysicsRayQueryParameters3D.create(start, end, 1)
		query.exclude = exclusions
		var wall := get_world_3d().direct_space_state.intersect_ray(query)
		var travel_end: Vector3 = end if wall.is_empty() else wall.position
		var direction := _velocities[index].normalized()
		var cursor := start
		var contacts := 0
		var interrupted := false
		while contacts < MAX_CONTACTS_PER_STEP and cursor.distance_squared_to(travel_end) > 0.000001:
			var hit := _find_hit(cursor, travel_end, radius, direction)
			if hit.is_empty():
				break
			# An inflated assist must not reach through a wall to its center.
			var sight := PhysicsRayQueryParameters3D.create(cursor, hit.center, 1, query.exclude)
			if not get_world_3d().direct_space_state.intersect_ray(sight).is_empty():
				break
			var before_count: int = cloud.count
			cloud.pop_index(int(hit.index))
			var removed: int = before_count - cloud.count
			if removed > 0:
				_contacted[index] = true
				balloon_hit.emit(hit.center, hit.color, removed)
			if removed == 0:
				break
			contacts += 1
			total_contacts += 1
			# Keep the same bilye alive and advance past this exact contact. Each
			# query sees the updated slot map after removal/replacement.
			cursor = hit.point + direction * 0.002
			if total_contacts >= contact_budget or Time.get_ticks_usec() >= deadline:
				interrupted = true
				break
			if (travel_end - cursor).dot(direction) <= 0.0:
				break
		if not wall.is_empty() and contacts < MAX_CONTACTS_PER_STEP and not interrupted:
			_remove(index)
			continue
		var committed: Vector3 = cursor if contacts == MAX_CONTACTS_PER_STEP or interrupted else end
		_positions[index] = committed
		_pending_travel[index] = maxf(0.0, (end-_positions[index]).dot(direction) / _velocities[index].length())
		if interrupted or Time.get_ticks_usec() >= deadline: break
	_render_step = delta
	_render_alpha = 0.0
	for index in range(_positions.size()):
		_still_time[index] = _still_time[index] + delta if _positions[index].distance_squared_to(_motion_start[index]) < 0.000001 else 0.0

func _process(delta: float) -> void:
	if not is_finite(delta) or delta <= 0.0 or _positions.is_empty(): return
	_render_alpha = minf(1.0,_render_alpha+minf(delta,0.1)/_render_step)
	_present()

func _advance_free_air(index: int, corridor: Dictionary, exclusions: Array[RID]) -> void:
	var start := _positions[index]
	var end := start + _velocities[index]*_pending_travel[index]
	var fraction := -1.0
	if corridor.valid:
		var inverse: Transform3D = corridor.inverse
		fraction = _box_entry(inverse*start,inverse*end,corridor.expanded_bounds)
	if fraction == 0.0: return
	var length := start.distance_to(end)
	if length < 0.000001: return
	var distance := length if fraction < 0.0 else maxf(0.0,length*fraction-0.002)
	if distance <= 0.000001: return
	var direction := _velocities[index].normalized()
	var target := start+direction*distance
	var query := PhysicsRayQueryParameters3D.create(start,target,1,exclusions)
	if not get_world_3d().direct_space_state.intersect_ray(query).is_empty():
		_remove(index)
		return
	_positions[index] = target
	_pending_travel[index] = maxf(0.0,_pending_travel[index]-distance/_velocities[index].length())
	_contacted[index] = false

func _box_entry(start: Vector3, end: Vector3, box: AABB) -> float:
	var direction := end-start
	var enter := 0.0
	var leave := 1.0
	for axis in range(3):
		if absf(direction[axis]) < 0.000001:
			if start[axis] < box.position[axis] or start[axis] > box.end[axis]: return -1.0
		else:
			var a: float = (box.position[axis]-start[axis])/direction[axis]
			var b: float = (box.end[axis]-start[axis])/direction[axis]
			enter = maxf(enter,minf(a,b))
			leave = minf(leave,maxf(a,b))
	if enter > leave: return -1.0
	return enter

func _present() -> void:
	for index in range(_positions.size()):
		_draw_positions[index] = _render_from[index].lerp(_positions[index],_render_alpha)
		_write(index)

func _find_hit(start: Vector3, end: Vector3, radius: float, direction: Vector3) -> Dictionary:
	# Exact visible targets keep priority over neighbouring assist envelopes.
	var hit: Dictionary = cloud.raycast_segment(start, end, radius)
	if hit.is_empty():
		var upcoming: Dictionary = cloud.raycast_segment(start, end + direction * HIT_ASSIST * 2.0, radius)
		if upcoming.is_empty():
			hit = cloud.raycast_segment(start, end, radius + HIT_ASSIST)
	return hit

func _write(index: int) -> void:
	# Never extrapolate through unchecked balloons/walls. A projectile inside
	# rubber becomes occluded while piercing continues; a budget backlog fades
	# instead of hanging as a bright frozen sphere in front of the bunch.
	var strength := 0.0 if _contacted[index] else clampf((0.10-_still_time[index])/0.05,0.0,1.0)
	var radius := 0.05*strength
	var point := _draw_positions[index]
	_instances.set_instance_transform(index, Transform3D(Basis.IDENTITY.scaled(Vector3.ONE * radius),point))
	var direction := -_trail_bases[index].z
	var verified_distance := maxf(0.0,(point-_origins[index]).dot(direction))
	var length := minf(minf(_velocities[index].length()*0.005,0.75),verified_distance)*strength
	var basis := _trail_bases[index]*Basis.from_scale(Vector3(0.022*strength,0.022*strength,length*0.5))
	_trails.set_instance_transform(index,Transform3D(basis,point-direction*length*0.5))

func _remove(index: int) -> void:
	var last := _positions.size() - 1
	if index != last:
		_positions[index] = _positions[last]
		_velocities[index] = _velocities[last]
		_lifetimes[index] = _lifetimes[last]
		_tiers[index] = _tiers[last]
		_pending_travel[index] = _pending_travel[last]
		_render_from[index] = _render_from[last]
		_draw_positions[index] = _draw_positions[last]
		_motion_start[index] = _motion_start[last]
		_contacted[index] = _contacted[last]
		_still_time[index] = _still_time[last]
		_origins[index] = _origins[last]
		_trail_bases[index] = _trail_bases[last]
		_instances.set_instance_color(index, _instances.get_instance_color(last))
	_positions.pop_back()
	_velocities.pop_back()
	_lifetimes.pop_back()
	_tiers.pop_back()
	_pending_travel.pop_back()
	_render_from.pop_back()
	_draw_positions.pop_back()
	_motion_start.pop_back()
	_contacted.pop_back()
	_still_time.pop_back()
	_origins.pop_back()
	_trail_bases.pop_back()
	_instances.visible_instance_count = _positions.size()
	_trails.visible_instance_count = _positions.size()

func clear() -> void:
	_positions.clear()
	_velocities.clear()
	_lifetimes.clear()
	_tiers.clear()
	_pending_travel.clear()
	_render_from.clear()
	_draw_positions.clear()
	_motion_start.clear()
	_contacted.clear()
	_still_time.clear()
	_origins.clear()
	_trail_bases.clear()
	_work_cursor = -1
	_instances.visible_instance_count = 0
	_trails.visible_instance_count = 0

func active_count() -> int:
	return _positions.size()

func warmup_visual(point: Vector3) -> void:
	# Draw one covered visual only; no projectile, collision, or gameplay event.
	_instances.set_instance_color(0, Color("fff1a3"))
	_instances.set_instance_transform(0, Transform3D(Basis.IDENTITY.scaled(Vector3.ONE * 0.065), point))
	_instances.visible_instance_count = 1
	_trails.set_instance_transform(0,Transform3D(Basis.IDENTITY.scaled(Vector3(0.022,0.022,0.35)),point))
	_trails.visible_instance_count = 1
