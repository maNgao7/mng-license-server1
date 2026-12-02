extends Control
## A small, unframed upgrade track above the exact balloon total.

var title: Label
var amount: Label
var track: ProgressBar
var _tier := -1

func _ready() -> void:
	anchor_left = 0.5
	anchor_right = 0.5
	offset_left = -180
	offset_right = 180
	offset_top = 38
	offset_bottom = 96
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	var column := VBoxContainer.new()
	column.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	column.add_theme_constant_override("separation", 5)
	column.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(column)
	var row := HBoxContainer.new()
	row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	column.add_child(row)
	title = _label(16, Color("fff8e7"))
	title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(title)
	amount = _label(14, Color("ffda86"))
	row.add_child(amount)
	track = ProgressBar.new()
	track.custom_minimum_size.y = 7
	track.show_percentage = false
	track.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var background := StyleBoxFlat.new()
	background.bg_color = Color(0.04, 0.12, 0.17, 0.70)
	background.set_corner_radius_all(4)
	background.border_color = Color(1, 1, 1, 0.3)
	background.set_border_width_all(1)
	var fill := StyleBoxFlat.new()
	fill.bg_color = Color("ffda86")
	fill.set_corner_radius_all(4)
	track.add_theme_stylebox_override("background", background)
	track.add_theme_stylebox_override("fill", fill)
	column.add_child(track)

func present(tier: int, weapon_name: String, progress: int, target: int) -> void:
	if not is_instance_valid(title):
		return
	title.text = "%d/%d · %s" % [tier + 1, preload("res://mod/flight_state.gd").WEAPON_NAMES.size(), weapon_name]
	amount.text = "%d / %d" % [progress, target] if target > 0 else "EN ÜST SEVİYE"
	track.max_value = maxi(1, target)
	track.value = progress if target > 0 else 1
	if _tier >= 0 and tier > _tier:
		modulate = Color("ffda86")
		create_tween().tween_property(self, "modulate", Color.WHITE, 0.24)
	_tier = tier

func _label(font_size: int, ink: Color) -> Label:
	var label := Label.new()
	label.add_theme_font_size_override("font_size", font_size)
	label.add_theme_color_override("font_color", ink)
	label.add_theme_color_override("font_outline_color", Color("163444"))
	label.add_theme_constant_override("outline_size", 5)
	label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return label
