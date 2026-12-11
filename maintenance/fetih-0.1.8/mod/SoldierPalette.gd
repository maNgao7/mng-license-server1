extends PanelContainer
## Publisher-only amounts. Map/card targets must validate the same exact payload.

const BG := Color("#101b24")
const SURFACE := Color("#1b2a35")
const GOLD := Color("#f2c66a")
const WHITE := Color("#fff3d8")
const MUTED := Color("#9eb0b9")
const EDGE := Color("#344956")
# Keep amounts within the existing rules' lossless integer range; the app also
# checks the recipient's remaining capacity before each grant.
const MAX_SOLDIERS: int = 9007199254740991
const MAX_AMOUNT_TEXT: String = "9007199254740991"
const PRESET_STEP: int = 50
const PRESET_MAX: int = 5000
const PANEL_WIDTH: float = 148.0

var app: Node
var amount_input: LineEdit
var custom_tile: PanelContainer
var add_button: Button
var selection_label: Label
var status_label: Label
var preset_grid: GridContainer
var amount_scroll: ScrollContainer
var _tiles: Array[PanelContainer] = []


class AmountTile:
	extends PanelContainer
	var palette: PanelContainer
	var amount: int = 0
	var custom: bool = false
	var amount_label: Label

	func drag_data() -> Variant:
		if custom:
			return palette.custom_drag_data()
		return {"tikmng_soldiers": amount}

	func _get_drag_data(_position: Vector2) -> Variant:
		var payload: Variant = drag_data()
		if payload == null:
			return null
		set_drag_preview(palette.drag_preview(int(payload["tikmng_soldiers"])))
		return payload

	func _gui_input(event: InputEvent) -> void:
		if event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT:
			if event.pressed and not custom:
				palette.choose_amount(amount)
				accept_event()


static func valid_amount(amount: int) -> bool:
	return amount > 0 and amount <= MAX_SOLDIERS


static func soldiers_from_drag(data: Variant) -> int:
	if not data is Dictionary or data.size() != 1:
		return 0
	var key: Variant = data.keys()[0]
	if typeof(key) != TYPE_STRING or key != "tikmng_soldiers":
		return 0
	var value: Variant = data[key]
	if typeof(value) != TYPE_INT:
		return 0
	var amount: int = value
	return amount if valid_amount(amount) else 0


static func amount_from_text(value: String) -> int:
	var digits: String = value.strip_edges()
	if digits.is_empty() or digits.length() > MAX_AMOUNT_TEXT.length():
		return 0
	for index: int in range(digits.length()):
		var digit: int = digits.unicode_at(index)
		if digit < 48 or digit > 57:
			return 0
	# Compare before converting so int() can never wrap an overflowing input.
	if digits.length() == MAX_AMOUNT_TEXT.length() and digits > MAX_AMOUNT_TEXT:
		return 0
	var amount: int = digits.to_int()
	return amount if valid_amount(amount) else 0


static func can_grant(target_app: Node, id: String, amount: int) -> bool:
	if not is_instance_valid(target_app) or id.is_empty() or not valid_amount(amount):
		return false
	if not target_app.has_method("can_grant_soldiers") or not target_app.has_method("grant_publisher_soldiers"):
		return false
	var allowed: Variant = target_app.can_grant_soldiers(id, amount)
	return typeof(allowed) == TYPE_BOOL and allowed == true


