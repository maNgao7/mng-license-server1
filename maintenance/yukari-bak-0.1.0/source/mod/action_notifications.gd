extends Control
## Recent applied actions, separate from gameplay delivery and gift receipts.
const Settings = preload("res://mod/interaction_settings.gd")
const PortraitCache = preload("res://mod/portrait_cache.gd")
const GiftPicker = preload("res://mod/gift_picker.gd")
const Counter = preload("res://mod/balloon_counter.gd")
const MAX_VISIBLE := 2
const MAX_PENDING := 12
const BUBBLE_STEP := 70.0
const LIFETIME := 1.85
const MAX_WAIT := 2.2
const CHIME_RATE := 22050
const CHIME_DURATION := 0.15
static var _chime_stream: AudioStreamWAV
var _cards: Array[Dictionary] = []
var _pending: Array[Dictionary] = []
var _portraits: Node
var _seen: Dictionary = {}
var _clock := 0.0
var _chime: AudioStreamPlayer

class SpeechBubble extends PanelContainer:
	const PAPER := Color(0.94, 0.94, 0.90, 0.97)
	func _draw() -> void:
		# A short turned-up paper tail gives this a speech-bubble silhouette.
		var tail := PackedVector2Array([Vector2(29, size.y - 6), Vector2(49, size.y - 6), Vector2(36, size.y + 6), Vector2(28, size.y + 9), Vector2(31, size.y + 1)])
		var shadow := PackedVector2Array()
		for point in tail:
			shadow.append(point + Vector2(0, 3))
		draw_colored_polygon(shadow, Color(0.07, 0.17, 0.19, 0.12))
		draw_colored_polygon(tail, PAPER)

class Portrait extends Control:
	var texture: Texture2D
	var initial := "?"
	func _draw() -> void:
		var center := size * 0.5
		var radius := minf(center.x, center.y)
		draw_circle(center, radius, Color("b6a175"))
		draw_circle(center, radius - 2.0, Color("d4ded4"))
		if texture != null:
			var points := PackedVector2Array()
			var uvs := PackedVector2Array()
			for i in range(48):
				var direction := Vector2.from_angle(TAU * float(i) / 48.0)
				points.append(center + direction * (radius - 2.0))
				uvs.append(Vector2.ONE * 0.5 + direction * 0.5)
			draw_polygon(points, PackedColorArray([Color.WHITE]), uvs, texture)
		else:
			draw_string(get_theme_default_font(), center + Vector2(-7, 7), initial, HORIZONTAL_ALIGNMENT_LEFT, -1, 20, Color("294945"))

func _ready() -> void:
	anchor_left = 0.5
	anchor_right = 0.5
	anchor_top = 1.0
	anchor_bottom = 1.0
	offset_left = -180
	offset_right = 180
	offset_top = -158
	offset_bottom = -100
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	_portraits = PortraitCache.new()
	add_child(_portraits)
	_portraits.portrait_ready.connect(_portrait_ready)
	_chime = AudioStreamPlayer.new()
	_chime.name = "GiftNotificationChime"
	_chime.bus = &"Efekt"
	_chime.volume_db = -10.0
	_chime.max_polyphony = 1
	_chime.stream = _notification_chime()
	add_child(_chime)

static func _notification_chime() -> AudioStreamWAV:
	if _chime_stream != null:
		return _chime_stream
	# Original soft two-tone PCM, built once using the existing WAV synth style.
	var data := PackedByteArray()
	data.resize(int(CHIME_RATE * CHIME_DURATION) * 2)
	for index: int in range(data.size() / 2):
		var seconds := float(index) / CHIME_RATE
		var sample := 0.0
		for note: int in range(2):
			var age := seconds - float(note) * 0.055
			if age < 0.0 or age >= 0.095:
				continue
			var envelope := sin(PI * age / 0.095)
			sample += sin(TAU * (660.0 if note == 0 else 880.0) * age) * envelope * envelope * 0.20
		data.encode_s16(index * 2, roundi(sample * 32767.0))
	_chime_stream = AudioStreamWAV.new()
	_chime_stream.resource_name = "Original soft gift notification"
	_chime_stream.format = AudioStreamWAV.FORMAT_16_BITS
	_chime_stream.mix_rate = CHIME_RATE
	_chime_stream.data = data
	return _chime_stream

func _play_notification_chime() -> void:
	# A single voice replaces an overlapping chime; bursts never stack players.
	_chime.play()

func shutdown_audio() -> void:
	if is_instance_valid(_chime):
		_chime.stop()
		_chime.stream = null

func _exit_tree() -> void:
	shutdown_audio()

func push_action(event_id: String, action: String, amount: int, sender: Dictionary, context: Dictionary, weapon_name: String, gift: Dictionary = {}) -> bool:
	if event_id.is_empty() or _seen.has(event_id) or amount < 1 or sender.is_empty():
		return false
	if _seen.size() >= 256:
		_seen.erase(_seen.keys()[0])
	_seen[event_id] = true
	var value := {"action": action, "amount": amount, "sender": sender.duplicate(), "context": context.duplicate(), "weapon": weapon_name, "gift": gift.duplicate(), "at": _clock}
	# Merge quantity-based streaks only; special receipts each represent one action.
	for entry in _pending:
		if action not in Settings.SPECIAL_ACTIONS and entry.sender.get("username") == sender.get("username") and entry.action == action and entry.context.get("source") == context.get("source") and entry.context.get("giftId") == context.get("giftId") and _clock - entry.at < 0.6:
			entry.amount += amount
			entry.context["giftCount"] = int(entry.context.get("giftCount", 0)) + int(context.get("giftCount", 0))
			entry.at = _clock
			return true
	if _pending.size() >= MAX_PENDING:
		_pending.pop_front()
	_pending.append(value)
	_fill()
	return true

