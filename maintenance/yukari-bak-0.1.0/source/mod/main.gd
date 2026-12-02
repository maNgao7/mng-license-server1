extends Node3D
signal action_applied(action: String, amount: int, source: String)

const Rules = preload("res://mod/flight_state.gd")
const Cloud = preload("res://mod/balloon_cloud.gd")
const Pellets = preload("res://mod/pellet_pool.gd")
const Rockets = preload("res://mod/rocket_pool.gd")
const Neighborhood = preload("res://mod/neighborhood.gd")
const PlayerScript = preload("res://mod/balloon_player.gd")
const BalloonBurst = preload("res://mod/balloon_burst.gd")
const WindOverlay = preload("res://mod/wind_overlay.gd")
const LoadingScreen = preload("res://mod/loading_screen.gd")
const AltitudeMeter = preload("res://mod/altitude_meter.gd")
const BalloonCounter = preload("res://mod/balloon_counter.gd")
const WeaponProgressHud = preload("res://mod/weapon_progress_hud.gd")
const ActionNotifications = preload("res://mod/action_notifications.gd")
const BalloonAddEffect = preload("res://mod/balloon_add_effect.gd")
const GiftPicker = preload("res://mod/gift_picker.gd")
const Preferences = preload("res://mod/game_preferences.gd")
const SettingsPanel = preload("res://mod/settings_panel.gd")
const GiftImageDownload = preload("res://mod/gift_image_download.gd")
const Reticle = preload("res://mod/reticle.gd")
const HomeReturn = preload("res://mod/home_return.gd")
const HomeCountdown = preload("res://mod/home_countdown.gd")
const ElderNeighbor = preload("res://mod/elder_neighbor.gd")
const WaitingSpouse = preload("res://mod/waiting_spouse.gd")
const InteractionsPanel = preload("res://mod/interactions_panel.gd")
const InteractionSettings = preload("res://mod/interaction_settings.gd")
const ActionTester = preload("res://mod/action_tester.gd")
const OctopusHelpers = preload("res://mod/octopus_helpers.gd")
const ActionFx = preload("res://mod/balloon_action_fx.gd")
const ACTIONS := Rules.ACTIONS
const ACTION_LABELS := ["Balon ekle", "Balon patlat", "Silah yükselt", "Silah düşür", "Yardımcı çağır", "Hepsini patlat", "Baştan başlat", "WIN +1"]
const SETTINGS_FILE := "user://settings-v1.json"
const INSTALL_DEFAULTS_FILE := "res://mod/art/install-defaults.json"
const MAX_WINS := 1000000000
var _settings_file := SETTINGS_FILE
var state = Rules.new()
var cloud: Node3D
var pellets: Node3D
var rockets: Node3D
var helpers: Node3D
var _action_tester: VBoxContainer
var _last_helper_applied := 0
var action_fx: Node3D
var _pending_animations: Dictionary = {}
var _animation_ids: Dictionary = {}
var _manual_tests: Dictionary = {}
var _action_sequence := 0
var _forced_win := false
var _win_landing_from := 0.0
var _win_landing_elapsed := 0.0
var burst_effect: Node3D
var _wind_overlay: Control
var house: Node3D
var player: CharacterBody3D
var overview: Camera3D
var overview_active := false
var _hud: Control
var _counter: Label
var _balloon_counter: Control
var _height: Label
var _altitude_meter: Control
var _weapon: Label
var _weapon_progress: Control
var _notifications: Control
var addition_effect: Node3D
var _connection: Label
var _panel_status: Label
var _toast: Label
var _panel: Control
var _name_input: LineEdit
var _gift_selects: Array[Button] = []
var _action_selects: Array[OptionButton] = []
var _rule_box: VBoxContainer
var _picker: Control
var _editing_gift := 0
var _amounts: Array[SpinBox] = []
var _settings: Dictionary = {}
var _gift_catalog: Array = []
var _ws := WebSocketPeer.new()
var _socket_retry := 0.0
var _was_open := false
var _requested_live := ""
var _launch_username := ""
var _ui_clock := 0.0
var _notice_clock := 0.0
var _hit_clock := 0.0
var _crosshair: Control
var _settings_panel: Control
var _gift_image_download: FileDialog
var _preferences: Dictionary = Preferences.DEFAULTS.duplicate()
var _preferences_timer: Timer
var home = HomeReturn.new()
var neighbor: Node3D
var spouse: Node3D
var reunion_neighbor: Node3D
var _home_countdown: Control
var _door_hinge: Node3D
var _wins_label: Label
var _wins := 0
var _wins_file := "user://home-wins-v1.json"
var _deferred_actions: Array[Dictionary] = []
var _deferred_ids: Dictionary = {}
var _interaction_values: Dictionary = InteractionSettings.DEFAULTS.duplicate(true)
var _interactions_panel: Control
var _rule_tabs: TabContainer
var _story_label: Label
var _story_clock := 9.0
const POP_SOUND := preload("res://mod/art/audio/balloon-burst.wav")
const BUBBLE_SOUND := preload("res://mod/art/audio/bubble-add.wav")
var _pop_sounds: Array[AudioStreamPlayer3D] = []
var _bubble_sounds: Array[AudioStreamPlayer] = []
var _bubble_index := 0
var _pending_bubbles := 0
var _bubble_clock := 0.0
var _bubble_batch_size := 1
var _pop_index := 0
var _pending_pop_count := 0
var _pending_pop_boost := 0.0
var _pending_pop_point := Vector3.ZERO
var _quitting := false
var _warming := false
var _window_size := Vector2i(1280, 800)
var _hit_hud_pending := false
var _pending_bulk_actions: Dictionary = {}
var _hit_visual_frame := -1
var _hit_visual_count := 0

var startup_marks: Dictionary = {}

func _startup_mark(stage: String) -> void:
	startup_marks[stage] = Time.get_ticks_usec() / 1000.0
	print("STARTUP_STAGE ", stage, " ", startup_marks[stage])

func _ready() -> void:
	_startup_mark("build_begin")
	_warming = DisplayServer.get_name() != "headless"
	if _warming:
		set_process(false)
		set_process_input(false)
		set_process_unhandled_key_input(false)
	get_window().unresizable = false
	get_window().borderless = false
	get_window().content_scale_aspect = Window.CONTENT_SCALE_ASPECT_EXPAND
	get_tree().auto_accept_quit = false
	var world := Neighborhood.new()
	add_child(world)
	var built: Dictionary = world.build()
	_startup_mark("world_built")
	house = built.house
	house.position.y = state.height
	_door_hinge = house.find_child("FrontDoorHinge", true, false)
	neighbor = ElderNeighbor.new()
	add_child(neighbor)
	neighbor.position = Vector3(3, 0.1, 0.2)
	spouse = WaitingSpouse.new()
	house.add_child(spouse)
	spouse.position = Vector3(2.05, 4.48, 3.65)
	var waiting_direction: Vector3 = spouse.face_position() - neighbor.global_position
	neighbor.rotation.y = atan2(waiting_direction.x, waiting_direction.z)
	reunion_neighbor = ElderNeighbor.new()
	house.add_child(reunion_neighbor)
	reunion_neighbor.position = Vector3(1.79, 3.82, 3.10)
	reunion_neighbor.scale = Vector3.ONE * 0.95
	reunion_neighbor.rotation.y = 0.20
	reunion_neighbor.set_window_bust(true)
	reunion_neighbor.visible = false
	_startup_mark("characters_built")
	cloud = Cloud.new()
	built.balloon_anchor.add_child(cloud)
	cloud.set_count(state.balloons)
	cloud.blast_applied.connect(_on_bulk_blast_applied)
	_startup_mark("balloons_built")
	_load_settings()
	_read_launch_intent()
	if "--qa-capture" in OS.get_cmdline_user_args():
		_wins_file = "user://home-wins-capture-isolated.json"
	else:
		_load_wins()
	_build_ui()
	_preferences_timer = Timer.new()
	_preferences_timer.one_shot = true
	_preferences_timer.wait_time = 0.3
	_preferences_timer.timeout.connect(_save_preferences)
	add_child(_preferences_timer)
	_apply_preferences(true)
	_startup_mark("ui_built")
	player = preload("res://objects/player.tscn").instantiate()
	player.set_script(PlayerScript)
	player.aim_cloud = cloud
	player.weapons.assign([preload("res://weapons/blaster-repeater.tres"), preload("res://weapons/blaster.tres")])
	var hidden_reticle := TextureRect.new()
	hidden_reticle.visible = false
	_hud.add_child(hidden_reticle)
	player.crosshair = hidden_reticle
	player.position = built.spawn_position
	player.position.y += state.height
	if state.height > 0.0:
		player._set_flying(true)
	player.pellet_fired.connect(_on_pellet_fired)
	add_child(player)
	player.get_node("Head/Camera/SubViewportContainer").sync_output()
	player.camera.look_at(house.global_position + Vector3(0, 14, 0))
	player.rotation_target.x = player.camera.rotation.x
	get_window().focus_exited.connect(func(): player.set_window_focused(false))
	get_window().focus_entered.connect(func(): player.set_window_focused(true))
	if DisplayServer.get_name() != "headless":
		player.set_window_focused(get_window().has_focus())
	pellets = Pellets.new()
	pellets.cloud = cloud
	pellets.player = player
	add_child(pellets)
	pellets.balloon_hit.connect(_on_balloon_hit)
	rockets = Rockets.new()
	rockets.cloud = cloud
	rockets.player = player
	add_child(rockets)
	rockets.balloon_hit.connect(_on_balloon_hit)
	helpers = OctopusHelpers.new()
	helpers.house = house
	helpers.cloud = cloud
	helpers.pellets = pellets
	helpers.portraits = _notifications._portraits
	helpers.duration_seconds = float(_preferences.helper_duration)
	add_child(helpers)
	burst_effect = BalloonBurst.new()
	add_child(burst_effect)
	addition_effect = BalloonAddEffect.new()
	add_child(addition_effect)
	action_fx = ActionFx.new()
	action_fx.cloud = cloud
	action_fx.impact.connect(_on_action_impact)
	add_child(action_fx)
	overview = Camera3D.new()
	overview.fov = 62.0
	overview.far = 2000.0
	add_child(overview)
	# Give the overview a valid high-altitude pose before its first rendered
	# frame. Waiting for the first physics tick leaves it at the world origin
	# and warms effects on the ground, outside the actual opening camera.
	overview.global_position = Vector3(25, 19 + state.height, 29)
	overview.look_at(Vector3(0, 8 + state.height, -8))
	for n in range(8):
		var sound := AudioStreamPlayer3D.new()
		sound.bus = &"Balon"
		sound.unit_size = 32.0
		sound.max_db = 0.0
		add_child(sound)
		_pop_sounds.append(sound)
		var bubble := AudioStreamPlayer.new()
		bubble.stream = BUBBLE_SOUND
		bubble.bus = &"Balon"
		bubble.volume_db = -6.0
		add_child(bubble)
		_bubble_sounds.append(bubble)
	player.flight_changed.connect(func(flying: bool): _notice("Uçuş açık · SPACE yüksel · CTRL alçal · SHIFT hızlan" if flying else "Uçuş kapalı"))
	_update_hud()
	_startup_mark("build_complete")
	if DisplayServer.get_name() != "headless":
		_warming = true
		_warm_scene.call_deferred()
	if "--qa-smoke" in OS.get_cmdline_user_args():
		_run_smoke.call_deferred()
	if "--qa-capture" in OS.get_cmdline_user_args():
		_capture_preview.call_deferred()
	if "--qa-performance" in OS.get_cmdline_user_args():
		_run_performance.call_deferred()

