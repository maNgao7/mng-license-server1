extends SceneTree

const BASE := "D:/TikMnG/Fetih-0.1.5-Stable/project/assets/maps/"
const OUT := "D:/TikMnG/Fetih-0.1.6-Work/project/assets/maps/"
const GROUPS := [[1, 2], [3, 4], [5], [6, 7], [8, 9], [10],
	[11, 12, 16, 25, 15, 14, 13], [17], [18], [19, 20], [21], [22],
	[23, 24], [26], [27], [28, 31], [29, 30], [32, 33, 34]]
const SPLITS := [6, 8, 9, 13, 15]
var failed := false

func _initialize() -> void:
	_world()
	_turkiye()
	print("FETIH_ATLAS_BUILD_OK" if not failed else "FETIH_ATLAS_BUILD_FAILED")
	quit(1 if failed else 0)

func _read(path: String) -> Dictionary:
	return JSON.parse_string(FileAccess.get_file_as_string(path))

func _points(values: Array) -> PackedVector2Array:
	var result := PackedVector2Array()
	for p: Array in values:
		result.append(Vector2(p[0], p[1]))
	return result

func _json_points(values: PackedVector2Array) -> Array:
	var result := []
	for p in values:
		result.append([snappedf(p.x, 0.0001), snappedf(p.y, 0.0001)])
	return result

func _area(poly: PackedVector2Array) -> float:
	var total := 0.0
	for i in poly.size():
		total += poly[i].cross(poly[(i + 1) % poly.size()])
	return absf(total * 0.5)

func _center(poly: PackedVector2Array) -> Array:
	# Pick the centroid of the largest interior triangle; a concave area's
	# arithmetic vertex average can place its numbered marker in the ocean.
	var triangles := Geometry2D.triangulate_polygon(poly)
	var best := -1.0
	var center := Vector2.ZERO
	for i in range(0, triangles.size(), 3):
		var a := poly[triangles[i]]
		var b := poly[triangles[i + 1]]
		var c := poly[triangles[i + 2]]
		var area := absf((b - a).cross(c - a))
		if area > best:
			best = area
			center = (a + b + c) / 3.0
	return [snappedf(center.x, 0.001), snappedf(center.y, 0.001)]

func _nearest(a: PackedVector2Array, b: PackedVector2Array) -> PackedVector2Array:
	var best := INF
	var pair := PackedVector2Array([a[0], b[0]])
	for p in a:
		for j in b.size():
			var q := Geometry2D.get_closest_point_to_segment(p, b[j], b[(j + 1) % b.size()])
			var distance := p.distance_squared_to(q)
			if distance < best:
				best = distance
				pair = PackedVector2Array([p, q])
	for p in b:
		for j in a.size():
			var q := Geometry2D.get_closest_point_to_segment(p, a[j], a[(j + 1) % a.size()])
			var distance := p.distance_squared_to(q)
			if distance < best:
				best = distance
				pair = PackedVector2Array([q, p])
	return pair

func _corridor(a: Vector2, b: Vector2, width: float) -> PackedVector2Array:
	var forward := a.direction_to(b)
	if forward.is_zero_approx():
		forward = Vector2.RIGHT
	var side := forward.orthogonal() * width
	var start := a - forward * width * 2.0
	var finish := b + forward * width * 2.0
	return PackedVector2Array([start - side, finish - side, finish + side, start + side])

func _largest(values: Array[PackedVector2Array]) -> PackedVector2Array:
	var result := PackedVector2Array()
	for polygon in values:
		if _area(polygon) > _area(result):
			result = polygon
	return result

func _solid_polygon(values: Array[PackedVector2Array]) -> PackedVector2Array:
	var outer := _largest(values)
	# Keep enclosed water visible using a subpixel sea channel rather than
	# flattening holes into land. The game consumes one simple polygon per zone.
	for hole in values:
		if hole == outer or hole.is_empty() or not Geometry2D.is_point_in_polygon(hole[0], outer):
			continue
		var pair := _nearest(hole, outer)
		var cut := _largest(Geometry2D.merge_polygons(hole, _corridor(pair[0], pair[1], 0.08)))
		outer = _largest(Geometry2D.clip_polygons(outer, cut))
	return outer

