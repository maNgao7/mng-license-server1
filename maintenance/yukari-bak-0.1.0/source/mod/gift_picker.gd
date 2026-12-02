extends Control

signal selected(gift: Dictionary)

const PAGE_SIZE := 36
var catalog: Array = []:
	set(value):
		catalog = deduplicate_catalog(value)
var _matches: Array = []
var _page := 0
var _grid: GridContainer
var _summary: Label
var _heading: Label
var _search: LineEdit
var _previous: Button
var _next: Button

func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var shade := ColorRect.new()
	shade.color = Color(0.025, 0.04, 0.055, 0.96)
	shade.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(shade)
	var panel := PanelContainer.new()
	panel.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	panel.anchor_left = 0.075
	panel.anchor_right = 0.925
	panel.anchor_top = 0.06
	panel.anchor_bottom = 0.94
	add_child(panel)
	var column := VBoxContainer.new()
	column.add_theme_constant_override("separation", 12)
	panel.add_child(column)
	var header := HBoxContainer.new()
	column.add_child(header)
	_heading = Label.new()
	_heading.add_theme_font_size_override("font_size", 24)
	_heading.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	header.add_child(_heading)
	header.add_child(_button("Seçimi kaldır", func(): selected.emit({}); hide()))
	header.add_child(_button("Kapat ×", hide))
	_search = LineEdit.new()
	_search.placeholder_text = "Hediye adı, coin veya hediye numarasıyla ara…"
	_search.custom_minimum_size.y = 44
	_search.text_changed.connect(_filter)
	column.add_child(_search)
	var scroll := ScrollContainer.new()
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	column.add_child(scroll)
	_grid = GridContainer.new()
	_grid.columns = 6
	_grid.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_grid.add_theme_constant_override("h_separation", 8)
	_grid.add_theme_constant_override("v_separation", 8)
	scroll.add_child(_grid)
	var navigation := HBoxContainer.new()
	column.add_child(navigation)
	_previous = _button("← Önceki", func(): _page -= 1; _render_page())
	navigation.add_child(_previous)
	_summary = Label.new()
	_summary.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_summary.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	navigation.add_child(_summary)
	_next = _button("Sonraki →", func(): _page += 1; _render_page())
	navigation.add_child(_next)
	hide()

func open_for(action_name: String) -> void:
	_heading.text = action_name + " · Hediye kataloğu"
	_search.text = ""
	_filter("")
	show()
	_search.grab_focus()

static func normalize(text: String) -> String:
	return text.to_lower().replace("ı", "i").replace("İ", "i").replace("ş", "s").replace("ğ", "g").replace("ü", "u").replace("ö", "o").replace("ç", "c")

## Includes the canonical ID. Routing must retain every alias as a real gift ID.
static func alias_ids(gift: Dictionary) -> Array[String]:
	var ids: Array[String] = []
	var candidates: Array = [gift.get("id", "")]
	if gift.get("aliases") is Array:
		candidates.append_array(gift.aliases)
	for candidate: Variant in candidates:
		var id: String = str(candidate).strip_edges()
		if not id.is_empty() and id not in ids:
			ids.append(id)
	return ids

## Keep different pictures/prices separate; never edit the production catalog.
static func deduplicate_catalog(entries: Array) -> Array:
	var by_id: Dictionary = {}
	var unique: Array = []
	for entry: Variant in entries:
		if not entry is Dictionary or str(entry.get("id", "")).strip_edges().is_empty():
			continue
		var id: String = str(entry.id).strip_edges()
		if by_id.has(id):
			_merge_aliases(by_id[id], entry)
			continue
		var gift: Dictionary = entry.duplicate(true)
		gift.id = id
		gift.aliases = alias_ids(gift)
		by_id[id] = gift
		unique.append(gift)
	var candidates: Dictionary = {}
	for gift: Dictionary in unique:
		var key: String = JSON.stringify([normalize(str(gift.get("name", "")).strip_edges()), int(gift.get("coins", 0))])
		if not candidates.has(key):
			candidates[key] = []
		candidates[key].append(gift)
	var result: Array = []
	var visual_cache: Dictionary = {}
	for group: Array in candidates.values():
		var visuals: Dictionary = {}
		for gift: Dictionary in group:
			var visual: String = _visual_key(gift, visual_cache) if group.size() > 1 else ""
			if not visual.is_empty() and visuals.has(visual):
				_merge_aliases(visuals[visual], gift)
			else:
				result.append(gift)
				if not visual.is_empty():
					visuals[visual] = gift
	result.sort_custom(func(a: Dictionary, b: Dictionary):
		var a_coins: int = int(a.get("coins", 0))
		var b_coins: int = int(b.get("coins", 0))
		if a_coins != b_coins:
			return a_coins < b_coins
		var a_name: String = normalize(str(a.get("name", "")))
		var b_name: String = normalize(str(b.get("name", "")))
		return a_name < b_name if a_name != b_name else str(a.id).naturalnocasecmp_to(str(b.id)) < 0
	)
	return result