func _physics_process(delta: float) -> void:
	if _warming:
		return
	_play_bubbles(delta)
	if _pending_pop_count > 0:
		_play_pending_pop()
	var previous_phase: String = home.phase
	if _forced_win and home.phase != "locked":
		_win_landing_elapsed += clampf(delta, 0.0, 0.25)
		state.height = lerpf(_win_landing_from, 0.0, smoothstep(0.0, 1.0, minf(1.0, _win_landing_elapsed / 2.0)))
		state.vertical_speed = 0.0
	elif home.phase == "locked":
		state.height = 0.0
		state.vertical_speed = 0.0
	else:
		state.step(delta)
	# A few surviving balloons must not arm the grounded return through the
	# height tolerance (the old 120-balloon dead zone started it too early).
	var home_target: float = maxf(0.002, state.target_height()) if state.balloons > 0 else 0.0
	home.advance(state.height, home_target, delta)
	if home.phase in ["returning", "resuming"] and state.height <= 0.08:
		state.height = 0.0
		state.vertical_speed = 0.0
	if home.phase == "locked" and previous_phase != "locked":
		pellets.clear()
		rockets.clear()
		helpers.clear()
		if not _forced_win:
			_wins = mini(_wins + 1, MAX_WINS)
			_save_wins()
	_update_neighbor(delta)
	if home.reset_requested:
		_begin_next_round()
	if is_instance_valid(house):
		house.position.y = state.height
	if _forced_win:
		_update_win_camera(delta)
	elif overview_active:
		overview.global_position = Vector3(25, 19 + state.height, 29)
		overview.look_at(Vector3(0, 8 + state.height, -8))

func _process(delta: float) -> void:
	_ui_clock += delta
	_notice_clock = maxf(0, _notice_clock - delta)
	_hit_clock = maxf(0, _hit_clock - delta)
	_story_clock = maxf(0.0, _story_clock - delta)
	_wind_overlay.visible = not _panel.visible and not _settings_panel.visible
	_wind_overlay.strength = 0.40 + minf(0.45, state.height / 180.0)
	_story_label.visible = _story_clock > 0.0 and home.phase == "waiting" and not _panel.visible and not _settings_panel.visible and _notifications._cards.is_empty()
	if is_instance_valid(_crosshair):
		_crosshair.modulate = Color("ffcf67") if _hit_clock > 0 else Color.WHITE
	if is_instance_valid(_home_countdown):
		_home_countdown.present(home.phase, home.progress(), home.remaining(), _wins)
	if _ui_clock >= 0.1:
		_ui_clock = 0
		_update_hud()
	_poll_bridge(delta)

func _unhandled_key_input(event: InputEvent) -> void:
	if not event is InputEventKey or not event.pressed or event.echo:
		return
	if event.keycode == KEY_B:
		_set_settings_panel(false, false)
		_set_panel(not _panel.visible)
		get_viewport().set_input_as_handled()
	elif event.keycode == KEY_TAB and not _panel.visible and not _settings_panel.visible and not _forced_win:
		overview_active = not overview_active
		overview.current = overview_active
		player.camera.current = not overview_active
		player.get_node("Head/Camera/SubViewportContainer").visible = not overview_active
		player.set_blocked(overview_active)

func _input(event: InputEvent) -> void:
	if not event is InputEventKey or not event.pressed or event.echo:
		return
	if event.keycode == KEY_F11:
		_toggle_window_mode()
	elif event.keycode == KEY_ESCAPE:
		if is_instance_valid(_picker) and _picker.visible:
			_picker.hide()
		elif is_instance_valid(_panel) and _panel.visible:
			_set_panel(false)
		else:
			_set_settings_panel(not _settings_panel.visible)
	else:
		return
	get_viewport().set_input_as_handled()

func _toggle_window_mode() -> void:
	var window := get_window()
	if window.mode in [Window.MODE_FULLSCREEN, Window.MODE_EXCLUSIVE_FULLSCREEN, Window.MODE_MAXIMIZED]:
		_preferences.window_mode = "window"
		_preferences.window_maximized = false
	else:
		_window_size = window.size
		_preferences.window_mode = "window"
		_preferences.window_maximized = true
	_apply_window_mode()
	_settings_panel.load_values(_preferences)
	_preferences_timer.start()
	if is_instance_valid(player):
		player.release_cursor()

func _apply_window_mode() -> void:
	if DisplayServer.get_name() == "headless":
		return
	var window := get_window()
	window.unresizable = false
	window.borderless = false
	window.mode = Preferences.engine_window_mode(_preferences)
	if window.mode == Window.MODE_WINDOWED:
		var screen := DisplayServer.screen_get_usable_rect(window.current_screen)
		window.size = _window_size.min(screen.size - Vector2i(20, 48))
		window.position = screen.position + (screen.size - window.size) / 2

func _apply_preferences(include_window: bool = false) -> void:
	if is_instance_valid(helpers):
		helpers.duration_seconds = float(_preferences.helper_duration)
	for pair in [["Atış", "shot_volume", -1.5], ["Efekt", "effect_volume", 0.0]]:
		var bus := AudioServer.get_bus_index(pair[0])
		var volume: float = _preferences[pair[1]] / 100.0
		AudioServer.set_bus_mute(bus, volume <= 0.0)
		AudioServer.set_bus_volume_db(bus, linear_to_db(maxf(0.0001, volume)) + pair[2])
	var quality: String = _preferences.quality
	get_viewport().msaa_3d = Viewport.MSAA_DISABLED if quality == "low" else Viewport.MSAA_2X if quality == "medium" else Viewport.MSAA_4X
	get_viewport().scaling_3d_scale = 1.0
	get_viewport().anisotropic_filtering_level = Viewport.ANISOTROPY_16X if quality == "high" else Viewport.ANISOTROPY_4X
	RenderingServer.directional_shadow_atlas_set_size(8192 if quality == "high" else 2048, true)
	if is_instance_valid(player):
		player.get_node("Head/Camera/SubViewportContainer").sync_output()
	var sun := find_child("LateMorningSun", true, false) as DirectionalLight3D
	if sun != null:
		sun.shadow_enabled = quality != "low"
		sun.directional_shadow_max_distance = 60.0 if quality == "medium" else 140.0
	if include_window:
		_apply_window_mode()

func _change_preference(key: String, value: Variant) -> void:
	_preferences[key] = value
	_preferences = Preferences.normalize(_preferences)
	_apply_preferences(key == "window_mode")
	_preferences_timer.start()
	if key == "win_target":
		_sync_win_display()

func _set_settings_panel(show_now: bool, sync_controls: bool = true) -> void:
	_settings_panel.visible = show_now
	if show_now:
		_picker.hide()
		_panel.hide()
		_settings_panel.load_values(_preferences)
		_settings_panel.set_win_total(_wins, true)
	else:
		if not _preferences_timer.is_stopped():
			_preferences_timer.stop()
			_save_preferences()
	if sync_controls and is_instance_valid(player):
		if show_now or _panel.visible or overview_active or _forced_win:
			player.set_blocked(true)
		else:
			player.resume_controls()

func _save_preferences() -> bool:
	var candidate := _settings.duplicate(true)
	candidate["preferences"] = _preferences.duplicate()
	return _persist_settings(candidate)

func _on_pellet_fired(origin: Vector3, direction: Vector3, tier: int) -> void:
	if home.phase != "locked" and not _forced_win:
		if tier >= 8:
			rockets.fire(origin, direction, tier)
		else:
			pellets.fire(origin, direction, tier)

func _on_balloon_hit(point: Vector3, color: Color, removed: int) -> void:
	if _quitting:
		return
	if home.phase == "locked" or _forced_win:
		return
	var old_tier: int = state.weapon_tier
	state.apply_action("pop_balloons", removed)
	player.set_tier(state.weapon_tier)
	if home.phase != "locked":
		home.arm()
	_hit_clock = 0.12
	_queue_pop(point, removed)
	if _hit_visual_frame != Engine.get_physics_frames():
		_hit_visual_frame = Engine.get_physics_frames()
		_hit_visual_count = 0
	if _hit_visual_count < 4 or removed >= 1000:
		_spawn_pop_visual(point, color, removed)
		_hit_visual_count += 1
	if not _hit_hud_pending:
		_hit_hud_pending = true
		_flush_hit_hud.call_deferred()
	if state.weapon_tier != old_tier:
		_update_hud()

func _flush_hit_hud() -> void:
	_hit_hud_pending = false
	if not _quitting: _update_hud()

func _on_bulk_blast_applied(point: Vector3, color: Color, removed: int, token: String, complete: bool) -> void:
	if removed > 0:
		_on_balloon_hit(point,color,removed)
	if _pending_bulk_actions.has(token):
		var event: Dictionary = _pending_bulk_actions[token]
		event["applied"] = int(event.get("applied",0)) + removed
		if complete:
			_pending_bulk_actions.erase(token)
			_finish_action_test(event.id,event.action,event.amount,event.before,int(event.applied))