func _union(a: PackedVector2Array, b: PackedVector2Array, width: float = 2.0) -> PackedVector2Array:
	var direct := Geometry2D.merge_polygons(a, b)
	var outer := _largest(direct)
	var disconnected := false
	for polygon in direct:
		if polygon != outer and not Geometry2D.is_point_in_polygon(polygon[0], outer):
			disconnected = true
	if not disconnected:
		return _solid_polygon(direct)
	var pair := _nearest(a, b)
	var joined := _solid_polygon(Geometry2D.merge_polygons(a, _corridor(pair[0], pair[1], width)))
	return _solid_polygon(Geometry2D.merge_polygons(joined, b))

func _shift(poly: PackedVector2Array, delta: Vector2) -> PackedVector2Array:
	return Transform2D(0.0, delta) * poly

func _world() -> void:
	var atlas := _read(BASE + "world.json")
	var old: Array = atlas.regions
	var regions := []
	var migration := []
	var index := {}
	for group: Array in GROUPS:
		var members := group.duplicate()
		members.sort_custom(func(a: int, b: int) -> bool:
			return _area(_points(old[a - 1].polygon)) > _area(_points(old[b - 1].polygon)))
		var polygon := PackedVector2Array()
		var legacy := []
		for number: int in members:
			var shape := _points(old[number - 1].polygon)
			if group == [32, 33, 34]:
				if number == 32:
					shape = _shift(shape, Vector2(-37, 41))
				elif number == 34:
					shape = _shift(shape, Vector2(-68, -48))
			polygon = shape if polygon.is_empty() else _union(polygon, shape, 10.0 if group == [32, 33, 34] else 2.0)
			legacy.append(number - 1)
		if group == [32, 33, 34]:
			polygon = _shift(polygon, Vector2(-93, -54))
		var names := PackedStringArray()
		for number: int in group:
			names.append(old[number - 1].name)
			index[number - 1] = regions.size()
		legacy.sort()
		regions.append({"name": " · ".join(names), "center": _center(polygon), "polygon": _json_points(polygon), "neighbors": [], "legacyNumbers": group})
		migration.append(legacy)
	for i in regions.size():
		var links := []
		for previous: int in migration[i]:
			for neighbor: float in old[previous].neighbors:
				var next: int = index[int(neighbor)]
				if next != i and next not in links:
					links.append(next)
		links.sort()
		regions[i].neighbors = links
	var islands := []
	for island: Array in atlas.islands:
		var center := Vector2.ZERO
		for p in _points(island):
			center += p
		center /= island.size()
		# The former Oceania decoration must not leave disconnected ghost islands.
		if center.x > 1460.0 and center.y > 550.0:
			continue
		islands.append(island)
	atlas.regions = regions
	atlas.islands = islands
	atlas.topologyVersion = 2
	atlas.legacyRegionGroups = migration
	for route: Array in atlas.seaRoutes:
		for i in route.size():
			var p := Vector2(route[i][0], route[i][1])
			if p.x > 1460.0 and p.y > 550.0:
				route[i] = [p.x - 93.0, p.y - 54.0]
	_save("world", atlas)

func _split(poly: PackedVector2Array, stroke: Dictionary) -> Array[PackedVector2Array]:
	var line := _points(stroke.points)
	var horizontal: bool = stroke.axis == "horizontal"
	var low := -5000.0
	var high := 6000.0
	if horizontal:
		line.insert(0, Vector2(low, line[0].y))
		line.append(Vector2(high, line[-1].y))
	else:
		line.insert(0, Vector2(line[0].x, low))
		line.append(Vector2(line[-1].x, high))
	var first := line.duplicate()
	var second := line.duplicate()
	second.reverse()
	if horizontal:
		first.append(Vector2(high, high)); first.append(Vector2(low, high))
		second.append(Vector2(low, low)); second.append(Vector2(high, low))
	else:
		first.append(Vector2(low, high)); first.append(Vector2(low, low))
		second.append(Vector2(high, low)); second.append(Vector2(high, high))
	var a := Geometry2D.intersect_polygons(poly, first)
	var b := Geometry2D.intersect_polygons(poly, second)
	if a.is_empty() or b.is_empty():
		failed = true
		push_error("Split stroke does not cross source region")
		return [poly]
	# A connected province can yield tiny coastal slivers on a long curved cut.
	# Attach only those slivers back to their own half, never to another province.
	var halves: Array[PackedVector2Array] = []
	for pieces: Array[PackedVector2Array] in [a, b]:
		var merged := _largest(pieces)
		for part in pieces:
			if part != merged and not Geometry2D.is_point_in_polygon(part[0], merged):
				merged = _union(merged, part, 0.04)
		halves.append(merged)
	return halves