static func _merge_aliases(gift: Dictionary, other: Dictionary) -> void:
	var ids: Array[String] = alias_ids(gift)
	for id: String in alias_ids(other):
		if id not in ids:
			ids.append(id)
	gift.aliases = ids
	if str(gift.get("icon", "")).is_empty() and not str(other.get("icon", "")).is_empty():
		gift["icon"] = other.icon

static func _visual_key(gift: Dictionary, cache: Dictionary) -> String:
	var path: String = str(gift.get("icon", ""))
	if cache.has(path):
		return cache[path]
	var texture: Texture2D = icon_for(gift)
	var image: Image = texture.get_image() if texture != null else null
	var key: String = ""
	if image != null and not image.is_empty():
		image.convert(Image.FORMAT_RGBA8)
		var hash: HashingContext = HashingContext.new()
		hash.start(HashingContext.HASH_SHA256)
		hash.update(image.get_data())
		key = "%dx%d:%s" % [image.get_width(), image.get_height(), hash.finish().hex_encode()]
	cache[path] = key
	return key

func _filter(query: String) -> void:
	var term := normalize(query.strip_edges())
	_matches = catalog.filter(func(gift: Dictionary): return term.is_empty() or term in normalize(str(gift.name)) or term == str(gift.get("coins", "")) or alias_ids(gift).any(func(id: String): return term in id))
	_page = 0
	_render_page()

func _render_page() -> void:
	for child in _grid.get_children():
		_grid.remove_child(child)
		child.queue_free()
	var last_page := maxi(0, ceili(float(_matches.size()) / PAGE_SIZE) - 1)
	_page = clampi(_page, 0, last_page)
	_previous.disabled = _page == 0
	_next.disabled = _page == last_page
	_summary.text = "%d hediye  ·  %d / %d" % [_matches.size(), _page + 1, last_page + 1]
	for index in range(_page * PAGE_SIZE, mini((_page + 1) * PAGE_SIZE, _matches.size())):
		var gift: Dictionary = _matches[index]
		var button := _button("", func(): selected.emit(gift); hide())
		button.set_meta("gift", gift)
		button.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		button.custom_minimum_size = Vector2(126, 132)
		button.tooltip_text = "%s · %s coin · #%s" % [gift.name, gift.get("coins", 0), ", #".join(alias_ids(gift))]
		_grid.add_child(button)
		var stack := VBoxContainer.new()
		stack.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
		stack.offset_left = 7
		stack.offset_right = -7
		stack.offset_top = 8
		stack.offset_bottom = -8
		stack.mouse_filter = Control.MOUSE_FILTER_IGNORE
		button.add_child(stack)
		var portrait := TextureRect.new()
		portrait.texture = icon_for(gift)
		portrait.custom_minimum_size = Vector2(0, 62)
		portrait.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		portrait.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		portrait.mouse_filter = Control.MOUSE_FILTER_IGNORE
		stack.add_child(portrait)
		for text in [str(gift.name), str(int(gift.get("coins", 0))) + " coin"]:
			var label := Label.new()
			label.text = text
			label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
			label.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
			label.add_theme_font_size_override("font_size", 14)
			label.mouse_filter = Control.MOUSE_FILTER_IGNORE
			stack.add_child(label)

static func icon_for(gift: Dictionary) -> Texture2D:
	var path := str(gift.get("icon", ""))
	return load(path) as Texture2D if not path.is_empty() and ResourceLoader.exists(path) else null

func _button(text: String, callback: Callable) -> Button:
	var button := Button.new()
	button.text = text
	button.custom_minimum_size.y = 40
	button.pressed.connect(callback)
	return button