func _queue_pop(point: Vector3, amount: int, boost_db: float = 0.0) -> void:
	var first_hit := _pending_pop_count == 0
	_pending_pop_point += point * amount
	_pending_pop_count += amount
	_pending_pop_boost = maxf(_pending_pop_boost, clampf(boost_db, 0.0, 4.0))
	# Coalesce this frame's pellets, then play before the next drawn impact frame.
	# Do not wait for the next parent physics tick after child projectile hits.
	if first_hit:
		_play_pending_pop.call_deferred()

func _play_pending_pop() -> void:
	if _pending_pop_count <= 0 or _quitting:
		return
	# Pellets landing together make one stronger report at their common center.
	var sound := _pop_sounds[_pop_index % _pop_sounds.size()]
	sound.stream = POP_SOUND
	sound.global_position = _pending_pop_point / _pending_pop_count
	sound.volume_db = minf(2.0, 0.45 * (_pending_pop_count - 1)) + _pending_pop_boost
	sound.max_db = _pending_pop_boost
	sound.pitch_scale = 1.0
	sound.play()
	_pop_index += 1
	_pending_pop_count = 0
	_pending_pop_boost = 0.0
	_pending_pop_point = Vector3.ZERO

func _play_bubbles(delta: float) -> void:
	if _pending_bubbles <= 0:
		_bubble_clock = 0.0
		_bubble_batch_size = 1
		return
	_bubble_clock += delta
	var played := 0
	while _pending_bubbles > 0 and _bubble_clock >= 0.018 and played < 4:
		var sound := _bubble_sounds[_bubble_index % _bubble_sounds.size()]
		sound.pitch_scale = randf_range(0.88, 1.22)
		sound.play()
		_bubble_index += 1
		# Dense simultaneous additions share a short bubbling stream.
		_pending_bubbles = maxi(0, _pending_bubbles - _bubble_batch_size)
		_bubble_clock -= 0.018
		played += 1

func _spawn_pop_visual(point: Vector3, color: Color, removed: int) -> void:
	burst_effect.burst(point, color, removed)

func _warm_scene() -> void:
	# Compile the first pellet/particle draw behind a genuine startup screen.
	# This avoids a first-shot graphics-driver hitch without changing any counts.
	player.set_blocked(true)
	_startup_mark("warm_begin")
	var cover: Control = get_tree().get_meta("startup_cover") if get_tree().has_meta("startup_cover") else null
	if not is_instance_valid(cover):
		cover = LoadingScreen.new()
		_hud.add_child(cover)
	await RenderingServer.frame_post_draw
	if _quitting:
		cover.queue_free()
		return
	# Compile inside the camera actually being rendered. Overview may already
	# be active during startup; effects near the player's camera would be culled.
	var warm_camera: Camera3D = get_viewport().get_camera_3d()
	if warm_camera == null:
		warm_camera = player.camera
	var visual_point: Vector3 = warm_camera.global_position - warm_camera.global_basis.z * 4.0
	set_meta("warm_camera_position", str(warm_camera.global_position))
	set_meta("warm_effect_position", str(visual_point))
	# Compile every authored weapon material before the first pop-driven upgrade.
	# The existing offscreen view-model viewport is reused; no second window.
	var weapon_view: SubViewport = player.get_node("Head/Camera/SubViewportContainer/SubViewport")
	var warm_models := Node3D.new()
	cover.set_status("Balonlar ve oyuncak silahlar hazırlanıyor…")
	warm_models.name = "StartupWeaponMaterials"
	weapon_view.get_node("CameraItem").add_child(warm_models)
	warm_models.position = player.container_offset
	weapon_view.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	# First playback and the first animated muzzle draw also need preparation;
	# neither should allocate/decode on the first real trigger press.
	var warm_voice := AudioStreamPlayer.new()
	warm_voice.bus = &"Atış"
	warm_voice.volume_db = -80.0
	add_child(warm_voice)
	for stream: AudioStream in player.SHOT_STREAMS:
		warm_voice.stream = stream
		warm_voice.play()
		await RenderingServer.frame_post_draw
		warm_voice.stop()
	warm_voice.queue_free()
	for flash: AnimatedSprite3D in player._muzzle_flashes:
		flash.visible = true
		flash.position = Vector3(0,0,-3)
		flash.play("default")
	for _flash_frame in range(12): await RenderingServer.frame_post_draw
	for flash: AnimatedSprite3D in player._muzzle_flashes:
		flash.stop()
		flash.visible = false
	for tier_index in range(Rules.WEAPON_NAMES.size()):
		var model: Node3D = preload("res://mod/toy_blaster.gd").build(tier_index)
		warm_models.add_child(model)
		# Warm each model separately, then retain it for later switches.
		await RenderingServer.frame_post_draw
		await RenderingServer.frame_post_draw
		player.cache_warmed_model(tier_index,model)
	pellets.warmup_visual(visual_point)
	var warm_balloon_detail: Node3D = cloud.warmup_detail(visual_point)
	rockets.warmup_visual(visual_point)
	addition_effect.warmup_visual(visual_point)
	_spawn_pop_visual(visual_point, Color("f51e32"), 1)
	await RenderingServer.frame_post_draw
	await RenderingServer.frame_post_draw
	set_meta("warm_effect_visible", not warm_camera.is_position_behind(visual_point))
	# Moving the camera can reveal the ground/house/materials that the opening
	# upward view did not draw. Prepare those real views while the cover is up.
	var warm_view := Camera3D.new()
	warm_view.far = 2000.0
	add_child(warm_view)
	warm_view.current = true
	for pose: Vector3 in [Vector3(0,420,240),Vector3(220,330,0),Vector3(-220,330,0),Vector3(0,12,35)]:
		warm_view.global_position = pose
		warm_view.look_at(Vector3(0,100,-8) if pose.y > 100 else Vector3(0,5,-8))
		await RenderingServer.frame_post_draw
		await RenderingServer.frame_post_draw
	warm_camera.current = true
	warm_view.queue_free()
	warm_models.queue_free()
	warm_balloon_detail.queue_free()
	weapon_view.render_target_update_mode = SubViewport.UPDATE_WHEN_VISIBLE
	pellets.clear()
	rockets.clear()
	burst_effect.clear()
	cover.queue_free()
	addition_effect.clear()
	_startup_mark("warm_complete")
	set_meta("startup_snapshot", {"balloons": state.balloons, "visible": cloud.visible_count,
		"height": state.height, "storyClock": _story_clock, "wins": _wins,
		"pellets": pellets.active_count(), "explosions": 0})
	_warming = false
	set_process(true)
	set_process_input(true)
	set_process_unhandled_key_input(true)
	_startup_mark("ready")
	if not _quitting:
		player.set_blocked(_panel.visible or _settings_panel.visible or overview_active)

func _action_snapshot() -> Dictionary:
	return {"balloons": state.balloons, "weapon_tier": state.weapon_tier, "helpers": helpers.active_count(), "wins": _wins}

func _apply_action(action: String, amount: int, event_id: String = "", sender: String = "", presentation: Dictionary = {}, animate: bool = false) -> bool:
	_last_helper_applied = 0
	if not Rules.valid_action(action, amount):
		return false
	if not event_id.is_empty() and (state._seen.has(event_id) or _deferred_ids.has(event_id) or _animation_ids.has(event_id)):
		return false
	if action != "restart_round" and (home.phase == "locked" or _forced_win):
		return _defer_action(action, amount, event_id, sender, presentation, animate)
	if (animate or action == "pop_all") and action in ["add_balloons", "pop_balloons", "pop_all"]:
		if _deferred_actions.size() + _pending_animations.size() >= 4096:
			_notice("Eylem kuyruğu doldu. Yayın bağlantısını kontrol et.")
			return false
		_action_sequence += 1
		var token := "action-fx-%d" % _action_sequence
		_pending_animations[token] = {"action": action, "amount": amount, "id": event_id, "sender": sender, "presentation": presentation.duplicate(true), "animate": animate}
		if not event_id.is_empty():
			_animation_ids[event_id] = true
		if action_fx.launch(token, action, amount):
			return true
		_pending_animations.erase(token)
		_animation_ids.erase(event_id)
		# Presentation saturation never drops an accepted gameplay action.
	return _commit_action(action, amount, event_id, sender, presentation)

func _defer_action(action: String, amount: int, event_id: String, sender: String, presentation: Dictionary, animate: bool) -> bool:
	if _deferred_actions.size() + _pending_animations.size() >= 4096:
		_notice("Tur geçişi eylem kuyruğu doldu. Yayın bağlantısını kontrol et.")
		return false
	_deferred_actions.append({"action": action, "amount": amount, "id": event_id, "sender": sender, "presentation": presentation.duplicate(true), "animate": animate})
	if not event_id.is_empty():
		_deferred_ids[event_id] = true
	return true

func _on_action_impact(token: String) -> void:
	if not _pending_animations.has(token) or _quitting:
		return
	var event: Dictionary = _pending_animations[token]
	if event.action == "pop_balloons":
		event.presentation["impact_point"] = action_fx.impact_position(token)
	_pending_animations.erase(token)
	_animation_ids.erase(event.id)
	if home.phase == "locked" or _forced_win:
		_defer_action(event.action, event.amount, event.id, event.sender, event.presentation, true)
	else:
		_commit_action(event.action, event.amount, event.id, event.sender, event.presentation)