func _turkiye() -> void:
	var atlas := _read(BASE + "turkiye.json")
	var strokes := _read("D:/TikMnG/Fetih-0.1.6-Work/tools/turkiye-split-strokes.json")
	var old: Array = atlas.regions
	var regions: Array = old.duplicate(true)
	var migration := []
	for i in old.size():
		migration.append([i])
	for number: int in SPLITS:
		var original := _points(old[number - 1].polygon)
		var halves := _split(original, strokes[str(number)])
		if halves.size() != 2:
			continue
		var sum_area := _area(halves[0]) + _area(halves[1])
		if absf(sum_area - _area(original)) > _area(original) * 0.0005:
			failed = true
			push_error("Split changed source area: %s" % number)
		regions[number - 1].polygon = _json_points(halves[0])
		regions[number - 1].center = _center(halves[0])
		regions[number - 1].name += " · Batı" if strokes[str(number)].axis == "vertical" else " · Güney"
		regions[number - 1].legacyNumbers = [number]
		regions.append({"name": old[number - 1].name + (" · Doğu" if strokes[str(number)].axis == "vertical" else " · Kuzey"), "center": _center(halves[1]), "polygon": _json_points(halves[1]), "neighbors": [], "legacyNumbers": [number]})
		migration.append([number - 1])
	for i in regions.size():
		regions[i].neighbors = []
		for j in regions.size():
			if i == j:
				continue
			var a := _points(regions[i].polygon)
			var b := _points(regions[j].polygon)
			var touching := false
			# Split neighbors share an actual boundary. Historic sea links are
			# restored once below to the nearest pair of child provinces.
			var legacy_a: int = migration[i][0]
			var legacy_b: int = migration[j][0]
			if legacy_a == legacy_b or legacy_b in old[legacy_a].neighbors:
				var pair := _nearest(a, b)
				touching = pair[0].distance_to(pair[1]) < 1.0
			if touching:
				regions[i].neighbors.append(j)
	for previous in old.size():
		for neighbor_value in old[previous].neighbors:
			var neighbor := int(neighbor_value)
			if neighbor <= previous:
				continue
			var linked := false
			var nearest := INF
			var best := Vector2i(-1, -1)
			for i in regions.size():
				if migration[i][0] != previous:
					continue
				for j in regions.size():
					if migration[j][0] != neighbor:
						continue
					linked = linked or j in regions[i].neighbors
					var pair := _nearest(_points(regions[i].polygon), _points(regions[j].polygon))
					var distance := pair[0].distance_squared_to(pair[1])
					if distance < nearest:
						nearest = distance
						best = Vector2i(i, j)
			if not linked and best.x >= 0:
				regions[best.x].neighbors.append(best.y)
				regions[best.y].neighbors.append(best.x)
	for region: Dictionary in regions:
		region.neighbors.sort()
	atlas.regions = regions
	atlas.topologyVersion = 2
	atlas.legacyRegionGroups = migration
	_save("turkiye", atlas)

func _save(name: String, atlas: Dictionary) -> void:
	for region: Dictionary in atlas.regions:
		if Geometry2D.triangulate_polygon(_points(region.polygon)).is_empty():
			failed = true
			push_error("Untriangulable region: " + region.name)
		if not Geometry2D.is_point_in_polygon(Vector2(region.center[0], region.center[1]), _points(region.polygon)):
			failed = true
			push_error("Marker outside territory: " + region.name)
	if failed:
		return
	var file := FileAccess.open(OUT + name + ".json", FileAccess.WRITE)
	file.store_string(JSON.stringify(atlas) + "\n")
	print("ATLAS: %s regions=%d" % [name, atlas.regions.size()])
