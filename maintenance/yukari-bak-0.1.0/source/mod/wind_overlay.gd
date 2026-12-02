extends Control
## Brief wisps drift across the view, never attached to the corners.

var strength := 0.18
var _clock := 0.0

func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_IGNORE

func _process(delta: float) -> void:
	_clock = fposmod(_clock + clampf(delta, 0.0, 0.1), 96.0)
	queue_redraw()

func gust(index: int, at: float) -> Dictionary:
	var cycle := fposmod(at / 12.0 + index * 0.173, 1.0)
	if cycle >= 0.48 or size.x <= 0.0 or size.y <= 0.0:
		return {}
	var travel := cycle / 0.48
	var span := minf(145.0, size.x * 0.11)
	var base := Vector2(lerpf(-0.18, 1.18, travel) * size.x,
		size.y * (0.18 + float((index * 3) % 7) * 0.095))
	base.y += sin(travel * PI + index) * size.y * 0.025
	var alpha := pow(sin(travel * PI), 2.0) * 0.13 * clampf(strength, 0.0, 1.0)
	# Keep aiming readable while the same gust passes through the view.
	if absf(base.y - size.y * 0.5) < size.y * 0.12:
		alpha *= 0.25
	var points := PackedVector2Array()
	for part in range(15):
		var t := float(part) / 14.0
		points.append(base + Vector2(t * span, sin(t * PI * 1.2 + index * 0.7) * 5.0 - t * 12.0))
	return {"points": points, "alpha": alpha}

func _draw() -> void:
	for index in range(7):
		var wisp := gust(index, _clock)
		if wisp.is_empty():
			continue
		var points: PackedVector2Array = wisp.points
		for part in range(points.size() - 1):
			var taper := sin((float(part) + 0.5) / float(points.size() - 1) * PI)
			draw_line(points[part], points[part + 1], Color(0.91, 0.97, 1.0, wisp.alpha * taper), 1.1, true)