func _commit_action(action: String, amount: int, event_id: String, sender: String, presentation: Dictionary) -> bool:
	var previous_count: int = state.balloons
	var previous_tier: int = state.weapon_tier
	var before := _action_snapshot()
	var staged_blast := action == "pop_balloons"
	var staged_amount := 0
	if staged_blast:
		if not Rules.valid_action(action,amount) or not state.accept_event(event_id): return false
		var impact: Vector3 = presentation.get("impact_point", cloud.to_global(cloud.centers.back()) if not cloud.centers.is_empty() else cloud.global_position)
		var token := "bulk-" + event_id if not event_id.is_empty() else "bulk-%d" % Time.get_ticks_usec()
		staged_amount = cloud.queue_blast(impact,amount,token)
		if staged_amount > 0:
			_pending_bulk_actions[token] = {"id":event_id,"action":action,"amount":amount,"before":before}
			_spawn_pop_visual(impact,Color("ffcf69"),staged_amount)
	else:
		if not state.apply_action(action, amount, event_id): return false
	if action == "restart_round":
		_reset_round(false)
	elif action == "grant_win":
		_preserve_visual_actions()
		_forced_win = true
		_win_landing_from = state.height
		_win_landing_elapsed = 0.0
		_wins = mini(_wins + 1, MAX_WINS)
		_save_wins()
		home.reset_round()
		home.arm()
		pellets.clear()
		rockets.clear()
		helpers.clear()
		player.set_blocked(true)
		player.get_node("Head/Camera/SubViewportContainer").hide()
		overview.global_transform = get_viewport().get_camera_3d().global_transform
		overview.current = true
	if action == "summon_helper":
		var helper_sender: Variant = presentation.get("sender", {})
		_last_helper_applied = helpers.summon(helper_sender if helper_sender is Dictionary else {}, amount)
	if state.balloons != previous_count:
		home.arm()
	var local_blast: bool = staged_blast
	var blast_point: Vector3 = presentation.get("impact_point", cloud.to_global(cloud.centers.back()) if not cloud.centers.is_empty() else cloud.global_position)
	if action in ["pop_balloons", "pop_all", "grant_win"] and state.balloons < previous_count:
		var impact_point: Vector3 = blast_point
		_queue_pop(impact_point, previous_count - state.balloons, 4.0 if action in ["pop_balloons", "pop_all"] else 0.0)
		var visible_effects := mini(32 if action in ["pop_all", "grant_win"] else 8, previous_count - state.balloons)
		for index in range(visible_effects):
			if local_blast:
				if index == 0: _spawn_pop_visual(impact_point, Color("ffcf69"), previous_count - state.balloons)
				break
			if cloud.centers.is_empty():
				break
			var sample := mini(cloud.centers.size() - 1, int(float(index) * cloud.centers.size() / visible_effects))
			_spawn_pop_visual(cloud.to_global(cloud.centers[sample]), cloud.colors[sample], 1)
	elif action == "add_balloons" and state.balloons > previous_count:
		_pending_bubbles += state.balloons - previous_count
		_bubble_batch_size = maxi(_bubble_batch_size, ceili(float(_pending_bubbles) / 200.0))
	if not local_blast:
		cloud.animate_count(state.balloons)
	if action == "add_balloons" and state.balloons > previous_count:
		cloud.celebrate_addition()
		var glints: Array[Vector3] = []
		for index in range(mini(8, state.balloons - previous_count)):
			if cloud.centers.is_empty():
				break
			var sample := maxi(0, cloud.centers.size() - 1 - index * maxi(1, cloud.centers.size() / 9))
			glints.append(cloud.to_global(cloud.centers[sample]))
		addition_effect.burst(glints)
	player.set_tier(state.weapon_tier)
	if not presentation.is_empty():
		var gift: Dictionary = {}
		var context_value: Variant = presentation.get("presentation", {})
		var context: Dictionary = context_value if context_value is Dictionary else {}
		var sender_value: Variant = presentation.get("sender", {})
		var sender_profile: Dictionary = sender_value if sender_value is Dictionary else {}
		for catalog_gift in _gift_catalog:
			if str(context.get("giftId", "")) in GiftPicker.alias_ids(catalog_gift):
				gift = catalog_gift
				break
		var applied_amount := absi(state.balloons - previous_count) if action in ["add_balloons", "pop_balloons", "pop_all"] else absi(state.weapon_tier - previous_tier)
		if staged_blast: applied_amount = staged_amount
		if action == "summon_helper":
			applied_amount = _last_helper_applied
		elif action in ["restart_round", "grant_win"]:
			applied_amount = 1
		_notifications.push_action(event_id, action, applied_amount, sender_profile, context, Rules.WEAPON_NAMES[state.weapon_tier], gift)
		action_applied.emit(action, applied_amount, str(context.get("source", "unknown")))
	var descriptions := {"add_balloons": "balon eklendi", "pop_balloons": "balon patlatıldı", "upgrade_weapon": "silah yükseltildi", "downgrade_weapon": "silah düşürüldü", "summon_helper": "ahtapot yardımcısı çağrıldı", "pop_all": "tüm balonlar patlatıldı", "restart_round": "tur yeniden başladı", "grant_win": "WIN kazanıldı"}
	var prefix := (sender + " · ") if not sender.is_empty() else "Deneme · "
	if presentation.is_empty():
		_notice(prefix + str(amount) + " " + descriptions[action])
		if action == "summon_helper" and _last_helper_applied == 0:
			_notice("Yardımcı sınırı: 3. Yeni turda veya yardımcıları kaldırınca tekrar deneyebilirsin.")
	else:
		_notice_clock = 0.0
	_update_hud()
	if not staged_blast or staged_amount == 0:
		_finish_action_test(event_id, action, amount, before)
	return true

func _test_action(action: String, amount: int, gift: Dictionary = {}) -> void:
	_action_sequence += 1
	var event_id := "manual-test-%d" % _action_sequence
	var preview := {"sender": {"username": "local-preview", "nickname": "Deneme"}, "presentation": {"source": "test", "giftId": str(gift.get("id", "")), "giftName": str(gift.get("name", "")), "giftCount": 1}}
	_manual_tests[event_id] = true
	if not _apply_action(action, amount, event_id, "Deneme", preview, true):
		_manual_tests.erase(event_id)
		_notice("Eylem uygulanamadı; miktarı ve bağlantıyı kontrol et.")
		return
	if _manual_tests.has(event_id):
		_action_tester.pending_result(action, amount)
		_notice(ACTION_LABELS[ACTIONS.find(action)] + " · Animasyon başladı")
	_set_panel(false)

func _finish_action_test(event_id: String, action: String, amount: int, before: Dictionary, actual_override: int = -1) -> void:
	if not _manual_tests.has(event_id):
		return
	_manual_tests.erase(event_id)
	var after := _action_snapshot()
	var applied := 1 if action == "restart_round" else int(after.wins) - int(before.wins) if action == "grant_win" else absi(int(after.balloons) - int(before.balloons)) if action in ["add_balloons", "pop_balloons", "pop_all"] else _last_helper_applied if action == "summon_helper" else absi(int(after.weapon_tier) - int(before.weapon_tier))
	if actual_override >= 0: applied = actual_override
	_action_tester.present_result(action, amount, applied, before, after)
	var summary := "Eve dönüş" if action == "grant_win" else "Hazır" if action == "restart_round" else BalloonCounter.format_total(applied)
	_notice(ACTION_LABELS[ACTIONS.find(action)] + " · " + summary)

func _update_win_camera(delta: float) -> void:
	var celebrating: bool = home.phase == "locked"
	var offset := Vector3(5.8, 5.8, 12) if celebrating else Vector3(10, 7, 22)
	var desired: Vector3 = house.global_position + offset
	overview.global_position = overview.global_position.lerp(desired, 1.0 - exp(-3.0 * delta))
	var focus: Vector3 = spouse.face_position() if celebrating else house.global_position + Vector3(1.0, 2.8, 5.0)
	overview.look_at(focus, Vector3.UP)

func _end_win_camera() -> void:
	if not _forced_win:
		return
	_forced_win = false
	overview.current = overview_active
	player.camera.current = not overview_active
	player.get_node("Head/Camera/SubViewportContainer").visible = not overview_active
	player.set_blocked(_panel.visible or _settings_panel.visible or overview_active)

func _preserve_visual_actions() -> void:
	# An explicit restart cancels visuals, not already accepted LIVE deliveries.
	var unfinished: Array = _pending_animations.values()
	_pending_animations.clear()
	_animation_ids.clear()
	action_fx.clear()
	for event: Dictionary in unfinished:
		_defer_action(event.action, event.amount, event.id, event.sender, event.presentation, event.animate)

func _reset_round(reset_state: bool = true, keep_weapon: bool = false) -> void:
	_pending_bulk_actions.clear()
	_preserve_visual_actions()
	_end_win_camera()
	_pending_bubbles = 0
	_bubble_clock = 0.0
	_bubble_batch_size = 1
	for sound in _bubble_sounds:
		sound.stop()
	_pending_pop_count = 0
	_pending_pop_boost = 0.0
	_pending_pop_point = Vector3.ZERO
	if reset_state:
		state.reset_round(keep_weapon)
	helpers.clear()
	home.reset_round()
	_story_clock = 9.0
	neighbor.position = Vector3(3, 0.1, 0.2)
	var waiting_direction: Vector3 = spouse.face_position() - neighbor.global_position
	neighbor.rotation.y = atan2(waiting_direction.x, waiting_direction.z)
	neighbor.visible = true
	reunion_neighbor.visible = false
	spouse.position = Vector3(2.05, 4.48, 3.65)
	spouse.rotation.y = 0.0
	spouse.reset_waiting_pose()
	pellets.clear()
	rockets.clear()
	burst_effect.clear()
	cloud.reset_cloud(state.balloons, true)
	addition_effect.clear()
	cloud.clear_addition()
	house.position.y = state.height
	player.set_tier(state.weapon_tier)
	_notice("Yeni tur · Ev yeniden havalandı. Dayıyı eşine kavuştur.")
	# Pending LIVE events from a successful round are not discarded by reset.
	var queued := _deferred_actions.duplicate()
	_deferred_actions.clear()
	_deferred_ids.clear()
	for event: Dictionary in queued:
		_apply_action(event.action, event.amount, event.id, event.sender, event.get("presentation", {}), bool(event.get("animate", false)))

func _begin_next_round() -> void:
	_reset_round(true, true)
	_notice("Yeni tur hazır · Balonları patlat, evi indir ve onları yeniden kavuştur.")

