extends SceneTree
## Isolated UI/contract regression: no LiveWar, bridge, persistence or LIVE.

const Palette = preload("../mod/SoldierPalette.gd")
const ArmyCard = preload("../mod/ArmyCard.gd")
var failures: int = 0
var checks: int = 0


class PublisherApp:
	extends Node
	var ui_font: Font
	var selected_player: String = ""
	var troops: Dictionary = {"alice": 250, "bob": 0}
	var grants: Array[Dictionary] = []
	var inspected: Array[String] = []
	var closed: int = 0
	var grant_result: Variant = {"ok": true}
	var blocked: bool = false

	func can_grant_soldiers(id: String, amount: int) -> bool:
		return not blocked and troops.has(id) and amount > 0 and amount <= 9007199254740991 - int(troops[id])

	func grant_publisher_soldiers(id: String, amount: int) -> Variant:
		grants.append({"id": id, "amount": amount})
		if not can_grant_soldiers(id, amount):
			return {"ok": false}
		var ok: bool = grant_result == true if grant_result is bool else grant_result.get("ok", false) == true
		if ok:
			troops[id] = int(troops[id]) + amount
		return grant_result

	func box_style(fill: Color, edge: Color = Color.TRANSPARENT, radius: int = 10) -> StyleBoxFlat:
		var style := StyleBoxFlat.new()
		style.bg_color = fill
		style.border_color = edge
		style.set_border_width_all(1)
		style.set_corner_radius_all(radius)
		return style

	func text(parent: Node, value: String, font_size: int, color: Color) -> Label:
		var label := Label.new()
		label.text = value
		label.add_theme_font_size_override("font_size", font_size)
		label.add_theme_color_override("font_color", color)
		label.add_theme_font_override("font", ui_font)
		parent.add_child(label)
		return label

	func button(parent: Node, value: String, action: Callable, _primary: bool = false) -> Button:
		var control := Button.new()
		control.text = value
		control.add_theme_font_override("font", ui_font)
		control.pressed.connect(action)
		parent.add_child(control)
		return control

	func open_army_details(id: String) -> void:
		inspected.append(id)

	func close_army_details() -> void:
		closed += 1

	func army_drag_preview(_id: String) -> Control:
		return Label.new()


func _initialize() -> void:
	call_deferred("run")


