extends Control
## One-time, in-engine guide. Arrows point at the actual responsive controls.

const MARKER := "manual-soldiers-intro-v1.json"
const GOLD := Color("#f2c66a")
var app: Node
var panel: PanelContainer
var close_button: Button

static func should_show(directory: String) -> bool:
	var filename := directory.path_join(MARKER)
	if not FileAccess.file_exists(filename):
		return true
	var saved: Variant = JSON.parse_string(FileAccess.get_file_as_string(filename))
	return not saved is Dictionary or saved.get("seen") != true

static func show_once(game: Node, force: bool = false) -> Control:
	if not force and (game.qa_mode or game.test_mode or DisplayServer.get_name() == "headless"):
		return null
	if not force and not should_show(game.profile_dir):
		return null
	var layer := CanvasLayer.new()
	layer.name = "FetihFirstRunGuide"
	layer.layer = 95
	game.add_child(layer)
	var guide: Control = load("res://mod/FirstRunGuide.gd").new()
	guide.app = game
	layer.add_child(guide)
	guide.configure()
	return guide

func configure() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_STOP
	var shade := ColorRect.new()
	shade.color = Color(0.02, 0.05, 0.07, 0.48)
	shade.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(shade)
	shade.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	panel = PanelContainer.new()
	panel.name = "GuideCard"
	panel.custom_minimum_size.x = 500
	var frame: StyleBoxFlat = app.box_style(Color("#14232d"), GOLD, 14)
	frame.content_margin_left = 24
	frame.content_margin_right = 24
	frame.content_margin_top = 20
	frame.content_margin_bottom = 20
	frame.shadow_color = Color(0, 0, 0, 0.4)
	frame.shadow_size = 22
	panel.add_theme_stylebox_override("panel", frame)
	add_child(panel)
	var stack := VBoxContainer.new()
	stack.add_theme_constant_override("separation", 12)
	panel.add_child(stack)
	app.text(stack, "FETİH  /  YENİ OYNANIŞ", 12, GOLD)
	app.text(stack, "Asker dağıtımı senin elinde", 26)
	var lead: Label = app.text(stack, "Hediyeler oyunu, profilleri veya orduları etkilemez.", 15, Color("#b7d8d5"))
	lead.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_row(stack, "01", "Katıl · Takip · Her 100 beğeni", "Her biri 250 asker. Profiller soldaki listeye gelir.")
	_row(stack, "02", "Kutuyu tut, oyuncuya sürükle", "Sağdaki 50, 100, 150… kutularını kişinin kartına veya bölgesine bırak.")
	_row(stack, "03", "Özel miktar: sağ alt köşe", "Sayıyı yaz, oyuncuyu seç ve Ekle’ye bas. Karargâh ve araç menüsü de sende.")
	close_button = app.button(stack, "Anladım, haritaya geç", dismiss, true)
	close_button.custom_minimum_size.y = 42
	resized.connect(_arrange)
	_arrange.call_deferred()
	close_button.grab_focus.call_deferred()

func _row(parent: Node, number: String, title: String, caption: String) -> void:
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 12)
	parent.add_child(row)
	var badge: Label = app.text(row, number, 20, GOLD)
	badge.custom_minimum_size.x = 30
	var copy := VBoxContainer.new()
	copy.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(copy)
	app.text(copy, title, 17)
	var detail: Label = app.text(copy, caption, 14, Color("#a9bcc7"))
	detail.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART

func _arrange() -> void:
	if panel == null:
		return
	var width := minf(520.0, maxf(360.0, size.x - 280.0))
	panel.custom_minimum_size.x = width
	panel.size = Vector2(width, panel.get_combined_minimum_size().y)
	panel.position = Vector2(maxf(16.0, (size.x - panel.size.x - 100.0) * 0.5), maxf(90.0, (size.y - panel.size.y) * 0.5))
	queue_redraw()

func _draw() -> void:
	if panel == null or not is_instance_valid(app.soldier_palette):
		return
	var palette: Control = app.soldier_palette
	var preset: Control = palette.preset_grid.get_child(0)
	var first := preset.get_global_rect().grow(5)
	var custom_input: Control = palette.get("amount_input")
	var custom: Rect2 = custom_input.get_global_rect().grow(5)
	var frame := StyleBoxFlat.new()
	frame.bg_color = Color(0.95, 0.77, 0.4, 0.09)
	frame.border_color = GOLD
	frame.set_border_width_all(2)
	frame.set_corner_radius_all(6)
	draw_style_box(frame, first)
	draw_style_box(frame, custom)
	var card := panel.get_rect()
	_arrow(PackedVector2Array([card.position + Vector2(card.size.x, card.size.y * 0.38),
		Vector2(first.position.x - 30, card.position.y + card.size.y * 0.38),
		Vector2(first.position.x - 30, first.get_center().y), Vector2(first.position.x - 5, first.get_center().y)]))
	_arrow(PackedVector2Array([card.position + Vector2(card.size.x, card.size.y * 0.77),
		Vector2(custom.position.x - 60, card.position.y + card.size.y * 0.77),
		Vector2(custom.position.x - 60, custom.get_center().y), Vector2(custom.position.x - 5, custom.get_center().y)]))
	var roster: Control = app.sidebar
	var target := Vector2(roster.get_global_rect().end.x - 18, roster.get_global_rect().position.y + 255)
	_arrow(PackedVector2Array([card.position + Vector2(0, card.size.y * 0.3),
		Vector2(target.x + 26, card.position.y + card.size.y * 0.3), target]))

func _arrow(points: PackedVector2Array) -> void:
	draw_polyline(points, Color(0.02, 0.04, 0.06, 0.85), 7, true)
	draw_polyline(points, GOLD, 3, true)
	var tip := points[-1]
	var direction := (tip - points[-2]).normalized()
	var normal := Vector2(-direction.y, direction.x)
	draw_colored_polygon(PackedVector2Array([tip + direction * 3, tip - direction * 11 + normal * 7, tip - direction * 11 - normal * 7]), GOLD)

func dismiss() -> void:
	var saved: bool = app._write_json(app.profile_dir.path_join(MARKER), {"seen": true, "schemaVersion": 1})
	if not saved:
		app.notice("Bilgilendirme tercihi kaydedilemedi; sonraki açılışta yeniden görünebilir.")
	get_parent().queue_free()

func _unhandled_key_input(event: InputEvent) -> void:
	if event is InputEventKey and event.pressed and event.keycode == KEY_ESCAPE:
		dismiss()
		get_viewport().set_input_as_handled()
