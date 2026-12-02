extends Node3D
## Original, mesh-built suburb. Call build() explicitly; no scene lifecycle hooks.
## Only FlyingHouse and its descendants move. The garden belongs to GroundedWorld.

const HOUSE_ORIGIN := Vector3(0.0, 0.0, -8.0)
const PLAYER_SPAWN := Vector3(0.0, 1.3, 18.0)
const MOUNTAIN_SHADER := preload("res://mod/art/mountain_terrain.gdshader")
const TUNNEL_X := 144.0
const TUNNEL_Z := 16.5
const TUNNEL_HALF_WIDTH := 4.9
const TUNNEL_SPRING := 3.0
const DISTANT_HAZE := Color("c0dbe5")
enum Style { BUNGALOW, CAPE, FOURSQUARE }

var _materials: Dictionary[String, StandardMaterial3D] = {}
var _meshes: Dictionary[String, Mesh] = {}
var _batches: Dictionary = {}
var _result: Dictionary = {}
var _world: Node3D
var _obstacles: StaticBody3D
# Author each residence in its own coordinates. Bake its visuals into a street
# batch while retaining the individual, stationary collision bodies.
var _street_batch: Node3D
var _lot: Node3D
var _front_door_hinge: Node3D


class DoorHingeGeometry extends Node3D:
	# Main rotates the documented door-centre handle. Keep the visible leaf's
	# left edge fixed without changing that public handle or any collision.
	const EDGE := Vector3(-0.64, 0.0, 0.0)
	var leaf: Node3D

	func _init() -> void:
		set_notify_local_transform(true)

	func _notification(what: int) -> void:
		if what == NOTIFICATION_LOCAL_TRANSFORM_CHANGED and is_instance_valid(leaf):
			leaf.position = basis.inverse() * EDGE - EDGE


func build() -> Dictionary:
	# Safe to call twice: never double the scenery, lights, or collision bodies.
	if not _result.is_empty():
		return _result
	_make_palette()
	_make_primitives()
	_world = Node3D.new()
	_world.name = "GroundedWorld"
	add_child(_world)
	_obstacles = StaticBody3D.new()
	_obstacles.name = "GroundAndGardenCollision"
	_world.add_child(_obstacles)
	_make_daylight()
	_make_street()
	_make_garden()
	_make_neighbors()
	_make_landscaping()
	var house: Node3D = _make_hero_house()
	var anchor := Node3D.new()
	anchor.name = "BalloonAnchor"
	anchor.position = Vector3(0.0, 10.0, 0.0)
	house.add_child(anchor)
	_flush_batches()
	_result = {
		"house": house,
		"balloon_anchor": anchor,
		"spawn_position": PLAYER_SPAWN,
		"house_ground_y": 0.0,
		"door_hinge": _front_door_hinge,
		"home_wait_position": Vector3(3.0, 0.1, 0.2),
		"home_door_position": Vector3(1.1, 0.58, -4.5),
	}
	return _result


func _make_palette() -> void:
	var colors: Dictionary[String, String] = {
		"ivory": "fff3db", "white": "fffaf0", "stone": "d1c5ab",
		"mint": "72bca5", "mint_seam": "569d89", "apricot": "edb45f",
		"apricot_seam": "ce984d", "rose": "e8a18c", "rose_seam": "cd8776",
		"roof": "426273", "roof_edge": "314e60", "porch_roof": "679b95",
		"door": "d76c54", "shutter": "5b97a5", "glass": "315f77",
		"glass_light": "8fbec7", "glass_glint": "c6e0dc", "recess": "334e5b",
		"brass": "ddb56d", "foundation": "b1aaa0", "underside": "757779",
		"grass": "649850", "grass_light": "70a25b", "verge": "7da75e",
		"sidewalk": "dfdbcc", "joint": "c2c0b6", "path": "eee0c5",
		"road": "717e88", "road_edge": "869198", "paint": "f2e4b1",
		"soil": "766046", "trunk": "876448", "leaf": "56894f",
		"leaf_light": "83ad59", "leaf_dark": "386c50", "hedge": "608f52",
		"flower_coral": "ed8872", "flower_yellow": "f1cc68",
		"flower_lilac": "b4a6ca", "sage": "b4c3a7", "blue": "b1cbd3",
		"butter": "e6d9ad", "lilac": "c7bed1", "neighbor_roof": "7e8589",
		"mail": "9aaebb", "rubber": "465663", "metal": "637f85", "cloud": "fff9ee",
		"cedar": "ae7653", "timber": "795641", "brick": "a6634f", "slate": "506674",
		"claret": "924f50", "spruce": "486d63", "denim": "668fa9", "linen": "e4d2ac",
		"terra": "cf9072", "pewter": "8c9b9e", "ochre": "c29a59", "skin": "b98262",
		"skin_light": "ddb38e", "hair": "53443e",
	}
	for key: String in colors:
		var material := StandardMaterial3D.new()
		material.resource_name = "Suburb_" + key
		# Deeper pigment midtones retain the pastel hue under the bright sky fill.
		material.albedo_color = Color.html(colors[key]).srgb_to_linear()
		material.roughness = 0.86
		material.metallic_specular = 0.25
		_materials[key] = material
	_materials["glass"].roughness = 0.27
	_materials["glass_light"].roughness = 0.32
	_materials["glass"].metallic_specular = 0.65
	_materials["glass_light"].metallic_specular = 0.55
	_materials["brass"].metallic = 0.45
	_materials["brass"].roughness = 0.28
	_materials["cloud"].shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	# Small, shared, mipmapped pigment textures. World projection keeps a consistent
	# scale across the existing instanced lawns, tree crowns, timber and masonry.
	# These change surfaces only; no terrain displacement or additional collision.
	var foliage := _pigment_texture(3197, 0.21)
	var grain := _pigment_texture(8411, 0.10)
	var mineral := _pigment_texture(5077, 0.15)
	for key: String in ["grass", "grass_light", "verge", "leaf", "leaf_light", "leaf_dark", "hedge"]:
		_surface_pigment(key, foliage, 1.8 if key.begins_with("grass") or key == "verge" else 3.2)
		_materials[key].roughness = 0.91
		_materials[key].metallic_specular = 0.18
	for key: String in ["apricot", "mint", "rose", "door", "shutter", "porch_roof"]:
		_surface_pigment(key, grain, 2.0)
		_materials[key].roughness = 0.48
		_materials[key].metallic_specular = 0.38
	for key: String in ["cedar", "timber", "trunk"]:
		_surface_pigment(key, grain, 2.5)
		_materials[key].uv1_scale = Vector3(3.0, 0.6, 3.0)
	for key: String in ["stone", "sidewalk", "foundation", "path", "road", "roof", "slate", "soil"]:
		_surface_pigment(key, mineral, 3.0)
	for key: String in ["ivory", "white"]:
		_materials[key].roughness = 0.5
		_materials[key].metallic_specular = 0.35


func _pigment_texture(seed_value: int, depth: float) -> NoiseTexture2D:
	var noise := FastNoiseLite.new()
	noise.seed = seed_value
	noise.noise_type = FastNoiseLite.TYPE_SIMPLEX_SMOOTH
	noise.frequency = 0.055
	noise.fractal_octaves = 3
	var gradient := Gradient.new()
	gradient.set_color(0, Color(1.0 - depth, 1.0 - depth, 1.0 - depth))
	gradient.set_color(1, Color.WHITE)
	var texture := NoiseTexture2D.new()
	texture.width = 128
	texture.height = 128
	texture.seamless = true
	texture.noise = noise
	texture.color_ramp = gradient
	texture.generate_mipmaps = true
	return texture


func _surface_pigment(key: String, texture: Texture2D, frequency: float) -> void:
	var material: StandardMaterial3D = _materials[key]
	material.albedo_texture = texture
	material.uv1_triplanar = true
	material.uv1_world_triplanar = true
	material.uv1_scale = Vector3.ONE * frequency
	material.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS


func _make_primitives() -> void:
	var cube := BoxMesh.new()
	cube.size = Vector3.ONE
	_meshes["box"] = cube
	var sphere := SphereMesh.new()
	sphere.radius = 1.0
	sphere.height = 2.0
	sphere.radial_segments = 20
	sphere.rings = 10
	_meshes["orb"] = sphere
	var cylinder := CylinderMesh.new()
	cylinder.top_radius = 0.5
	cylinder.bottom_radius = 0.5
	cylinder.height = 1.0
	cylinder.radial_segments = 20
	_meshes["cylinder"] = cylinder
	var tool := SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	# A solid pointed picket, reused for every fence and porch baluster.
	var outline := PackedVector2Array([
		Vector2(-0.5, 0.0), Vector2(0.5, 0.0), Vector2(0.5, 0.82),
		Vector2(0.0, 1.0), Vector2(-0.5, 0.82),
	])
	for index: int in range(1, outline.size() - 1):
		_triangle(tool, Vector3(outline[0].x, outline[0].y, 0.5),
			Vector3(outline[index].x, outline[index].y, 0.5),
			Vector3(outline[index + 1].x, outline[index + 1].y, 0.5), Vector3.BACK)
		_triangle(tool, Vector3(outline[0].x, outline[0].y, -0.5),
			Vector3(outline[index].x, outline[index].y, -0.5),
			Vector3(outline[index + 1].x, outline[index + 1].y, -0.5), Vector3.FORWARD)
	for index: int in range(outline.size()):
		var a: Vector2 = outline[index]
		var b: Vector2 = outline[(index + 1) % outline.size()]
		var normal := Vector3(b.y - a.y, a.x - b.x, 0.0).normalized()
		_quad(tool, Vector3(a.x, a.y, -0.5), Vector3(b.x, b.y, -0.5),
			Vector3(b.x, b.y, 0.5), Vector3(a.x, a.y, 0.5), normal)
	_meshes["picket"] = tool.commit()
	tool = SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	for z: float in [-0.5, 0.5]:
		_triangle(tool, Vector3(-0.5, 0, z), Vector3(0.5, 0, z), Vector3(0, 1, z), Vector3(0, 0, signf(z)))
	_meshes["gable_ends"] = tool.commit()
	# Unit hipped roof with a short, horizontal ridge. Slopes meet at shared corners.
	tool = SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	for side: float in [-1.0, 1.0]:
		var a := Vector3(-0.5, 0, side * 0.5)
		var b := Vector3(0.5, 0, side * 0.5)
		var c := Vector3(0.26, 1, 0)
		var d := Vector3(-0.26, 1, 0)
		_quad(tool, a, b, c, d, Vector3(0, 0.5, side).normalized())
		_triangle(tool, Vector3(side * 0.5, 0, -0.5), Vector3(side * 0.5, 0, 0.5),
			Vector3(side * 0.26, 1, 0), Vector3(side, 0.24, 0).normalized())
	_meshes["hip"] = tool.commit()
	_meshes["bay"] = _profile_mesh(PackedVector2Array([
		Vector2(-0.5, 0), Vector2(0.5, 0), Vector2(0.3, 1), Vector2(-0.3, 1)
	]), Vector2.ONE)
	_meshes["taper"] = _profile_mesh(PackedVector2Array([
		Vector2(-0.5, -0.5), Vector2(0.5, -0.5), Vector2(0.5, 0.5), Vector2(-0.5, 0.5)
	]), Vector2(0.72, 0.72))


func _profile_mesh(outline: PackedVector2Array, top_scale: Vector2) -> Mesh:
	var tool := SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	var bottom := PackedVector3Array()
	var top := PackedVector3Array()
	for point: Vector2 in outline:
		bottom.append(Vector3(point.x, 0, point.y))
		top.append(Vector3(point.x * top_scale.x, 1, point.y * top_scale.y))
	for i: int in range(outline.size()):
		var j := (i + 1) % outline.size()
		var outward := (top[i] - bottom[i]).cross(bottom[j] - bottom[i]).normalized()
		_quad(tool, bottom[i], top[i], top[j], bottom[j], outward)
	for i: int in range(1, outline.size() - 1):
		_triangle(tool, top[0], top[i], top[i + 1], Vector3.UP)
		_triangle(tool, bottom[0], bottom[i], bottom[i + 1], Vector3.DOWN)
	return tool.commit()


func _make_daylight() -> void:
	var sky_material := ProceduralSkyMaterial.new()
	sky_material.sky_top_color = Color("388fce")
	sky_material.sky_horizon_color = DISTANT_HAZE
	# Below the horizon, match the fully fogged ground rather than a green void.
	sky_material.ground_bottom_color = DISTANT_HAZE
	sky_material.ground_horizon_color = DISTANT_HAZE
	sky_material.sky_curve = 0.35
	sky_material.sun_angle_max = 6.0
	var sky := Sky.new()
	sky.sky_material = sky_material
	var environment := Environment.new()
	environment.background_mode = Environment.BG_SKY
	environment.sky = sky
	# Explicit color fill avoids the bright horizon washing out grass and siding.
	environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	environment.ambient_light_color = Color("bed4e3")
	environment.ambient_light_sky_contribution = 0.0
	environment.ambient_light_energy = 0.54
	environment.tonemap_mode = Environment.TONE_MAPPER_ACES
	environment.tonemap_exposure = 1.0
	environment.tonemap_white = 6.0
	environment.ssao_enabled = true
	environment.ssao_radius = 1.4
	environment.ssao_intensity = 1.2
	environment.fog_enabled = true
	environment.fog_light_color = DISTANT_HAZE
	# Keep the neighborhood clear; bury distant clipping before either the
	# 1400 m player or 2000 m overview far plane, including high look-down views.
	environment.fog_mode = Environment.FOG_MODE_DEPTH
	environment.fog_depth_begin = 240.0
	environment.fog_depth_end = 1100.0
	environment.fog_depth_curve = 1.35
	environment.fog_density = 1.0
	# Default 1.0 replaces the entire sky with a flat fog color in Compatibility.
	environment.fog_sky_affect = 0.0
	var world_environment := WorldEnvironment.new()
	world_environment.name = "SuburbanDaylight"
	world_environment.environment = environment
	_world.add_child(world_environment)
	var sun := DirectionalLight3D.new()
	sun.name = "LateMorningSun"
	sun.rotation_degrees = Vector3(-39.0, -32.0, 0.0)
	sun.light_color = Color("ffebcd")
	sun.light_energy = 1.12
	sun.light_angular_distance = 1.1
	sun.shadow_enabled = true
	sun.directional_shadow_max_distance = 110.0
	sun.directional_shadow_blend_splits = true
	sun.shadow_bias = 0.035
	sun.shadow_normal_bias = 0.7
	_world.add_child(sun)
	_make_clouds()