func _process(delta: float) -> void:
	_clock += maxf(0.0, delta)
	for index in range(_cards.size() - 1, -1, -1):
		var entry: Dictionary = _cards[index]
		var age: float = _clock - entry.at
		entry.node.modulate.a = minf(1.0, age / 0.10) * clampf((LIFETIME - age) / 0.18, 0.0, 1.0)
		if age >= LIFETIME:
			entry.node.queue_free()
			_cards.remove_at(index)
	_fill()
	for index in range(_cards.size()):
		_cards[index].node.position.y = lerpf(_cards[index].node.position.y, -index * BUBBLE_STEP, 1.0 - exp(-delta * 15.0))

func _fill() -> void:
	while _cards.size() < MAX_VISIBLE and not _pending.is_empty():
		var data: Dictionary = _pending.pop_front()
		if _clock - float(data.at) > MAX_WAIT:
			continue
		var card := _card(data)
		add_child(card)
		card.position.y = -_cards.size() * BUBBLE_STEP
		card.size = Vector2(360, 58)
		card.modulate.a = 0.0
		_cards.append({"node": card, "at": _clock, "avatar": data.sender.get("avatarUrl", ""), "portrait": card.get_meta("portrait")})
		if data.context.get("source", "") == "gift":
			_play_notification_chime()

func _card(data: Dictionary) -> PanelContainer:
	var card := SpeechBubble.new()
	card.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var style := StyleBoxFlat.new()
	style.bg_color = SpeechBubble.PAPER
	style.set_corner_radius_all(30)
	style.shadow_color = Color(0.07, 0.17, 0.19, 0.18)
	style.shadow_size = 5
	style.shadow_offset = Vector2(0, 3)
	style.set_content_margin_all(7)
	style.content_margin_left = 12
	style.content_margin_right = 16
	card.add_theme_stylebox_override("panel", style)
	var row := HBoxContainer.new()
	row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	row.add_theme_constant_override("separation", 8)
	card.add_child(row)
	var portrait := Portrait.new()
	portrait.custom_minimum_size = Vector2(36, 36)
	portrait.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	portrait.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var nickname: String = str(data.sender.get("nickname", data.sender.get("username", "İzleyici"))).left(40)
	portrait.initial = nickname.left(1).to_upper()
	portrait.texture = _portraits.read(str(data.sender.get("avatarUrl", "")))
	row.add_child(portrait)
	card.set_meta("portrait", portrait)
	var words := VBoxContainer.new()
	words.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	words.mouse_filter = Control.MOUSE_FILTER_IGNORE
	words.add_theme_constant_override("separation", 0)
	row.add_child(words)
	var identity := HBoxContainer.new()
	identity.mouse_filter = Control.MOUSE_FILTER_IGNORE
	identity.add_theme_constant_override("separation", 8)
	words.add_child(identity)
	var name_label := _label(nickname, 12, Color("316f68"))
	name_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	identity.add_child(name_label)
	var action_text := ""
	match data.action:
		"add_balloons": action_text = Counter.format_total(data.amount) + " balon ekledi"
		"pop_balloons": action_text = Counter.format_total(data.amount) + " balon patlattı"
		"upgrade_weapon": action_text = "Silah ↑ " + data.weapon
		"downgrade_weapon": action_text = "Silah ↓ " + data.weapon
		"pop_all": action_text = "Hepsini patlattı"
		"restart_round": action_text = "Baştan başlattı"
		"grant_win": action_text = "WIN +1"
		"summon_helper": action_text = "Yardımcı çağırdı: %d ahtapot" % int(data.amount)
	var action_label := _label(action_text, 17, Color("243c40"))
	var action_font := SystemFont.new()
	action_font.font_names = PackedStringArray(["Segoe UI Semibold", "Segoe UI"])
	action_font.font_weight = 600
	action_label.add_theme_font_override("font", action_font)
	words.add_child(action_label)
	var source: String = str(data.context.get("source", ""))
	var source_text := "Takip" if source == "follow" else "%s beğeni" % data.context.get("triggerCount", 0) if source == "like" else "%s ×%d" % [str(data.gift.get("name", data.context.get("giftName", "Hediye"))), int(data.context.get("giftCount", 1))]
	var source_label := _label(source_text.left(24), 10, Color("657276"))
	source_label.custom_minimum_size.x = 76
	source_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	identity.add_child(source_label)
	if source == "gift":
		var icon := TextureRect.new()
		icon.texture = GiftPicker.icon_for(data.gift)
		icon.custom_minimum_size = Vector2(30, 30)
		icon.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		icon.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		icon.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		icon.mouse_filter = Control.MOUSE_FILTER_IGNORE
		row.add_child(icon)
	return card

func _label(text: String, font_size: int, ink: Color) -> Label:
	var label := Label.new()
	label.text = text
	label.add_theme_font_size_override("font_size", font_size)
	label.add_theme_color_override("font_color", ink)
	label.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return label

func _portrait_ready(url: String, texture: Texture2D) -> void:
	for entry in _cards:
		if entry.avatar == url and is_instance_valid(entry.portrait):
			entry.portrait.texture = texture
			entry.portrait.queue_redraw()