func _update_neighbor(delta: float) -> void:
	var destination := _return_route(home.route)
	var mode := "idle"
	var displacement: Vector3 = destination - neighbor.position
	neighbor.position = destination
	if displacement.length() > 0.0005:
		mode = "walk"
	if home.is_entering() and home.route > 0.94:
		mode = "lock"
	if displacement.length() > 0.002:
		neighbor.rotation.y = lerp_angle(neighbor.rotation.y, atan2(displacement.x, displacement.z), minf(1.0, delta * 6.0))
	elif home.phase in ["waiting", "paused"]:
		var to_spouse: Vector3 = spouse.face_position() - neighbor.global_position
		neighbor.rotation.y = lerp_angle(neighbor.rotation.y, atan2(to_spouse.x, to_spouse.z), minf(1.0, delta * 3.0))
	neighbor.visible = home.route < 0.965 and home.phase != "locked"
	neighbor.update_pose(mode, delta, state.height, spouse.face_position())
	var hugging: bool = home.phase == "locked" and home.celebration_time >= 0.65
	reunion_neighbor.visible = hugging
	reunion_neighbor.update_pose("hug" if hugging else "idle", delta)
	spouse.position.x = lerpf(spouse.position.x, 2.31 if hugging else 2.05, minf(1.0, delta * 7.0))
	spouse.position.z = lerpf(spouse.position.z, 3.35 if hugging else 3.65, minf(1.0, delta * 7.0))
	spouse.rotation.y = lerp_angle(spouse.rotation.y, -0.20 if hugging else 0.0, minf(1.0, delta * 7.0))
	spouse.update_pose(delta, home.phase == "locked", hugging)
	if is_instance_valid(_door_hinge):
		var open: bool = home.route > 0.72 and home.phase != "locked"
		_door_hinge.rotation.y = lerp_angle(_door_hinge.rotation.y, -1.25 if open else 0.0, minf(1.0, delta * 4.5))

func _return_route(fraction: float) -> Vector3:
	var progress := clampf(fraction, 0.0, 1.0)
	if progress < 0.66:
		return Vector3(3, 0.1, 0.2).lerp(Vector3(1.1, 0.1, -2.1), progress / 0.66)
	if progress < 0.9:
		return Vector3(1.1, 0.1, -2.1).lerp(Vector3(1.1, 0.59, -4.78), (progress - 0.66) / 0.24)
	return Vector3(1.1, 0.59, -4.78).lerp(Vector3(1.1, 0.59, -5.25), (progress - 0.9) / 0.1)

func _load_wins() -> void:
	_wins = 0
	if not FileAccess.file_exists(_wins_file):
		return
	var parser := JSON.new()
	if parser.parse(FileAccess.get_file_as_string(_wins_file)) != OK or not parser.data is Dictionary:
		return
	var saved: Dictionary = parser.data
	var count: Variant = saved.get("wins")
	if saved.get("schemaVersion") == 1 and (count is float or count is int) and is_finite(float(count)):
		_wins = int(clampf(float(count), 0.0, float(MAX_WINS)))

func _save_wins(value: int = -1) -> bool:
	var total := clampi(_wins if value < 0 else value, 0, MAX_WINS)
	var temp := _wins_file + ".tmp"
	var file := FileAccess.open(temp, FileAccess.WRITE)
	if file == null:
		_notice("Galibiyet kaydedilemedi. Kayıt konumunu kontrol et.")
		return false
	file.store_string(JSON.stringify({"schemaVersion": 1, "wins": total}))
	file.flush()
	var error := file.get_error()
	file.close()
	if error != OK or DirAccess.rename_absolute(ProjectSettings.globalize_path(temp), ProjectSettings.globalize_path(_wins_file)) != OK:
		_notice("Galibiyet dosyası güncellenemedi.")
		DirAccess.remove_absolute(ProjectSettings.globalize_path(temp))
		return false
	return true

func _change_win_total(value: Variant) -> bool:
	if not (value is float or value is int) or not is_finite(float(value)):
		_settings_panel.set_win_total(_wins, true)
		_notice("Geçerli bir WIN toplamı yaz.")
		return false
	var total := int(clampf(float(value), 0.0, float(MAX_WINS)))
	if total != _wins and not _save_wins(total):
		_settings_panel.set_win_total(_wins, true)
		return false
	_wins = total
	_sync_win_display()
	_settings_panel.set_win_total(_wins, true)
	return true

func _sync_win_display() -> void:
	if is_instance_valid(_wins_label):
		_wins_label.text = "WIN · %d / %d" % [_wins, _preferences.win_target]
	if is_instance_valid(_settings_panel):
		_settings_panel.set_win_total(_wins)

func _label(text: String, size: int = 18, color: Color = Color.WHITE) -> Label:
	var label := Label.new()
	label.text = text
	label.add_theme_font_size_override("font_size", size)
	label.add_theme_color_override("font_color", color)
	return label

func _button(text: String, action: Callable) -> Button:
	var button := Button.new()
	button.text = text
	button.custom_minimum_size.y = 42
	button.pressed.connect(action)
	return button

func _style(color: Color, border: Color = Color.TRANSPARENT) -> StyleBoxFlat:
	var box := StyleBoxFlat.new()
	box.bg_color = color
	box.set_corner_radius_all(14)
	box.set_content_margin_all(18)
	box.set_border_width_all(1)
	box.border_color = border
	return box

func _build_ui() -> void:
	var canvas := CanvasLayer.new()
	add_child(canvas)
	_hud = Control.new()
	_hud.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_hud.mouse_filter = Control.MOUSE_FILTER_IGNORE
	canvas.add_child(_hud)
	var theme := Theme.new()
	var font := SystemFont.new()
	font.font_names = PackedStringArray(["Segoe UI", "Noto Sans"])
	theme.default_font = font
	theme.default_font_size = 17
	theme.set_stylebox("normal", "Button", _style(Color("233e50")))
	theme.set_stylebox("hover", "Button", _style(Color("306b70"), Color("72ded0")))
	theme.set_stylebox("pressed", "Button", _style(Color("477b7a")))
	_hud.theme = theme
	_wind_overlay = WindOverlay.new()
	_hud.add_child(_wind_overlay)
	var header := VBoxContainer.new()
	header.position = Vector2(28, 23)
	_hud.add_child(header)
	header.add_child(_label("T I K M N G   /   Ö N İ Z L E M E", 12, Color("fff0cf")))
	var heading_font := SystemFont.new()
	heading_font.font_names = PackedStringArray(["Bahnschrift", "Segoe UI"])
	heading_font.font_weight = 700
	_wins_label = _label("WIN · 0 / 10", 16, Color("ffda86"))
	_wins_label.add_theme_font_override("font", heading_font)
	_wins_label.add_theme_color_override("font_outline_color", Color("163444"))
	_wins_label.add_theme_constant_override("outline_size", 4)
	_wins_label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_wins_label.set_anchors_and_offsets_preset(Control.PRESET_TOP_WIDE)
	_wins_label.offset_top = 174
	_wins_label.offset_bottom = 198
	_wins_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_hud.add_child(_wins_label)
	_weapon_progress = WeaponProgressHud.new()
	_hud.add_child(_weapon_progress)
	_weapon = _weapon_progress.title
	_balloon_counter = BalloonCounter.new()
	_hud.add_child(_balloon_counter)
	_counter = _balloon_counter.readout
	_altitude_meter = AltitudeMeter.new()
	_hud.add_child(_altitude_meter)
	_connection = _label("Yayın bağlantısı kapalı", 12, Color("bed1d7"))
	_connection.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_LEFT)
	_connection.offset_left = 28
	_connection.offset_right = 380
	_connection.offset_top = -32
	_connection.offset_bottom = -10
	_connection.add_theme_color_override("font_outline_color", Color("163444"))
	_connection.add_theme_constant_override("outline_size", 4)
	_connection.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_hud.add_child(_connection)
	_toast = _label("", 14, Color("fff5d9"))
	_toast.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_WIDE)
	_toast.offset_left = 120
	_toast.offset_right = -120
	_toast.offset_top = -65
	_toast.offset_bottom = -40
	_toast.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_toast.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	_toast.add_theme_constant_override("outline_size", 3)
	_toast.add_theme_color_override("font_outline_color", Color("163444"))
	_toast.add_theme_color_override("font_shadow_color", Color(0, 0, 0, 0.8))
	_toast.add_theme_constant_override("shadow_offset_y", 2)
	_hud.add_child(_toast)
	_story_label = _label("Eşi pencerede bekliyor.\nBalonları patlat, onları yeniden kavuştur.", 22, Color("fff1cf"))
	_story_label.set_anchors_and_offsets_preset(Control.PRESET_TOP_WIDE)
	_story_label.offset_top = 211
	_story_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_story_label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_story_label.add_theme_color_override("font_shadow_color", Color(0.03, 0.10, 0.14, 0.85))
	_story_label.add_theme_constant_override("shadow_offset_y", 2)
	_hud.add_child(_story_label)
	_notifications = ActionNotifications.new()
	_hud.add_child(_notifications)
	_crosshair = Reticle.new()
	_crosshair.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_hud.add_child(_crosshair)
	var settings_button := _button("Ayarlar · ESC", func(): _set_settings_panel(true))
	settings_button.name = "SettingsShortcut"
	settings_button.custom_minimum_size = Vector2(120, 32)
	settings_button.add_theme_font_size_override("font_size", 13)
	for state_name in ["normal", "hover", "pressed"]:
		var compact := StyleBoxFlat.new()
		compact.bg_color = Color("233e50") if state_name == "normal" else Color("306b70")
		compact.set_corner_radius_all(10)
		compact.content_margin_left = 12
		compact.content_margin_right = 12
		compact.content_margin_top = 6
		compact.content_margin_bottom = 6
		settings_button.add_theme_stylebox_override(state_name, compact)
	settings_button.set_anchors_and_offsets_preset(Control.PRESET_TOP_RIGHT)
	settings_button.offset_left = -148
	settings_button.offset_right = -28
	settings_button.offset_top = 28
	settings_button.offset_bottom = 60
	_hud.add_child(settings_button)
	_home_countdown = HomeCountdown.new()
	_hud.add_child(_home_countdown)
	_build_panel()
	_settings_panel = SettingsPanel.new()
	_hud.add_child(_settings_panel)
	_settings_panel.preference_changed.connect(_change_preference)
	_settings_panel.win_total_requested.connect(_change_win_total)
	_settings_panel.win_adjust_requested.connect(func(delta: int): _change_win_total(_wins + delta))
	_settings_panel.closed.connect(func(): _set_settings_panel(false))
	_settings_panel.load_values(_preferences)
	_settings_panel.set_win_total(_wins)