func _make_clouds() -> void:
	# Low-cost, non-shadowing cloud silhouettes, outside the balloon aiming space.
	var clouds := Node3D.new()
	clouds.name = "DistantClouds"
	_world.add_child(clouds)
	var positions: Array[Vector4] = [
		Vector4(-112.0, 43.0, -95.0, 1.1), Vector4(-72.0, 51.0, -135.0, 1.2),
		Vector4(-28.0, 39.0, -105.0, 0.85), Vector4(24.0, 54.0, -145.0, 1.15),
		Vector4(83.0, 45.0, -115.0, 1.25), Vector4(-110.0, 47.0, 30.0, 1.0),
		Vector4(115.0, 49.0, 5.0, 1.1), Vector4(10.0, 51.0, 128.0, 1.35),
	]
	for cloud: Vector4 in positions:
		var at := Vector3(cloud.x, cloud.y, cloud.z)
		var size: float = cloud.w
		_orb(clouds, at, Vector3(10.0, 2.2, 4.3) * size, "cloud")
		_orb(clouds, at + Vector3(-4.0, 1.3, 0.0) * size, Vector3(4.8, 3.1, 3.8) * size, "cloud")
		_orb(clouds, at + Vector3(1.8, 2.8, 0.0) * size, Vector3(4.8, 4.2, 3.8) * size, "cloud")
		_orb(clouds, at + Vector3(6.8, 0.7, 0.2) * size, Vector3(3.8, 2.5, 3.3) * size, "cloud")


func _make_distant_landscape() -> void:
	# One opaque, stationary draw replaces the finite 1000 m visual slab. The
	# original playable floor and all residence/tunnel geometry stay untouched.
	# Shared wrapped vertices close the low hills in every viewing direction.
	const SEGMENTS := 128
	const RADII := [90.0, 130.0, 210.0, 320.0, 380.0, 460.0, 540.0,
		640.0, 760.0, 900.0, 1100.0, 1500.0, 2400.0, 6000.0, 12000.0]
	var landscape := Node3D.new()
	landscape.name = "DistantLandscape"
	landscape.position = Vector3(0.0, -0.065, -10.0)
	_world.add_child(landscape)
	var noise := FastNoiseLite.new()
	noise.seed = 51387
	noise.noise_type = FastNoiseLite.TYPE_SIMPLEX_SMOOTH
	noise.frequency = 0.006
	noise.fractal_octaves = 2
	var grass: Color = _materials["grass"].albedo_color
	var sage := Color("829878").srgb_to_linear()
	var tool := SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	tool.set_color(grass)
	tool.add_vertex(Vector3.ZERO)
	for radius: float in RADII:
		for column: int in range(SEGMENTS):
			var angle := TAU * column / SEGMENTS
			var at := Vector2(cos(angle), sin(angle)) * radius
			var broad := noise.get_noise_2dv(at)
			var shoulder := noise.get_noise_2dv(at * 0.43 + Vector2(170, -390))
			var near_hill := exp(-pow((radius - 540.0) / 145.0, 2.0)) * (30.0 + broad * 22.0)
			var far_hill := exp(-pow((radius - 900.0) / 210.0, 2.0)) * (42.0 + shoulder * 28.0)
			var height := (near_hill + far_hill) * smoothstep(320.0, 430.0, radius)
			var pigment := grass.lerp(sage, smoothstep(210.0, 1000.0, radius))
			pigment = pigment.lerp(pigment * (0.91 + broad * 0.10), smoothstep(90.0, 430.0, radius))
			pigment.a = 1.0
			tool.set_color(pigment)
			tool.add_vertex(Vector3(at.x, height, at.y))
	for column: int in range(SEGMENTS):
		var next := (column + 1) % SEGMENTS
		for index: int in [0, 1 + column, 1 + next]:
			tool.add_index(index)
	for row: int in range(RADII.size() - 1):
		for column: int in range(SEGMENTS):
			var next := (column + 1) % SEGMENTS
			var a := 1 + row * SEGMENTS + column
			var b := 1 + row * SEGMENTS + next
			var c := 1 + (row + 1) * SEGMENTS + next
			var d := 1 + (row + 1) * SEGMENTS + column
			for index: int in [a, d, b, b, d, c]:
				tool.add_index(index)
	tool.generate_normals()
	var material := StandardMaterial3D.new()
	material.resource_name = "DistantGroundAndLowHills"
	material.vertex_color_use_as_albedo = true
	material.roughness = 1.0
	material.metallic_specular = 0.0
	var ground := MeshInstance3D.new()
	ground.name = "ContinuousGroundAndHills"
	ground.mesh = tool.commit()
	ground.material_override = material
	ground.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	landscape.add_child(ground)


func _make_street() -> void:
	_make_distant_landscape()
	_box(_world, Vector3(0.0, -0.5, -10.0), Vector3(180.0, 1.0, 160.0), "grass")
	_collision_box(_obstacles, Vector3(0.0, -0.5, -10.0), Vector3(180.0, 1.0, 160.0))
	_box(_world, Vector3(0.0, 0.006, 16.5), Vector3(180.0, 0.012, 10.0), "road")
	for z: float in [11.55, 21.45]:
		_box(_world, Vector3(0.0, 0.014, z), Vector3(180.0, 0.016, 0.22), "road_edge")
	for index: int in range(-12, 13):
		if absi(index) != 9:
			_box(_world, Vector3(index * 7.0, 0.018, 16.5), Vector3(2.8, 0.012, 0.12), "paint")
	# The central path is flush with the street, so no curb can trap the FPS capsule.
	for side: float in [-1.0, 1.0]:
		for span: Vector2 in [Vector2(1.6, 58.8), Vector2(65.2, 90.0)]:
			var center := side * (span.x + span.y) * 0.5
			var length := span.y - span.x
			_box(_world, Vector3(center, 0.045, 9.55), Vector3(length, 0.09, 3.8), "sidewalk")
			_box(_world, Vector3(center, 0.09, 11.4), Vector3(length, 0.18, 0.19), "ivory")
		_collision_box(_obstacles, Vector3(side * 45.8, 0.045, 9.55), Vector3(88.4, 0.09, 3.8))
	for span: Vector2 in [Vector2(-90, -65.2), Vector2(-58.8, 58.8), Vector2(65.2, 90)]:
		var center := (span.x + span.y) * 0.5
		_box(_world, Vector3(center, 0.045, 23.45), Vector3(span.y - span.x, 0.09, 3.8), "sidewalk")
		_box(_world, Vector3(center, 0.09, 21.6), Vector3(span.y - span.x, 0.18, 0.19), "ivory")
	_collision_box(_obstacles, Vector3(0.0, 0.045, 23.45), Vector3(180.0, 0.09, 3.8))
	for index: int in range(-30, 31):
		var x: float = index * 3.0
		for z: float in [9.55, 23.45]:
			if absf(absf(x) - 62.0) > 3.2 and (absf(x) > 1.7 or z > 20.0):
				_box(_world, Vector3(x, 0.092, z), Vector3(0.018, 0.005, 3.55), "joint")
	for side: float in [-1.0, 1.0]:
		_box(_world, Vector3(side * 8.5, 0.009, 6.4), Vector3(13.0, 0.018, 2.4), "verge")
	for x: float in [-41.0, -17.5, 18.5, 42.0]:
		_street_lamp(Vector3(x, 0.0, 7.1))
	for x: float in [-24.0, 28.0]:
		_box(_world, Vector3(x, 0.022, 11.9), Vector3(1.0, 0.025, 0.36), "metal")
		for index: int in range(6):
			_box(_world, Vector3(x - 0.4 + index * 0.16, 0.037, 11.9),
				Vector3(0.035, 0.012, 0.29), "recess")
	# A broad perimeter, beyond the neighborhood, keeps the playable floor finite.
	for x: float in [-89.5, 89.5]:
		_collision_box(_obstacles, Vector3(x, 2.0, -10.0), Vector3(1.0, 4.0, 160.0))
	for z: float in [-89.5, 69.5]:
		_collision_box(_obstacles, Vector3(0.0, 2.0, z), Vector3(180.0, 4.0, 1.0))
	# Two connected residential streets, with sidewalk breaks at each junction.
	for z: float in [-33.0, -63.0]:
		_box(_world, Vector3(0, 0.008, z), Vector3(180, 0.016, 6.4), "road")
		for side: float in [-1.0, 1.0]:
			for span: Vector2 in [Vector2(-90, -65.2), Vector2(-58.8, 58.8), Vector2(65.2, 90)]:
				_box(_world, Vector3((span.x + span.y) * 0.5, 0.03, z + side * 4),
					Vector3(span.y - span.x, 0.06, 1.55), "sidewalk")
	for x: float in [-62.0, 62.0]:
		for span: Vector2 in [Vector2(-81, -66.2), Vector2(-59.8, -36.2), Vector2(-29.8, 11.5), Vector2(21.5, 50)]:
			var center := (span.x + span.y) * 0.5
			_box(_world, Vector3(x, 0.008, center), Vector3(6.4, 0.016, span.y - span.x), "road")
			for side: float in [-1.0, 1.0]:
				_box(_world, Vector3(x + side * 3.94, 0.024, center), Vector3(1.48, 0.048, span.y - span.x), "sidewalk")
		for z: float in [-81.0, 50.0]:
			_cylinder(_world, Vector3(x, 0.012, z), Vector3(14, 0.024, 14), "road")


func _make_garden() -> void:
	for index: int in range(8):
		if index % 2 == 0:
			_box(_world, Vector3(-10.5 + index * 3.0, 0.006, -10.0),
				Vector3(3.0, 0.012, 29.5), "grass_light")
	_box(_world, Vector3(0.0, 0.015, 4.55), Vector3(2.9, 0.03, 14.0), "path")
	for z: float in [-1.3, 0.7, 2.7, 4.7, 6.7, 8.7, 10.7]:
		_box(_world, Vector3(0.0, 0.032, z), Vector3(2.83, 0.004, 0.022), "stone")
	_fence(Vector3(-12.0, 0.0, 5.0), Vector3(-1.8, 0.0, 5.0))
	_fence(Vector3(1.8, 0.0, 5.0), Vector3(12.0, 0.0, 5.0))
	_fence(Vector3(-12.0, 0.0, -25.0), Vector3(-12.0, 0.0, 5.0))
	_fence(Vector3(12.0, 0.0, -25.0), Vector3(12.0, 0.0, 5.0))
	_fence(Vector3(-12.0, 0.0, -25.0), Vector3(12.0, 0.0, -25.0))
	for side: float in [-1.0, 1.0]:
		_flower_bed(Vector3(side * 7.4, 0.0, 1.0), 4.6, "flower_coral")
		_flower_bed(Vector3(side * 7.8, 0.0, -13.0), 3.0, "flower_lilac")
		for index: int in range(4):
			_hedge(Vector3(side * 10.8, 0.0, -4.0 - index * 3.3), Vector3(1.5, 1.05, 2.7))
	_mailbox(Vector3(3.7, 0.0, 6.7), "door", true)
	# Two low stone gate finials frame the open entrance without crossing it.
	for x: float in [-1.8, 1.8]:
		_box(_world, Vector3(x, 0.13, 5.0), Vector3(0.5, 0.26, 0.5), "stone")
		_orb(_world, Vector3(x, 1.42, 5.0), Vector3.ONE * 0.16, "ivory")
	# A gravel footprint and pier pads become visible as the house leaves the lot.
	_box(_world, HOUSE_ORIGIN + Vector3(0, 0.013, -0.2), Vector3(8.5, 0.026, 8.2), "stone")
	for x: float in [-3.65, 3.65]:
		for z: float in [-3.65, -0.25, 3.25]:
			_box(_world, HOUSE_ORIGIN + Vector3(x, 0.045, z), Vector3(0.65, 0.09, 0.72), "foundation")
	_vegetable_plot(_world, Vector3(-5.8, 0.0, -20.8))
	_picnic_table(_world, Vector3(7.1, 0, -9.8))


