extends SceneTree

const Rules = preload("res://mod/flight_state.gd")
const MODEL_FILES := ["blaster-0.glb", "blaster-1.glb", "blaster-2.glb", "blaster-3.glb", "blaster-dual-shotgun.glb", "blaster-4.glb", "blaster-5.glb", "blaster-6.glb", "blaster-7.glb", "blaster-8.glb"]
var checks: Array[Dictionary] = []

func _initialize() -> void:
	_run.call_deferred()

func _check(value: bool, label: String) -> void:
	checks.append({"name": label, "passed": value})

func _has_member(object: Object, member: String) -> bool:
	return object.get_property_list().any(func(property): return property.name == member)

func _run() -> void:
	create_timer(25.0).timeout.connect(func(): quit(2))
	_check(Rules.WEAPON_NAMES == ["Hava tabancası", "Seri atar", "M249", "Çifte pompalı", "İkili Çifte Pompalı", "Minigun", "Çift Minigun", "Savaş Makinesi", "Roketatar", "Çift Roketatar"] and Rules.MAX_WEAPON_TIER == 9,
		"Ten tiers insert the dual shotgun at four and shift the original later weapons by one")
	_check(Rules.COOLDOWNS == [0.48, 0.23, 0.065, 0.42, 0.32, 0.032, 0.024, 0.065, 0.6, 0.5] and Rules.PELLETS == [1, 1, 1, 32, 64, 1, 2, 18, 1, 2] and Rules.SPREAD == [0.0, 0.0, 0.0, 0.085, 0.1, 0.0, 0.035, 0.06, 0.0, 0.045],
		"The ten-weapon cadence, trigger quantity and spread contract is explicit")
	var factory: GDScript = load("res://mod/toy_blaster.gd")
	_check(factory.MODELS.size() == 10, "The model factory exposes all ten active tiers")
	for tier in range(10):
		_check(factory.MODELS[tier].resource_path.get_file() == MODEL_FILES[tier], "Tier %d retains its correct original or inserted model asset" % tier)
	var presets := ConfigFile.new()
	_check(presets.load("res://export_presets.cfg") == OK, "Export preset is available for active-model inclusion checks")
	for section in presets.get_sections():
		if not presets.has_section_key(section, "exclude_filter"):
			continue
		var exclusions := Array(str(presets.get_value(section, "exclude_filter")).split(",", false))
		for tier in range(10):
			var resource: String = "mod/art/blasters/" + MODEL_FILES[tier]
			_check(ResourceLoader.exists("res://" + resource) and not exclusions.any(func(pattern): return resource.match(str(pattern).strip_edges()) or (resource + ".import").match(str(pattern).strip_edges())), "Export %s retains active weapon %d and its import" % [section, tier])
		for resource in ["mod/art/audio/shot-orb.wav", "mod/art/audio/rocket-explosion.wav", "mod/rocket_visual.gd", "mod/missile_effects.gd", "mod/art/rocket_plume.gdshader"]:
			_check(exclusions.any(func(pattern): return resource.match(str(pattern).strip_edges())), "Export %s still excludes retired rocket resource %s" % [section, resource])
	var game = load("res://mod/main.tscn").instantiate()
	var prefix := "user://seven-weapon-qa-%d" % OS.get_process_id()
	game._settings_file = prefix + "-settings.json"
	game._wins_file = prefix + "-wins.json"
	root.add_child(game)
	current_scene = game
	game.set_process(false)
	game.set_physics_process(false)
	game.player.set_blocked(true)
	game.player.set_process(false)
	game.pellets.set_physics_process(false)
	game.cloud.set_physics_process(false)
	_check(game.get_window().content_scale_aspect == Window.CONTENT_SCALE_ASPECT_EXPAND,
		"The viewport still expands without letterbox bands")
	game.pellets.clear()
	for tier in range(8):
		_check(game.pellets.fire(Vector3(0, 100, 20), Vector3.FORWARD, tier), "Normal tier %d launches a piercing pellet" % tier)
		_check(is_equal_approx(game.pellets._velocities[tier].length(), [105.0, 105.0, 105.0, 105.0, 105.0, 105.0, 130.0, 260.0][tier]) and is_equal_approx(game.pellets._lifetimes[tier], [2.5, 2.5, 2.5, 2.5, 2.5, 2.5, 1.6, 0.65][tier]), "Tier %d keeps its agreed projectile speed and lifetime" % tier)
	var active_before: int = game.pellets.active_count()
	_check(not game.pellets.fire(Vector3(0, 100, 20), Vector3.FORWARD, 8) and not game.pellets.fire(Vector3(0, 100, 20), Vector3.FORWARD, 9) and not game.pellets.fire(Vector3(0, 100, 20), Vector3.FORWARD, 10) and not game.pellets.fire(Vector3(0, 100, 20), Vector3.FORWARD, -1) and game.pellets.active_count() == active_before,
		"Rocket tiers and invalid tiers are rejected without allocating a pellet")
	_check(not game.pellets.fire(Vector3.ZERO, Vector3.ZERO, 0), "Zero-direction normal projectiles remain rejected")
	game.pellets.clear()
	var accepted := 0
	for index in range(386):
		if game.pellets.fire(Vector3(0, 250, 20), Vector3.FORWARD, 6 + index % 2):
			accepted += 1
	_check(game.pellets.LIMIT == 384 and game.pellets.MAX_CONTACTS_PER_STEP == 32 and accepted == 384 and game.pellets.active_count() == 384,
		"Rapid tiers share the 384-projectile cap and 32-contact step budget")
	game.pellets.clear()
	_check(_has_member(game, "rockets") and is_instance_valid(game.rockets) and game.rockets.cloud == game.cloud,
		"The game integrates a separate rocket pool against its authoritative balloon cloud")
	var before_rockets: int = game.rockets.active_count()
	game._on_pellet_fired(Vector3(0, 250, 20), Vector3.FORWARD, 8)
	game._on_pellet_fired(Vector3(0, 250, 20), Vector3.FORWARD, 9)
	_check(game.rockets.active_count() == before_rockets + 2 and game.pellets.active_count() == 0,
		"The normal player-shot handler routes both rocket tiers exclusively to RocketPool")
	game.rockets.clear()
	_check(game.rockets.SINGLE_DAMAGE == 5000 and game.rockets.DUAL_DAMAGE == 7500, "Single and dual rockets retain their agreed per-projectile logical damage")
	for script_path in ["res://mod/main.gd", "res://mod/pellet_pool.gd"]:
		var source := FileAccess.get_file_as_string(script_path)
		_check(not source.contains("rocket_visual.gd") and not source.contains("missile_effect.gd"), "Runtime has no rocket resource preload: " + script_path)
	for member in ["_rocket_models", "_rocket_pool", "_active_rockets"]:
		_check(not _has_member(game.pellets, member), "Projectile pool has no legacy rocket member: " + member)
	game.state.apply_action("upgrade_weapon", Rules.MAX_BALLOONS)
	game.player.set_tier(99)
	await create_timer(0.25).timeout
	game._update_hud()
	_check(game.state.weapon_tier == Rules.MAX_WEAPON_TIER and game.player.tier == Rules.MAX_WEAPON_TIER,
		"Explicit upgrades and out-of-range player selection clamp to the tenth weapon")
	var labels: Array[Node] = game._weapon_progress.find_children("*", "Label", true, false)
	var hud_text := ""
	for label: Label in labels:
		hud_text += label.text + " "
	_check(game._weapon_progress.visible and hud_text.contains("Çift Roketatar") and game._weapon_progress.title.text.begins_with("10/10"),
		"Final-tier HUD presents the dual rocket and its complete progression")
	_check(game._requested_live.is_empty() and not game._was_open, "No LIVE session was opened")
	game.pellets.clear()
	game._preferences_timer.stop()
	for suffix in ["-settings.json", "-settings.json.tmp", "-wins.json", "-wins.json.tmp"]:
		if FileAccess.file_exists(prefix + suffix):
			DirAccess.remove_absolute(ProjectSettings.globalize_path(prefix + suffix))
	var result := {"passed": checks.all(func(item): return item.passed), "checks": checks, "syntheticOnly": true, "liveEventsTested": false}
	print("BALLOON_SEVEN_WEAPON ", JSON.stringify(result))
	await game._quit_cleanly(0 if result.passed else 1)