func _build_panel() -> void:
	_panel = Control.new()
	_panel.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_panel.hide()
	_hud.add_child(_panel)
	var shade := ColorRect.new()
	shade.color = Color(0.025, 0.065, 0.09, 0.86)
	shade.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_panel.add_child(shade)
	var center := CenterContainer.new()
	center.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_panel.add_child(center)
	var card := PanelContainer.new()
	card.custom_minimum_size = Vector2(1100, 650)
	card.add_theme_stylebox_override("panel", _style(Color("112d3a"), Color("6d9a90")))
	var panel_theme := Theme.new()
	for state_name in ["normal", "hover", "pressed"]:
		var color := Color("294b5d") if state_name == "normal" else Color("356c70")
		var button_style := _style(color)
		button_style.content_margin_top = 7
		button_style.content_margin_bottom = 7
		panel_theme.set_stylebox(state_name, "Button", button_style)
	card.theme = panel_theme
	center.add_child(card)
	var column := VBoxContainer.new()
	column.add_theme_constant_override("separation", 8)
	card.add_child(column)
	var top := HBoxContainer.new()
	column.add_child(top)
	var heading := _label("Yayın ve eylemler", 28, Color("ffe0a0"))
	heading.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	top.add_child(heading)
	top.add_child(_button("Kapat ×", func(): _set_panel(false)))
	var account := HBoxContainer.new()
	account.add_theme_constant_override("separation", 10)
	column.add_child(account)
	account.add_child(_label("Yayın hesabı", 16))
	_name_input = LineEdit.new()
	_name_input.placeholder_text = "@kullanıcıadı"
	_name_input.text = _launch_username if not _launch_username.is_empty() else str(_settings.get("username", ""))
	_name_input.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	account.add_child(_name_input)
	account.add_child(_button("Bağlan", _connect_live))
	account.add_child(_button("Bağlantıyı kes", func(): _requested_live = ""; _send({"type": "disconnect"})))
	_panel_status = _label(_connection.text, 14, Color("92dccc"))
	column.add_child(_panel_status)
	_rule_tabs = TabContainer.new()
	_rule_tabs.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_rule_tabs.custom_minimum_size.y = 380
	column.add_child(_rule_tabs)
	var gifts := VBoxContainer.new()
	gifts.name = "Hediyeler"
	gifts.add_theme_constant_override("separation", 10)
	_rule_tabs.add_child(gifts)
	var rule_heading := HBoxContainer.new()
	gifts.add_child(rule_heading)
	var instruction := _label("Hediyeyi seç, yapacağı eylemi ve miktarı belirle.", 16, Color("b9d2d4"))
	instruction.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	rule_heading.add_child(instruction)
	rule_heading.add_child(_button("+ Yeni eylem", func(): _add_rule()))
	var rule_scroll := ScrollContainer.new()
	rule_scroll.custom_minimum_size.y = 230
	rule_scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	rule_scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	gifts.add_child(rule_scroll)
	_rule_box = VBoxContainer.new()
	_rule_box.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_rule_box.add_theme_constant_override("separation", 8)
	rule_scroll.add_child(_rule_box)
	var saved_rules: Array = _settings.get("rules", [])
	if saved_rules.is_empty():
		for action in ACTIONS:
			_add_rule({"action": action})
	else:
		for rule: Dictionary in saved_rules:
			_add_rule(rule)
	gifts.add_child(_label("Seri hediyeler adetleriyle uygulanır: 100 × seçtiğin miktar.", 13, Color("a9c6cd")))
	_gift_image_download = GiftImageDownload.new()
	_hud.add_child(_gift_image_download)
	_gift_image_download.download_finished.connect(func(path: String, success: bool):
		_notice("Hediye görseli kaydedildi: " + path if success else "Hediye görseli kaydedilemedi. Kayıt konumunu kontrol et.")
	)
	var download_button := _button("Hazır hediye görseli indir", func(): _gift_image_download.popup_centered_ratio(0.8))
	download_button.name = "DownloadGiftImage"
	gifts.add_child(download_button)
	_interactions_panel = InteractionsPanel.new()
	_interactions_panel.name = "Beğeni ve takip"
	_rule_tabs.add_child(_interactions_panel)
	_interactions_panel.load_values(_interaction_values)
	var how := VBoxContainer.new()
	how.name = "Oyun ve deneme"
	how.add_theme_constant_override("separation", 13)
	_rule_tabs.add_child(how)
	how.add_child(_label("Komşunu evine kavuştur", 24, Color("ffe0a0")))
	for line in ["1. Ev 1.000.000 balonla yerden başlayıp yavaşça havalanır. Eşi pencereden, dayı bahçeden bekler.", "2. Balonları patlat, evi indir. 10 saniyelik yürüyüş başlar; son saniyede eve girer.", "3. Ev havalanırsa dayı yavaşça geri çekilir. Evi indirince korunan süreden devam eder.", "4. Kapı kilitlenince bir galibiyet kazanırsın. Ev kısa süre güvende kalır, yeni tur başlar.", "5. Tur geçişindeki hediye, beğeni ve takip eylemleri yeni tur için saklanır."]:
		how.add_child(_label(line, 16, Color("d5e8df")))
	how.add_child(HSeparator.new())
	how.add_child(_label("WASD yürü · Sol tık bilye · Sağ tık yakınlaş · Çift SPACE uçuş · SHIFT hızlan", 14, Color("a9c6cd")))
	_action_tester = ActionTester.new()
	_action_tester.name = "Eylem denemesi"
	_rule_tabs.add_child(_action_tester)
	_action_tester.test_requested.connect(_test_action)
	_action_tester.add_child(_button("Yardımcıları kaldır", func(): helpers.clear()))
	var bottom := HBoxContainer.new()
	bottom.add_theme_constant_override("separation", 10)
	column.add_child(bottom)
	bottom.add_child(_button("Eylemleri kaydet", _save_rules))
	bottom.add_child(_button("Yeni tur", _reset_round))
	bottom.add_child(_button("Ses ve görüntü", func(): _set_settings_panel(true)))
	var spacer := Control.new()
	spacer.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	bottom.add_child(spacer)
	bottom.add_child(_button("Masaüstüne dön", _quit_cleanly))
	_picker = GiftPicker.new()
	_picker.catalog = _gift_catalog
	_picker.selected.connect(_choose_gift)
	_hud.add_child(_picker)

func _add_rule(saved: Dictionary = {}) -> void:
	if _gift_selects.size() >= 128:
		_notice("En fazla 128 hediye eylemi eklenebilir.")
		return
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 8)
	_rule_box.add_child(row)
	var action := OptionButton.new()
	for label in ACTION_LABELS:
		action.add_item(label)
	action.select(maxi(0, ACTIONS.find(str(saved.get("action", "add_balloons")))))
	action.custom_minimum_size = Vector2(170, 54)
	row.add_child(action)
	var choice := Button.new()
	choice.pressed.connect(func():
		_editing_gift = _gift_selects.find(choice)
		_picker.open_for(ACTION_LABELS[action.selected])
	)
	choice.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	choice.custom_minimum_size = Vector2(230, 54)
	choice.icon_alignment = HORIZONTAL_ALIGNMENT_LEFT
	choice.expand_icon = true
	choice.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	choice.add_theme_constant_override("icon_max_width", 36)
	choice.add_theme_constant_override("h_separation", 12)
	_update_gift_button(choice, {})
	for gift in _gift_catalog:
		if str(saved.get("giftId", "")) in GiftPicker.alias_ids(gift):
			_update_gift_button(choice, gift)
			break
	row.add_child(choice)
	var amount := SpinBox.new()
	amount.min_value = 1
	amount.max_value = Rules.MAX_BALLOONS if action.selected < 2 else 3 if action.selected == 4 else 1 if action.selected >= 5 else Rules.MAX_WEAPON_TIER
	amount.value = float(saved.get("amount", 100 if action.selected == 0 else 50 if action.selected == 1 else 1))
	amount.custom_minimum_size.x = 110
	row.add_child(amount)
	var unit := _label("balon" if action.selected < 2 else "ahtapot" if action.selected == 4 else "eylem" if action.selected >= 5 else "kademe", 13, Color("a9c6cd"))
	unit.custom_minimum_size.x = 58
	row.add_child(unit)
	action.item_selected.connect(func(index: int):
		amount.max_value = Rules.MAX_BALLOONS if index < 2 else 3 if index == 4 else 1 if index >= 5 else Rules.MAX_WEAPON_TIER
		unit.text = "balon" if index < 2 else "ahtapot" if index == 4 else "eylem" if index >= 5 else "kademe"
	)
	row.add_child(_button("Dene", func():
		amount.apply()
		_test_action(ACTIONS[action.selected], int(amount.value), choice.get_meta("gift", {}))
	))
	row.add_child(_button("×", func(): _remove_rule(choice)))
	_gift_selects.append(choice)
	_action_selects.append(action)
	_amounts.append(amount)

func _remove_rule(choice: Button) -> void:
	var index := _gift_selects.find(choice)
	if index < 0:
		return
	_gift_selects.remove_at(index)
	_action_selects.remove_at(index)
	_amounts.remove_at(index)
	_rule_box.remove_child(choice.get_parent())
	choice.get_parent().queue_free()

func _update_gift_button(button: Button, gift: Dictionary) -> void:
	button.set_meta("gift", gift)
	button.icon = GiftPicker.icon_for(gift)
	button.text = "Hediye kataloğundan seç" if gift.is_empty() else str(gift.name) + "  ·  " + str(int(gift.get("coins", 0))) + " coin"

func _choose_gift(gift: Dictionary) -> void:
	_update_gift_button(_gift_selects[_editing_gift], gift)

func _set_panel(visible_now: bool) -> void:
	_picker.hide()
	if visible_now:
		_settings_panel.hide()
	_panel.visible = visible_now
	if visible_now or _settings_panel.visible or overview_active or _forced_win:
		player.set_blocked(true)
	else:
		player.resume_controls()

