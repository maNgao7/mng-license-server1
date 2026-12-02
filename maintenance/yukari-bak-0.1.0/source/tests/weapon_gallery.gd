extends SceneTree

func _initialize() -> void:
	_run.call_deferred()

func _run() -> void:
	root.mode = Window.MODE_WINDOWED
	root.size = Vector2i(1280, 800)
	var layout := GridContainer.new()
	layout.columns = 3
	layout.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	root.add_child(layout)
	for tier in range(preload("res://mod/flight_state.gd").WEAPON_NAMES.size()):
		var view := SubViewport.new()
		view.size = Vector2i(410, 335)
		view.own_world_3d = true
		view.render_target_update_mode = SubViewport.UPDATE_ALWAYS
		var holder := SubViewportContainer.new()
		holder.custom_minimum_size = Vector2(414, 340)
		layout.add_child(holder)
		holder.add_child(view)
		var model: Node3D = load("res://mod/toy_blaster.gd").MODELS[tier].instantiate()
		view.add_child(model)
		var world := WorldEnvironment.new()
		var environment := Environment.new()
		environment.background_mode = Environment.BG_COLOR
		environment.background_color = Color("142630")
		environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
		environment.ambient_light_color = Color("bed0e0")
		environment.ambient_light_energy = 0.5
		world.environment = environment
		view.add_child(world)
		var light := DirectionalLight3D.new()
		light.rotation_degrees = Vector3(-35, -25, 0)
		light.light_energy = 1.2
		view.add_child(light)
		var camera := Camera3D.new()
		camera.position = Vector3(2.2, 1.05, -2.1)
		camera.fov = 48
		view.add_child(camera)
		camera.look_at(Vector3(0, -0.13, -0.25))
	await create_timer(1.0).timeout
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png("res://qa/weapon-gallery.png")
	quit()
