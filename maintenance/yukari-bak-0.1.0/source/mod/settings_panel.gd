extends Control

signal preference_changed(key: String, value: Variant)
signal win_total_requested(value: float)
signal win_adjust_requested(delta: int)
signal closed

const Preferences = preload("res://mod/game_preferences.gd")
var shot_slider: HSlider
var effect_slider: HSlider
var quality_select: OptionButton
var window_select: OptionButton
var win_target: SpinBox
var win_total: SpinBox
var win_minus: Button
var win_plus: Button
var win_apply: Button
var _saved_win_total := -1
var helper_duration: SpinBox
var _loading := false

func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var shade := ColorRect.new()
	shade.color = Color(0.02, 0.055, 0.075, 0.84)
	shade.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(shade)
	var center := CenterContainer.new()
	center.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(center)
	var card := PanelContainer.new()
	card.custom_minimum_size = Vector2(660, 490)
	var style := StyleBoxFlat.new()
	style.bg_color = Color("112d3a")
	style.border_color = Color("427377")
	style.set_border_width_all(1)
	style.set_corner_radius_all(18)
	style.content_margin_left = 30
	style.content_margin_right = 30
	style.content_margin_top = 24
	style.content_margin_bottom = 24
	card.add_theme_stylebox_override("panel", style)
	center.add_child(card)
	var column := VBoxContainer.new()
	column.add_theme_constant_override("separation", 13)
	card.add_child(column)
	var heading := _label("Oyun ayarları", 30)
	heading.add_theme_color_override("font_color", Color("ffe0a0"))
	column.add_child(heading)
	column.add_child(_label("Değişiklikler anında uygulanır ve kaydedilir.", 15))
	column.add_child(HSeparator.new())
	shot_slider = _volume_row(column, "Silah sesi", "shot_volume")
	effect_slider = _volume_row(column, "Efekt sesi", "effect_volume")
	column.add_child(_label("Balonlar, baloncuklar, adımlar ve diğer oyun efektleri", 13))
	quality_select = _choice_row(column, "Grafik kalitesi", ["Düşük", "Orta", "Yüksek"])
	quality_select.item_selected.connect(func(index: int): _changed("quality", Preferences.QUALITIES[index]))
	window_select = _choice_row(column, "Ekran modu", ["Pencereli tam ekran", "Tam ekran", "Windows penceresi"])
	window_select.item_selected.connect(func(index: int):
		if not _loading:
			_changed("window_maximized", false)
			_changed("window_mode", Preferences.WINDOW_MODES[index])
	)
	var goal_row := HBoxContainer.new()
	goal_row.add_theme_constant_override("separation", 18)
	column.add_child(goal_row)
	var goal_title := _label("WIN hedefi", 19)
	goal_title.custom_minimum_size.x = 175
	goal_row.add_child(goal_title)
	win_target = SpinBox.new()
	win_target.min_value = 1
	win_target.max_value = 9999
	win_target.step = 1
	win_target.custom_minimum_size = Vector2(130, 42)
	win_target.value = 10
	win_target.value_changed.connect(func(value: float): _changed("win_target", int(value)))
	goal_row.add_child(win_target)
	column.add_child(_label("WIN hedefi aşılınca saymaya devam eder: 11 / 10.", 13))
	var total_row := HBoxContainer.new()
	total_row.add_theme_constant_override("separation", 10)
	column.add_child(total_row)
	var total_title := _label("Toplam WIN", 19)
	total_title.custom_minimum_size.x = 175
	total_row.add_child(total_title)
	win_minus = Button.new()
	win_minus.text = "−"
	win_minus.custom_minimum_size = Vector2(42, 42)
	win_minus.pressed.connect(func(): win_adjust_requested.emit(-1))
	total_row.add_child(win_minus)
	win_total = SpinBox.new()
	win_total.min_value = 0
	win_total.max_value = 1000000000
	win_total.step = 1
	win_total.custom_minimum_size = Vector2(165, 42)
	total_row.add_child(win_total)
	win_plus = Button.new()
	win_plus.text = "+"
	win_plus.custom_minimum_size = Vector2(42, 42)
	win_plus.pressed.connect(func(): win_adjust_requested.emit(1))
	total_row.add_child(win_plus)
	win_apply = Button.new()
	win_apply.text = "Uygula"
	win_apply.custom_minimum_size.y = 42
	win_apply.pressed.connect(func():
		win_total.apply()
		win_total_requested.emit(win_total.value)
	)
	total_row.add_child(win_apply)
	var helper_row: HBoxContainer = HBoxContainer.new()
	helper_row.add_theme_constant_override("separation", 18)
	column.add_child(helper_row)
	var helper_title: Label = _label("Yardımcı süresi", 19)
	helper_title.custom_minimum_size.x = 175
	helper_row.add_child(helper_title)
	helper_duration = SpinBox.new()
	helper_duration.min_value = 5
	helper_duration.max_value = 300
	helper_duration.step = 1
	helper_duration.suffix = "sn"
	helper_duration.custom_minimum_size = Vector2(130, 42)
	helper_duration.value = Preferences.DEFAULTS.helper_duration
	helper_duration.value_changed.connect(func(value: float): _changed("helper_duration", int(value)))
	helper_row.add_child(helper_duration)
	column.add_child(_label("Aynı gönderen yeniden çağırınca yardımcının süresi yenilenir.", 13))
	var spacer := Control.new()
	spacer.size_flags_vertical = Control.SIZE_EXPAND_FILL
	column.add_child(spacer)
	var close := Button.new()
	close.text = "Oyuna dön  ·  ESC"
	close.custom_minimum_size.y = 48
	close.pressed.connect(func(): closed.emit())
	column.add_child(close)
	hide()

