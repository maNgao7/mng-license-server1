extends Node3D

signal blast_applied(point: Vector3, color: Color, removed: int, token: String, complete: bool)

const MAX_VISIBLE := 500000
const LAYOUT_CAPACITY := 1000000
const RADIUS := 0.56
const BALLOON_HEIGHT := 1.32
const ELONGATION := BALLOON_HEIGHT / (RADIUS * 2.0)
const LAYOUT_PATH := "res://mod/art/bunch-layout-1m.bin"
const CELL := 1.25
const REGION := 8.0
const DETAIL_LIMIT := 512
const CONTACT_MOTION_LIMIT := 256
const COMPACT_LIMIT := 512
const RECENT_HOLE_LIMIT := 2048
const PALETTE := [Color("f51e32"), Color("ffcd00"), Color("1262ec"), Color("00b844"), Color("9824d7"), Color("ff7400"), Color("f51b85"), Color("00c6d4")]
# Compatibility-safe opaque thin-latex impression: no sorting, depth/screen
# samples, displacement, or extra shells at the contact-packed boundaries.
# Kept here because balloon_latex.gdshader is absent and balloon_rubber belongs
# to the shared effect pipeline. Neither packing nor analytical hits change.
const LATEX_SURFACE := """
shader_type spatial;
render_mode cull_back, shadows_disabled;
uniform float latex_roughness : hint_range(0.1, 0.6) = 0.23;
uniform float edge_light : hint_range(0.0, 0.4) = 0.15;
uniform float addition_pulse : hint_range(0.0, 1.0) = 0.0;
varying float exposure;
void vertex() {
	exposure = smoothstep(-0.9, 0.45, dot(NORMAL, INSTANCE_CUSTOM.rgb * 2.0 - 1.0));
}
void fragment() {
	vec3 n = normalize(NORMAL);
	vec3 eye = normalize(VIEW);
	float facing = clamp(dot(n, eye), 0.0, 1.0);
	float rim = pow(1.0 - facing, 2.4);
	vec3 reflection = mat3(INV_VIEW_MATRIX) * reflect(-eye, n);
	// A broad softbox of blue sky with a smaller, soft-edged warm sun patch.
	float sky_patch = pow(max(dot(reflection, normalize(vec3(-0.38, 0.86, 0.34))), 0.0), 8.0);
	float warm_patch = pow(max(dot(reflection, normalize(vec3(-0.50, 0.76, 0.40))), 0.0), 26.0);
	ALBEDO = COLOR.rgb * (0.90 + 0.10 * facing) * mix(0.64, 1.0, exposure);
	EMISSION = COLOR.rgb * rim * edge_light * mix(0.55, 1.0, exposure)
		+ vec3(0.66, 0.80, 0.92) * sky_patch * 0.11
		+ vec3(1.0, 0.90, 0.69) * warm_patch * 0.035;
	EMISSION += COLOR.rgb * addition_pulse * (0.04 + rim * 0.14);
	ROUGHNESS = latex_roughness;
	SPECULAR = 0.58;
	METALLIC = 0.0;
	CLEARCOAT = 0.30;
	CLEARCOAT_ROUGHNESS = 0.28;
}
"""
var count: int = 0
var visible_count: int = 0
var centers: Array[Vector3] = []
var _slots: Array[int] = []
var _free_slots: Array[int] = []
var _free_head := 0
var _packing := PackedVector3Array()
var _scales := PackedFloat32Array()
var _next_slot := 0
var colors: Array[Color] = []
var _buckets: Dictionary = {}
var _serial: int = 0
var _rng := RandomNumberGenerator.new()
var _balloons: MultiMesh
var _ropes: MultiMesh
var _knots: MultiMesh
var _layout_count := 0
var _anchor_lift := 4.5
var _breeze_time := 0.0
var _ropes_dirty := true
var motion = preload("res://mod/balloon_motion.gd").new()
var last_blast_microseconds := 0
var _addition_age := 1.0
var _impostor: ShaderMaterial
var _detail_mesh: ArrayMesh
var _far_mesh: QuadMesh
var _retired: Array[Dictionary] = []
var _rope_clock := 0.0
var _static_bounds: AABB
var _rubber: ShaderMaterial
var _packing_bounds: AABB
var _grow_to := -1
var _visual_weight := 1
var _regions: Dictionary = {}
var _slot_indices := PackedInt32Array()
var _blast_jobs: Array[Dictionary] = []
var _prefer_freed := false
var _query_bounds: AABB
var _query_bounds_valid := false
var _queued_blasts: Array[Dictionary] = []
var _reserved_blast_damage := 0
var _recent_holes: Dictionary = {}
var _hole_history: Array[Dictionary] = []
var _hole_cursor: int = 0
var _hole_serial: int = 0
var _refill_slots: Array[int] = []
var _refill_head: int = 0
var _refill_generation: int = -1
var _refill_origin: Vector3 = Vector3.ZERO
var _last_destroyed_point: Vector3 = Vector3.ZERO
var _has_destroyed_point: bool = false

