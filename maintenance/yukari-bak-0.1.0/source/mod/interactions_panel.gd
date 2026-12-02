extends VBoxContainer

const Settings = preload("res://mod/interaction_settings.gd")
const LABELS := ["Balon ekle", "Balon patlat", "Silah yükselt", "Silah düşür", "Yardımcı çağır", "Hepsini patlat", "Baştan başlat", "WIN +1"]
var _controls: Dictionary = {}

func _ready() -> void:
	add_theme_constant_override("separation", 15)
	for source in ["like", "follow"]:
		var panel := PanelContainer.new()
		var style := StyleBoxFlat.new()
		style.bg_color = Color("193e49")
		style.set_corner_radius_all(14)
		style.set_content_margin_all(18)
		panel.add_theme_stylebox_override("panel", style)
		add_child(panel)
		var column := VBoxContainer.new()
		column.add_theme_constant_override("separation", 9)
		panel.add_child(column)
		var enabled := CheckButton.new()
		enabled.text = "Beğeni eylemi" if source == "like" else "Takip eylemi"
		enabled.add_theme_font_size_override("font_size", 22)
		column.add_child(enabled)
		var row := HBoxContainer.new()
		row.add_theme_constant_override("separation", 12)
		column.add_child(row)
		var lead := Label.new()
		lead.text = "Her" if source == "like" else "Yeni takipte"
		row.add_child(lead)
		var threshold: SpinBox = null
		if source == "like":
			threshold = SpinBox.new()
			threshold.min_value = 1
			threshold.max_value = 100000
			threshold.value = 100
			threshold.custom_minimum_size.x = 125
			row.add_child(threshold)
			var likes := Label.new()
			likes.text = "beğenide"
			row.add_child(likes)
		var action := OptionButton.new()
		for title in LABELS:
			action.add_item(title)
		action.custom_minimum_size = Vector2(235, 44)
		row.add_child(action)
		var amount := SpinBox.new()
		amount.min_value = 1
		amount.max_value = 1000
		amount.custom_minimum_size.x = 110
		row.add_child(amount)
		var unit := Label.new()
		unit.text = "balon"
		row.add_child(unit)
		var note := Label.new()
		note.text = "Eşik her izleyici için ayrı sayılır; dolduğu anda uygulanır." if source == "like" else "Aynı izleyicinin takibi bu yayın odasında bir kez uygulanır."
		note.add_theme_font_size_override("font_size", 14)
		note.modulate = Color("bad9d2")
		column.add_child(note)
		action.item_selected.connect(func(index: int):
			amount.max_value = 1000 if index < 2 else 1 if index >= 5 else 3 if index == 4 else 9
			unit.text = "balon" if index < 2 else "WIN" if index == 7 else "eylem" if index >= 5 else "ahtapot" if index == 4 else "kademe"
		)
		enabled.toggled.connect(func(on: bool):
			action.disabled = not on
			amount.editable = on
			if source == "like":
				threshold.editable = on
			row.modulate.a = 1.0 if on else 0.45
		)
		_controls[source] = {"enabled": enabled, "action": action, "amount": amount, "threshold": threshold, "row": row, "unit": unit}
		if source != "like":
			# Do not capture a freed object in the follow toggle lambda.
			_controls[source].erase("threshold")
	load_values(Settings.DEFAULTS)

func load_values(values: Dictionary) -> void:
	var normalized := Settings.normalize(values)
	for source in _controls:
		var controls: Dictionary = _controls[source]
		var item: Dictionary = normalized[source]
		controls.action.select(Settings.ACTIONS.find(item.action))
		controls.action.item_selected.emit(controls.action.selected)
		controls.amount.value = item.amount
		if source == "like":
			controls.threshold.value = item.threshold
		controls.enabled.button_pressed = item.enabled
		controls.action.disabled = not item.enabled
		controls.amount.editable = item.enabled
		if source == "like":
			controls.threshold.editable = item.enabled
		controls.row.modulate.a = 1.0 if item.enabled else 0.45

func values() -> Dictionary:
	var result: Dictionary = {}
	for source in _controls:
		var controls: Dictionary = _controls[source]
		result[source] = {"enabled": controls.enabled.button_pressed, "action": Settings.ACTIONS[controls.action.selected], "amount": int(controls.amount.value)}
		if source == "like":
			result[source].threshold = int(controls.threshold.value)
	return Settings.normalize(result)