func configure(owner_app: Node) -> void:
	app = owner_app
	if not is_instance_valid(app) or amount_input != null:
		return
	name = "SoldierPalette"
	custom_minimum_size = Vector2(PANEL_WIDTH, 0)
	size_flags_horizontal = Control.SIZE_FILL
	size_flags_vertical = Control.SIZE_EXPAND_FILL
	add_theme_stylebox_override("panel", _style(Color("#14232d"), GOLD.darkened(0.55), 9, 8))
	var stack := VBoxContainer.new()
	stack.name = "Stack"
	stack.add_theme_constant_override("separation", 6)
	add_child(stack)
	var heading: Label = _label(stack, "ASKER", 17, GOLD)
	heading.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	var hint: Label = _label(stack, "Oyuncuya veya\nbölgesine sürükle", 11, MUTED)
	hint.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	amount_scroll = ScrollContainer.new()
	amount_scroll.name = "Amounts"
	amount_scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	amount_scroll.custom_minimum_size.y = 58
	amount_scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	amount_scroll.vertical_scroll_mode = ScrollContainer.SCROLL_MODE_AUTO
	stack.add_child(amount_scroll)
	preset_grid = GridContainer.new()
	preset_grid.columns = 2
	preset_grid.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	preset_grid.add_theme_constant_override("h_separation", 6)
	preset_grid.add_theme_constant_override("v_separation", 6)
	amount_scroll.add_child(preset_grid)
	for amount: int in range(PRESET_STEP, PRESET_MAX + 1, PRESET_STEP):
		var tile: PanelContainer = _make_tile(amount, false)
		preset_grid.add_child(tile)
		_tiles.append(tile)
	var footer := VBoxContainer.new()
	footer.name = "Custom"
	footer.add_theme_constant_override("separation", 5)
	stack.add_child(footer)
	var rule := HSeparator.new()
	footer.add_child(rule)
	_label(footer, "ÖZEL MİKTAR", 11, GOLD)
	amount_input = LineEdit.new()
	amount_input.name = "AmountInput"
	amount_input.text = "1000"
	amount_input.placeholder_text = "Asker sayısı"
	amount_input.custom_minimum_size.y = 32
	amount_input.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	amount_input.alignment = HORIZONTAL_ALIGNMENT_CENTER
	amount_input.virtual_keyboard_type = LineEdit.KEYBOARD_TYPE_NUMBER
	amount_input.tooltip_text = "Pozitif tam asker sayısı gir; sonra Ekle veya özel kutuyu sürükle."
	amount_input.add_theme_stylebox_override("normal", _style(BG, EDGE, 6, 5))
	amount_input.add_theme_stylebox_override("focus", _style(BG, GOLD, 6, 5))
	amount_input.add_theme_color_override("font_color", WHITE)
	amount_input.add_theme_color_override("caret_color", GOLD)
	amount_input.add_theme_font_size_override("font_size", 17)
	if app.ui_font != null:
		amount_input.add_theme_font_override("font", app.ui_font)
	footer.add_child(amount_input)
	custom_tile = _make_tile(1000, true)
	footer.add_child(custom_tile)
	selection_label = _label(footer, "Önce oyuncu seç", 11, MUTED)
	selection_label.name = "Selection"
	selection_label.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	add_button = app.button(footer, "Ekle", _on_add_pressed, true)
	add_button.name = "AddSoldiers"
	add_button.custom_minimum_size.y = 34
	add_button.tooltip_text = "Yazdığın asker sayısını seçili oyuncuya ekle."
	status_label = _label(footer, "Kutuları sürükle;\nEkle için oyuncu seç.", 11, MUTED)
	status_label.name = "Status"
	status_label.custom_minimum_size.y = 32
	status_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	amount_input.text_changed.connect(_on_amount_changed)
	amount_input.text_submitted.connect(_on_amount_submitted)
	_on_amount_changed(amount_input.text)


func update_selection(id: String, nickname: String) -> void:
	if selection_label == null:
		return
	var display_name: String = nickname.replace("\n", " ").replace("\r", " ").strip_edges()
	selection_label.text = "Önce oyuncu seç" if id.is_empty() else (display_name if not display_name.is_empty() else id)
	selection_label.tooltip_text = "" if id.is_empty() else "Seçili oyuncu: " + selection_label.text
	selection_label.add_theme_color_override("font_color", MUTED if id.is_empty() else WHITE)


func choose_amount(amount: int) -> void:
	if amount_input == null or not valid_amount(amount):
		return
	amount_input.text = str(amount)
	_on_amount_changed(amount_input.text)


func custom_drag_data() -> Variant:
	if amount_input == null:
		return null
	var amount: int = amount_from_text(amount_input.text)
	return {"tikmng_soldiers": amount} if amount > 0 else null


