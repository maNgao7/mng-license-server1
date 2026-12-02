extends SceneTree

const Rules = preload("res://mod/flight_state.gd")
var checks: Array[Dictionary] = []
var shots: Array[Dictionary] = []

func _initialize() -> void:
	_run.call_deferred()

func _check(condition: bool, name: String) -> void:
	checks.append({"name": name, "passed": condition})

func _run() -> void:
	create_timer(45.0).timeout.connect(func(): quit(2))
	var game = load("res://mod/main.tscn").instantiate()
	var prefix := "user://aim-qa-%d" % OS.get_process_id()
	game._settings_file = prefix + "-settings.json"
	game._wins_file = prefix + "-wins.json"
	root.add_child(game)
	current_scene = game
	game.set_process(false)
	game.set_physics_process(false)
	await create_timer(0.7).timeout
	var player = game.player
	player.set_process(false)
	player.set_physics_process(false)
	player.global_position = Vector3(0, 55, 18)
	player.rotation.y = 0.6
	player.camera.rotation.x = -0.15
	player.resume_controls()
	game.cloud.set_physics_process(false)
	player.aim_cloud = null
	player.pellet_fired.connect(func(origin: Vector3, direction: Vector3, tier: int): shots.append({"origin": origin, "direction": direction, "tier": tier}))
	var wall := StaticBody3D.new()
	var collision := CollisionShape3D.new()
	var shape := BoxShape3D.new()
	shape.size = Vector3(32, 32, 0.04)
	collision.shape = shape
	wall.add_child(collision)
	game.add_child(wall)
	for viewport_size in [Vector2i(1280, 720), Vector2i(1000, 800)]:
		root.content_scale_size = viewport_size
		await process_frame
		var screen_center: Vector2 = player.camera.get_viewport().get_visible_rect().size * 0.5
		_check(game._crosshair.get_global_rect().get_center().distance_to(screen_center) < 0.01, "Visible reticle centered at %s" % viewport_size)
		for fov in [56.0, 80.0]:
			player.camera.fov = fov
			for distance in [0.35, 2.0, 12.0, 70.0]:
				wall.global_basis = player.camera.global_basis
				wall.global_position = player.camera.global_position - player.camera.global_basis.z * distance
				await physics_frame
				await physics_frame
				var expected_surface: Vector3 = player.camera.global_position - player.camera.global_basis.z * (distance - 0.02)
				_check(player.aim_point().distance_to(expected_surface) < 0.015, "Crosshair ray sees solid target at %.2fm / FOV%d" % [distance, fov])
				for tier in range(preload("res://mod/flight_state.gd").WEAPON_NAMES.size()):
					player.tier = tier
					player.change_weapon()
					player.blaster_cooldown.stop()
					shots.clear()
					Input.action_press("shoot")
					player.action_shoot()
					Input.action_release("shoot")
					_check(shots.size() == Rules.PELLETS[tier], "One trigger emits every configured bore tier%d at %.2fm" % [tier, distance])
					# Check every real ray, including both shotgun cones and all six
					# war-machine bores, against the same accurately placed wall.
					var aimed_shots: Array = shots
					var crossings: Array[Vector3] = []
					for index in range(aimed_shots.size()):
						var shot: Dictionary = aimed_shots[index]
						var normal: Vector3 = player.camera.global_basis.z
						var travel: float = (expected_surface - shot.origin).dot(normal) / shot.direction.dot(normal)
						var crossing: Vector3 = shot.origin + shot.direction * travel
						var screen_hit: Vector2 = player.camera.unproject_position(crossing)
						crossings.append(crossing)
						var per_bore: int = 32 if tier in [3, 4] else 3 if tier == 7 else 1
						if tier in [3, 4, 7] and index % per_bore != 0:
							# Scatter is an angular cone around this bore's aimed ray,
							# including close walls and a muzzle offset from the camera.
							var primary: Vector3 = shots[index - index % per_bore].direction
							var scatter: float = 0.085 if tier == 3 else 0.04 if tier == 4 else 0.024
							_check(primary.angle_to(shot.direction) <= asin(scatter) + 0.0001, "Pellet%d remains inside its own muzzle's scatter cone tier%d at %.2fm" % [index, tier, distance])
						elif tier in [4, 6, 7, 9]:
							var radius: float = (distance - 0.02) * Rules.SPREAD[tier]
							_check(travel > 0 and crossing.distance_to(expected_surface) <= radius * (1.4 if tier == 7 else 1.05) + 0.0001,
								"Offset bore%d stays inside the desired view cone tier%d %.2fm FOV%d %s" % [index, tier, distance, fov, viewport_size])
						else:
							_check(travel > 0 and screen_hit.distance_to(screen_center) < 0.15, "Emitted bore%d reaches reticle tier%d %.2fm FOV%d %s" % [index, tier, distance, fov, viewport_size])
						var clearance := PhysicsRayQueryParameters3D.create(player.camera.global_position, shot.origin, 1, [player.get_rid()])
						var impact := PhysicsRayQueryParameters3D.create(shot.origin, crossing + shot.direction * 0.05, 1, [player.get_rid()])
						var wall_hit: Dictionary = player.get_world_3d().direct_space_state.intersect_ray(impact)
						_check(player.get_world_3d().direct_space_state.intersect_ray(clearance).is_empty() and not wall_hit.is_empty() and wall_hit.collider == wall and wall_hit.position.distance_to(crossing) < 0.015,
							"Bore%d starts before the nearby wall and its path meets that wall tier%d %.2fm" % [index, tier, distance])
					if tier in [4, 6, 7, 9] and crossings.size() == Rules.PELLETS[tier]:
						var per_bore: int = 32 if tier == 4 else 3 if tier == 7 else 1
						var distinct: bool = true
						for bore in range(int(shots.size() / per_bore)):
							for other in range(bore):
								distinct = distinct and shots[bore * per_bore].origin.distance_to(shots[other * per_bore].origin) > 0.001 and crossings[bore * per_bore].distance_to(crossings[other * per_bore]) > (distance - 0.02) * Rules.SPREAD[tier] * 0.1
						_check(distinct, "Tier%d uses distinct physical bores and target lanes at %.2fm" % [tier, distance])
				game.pellets.clear()
				game.rockets.clear()
	var result := {"passed": checks.all(func(check): return check.passed), "checks": checks, "syntheticOnly": true}
	var file := FileAccess.open(game._qa_path("aim.json"), FileAccess.WRITE)
	file.store_string(JSON.stringify(result, "  "))
	file.close()
	print("BALLOON_AIM ", JSON.stringify(result))
	game._preferences_timer.stop()
	for suffix in ["-settings.json", "-settings.json.tmp", "-wins.json", "-wins.json.tmp"]:
		if FileAccess.file_exists(prefix + suffix):
			DirAccess.remove_absolute(ProjectSettings.globalize_path(prefix + suffix))
	await game._quit_cleanly(0 if result.passed else 1)