func _ready() -> void:
	_rng.seed = 27419
	_build_contact_packing()
	_slot_indices.resize(LAYOUT_CAPACITY)
	_slot_indices.fill(-1)
	motion.configure(_packing.slice(0, 40000), _scales.slice(0, 40000))
	var rubber := ShaderMaterial.new()
	_rubber = rubber
	var latex_shader := Shader.new()
	latex_shader.code = LATEX_SURFACE
	rubber.shader = latex_shader
	_detail_mesh = _latex_mesh(rubber)
	_impostor = ShaderMaterial.new()
	_impostor.shader = preload("res://mod/art/balloon_impostor.gdshader")
	_far_mesh = QuadMesh.new()
	_far_mesh.size = Vector2(RADIUS * 2.0, BALLOON_HEIGHT)
	_far_mesh.material = _impostor
	_balloons = _make_instances(_far_mesh, true)
	get_child(0).cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	var rope := CylinderMesh.new()
	rope.top_radius = 0.011
	rope.bottom_radius = 0.011
	rope.height = 1.0
	rope.radial_segments = 3
	rope.rings = 0
	var thread := StandardMaterial3D.new()
	thread.albedo_color = Color("948778")
	thread.roughness = 1.0
	rope.material = thread
	_ropes = _make_instances(rope, false, 128)
	var knot := CylinderMesh.new()
	knot.top_radius = 0.025
	knot.bottom_radius = 0.065
	knot.height = 0.10
	knot.radial_segments = 6
	knot.material = rubber
	_knots = _make_instances(knot, true, 6000)

func _latex_mesh(rubber: Material) -> ArrayMesh:
	var sphere := SphereMesh.new()
	sphere.radius = RADIUS
	sphere.height = BALLOON_HEIGHT
	sphere.radial_segments = 28
	sphere.rings = 16
	var data := sphere.get_mesh_arrays()
	var points: PackedVector3Array = data[Mesh.ARRAY_VERTEX]
	var normals: PackedVector3Array = data[Mesh.ARRAY_NORMAL]
	var half_height := BALLOON_HEIGHT * 0.5
	for i in range(points.size()):
		var point := points[i]
		var y := minf(point.y / half_height, 0.0)
		# The inflated crown is round; the rubber narrows toward the tied neck.
		var width := 1.0 - 0.58 * pow(-y, 3)
		var slope := 1.74 * y * y / half_height
		var n := Vector3(point.x / (RADIUS * RADIUS), point.y / (half_height * half_height), point.z / (RADIUS * RADIUS))
		n.y -= (point.x * n.x + point.z * n.z) * slope / width
		normals[i] = Vector3(n.x / width, n.y, n.z / width).normalized()
		points[i] = Vector3(point.x * width, point.y, point.z * width)
	data[Mesh.ARRAY_VERTEX] = points
	data[Mesh.ARRAY_NORMAL] = normals
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, data)
	mesh.surface_set_material(0, rubber)
	return mesh

func _build_contact_packing() -> void:
	var data := FileAccess.get_file_as_bytes(LAYOUT_PATH).to_float32_array()
	assert(data.size() == 4 * LAYOUT_CAPACITY, "Incomplete balloon packing asset")
	_packing_bounds = AABB(Vector3.ZERO, Vector3.ZERO)
	for index in range(LAYOUT_CAPACITY):
		var offset := 4 * index
		_packing.append(Vector3(data[offset], data[offset + 1] * ELONGATION, data[offset + 2]) * RADIUS)
		_scales.append(data[offset + 3])
		_packing_bounds = _packing_bounds.expand(_packing[-1])
	_static_bounds = _packing_bounds.grow(2.0)

func _make_instances(mesh: Mesh, colored: bool, capacity := MAX_VISIBLE) -> MultiMesh:
	var result := MultiMesh.new()
	result.transform_format = MultiMesh.TRANSFORM_3D
	result.use_colors = colored
	result.use_custom_data = colored
	result.mesh = mesh
	result.instance_count = capacity
	result.custom_aabb = _packing_bounds.grow(3.0).merge(AABB(Vector3.ZERO, Vector3.ONE)).grow(_packing_bounds.size.y)
	result.visible_instance_count = 0
	var instance := MultiMeshInstance3D.new()
	instance.multimesh = result
	instance.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(instance)
	return result

func set_count(value: int) -> void:
	# A genuinely empty bunch starts a new dense growth front at the center.
	# Keep fresh-slot/FIFO replacement while any logical balloons remain: a
	# normal hit must still not recreate the same visible balloon immediately.
	if count == 0 and centers.is_empty() and value > 0 and _next_slot > 0:
		reset_cloud(value)
		return
	if value > MAX_VISIBLE:
		_visual_weight = 2
	count = clampi(value, 0, 1000000)
	var wanted := _desired_visible(count)
	if count == 0:
		_blast_jobs.clear()
		var cancelled := _queued_blasts.duplicate()
		_queued_blasts.clear()
		_reserved_blast_damage = 0
		for job: Dictionary in cancelled:
			blast_applied.emit(to_global(job.point), job.color, 0, str(job.token), true)
	if _grow_to >= 0 and centers.size() < wanted:
		_grow_to = wanted
		return
	_grow_to = -1
	while centers.size() < wanted:
		_append_balloon()
	if centers.size() - wanted > 2048:
		var retired_points := centers.slice(wanted)
		_retired.append({"points": retired_points, "base": wanted, "cursor": 0})
		_free_slots.append_array(_slots.slice(wanted))
		centers.resize(wanted)
		_slots.resize(wanted)
		colors.resize(wanted)
	else:
		while centers.size() > wanted:
			_remove_at(centers.size() - 1)
	visible_count = centers.size()
	_balloons.visible_instance_count = visible_count
	_ropes_dirty = true
	if visible_count == 0:
		_ropes.visible_instance_count = 0
	if _grow_to < 0 and _blast_jobs.is_empty() and _queued_blasts.is_empty() and visible_count > 0 and visible_count <= COMPACT_LIMIT and _layout_count > COMPACT_LIMIT:
		_compact_remaining()
	_knots.visible_instance_count = visible_count if visible_count <= DETAIL_LIMIT else 0
	_balloons.mesh = _detail_mesh if visible_count <= DETAIL_LIMIT else _far_mesh
	# Reflow only when the bunch changes substantially, never on every hit/frame.
	if _layout_count == 0 or (wanted <= 6000 and (wanted > _layout_count * 1.08 or wanted < _layout_count * 0.70)) or (_layout_count <= 6000 and wanted > 6000):
		_relayout(wanted)