func grant_custom() -> bool:
	if amount_input == null or not is_instance_valid(app):
		return false
	var amount: int = amount_from_text(amount_input.text)
	if amount == 0:
		_feedback("Geçerli bir pozitif\ntam sayı gir.")
		return false
	# Always read the current selection at activation, never a cached nickname/id.
	var selected: Variant = app.get("selected_player")
	var id: String = selected if typeof(selected) == TYPE_STRING else ""
	if id.is_empty():
		_feedback("Önce soldan veya\nharitadan oyuncu seç.")
		return false
	if not can_grant(app, id, amount):
		_feedback("Bu oyuncuya şu an\nasker eklenemiyor.")
		return false
	var result: Variant = app.grant_publisher_soldiers(id, amount)
	var succeeded: bool = typeof(result) == TYPE_BOOL and result == true
	if result is Dictionary:
		succeeded = typeof(result.get("ok")) == TYPE_BOOL and result.get("ok") == true
	_feedback("%d asker eklendi." % amount if succeeded else "Asker eklenemedi.", succeeded)
	return succeeded


func drag_preview(amount: int) -> Control:
	var preview := PanelContainer.new()
	preview.mouse_filter = Control.MOUSE_FILTER_IGNORE
	preview.add_theme_stylebox_override("panel", _style(SURFACE, GOLD, 7, 8))
	_label(preview, "+%d asker" % amount, 18, GOLD)
	return preview


func _on_add_pressed() -> void:
	grant_custom()


func _on_amount_submitted(_value: String) -> void:
	grant_custom()


func _on_amount_changed(value: String) -> void:
	var amount: int = amount_from_text(value)
	custom_tile.amount_label.text = str(amount) if amount > 0 else "—"
	custom_tile.tooltip_text = "%d askeri oyuncuya veya bölgesine sürükle." % amount if amount > 0 else "Önce geçerli bir asker sayısı gir."
	for tile: PanelContainer in _tiles:
		tile.add_theme_stylebox_override("panel", _style(Color("#2b3a3f") if tile.amount == amount else SURFACE,
			GOLD if tile.amount == amount else EDGE, 6, 3))


func _make_tile(amount: int, custom: bool) -> PanelContainer:
	var tile := AmountTile.new()
	tile.palette = self
	tile.amount = amount
	tile.custom = custom
	tile.name = "CustomDrag" if custom else "Soldiers%d" % amount
	tile.custom_minimum_size = Vector2(0, 42) if custom else Vector2(52, 52)
	tile.mouse_default_cursor_shape = Control.CURSOR_DRAG
	tile.add_theme_stylebox_override("panel", _style(SURFACE, GOLD.darkened(0.4) if custom else EDGE, 6, 3))
	tile.tooltip_text = "%d askeri oyuncuya veya bölgesine sürükle." % amount
	var content := VBoxContainer.new()
	content.mouse_filter = Control.MOUSE_FILTER_IGNORE
	content.alignment = BoxContainer.ALIGNMENT_CENTER
	content.add_theme_constant_override("separation", 0)
	tile.add_child(content)
	tile.amount_label = _label(content, str(amount), 17, GOLD)
	tile.amount_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	tile.amount_label.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	var caption: Label = _label(content, "SÜRÜKLE" if custom else "ASKER", 9, MUTED)
	caption.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	return tile


func _style(fill: Color, edge: Color, radius: int, padding: int) -> StyleBoxFlat:
	var style: StyleBoxFlat = app.box_style(fill, edge, radius)
	style.content_margin_left = padding
	style.content_margin_right = padding
	style.content_margin_top = padding
	style.content_margin_bottom = padding
	return style


func _label(parent: Node, value: String, font_size: int, color: Color) -> Label:
	var label: Label = app.text(parent, value, font_size, color)
	label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return label


func _feedback(value: String, succeeded: bool = false) -> void:
	status_label.text = value
	status_label.add_theme_color_override("font_color", GOLD if succeeded else MUTED)