func _make_hero_house() -> Node3D:
	var house := Node3D.new()
	house.name = "FlyingHouse"
	house.position = HOUSE_ORIGIN
	add_child(house)
	# Only the closed shell collides. The low porch is decorative: a moving porch
	# floor would impart platform velocity and carry the FPS player on takeoff.
	var solid := StaticBody3D.new()
	solid.name = "ClosedHouseCollision"
	house.add_child(solid)
	_collision_box(solid, Vector3(0.0, 3.74, -0.5), Vector3(8.4, 6.62, 7.4))
	_collision_box(solid, Vector3(-2.1, 3.74, 3.65), Vector3(3.9, 6.62, 1.0))
	_box(house, Vector3(0.0, 0.28, -0.2), Vector3(8.65, 0.56, 8.35), "foundation")
	_box(house, Vector3(0.0, 0.12, -0.2), Vector3(8.7, 0.22, 8.4), "underside")
	for x: float in [-3.6, -1.8, 0.0, 1.8, 3.6]:
		_box(house, Vector3(x, 0.045, -0.2), Vector3(0.18, 0.18, 8.2), "timber")
	for z: float in [-4.27, -1.6, 1.4, 3.87]:
		_box(house, Vector3(0, -0.035, z), Vector3(8.5, 0.16, 0.21), "cedar")
	# Visual openings only: ClosedHouseCollision above remains the same shell.
	_front_aperture_shell(house, 0.53, 3.53, 0.46, 1.74, 0.615, 3.045, "apricot")
	_front_aperture_shell(house, 3.53, 7.05, 1.20, 2.90, 4.465, 6.295, "mint")
	_box(house, Vector3(-2.1, 2.03, 3.65), Vector3(3.9, 3.0, 1.0), "apricot")
	_box(house, Vector3(-2.1, 5.29, 3.65), Vector3(3.9, 3.52, 1.0), "rose")
	for y: float in [0.6, 3.52, 6.99]:
		_box(house, Vector3(0.0, y, -0.5), Vector3(8.55, 0.15, 7.55), "ivory")
		_box(house, Vector3(-2.1, y, 3.7), Vector3(4.06, 0.15, 1.05), "ivory")
	for index: int in range(11):
		var y: float = 0.84 + index * 0.24
		if y > 0.615 and y < 3.045:
			_aperture_siding_seam(house, y, 0.46, 1.74, "apricot_seam")
		else:
			_box(house, Vector3(0.0, y, 3.212), Vector3(8.33, 0.018, 0.025), "apricot_seam")
		_box(house, Vector3(-2.1, y, 4.162), Vector3(3.82, 0.018, 0.025), "apricot_seam")
	for index: int in range(13):
		var y: float = 3.78 + index * 0.24
		if y > 4.465 and y < 6.295:
			_aperture_siding_seam(house, y, 1.20, 2.90, "mint_seam")
		else:
			_box(house, Vector3(0.0, y, 3.212), Vector3(8.33, 0.018, 0.025), "mint_seam")
		_box(house, Vector3(-2.1, y, 4.162), Vector3(3.82, 0.018, 0.025), "rose_seam")
		for x: float in [-4.212, 4.212]:
			_box(house, Vector3(x, y, -0.5), Vector3(0.025, 0.018, 7.32), "mint_seam")
	for x: float in [-4.17, 4.17]:
		for z: float in [-4.17, 3.17]:
			_box(house, Vector3(x, 3.8, z), Vector3(0.17, 6.4, 0.17), "ivory")
	for x: float in [-4.02, -0.18]:
		_box(house, Vector3(x, 5.26, 4.18), Vector3(0.16, 3.4, 0.16), "ivory")
	_gable(house, Vector3(0.0, 7.05, -0.5), 8.65, 7.8, 2.65, "mint", "roof")
	_gable(house, Vector3(-2.1, 7.05, 2.7), 4.05, 3.1, 2.28, "rose", "roof")
	_round_window(house, Vector3(-2.1, 8.03, 4.29))
	_window(house, Vector3(-2.96, 5.38, 4.19), 1.16, 1.75, "shutter")
	_window(house, Vector3(-1.24, 5.38, 4.19), 1.16, 1.75, "shutter")
	_open_spouse_window(house)
	_window(house, Vector3(-2.1, 2.07, 4.19), 2.28, 1.6, "shutter", 0.0, false)
	_window(house, Vector3(3.03, 2.08, 3.25), 1.03, 1.53, "shutter", 0.0, false)
	for side: float in [-1.0, 1.0]:
		for z: float in [-2.5, 1.1]:
			for y: float in [2.05, 5.35]:
				if side > 0 and y < 3 and z > 0:
					_bay_window(house, Vector3(4.2, 2.05, z), PI / 2.0, "apricot")
				else:
					_window(house, Vector3(side * 4.24, y, z), 1.3, 1.65, "shutter", side * PI / 2.0)
	_window(house, Vector3(-2.2, 5.35, -4.25), 1.5, 1.7, "shutter", PI)
	_window(house, Vector3(2.2, 5.35, -4.25), 1.5, 1.7, "door", PI)
	_make_porch(house)
	# The east roof and bay are in profile from the overview camera.
	_dormer(house, Vector3(2.5, 7.65, 0.35), PI / 2.0, "apricot", "roof")
	_window_box(house, Vector3(2.05, 4.25, 3.45), "flower_coral")
	for x: float in [-3.6, -3.25, -2.9, -2.55, -2.2, -1.85, -1.5, -1.15, -0.8]:
		var height := (1.0 - absf(x + 2.1) / 2.02) * 2.0
		if absf(x + 2.1) > 0.55:
			_box(house, Vector3(x, 7.08 + height * 0.5, 4.26), Vector3(0.06, height, 0.06), "rose_seam")
	_box(house, Vector3(2.45, 8.44, -2.35), Vector3(0.67, 1.85, 0.78), "apricot_seam")
	_box(house, Vector3(2.45, 9.39, -2.35), Vector3(0.92, 0.18, 1.0), "ivory")
	_box(house, Vector3(2.45, 9.49, -2.35), Vector3(0.51, 0.035, 0.58), "recess")
	for index: int in range(5):
		_box(house, Vector3(2.45, 7.7 + index * 0.32, -1.95), Vector3(0.67, 0.025, 0.015), "ivory")
	_make_house_sign(house)
	return house


func _make_house_sign(house: Node3D) -> void:
	# The green gable starts at y=7.05, z=3.4. Keep the entire plaque above
	# the right window's y=6.485 header and to the right of the rose gable.
	# One rigid house child: no independent motion, physics, or world batching.
	var sign_root := Node3D.new()
	sign_root.name = "TikMnGWoodenSign"
	sign_root.position = Vector3(1.1, 7.44, 3.54)
	house.add_child(sign_root)
	var wood := StandardMaterial3D.new()
	wood.resource_name = "Sign_HoneyOak"
	wood.albedo_color = Color("b77e43").srgb_to_linear()
	wood.roughness = 0.61
	wood.metallic_specular = 0.28
	wood.uv1_triplanar = true
	# Object projection moves with the plaque, including at 180 m elevation.
	wood.uv1_scale = Vector3(0.65, 9.0, 2.0)
	wood.albedo_texture = _pigment_texture(17419, 0.34)
	_materials["sign_oak"] = wood
	var edge: StandardMaterial3D = wood.duplicate()
	edge.albedo_color = Color("68442d").srgb_to_linear()
	_materials["sign_edge"] = edge
	_meshes["sign_plaque"] = _sign_plaque_mesh()
	_batch(sign_root, "sign_plaque", "sign_edge", Transform3D.IDENTITY)
	# Three individual oak boards, with a recessed seam and chamfered ends.
	for row: int in range(3):
		_batch(sign_root, "sign_plaque", "sign_oak", Transform3D(
			Basis.from_scale(Vector3(0.955, 0.292, 0.22)), Vector3(0, (row - 1) * 0.187, 0.10)))
	# Routed wood fibres and oval growth rings catch light without a bitmap.
	for line: int in range(12):
		var y := -0.25 + line * 0.046
		for part: int in range(8):
			var x := -0.98 + part * 0.245
			var bend := 0.009 * sin(x * 5.4 + line * 1.7)
			_beam(sign_root, Vector3(x, y + bend, 0.123),
				Vector3(x + 0.23, y + 0.009 * sin((x + 0.23) * 5.4 + line * 1.7), 0.123),
				0.0035, "sign_edge")
	for ring: int in range(3):
		for part: int in range(16):
			var a := part * TAU / 16.0
			var b := (part + 1) * TAU / 16.0
			var radius := 0.018 + ring * 0.013
			_beam(sign_root, Vector3(-0.84 + cos(a) * radius * 1.8, 0.18 + sin(a) * radius, 0.126),
				Vector3(-0.84 + cos(b) * radius * 1.8, 0.18 + sin(b) * radius, 0.126), 0.003, "sign_edge")
	for side: float in [-1.0, 1.0]:
		var hanger := Node3D.new()
		hanger.name = "HangerLeft" if side < 0 else "HangerRight"
		sign_root.add_child(hanger)
		var x := side * 0.72
		# Brass wall boss, short stand-off, then a small dark hanging strap.
		_cylinder(hanger, Vector3(x, 0.56, -0.095), Vector3(0.11, 0.035, 0.11),
			"brass", Vector3(PI / 2.0, 0, 0))
		_rod(hanger, Vector3(x, 0.56, -0.10), Vector3(x, 0.56, 0.055), 0.038, "metal")
		_rod(hanger, Vector3(x, 0.56, 0.055), Vector3(x, 0.25, 0.055), 0.033, "metal")
		_orb(hanger, Vector3(x, 0.24, 0.128), Vector3(0.026, 0.026, 0.014), "brass")
	var font := SystemFont.new()
	font.font_names = PackedStringArray(["Georgia", "DejaVu Serif"])
	font.font_weight = 700
	var lettering := TextMesh.new()
	lettering.text = "TikMnG"
	lettering.font = font
	lettering.font_size = 128
	lettering.pixel_size = 0.0035
	lettering.depth = 0.015
	lettering.curve_step = 2.0
	var letters := MeshInstance3D.new()
	letters.name = "TikMnGLettering"
	letters.mesh = lettering
	letters.material_override = _materials["ivory"]
	letters.position = Vector3(0, -0.015, 0.143)
	sign_root.add_child(letters)


func _sign_plaque_mesh() -> ArrayMesh:
	# Solid oak slab with clipped corners and a real bevel, not a flat decal.
	var outline := PackedVector2Array([
		Vector2(-1.10, -0.20), Vector2(-1.01, -0.30), Vector2(1.01, -0.30),
		Vector2(1.10, -0.20), Vector2(1.10, 0.20), Vector2(1.01, 0.30),
		Vector2(-1.01, 0.30), Vector2(-1.10, 0.20),
	])
	var tool := SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	for i: int in range(outline.size()):
		var a := Vector3(outline[i].x, outline[i].y, 0)
		var b := Vector3(outline[(i + 1) % outline.size()].x, outline[(i + 1) % outline.size()].y, 0)
		var inset_a := Vector3(a.x * 0.975, a.y * 0.91, 0.11)
		var inset_b := Vector3(b.x * 0.975, b.y * 0.91, 0.11)
		_triangle(tool, Vector3(0, 0, 0.11), inset_a, inset_b, Vector3.BACK)
		_triangle(tool, Vector3(0, 0, -0.1), a + Vector3.FORWARD * 0.1,
			b + Vector3.FORWARD * 0.1, Vector3.FORWARD)
		var outward := Vector3(b.y - a.y, a.x - b.x, 0).normalized()
		_quad(tool, a + Vector3.BACK * 0.065, b + Vector3.BACK * 0.065,
			inset_b, inset_a, (outward + Vector3.BACK).normalized())
		_quad(tool, a + Vector3.FORWARD * 0.1, b + Vector3.FORWARD * 0.1,
			b + Vector3.BACK * 0.065, a + Vector3.BACK * 0.065, outward)
	return tool.commit()


func _front_aperture_shell(house: Node3D, bottom: float, top: float,
		left: float, right: float, opening_bottom: float, opening_top: float,
		material: String) -> void:
	# Retain the original exterior bounds, removing only the front 0.9 m inside
	# each aperture. The dark inner plane is behind, never in front of the actor.
	var middle: float = (bottom + top) * 0.5
	_box(house, Vector3(0.0, middle, -0.95), Vector3(8.4, top - bottom, 6.5), material)
	_box(house, Vector3((-4.2 + left) * 0.5, middle, 2.75),
		Vector3(left + 4.2, top - bottom, 0.9), material)
	_box(house, Vector3((right + 4.2) * 0.5, middle, 2.75),
		Vector3(4.2 - right, top - bottom, 0.9), material)
	var x: float = (left + right) * 0.5
	_box(house, Vector3(x, (bottom + opening_bottom) * 0.5, 2.75),
		Vector3(right - left, opening_bottom - bottom, 0.9), material)
	_box(house, Vector3(x, (opening_top + top) * 0.5, 2.75),
		Vector3(right - left, top - opening_top, 0.9), material)
	_box(house, Vector3(x, (opening_bottom + opening_top) * 0.5, 2.315),
		Vector3(right - left, opening_top - opening_bottom, 0.025), "recess")


func _aperture_siding_seam(house: Node3D, y: float, left: float,
		right: float, material: String) -> void:
	_box(house, Vector3((-4.165 + left) * 0.5, y, 3.212),
		Vector3(left + 4.165, 0.018, 0.025), material)
	_box(house, Vector3((right + 4.165) * 0.5, y, 3.212),
		Vector3(4.165 - right, 0.018, 0.025), material)