func animate_count(value: int) -> void:
	_prefer_freed = value > count
	if value > MAX_VISIBLE:
		_visual_weight = 2
	var wanted := _desired_visible(clampi(value, 0, 1000000))
	# Weighted +1 events sometimes need no new representative at all.
	if _prefer_freed and wanted > centers.size():
		_prepare_refill()
	if not _blast_jobs.is_empty() and value >= count and centers.size() >= wanted:
		count = clampi(value,0,1000000)
		_prefer_freed = false
		return
	if wanted - centers.size() <= 2048:
		set_count(value)
		if _grow_to < 0:
			_prefer_freed = false
		return
	if count == 0 and centers.is_empty():
		reset_cloud(0)
		_visual_weight = 2 if value > MAX_VISIBLE else 1
	if _layout_count <= 6000:
		_anchor_lift = 2.25 - _packing_bounds.position.y
		_static_bounds = AABB(_packing_bounds.position + Vector3.UP * _anchor_lift, _packing_bounds.size).grow(2.0)
		if not centers.is_empty():
			_relayout(wanted)
	count = clampi(value, 0, 1000000)
	_grow_to = wanted
	_layout_count = wanted
	_balloons.mesh = _far_mesh
	_knots.visible_instance_count = 0
	_grow_batch()

func _grow_batch() -> void:
	if _grow_to < 0:
		return
	if _prefer_freed:
		_prepare_refill()
	var deadline := Time.get_ticks_usec() + 1800
	var added := 0
	while centers.size() < _grow_to and added < 2048:
		_append_balloon()
		added += 1
		if added % 32 == 0 and Time.get_ticks_usec() >= deadline:
			break
	visible_count = centers.size()
	_balloons.visible_instance_count = visible_count
	_ropes_dirty = true
	if centers.size() >= _grow_to:
		_grow_to = -1
		_prefer_freed = false

func _append_balloon() -> void:
	var index := centers.size()
	var slot := _next_slot
	# Only explicit additions revisit holes. Normal count synchronization keeps
	# fresh-slot/FIFO behavior, so an ordinary shot stays visibly destroyed.
	var recent: int = _take_refill_slot() if _prefer_freed else -1
	if recent >= 0:
		slot = recent
	elif _prefer_freed and _free_head < _free_slots.size():
		# Once the bounded local front is exhausted, continue through newer holes
		# before old FIFO gaps or unused positions outside the existing bunch.
		slot = _take_free_slot(_free_slots.size() - 1)
	elif _next_slot < _packing.size():
		_next_slot += 1
	else:
		assert(_free_head < _free_slots.size(), "No free balloon position")
		slot = _take_free_slot(_free_head)
	_slots.append(slot)
	_slot_indices[slot] = index
	if slot < 40000:
		motion.activate(slot, true)
	var point := _packing[slot] + Vector3(0, _anchor_lift, 0) + _motion_offset(slot)
	_serial += 1
	centers.append(point)
	colors.append(PALETTE[_rng.randi_range(0, PALETTE.size() - 1)])
	_add_bucket(index, point)
	_write_instance(index)

func _remember_hole(slot: int, point: Vector3) -> void:
	_last_destroyed_point = point
	_has_destroyed_point = true
	_hole_serial += 1
	var entry: Dictionary = {"slot": slot, "index": _free_slots.size() - 1, "serial": _hole_serial}
	if _hole_history.size() < RECENT_HOLE_LIMIT:
		_hole_history.append(entry)
	else:
		var old: Dictionary = _hole_history[_hole_cursor]
		if _recent_holes.has(old.slot) and _recent_holes[old.slot].serial == old.serial:
			_recent_holes.erase(old.slot)
		_hole_history[_hole_cursor] = entry
	_hole_cursor = (_hole_cursor + 1) % RECENT_HOLE_LIMIT
	_recent_holes[slot] = entry

func _prepare_refill() -> void:
	var origin: Vector3 = _last_destroyed_point - Vector3.UP * _anchor_lift
	# Consuming holes advances the existing front; it does not change its order.
	# A new real destruction changes the generation. Anchor-only relayout keeps
	# this packing-space origin, and therefore the cached front, unchanged.
	if _refill_generation == _hole_serial and origin.is_equal_approx(_refill_origin):
		return
	_refill_generation = _hole_serial
	_refill_origin = origin
	_refill_slots.clear()
	_refill_head = 0
	if not _has_destroyed_point:
		return
	var candidates: Array[Vector3] = []
	for slot: int in _recent_holes:
		var offset: Vector3 = _packing[slot] - origin
		# Concentric fronts; within each balloon-width band, fill bottom-up.
		# Vector3's native lexicographic order avoids thousands of GDScript
		# comparator callbacks. Layout slot IDs <= 1m are exact float components.
		candidates.append(Vector3(floori(offset.length() / CELL), offset.y, slot))
	candidates.sort()
	for item: Vector3 in candidates:
		_refill_slots.append(int(item.z))

func _take_refill_slot() -> int:
	while _refill_head < _refill_slots.size():
		var slot: int = _refill_slots[_refill_head]
		_refill_head += 1
		if _recent_holes.has(slot):
			return _take_free_slot(int(_recent_holes[slot].index))
	return -1

func _take_free_slot(at: int) -> int:
	var slot: int = _free_slots[at]
	_recent_holes.erase(slot)
	if at == _free_head:
		_free_head += 1
	else:
		var moved: int = _free_slots.back()
		_free_slots[at] = moved
		_free_slots.pop_back()
		if at < _free_slots.size() and _recent_holes.has(moved):
			_recent_holes[moved].index = at
	# Explicit adds never copy the potentially huge FIFO backing array.
	if not _prefer_freed and _free_head >= 4096 and _free_head * 2 >= _free_slots.size():
		_compact_free_slots()
	return slot

