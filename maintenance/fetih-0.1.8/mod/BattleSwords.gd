extends RefCounted

# One independently timed route per real battle. All motion is derived from
# the rules clock, so pausing and restoring a battle cannot create extra attacks.
static func sample(from: Vector2, to: Vector2, elapsed: float) -> Dictionary:
	var phase := fposmod(maxf(0.0, elapsed), 1.0)
	var travel := smoothstep(0.0, 0.86, phase)
	var direction := from.direction_to(to)
	var point := from.lerp(to, travel)
	point += direction.orthogonal() * sin(travel * PI) * minf(from.distance_to(to) * 0.08, 23.0)
	return {"position": point, "angle": direction.angle(),
		"scale": lerpf(0.38, 1.0, sin(travel * PI)),
		"alpha": (1.0 - smoothstep(0.86, 1.0, phase)) * smoothstep(0.0, 0.05, phase)}

static func paint(canvas: CanvasItem, from: Vector2, to: Vector2, elapsed: float, tint: Color) -> void:
	if not from.is_finite() or not to.is_finite() or from.distance_squared_to(to) < 25.0:
		return
	var pose := sample(from, to, elapsed)
	var alpha: float = pose.alpha
	canvas.draw_dashed_line(from, to, Color(tint, 0.20), 1.0, 5.0, true)
	canvas.draw_set_transform(pose.position, pose.angle, Vector2.ONE * float(pose.scale))
	# A legible steel blade and gold crossguard; the tip points toward the target.
	var blade := PackedVector2Array([Vector2(-5, -4), Vector2(11, -3), Vector2(20, 0), Vector2(11, 3), Vector2(-5, 4)])
	canvas.draw_colored_polygon(blade, Color("#263944", alpha))
	canvas.draw_colored_polygon(PackedVector2Array([Vector2(-4, -2.2), Vector2(10, -1.8), Vector2(17, 0), Vector2(10, 1.8), Vector2(-4, 2.2)]), Color("#f0f5ec", alpha))
	canvas.draw_line(Vector2(-5, -7), Vector2(-5, 7), Color("#263944", alpha), 5.0, true)
	canvas.draw_line(Vector2(-5, -6), Vector2(-5, 6), Color(tint, alpha), 2.5, true)
	canvas.draw_line(Vector2(-7, 0), Vector2(-15, 0), Color("#263944", alpha), 5.0, true)
	canvas.draw_line(Vector2(-7, 0), Vector2(-14, 0), Color(tint, alpha), 2.2, true)
	canvas.draw_set_transform(Vector2.ZERO)