func _open_spouse_window(house: Node3D) -> void:
	# Centre (2.05,5.38,3.25), same 1.7 x 1.83 opening. Raised lower sash
	# clears the spouse's head. No full backing, glass quad or centre mullion.
	var at := Vector3(2.05, 5.38, 3.25)
	for side: float in [-1.0, 1.0]:
		_box(house, at + Vector3(side * 0.905, 0.0, 0.0), Vector3(0.11, 2.05, 0.14), "ivory")
		var shutter_at: Vector3 = at + Vector3(side * 1.14, 0.0, 0.045)
		_box(house, shutter_at, Vector3(0.31, 1.85, 0.12), "door")
		for index: int in range(6):
			_box(house, shutter_at + Vector3(0.0, -0.6954 + index * 0.2745, 0.069),
				Vector3(0.25, 0.025, 0.03), "ivory")
	_box(house, at + Vector3(0.0, -1.015, 0.09), Vector3(2.1, 0.12, 0.42), "white")
	_box(house, at + Vector3(0.0, 1.045, 0.05), Vector3(2.1, 0.12, 0.22), "white")
	# The open lower sash is parked at the top; glass remains only above y=5.94.
	_box(house, at + Vector3(0.0, 0.7275, 0.126), Vector3(1.60, 0.375, 0.018), "glass")
	_box(house, at + Vector3(-0.30, 0.74, 0.139), Vector3(0.57, 0.24, 0.012), "glass_light")
	_box(house, at + Vector3(0.0, 0.53, 0.16), Vector3(1.72, 0.07, 0.07), "ivory")
	_box(house, at + Vector3(0.0, 0.915, 0.16), Vector3(1.72, 0.065, 0.07), "ivory")
	_box(house, at + Vector3(0.0, 0.73, 0.16), Vector3(0.045, 0.36, 0.045), "ivory")
	_orb(house, at + Vector3(0.0, 0.56, 0.205), Vector3(0.045, 0.017, 0.018), "brass")


func _make_porch(house: Node3D) -> void:
	_box(house, Vector3(0.0, 0.46, 4.22), Vector3(8.9, 0.22, 2.5), "ivory")
	for index: int in range(17):
		_box(house, Vector3(-4.18 + index * 0.52, 0.578, 4.24), Vector3(0.02, 0.012, 2.34), "stone")
	for index: int in range(3):
		_box(house, Vector3(1.05, 0.075 + index * 0.15, 5.95 - index * 0.33),
			Vector3(2.45, 0.15 + index * 0.3, 0.36), "path")
	for x: float in [0.385, 1.815]:
		_box(house, Vector3(x, 1.83, 3.245), Vector3(0.15, 2.64, 0.15), "ivory")
	_box(house, Vector3(1.1, 3.105, 3.245), Vector3(1.56, 0.15, 0.15), "ivory")
	var door_geometry := DoorHingeGeometry.new()
	_front_door_hinge = door_geometry
	_front_door_hinge.name = "FrontDoorHinge"
	_front_door_hinge.position = Vector3(1.1, 1.83, 3.345)
	house.add_child(_front_door_hinge)
	var leaf := Node3D.new()
	leaf.name = "RotatingDoorLeaf"
	_front_door_hinge.add_child(leaf)
	door_geometry.leaf = leaf
	var hinge := _front_door_hinge.position
	_box(leaf, Vector3(1.1, 1.83, 3.345) - hinge, Vector3(1.28, 2.43, 0.12), "door")
	_box(leaf, Vector3(1.1, 2.3, 3.415) - hinge, Vector3(0.83, 0.97, 0.025), "glass")
	_box(leaf, Vector3(1.1, 2.3, 3.435) - hinge, Vector3(0.045, 0.99, 0.025), "ivory")
	_box(leaf, Vector3(1.1, 2.3, 3.435) - hinge, Vector3(0.85, 0.045, 0.025), "ivory")
	for x: float in [0.77, 1.43]:
		_box(leaf, Vector3(x, 1.15, 3.415) - hinge, Vector3(0.45, 0.55, 0.025), "apricot_seam")
	_orb(leaf, Vector3(1.56, 1.65, 3.48) - hinge, Vector3.ONE * 0.065, "brass")
	_box(house, Vector3(1.1, 0.59, 4.0), Vector3(1.16, 0.025, 0.64), "shutter")
	_roof_plane(house, Vector3(-4.57, 3.98, 3.05), Vector3(4.57, 3.98, 3.05),
		Vector3(4.57, 3.46, 5.58), Vector3(-4.57, 3.46, 5.58), "porch_roof")
	_beam(house, Vector3(-4.6, 3.44, 5.59), Vector3(4.6, 3.44, 5.59), 0.16, "ivory")
	for x: float in [-4.25, -0.28, 4.25]:
		_box(house, Vector3(x, 1.97, 5.16), Vector3(0.17, 2.78, 0.17), "white")
		# Turned column collars and softly rounded capitals catch the warm key light.
		for y: float in [0.91, 1.02, 3.02, 3.13]:
			_cylinder(house, Vector3(x, y, 5.16), Vector3(0.28, 0.09, 0.28), "ivory")
		_orb(house, Vector3(x, 3.24, 5.16), Vector3(0.20, 0.13, 0.20), "ivory")
		for y: float in [0.73, 3.23]:
			_box(house, Vector3(x, y, 5.16), Vector3(0.33, 0.24, 0.33), "ivory")
		for direction: float in [-1.0, 1.0]:
			_beam(house, Vector3(x, 2.88, 5.16), Vector3(x + direction * 0.4, 3.42, 5.16), 0.095, "ivory")
	_porch_rail(house, Vector3(-4.25, 0.58, 5.16), Vector3(-0.28, 0.58, 5.16))
	_porch_rail(house, Vector3(2.5, 0.58, 5.16), Vector3(4.25, 0.58, 5.16))
	_porch_rail(house, Vector3(-4.25, 0.58, 3.4), Vector3(-4.25, 0.58, 5.16))
	_porch_rail(house, Vector3(4.25, 0.58, 3.4), Vector3(4.25, 0.58, 5.16))
	for x: float in [-3.15, 3.55]:
		_box(house, Vector3(x, 0.76, 4.85), Vector3(0.52, 0.38, 0.52), "door")
		_orb(house, Vector3(x, 1.08, 4.85), Vector3(0.42, 0.37, 0.38), "leaf")
	_box(house, Vector3(2.06, 2.65, 3.42), Vector3(0.18, 0.32, 0.18), "brass")
	_box(house, Vector3(2.06, 2.65, 3.52), Vector3(0.12, 0.22, 0.12), "ivory")


func _make_neighbors() -> void:
	_begin_row("MapleStreet")
	_residence(-25, -9, 8.1, Style.BUNGALOW, "sage", "spruce", -1, 0)
	_residence(26, -12, 8.1, Style.CAPE, "denim", "claret", -1, 1)
	_residence(-47, -13, 8.1, Style.FOURSQUARE, "linen", "slate", 1, 2)
	_residence(48, -7, 8.1, Style.BUNGALOW, "terra", "timber", -1, 3)
	_residence(-78, -9, 8.1, Style.CAPE, "blue", "spruce", -1, 4)
	_residence(78, -12, 8.1, Style.FOURSQUARE, "butter", "claret", 1, 5)
	_begin_row("MapleStreetOpposite")
	_residence(-15, 37, 25.1, Style.CAPE, "linen", "denim", 1, 2)
	_residence(16, 38, 25.1, Style.FOURSQUARE, "sage", "spruce", -1, 3)
	_residence(46, 41, 25.1, Style.CAPE, "terra", "slate", 1, 4)
	_residence(-46, 39, 25.1, Style.BUNGALOW, "denim", "timber", -1, 5)
	_residence(78, 38, 25.1, Style.BUNGALOW, "ochre", "spruce", 1, 0)
	_residence(-78, 42, 25.1, Style.FOURSQUARE, "lilac", "slate", -1, 1)
	_begin_row("SycamoreLane")
	_back_lots(-46, -37.3, 0)
	_begin_row("ChestnutLane")
	_back_lots(-77, -67.5, 2)
	_lot = null
	_street_batch = null


func _back_lots(z: float, walk_z: float, offset: int) -> void:
	var paints := ["terra", "blue", "linen", "sage", "butter", "denim", "lilac"]
	var stains := ["spruce", "claret", "timber"]
	var sites := [-78, -47, -21, 0, 22, 47, 78]
	for i: int in range(sites.size()):
		var style: Style = (i + offset) % 3 as Style
		var paint: String = paints[(i + offset) % paints.size()]
		_residence(sites[i], z - float(i % 3), walk_z, style, paint,
			stains[(2 * i + offset) % 3], -1 if i % 2 == 0 else 1, (i + offset) % 6)


func _begin_row(street_name: String) -> void:
	_street_batch = Node3D.new()
	_street_batch.name = street_name
	_world.add_child(_street_batch)


func _residence(x: float, z: float, walk_z: float, style: Style, siding: String,
		accent: String, garage_side: float, yard: int) -> void:
	var home := Node3D.new()
	home.name = "%s_%d" % [Style.keys()[style], int(x)]
	home.position = Vector3(x, 0, z)
	home.rotation.y = PI if walk_z < z else 0.0
	_street_batch.add_child(home)
	_lot = home
	var body := StaticBody3D.new()
	body.name = "NeighborCollision"
	home.add_child(body)
	var eaves := 6.25 if style == Style.FOURSQUARE else 3.62
	var width := 10.2 if style == Style.BUNGALOW else 8.8
	var half := width * 0.5
	_box(home, Vector3(0, 0.25, 0), Vector3(width + 0.18, 0.5, 7.85), "foundation")
	_box(home, Vector3(0, (0.48 + eaves) * 0.5, 0), Vector3(width, eaves - 0.48, 7.6), siding)
	_collision_box(body, Vector3(0, eaves * 0.5, 0), Vector3(width, eaves, 7.6))
	# Real clapboard shadow lines, including the elevation away from the street.
	for level: int in range(ceili((eaves - 0.67) / 0.29)):
		var y := 0.67 + level * 0.29
		_box(home, Vector3(0, y, 0), Vector3(width + 0.055, 0.035, 7.655), siding)
	for sx: float in [-1.0, 1.0]:
		for sz: float in [-1.0, 1.0]:
			_box(home, Vector3(sx * (half - 0.06), (eaves + 0.5) * 0.5, sz * 3.79),
				Vector3(0.18, eaves - 0.5, 0.18), "ivory")
		for wz: float in [-1.75, 1.65]:
			_window(home, Vector3(sx * (half + 0.02), 1.98, wz), 1.26, 1.34, accent, sx * PI / 2, false)
		_window(home, Vector3(sx * 2.45, 2.0, -3.82), 1.4, 1.42, accent, PI, false)
	var entry := 0.0
	match style:
		Style.BUNGALOW:
			entry = -2.45
			_gable(home, Vector3(0, eaves, 0), 7.85, width + 0.18, 3.0, siding, "slate", PI / 2)
			_gable(home, Vector3(-1.1, 3.02, 3.9), 6.7, 3.8, 1.7, "cedar", "slate")
			# Exposed king post and collar tie under the porch gable.
			_box(home, Vector3(-1.1, 3.68, 5.83), Vector3(0.13, 1.28, 0.12), "ivory")
			_box(home, Vector3(-1.1, 3.35, 5.83), Vector3(4.8, 0.12, 0.13), "ivory")
			_porch_deck(home, body, -1.1, 6.4, entry, 5.58)
			_window(home, Vector3(0.55, 1.95, 3.83), 1.56, 1.45, accent, 0, false)
			_window(home, Vector3(3.48, 1.95, 3.83), 1.65, 1.45, accent)
		Style.CAPE:
			_gable(home, Vector3(0, eaves, 0), 7.8, width + 0.16, 3.8, siding, "roof", PI / 2)
			for sx: float in [-1.0, 1.0]:
				_dormer(home, Vector3(sx * 2.37, 4.35, 2.35), 0, siding, "roof")
				_window(home, Vector3(sx * 2.72, 1.97, 3.83), 1.65, 1.46, accent)
			_gable(home, Vector3(0, 2.95, 3.98), 2.64, 2.25, 0.94, "linen", "roof")
			_porch_deck(home, body, 0, 2.56, entry, 4.95)
		Style.FOURSQUARE:
			_hip_roof(home, Vector3(0, eaves, 0), Vector3(width + 0.95, 2.15, 8.48), "neighbor_roof")
			_box(home, Vector3(0, 3.4, 0), Vector3(width + 0.16, 0.16, 7.78), "ivory")
			for sx: float in [-1.0, 1.0]:
				_window(home, Vector3(sx * 2.3, 4.93, 3.84), 1.65, 1.62, accent)
				_window(home, Vector3(sx * 2.3, 4.93, -3.84), 1.46, 1.53, accent, PI, false)
				_window(home, Vector3(sx * (half + 0.02), 4.95, 0.15), 1.8, 1.53, accent, sx * PI / 2)
			entry = 2.34
			_bay_window(home, Vector3(-1.62, 1.93, 3.8), 0, siding)
			_hip_roof(home, Vector3(2.25, 3.04, 4.25), Vector3(3.9, 0.85, 2.9), accent)
			_porch_deck(home, body, 2.25, 3.45, entry, 5.4)
	_front_door(home, entry, accent)
	var chimney_x := -garage_side * (half - 1.18)
	var chimney_z := -1.22 if style != Style.CAPE else -0.25
	var stack_top := 8.02 if style != Style.BUNGALOW else 6.62
	_box(home, Vector3(chimney_x, stack_top - 1.6, chimney_z), Vector3(0.78, 3.2, 0.86), "brick")
	_box(home, Vector3(chimney_x, stack_top, chimney_z), Vector3(0.96, 0.16, 1.02), "stone")
	_cylinder(home, Vector3(chimney_x, stack_top + 0.18, chimney_z), Vector3(0.43, 0.3, 0.43), "terra")
	_resident_yard(home, body, entry, garage_side * (half + 2.15), absf(walk_z - z), yard, siding, accent)