func _compact_free_slots() -> void:
	for entry: Dictionary in _recent_holes.values():
		entry.index -= _free_head
	_free_slots = _free_slots.slice(_free_head)
	_free_head = 0

func _clear_regrowth() -> void:
	_recent_holes.clear()
	_hole_history.clear()
	_hole_cursor = 0
	_hole_serial = 0
	_refill_slots.clear()
	_refill_head = 0
	_refill_generation = -1
	_refill_origin = Vector3.ZERO
	_has_destroyed_point = false
	_last_destroyed_point = Vector3.ZERO

func addition_origin() -> Vector3:
	# Cloud-local, tethered to the same transform as hits and presentation.
	if not centers.is_empty() and _has_destroyed_point:
		return _last_destroyed_point
	return centers[0] if not centers.is_empty() else Vector3(0, 7, 0)

func projectile_corridor() -> Dictionary:
	return {"valid": _query_bounds_valid, "bounds": _query_bounds, "inverse": global_transform.affine_inverse()}

func _relayout(wanted: int) -> void:
	_layout_count = wanted
	var lowest := 0.0
	if wanted > 6000:
		lowest = _packing_bounds.position.y
	else:
		for slot in _slots:
			lowest = minf(lowest, _packing[slot].y)
	var previous_lift: float = _anchor_lift
	_anchor_lift = 2.25 - lowest
	if _has_destroyed_point:
		_last_destroyed_point.y += _anchor_lift - previous_lift
	_static_bounds = AABB(_packing_bounds.position + Vector3.UP * _anchor_lift, _packing_bounds.size).grow(2.0)
	_buckets.clear()
	_regions.clear()
	_query_bounds_valid = false
	for index in range(centers.size()):
		centers[index] = _packing[_slots[index]] + Vector3(0, _anchor_lift, 0) + _motion_offset(_slots[index])
		_add_bucket(index, centers[index])
		_write_instance(index)

func _write_instance(index: int) -> void:
	_write_transform(index)
	# Static color/exposure data only changes on insertion or swap-removal.
	_balloons.set_instance_color(index, colors[index].srgb_to_linear())
	var outer := _packing[_slots[index]].normalized()
	var exposure := Color(outer.x * 0.5 + 0.5, outer.y * 0.5 + 0.5, outer.z * 0.5 + 0.5, fposmod(float(_slots[index]) * 0.618033989, 1.0))
	_balloons.set_instance_custom_data(index, exposure)
	if index < _knots.instance_count:
		_knots.set_instance_color(index, colors[index].srgb_to_linear())
		_knots.set_instance_custom_data(index, exposure)

func _write_transform(index: int) -> void:
	var point := centers[index]
	var size_factor := _scales[_slots[index]]
	var basis := Basis.IDENTITY.scaled(Vector3.ONE * size_factor)
	_balloons.set_instance_transform(index, Transform3D(basis, point))
	if index < _knots.instance_count:
		_knots.set_instance_transform(index, Transform3D(basis, point - Vector3.UP * (BALLOON_HEIGHT * 0.5 + 0.04) * size_factor))

func _physics_process(delta: float) -> void:
	if not is_finite(delta):
		return
	_grow_batch()
	if _addition_age < 0.55:
		_addition_age = minf(0.55, _addition_age + clampf(delta, 0.0, 0.1))
		_rubber.set_shader_parameter("addition_pulse", sin(_addition_age / 0.55 * PI))
		_impostor.set_shader_parameter("addition_pulse", sin(_addition_age / 0.55 * PI))
	# All frequencies complete whole cycles at this wrap, avoiding a long-session
	# jump while keeping the clock precise. A stalled window cannot jerk the bunch.
	_breeze_time = fposmod(_breeze_time + clampf(delta, 0.0, 0.1), TAU * 100.0)
	# The entire tethered mass rocks about the roof eye. Knots, strings and hit
	# queries inherit exactly the same motion; dense balloons cannot interpenetrate.
	var gust := 0.82 + 0.18 * sin(_breeze_time * 0.13)
	rotation.z = gust * (0.048 * sin(_breeze_time * 0.55) + 0.016 * sin(_breeze_time * 0.91))
	rotation.x = gust * (0.028 * sin(_breeze_time * 0.39) + 0.009 * sin(_breeze_time * 0.77))
	rotation.y = 0.012 * sin(_breeze_time * 0.21)
	_drain_retired()
	_advance_blasts()
	_advance_queued_blasts()
	if visible_count > CONTACT_MOTION_LIMIT:
		scale = Vector3.ONE + Vector3(0.0015*(1.0+sin(_breeze_time*0.43)), 0.0015*(1.0+sin(_breeze_time*0.31+1.0)), 0.0015*(1.0+sin(_breeze_time*0.37+2.0)))
	# A draining blast can leave a few far-layout slots outside the small
	# contact solver's baked arrays. Keep their rigid motion until the queue
	# finishes and _compact_remaining remaps them into supported slots.
	elif _queued_blasts.is_empty() and motion.advance(_slots, _breeze_time, delta):
		scale = Vector3.ONE
		_buckets.clear()
		_regions.clear()
		_query_bounds_valid = false
		for index in range(centers.size()):
			centers[index] = _packing[_slots[index]] + Vector3(0, _anchor_lift, 0) + _motion_offset(_slots[index])
			_add_bucket(index, centers[index])
			_write_transform(index)
		_ropes_dirty = true
	_rope_clock += clampf(delta, 0.0, 0.1)
	if _ropes_dirty and _rope_clock >= 0.25:
		_rope_clock = 0.0
		_update_threads()
		_ropes_dirty = false

