extends Control

const CONFETTI_LIMIT := 100
const CONFETTI_LIFETIME := 2.6
const CONFETTI_GRAVITY := Vector2(0.0, 240.0)
const CONFETTI_COLORS := [Color("ffcb6b"), Color("ff927e"), Color("87dfc0"),
	Color("9bcaf4"), Color("d5b4ef"), Color("fff1cf")]

var phase := "waiting"
var progress := 0.0
var remaining := 10
var wins := 0
var _pulse := 0.0
var _last_number := -1
var _number: Label
var _heading: Label
var _caption: Label
var _confetti: Array[Dictionary] = []
var _celebration_age := 0.0
var _chime: AudioStreamPlayer

func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	_heading = _label(18, Color("fff2d4"))
	_number = _label(72, Color("ffdd8b"))
	_caption = _label(15, Color("d9f3e9"))
	for label in [_heading, _number, _caption]:
		add_child(label)
		label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		label.mouse_filter = Control.MOUSE_FILTER_IGNORE
		label.add_theme_color_override("font_shadow_color", Color(0.02, 0.06, 0.07, 0.8))
		label.add_theme_constant_override("shadow_offset_y", 2)
	_chime = AudioStreamPlayer.new()
	_chime.name = "WinChime"
	_chime.bus = &"Efekt"
	_chime.volume_db = -8.0
	_chime.max_polyphony = 1
	_chime.stream = _make_win_chime()
	add_child(_chime)
	visibility_changed.connect(_on_visibility_changed)
	resized.connect(_layout)
	_layout()
	hide()

func _label(font_size: int, color: Color) -> Label:
	var result := Label.new()
	result.add_theme_font_size_override("font_size", font_size)
	result.add_theme_color_override("font_color", color)
	return result

func _layout() -> void:
	var center := size * 0.5
	_heading.position = center + Vector2(-200, -112)
	_heading.size = Vector2(400, 32)
	_number.position = center + Vector2(-140, -64)
	_number.size = Vector2(280, 100)
	_number.pivot_offset = _number.size * 0.5
	_caption.position = center + Vector2(-230, 77)
	_caption.size = Vector2(460, 30)
	queue_redraw()

func present(value: String, fraction: float, seconds: int, total_wins: int) -> void:
	var entering_locked := value == "locked" and phase != "locked"
	if value != "locked":
		_clear_celebration()
	phase = value
	progress = fraction
	remaining = seconds
	wins = total_wins
	# A retained countdown is state, not a floating label over an airborne house.
	visible = phase in ["returning", "locked"]
	_heading.visible = phase == "locked"
	_caption.visible = phase == "locked"
	if not visible:
		_last_number = -1
		return
	if phase != "locked":
		_heading.text = "EV YERE İNDİ" if phase == "returning" else "EV YENİDEN HAVALANDI" if phase == "paused" else "KALDIĞI YERE DÖNÜYOR"
		_number.text = str(remaining)
		_caption.text = "Eşine kavuşuyor…" if remaining == 1 and phase == "returning" else "Bahçeden evine yürüyor…" if phase == "returning" else "Süre korundu · Evi tekrar indir" if phase == "paused" else "Süre korundu · Birazdan devam edecek"
	else:
		_heading.text = "KAPI KİLİTLENDİ"
		_number.text = "KAZANDIN"
		_number.add_theme_font_size_override("font_size", 35)
		_caption.text = "Yeniden bir aradalar  ·  %d WIN" % wins
	if phase != "locked":
		_number.add_theme_font_size_override("font_size", 72)
	if seconds != _last_number:
		_last_number = seconds
		_pulse = 1.0
	if entering_locked and is_visible_in_tree():
		_start_celebration()
	queue_redraw()

func _process(delta: float) -> void:
	if not is_visible_in_tree():
		return
	_pulse = maxf(0.0, _pulse - delta * 3.2)
	_number.scale = Vector2.ONE * (1.0 + sin(_pulse * PI) * 0.12)
	if not _confetti.is_empty():
		_celebration_age += maxf(0.0, delta)
		for i: int in range(_confetti.size() - 1, -1, -1):
			if _celebration_age >= float(_confetti[i].life):
				_confetti.remove_at(i)
	queue_redraw()

func _draw() -> void:
	if not visible or phase != "locked":
		return
	var center := size * 0.5
	for particle: Dictionary in _confetti:
		var age := _celebration_age
		var point: Vector2 = center + particle.offset + particle.velocity * age + CONFETTI_GRAVITY * (0.5 * age * age)
		if not Rect2(Vector2.ZERO, size).has_point(point):
			continue
		var color: Color = particle.color
		color.a *= clampf((float(particle.life) - age) / 0.45, 0.0, 1.0)
		var dimensions: Vector2 = particle.dimensions
		draw_set_transform(point, float(particle.angle) + float(particle.spin) * age)
		draw_rect(Rect2(-dimensions * 0.5, dimensions), color)
	draw_set_transform(Vector2.ZERO)


func _start_celebration() -> void:
	# No particle nodes, emitters or accumulating timers: one bounded CPU burst.
	_confetti.clear()
	_celebration_age = 0.0
	var random := RandomNumberGenerator.new()
	random.seed = 95131 + wins
	for i: int in range(CONFETTI_LIMIT):
		var angle := random.randf_range(-PI * 0.94, -PI * 0.06)
		_confetti.append({
			"offset": Vector2(random.randf_range(-12.0, 12.0), random.randf_range(-8.0, 8.0)),
			"velocity": Vector2(cos(angle), sin(angle)) * random.randf_range(140.0, 310.0),
			"life": random.randf_range(1.6, CONFETTI_LIFETIME),
			"angle": random.randf_range(-PI, PI), "spin": random.randf_range(-5.0, 5.0),
			"dimensions": Vector2(random.randf_range(3.0, 5.0), random.randf_range(6.0, 10.0)),
			"color": CONFETTI_COLORS[i % CONFETTI_COLORS.size()],
		})
	_play_win_chime()


func _play_win_chime() -> void:
	_chime.play()


func _clear_celebration() -> void:
	_confetti.clear()
	_celebration_age = 0.0
	if is_instance_valid(_chime):
		_chime.stop()
	queue_redraw()


func _on_visibility_changed() -> void:
	if not is_visible_in_tree():
		_clear_celebration()


func _make_win_chime() -> AudioStreamWAV:
	# Original soft major arpeggio, synthesized once; no primary game audio edits.
	const RATE := 22050
	const DURATION := 1.4
	const NOTES := [659.255, 830.609, 987.767]
	var data := PackedByteArray()
	data.resize(int(RATE * DURATION) * 2)
	for i: int in range(data.size() / 2):
		var seconds := float(i) / RATE
		var sample := 0.0
		for note: int in range(NOTES.size()):
			var age := seconds - note * 0.12
			if age < 0.0:
				continue
			var attack := sin(minf(age / 0.025, 1.0) * PI * 0.5)
			var envelope := attack * exp(-age * 5.8)
			var tone := sin(TAU * NOTES[note] * age)
			tone += 0.16 * sin(TAU * NOTES[note] * 2.003 * age)
			sample += tone * envelope * 0.18
		sample *= smoothstep(0.0, 0.12, DURATION - seconds)
		data.encode_s16(i * 2, int(clampf(sample, -0.5, 0.5) * 32767.0))
	var stream := AudioStreamWAV.new()
	stream.format = AudioStreamWAV.FORMAT_16_BITS
	stream.mix_rate = RATE
	stream.data = data
	return stream