func _hip_roof(home: Node3D, at: Vector3, size: Vector3, color_key: String) -> void:
	_box(home, at - Vector3.UP * 0.09, Vector3(size.x, 0.18, size.z), "ivory")
	_batch(home, "hip", color_key, Transform3D(Basis.from_scale(size), at))
	_box(home, at + Vector3.UP * size.y, Vector3(size.x * 0.53, 0.12, 0.14), color_key)


func _dormer(home: Node3D, at: Vector3, yaw: float, paint: String, roof: String) -> void:
	var turn := Basis(Vector3.UP, yaw)
	_detail(home, at, Vector3(0, 0.49, 0), Vector3(1.88, 0.98, 2.0), paint, yaw)
	_gable(home, at + Vector3.UP * 0.98, 1.94, 2.12, 0.94, paint, roof, yaw)
	_window(home, at + turn * Vector3(0, 0.55, 1.025), 0.95, 0.82, "ivory", yaw, false)


func _bay_window(home: Node3D, at: Vector3, yaw: float, paint: String) -> void:
	var turn := Basis(Vector3.UP, yaw)
	var width := 2.85
	var depth := 0.8
	_batch(home, "bay", paint, Transform3D(turn.scaled_local(Vector3(width, 2.05, depth)), at - Vector3.UP * 1.08))
	for height: float in [-0.86, -0.59, 0.98]:
		_batch(home, "bay", "ivory", Transform3D(turn.scaled_local(Vector3(width + 0.16, 0.12, depth + 0.08)), at + Vector3.UP * height))
	_batch(home, "bay", "porch_roof", Transform3D(turn.scaled_local(Vector3(width + 0.22, 0.16, depth + 0.14)), at + Vector3.UP * 1.08))
	_window(home, at + turn * Vector3(0, 0.16, depth + 0.01), 1.39, 1.2, paint, yaw, false)
	for sx: float in [-1.0, 1.0]:
		var face := at + turn * Vector3(sx * width * 0.40, 0.16, depth * 0.5)
		_window(home, face, 0.62, 1.2, paint, yaw + sx * atan2(depth, width * 0.20), false)


func _porch_deck(home: Node3D, body: StaticBody3D, x: float, width: float, entry: float, front: float) -> void:
	var depth := front - 3.7 + 0.28
	var center := Vector3(x, 0.22, front + 0.18 - depth * 0.5)
	_box(home, center, Vector3(width, 0.44, depth), "cedar")
	_collision_box(body, center, Vector3(width, 0.44, depth))
	_box(home, Vector3(entry, 0.105, front + 0.43), Vector3(1.42, 0.21, 0.5), "stone")
	for sx: float in [-1.0, 1.0]:
		var post := Vector3(x + sx * (width * 0.5 - 0.22), 0.44, front)
		_box(home, post + Vector3.UP * 0.35, Vector3(0.48, 0.7, 0.48), "brick")
		_box(home, post + Vector3.UP * 0.70, Vector3(0.57, 0.12, 0.57), "stone")
		_batch(home, "taper", "ivory", Transform3D(Basis.from_scale(Vector3(0.34, 1.84, 0.34)), post + Vector3.UP * 0.76))


func _front_door(home: Node3D, x: float, accent: String) -> void:
	_box(home, Vector3(x, 1.5, 3.85), Vector3(1.27, 2.18, 0.14), "ivory")
	_box(home, Vector3(x, 1.49, 3.94), Vector3(1.05, 2.07, 0.10), accent)
	_box(home, Vector3(x, 1.98, 4.0), Vector3(0.7, 0.71, 0.045), "glass_light")
	for sx: float in [-0.22, 0.22]:
		_box(home, Vector3(x + sx, 1.03, 4.0), Vector3(0.32, 0.66, 0.055), accent)
	_orb(home, Vector3(x + 0.39, 1.43, 4.07), Vector3.ONE * 0.055, "brass")
	_box(home, Vector3(x + 0.87, 2.26, 3.99), Vector3(0.19, 0.33, 0.24), "linen")
	_box(home, Vector3(x + 0.87, 2.45, 3.99), Vector3(0.25, 0.07, 0.29), "metal")


func _window_box(home: Node3D, at: Vector3, flower: String) -> void:
	_box(home, at, Vector3(1.79, 0.26, 0.4), "cedar")
	_box(home, at + Vector3.UP * 0.13, Vector3(1.87, 0.08, 0.45), "ivory")
	for i: int in range(5):
		var tuft := at + Vector3((i - 2) * 0.32, 0.23, 0.02)
		_orb(home, tuft, Vector3(0.23, 0.18, 0.20), "leaf_dark")
		_orb(home, tuft + Vector3(0.07, 0.10, 0.08), Vector3(0.105, 0.09, 0.105), flower)


func _resident_yard(home: Node3D, body: StaticBody3D, entry: float, garage_x: float,
		sidewalk: float, yard: int, siding: String, accent: String) -> void:
	var side := signf(garage_x)
	var start := 5.0 if yard % 2 == 0 else 4.8
	var length := sidewalk - start
	_box(home, Vector3(entry, 0.021, start + length * 0.5), Vector3(1.35, 0.042, length), "path")
	for i: int in range(1, ceili(length / 1.55)):
		_box(home, Vector3(entry, 0.044, start + i * 1.55), Vector3(1.3, 0.008, 0.03), "stone")
	# A driveway meets a real garage or a timber carport set back from the porch.
	var garage_front := 1.8
	var drive_length := sidewalk - garage_front + 0.25
	_box(home, Vector3(garage_x, 0.02, garage_front + drive_length * 0.5),
		Vector3(3.55, 0.04, drive_length), "sidewalk")
	var garage := Vector3(garage_x, 0, garage_front - 2.9)
	if yard % 3 == 0:
		_hip_roof(home, garage + Vector3.UP * 2.72, Vector3(4.36, 1.04, 6.2), "slate")
		for sx: float in [-1.0, 1.0]:
			for sz: float in [-1.0, 1.0]:
				var post := garage + Vector3(sx * 1.85, 1.33, sz * 2.7)
				_box(home, post, Vector3(0.18, 2.66, 0.18), "cedar")
				_collision_box(body, post, Vector3(0.18, 2.66, 0.18))
		_box(home, garage + Vector3.UP * 0.028, Vector3(4, 0.056, 5.9), "sidewalk")
	else:
		_box(home, garage + Vector3.UP * 1.34, Vector3(4.05, 2.68, 5.8), siding)
		_collision_box(body, garage + Vector3.UP * 1.34, Vector3(4.05, 2.68, 5.8))
		_gable(home, garage + Vector3.UP * 2.68, 4.16, 5.96, 1.32, siding, "slate")
		var door := Vector3(garage_x, 1.16, garage_front + 0.04)
		_box(home, door, Vector3(3.3, 2.32, 0.11), "ivory")
		_box(home, door + Vector3(0, -0.02, 0.08), Vector3(3.05, 2.18, 0.09), "stone")
		for i: int in range(4):
			_box(home, door + Vector3(0, -0.8 + i * 0.43, 0.14), Vector3(2.99, 0.035, 0.04), "ivory")
			_box(home, door + Vector3(-1.08 + i * 0.72, 0.73, 0.14), Vector3(0.54, 0.32, 0.04), "glass")
	# Small front borders give each property a threshold without fencing the whole street.
	var bed_x := -signf(entry) * 3.0 if absf(entry) > 1.0 else -side * 3.05
	var bed := Vector3(bed_x, 0, minf(6.3, sidewalk - 1.25))
	_box(home, bed + Vector3.UP * 0.045, Vector3(3.15, 0.09, 1.1), "soil")
	for i: int in range(3):
		var tuft := bed + Vector3((i - 1) * 0.96, 0.36, 0)
		_orb(home, tuft, Vector3(0.61, 0.46 + 0.08 * (i % 2), 0.52), "hedge")
		if yard % 2 == 0:
			_orb(home, tuft + Vector3(0.17, 0.28, 0.21), Vector3(0.19, 0.14, 0.18), "flower_lilac")
	var post := Vector3(side * (absf(garage_x) - 2.4), 0, sidewalk - 0.86)
	_make_mailbox(home, post, accent)
	_collision_box(body, post + Vector3(0, 0.8, 0.1), Vector3(0.5, 1.6, 0.7))
	match yard:
		0, 4:
			_station_wagon(home, body, Vector3(garage_x, 0.05, 3.95 if yard == 4 else 0.15), accent)
		1, 5:
			_vegetable_plot(home, Vector3(-side * 6.95, 0, -0.35))
		2:
			_clothesline(home, Vector3(-side * 7.55, 0, -1.5))
		3:
			_picnic_table(home, Vector3(-side * 6.7, 0, 1.8))
	if home.position == Vector3(-25, 0, -9):
		_resident(home, Vector3(-0.65, 0.44, 5.14), -0.4, "denim", "skin")
	elif home.position == Vector3(26, 0, -12):
		_resident(home, Vector3(-6.05, 0, 0.95), -0.8, "claret", "skin_light")
	elif home.position == Vector3(-15, 0, 37):
		_resident(home, Vector3(-6.6, 0, -0.45), -1.25, "ochre", "skin")


func _station_wagon(home: Node3D, body: StaticBody3D, at: Vector3, paint: String) -> void:
	# Tire centers, bumpers and glazing follow a 4.35 m estate-car silhouette.
	for sx: float in [-1.0, 1.0]:
		for sz: float in [-1.0, 1.0]:
			var hub := at + Vector3(sx * 0.86, 0.33, sz * 1.32)
			_cylinder(home, hub, Vector3(0.63, 0.21, 0.63), "rubber", Vector3(0, 0, PI / 2))
			_cylinder(home, hub + Vector3.RIGHT * sx * 0.12, Vector3(0.36, 0.04, 0.36), "pewter", Vector3(0, 0, PI / 2))
	_box(home, at + Vector3(0, 0.70, 0), Vector3(1.83, 0.59, 4.35), paint)
	_batch(home, "taper", "glass", Transform3D(Basis.from_scale(Vector3(1.69, 0.65, 2.77)), at + Vector3(0, 0.99, -0.31)))
	_box(home, at + Vector3(0, 1.64, -0.31), Vector3(1.3, 0.11, 2.12), paint)
	for sx: float in [-1.0, 1.0]:
		for z: float in [-0.86, 0.14]:
			_beam(home, at + Vector3(sx * 0.85, 0.99, z), at + Vector3(sx * 0.615, 1.64, z), 0.078, paint)
		for z: float in [-2.19, 2.19]:
			_box(home, at + Vector3(sx * 0.64, 0.79, z), Vector3(0.35, 0.18, 0.06), "linen" if z > 0 else "claret")
	for z: float in [-2.19, 2.19]:
		_box(home, at + Vector3(0, 0.48, z), Vector3(1.85, 0.12, 0.12), "pewter")
	_box(home, at + Vector3(0, 0.77, 2.19), Vector3(0.7, 0.2, 0.05), "recess")
	_collision_box(body, at + Vector3(0, 0.74, 0), Vector3(1.83, 1.42, 4.35))


func _vegetable_plot(home: Node3D, at: Vector3) -> void:
	for x: float in [-0.78, 0.78]:
		var bed := at + Vector3.RIGHT * x
		_box(home, bed + Vector3.UP * 0.13, Vector3(1.13, 0.26, 2.8), "cedar")
		_box(home, bed + Vector3.UP * 0.265, Vector3(0.98, 0.035, 2.65), "soil")
		for i: int in range(4):
			var base := bed + Vector3(0, 0.28, -0.95 + i * 0.63)
			if x < 0:
				_orb(home, base + Vector3.UP * 0.17, Vector3(0.33, 0.2, 0.29), "leaf_light")
			else:
				_rod(home, base, base + Vector3.UP * 1.04, 0.055, "cedar")
				_orb(home, base + Vector3.UP * 0.45, Vector3(0.28, 0.37, 0.25), "leaf_dark")
				_orb(home, base + Vector3(0.15, 0.48, 0.16), Vector3.ONE * 0.095, "door")


func _picnic_table(home: Node3D, at: Vector3) -> void:
	for i: int in range(4):
		_box(home, at + Vector3(0, 0.79, (i - 1.5) * 0.2), Vector3(1.91, 0.09, 0.19), "cedar")
	for sx: float in [-0.68, 0.68]:
		for sz: float in [-1.0, 1.0]:
			_beam(home, at + Vector3(sx, 0.03, sz * 0.67), at + Vector3(sx, 0.75, sz * 0.2), 0.12, "timber")
		_box(home, at + Vector3(sx, 0.39, 0), Vector3(0.12, 0.12, 1.6), "timber")
	for z: float in [-0.7, 0.7]:
		_box(home, at + Vector3(0, 0.48, z), Vector3(1.92, 0.1, 0.29), "cedar")