func celebrate_addition() -> void:
	# One envelope only: rapid gifts never queue tweens or additional physics.
	_addition_age = 0.0

func clear_addition() -> void:
	_addition_age = 1.0
	if _rubber != null:
		_rubber.set_shader_parameter("addition_pulse", 0.0)
	if _impostor != null:
		_impostor.set_shader_parameter("addition_pulse", 0.0)

func visual_bounds() -> AABB:
	if centers.is_empty():
		return AABB(Vector3(-3, 3, -3), Vector3(6, 8, 6))
	var bounds := AABB(centers[0], Vector3.ZERO)
	# Presentation needs an envelope, not a half-million-item exact scan.
	for i in range(0, centers.size(), maxi(1, centers.size() / 4096)):
		bounds = bounds.expand(centers[i])
	return bounds.grow(1.0)

func _update_threads() -> void:
	# Represent overlapping interior threads by the leads visible under the bunch.
	var pitch := maxf(RADIUS * 1.35, RADIUS * pow(maxi(1, visible_count), 1.0 / 3.0) * 0.32)
	var underside := {}
	for i in range(0, visible_count, maxi(1, visible_count / 4096)):
		var point := centers[i]
		var key := Vector2i(roundi(point.x / pitch), roundi(point.z / pitch))
		if not underside.has(key) or point.y < centers[int(underside[key])].y:
			underside[key] = i
	var used := 0
	for i: int in underside.values():
		if used == _ropes.instance_count:
			break
		var knot := centers[i] - Vector3.UP * (BALLOON_HEIGHT * 0.5 + 0.04) * _scales[_slots[i]]
		var eye := Vector3(knot.x, 0, knot.z).normalized() * 0.14
		var lead := knot - eye
		# Scale along the local string before rotating to its actual endpoints.
		var frame := Basis(Quaternion(Vector3.UP, lead.normalized())) * Basis.from_scale(Vector3(1, lead.length(), 1))
		_ropes.set_instance_transform(used, Transform3D(frame, (knot + eye) * 0.5))
		used += 1
	_ropes.visible_instance_count = used

func _cell(point: Vector3) -> Vector3i:
	return Vector3i(floori(point.x / CELL), floori(point.y / CELL), floori(point.z / CELL))

func _region(point: Vector3) -> Vector3i:
	return Vector3i(floori(point.x / REGION), floori(point.y / REGION), floori(point.z / REGION))

func _desired_visible(value: int) -> int:
	return mini(MAX_VISIBLE, ceili(float(value) / float(_visual_weight)))

func _expand_query_bounds(point: Vector3) -> void:
	_query_bounds = _query_bounds.expand(point) if _query_bounds_valid else AABB(point, Vector3.ZERO)
	_query_bounds_valid = true

func _add_bucket(index: int, point: Vector3) -> void:
	_expand_query_bounds(point)
	var key := _cell(point)
	if not _buckets.has(key):
		_buckets[key] = []
	if not _buckets[key].has(index):
		_buckets[key].append(index)
	var region := _region(point)
	if not _regions.has(region):
		_regions[region] = []
	if not _regions[region].has(index):
		_regions[region].append(index)

func _erase_bucket(index: int, point: Vector3, region_too: bool = true) -> void:
	var key := _cell(point)
	if _buckets.has(key):
		_buckets[key].erase(index)
		if _buckets[key].is_empty():
			_buckets.erase(key)
	if region_too:
		_erase_region(index, point)

func _erase_region(index: int, point: Vector3) -> void:
	var key := _region(point)
	if _regions.has(key):
		_regions[key].erase(index)
		if _regions[key].is_empty():
			_regions.erase(key)

func _remove_at(index: int, destroyed: bool = false) -> void:
	var last := centers.size() - 1
	_slot_indices[_slots[index]] = -1
	if _slots[index] < 40000:
		motion.activate(_slots[index], false)
	_free_slots.append(_slots[index])
	if destroyed:
		_remember_hole(_slots[index], centers[index])
	if _free_slots.size() > LAYOUT_CAPACITY and _free_head > 0:
		_compact_free_slots()
	_erase_bucket(index, centers[index])
	if index != last:
		_erase_bucket(last, centers[last])
		centers[index] = centers[last]
		_slots[index] = _slots[last]
		_slot_indices[_slots[index]] = index
		colors[index] = colors[last]
		_add_bucket(index, centers[index])
		_write_instance(index)
	centers.pop_back()
	_slots.pop_back()
	colors.pop_back()

func pop_index(index: int) -> bool:
	if index < 0 or index >= centers.size() or count <= 0:
		return false
	_remove_at(index, true)
	count = maxi(0, count - _visual_weight)
	if count == 0:
		set_count(0)
		return true
	if _grow_to >= 0:
		_grow_to = _desired_visible(count)
	_publish_visible()
	return true

func _publish_visible() -> void:
	visible_count = centers.size()
	_balloons.visible_instance_count = visible_count
	_knots.visible_instance_count = visible_count if visible_count <= DETAIL_LIMIT else 0
	_balloons.mesh = _detail_mesh if visible_count <= DETAIL_LIMIT else _far_mesh
	_ropes_dirty = true
	if visible_count == 0:
		_ropes.visible_instance_count = 0
	if _grow_to < 0 and _blast_jobs.is_empty() and _queued_blasts.is_empty() and visible_count > 0 and visible_count <= COMPACT_LIMIT and _layout_count > COMPACT_LIMIT:
		_compact_remaining()

