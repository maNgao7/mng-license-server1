extends SceneTree
const PortraitCache = preload("res://mod/portrait_cache.gd")
var checks: Array[Dictionary] = []

func _initialize() -> void:
	_run.call_deferred()

func _check(ok: bool, message: String) -> void:
	checks.append({"name": message, "passed": ok})

func _run() -> void:
	var game = load("res://mod/main.tscn").instantiate()
	var prefix := "user://notification-qa-%d" % OS.get_process_id()
	game._settings_file = prefix + "-settings.json"
	game._wins_file = prefix + "-wins.json"
	root.add_child(game)
	current_scene = game
	await process_frame
	game.set_process(false)
	game.set_physics_process(false)
	game.player.set_blocked(true)
	game.cloud.set_physics_process(false)
	game.addition_effect.set_physics_process(false)
	# Leave room under the one-million cap to exercise a real addition, rather
	# than claiming a capped no-op should create a thousand-balloon notification.
	game.state.balloons = 20000
	game.cloud.set_count(game.state.balloons)
	var feed = game._notifications
	feed.set_process(false)
	var sender := {"username": "preview_sender", "nickname": "TikMnG Örnek", "avatarUrl": "https://p16.tiktokcdn.com/preview-portrait.png"}
	# A clearly labelled local fixture, not a claimed live portrait download.
	feed._portraits._cache[sender.avatarUrl] = load("res://mod/art/icon.svg")
	var metadata := {"sender": sender, "presentation": {"source": "gift", "giftId": "5655", "giftName": "Gül", "giftCount": 10}}
	_check(game._apply_action("add_balloons", 1000, "notice-gift", "TikMnG Örnek", metadata), "Applied gift creates gameplay and presentation through the normal entry")
	_check(game.state.balloons == 21000 and feed._cards.size() == 1, "One thousand balloons are counted once and create one small notification")
	var card: Control = feed._cards[0].node
	var label_texts: Array[String] = []
	for label in card.find_children("*", "Label", true, false):
		label_texts.append(label.text)
	_check(label_texts.has("1.000 balon ekledi") and label_texts.has("Gül ×10") and label_texts.has("TikMnG Örnek"), "Notification contains name, exact amount, gift name and gift quantity")
	_check(feed._cards[0].portrait.texture != null and card.find_children("*", "TextureRect", true, false).size() == 1, "The round portrait and packaged gift image are both present")
	_check(not game._apply_action("add_balloons", 1000, "notice-gift", "TikMnG Örnek", metadata) and feed._cards.size() == 1 and game.state.balloons == 21000, "A duplicate gift cannot repeat its notification, balloon count or addition effect")
	_check(game.addition_effect.bursts == 1 and game.addition_effect._pieces.size() <= 48 and game.cloud._addition_age == 0.0, "Balloon addition starts a bounded inside-bunch glint and one short glow")
	var positions: Array[Vector3] = game.cloud.centers.duplicate()
	for frame in range(60):
		game.addition_effect._physics_process(1.0 / 60.0)
		game.cloud._physics_process(1.0 / 60.0)
	_check(game.addition_effect._pieces.is_empty() and game.cloud._addition_age >= 0.55 and game.state.balloons == 21000, "Addition animation expires without changing logical balloons")
	_check(game.cloud.centers.size() == positions.size(), "Addition presentation never allocates extra balloon actors")
	for bad in ["http://p16.tiktokcdn.com/p.png", "https://127.0.0.1/p.png", "https://localhost/p.png", "https://p16.tiktokcdn.com.evil.invalid/p.png", "https://p16.tiktokcdn.com@127.0.0.1/p.png", "https://p16.tiktokcdn.com:444/p.png"]:
		_check(not PortraitCache.allowed_url(bad), "Portrait cache rejects non-CDN, local, ambiguous and non-HTTPS URLs")
	_check(PortraitCache.allowed_url(sender.avatarUrl), "The known HTTPS TikTok portrait CDN is allowed")
	var upgrade_metadata := {"sender": sender, "presentation": {"source": "gift", "giftId": "5269", "giftName": "TikTok", "giftCount": 1}}
	_check(game._apply_action("upgrade_weapon", 1, "notice-upgrade", "TikMnG Örnek", upgrade_metadata), "Weapon gift uses the same notification entry")
	var upgrade_texts: Array[String] = []
	for label in feed._cards[1].node.find_children("*", "Label", true, false):
		upgrade_texts.append(label.text)
	_check(upgrade_texts.has("Silah ↑ Seri atar"), "Weapon notification identifies the resulting weapon")
	for window_size in [Vector2i(960, 640), Vector2i(1280, 800), Vector2i(1920, 1080), Vector2i(2560, 1080)]:
		root.size = window_size
		await process_frame
		await process_frame
		game._update_hud()
		var win_rect: Rect2 = game._wins_label.get_global_rect()
		_check(win_rect.position.y >= game._balloon_counter.get_global_rect().end.y - 8 and absf(win_rect.get_center().x - game._hud.size.x * 0.5) < 2 and game._wins_label.get_theme_font_size("font_size") == 16, "Small WIN stays centered directly under the balloon total at %s" % window_size)
		_check(game._hud.get_global_rect().encloses(card.get_global_rect()), "Notification fits the actual viewport at %s" % window_size)
		_check(card.size.x <= 360 and card.size.y <= 58,
			"The notification stays compact while keeping two readable text lines at %s" % window_size)
		var hud_rect: Rect2 = game._hud.get_global_rect()
		_check(absf(card.get_global_rect().get_center().x - hud_rect.get_center().x) < 2.0 and card.get_global_rect().position.y > hud_rect.get_center().y and card.get_global_rect().end.y < hud_rect.end.y - 80.0,
			"Notifications sit at the lower centre, above the bottom edge at %s" % window_size)
		_check(feed._cards[1].node.get_global_rect().end.y < card.get_global_rect().position.y - 5.0,
			"The second speech bubble stacks upward without overlapping the lower bubble at %s" % window_size)
	var bubble_style: StyleBoxFlat = card.get_theme_stylebox("panel")
	_check(bubble_style.bg_color.r > 0.9 and bubble_style.bg_color.g > 0.9 and bubble_style.corner_radius_top_left >= 28 and bubble_style.border_width_left == 0,
		"The notification uses warm off-white paper and a round speech-bubble silhouette without a dark box border")
	_check(feed.mouse_filter == Control.MOUSE_FILTER_IGNORE and card.mouse_filter == Control.MOUSE_FILTER_IGNORE, "Notifications do not intercept aiming or firing input")
	var label_sizes: Dictionary = {}
	for label in card.find_children("*", "Label", true, false):
		label_sizes[label.text] = label.get_theme_font_size("font_size")
	_check(label_sizes.get("1.000 balon ekledi") == 17 and label_sizes.get("TikMnG Örnek") == 12 and label_sizes.get("Gül ×10") == 10,
		"Main action is large and clear; name and gift detail have distinctly smaller type")
	if "--capture" in OS.get_cmdline_user_args():
		root.mode = Window.MODE_WINDOWED
		root.size = Vector2i(1280, 800)
		game._story_label.hide()
		game.player.camera.current = false
		game.player.get_node("Head/Camera/SubViewportContainer").hide()
		game.overview.current = true
		game.overview.global_position = Vector3(13, 7, 19)
		game.overview.look_at(Vector3(0, 5, -8))
		# The startup shader warmup cover is asynchronous even with game ticks off.
		await create_timer(0.7).timeout
		feed._process(0.2)
		await process_frame
		await RenderingServer.frame_post_draw
		root.get_texture().get_image().save_png("res://qa/notification-showcase.png")
	feed._process(1.9)
	_check(feed._cards.is_empty(), "Notifications clear within two seconds, without waiting for the old longer lifetime")
	for index in range(200):
		feed.push_action("burst-%d" % index, "add_balloons", 100, {"username": "viewer-%d" % index, "nickname": "Örnek"}, {}, "")
	_check(feed._cards.size() <= 2 and feed._pending.size() <= 12, "Dense gifts cannot allocate an unbounded notification queue")
	feed._process(6.0)
	feed._process(3.0)
	_check(feed._cards.is_empty() and feed._pending.is_empty(), "Old notifications expire instead of replaying seconds of stale backlog")
	game._reset_round()
	_check(game.addition_effect._pieces.is_empty() and game.cloud._addition_age > 0.55, "A clean new round removes transient addition visuals")
	var result := {"passed": checks.all(func(check): return check.passed), "checks": checks, "syntheticOnly": true}
	print("BALLOON_NOTIFICATION ", JSON.stringify(result))
	await game._quit_cleanly(0 if result.passed else 1)