func _clothesline(home: Node3D, at: Vector3) -> void:
	for z: float in [-1.85, 1.85]:
		_box(home, at + Vector3(0, 0.97, z), Vector3(0.13, 1.94, 0.13), "cedar")
	_beam(home, at + Vector3(0, 1.9, -1.85), at + Vector3(0, 1.9, 1.85), 0.035, "metal")
	for i: int in range(3):
		var towel := at + Vector3(0, 1.51, -0.99 + i * 1.02)
		_box(home, towel, Vector3(0.055, 0.76, 0.72), "linen" if i == 1 else "blue", Vector3(0, 0, 0.06))
		_box(home, towel + Vector3(0.013, -0.23, 0), Vector3(0.067, 0.07, 0.72), "ivory")


func _resident(home: Node3D, at: Vector3, yaw: float, shirt: String, skin: String) -> void:
	var turn := Basis(Vector3.UP, yaw)
	var pose := Transform3D(turn, at)
	for side: float in [-1.0, 1.0]:
		var ankle := Vector3(side * 0.135, 0.14, side * 0.07)
		_rod(home, pose * ankle, pose * Vector3(side * 0.10, 0.89, 0), 0.155, "slate")
		_detail(home, at, ankle + Vector3(0, -0.055, 0.05), Vector3(0.18, 0.15, 0.30), "timber", yaw)
		var elbow := Vector3(side * 0.31, 1.09, 0.04)
		var wrist := Vector3(side * 0.28, 0.94 + (side + 1) * 0.13, 0.21)
		_rod(home, pose * Vector3(side * 0.19, 1.37, 0), pose * elbow, 0.145, shirt)
		_rod(home, pose * elbow, pose * wrist, 0.11, skin)
		_orb(home, pose * wrist, Vector3(0.068, 0.082, 0.062), skin)
	_batch(home, "taper", shirt, Transform3D(turn.scaled_local(Vector3(0.46, 0.55, 0.32)), pose * Vector3(0, 0.87, 0)))
	_orb(home, pose * Vector3(0, 1.57, 0.018), Vector3(0.145, 0.192, 0.15), skin)
	_orb(home, pose * Vector3(0, 1.686, -0.008), Vector3(0.153, 0.106, 0.154), "hair")
	_orb(home, pose * Vector3(0, 1.57, 0.154), Vector3(0.045, 0.052, 0.045), skin)


func _make_landscaping() -> void:
	var trees: Array[Vector4] = [
		Vector4(-9.2, -18.9, 1.03, 0.0), Vector4(9.1, -20.5, 1.15, 1.0),
		Vector4(-16.0, 1.0, 0.9, 1.0), Vector4(16.5, -1.5, 0.96, 0.0),
		Vector4(-35.0, -8.0, 1.1, 0.0), Vector4(37.0, -6.0, 0.94, 1.0),
		Vector4(-54.0, 2.0, 0.95, 1.0), Vector4(55.0, -4.0, 1.17, 0.0),
		Vector4(-5.0, -38.0, 1.3, 1.0), Vector4(7.0, -47.0, 1.1, 0.0),
		Vector4(-36.0, -39.0, 1.15, 1.0), Vector4(39.0, -40.0, 1.2, 0.0),
		Vector4(-33.0, 29.0, 0.98, 0.0), Vector4(34.0, 29.0, 1.05, 1.0),
	]
	for tree: Vector4 in trees:
		_tree(Vector3(tree.x, 0.0, tree.y), tree.z, int(tree.w))
	for x: float in [-86.0, -38.0, -11.0, 35.0, 86.0]:
		_tree(Vector3(x, 0, -55), 1.06, 1)
		_tree(Vector3(x + 1, 0, -84.5), 1.23, 0)
		_tree(Vector3(x, 0, 47.5), 1.11, 1)
	# Beyond the playable perimeter the crowns overlap, breaking the straight
	# horizon from the high-altitude overview without adding distant physics.
	for i: int in range(35):
		var distance := 105.0 + 8.0 * sin(i * 2.17)
		var spread := -157.0 + i * 9.2
		for at: Vector3 in [Vector3(spread, 0, -distance), Vector3(-distance, 0, spread), Vector3(distance, 0, spread), Vector3(spread, 0, distance)]:
			# Clear only the distant visual forest across the two new road corridors.
			if absf(at.x) > 90.0 and absf(at.z - TUNNEL_Z) < 12.0:
				continue
			var height := 4.5 + 1.7 * cos(i * 1.27)
			_orb(_world, at + Vector3.UP * (height - 0.8), Vector3(6.3, height, 5.4), "leaf_dark")
			_orb(_world, at + Vector3(3.2, height * 0.7, 1.2), Vector3(4.25, height * 0.67, 3.8), "leaf")
	for side: float in [-1.0, 1.0]:
		for index: int in range(9):
			_orb(_world, Vector3(side * (38.0 + index * 4.0), 1.1, -60.0 - index * 0.7),
				Vector3(3.6, 2.1, 2.8), "leaf_light")
		for index: int in range(5):
			_hedge(Vector3(side * (5.0 + index * 3.0), 0.0, -29.0), Vector3(2.6, 1.2, 1.3))
	_make_distant_mountains()
	_make_mountain_connections()


func _make_distant_mountains() -> void:
	# Stationary, visual-only terrain beyond the existing trees and collision floor.
	# Budget: three opaque draws, ~24,600 triangles, no imported textures,
	# shadows, colliders, frame updates, or changes to the 180 x 160 neighborhood.
	var backdrop := Node3D.new()
	backdrop.name = "DistantMountains"
	backdrop.position = Vector3(0.0, -1.8, -10.0)
	_world.add_child(backdrop)
	# Inner toe / crest / outer toe / relief. Stagger the silhouettes in depth;
	# The original ranges and tunnel openings retain their authored geometry.
	var ranges: Array[Vector4] = [
		Vector4(134.0, 177.0, 228.0, 28.0),
		Vector4(176.0, 224.0, 280.0, 57.0),
		Vector4(215.0, 270.0, 318.0, 87.0),
	]
	for layer: int in range(ranges.size()):
		var material := ShaderMaterial.new()
		material.shader = MOUNTAIN_SHADER
		material.resource_name = "MountainLayer_" + str(layer)
		material.set_shader_parameter("haze_amount", 0.035 + layer * 0.075)
		material.set_shader_parameter("snow_height", [150.0, 83.0, 73.0][layer])
		material.set_shader_parameter("texture_strength", 0.17)
		material.set_shader_parameter("grass_color", Color("4b7049").srgb_to_linear())
		material.set_shader_parameter("rock_color", Color("535e65").srgb_to_linear())
		material.set_shader_parameter("warm_rock_color", Color("8d826c").srgb_to_linear())
		material.set_shader_parameter("snow_color", Color("d7e4e5").srgb_to_linear())
		var mountain := MeshInstance3D.new()
		mountain.name = ["WoodedFoothills", "RockyMiddleRange", "AlpineBackRange"][layer]
		mountain.mesh = _mountain_range_mesh(ranges[layer], layer)
		mountain.material_override = material
		mountain.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		backdrop.add_child(mountain)


func _mountain_range_mesh(extent: Vector4, layer: int) -> ArrayMesh:
	const SEGMENTS := 256
	const SLOPE_STEPS := 16
	var random := RandomNumberGenerator.new()
	random.seed = 73191 + layer * 311
	var noise := FastNoiseLite.new()
	noise.seed = 4051 + layer * 197
	noise.noise_type = FastNoiseLite.TYPE_SIMPLEX_SMOOTH
	noise.frequency = 0.035
	noise.fractal_type = FastNoiseLite.FRACTAL_FBM
	noise.fractal_octaves = 3
	# Unequal peak spacing, shoulders and saddles avoid repeated cones or waves.
	# Local generators keep scenery deterministic without consuming gameplay RNG.
	var peaks: Array[Vector3] = []
	for peak: int in range(13):
		peaks.append(Vector3(
			TAU * peak / 13.0 + random.randf_range(-0.12, 0.12) + layer * 0.19,
			random.randf_range(0.55, 0.94), random.randf_range(0.17, 0.32)))
	var vertices := PackedVector3Array()
	vertices.resize(SEGMENTS * (SLOPE_STEPS + 1))
	for column: int in range(SEGMENTS):
		var angle := TAU * column / SEGMENTS
		var direction := Vector2(cos(angle), sin(angle))
		var crest := extent.y + noise.get_noise_2dv(direction * extent.y) * 11.0
		var summit := 0.0
		for peak: Vector3 in peaks:
			var delta := wrapf(angle - peak.x, -PI, PI)
			# A longer shoulder on one flank gives each summit a different profile.
			var width := peak.z * (0.72 if delta < 0.0 else 1.24)
			var prominence := peak.y * exp(-pow(absf(delta) / width, 1.35))
			summit = maxf(summit, prominence)
		# A shallow valley behind the hero house preserves the aiming silhouette.
		var valley := 1.0 - 0.18 * pow(maxf(0.0, -direction.y), 12.0)
		var relief := extent.w * (0.34 + summit) * valley
		for row: int in range(SLOPE_STEPS + 1):
			var radius := lerpf(extent.x, extent.z, float(row) / SLOPE_STEPS)
			var envelope: float
			if radius < crest:
				envelope = (radius - extent.x) / (crest - extent.x)
			else:
				envelope = (extent.z - radius) / (extent.z - crest)
			envelope = pow(clampf(envelope, 0.0, 1.0), 1.15)
			# Radial drainage fans continue from crest to toe. Smaller broken rock
			# forms modulate those slopes instead of displacing a smooth dome.
			var fan_angle := angle + (crest - radius) * 0.0018 * sin(angle * 13.0 + layer)
			var fan := Vector2(cos(fan_angle), sin(fan_angle)) * (crest * 2.6 + radius * 0.18)
			var gullies := absf(noise.get_noise_2dv(fan))
			var crags := noise.get_noise_2dv(direction * radius * 2.1)
			var ribs := pow(1.0 - absf(noise.get_noise_2dv(fan * 1.85)), 3.0)
			# Broad rock ribs and broken shelves replace the inflated smooth slopes.
			# Detail follows each drainage fan; its relief fades into the grass toe.
			var height := envelope * (relief - gullies * extent.w * 0.35
				+ crags * extent.w * 0.14 + (ribs - 0.5) * extent.w * 0.16)
			height += sin(height * 0.83 + crags * 2.0) * extent.w * 0.012 * envelope
			var point := Vector3(direction.x * radius, height, direction.y * radius)
			if layer == 0:
				# Solid rock above each bore, blended out into the original foothill.
				var across := absf(point.z - (TUNNEL_Z + 10.0))
				var along := absf(point.x)
				var shoulder := (1.0 - smoothstep(7.5, 23.0, across))
				shoulder *= smoothstep(131.0, TUNNEL_X, along) * (1.0 - smoothstep(166.0, 189.0, along))
				point.y = maxf(point.y, 12.0 * shoulder)
			vertices[row * SEGMENTS + column] = point
	var tool := SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	for vertex: Vector3 in vertices:
		tool.add_vertex(vertex)
	var next_vertex := vertices.size()
	for row: int in range(SLOPE_STEPS):
		for column: int in range(SEGMENTS):
			var next := (column + 1) % SEGMENTS
			var a := row * SEGMENTS + column
			var b := row * SEGMENTS + next
			var c := (row + 1) * SEGMENTS + next
			var d := (row + 1) * SEGMENTS + column
			for triangle: Array in [[a, d, b], [b, d, c]]:
				var first: Vector3 = vertices[triangle[0]]
				var second: Vector3 = vertices[triangle[1]]
				var third: Vector3 = vertices[triangle[2]]
				var bounds := AABB(first, Vector3.ZERO).expand(second).expand(third)
				var cut := AABB(Vector3(122, -100, TUNNEL_Z + 10.0 - 6.5), Vector3(22.08, 300, 13))
				var west_cut := AABB(Vector3(-TUNNEL_X - 0.08, -100, cut.position.z), cut.size)
				if layer != 0 or (not bounds.intersects(cut) and not bounds.intersects(west_cut)):
					for index: int in triangle:
						tool.add_index(index)
					continue
				# Subtract a small entrance slot from the surface at build time. This
				# is polygon clipping, not CSG; the interior arch stays genuinely open.
				var pieces := _mountain_entrance_clip([first, second, third],
					cut if bounds.get_center().x > 0 else west_cut)
				for polygon: Array in pieces:
					for i: int in range(1, polygon.size() - 1):
						for point: Vector3 in [polygon[0], polygon[i], polygon[i + 1]]:
							tool.add_vertex(point)
							tool.add_index(next_vertex)
							next_vertex += 1
	# Wrapped indices share the seam vertices, so smooth normals close the ring.
	tool.generate_normals()
	return tool.commit()


func _mountain_entrance_clip(polygon: Array, cut: AABB) -> Array:
	var pieces: Array = []
	# Keep each outside piece; only the remainder inside all four planes is cut.
	for plane: Vector3 in [Vector3(1, 0, -cut.position.x), Vector3(-1, 0, cut.end.x),
			Vector3(0, 1, -cut.position.z), Vector3(0, -1, cut.end.z)]:
		if polygon.size() < 3:
			break
		var inside: Array[Vector3] = []
		var outside: Array[Vector3] = []
		for i: int in range(polygon.size()):
			var a: Vector3 = polygon[i]
			var b: Vector3 = polygon[(i + 1) % polygon.size()]
			var da := a.x * plane.x + a.z * plane.y + plane.z
			var db := b.x * plane.x + b.z * plane.y + plane.z
			if da >= 0:
				inside.append(a)
			else:
				outside.append(a)
			if (da < 0) != (db < 0):
				var intersection := a.lerp(b, da / (da - db))
				inside.append(intersection)
				outside.append(intersection)
		if outside.size() >= 3:
			pieces.append(outside)
		polygon = inside
	return pieces