func raycast_segment(world_from: Vector3, world_to: Vector3, pellet_radius: float = 0.05) -> Dictionary:
	var start := to_local(world_from)
	var end := to_local(world_to)
	var segment := end - start
	var distance := segment.length()
	if distance < 0.0001 or visible_count == 0:
		return {}
	var from_t := 0.0
	var to_t := 1.0
	if _query_bounds_valid:
		# Clip empty air for small remnants too. Previously every shotgun pellet
		# walked up to 160m of empty cells after the bunch had become small.
		var box := _query_bounds.grow(1.25 + pellet_radius)
		for axis in range(3):
			if absf(segment[axis]) < 0.000001:
				if start[axis] < box.position[axis] or start[axis] > box.end[axis]: return {}
			else:
				var enter: float = (box.position[axis] - start[axis]) / segment[axis]
				var leave: float = (box.end[axis] - start[axis]) / segment[axis]
				from_t = maxf(from_t, minf(enter, leave))
				to_t = minf(to_t, maxf(enter, leave))
		if from_t > to_t: return {}
	var normalized_segment := segment / Vector3(1, ELONGATION, 1)
	var a := normalized_segment.length_squared()
	var cell := _cell(start + segment * from_t)
	var step := Vector3i(signi(roundi(signf(segment.x))), signi(roundi(signf(segment.y))), signi(roundi(signf(segment.z))))
	var next := Vector3(INF, INF, INF)
	var interval := Vector3(INF, INF, INF)
	for axis in range(3):
		if step[axis] != 0:
			var edge: float = float(cell[axis] + (1 if step[axis] > 0 else 0)) * CELL
			next[axis] = (edge - start[axis]) / segment[axis]
			interval[axis] = CELL / absf(segment[axis])
	var reach := ceili((RADIUS * 1.13 * ELONGATION + pellet_radius) / CELL)
	var visited := {}
	var best := 2.0
	var found := -1
	for traversal in range(1024):
		for x in range(-reach, reach + 1):
			for y in range(-reach, reach + 1):
				for z in range(-reach, reach + 1):
					var key := cell + Vector3i(x,y,z)
					if visited.has(key): continue
					visited[key] = true
					for index: int in _buckets.get(key, []):
						if index >= centers.size() or _cell(centers[index]) != key: continue
						var offset: Vector3 = (start - centers[index]) / Vector3(1, ELONGATION, 1)
						var bb := offset.dot(normalized_segment)
						var radius := RADIUS * _scales[_slots[index]] + pellet_radius
						var c := offset.length_squared() - radius * radius
						var discriminant: float = bb * bb - a * c
						if discriminant < 0.0: continue
						var square := sqrt(discriminant)
						var hit := 0.0 if c <= 0.0 else (-bb - square) / a
						if hit >= 0.0 and hit <= 1.0 and (offset.y + hit * normalized_segment.y) < 0.0:
							hit = _neck_contact(offset, normalized_segment, radius, hit, minf(1.0, (-bb + square) / a))
						if hit >= 0.0 and hit <= 1.0 and hit < best:
							best = hit
							found = index
		var axis := next.min_axis_index()
		var travel: float = next[axis]
		if travel > to_t or travel > best: break
		cell[axis] += step[axis]
		next[axis] += interval[axis]
	if found < 0: return {}
	return {"index": found, "distance": best * distance, "point": to_global(start + segment * best), "center": to_global(centers[found]), "color": colors[found]}

func _skin_distance(point: Vector3, radius: float) -> float:
	var lower := clampf(-point.y / radius, 0.0, 1.0)
	var waist := 1.0 - 0.58 * lower * lower * lower
	return (point.x * point.x + point.z * point.z) / (waist * waist) + point.y * point.y - radius * radius

func _neck_contact(start: Vector3, travel: Vector3, radius: float, entry: float, end: float) -> float:
	if _skin_distance(start + travel * entry, radius) <= 0.000001:
		return entry
	var low := entry
	var high := end
	for n in range(12):
		var l := lerpf(low, high, 0.3333)
		var r := lerpf(low, high, 0.6667)
		if _skin_distance(start + travel * l, radius) < _skin_distance(start + travel * r, radius):
			high = r
		else:
			low = l
	high = (low + high) * 0.5
	if _skin_distance(start + travel * high, radius) > 0.0:
		if _skin_distance(start + travel * end, radius) > 0.0:
			return -1.0
		high = end
	low = entry
	for n in range(10):
		var mid := (low + high) * 0.5
		if _skin_distance(start + travel * mid, radius) <= 0.0:
			high = mid
		else:
			low = mid
	return high

func pop_area(world_point: Vector3, radius: float, limit: int = 48) -> int:
	var local_point := to_local(world_point)
	var removed := 0
	for index in range(centers.size() - 1, -1, -1):
		if centers[index].distance_squared_to(local_point) <= radius * radius:
			pop_index(index)
			removed += 1
			if removed >= limit:
				break
	return removed

func pop_blast(world_point: Vector3, radius: float = 10.0, limit: int = 400) -> int:
	var before := Time.get_ticks_usec()
	var point := to_local(world_point)
	# A bounded radial histogram avoids thousands of script comparator calls.
	# Each shell is at most 1/64 of the blast radius squared.
	var shells: Array[Array] = []
	for shell in range(64):
		shells.append([])
	var radius_squared := radius * radius
	for index in range(centers.size()):
		var distance := centers[index].distance_squared_to(point)
		if distance <= radius_squared:
			shells[mini(63, int(distance * 64.0 / radius_squared))].append(index)
	var selected: Array[int] = []
	for shell in shells:
		for index: int in shell:
			selected.append(index)
			if selected.size() >= limit:
				break
		if selected.size() >= limit:
			break
	selected.sort()
	selected.reverse()
	for index in selected:
		_remove_at(index, true)
	if not selected.is_empty():
		# One batch reflow; a 400-balloon hit must not rebuild the bunch 400 times.
		set_count(count - selected.size())
	last_blast_microseconds = Time.get_ticks_usec() - before
	return selected.size()

