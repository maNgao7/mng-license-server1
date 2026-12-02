extends VBoxContainer
## Local manual input only. The game owns application and reports actual results.
signal test_requested(action: String, amount: int)

const Settings = preload("res://mod/interaction_settings.gd")
const Counter = preload("res://mod/balloon_counter.gd")
const LABELS := ["Balon ekle", "Balon patlat", "Silah yükselt", "Silah düşür", "Yardımcı çağır", "Hepsini patlat", "Baştan başlat", "WIN +1"]
var _action: OptionButton
var _amount: SpinBox
var _unit: Label
var _description: Label
var _result: Label
var _button: Button
var _waiting_result: bool = false

func _ready() -> void:
	add_theme_constant_override("separation", 10)
	var title := Label.new()
	title.text = "Eylem denemesi"
	title.add_theme_font_size_override("font_size", 22)
	add_child(title)
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 12)
	add_child(row)
	_action = OptionButton.new()
	_action.name = "Action"
	for label in LABELS:
		_action.add_item(label)
	_action.custom_minimum_size = Vector2(235, 44)
	row.add_child(_action)
	_amount = SpinBox.new()
	_amount.name = "Amount"
	_amount.min_value = 1
	_amount.step = 1
	_amount.custom_minimum_size.x = 145
	row.add_child(_amount)
	_unit = Label.new()
	row.add_child(_unit)
	_button = Button.new()
	_button.name = "Try"
	_button.text = "Dene"
	_button.custom_minimum_size = Vector2(85, 44)
	row.add_child(_button)
	_description = Label.new()
	_description.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	add_child(_description)
	_result = Label.new()
	_result.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	add_child(_result)
	_action.item_selected.connect(_select_action)
	_button.pressed.connect(func():
		# Commit typed text even when Dene is invoked without a focus change.
		_amount.apply()
		test_requested.emit(Settings.ACTIONS[_action.selected], int(_amount.value))
	)
	_select_action(0)

func _select_action(index: int) -> void:
	_amount.max_value = 1000000 if index < 2 else 1 if index >= 5 else 3 if index == 4 else 4
	_unit.text = "balon" if index < 2 else "WIN" if index == 7 else "eylem" if index >= 5 else "ahtapot" if index == 4 else "kademe"
	_description.text = [
		"Balon ekle seçilen miktarı hemen ekler; toplam en fazla 1.000.000 olur.",
		"Balon patlat seçilen miktarı isabette kademeli azaltır.",
		"Silah yükselt seçilen kademe kadar yükseltir; son silah Minigun olur.",
		"Silah düşür seçilen kademe kadar düşürür; ilk silah Hava tabancasıdır.",
		"Yardımcı çağır tur bitene kadar ahtapot çağırır. Sahnede en fazla 3 olur; aynı kullanıcı yeniler.",
		"Hepsini patlat roket gönderir; isabette kalan tüm balonlar patlar.",
		"Baştan başlat 1.000.000 balon ve ilk silahla yeni tur açar; mevcut WIN skoru korunur.",
		"WIN +1 uygulandığında hemen bir WIN ekler ve balonları temizler; ev iner, dayı mevcut 10 saniyelik yürüyüşle eve girip eşiyle buluşur. Buluşmada ikinci WIN verilmez.",
	][index]
	if not _waiting_result:
		_result.text = ""

func pending_result(action: String, requested: int) -> void:
	_waiting_result = true
	var index: int = Settings.ACTIONS.find(action)
	var title: String = LABELS[index] if index >= 0 else action
	_result.text = "%s: istenen %s; animasyon bekleniyor." % [title, Counter.format_total(requested)]

func present_result(action: String, requested: int, applied: int, before: Dictionary, after: Dictionary) -> void:
	_waiting_result = false
	var index := Settings.ACTIONS.find(action)
	var title: String = LABELS[index] if index >= 0 else action
	var unit := "balon" if index < 2 and index >= 0 else "WIN" if action == "grant_win" else "eylem" if action in Settings.SPECIAL_ACTIONS else "ahtapot" if action == "summon_helper" else "kademe"
	_result.text = "%s: istenen %s, uygulanan %s %s." % [title, Counter.format_total(requested), Counter.format_total(applied), unit]
	if action in ["add_balloons", "pop_balloons"] and before.has("balloons") and after.has("balloons"):
		_result.text += " Balon: %s → %s." % [Counter.format_total(int(before.balloons)), Counter.format_total(int(after.balloons))]
	elif action in ["upgrade_weapon", "downgrade_weapon"] and before.has("weapon_tier") and after.has("weapon_tier"):
		_result.text += " Silah kademesi: %d → %d." % [int(before.weapon_tier), int(after.weapon_tier)]
	elif action == "summon_helper" and before.has("helpers") and after.has("helpers"):
		_result.text += " Yardımcı: %d → %d." % [int(before.helpers), int(after.helpers)]
	if action == "summon_helper" and applied == 0:
		_result.text += " Yeni ahtapot eklenmedi; aynı kullanıcı yenilenmiş veya 3 yuva dolmuş olabilir."
	if after.has("wins"):
		if before.has("wins"):
			_result.text += " WIN: %d → %d." % [int(before.wins), int(after.wins)]
		else:
			_result.text += " WIN: %d." % int(after.wins)
	if action == "grant_win" and applied > 0:
		_result.text += " Ev inişi ve 10 saniyelik yürüyüş/buluşma animasyonu devam eder; ikinci WIN verilmez."