func _make_mountain_connections() -> void:
	# Both exits are scenery outside the unchanged finite collision perimeter.
	# Budget (both exits): <2,800 triangles, <=24 opaque draws, no CSG/physics.
	# Shared asphalt/stone pigments and instancing reuse the neighborhood palette.
	var dark := StandardMaterial3D.new()
	dark.resource_name = "Tunnel_UnlitDepth"
	dark.albedo_color = Color("101c22").srgb_to_linear()
	dark.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	_materials["tunnel_dark"] = dark
	for side: float in [-1.0, 1.0]:
		var portal := Node3D.new()
		portal.name = "WestMountainTunnel" if side < 0 else "EastMountainTunnel"
		portal.position = Vector3(side * TUNNEL_X, 0, TUNNEL_Z)
		# Local +Z faces the town; -Z runs into the mountain.
		portal.rotation.y = -side * PI / 2.0
		_world.add_child(portal)
		_make_tunnel_approach(portal)
		_make_tunnel_masonry(portal)
		_make_tunnel_bore(portal)


func _make_tunnel_approach(portal: Node3D) -> void:
	# Exact butt joint with the old x=+/-90 road edge, then a gentle taper.
	# Never lay another asphalt/marking plane over the existing main street.
	var tool := SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	var stations: Array[Vector3] = [Vector3(54, 0.012, 5.0), Vector3(32, 0.023, 5.0),
		Vector3(12, 0.03, 4.4), Vector3(0, 0.03, 4.4), Vector3(-24, 0.03, 4.4)]
	for i: int in range(stations.size() - 1):
		var a := stations[i]
		var b := stations[i + 1]
		_quad(tool, Vector3(-a.z, a.y, a.x), Vector3(a.z, a.y, a.x),
			Vector3(b.z, b.y, b.x), Vector3(-b.z, b.y, b.x), Vector3.UP)
	var road := MeshInstance3D.new()
	road.name = "ConnectedRoad"
	road.mesh = tool.commit()
	road.material_override = _materials["road"]
	portal.add_child(road)
	for z: float in range(-22, 54, 7):
		_box(portal, Vector3(0, 0.045, z), Vector3(0.12, 0.012, 2.8), "paint")
	for side: float in [-1.0, 1.0]:
		# Shoulder follows the tapered asphalt, so there is no open grass seam.
		for span: Vector2 in [Vector2(32, 54), Vector2(12, 32), Vector2(1, 12)]:
			var a_width := 5.0 if span.x >= 32 else (4.4 if span.x <= 12 else 5.0)
			var b_width := 5.0 if span.y >= 32 else 4.4
			var a := Vector3(side * (a_width + 0.45), 0.045, span.x)
			var b := Vector3(side * (b_width + 0.45), 0.045, span.y)
			var turn := Basis(Quaternion(Vector3.UP, (b - a).normalized()))
			_batch(portal, "box", "stone", Transform3D(
				turn * Basis.from_scale(Vector3(0.9, a.distance_to(b), 0.08)), (a + b) * 0.5))
		for z: float in [8, 19, 30, 41, 52]:
			var width := 4.4 if z <= 12 else lerpf(4.4, 5.0, clampf((z - 12) / 20.0, 0, 1))
			_box(portal, Vector3(side * (width + 0.88), 0.43, z), Vector3(0.15, 0.84, 0.17), "ivory")
			_box(portal, Vector3(side * (width + 0.88), 0.65, z + 0.092), Vector3(0.10, 0.10, 0.025), "brass")


func _make_tunnel_masonry(portal: Node3D) -> void:
	# Individual solid voussoirs, with narrow recessed joints, share three draws.
	var tools: Array[SurfaceTool] = []
	for i: int in range(3):
		var tool := SurfaceTool.new()
		tool.begin(Mesh.PRIMITIVE_TRIANGLES)
		tools.append(tool)
	for i: int in range(20):
		var a := PI * i / 20.0 + 0.004
		var b := PI * (i + 1) / 20.0 - 0.004
		var inner_a := Vector3(cos(a) * TUNNEL_HALF_WIDTH, TUNNEL_SPRING + sin(a) * TUNNEL_HALF_WIDTH, 0)
		var inner_b := Vector3(cos(b) * TUNNEL_HALF_WIDTH, TUNNEL_SPRING + sin(b) * TUNNEL_HALF_WIDTH, 0)
		var outer_a := Vector3(cos(a) * 6.15, TUNNEL_SPRING + sin(a) * 6.15, 0)
		var outer_b := Vector3(cos(b) * 6.15, TUNNEL_SPRING + sin(b) * 6.15, 0)
		var tool: SurfaceTool = tools[i % 3]
		_quad(tool, inner_a + Vector3.BACK * 0.34, inner_b + Vector3.BACK * 0.34,
			outer_b + Vector3.BACK * 0.34, outer_a + Vector3.BACK * 0.34, Vector3.BACK)
		_quad(tool, inner_a + Vector3.FORWARD * 1.65, inner_b + Vector3.FORWARD * 1.65,
			inner_b + Vector3.BACK * 0.34, inner_a + Vector3.BACK * 0.34,
			-Vector3(cos((a + b) * 0.5), sin((a + b) * 0.5), 0))
		_quad(tool, outer_a + Vector3.FORWARD * 1.65, outer_b + Vector3.FORWARD * 1.65,
			outer_b + Vector3.BACK * 0.34, outer_a + Vector3.BACK * 0.34,
			Vector3(cos((a + b) * 0.5), sin((a + b) * 0.5), 0))
		for pair: Array in [[inner_a, outer_a], [outer_b, inner_b]]:
			_quad(tool, pair[0] + Vector3.FORWARD * 1.65, pair[1] + Vector3.FORWARD * 1.65,
				pair[1] + Vector3.BACK * 0.34, pair[0] + Vector3.BACK * 0.34,
				Vector3(sin(a), -cos(a), 0) * (-1 if pair[0] == inner_a else 1))
		# Headwall reaches the cut terrain above the curved opening; no floating arch.
		var wall_a := Vector3(cos(PI * i / 20.0) * 6.15, TUNNEL_SPRING + sin(PI * i / 20.0) * 6.15, -0.12)
		var wall_b := Vector3(cos(PI * (i + 1) / 20.0) * 6.15, TUNNEL_SPRING + sin(PI * (i + 1) / 20.0) * 6.15, -0.12)
		_quad(tools[2], wall_a, wall_b, Vector3(wall_b.x, 10.35, -0.12),
			Vector3(wall_a.x, 10.35, -0.12), Vector3.BACK)
	for i: int in range(3):
		var stone := MeshInstance3D.new()
		stone.name = "ArchStone" + str(i)
		stone.mesh = tools[i].commit()
		stone.material_override = _materials[["stone", "foundation", "sidewalk"][i]]
		portal.add_child(stone)
	for side: float in [-1, 1]:
		for row: int in range(5):
			_box(portal, Vector3(side * 5.53, 0.3 + row * 0.6, -0.55), Vector3(1.25, 0.58, 1.8),
				"stone" if row % 2 == 0 else "foundation")
		_box(portal, Vector3(side * 5.55, 3.04, -0.5), Vector3(1.48, 0.16, 2.12), "ivory")
		_box(portal, Vector3(side * 6.7, 5.15, -0.92), Vector3(1.2, 10.3, 1.6), "foundation")
		# Splayed low retaining wings tie the portal into both grassy shoulders.
		for step: int in range(4):
			_box(portal, Vector3(side * (7.5 + step * 0.78), 1.5 - step * 0.29, 0.1 - step * 0.50),
				Vector3(0.8, 3.0 - step * 0.58, 1.35), "stone")
		_box(portal, Vector3(side * 5.78, 3.78, 0.46), Vector3(0.26, 0.46, 0.16), "metal")
		_box(portal, Vector3(side * 5.78, 3.78, 0.55), Vector3(0.17, 0.29, 0.035), "brass")
	_box(portal, Vector3(0, 10.42, -0.50), Vector3(14.75, 0.22, 2.0), "stone")
	for y: float in [9.45, 9.95]:
		_box(portal, Vector3(0, y, -0.105), Vector3(12.3, 0.025, 0.022), "foundation")
	_box(portal, Vector3(0, 8.92, 0.45), Vector3(0.56, 1.0, 0.25), "ivory")


func _make_tunnel_bore(portal: Node3D) -> void:
	var shell := SurfaceTool.new()
	shell.begin(Mesh.PRIMITIVE_TRIANGLES)
	var end := SurfaceTool.new()
	end.begin(Mesh.PRIMITIVE_TRIANGLES)
	var profile: Array[Vector3] = [Vector3(TUNNEL_HALF_WIDTH, 0.03, 0)]
	for i: int in range(21):
		var angle := PI * i / 20.0
		profile.append(Vector3(cos(angle) * TUNNEL_HALF_WIDTH, TUNNEL_SPRING + sin(angle) * TUNNEL_HALF_WIDTH, 0))
	profile.append(Vector3(-TUNNEL_HALF_WIDTH, 0.03, 0))
	for i: int in range(profile.size() - 1):
		var a: Vector3 = profile[i]
		var b: Vector3 = profile[i + 1]
		var inward := Vector3(a.y - b.y, b.x - a.x, 0).normalized()
		_quad(shell, a, b, b + Vector3.FORWARD * 24, a + Vector3.FORWARD * 24, inward)
		_triangle(end, Vector3(0, 2.0, -24), a + Vector3.FORWARD * 24,
			b + Vector3.FORWARD * 24, Vector3.BACK)
	for entry: Array in [["RecessedBore", shell.commit(), "recess"], ["TunnelDarkness", end.commit(), "tunnel_dark"]]:
		var mesh := MeshInstance3D.new()
		mesh.name = entry[0]
		mesh.mesh = entry[1]
		mesh.material_override = _materials[entry[2]]
		portal.add_child(mesh)
	for depth: float in [6, 13, 20]:
		for side: float in [-1, 1]:
			_box(portal, Vector3(side * 4.84, 2.2, -depth), Vector3(0.12, 0.42, 0.20), "brass")


func _tree(at: Vector3, size: float, variant: int) -> void:
	_cylinder(_world, at + Vector3(0.0, 2.15, 0.0) * size,
		Vector3(0.58, 4.3, 0.58) * size, "trunk")
	for side: float in [-1.0, 1.0]:
		_rod(_world, at + Vector3(0.0, 2.8, 0.0) * size,
			at + Vector3(side * 1.2, 4.7, 0.2) * size, 0.23 * size, "trunk")
	var key: String = "leaf" if variant == 0 else "leaf_light"
	_orb(_world, at + Vector3(0.0, 5.65, 0.0) * size, Vector3(2.25, 2.6, 2.0) * size, key)
	_orb(_world, at + Vector3(-1.25, 4.8, 0.35) * size, Vector3(1.75, 1.9, 1.7) * size, "leaf")
	_orb(_world, at + Vector3(1.35, 5.0, 0.15) * size, Vector3(1.7, 1.85, 1.65) * size, key)
	_orb(_world, at + Vector3(0.1, 4.7, -1.0) * size, Vector3(1.95, 1.6, 1.6) * size, "leaf_dark")
	# A few overlapping leafy shoulders break the large oval crowns at eye level.
	for index: int in range(6):
		var angle := index * TAU / 6.0 + variant * 0.45
		var shoulder := Vector3(cos(angle) * 1.8, 5.4 + 0.65 * sin(angle * 2.0), sin(angle) * 1.4)
		_orb(_world, at + shoulder * size, Vector3(0.84, 0.96, 0.81) * size,
			"leaf_light" if index % 3 == 0 else key)
	var shape := CylinderShape3D.new()
	shape.radius = 0.29 * size
	shape.height = 4.2 * size
	var collider := CollisionShape3D.new()
	collider.shape = shape
	collider.position = at + Vector3(0.0, 2.1 * size, 0.0)
	_obstacles.add_child(collider)


func _hedge(at: Vector3, size: Vector3) -> void:
	_orb(_world, at + Vector3(0.0, size.y * 0.48, 0.0),
		Vector3(size.x * 0.55, size.y * 0.62, size.z * 0.55), "hedge")
	_collision_box(_obstacles, at + Vector3(0.0, size.y * 0.44, 0.0), size * Vector3(0.8, 0.8, 0.8))


func _flower_bed(at: Vector3, width: float, color_key: String) -> void:
	_box(_world, at + Vector3(0.0, 0.045, 0.0), Vector3(width, 0.09, 1.35), "soil")
	for z: float in [-0.68, 0.68]:
		_box(_world, at + Vector3(0.0, 0.11, z), Vector3(width + 0.1, 0.22, 0.12), "stone")
	for index: int in range(9):
		var x: float = -width * 0.41 + index * width * 0.1025
		var z: float = -0.25 if index % 2 == 0 else 0.25
		var stem: Vector3 = at + Vector3(x, 0.3, z)
		_orb(_world, stem, Vector3(0.28, 0.24, 0.27), "leaf")
		for petal: int in range(5):
			var angle: float = petal * TAU / 5.0
			_orb(_world, stem + Vector3(cos(angle) * 0.12, 0.2, sin(angle) * 0.12),
				Vector3(0.11, 0.075, 0.11), color_key)
		_orb(_world, stem + Vector3(0.0, 0.23, 0.0), Vector3.ONE * 0.07, "flower_yellow")


