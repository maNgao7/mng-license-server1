extends RefCounted
## Independent, damped tether springs with short-range balloon contacts.
## Fixed baked slot arrays; no balloon allocates a physics body or timer.

const STEP := 0.05
const ELONGATION := 1.32 / 1.12
var offsets := PackedVector3Array()
var _velocities := PackedVector3Array()
var _rest := PackedVector3Array()
var _radii := PackedFloat32Array()
var _active := PackedByteArray()
var _neighbours: Array[PackedInt32Array] = []
var _accumulator := 0.0
var _large_mode := false
var _large_stretch := Vector3.ZERO

func configure(packing: PackedVector3Array, scales: PackedFloat32Array) -> void:
	var count := packing.size()
	offsets.resize(count)
	_velocities.resize(count)
	_rest.resize(count)
	_radii.resize(count)
	_active.resize(count)
	_neighbours.resize(count)
	for index in range(count):
		_rest[index] = packing[index] / Vector3(1, ELONGATION, 1)
		_radii[index] = scales[index] * 0.56
		_neighbours[index] = PackedInt32Array()
	var pairs := FileAccess.get_file_as_bytes("res://mod/art/bunch-contacts.bin").to_int32_array()
	for pair in range(0, pairs.size(), 2):
		var left := pairs[pair]
		var right := pairs[pair + 1]
		var neighbours := _neighbours[left]
		neighbours.append(right)
		_neighbours[left] = neighbours
		neighbours = _neighbours[right]
		neighbours.append(left)
		_neighbours[right] = neighbours

func activate(slot: int, enabled: bool) -> void:
	_active[slot] = 1 if enabled else 0
	# Retain the slot's settled contact position when a capped visual pool
	# replaces a popped representative. Snapping to rest would overlap neighbours.
	_velocities[slot] = Vector3.ZERO
	if enabled and _large_mode:
		offsets[slot] = _rest[slot] * _large_stretch

func advance(slots: Array[int], clock: float, delta: float) -> bool:
	_accumulator += clampf(delta, 0.0, 0.1)
	if _accumulator < STEP:
		return false
	_accumulator = fmod(_accumulator, STEP)
	if slots.size() > 6000:
		# Three positive axis expansions give every balloon a different bounded
		# displacement. Distances can only grow, so a large bunch needs no costly
		# per-pair contact projection and still cannot interpenetrate.
		_large_mode = true
		_large_stretch = Vector3(0.0015 * (1.0 + sin(clock * 0.43)), 0.0015 * (1.0 + sin(clock * 0.31 + 1.0)), 0.0015 * (1.0 + sin(clock * 0.37 + 2.0)))
		for slot in slots:
			offsets[slot] = _rest[slot] * _large_stretch
			_velocities[slot] = Vector3.ZERO
		return true
	_large_mode = false
	var previous := offsets.duplicate()
	for slot in slots:
		var phase := float((slot * 7919) % 4093) * TAU / 4093.0
		var desired := Vector3(sin(clock * 0.43 + phase) * 0.045, sin(clock * 0.31 + phase * 1.7) * 0.018, sin(clock * 0.37 + phase * 2.1) * 0.038)
		_velocities[slot] = (_velocities[slot] + (desired - offsets[slot]) * (8.0 * STEP)) * exp(-4.0 * STEP)
		offsets[slot] += _velocities[slot] * STEP
	# Contact projection keeps adjacent inflated envelopes from crossing. Every
	# correction is shared, so this also gives each balloon a little neighbour push.
	for iteration in range(5):
		for slot in slots:
			for other in _neighbours[slot]:
				if other <= slot or _active[other] == 0:
					continue
				var difference := _rest[slot] + offsets[slot] - _rest[other] - offsets[other]
				var required := _radii[slot] + _radii[other]
				var squared := difference.length_squared()
				if squared >= required * required or squared < 0.000001:
					continue
				var length := sqrt(squared)
				var correction := difference * ((required - length) * 0.505 / length)
				offsets[slot] += correction
				offsets[other] -= correction
	for slot in slots:
		_velocities[slot] = ((offsets[slot] - previous[slot]) / STEP).limit_length(0.25) * 0.72
	return true

func offset(slot: int) -> Vector3:
	return offsets[slot] * Vector3(1, ELONGATION, 1)

func reset() -> void:
	offsets.fill(Vector3.ZERO)
	_velocities.fill(Vector3.ZERO)
	_active.fill(0)
	_accumulator = 0.0
	_large_mode = false
	_large_stretch = Vector3.ZERO
