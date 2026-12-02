extends Control
## Presentation only: the authoritative house height, never the player's Y.

const GOLD := Color("ffda86")
const INK := Color(0.055, 0.11, 0.15, 0.86)
var height_metres := 0.0
var ceiling_metres := 180.0
var _readout: Label
var _title: Label
var _badge := StyleBoxFlat.new()
var _rail := StyleBoxFlat.new()

func _ready() -> void:
	anchor_left = 1.0
	anchor_right = 1.0
	anchor_top = 0.30
	anchor_bottom = 0.78
	offset_left = -238.0
	offset_right = -96.0
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	_badge.bg_color = INK
	_badge.set_corner_radius_all(10)
	_badge.border_color = Color(1.0, 0.85, 0.52, 0.5)
	_badge.set_border_width_all(1)
	_rail.bg_color = Color(0.04, 0.10, 0.14, 0.70)
	_rail.border_color = Color(0.94, 0.97, 0.90, 0.24)
	_rail.set_border_width_all(1)
	_rail.set_corner_radius_all(10)
	_title = Label.new()
	_title.text = "YÜKSEKLİK"
	_title.add_theme_font_size_override("font_size", 10)
	_title.add_theme_color_override("font_color", Color("fff1cf"))
	_title.add_theme_color_override("font_shadow_color", INK)
	_title.add_theme_constant_override("shadow_offset_y", 1)
	_title.add_theme_color_override("font_outline_color", Color("102b38"))
	_title.add_theme_constant_override("outline_size", 4)
	_readout = Label.new()
	_readout.add_theme_font_size_override("font_size", 16)
	_readout.add_theme_color_override("font_color", GOLD)
	_readout.add_theme_color_override("font_outline_color", Color("102b38"))
	_readout.add_theme_constant_override("outline_size", 3)
	for label in [_title, _readout]:
		label.mouse_filter = Control.MOUSE_FILTER_IGNORE
		add_child(label)
	resized.connect(_layout)
	present(height_metres)

func present(metres: float, maximum: float = 180.0) -> void:
	ceiling_metres = maximum if is_finite(maximum) and maximum > 0.0 else 180.0
	height_metres = clampf(metres, 0.0, ceiling_metres) if is_finite(metres) else 0.0
	if is_instance_valid(_readout):
		_readout.text = ("%.1f m" % height_metres).replace(".", ",")
		_layout()

func marker_position() -> Vector2:
	return Vector2(88.0, lerpf(size.y - 24.0, 36.0, height_metres / ceiling_metres))

func _layout() -> void:
	if not is_instance_valid(_readout):
		return
	_title.position = Vector2(29, 0)
	_readout.position = Vector2(25, marker_position().y - 13)
	_readout.size = Vector2(57, 26)
	queue_redraw()

func _draw() -> void:
	var top := Vector2(88, 36)
	var bottom := Vector2(88, size.y - 24)
	var marker := marker_position()
	draw_style_box(_rail, Rect2(77, 24, 65, size.y - 35))
	draw_line(top, bottom, INK, 5.0, true)
	draw_line(top, bottom, Color(1, 1, 1, 0.65), 2.0, true)
	draw_line(marker, bottom, GOLD, 3.0, true)
	var font := get_theme_default_font()
	for index in range(13):
		var metres := ceiling_metres * float(index) / 12.0
		var y := lerpf(bottom.y, top.y, float(index) / 12.0)
		var major := index % 2 == 0
		draw_line(Vector2(88, y), Vector2(98 if major else 93, y), INK, 3, true)
		draw_line(Vector2(88, y), Vector2(98 if major else 93, y), Color("e6efed"), 1, true)
		if major:
			var text := str(roundi(metres))
			var origin := Vector2(103, y + 4)
			draw_string_outline(font, origin, text, HORIZONTAL_ALIGNMENT_LEFT, -1, 12, 3, Color("102b38"))
			draw_string(font, origin, text, HORIZONTAL_ALIGNMENT_LEFT, -1, 12, Color("fff1cf"))
	draw_string_outline(font, Vector2(75, size.y - 4), "ZEMİN", HORIZONTAL_ALIGNMENT_LEFT, -1, 10, 3, Color("102b38"))
	draw_string(font, Vector2(75, size.y - 4), "ZEMİN", HORIZONTAL_ALIGNMENT_LEFT, -1, 10, Color("fff1cf"))
	draw_style_box(_badge, Rect2(0, marker.y - 16, 82, 32))
	draw_line(Vector2(82, marker.y), marker, GOLD, 2.0, true)
	draw_circle(marker, 4.5, GOLD)
	# Small house silhouette, matching the moving house rather than a player arrow.
	var roof := PackedVector2Array([Vector2(6, 0), Vector2(14, -7), Vector2(22, 0)])
	for index in range(roof.size()):
		roof[index].y += marker.y
	draw_polyline(roof, GOLD, 2.0, true)
	draw_rect(Rect2(8, marker.y, 12, 8), GOLD, false, 1.6)
	draw_rect(Rect2(12, marker.y + 3, 4, 5), GOLD, false, 1.2)
