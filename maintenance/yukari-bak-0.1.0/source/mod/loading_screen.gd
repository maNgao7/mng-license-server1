extends Control
## A real startup cover: status follows work; no simulated percentage.

const ART = preload("res://mod/art/loading/yukari-bak-loading.png")
var title: Label
var status: Label

func _ready() -> void:
	name = "YukariBakLoading"
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_STOP
	var picture := TextureRect.new()
	picture.texture = ART
	picture.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	picture.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
	picture.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(picture)
	var column := VBoxContainer.new()
	column.set_anchors_preset(Control.PRESET_TOP_LEFT)
	column.anchor_left = 0.075
	column.anchor_top = 0.17
	column.anchor_right = 0.49
	column.anchor_bottom = 0.45
	column.add_theme_constant_override("separation", 3)
	add_child(column)
	column.add_child(_label("T I K M N G", 14, Color("ffe2a3")))
	title = _label("YUKARI\nBAK", 64, Color("fff7df"))
	var font := SystemFont.new()
	font.font_names = PackedStringArray(["Bahnschrift", "Segoe UI"])
	font.font_weight = 800
	title.add_theme_font_override("font", font)
	column.add_child(title)
	status = _label("Mahallen hazırlanıyor…", 17, Color("fff7df"))
	status.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_WIDE)
	status.offset_left = 40
	status.offset_right = -40
	status.offset_top = -52
	status.offset_bottom = -26
	status.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	add_child(status)

func set_status(text: String) -> void:
	status.text = text

func _label(text: String, font_size: int, color: Color) -> Label:
	var label := Label.new()
	label.text = text
	label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	label.add_theme_font_size_override("font_size", font_size)
	label.add_theme_color_override("font_color", color)
	label.add_theme_color_override("font_shadow_color", Color(0.025, 0.09, 0.12, 0.7))
	label.add_theme_constant_override("shadow_offset_y", 2)
	return label