func run() -> void:
	check_payloads()
	check_text_amounts()
	var app := PublisherApp.new()
	var font := SystemFont.new()
	font.font_names = PackedStringArray(["Segoe UI", "Arial", "Noto Sans"])
	app.ui_font = font
	root.add_child(app)
	var host := HBoxContainer.new()
	root.add_child(host)
	var sidebar := VBoxContainer.new()
	sidebar.custom_minimum_size.x = 374
	host.add_child(sidebar)
	var card := ArmyCard.new()
	card.app = app
	card.player_id = "alice"
	card.custom_minimum_size = Vector2(280, 64)
	sidebar.add_child(card)
	var card_content := Label.new()
	card_content.text = "Alice"
	card_content.mouse_filter = Control.MOUSE_FILTER_IGNORE
	card.add_child(card_content)
	var map_frame := VBoxContainer.new()
	map_frame.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	host.add_child(map_frame)
	var palette := Palette.new()
	host.add_child(palette)
	palette.configure(app)
	palette.configure(app)
	check(palette.get_child_count() == 1, "reconfiguration does not duplicate the palette")
	check(palette.preset_grid.get_child_count() == 100, "all 50-step presets through 5000 exist")
	for index: int in range(100):
		var tile: PanelContainer = palette.preset_grid.get_child(index)
		check(tile.drag_data() == {"tikmng_soldiers": (index + 1) * 50}, "preset emits only exact soldiers: %d" % index)
	check(palette.custom_drag_data() == {"tikmng_soldiers": 1000}, "custom default is 1000, with no sender fields")
	check_card_drops(app, card)
	check_custom_grants(app, palette)
	for viewport_size: Vector2i in [Vector2i(1280, 800), Vector2i(1920, 1080), Vector2i(960, 540), Vector2i(800, 600)]:
		root.size = viewport_size
		host.size = Vector2(viewport_size)
		await process_frame
		await process_frame
		check(palette.size.x >= 124 and palette.size.x <= 164, "compact palette width at %s" % viewport_size)
		check(is_equal_approx(palette.size.y, host.size.y), "palette spans the map body's height")
		check(palette.position.x >= map_frame.position.x + map_frame.size.x, "palette is the far-right map sibling")
		check(palette.get_global_rect().encloses(palette.add_button.get_global_rect()), "Ekle stays inside lower panel")
		check(palette.get_global_rect().encloses(palette.amount_input.get_global_rect()), "custom field stays inside panel")
		var tile: PanelContainer = palette.preset_grid.get_child(0)
		check(is_equal_approx(tile.size.x, tile.size.y), "preset tiles are square at %s" % viewport_size)
		check(tile.size.x >= 50 and tile.amount_label.mouse_filter == Control.MOUSE_FILTER_IGNORE,
			"readable tile label does not intercept dragging")
		check(palette.custom_tile.size.x > tile.size.x * 2, "custom drag tile spans the wider lower panel")
	var footer_y: float = palette.amount_input.global_position.y
	palette.amount_scroll.scroll_vertical = 100000
	await process_frame
	await process_frame
	var bar: VScrollBar = palette.amount_scroll.get_v_scroll_bar()
	check(bar.max_value > bar.page and bar.value > 0, "more amounts scroll independently")
	check(is_equal_approx(palette.amount_input.global_position.y, footer_y), "custom footer remains anchored while scrolling")
	var last_tile: Control = palette.preset_grid.get_child(99)
	check(palette.amount_scroll.get_global_rect().intersects(last_tile.get_global_rect()), "5000 preset is reachable")
	# Exercise the existing click-inspect path and a real viewport army drag.
	var press := InputEventMouseButton.new()
	press.button_index = MOUSE_BUTTON_LEFT
	press.pressed = true
	press.position = Vector2(8, 8)
	var release := InputEventMouseButton.new()
	release.button_index = MOUSE_BUTTON_LEFT
	release.position = Vector2(8, 8)
	card._gui_input(press)
	card._gui_input(release)
	check(app.inspected == ["alice"], "ordinary card clicks still inspect that army")
	card.set_meta("can_drag", false)
	check(card._get_drag_data(Vector2.ZERO) == null, "existing disabled army drag remains disabled")
	card.set_meta("can_drag", true)
	await check_army_drag(card, app)
	await check_tile_drag(last_tile, card, app, 5000)
	palette.choose_amount(23)
	await check_tile_drag(palette.custom_tile, card, app, 23)
	host.queue_free()
	app.queue_free()
	await process_frame
	print("FETIH_SOLDIER_PALETTE: %d checks, %d failures" % [checks, failures])
	if failures == 0:
		print("FETIH_SOLDIER_PALETTE_OK")
	quit(0 if failures == 0 else 1)


func check_payloads() -> void:
	check(Palette.soldiers_from_drag({"tikmng_soldiers": 50}) == 50, "valid payload preserves exact amount")
	check(Palette.soldiers_from_drag({"tikmng_soldiers": Palette.MAX_SOLDIERS}) == Palette.MAX_SOLDIERS,
		"safe integer boundary remains exact")
	var invalid: Array[Variant] = [null, [], "50", 50, {}, {"soldiers": 50}, {"troops": 50},
		{"tikmng_soldiers": 0}, {"tikmng_soldiers": -50}, {"tikmng_soldiers": 50.0},
		{"tikmng_soldiers": true}, {"tikmng_soldiers": "50"}, {"tikmng_soldiers": null},
		{"tikmng_soldiers": Palette.MAX_SOLDIERS + 1}, {"tikmng_soldiers": 9223372036854775807},
		{&"tikmng_soldiers": 50}, {"tikmng_army": "alice"},
		{"type": "gift", "troops": 50}, {"giftId": 5655, "soldiers": 50}]
	for data: Variant in invalid:
		check(Palette.soldiers_from_drag(data) == 0, "reject malformed/overflow payload: %s" % str(data))
	for field: String in ["gift", "giftId", "giftCoinValue", "repeatCount", "username", "nickname", "sender",
		"participantId", "profile", "type", "eventId", "source", "tikmng_army", "troops", "amount"]:
		var data: Dictionary = {"tikmng_soldiers": 50}
		data[field] = "untrusted"
		check(Palette.soldiers_from_drag(data) == 0, "whitelist rejects extra field: " + field)


