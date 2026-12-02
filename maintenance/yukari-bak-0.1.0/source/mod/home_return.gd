extends RefCounted
## Grounded time is preserved on interruption. Route retreats and rejoins
## independently so a resumed countdown cannot teleport the neighbor.

const RETURN_SECONDS := 10.0
const ENTER_SECONDS := 9.0
const CELEBRATE_SECONDS := 3.2
const ROUTE_SPEED := 1.0 / RETURN_SECONDS
var phase := "waiting"
var elapsed := 0.0
var route := 0.0
var celebration_time := 0.0
var armed := false
var reset_requested := false
var wins_this_session := 0

func arm() -> void:
	armed = true

func advance(height: float, target_height: float, delta: float) -> void:
	if not is_finite(delta) or not is_finite(height) or not is_finite(target_height):
		return
	var dt := clampf(delta, 0.0, 0.25)
	if phase == "locked":
		celebration_time += dt
		reset_requested = celebration_time >= CELEBRATE_SECONDS
		return
	if height > 0.2:
		armed = true
	var landed := height <= 0.08 and target_height <= 0.001
	if not armed:
		phase = "waiting"
		return
	if not landed:
		phase = "paused" if elapsed > 0.0 else "waiting"
		route = move_toward(route, 0.0, dt * ROUTE_SPEED)
		return
	var saved_route := elapsed / RETURN_SECONDS
	if route < saved_route - 0.0001:
		phase = "resuming"
		route = move_toward(route, saved_route, dt * ROUTE_SPEED)
		return
	phase = "returning"
	elapsed = minf(RETURN_SECONDS, elapsed + dt)
	route = elapsed / RETURN_SECONDS
	if elapsed >= RETURN_SECONDS - 0.00001:
		elapsed = RETURN_SECONDS
		route = 1.0
		phase = "locked"
		celebration_time = 0.0
		wins_this_session += 1

func remaining() -> int:
	return clampi(ceili(RETURN_SECONDS - elapsed - 0.00001), 1, 10) if phase != "locked" else 0

func progress() -> float:
	return clampf(elapsed / RETURN_SECONDS, 0.0, 1.0)

func is_entering() -> bool:
	return phase == "locked" or phase == "returning" and elapsed >= ENTER_SECONDS

func reset_round() -> void:
	phase = "waiting"
	elapsed = 0.0
	route = 0.0
	celebration_time = 0.0
	armed = false
	reset_requested = false
