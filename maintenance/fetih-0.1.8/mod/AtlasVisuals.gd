extends RefCounted
## Visual-only atlas resources. No territory IDs, ownership, picking or navigation changes.
## One shared 1024x576 mipmapped height field; one 640x402 coast field per atlas.

const POINTS := preload("TurkiyeMap.gd")
const FIELD_SIZE := Vector2i(640, 402)
const FIELD_ORIGIN := Vector2(-320, -264)
const CELL := 4.0
const SHORE_RANGE := 192.0
static var _terrain: ImageTexture
var shore: ImageTexture
var land: Array[PackedVector2Array] = []
var _distance := PackedFloat32Array()

static func terrain() -> ImageTexture:
	if _terrain == null:
		var noise := FastNoiseLite.new()
		noise.seed = 71429
		noise.noise_type = FastNoiseLite.TYPE_SIMPLEX_SMOOTH
		noise.frequency = 0.009
		noise.fractal_octaves = 5
		noise.fractal_gain = 0.48
		noise.domain_warp_enabled = true
		noise.domain_warp_amplitude = 25.0
		var image := noise.get_image(1024, 576)
		image.generate_mipmaps()
		_terrain = ImageTexture.create_from_image(image)
	return _terrain

func configure(atlas: Dictionary) -> void:
	land.clear()
	for region: Dictionary in atlas.get("regions", []):
		land.append(POINTS.points(region.polygon))
	for island: Array in atlas.get("islands", []):
		land.append(POINTS.points(island))
	var width := FIELD_SIZE.x
	var height := FIELD_SIZE.y
	_distance.resize(width * height)
	_distance.fill(100000.0)
	for polygon in land:
		if polygon.size() < 3:
			continue
		var ring := PackedVector2Array()
		for point in polygon:
			ring.append((point - FIELD_ORIGIN) / CELL)
		var low := height - 1
		var high := 0
		for i in ring.size():
			var a := ring[i]
			var b := ring[(i + 1) % ring.size()]
			low = mini(low, floori(a.y))
			high = maxi(high, ceili(a.y))
			# Mark edges too: even sub-cell islands must block a ship's route.
			var steps := maxi(1, ceili(a.distance_to(b) * 2.0))
			for step in steps + 1:
				var p := a.lerp(b, float(step) / steps)
				_mark_land(floori(p.x), floori(p.y))
		for y in range(maxi(0, low), mini(height - 1, high) + 1):
			var crossings: Array[float] = []
			var row := y + 0.5
			for i in ring.size():
				var a := ring[i]
				var b := ring[(i + 1) % ring.size()]
				if (a.y > row) != (b.y > row):
					crossings.append(a.x + (row - a.y) * (b.x - a.x) / (b.y - a.y))
			crossings.sort()
			for i in range(0, crossings.size() - 1, 2):
				for x in range(maxi(0, floori(crossings[i])), mini(width - 1, ceili(crossings[i + 1])) + 1):
					_mark_land(x, y)
	# Conservative chamfer distance: discount its diagonal approximation and cell error.
	for y in height:
		for x in width:
			var i := y * width + x
			if x > 0:
				_distance[i] = minf(_distance[i], _distance[i - 1] + 1.0)
			if y > 0:
				_distance[i] = minf(_distance[i], _distance[i - width] + 1.0)
				if x > 0:
					_distance[i] = minf(_distance[i], _distance[i - width - 1] + 1.414214)
				if x + 1 < width:
					_distance[i] = minf(_distance[i], _distance[i - width + 1] + 1.414214)
	for y in range(height - 1, -1, -1):
		for x in range(width - 1, -1, -1):
			var i := y * width + x
			if x + 1 < width:
				_distance[i] = minf(_distance[i], _distance[i + 1] + 1.0)
			if y + 1 < height:
				_distance[i] = minf(_distance[i], _distance[i + width] + 1.0)
				if x > 0:
					_distance[i] = minf(_distance[i], _distance[i + width - 1] + 1.414214)
				if x + 1 < width:
					_distance[i] = minf(_distance[i], _distance[i + width + 1] + 1.414214)
	var pixels := PackedByteArray()
	pixels.resize(width * height)
	for i in pixels.size():
		_distance[i] = maxf(0.0, _distance[i] * CELL * 0.92 - CELL * 2.0)
		pixels[i] = roundi(clampf(_distance[i] / SHORE_RANGE, 0.0, 1.0) * 255.0)
	shore = ImageTexture.create_from_image(Image.create_from_data(width, height, false, Image.FORMAT_R8, pixels))

func _mark_land(x: int, y: int) -> void:
	if x >= 0 and y >= 0 and x < FIELD_SIZE.x and y < FIELD_SIZE.y:
		_distance[y * FIELD_SIZE.x + x] = 0.0

func is_water(point: Vector2, clearance := 0.0) -> bool:
	var p := Vector2i(((point - FIELD_ORIGIN) / CELL).floor())
	return p.x >= 0 and p.y >= 0 and p.x < FIELD_SIZE.x and p.y < FIELD_SIZE.y \
		and not _distance.is_empty() and _distance[p.y * FIELD_SIZE.x + p.x] > clearance

func safe_berth(preferred: Vector2, clearance: float) -> Vector2:
	if is_water(preferred, clearance):
		return preferred
	for radius in range(24, 361, 24):
		for step in 32:
			var point := preferred + Vector2.from_angle(TAU * step / 32.0) * radius
			if Rect2(48, 72, 1824, 936).has_point(point) and is_water(point, clearance):
				return point
	return Vector2.INF

func route_is_water(canvas: Control, route: Curve3D, clearance: float) -> bool:
	var length := route.get_baked_length()
	var steps := maxi(1, ceili(length / 0.045))
	for step in steps + 1:
		var at := route.sample_baked(length * step / steps, true)
		var point := Vector2((at.x / canvas.BOARD_WIDTH + 0.5) * 1920.0,
			(at.z / canvas.BOARD_HEIGHT + 0.5) * 1080.0)
		if not is_water(point, clearance + 4.0):
			return false
	return true

func sea_segments(points: PackedVector2Array) -> Array[PackedVector2Array]:
	var result: Array[PackedVector2Array] = []
	for i in range(1, points.size()):
		var a := points[i - 1]
		var b := points[i]
		var steps := maxi(1, ceili(a.distance_to(b) / CELL))
		var segment := PackedVector2Array()
		for step in steps + 1:
			var point := a.lerp(b, float(step) / steps)
			if is_water(point, 6.0):
				segment.append(point)
			else:
				if segment.size() > 1:
					result.append(segment)
				segment = PackedVector2Array()
		if segment.size() > 1:
			result.append(segment)
	return result