func check_text_amounts() -> void:
	for invalid: String in ["", " ", "0", "0000", "-1", "+50", "1.5", "1e3", "1,000", "1 000", "１２", "1\n0",
		"NaN", "9007199254740992", "9223372036854775808", "99999999999999999999999999999999"]:
		check(Palette.amount_from_text(invalid) == 0, "invalid custom text rejected without overflow: " + invalid)
	check(Palette.amount_from_text(" 17 ") == 17, "custom count need not be a multiple of 50")
	check(Palette.amount_from_text("00050") == 50, "leading zeroes do not alter count")
	check(Palette.amount_from_text("9007199254740991") == Palette.MAX_SOLDIERS, "custom parser preserves maximum integer")


func check_card_drops(app: Node, card: PanelContainer) -> void:
	var start: int = app.grants.size()
	for data: Variant in [{"tikmng_soldiers": 0}, {"tikmng_soldiers": -1}, {"tikmng_soldiers": "50"},
		{"tikmng_soldiers": 50.0}, {"tikmng_soldiers": Palette.MAX_SOLDIERS + 1},
		{"tikmng_soldiers": 50, "giftId": 5655}, {"type": "gift", "troops": 250}, {"tikmng_army": "bob"}]:
		check(not card._can_drop_data(Vector2.ZERO, data), "card rejects invalid or gift drag")
		card._drop_data(Vector2.ZERO, data)
	check(app.grants.size() == start, "invalid drops never call the grant API")
	check(card._can_drop_data(Vector2.ZERO, {"tikmng_soldiers": 150}), "card accepts soldier tile")
	card.pressed_on_card = true
	card._drop_data(Vector2.ZERO, {"tikmng_soldiers": 150})
	check(app.grants.back() == {"id": "alice", "amount": 150} and app.troops.alice == 400, "drop grants exact soldiers once to card owner")
	check(not card.pressed_on_card, "drop cannot produce an extra inspect click")
	app.blocked = true
	card._drop_data(Vector2.ZERO, {"tikmng_soldiers": 50})
	check(app.grants.size() == start + 1, "drop rechecks permission at release")
	app.blocked = false
	card.player_id = "missing"
	check(not card._can_drop_data(Vector2.ZERO, {"tikmng_soldiers": 50}), "missing recipient rejected")
	card.player_id = "bob"
	card.set_meta("can_drag", false)
	check(card._can_drop_data(Vector2.ZERO, {"tikmng_soldiers": 50}), "zero-troop army can receive a grant")
	card._drop_data(Vector2.ZERO, {"tikmng_soldiers": 50})
	check(app.troops.bob == 50, "zero-troop card receives exact amount")
	app.troops.bob = Palette.MAX_SOLDIERS - 10
	check(not card._can_drop_data(Vector2.ZERO, {"tikmng_soldiers": 50}), "recipient total overflow rejected by app")
	app.troops.bob = 50
	card.player_id = "alice"
	card.app = null
	check(not card._can_drop_data(Vector2.ZERO, {"tikmng_soldiers": 50}), "unconfigured card fails closed")
	card.app = app