func reset_cloud(value: int, gradual: bool = false) -> void:
	_clear_regrowth()
	motion.reset()
	centers.clear()
	_slots.clear()
	_free_slots.clear()
	_free_head = 0
	_next_slot = 0
	colors.clear()
	_buckets.clear()
	_serial = 0
	_regions.clear()
	_query_bounds_valid = false
	_slot_indices.fill(-1)
	_blast_jobs.clear()
	_queued_blasts.clear()
	_reserved_blast_damage = 0
	_visual_weight = 1
	_prefer_freed = false
	_layout_count = 0
	_anchor_lift = 4.5
	_rng.seed = 27419
	_retired.clear()
	_grow_to = -1
	scale = Vector3.ONE
	if gradual:
		count = 0
		animate_count(value)
	else:
		set_count(value)

func _motion_offset(slot: int) -> Vector3:
	return motion.offset(slot) if visible_count <= CONTACT_MOTION_LIMIT and _desired_visible(count) <= CONTACT_MOTION_LIMIT and slot < 40000 else Vector3.ZERO

func _drain_retired() -> void:
	var budget := 1024
	while not _retired.is_empty() and budget > 0:
		var batch: Dictionary = _retired[0]
		var points: Array = batch.points
		while int(batch.cursor) < points.size() and budget > 0:
			var index: int = int(batch.base) + int(batch.cursor)
			var point: Vector3 = points[int(batch.cursor)]
			if index >= centers.size() or _cell(centers[index]) != _cell(point):
				_erase_bucket(index, point, false)
			if index >= centers.size() or _region(centers[index]) != _region(point):
				_erase_region(index, point)
			batch.cursor += 1
			budget -= 1
		if int(batch.cursor) >= points.size():
			_retired.pop_front()

func pop_quantity(world_point: Vector3, amount: int) -> int:
	var removed := mini(maxi(0, amount), count)
	if removed == 0:
		return 0
	var holes := _desired_visible(count) - _desired_visible(count - removed)
	count -= removed
	if count == 0:
		set_count(0)
		return removed
	if _grow_to >= 0:
		_grow_to = _desired_visible(count)
	var point := to_local(world_point)
	# Start the actual hole at contact, then expand the same local blast with a
	# bounded scan/removal job. No tail samples, distant damage, or instant refill.
	var nearby: Array[Dictionary] = []
	var cell := _cell(point)
	for x in range(-2, 3):
		for y in range(-2, 3):
			for z in range(-2, 3):
				for index: int in _buckets.get(cell + Vector3i(x,y,z), []):
					if index < centers.size():
						nearby.append({"slot":_slots[index],"d":centers[index].distance_squared_to(point)})
	nearby.sort_custom(func(a,b): return a.d < b.d)
	for item in nearby:
		if holes <= 0 or item.d > 12.0: break
		var index: int = _slot_indices[item.slot]
		if index >= 0 and index < centers.size() and _slots[index] == item.slot:
			_remove_at(index, true)
			holes -= 1
	if holes > 0:
		var radius := maxf(8.0, pow(float(holes) * 1.2, 1.0 / 3.0) * 1.6)
		_blast_jobs.append(_make_blast_job(point, holes, radius))
	_publish_visible()
	return removed

func queue_blast(world_point: Vector3, amount: int, token: String = "") -> int:
	# Reserve damage, not an invisible deletion. Logical count and GPU instances
	# advance in the same bounded batches and the game hears only real removals.
	var accepted := mini(maxi(0, amount), maxi(0, count - _reserved_blast_damage))
	if accepted == 0: return 0
	_reserved_blast_damage += accepted
	var point := to_local(world_point)
	var keys: Array[Vector3i] = []
	keys.assign(_regions.keys())
	var shells: Array[Array] = []
	for _i in range(128): shells.append([])
	_queued_blasts.append({"point":point,"remaining":accepted,"token":token,"keys":keys,"key":0,"color":Color("ffcf69"),"prepared":false,"prepare_index":0,"shells":shells,"shell":0})
	return accepted

func _advance_queued_blasts() -> void:
	if _queued_blasts.is_empty(): return
	var job: Dictionary = _queued_blasts[0]
	var deadline := Time.get_ticks_usec() + 1800
	var before_count := count
	var work := 0
	var budget := 256 if visible_count > 2000 else maxi(1, ceili(float(visible_count)*0.04))
	# Bucket coarse cells in linear, time-sliced work. Sorting the entire giant
	# cloud on each impact would itself introduce a moving/rapid-fire hitch.
	while not job.prepared and job.prepare_index < job.keys.size():
		var key: Vector3i = job.keys[job.prepare_index]
		var distance := (Vector3(key)*REGION+Vector3.ONE*REGION*.5).distance_to(job.point)
		job.shells[mini(127,int(distance/REGION))].append(key)
		job.prepare_index += 1
		if int(job.prepare_index) % 32 == 0 and Time.get_ticks_usec() >= deadline: return
	if not job.prepared:
		job.keys.clear()
		for shell: Array in job.shells: job.keys.append_array(shell)
		job.shells.clear()
		job.prepared = true
	while job.remaining > 0 and count > 0 and work < budget:
		# A physical representative carries at most two logical balloons. Odd
		# damage can consume its first unit without removing the second unit.
		var amount := mini(int(job.remaining), mini(count, _visual_weight))
		var erase_visual := _desired_visible(count) > _desired_visible(count-amount)
		if erase_visual:
			var index := -1
			while job.key < job.keys.size():
				var members: Array = _regions.get(job.keys[job.key], [])
				while not members.is_empty() and (int(members.back()) >= centers.size() or _region(centers[int(members.back())]) != job.keys[job.key]):
					members.pop_back()
				if members.is_empty():
					job.key += 1
					continue
				# Region order expands from the impact. Select its closest member
				# with a small bounded sample; stable indices are read after swaps.
				index = int(members.back())
				var best := centers[index].distance_squared_to(job.point)
				for offset in range(1,mini(12,members.size())):
					var candidate: int = members[members.size()-1-offset]
					if candidate >= centers.size() or _region(centers[candidate]) != job.keys[job.key]: continue
					var distance := centers[candidate].distance_squared_to(job.point)
					if distance < best:
						index = candidate
						best = distance
				break
			if index < 0:
				# Newly added/moved regions can outlive a reserved wave.
				job.keys.assign(_regions.keys())
				job.key = 0
				if job.keys.is_empty(): break
				continue
			job.color = colors[index]
			_remove_at(index, true)
		count -= amount
		job.remaining -= amount
		_reserved_blast_damage = maxi(0,_reserved_blast_damage-amount)
		work += 1
		if work % 8 == 0 and Time.get_ticks_usec() >= deadline: break
	var complete: bool = job.remaining == 0 or count == 0
	if complete:
		_reserved_blast_damage = maxi(0,_reserved_blast_damage-int(job.remaining))
		_queued_blasts.pop_front()
	if _grow_to >= 0: _grow_to = _desired_visible(count)
	_publish_visible()
	var actual := before_count-count
	if actual > 0 or complete:
		blast_applied.emit(to_global(job.point),job.color,actual,str(job.token),complete)