func _load_settings() -> void:
	_settings = {}
	var file := FileAccess.open("res://mod/art/gifts.json", FileAccess.READ)
	if file != null:
		var data: Variant = JSON.parse_string(file.get_as_text())
		if data is Array:
			_gift_catalog = GiftPicker.deduplicate_catalog(data)
	if FileAccess.file_exists(_settings_file):
		var parser := JSON.new()
		var saved: Variant = parser.data if parser.parse(FileAccess.get_file_as_string(_settings_file)) == OK else null
		if saved is Dictionary and (saved.get("schemaVersion") is float or saved.get("schemaVersion") is int) and int(saved.schemaVersion) in [1, 2, 3] and saved.get("rules", []) is Array:
			var valid_rules := true
			for rule in saved.get("rules", []):
				if not rule is Dictionary:
					valid_rules = false
			if valid_rules:
				_settings = saved
	else:
		# Apply the curated, identity-free preset only when no player save exists.
		# Existing empty/legacy/corrupt files retain their safe fallback behavior.
		var defaults: Variant = JSON.parse_string(FileAccess.get_file_as_string(INSTALL_DEFAULTS_FILE))
		if defaults is Dictionary:
			for key in ["preferences", "rules", "interactions"]:
				if defaults.has(key):
					_settings[key] = defaults[key].duplicate(true)
	_preferences = Preferences.normalize(_settings.get("preferences"))
	_interaction_values = InteractionSettings.normalize(_settings.get("interactions"))

func _save_rules() -> bool:
	var rules: Array = []
	var used: Dictionary = {}
	for index in range(_gift_selects.size()):
		var gift_id := str(_gift_selects[index].get_meta("gift", {}).get("id", ""))
		if not gift_id.is_empty() and used.has(gift_id):
			_notice("Aynı hediyeyi iki farklı eyleme seçme.")
			return false
		used[gift_id] = true
		rules.append({"giftId": gift_id, "action": ACTIONS[_action_selects[index].selected], "amount": int(_amounts[index].value)})
	var candidate := _settings.duplicate(true)
	candidate["username"] = _name_input.text.strip_edges().trim_prefix("@")
	candidate["rules"] = rules
	candidate["preferences"] = _preferences.duplicate()
	_interaction_values = _interactions_panel.values()
	candidate["interactions"] = _interaction_values.duplicate(true)
	if not _persist_settings(candidate):
		return false
	_send_configuration()
	_notice("Hediye, beğeni ve takip eylemleri kaydedildi.")
	return true

func _persist_settings(candidate: Dictionary) -> bool:
	candidate["schemaVersion"] = 3
	var temporary := _settings_file + ".tmp"
	var file := FileAccess.open(temporary, FileAccess.WRITE)
	if file == null:
		_notice("Ayarlar yazılamadı. Kayıt konumunu kontrol et.")
		return false
	file.store_string(JSON.stringify(candidate))
	file.flush()
	var write_error := file.get_error()
	file.close()
	if write_error != OK:
		_notice("Ayarlar kaydedilemedi. Diskteki boş alanı kontrol et.")
		return false
	var error := DirAccess.rename_absolute(ProjectSettings.globalize_path(temporary), ProjectSettings.globalize_path(_settings_file))
	if error != OK:
		_notice("Ayar dosyası güncellenemedi.")
		return false
	_settings = candidate
	return true

func _read_launch_intent() -> void:
	# An explicit launcher account is a session-only intent, never a saved preference.
	var name := OS.get_environment("BALLOON_LAUNCH_USERNAME").strip_edges().trim_prefix("@").to_lower()
	var valid := RegEx.new()
	valid.compile("^[a-z0-9_.]{2,32}$")
	if valid.search(name) != null:
		_launch_username = name
		_requested_live = name

func _connect_live() -> void:
	if not _save_rules():
		return
	var username := _name_input.text.strip_edges().trim_prefix("@")
	var valid := RegEx.new()
	valid.compile("^[A-Za-z0-9_.]{2,32}$")
	if valid.search(username) == null:
		_notice("Geçerli bir yayın kullanıcı adı yaz.")
		return
	if _ws.get_ready_state() != WebSocketPeer.STATE_OPEN:
		_requested_live = username
		_notice("Yayın yardımcısı hazırlanıyor. Hazır olduğunda @" + username + " hesabına bağlanılacak.")
		return
	_requested_live = username
	_send({"type": "connect", "username": username})

func _send(data: Dictionary) -> void:
	if _ws.get_ready_state() == WebSocketPeer.STATE_OPEN:
		_ws.send_text(JSON.stringify(data))

func _configured_gift_rules() -> Array:
	var expanded: Array = []
	var used: Dictionary = {}
	for saved in _settings.get("rules", []):
		var id := str(saved.get("giftId", ""))
		if id.is_empty(): continue
		var aliases: Array = [id]
		for gift in _gift_catalog:
			if id in GiftPicker.alias_ids(gift):
				aliases = GiftPicker.alias_ids(gift)
				break
		for alias in aliases:
			if used.has(alias):
				if used[alias].action != saved.action or int(used[alias].amount) != int(saved.amount):
					_notice("Aynı hediyenin iki eylemini düzeltip kaydet.")
					return []
				continue
			var rule: Dictionary = saved.duplicate()
			rule.giftId = alias
			expanded.append(rule)
			used[alias] = rule
	return expanded

func _send_configuration() -> void:
	_send({"type": "configure", "rules": _configured_gift_rules(), "interactions": _settings.get("interactions", InteractionSettings.DEFAULTS)})

func _poll_bridge(delta: float) -> void:
	_ws.poll()
	var socket_state := _ws.get_ready_state()
	if socket_state == WebSocketPeer.STATE_OPEN:
		if not _was_open:
			_was_open = true
			_send_configuration()
			if not _requested_live.is_empty():
				_send({"type": "connect", "username": _requested_live})
		var limit := 24
		while _ws.get_available_packet_count() > 0 and limit > 0:
			limit -= 1
			var message: Variant = JSON.parse_string(_ws.get_packet().get_string_from_utf8())
			if not message is Dictionary:
				continue
			if message.get("type") == "action" and not str(message.get("id", "")).is_empty():
				var source: Variant = message.get("sender", {})
				var sender := "İzleyici"
				if source is Dictionary:
					sender = str(source.get("nickname", source.get("username", sender))).left(40)
				_apply_action(str(message.get("action", "")), int(message.get("amount", 0)), str(message.id), sender, message, true)
			elif message.get("type") == "status":
				var status := str(message.get("status", "disconnected"))
				_connection.text = {"connected": "Yayına bağlı", "connecting": "Yayına bağlanıyor…", "error": "Bağlantı kurulamadı", "disconnected": "Yayın bağlantısı kapalı"}.get(status, status)
				if status == "error":
					_notice(str(message.get("message", "Bağlantı kurulamadı.")))
	elif socket_state == WebSocketPeer.STATE_CLOSED:
		if _was_open:
			_connection.text = "Yayın yardımcısı yeniden bağlanıyor…"
		_was_open = false
		_socket_retry -= delta
		if _socket_retry <= 0:
			_socket_retry = 5.0
			var port := OS.get_environment("BALLOON_BRIDGE_PORT")
			if port.is_empty():
				port = "21984"
			_ws.connect_to_url("ws://127.0.0.1:" + port)

func _notice(text: String) -> void:
	if is_instance_valid(_toast):
		_toast.text = text
		_notice_clock = 5.0

func _update_hud() -> void:
	_panel_status.text = _connection.text
	_balloon_counter.present(state.balloons)
	_balloon_counter.visible = not _panel.visible and not _settings_panel.visible
	_altitude_meter.present(state.height, Rules.MAX_HEIGHT)
	_altitude_meter.visible = not _panel.visible and not _settings_panel.visible
	_weapon_progress.present(state.weapon_tier, Rules.WEAPON_NAMES[state.weapon_tier], state.weapon_progress, state.weapon_target())
	_weapon_progress.visible = _balloon_counter.visible
	_sync_win_display()
	_wins_label.visible = _balloon_counter.visible
	_connection.visible = _balloon_counter.visible
	_notifications.visible = _balloon_counter.visible
	_toast.visible = _notice_clock > 0
	_crosshair.visible = not overview_active and not _panel.visible and not _settings_panel.visible

