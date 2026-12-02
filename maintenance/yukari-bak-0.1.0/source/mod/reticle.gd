extends Control

func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	resized.connect(queue_redraw)

func _draw() -> void:
	var center := size * 0.5
	draw_circle(center, 3.5, Color(0.025, 0.08, 0.1, 0.8))
	draw_circle(center, 2.0, Color.WHITE)