func _make_blast_job(point: Vector3, amount: int, radius: float) -> Dictionary:
	var keys: Array[Vector3i] = []
	var from := _region(point - Vector3.ONE * radius)
	var to := _region(point + Vector3.ONE * radius)
	# Only existing region keys are retained, keeping even an all-map request small.
	for key: Vector3i in _regions:
		if key.x >= from.x and key.x <= to.x and key.y >= from.y and key.y <= to.y and key.z >= from.z and key.z <= to.z:
			keys.append(key)
	var shells: Array[Array] = []
	for i in range(64): shells.append([])
	return {"point":point,"amount":amount,"radius":radius,"keys":keys,"key":0,"cursor":0,"shells":shells,"seen":{},"stage":0,"shell":0,"selected":0}

func _advance_blasts() -> void:
	if _blast_jobs.is_empty(): return
	if centers.size() <= _desired_visible(count):
		_blast_jobs.clear()
		return
	var job: Dictionary = _blast_jobs[0]
	var deadline := Time.get_ticks_usec() + 1400
	var budget := 1536
	while job.stage == 0 and job.key < job.keys.size() and budget > 0:
		var key: Vector3i = job.keys[job.key]
		var members: Array = _regions.get(key, [])
		while job.cursor < members.size() and budget > 0:
			var index: int = members[job.cursor]
			job.cursor += 1
			budget -= 1
			if index < centers.size() and _region(centers[index]) == key:
				var slot: int = _slots[index]
				var distance: float = centers[index].distance_squared_to(job.point)
				if distance <= job.radius * job.radius and not job.seen.has(slot):
					job.seen[slot] = true
					job.shells[mini(63,int(distance / (job.radius * job.radius) * 64.0))].append(slot)
			if budget % 32 == 0 and Time.get_ticks_usec() >= deadline: return
		if job.cursor >= members.size():
			job.key += 1
			job.cursor = 0
	if job.key >= job.keys.size(): job.stage = 1
	budget = 256
	while job.stage == 1 and job.amount > 0 and job.shell < 64 and budget > 0 and centers.size() > _desired_visible(count):
		var shell: Array = job.shells[job.shell]
		if shell.is_empty():
			job.shell += 1
			continue
		var slot: int = shell.pop_back()
		var index: int = _slot_indices[slot]
		budget -= 1
		if index >= 0 and index < centers.size() and _slots[index] == slot:
			_remove_at(index, true)
			job.amount -= 1
			job.selected += 1
		if budget % 16 == 0 and Time.get_ticks_usec() >= deadline: break
	if job.amount <= 0 or centers.is_empty():
		_blast_jobs.pop_front()
	elif job.shell >= 64:
		_blast_jobs[0] = _make_blast_job(job.point, job.amount, float(job.radius) * 2.0)
	_publish_visible()
	if _blast_jobs.is_empty() and _queued_blasts.is_empty() and _grow_to < 0 and visible_count <= COMPACT_LIMIT and _layout_count > COMPACT_LIMIT:
		_compact_remaining()

func warmup_detail(world_point: Vector3) -> Node3D:
	# Draw both low-count formats behind the loading cover, rather than compile
	# their first shader variants when a late-game shotgun crosses the LOD.
	var holder := Node3D.new()
	add_child(holder)
	holder.global_position = world_point
	for mesh: Mesh in [_detail_mesh, _knots.mesh]:
		var data := MultiMesh.new()
		data.transform_format = MultiMesh.TRANSFORM_3D
		data.use_colors = true
		data.use_custom_data = true
		data.mesh = mesh
		data.instance_count = 1
		data.set_instance_transform(0, Transform3D.IDENTITY)
		data.set_instance_color(0, Color.ORANGE)
		data.set_instance_custom_data(0, Color(0.5,0.5,1,0))
		var view := MultiMeshInstance3D.new()
		view.multimesh = data
		view.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		holder.add_child(view)
	return holder

func _compact_remaining() -> void:
	# A low-count remnant is one compact central bunch, never a separate old core
	# surrounded by widely scattered reserve positions.
	_clear_regrowth()
	_buckets.clear()
	_regions.clear()
	_slot_indices.fill(-1)
	_free_slots.clear()
	_free_head = 0
	_retired.clear()
	motion.reset()
	_next_slot = centers.size()
	for i in range(centers.size()):
		_slots[i] = i
		_slot_indices[i] = i
		motion.activate(i, true)
	_relayout(centers.size())