func _capture_preview() -> void:
	get_window().mode = Window.MODE_WINDOWED
	get_window().size = Vector2i(1280, 800)
	await get_tree().create_timer(2.0).timeout
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png(_qa_path("first-person.png"))
	var saved_tier: int = state.weapon_tier
	for tier_index in range(Rules.WEAPON_NAMES.size()):
		state.weapon_tier = tier_index
		player.set_tier(tier_index)
		_update_hud()
		await get_tree().create_timer(0.18).timeout
		await RenderingServer.frame_post_draw
		get_viewport().get_texture().get_image().save_png(_qa_path("weapon-%d.png" % tier_index))
	state.weapon_tier = saved_tier
	player.set_tier(state.weapon_tier)
	overview.current = true
	player.camera.current = false
	player.get_node("Head/Camera/SubViewportContainer").hide()
	player.set_blocked(true)
	_hud.hide()
	overview.global_position = Vector3(18, 5.6, 34)
	overview.look_at(Vector3(0, 6, -8))
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png(_qa_path("street.png"))
	overview.global_position = Vector3(8.5, 2.15, -2.8)
	overview.look_at(neighbor.position + Vector3(0, 1.05, 0))
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png(_qa_path("neighbor-detail.png"))
	overview.global_position = Vector3(4.8, 8.1, 1.0)
	overview.look_at(spouse.global_position + Vector3(0, 0.65, -0.15))
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png(_qa_path("spouse-detail.png"))
	state.apply_action("add_balloons", 400)
	cloud.set_count(state.balloons)
	overview_active = true
	await get_tree().create_timer(4.0).timeout
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png(_qa_path("preview.png"))
	overview_active = false
	var bounds := AABB(cloud.centers[0], Vector3.ZERO)
	for point: Vector3 in cloud.centers:
		bounds = bounds.expand(point)
	var center := cloud.to_global(bounds.get_center())
	overview.global_position = center + Vector3(0.35, -0.22, 1).normalized() * (bounds.size.y + 2.0) * 1.14
	overview.look_at(center - Vector3.UP * 0.45)
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png(_qa_path("balloons-detail.png"))
	var closest := 0
	for index in range(cloud.centers.size()):
		if overview.global_position.distance_squared_to(cloud.to_global(cloud.centers[index])) < overview.global_position.distance_squared_to(cloud.to_global(cloud.centers[closest])):
			closest = index
	var hit_target: Vector3 = cloud.to_global(cloud.centers[closest])
	var toward: Vector3 = (hit_target - overview.global_position).normalized()
	pellets.fire(hit_target - toward * 2.0, toward, 0)
	await get_tree().create_timer(0.13).timeout
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png(_qa_path("burst-detail.png"))
	_hud.show()
	_set_panel(true)
	# Illustrate two distinct gift amounts without writing preview settings.
	if _gift_selects.size() >= 2:
		_update_gift_button(_gift_selects[0], _gift_catalog[0])
		_update_gift_button(_gift_selects[1], _gift_catalog[2])
		_action_selects[0].select(0)
		_action_selects[1].select(0)
		_amounts[0].value = 100
		_amounts[1].max_value = 1000
		_amounts[1].value = 1000
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png(_qa_path("actions-panel.png"))
	_gift_selects[0].pressed.emit()
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png(_qa_path("gift-catalog.png"))
	_picker.hide()
	_rule_tabs.current_tab = 1
	# Illustrate optional engagement controls without saving example bindings.
	_interactions_panel.load_values({"like": {"enabled": true, "threshold": 100, "action": "pop_balloons", "amount": 10}, "follow": {"enabled": true, "action": "add_balloons", "amount": 20}})
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png(_qa_path("engagement-panel.png"))
	_set_settings_panel(true)
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png(_qa_path("settings-panel.png"))
	_set_settings_panel(false)
	_set_panel(false)
	player.set_blocked(true)
	_hud.hide()
	state.balloons = 60
	state.height = 0
	state.vertical_speed = 0
	cloud.reset_cloud(60)
	house.position.y = 0
	home.reset_round()
	home.arm()
	neighbor.position = Vector3(3, 0.1, 0.2)
	neighbor.visible = true
	overview_active = false
	overview.current = true
	player.camera.current = false
	overview.global_position = Vector3(9.5, 4.2, 9)
	overview.look_at(Vector3(0, 2.3, -4))
	# Real rendered countdown/door sequence with only its own QA wins file.
	_hud.show()
	await get_tree().create_timer(4.0).timeout
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png(_qa_path("home-countdown.png"))
	await get_tree().create_timer(5.1).timeout
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png(_qa_path("home-entering.png"))
	await get_tree().create_timer(2.1).timeout
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png(_qa_path("home-victory.png"))
	overview.global_position = Vector3(3.3, 5.7, -0.9)
	overview.look_at(Vector3(2.05, 5.2, -4.35))
	_hud.hide()
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png(_qa_path("reunion-detail.png"))
	if FileAccess.file_exists(_wins_file):
		DirAccess.remove_absolute(ProjectSettings.globalize_path(_wins_file))
	await _quit_cleanly()

func _run_smoke() -> void:
	await get_tree().create_timer(0.8).timeout
	var checks: Array = []
	checks.append(state.balloons == Rules.INITIAL_BALLOONS and is_equal_approx(state.height, Rules.MAX_HEIGHT))
	_apply_action("add_balloons", 1000, "qa-add")
	checks.append(state.balloons == mini(Rules.MAX_BALLOONS, Rules.INITIAL_BALLOONS + 1000) and cloud.count == state.balloons)
	checks.append(not _apply_action("add_balloons", 1000, "qa-add"))
	for n in range(Rules.WEAPON_NAMES.size()):
		_apply_action("upgrade_weapon", 1, "qa-up-" + str(n))
		await get_tree().create_timer(0.15).timeout
	checks.append(state.weapon_tier == Rules.MAX_WEAPON_TIER and player.tier == Rules.MAX_WEAPON_TIER)
	await get_tree().create_timer(2.0).timeout
	checks.append(is_equal_approx(state.height, state.target_height()))
	var target: Vector3 = cloud.to_global(cloud.centers[0])
	var start := target + Vector3(0, 0, 3)
	checks.append(pellets.fire(start, Vector3(0, 0, -1), 0))
	await get_tree().create_timer(0.2).timeout
	checks.append(state.popped > 0 and state.balloons == cloud.count)
	_apply_action("pop_balloons", 1000000, "qa-clear")
	for _batch in range(15000):
		if cloud._queued_blasts.is_empty(): break
		cloud._advance_queued_blasts()
	checks.append(state.balloons == 0 and cloud.visible_count == 0)
	_reset_round()
	checks.append(state.balloons == Rules.INITIAL_BALLOONS and state.height == Rules.INITIAL_HEIGHT and state.weapon_tier == 0 and pellets.active_count() == 0)
	checks.append(not _apply_action("add_balloons", 1000, "qa-add"))
	var front_index := 0
	for index in range(cloud.centers.size()):
		if cloud.centers[index].z > cloud.centers[front_index].z:
			front_index = index
	player.camera.look_at(cloud.to_global(cloud.centers[front_index]))
	Input.action_press("shoot")
	await get_tree().create_timer(0.70).timeout
	Input.action_release("shoot")
	# The opening is now 120 m above the garden: wait for the actual marble
	# flight instead of asserting a distant impact in the old near-house time.
	await get_tree().create_timer(1.5).timeout
	checks.append(state.popped > 0 and state.balloons < Rules.INITIAL_BALLOONS)
	_reset_round()
	await get_tree().create_timer(0.25).timeout
	var result := {"passed": not checks.has(false), "checks": checks, "engine": Engine.get_version_info().string, "localSyntheticOnly": true, "liveGiftTested": false}
	var file := FileAccess.open(_qa_path("app-smoke.json"), FileAccess.WRITE)
	file.store_string(JSON.stringify(result, "  "))
	file.close()
	print("BALLOON_APP_SMOKE ", JSON.stringify(result))
	await _quit_cleanly(0 if result.passed else 1)

func _notification(what: int) -> void:
	if what == NOTIFICATION_WM_CLOSE_REQUEST:
		_quit_cleanly.call_deferred()
	elif what == NOTIFICATION_APPLICATION_FOCUS_OUT and is_instance_valid(player):
		player.set_window_focused(false)
	elif what == NOTIFICATION_APPLICATION_FOCUS_IN and is_instance_valid(player):
		player.set_window_focused(true)

func _quit_cleanly(exit_code: int = 0) -> void:
	if _quitting:
		return
	_quitting = true
	if is_instance_valid(action_fx):
		action_fx.clear()
	_pending_animations.clear()
	_animation_ids.clear()
	_manual_tests.clear()
	if is_instance_valid(_preferences_timer) and not _preferences_timer.is_stopped():
		_preferences_timer.stop()
		_save_preferences()
	if is_instance_valid(player):
		player.set_blocked(true)
		player.set_process(false)
		player.sound_footsteps.stream_paused = false
		player.sound_footsteps.stop()
		player.sound_footsteps.stream = null
		player.stop_shot_audio()
	Audio.shutdown()
	if is_instance_valid(_notifications):
		_notifications.shutdown_audio()
	if is_instance_valid(pellets):
		pellets.clear()
	if is_instance_valid(rockets):
		rockets.clear()
	if is_instance_valid(helpers):
		helpers.clear()
	for sound in _pop_sounds:
		sound.stop()
		sound.stream = null
	for sound in _bubble_sounds:
		sound.stop()
		sound.stream = null
	# Mixer retirement needs wall-clock time; a stalled frame must not consume
	# a newly created simulation timer and skip the audio handoff.
	var audio_deadline := Time.get_ticks_usec() + 150000
	while Time.get_ticks_usec() < audio_deadline:
		await get_tree().process_frame
	await get_tree().process_frame
	get_tree().quit(exit_code)

func _qa_path(filename: String) -> String:
	var folder := OS.get_environment("BALLOON_QA_DIR")
	if folder.is_empty():
		folder = ProjectSettings.globalize_path("res://qa")
	DirAccess.make_dir_recursive_absolute(folder)
	return folder.path_join(filename)

func _run_performance() -> void:
	player.set_blocked(true)
	overview_active = true
	overview.current = true
	player.camera.current = false
	player.get_node("Head/Camera/SubViewportContainer").hide()
	state.apply_action("add_balloons", 1000000)
	cloud.set_count(state.balloons)
	await get_tree().create_timer(2.0).timeout
	var frame_times: Array[float] = []
	var long_frames: Array = []
	for frame in range(240):
		var before := Time.get_ticks_usec()
		if frame % 4 == 0:
			var target: Vector3 = cloud.to_global(cloud.centers[(frame * 73) % cloud.centers.size()])
			pellets.fire(target + Vector3(0, 0, 5), Vector3(0, 0, -1), 0)
		await get_tree().process_frame
		var elapsed := float(Time.get_ticks_usec() - before) / 1000.0
		frame_times.append(elapsed)
		if elapsed > 40.0:
			long_frames.append({"frame": frame, "ms": elapsed})
	frame_times.sort()
	var total := 0.0
	for elapsed in frame_times:
		total += elapsed
	var result := {"frames": frame_times.size(), "averageFrameMs": total / frame_times.size(), "p95FrameMs": frame_times[int(frame_times.size() * 0.95)], "visibleBalloons": cloud.visible_count, "logicalBalloons": state.balloons, "activePellets": pellets.active_count(), "popped": state.popped, "gpu": RenderingServer.get_video_adapter_name(), "drawCalls": Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME), "staticMemoryBytes": OS.get_static_memory_usage(), "syntheticOnly": true}
	result["passed"] = result.averageFrameMs < 50 and result.p95FrameMs < 100 and state.popped > 0
	result["maximumFrameMs"] = frame_times.back()
	result["longFrames"] = long_frames
	var file := FileAccess.open(_qa_path("performance.json"), FileAccess.WRITE)
	file.store_string(JSON.stringify(result, "  "))
	file.close()
	print("BALLOON_PERFORMANCE ", JSON.stringify(result))
	await _quit_cleanly(0 if result.passed else 1)

func _exit_tree() -> void:
	_ws.close()