func _mailbox(at: Vector3, color_key: String, hero: bool) -> void:
	_make_mailbox(_world, at, color_key)
	_collision_box(_obstacles, at + Vector3(0.0, 0.8, 0.1), Vector3(0.5, 1.6, 0.7))
	if hero:
		_flower_bed(at + Vector3(0.0, 0.0, -0.65), 1.0, "flower_lilac")


func _make_mailbox(home: Node3D, at: Vector3, color_key: String) -> void:
	_box(home, at + Vector3(0.0, 0.63, 0.0), Vector3(0.15, 1.26, 0.15), "ivory")
	_box(home, at + Vector3(0.0, 1.22, 0.14), Vector3(0.18, 0.1, 0.68), "ivory")
	_box(home, at + Vector3(0.0, 1.42, 0.08), Vector3(0.48, 0.35, 0.7), color_key)
	_orb(home, at + Vector3(0.0, 1.58, 0.08), Vector3(0.24, 0.16, 0.35), color_key)
	_box(home, at + Vector3(0.0, 1.43, 0.44), Vector3(0.35, 0.24, 0.025), "ivory")
	_box(home, at + Vector3(0.0, 1.49, 0.46), Vector3(0.13, 0.025, 0.028), "brass")
	_box(home, at + Vector3(0.27, 1.66, 0.0), Vector3(0.035, 0.35, 0.035), "door")
	_box(home, at + Vector3(0.27, 1.8, 0.1), Vector3(0.04, 0.13, 0.23), "door")


func _street_lamp(at: Vector3) -> void:
	_cylinder(_world, at + Vector3(0.0, 0.14, 0.0), Vector3(0.4, 0.28, 0.4), "metal")
	_cylinder(_world, at + Vector3(0.0, 2.35, 0.0), Vector3(0.12, 4.7, 0.12), "metal")
	_box(_world, at + Vector3(0.0, 4.6, 0.0), Vector3(0.38, 0.55, 0.38), "ivory")
	_box(_world, at + Vector3(0.0, 4.91, 0.0), Vector3(0.52, 0.1, 0.52), "metal")
	for x: float in [-0.2, 0.2]:
		for z: float in [-0.2, 0.2]:
			_box(_world, at + Vector3(x, 4.6, z), Vector3(0.045, 0.6, 0.045), "metal")
	_orb(_world, at + Vector3(0.0, 5.05, 0.0), Vector3.ONE * 0.09, "brass")
	_collision_box(_obstacles, at + Vector3(0.0, 2.3, 0.0), Vector3(0.25, 4.6, 0.25))


func _fence(a: Vector3, b: Vector3) -> void:
	var distance: float = a.distance_to(b)
	var direction: Vector3 = (b - a).normalized()
	var yaw: float = -atan2(direction.z, direction.x)
	var count: int = ceili(distance / 0.34)
	for index: int in range(count + 1):
		var at: Vector3 = a.lerp(b, float(index) / count)
		_batch(_world, "picket", "white", Transform3D(
			Basis(Vector3.UP, yaw) * Basis.from_scale(Vector3(0.135, 1.18, 0.065)), at))
	for y: float in [0.34, 0.82]:
		_beam(_world, a + Vector3.UP * y, b + Vector3.UP * y, 0.075, "ivory")
	var posts: int = maxi(1, ceili(distance / 2.6))
	for index: int in range(posts + 1):
		var at: Vector3 = a.lerp(b, float(index) / posts)
		_box(_world, at + Vector3.UP * 0.65, Vector3(0.18, 1.3, 0.18), "white")
		_box(_world, at + Vector3.UP * 1.28, Vector3(0.25, 0.09, 0.25), "ivory")
	_collision_box(_obstacles, (a + b) * 0.5 + Vector3.UP * 0.6,
		Vector3(distance + 0.12, 1.2, 0.16), Vector3(0.0, yaw, 0.0))


func _porch_rail(parent: Node3D, a: Vector3, b: Vector3) -> void:
	for y: float in [0.16, 0.85]:
		_beam(parent, a + Vector3.UP * y, b + Vector3.UP * y, 0.075, "ivory")
	var count: int = maxi(2, ceili(a.distance_to(b) / 0.22))
	for index: int in range(1, count):
		_box(parent, a.lerp(b, float(index) / count) + Vector3.UP * 0.48,
			Vector3(0.045, 0.68, 0.045), "white")


func _window(parent: Node3D, at: Vector3, width: float, height: float,
		shutter: String, yaw: float = 0.0, shutters: bool = true) -> void:
	_detail(parent, at, Vector3.ZERO, Vector3(width + 0.22, height + 0.22, 0.14), "ivory", yaw)
	_detail(parent, at, Vector3(0.0, 0.0, 0.084), Vector3(width, height, 0.07), "recess", yaw)
	_detail(parent, at, Vector3(0.0, 0.0, 0.126), Vector3(width - 0.1, height - 0.1, 0.018), "glass", yaw)
	_detail(parent, at, Vector3(-width * 0.2, height * 0.21, 0.139),
		Vector3(width * 0.36, height * 0.37, 0.012), "glass_light", yaw)
	_detail(parent, at, Vector3(width * 0.21, -height * 0.21, 0.139),
		Vector3(width * 0.35, height * 0.36, 0.012), "glass_light", yaw)
	_detail(parent, at, Vector3(-width * 0.32, height * 0.28, 0.15),
		Vector3(0.035, height * 0.26, 0.012), "glass_glint", yaw)
	_detail(parent, at, Vector3(0.0, 0.0, 0.16), Vector3(0.055, height, 0.045), "ivory", yaw)
	_detail(parent, at, Vector3(0.0, 0.0, 0.16), Vector3(width, 0.055, 0.045), "ivory", yaw)
	_detail(parent, at, Vector3(0.0, -height * 0.5 - 0.1, 0.09),
		Vector3(width + 0.4, 0.12, 0.32), "white", yaw)
	_detail(parent, at, Vector3(0.0, height * 0.5 + 0.13, 0.05),
		Vector3(width + 0.4, 0.12, 0.22), "white", yaw)
	if shutters:
		for side: float in [-1.0, 1.0]:
			var offset := Vector3(side * (width * 0.5 + 0.29), 0.0, 0.045)
			_detail(parent, at, offset, Vector3(0.31, height + 0.02, 0.12), shutter, yaw)
			for index: int in range(6):
				_detail(parent, at, offset + Vector3(0.0, -height * 0.38 + index * height * 0.15, 0.069),
					Vector3(0.25, 0.025, 0.03), "ivory", yaw)


func _round_window(parent: Node3D, at: Vector3) -> void:
	_cylinder(parent, at, Vector3(1.02, 0.12, 1.02), "ivory", Vector3(PI / 2.0, 0.0, 0.0))
	_cylinder(parent, at + Vector3(0.0, 0.0, 0.08), Vector3(0.77, 0.06, 0.77), "glass", Vector3(PI / 2.0, 0.0, 0.0))
	_box(parent, at + Vector3(0.0, 0.0, 0.13), Vector3(0.065, 0.78, 0.05), "ivory")
	_box(parent, at + Vector3(0.0, 0.0, 0.13), Vector3(0.78, 0.065, 0.05), "ivory")


func _gable(parent: Node3D, at: Vector3, width: float, depth: float,
		rise: float, wall: String, roof: String, yaw: float = 0.0) -> void:
	var turn := Basis(Vector3.UP, yaw)
	_batch(parent, "gable_ends", wall, Transform3D(turn.scaled_local(Vector3(width, rise, depth)), at))
	var half_width: float = width * 0.5 + 0.27
	var half_depth: float = depth * 0.5 + 0.25
	for side: float in [-1.0, 1.0]:
		var a: Vector3 = at + turn * Vector3(side * half_width, -0.13, half_depth)
		var b: Vector3 = at + turn * Vector3(0.0, rise + 0.1, half_depth)
		var c: Vector3 = at + turn * Vector3(0.0, rise + 0.1, -half_depth)
		var d: Vector3 = at + turn * Vector3(side * half_width, -0.13, -half_depth)
		_roof_plane(parent, a, b, c, d, roof)
		_beam(parent, a, b, 0.14, "ivory")
		_beam(parent, d, c, 0.14, "ivory")
		_beam(parent, a, d, 0.13, "ivory")
		for index: int in range(1, 7):
			var ratio: float = float(index) / 7.0
			_beam(parent, a.lerp(b, ratio) + Vector3.UP * 0.025,
				d.lerp(c, ratio) + Vector3.UP * 0.025, 0.025, "roof_edge")
	_beam(parent, at + turn * Vector3(0.0, rise + 0.12, half_depth),
		at + turn * Vector3(0.0, rise + 0.12, -half_depth), 0.12, roof)


func _roof_plane(parent: Node3D, a: Vector3, b: Vector3, c: Vector3,
		d: Vector3, material: String) -> void:
	var along := b - a
	var across := d - a
	var normal := across.cross(along).normalized()
	if normal.y < 0.0:
		normal = -normal
	# All roof panels are rectangles. A shared box supplies fascia and soffit as
	# well as the slope, including the underside visible during lift.
	if along.cross(normal).dot(across) < 0:
		across = -across
	_batch(parent, "box", material, Transform3D(Basis(along, normal * 0.12, across),
		(a + b + c + d) * 0.25 - normal * 0.06))


func _triangle(tool: SurfaceTool, a: Vector3, b: Vector3, c: Vector3, normal: Vector3) -> void:
	# Godot front faces have clockwise winding; explicit normals keep flat roofs crisp.
	tool.set_normal(normal)
	tool.add_vertex(a)
	if (b - a).cross(c - a).dot(normal) > 0.0:
		tool.add_vertex(c)
		tool.add_vertex(b)
	else:
		tool.add_vertex(b)
		tool.add_vertex(c)


func _quad(tool: SurfaceTool, a: Vector3, b: Vector3, c: Vector3,
		d: Vector3, normal: Vector3) -> void:
	_triangle(tool, a, b, c, normal)
	_triangle(tool, a, c, d, normal)


func _detail(parent: Node3D, at: Vector3, offset: Vector3, size: Vector3,
		material: String, yaw: float) -> void:
	_box(parent, at + Basis(Vector3.UP, yaw) * offset, size, material, Vector3(0.0, yaw, 0.0))


func _box(parent: Node3D, at: Vector3, size: Vector3, material: String,
		rotation: Vector3 = Vector3.ZERO) -> void:
	_batch(parent, "box", material, Transform3D(Basis.from_euler(rotation) * Basis.from_scale(size), at))


func _orb(parent: Node3D, at: Vector3, radii: Vector3, material: String) -> void:
	_batch(parent, "orb", material, Transform3D(Basis.IDENTITY.scaled(radii), at))


func _cylinder(parent: Node3D, at: Vector3, size: Vector3, material: String,
		rotation: Vector3 = Vector3.ZERO) -> void:
	_batch(parent, "cylinder", material, Transform3D(Basis.from_euler(rotation) * Basis.from_scale(size), at))


func _beam(parent: Node3D, a: Vector3, b: Vector3, width: float, material: String) -> void:
	var direction: Vector3 = (b - a).normalized()
	var basis := Basis(Quaternion(Vector3.UP, direction))
	_batch(parent, "box", material, Transform3D(basis * Basis.from_scale(Vector3(width, a.distance_to(b), width)), (a + b) * 0.5))


func _rod(parent: Node3D, a: Vector3, b: Vector3, width: float, material: String) -> void:
	var basis := Basis(Quaternion(Vector3.UP, (b - a).normalized()))
	_batch(parent, "cylinder", material, Transform3D(basis * Basis.from_scale(Vector3(width, a.distance_to(b), width)), (a + b) * 0.5))


func _batch(parent: Node3D, mesh_key: String, material_key: String, pose: Transform3D) -> void:
	if parent == _lot:
		pose = _lot.transform * pose
		parent = _street_batch
	var key: String = str(parent.get_instance_id()) + ":" + mesh_key + ":" + material_key
	if not _batches.has(key):
		var transforms: Array[Transform3D] = []
		_batches[key] = {"parent": parent, "mesh": mesh_key, "material": material_key, "poses": transforms}
	var poses: Array[Transform3D] = _batches[key]["poses"]
	poses.append(pose)


func _flush_batches() -> void:
	for key: String in _batches:
		var batch: Dictionary = _batches[key]
		var poses: Array[Transform3D] = batch["poses"]
		var mesh := MultiMesh.new()
		mesh.transform_format = MultiMesh.TRANSFORM_3D
		mesh.mesh = _meshes[batch["mesh"]]
		mesh.instance_count = poses.size()
		for index: int in range(poses.size()):
			mesh.set_instance_transform(index, poses[index])
		var instance := MultiMeshInstance3D.new()
		instance.name = "Batch_" + str(batch["mesh"]) + "_" + str(batch["material"])
		instance.multimesh = mesh
		instance.material_override = _materials[batch["material"]]
		if batch["material"] == "cloud":
			instance.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		var parent: Node3D = batch["parent"]
		parent.add_child(instance)
	_batches.clear()


func _collision_box(parent: StaticBody3D, at: Vector3, size: Vector3,
		rotation: Vector3 = Vector3.ZERO) -> void:
	var shape := BoxShape3D.new()
	shape.size = size
	var collision := CollisionShape3D.new()
	collision.position = at
	collision.rotation = rotation
	collision.shape = shape
	parent.add_child(collision)
