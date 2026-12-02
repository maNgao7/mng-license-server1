extends Control
## Exact live total: grouping is presentation only, never an estimated draw count.

class BalloonIcon extends Control:
	func _draw() -> void:
		var ink := Color(0.04, 0.12, 0.17, 0.9)
		for item: Array in [[Vector2(18, 23), Color("ff637d")], [Vector2(42, 26), Color("50dec9")], [Vector2(31, 16), Color("ffd775")]]:
			var centre: Vector2 = item[0]
			var colour: Color = item[1]
			draw_line(centre + Vector2(0, 14), Vector2(31, 66), ink, 3.0, true)
			draw_line(centre + Vector2(0, 14), Vector2(31, 66), Color("fff0c9"), 1.0, true)
			draw_set_transform(centre, 0, Vector2(0.85, 1.04))
			draw_circle(Vector2.ZERO, 15.5, ink)
			draw_circle(Vector2.ZERO, 13.3, colour)
			draw_circle(Vector2(-4, -5), 4, Color(1, 1, 1, 0.5))
			draw_set_transform(Vector2.ZERO)
			draw_colored_polygon(PackedVector2Array([centre + Vector2(0, 14), centre + Vector2(-3, 18), centre + Vector2(3, 18)]), colour)

var total := -1
var readout: Label
var caption: Label
var _line: HBoxContainer
var _icon: Control
var _pulse := 0.0
var _clock := 0.0

func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_TOP_WIDE)
	offset_top = 101.0
	offset_bottom = 181.0
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	_line = HBoxContainer.new()
	_line.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_line.alignment = BoxContainer.ALIGNMENT_CENTER
	_line.add_theme_constant_override("separation", 12)
	_line.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_line)
	var icon := BalloonIcon.new()
	_icon = icon
	icon.custom_minimum_size = Vector2(62, 72)
	icon.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_line.add_child(icon)
	var words := VBoxContainer.new()
	words.add_theme_constant_override("separation", -6)
	words.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_line.add_child(words)
	var face := SystemFont.new()
	face.font_names = PackedStringArray(["Segoe UI Black", "Bahnschrift", "Segoe UI"])
	face.font_weight = 900
	readout = Label.new()
	readout.add_theme_font_override("font", face)
	readout.add_theme_font_size_override("font_size", 50)
	readout.add_theme_color_override("font_color", Color("fff8e7"))
	readout.add_theme_color_override("font_outline_color", Color("163444"))
	readout.add_theme_constant_override("outline_size", 7)
	readout.add_theme_color_override("font_shadow_color", Color(0.03, 0.08, 0.12, 0.65))
	readout.add_theme_constant_override("shadow_offset_y", 4)
	readout.mouse_filter = Control.MOUSE_FILTER_IGNORE
	words.add_child(readout)
	caption = Label.new()
	caption.text = "B A L O N"
	caption.add_theme_font_override("font", face)
	caption.add_theme_font_size_override("font_size", 14)
	caption.add_theme_color_override("font_color", Color("ffda86"))
	caption.add_theme_color_override("font_outline_color", Color("163444"))
	caption.add_theme_constant_override("outline_size", 5)
	caption.mouse_filter = Control.MOUSE_FILTER_IGNORE
	words.add_child(caption)
	present(maxi(0, total))

func _process(delta: float) -> void:
	_clock = fposmod(_clock + delta, TAU * 2.0)
	_pulse = maxf(0.0, _pulse - delta * 5.0)
	if is_instance_valid(readout):
		readout.pivot_offset = readout.size * 0.5
		readout.scale = Vector2.ONE * (1.0 + 0.065 * sin(_pulse * PI * 0.5))
		readout.modulate = Color.WHITE.lerp(Color("ffda86"), _pulse * 0.4)
	if is_instance_valid(_icon):
		_icon.pivot_offset = Vector2(31, 50)
		_icon.rotation = sin(_clock * 0.5) * 0.045
		_icon.scale = Vector2.ONE * (1.0 + _pulse * 0.04)

static func format_total(value: int) -> String:
	var digits := str(clampi(value, 0, 1000000))
	var grouped := ""
	for index in range(digits.length()):
		if index > 0 and (digits.length() - index) % 3 == 0:
			grouped += "."
		grouped += digits[index]
	return grouped

func present(value: int) -> void:
	var safe_total := clampi(value, 0, 1000000)
	if total == safe_total and is_instance_valid(readout) and not readout.text.is_empty():
		return
	if total >= 0:
		_pulse = 1.0
	total = safe_total
	if is_instance_valid(readout):
		readout.text = format_total(total)
