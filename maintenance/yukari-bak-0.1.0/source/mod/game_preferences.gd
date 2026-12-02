extends RefCounted

const DEFAULTS := {"shot_volume": 80.0, "effect_volume": 80.0, "quality": "high", "window_mode": "borderless", "window_maximized": false, "win_target": 10, "helper_duration": 30}
const WINDOW_MODES := ["borderless", "fullscreen", "window"]
const QUALITIES := ["low", "medium", "high"]

static func normalize(value: Variant) -> Dictionary:
	var result := DEFAULTS.duplicate()
	if not value is Dictionary:
		return result
	for key in ["shot_volume", "effect_volume"]:
		var number: Variant = value.get(key)
		if (number is float or number is int) and is_finite(float(number)):
			result[key] = clampf(float(number), 0.0, 100.0)
	for key in ["quality", "window_mode"]:
		var choices: Array = QUALITIES if key == "quality" else WINDOW_MODES
		if value.get(key) in choices:
			result[key] = value[key]
	if value.get("window_maximized") is bool:
		result.window_maximized = value.window_maximized
	var target: Variant = value.get("win_target")
	if (target is float or target is int) and is_finite(float(target)):
		result.win_target = clampi(int(target), 1, 9999)
	var duration: Variant = value.get("helper_duration")
	if (duration is float or duration is int) and is_finite(float(duration)):
		result.helper_duration = clampi(int(duration), 5, 300)
	return result

static func engine_window_mode(value: Dictionary) -> int:
	match value.window_mode:
		"borderless": return Window.MODE_FULLSCREEN
		"fullscreen": return Window.MODE_EXCLUSIVE_FULLSCREEN
	return Window.MODE_MAXIMIZED if value.window_maximized else Window.MODE_WINDOWED