func load_values(values: Dictionary) -> void:
	_loading = true
	shot_slider.value = values.shot_volume
	effect_slider.value = values.effect_volume
	quality_select.select(Preferences.QUALITIES.find(values.quality))
	window_select.select(Preferences.WINDOW_MODES.find(values.window_mode))
	win_target.value = values.win_target
	helper_duration.value = values.get("helper_duration", Preferences.DEFAULTS.helper_duration)
	_loading = false

func set_win_total(value: int, force: bool = false) -> void:
	if not force and value == _saved_win_total:
		return
	_saved_win_total = value
	win_total.set_value_no_signal(value)
	win_minus.disabled = value <= 0
	win_plus.disabled = value >= int(win_total.max_value)

func _changed(key: String, value: Variant) -> void:
	if not _loading:
		preference_changed.emit(key, value)

func _volume_row(column: VBoxContainer, title: String, key: String) -> HSlider:
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 18)
	row.custom_minimum_size.y = 46
	column.add_child(row)
	var label := _label(title, 19)
	label.custom_minimum_size.x = 175
	row.add_child(label)
	var slider := HSlider.new()
	slider.max_value = 100
	slider.step = 1
	slider.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	slider.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	row.add_child(slider)
	var percent := _label("80%", 18)
	percent.custom_minimum_size.x = 56
	percent.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	row.add_child(percent)
	slider.value_changed.connect(func(value: float):
		percent.text = "%d%%" % int(value)
		_changed(key, value)
	)
	return slider

func _choice_row(column: VBoxContainer, title: String, choices: Array) -> OptionButton:
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 18)
	column.add_child(row)
	var label := _label(title, 19)
	label.custom_minimum_size.x = 175
	row.add_child(label)
	var option := OptionButton.new()
	option.custom_minimum_size.y = 46
	option.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	for choice in choices:
		option.add_item(choice)
	row.add_child(option)
	return option

func _label(text: String, font_size: int) -> Label:
	var label := Label.new()
	label.text = text
	label.add_theme_font_size_override("font_size", font_size)
	return label