func check_custom_grants(app: Node, palette: PanelContainer) -> void:
	var start: int = app.grants.size()
	palette.choose_amount(17)
	check(palette.custom_drag_data() == {"tikmng_soldiers": 17}, "custom drag carries exact entered amount only")
	check(not palette.grant_custom() and app.grants.size() == start, "Ekle without selected player does not grant")
	check(palette.status_label.text.contains("oyuncu seç"), "empty selection guides the publisher")
	palette.update_selection("alice", "Ayşe\nYılmaz")
	app.selected_player = "bob"
	check(palette.grant_custom() and app.grants.back() == {"id": "bob", "amount": 17}, "Ekle uses current selection, not stale displayed nickname")
	check(app.troops.bob == 67, "non-preset custom count applied exactly")
	app.selected_player = "alice"
	app.grant_result = true
	palette.add_button.pressed.emit()
	check(app.grants.back() == {"id": "alice", "amount": 17} and app.troops.alice == 417, "Ekle button supports bool grant API")
	app.grant_result = {"ok": false}
	check(not palette.grant_custom() and app.troops.alice == 417, "failed Dictionary grant is not reported as success")
	app.grant_result = false
	check(not palette.grant_custom(), "false bool grant is not reported as success")
	app.grant_result = {"ok": true}
	var before_invalid: int = app.grants.size()
	for invalid: String in ["0", "-50", "1.5", "9007199254740992", "9223372036854775808"]:
		palette.amount_input.text = invalid
		check(palette.custom_drag_data() == null and not palette.grant_custom(), "invalid custom amount neither drags nor grants")
	check(app.grants.size() == before_invalid, "invalid custom input never reaches grant API")
	palette.choose_amount(250)
	palette.amount_input.text_submitted.emit("250")
	check(app.grants.back() == {"id": "alice", "amount": 250}, "Enter uses the same exact custom grant path")
	app.selected_player = "missing"
	check(not palette.grant_custom(), "custom grant rejects removed player")
	app.selected_player = ""
	palette.update_selection("", "")
	check(palette.selection_label.text == "Önce oyuncu seç", "cleared selection restores prompt")


func check_army_drag(card: PanelContainer, app: Node) -> void:
	var start: Vector2 = card.global_position + Vector2(16, 16)
	var motion := InputEventMouseMotion.new()
	motion.position = start
	root.push_input(motion)
	var press := InputEventMouseButton.new()
	press.position = start
	press.button_index = MOUSE_BUTTON_LEFT
	press.pressed = true
	root.push_input(press)
	var drag := InputEventMouseMotion.new()
	drag.position = start + Vector2(32, 0)
	drag.relative = Vector2(32, 0)
	drag.button_mask = MOUSE_BUTTON_MASK_LEFT
	root.push_input(drag)
	await process_frame
	check(root.gui_get_drag_data() == {"tikmng_army": "alice"}, "existing real army drag payload is unchanged")
	check(app.closed == 1 and not card.pressed_on_card, "army drag still closes inspect panel and cancels click")
	var release := InputEventMouseButton.new()
	release.position = start + Vector2(32, 0)
	release.button_index = MOUSE_BUTTON_LEFT
	root.push_input(release)
	await process_frame


func check_tile_drag(tile: Control, card: PanelContainer, app: Node, amount: int) -> void:
	var count_before: int = app.grants.size()
	var troops_before: int = app.troops.alice
	var start: Vector2 = tile.global_position + tile.size * 0.5
	var destination: Vector2 = card.global_position + card.size * 0.5
	var hover := InputEventMouseMotion.new()
	hover.position = start
	root.push_input(hover)
	var press := InputEventMouseButton.new()
	press.position = start
	press.button_index = MOUSE_BUTTON_LEFT
	press.pressed = true
	root.push_input(press)
	var drag := InputEventMouseMotion.new()
	drag.position = start + Vector2(-16, 0)
	drag.relative = Vector2(-16, 0)
	drag.button_mask = MOUSE_BUTTON_MASK_LEFT
	root.push_input(drag)
	await process_frame
	check(root.gui_get_drag_data() == {"tikmng_soldiers": amount}, "real tile drag emits only exact integer amount")
	var move := InputEventMouseMotion.new()
	move.position = destination
	move.relative = destination - drag.position
	move.button_mask = MOUSE_BUTTON_MASK_LEFT
	root.push_input(move)
	var release := InputEventMouseButton.new()
	release.position = destination
	release.button_index = MOUSE_BUTTON_LEFT
	root.push_input(release)
	await process_frame
	check(app.grants.size() == count_before + 1 and app.grants.back() == {"id": "alice", "amount": amount},
		"real drop onto participant card grants once to its owner")
	check(app.troops.alice == troops_before + amount, "real drop applies exact soldiers without conversion")


func check(condition: bool, description: String) -> void:
	checks += 1
	if not condition:
		failures += 1
		printerr("FETIH_SOLDIER_PALETTE_FAILED: " + description)
