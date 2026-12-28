extends CanvasLayer
class_name RealmInterface

signal play_requested
const Brand=preload("res://scripts/wega_brand.gd")
const WegaMenu=preload("res://scripts/b_menu_style.gd")
const Intro=preload("res://scripts/wega_intro.gd")
signal split_play_requested

static func siege_edition() -> bool:
 return OS.has_feature("siege") or (OS.has_feature("editor") and "--siege" in OS.get_cmdline_user_args())

signal title_requested
signal round_requested(action: String)
signal settings_saved(settings: Dictionary)
signal join_requested(username: String,region_id: int)
signal troops_requested(region_id: int,amount: int)
signal connect_requested(username: String)
signal disconnect_requested
signal horse_requested
signal test_requested(kind: String, count: int, region_id: int)
signal battle_control(action: String, source: int, target: int)
signal gift_link_requested
const GiftPanel=preload("res://scripts/gift_panel.gd")
const WORLD_SCENE: String="res://scenes/main.tscn"
const TITLE_ART: String="res://assets/ui/sancak-title.webp"
const TITLE_SHADE: Color=Color("10191b")
var gifts: GiftPanel
const CAMPAIGN_FIELDS: Array[String]=["preparation_seconds","battle_seconds","goal","most_regions","auto_next"]
const DISPLAY_FIELDS: Array[String]=["graphics","fov","effects","window_mode"]
const ENGAGEMENT_DEFAULTS: Dictionary={
 "join_troops":100,"likes_threshold":50,"likes_troops":3,"follows_threshold":1,"follows_troops":0,
}
const ENGAGEMENT_LIMIT: int=1000000
const MENU_ACCENT: Color=Color("ffda8c")
const MENU_MUTED: Color=Color("bcccd1")

@export var startup_loader: bool=false

var menu: PanelContainer
var campaign_hud: Array[Control]=[]
var split_view: bool=false
var menu_tabs: TabContainer
var display_tab: int
var menu_close: Button
var menu_notice: Label
var title_screen: Control
var title_actions: VBoxContainer
var title_play: Button
var preparation_label: Label
var result: PanelContainer
var phase_text: Label
var preparation_card: PanelContainer
var preparation_heading: Label
var preparation_clock: Label
var preparation_rules: Label
var province_card: PanelContainer
var location_text: Label
var province_detail: Label
var province_style: StyleBoxFlat
var ranking_text: Label
var status_text: Label
var live_rules_text: Label
var battle_status: Label
var live_account: LineEdit
var horse_button: Button
var live_connect: Button
var live_disconnect: Button
var result_title: Label
var result_count: Label
var result_text: Label
var result_style: StyleBoxFlat
var notice: Label
var notice_seconds: float=0
var region_picker: OptionButton
var manual_picker: OptionButton
var amount: SpinBox
var settings: Dictionary
var fields: Dictionary={}
var world: Dictionary

func _ready() -> void:
 if not startup_loader:return
 if _development_launch():_load_world_directly.call_deferred()
 else:_load_world.call_deferred()

static func _development_launch() -> bool:
 if DisplayServer.get_name()=="headless" or "--script" in OS.get_cmdline_args():return true
 for argument: String in OS.get_cmdline_user_args():
  if argument in ["--smoke","--capture"] or argument.ends_with("-capture"):return true
 return false

func _load_world_directly() -> void:
 var error: Error=get_tree().change_scene_to_file(WORLD_SCENE)
 if error!=OK:
  push_error("Dünya yüklenemedi · "+error_string(error))
  get_tree().quit(1)

func _load_world() -> void:
 var intro:=Intro.new()
 add_child(intro)
 var content: VBoxContainer=_title_content(self)
 await intro.finished
 var status: Label=_label("Dünya yükleniyor…",20)
 content.add_child(status)
 # Draw the artwork first, then load the scene and its scripts on the main thread.
 await get_tree().process_frame
 await get_tree().process_frame
 var error: Error=get_tree().change_scene_to_file(WORLD_SCENE)
 if error==OK:return
 status.text="Dünya yüklenemedi."
 push_error("Dünya yüklenemedi · "+error_string(error))
 _title_button(content,"Çıkış",func()->void:get_tree().quit(1)).grab_focus()

func setup(world_data: Dictionary,saved: Dictionary) -> void:
 world=world_data
 settings=saved.duplicate(true)
 for key: String in ENGAGEMENT_DEFAULTS:
  var minimum: int=1 if key.ends_with("_threshold") else 0
  settings[key]=clampi(int(settings.get(key,ENGAGEMENT_DEFAULTS[key])),minimum,ENGAGEMENT_LIMIT)
 var theme: Theme=Theme.new()
 theme.default_font_size=18
 var style: StyleBoxFlat=StyleBoxFlat.new()
 style.bg_color=Color("152a30")
 style.border_color=Color("6b8071")
 style.set_border_width_all(1)
 style.set_corner_radius_all(8)
 style.content_margin_left=18
 style.content_margin_right=18
 style.content_margin_top=12
 style.content_margin_bottom=12
 theme.set_stylebox("panel","PanelContainer",style)
 var button: StyleBoxFlat=style.duplicate()
 button.bg_color=Color("254348")
 theme.set_stylebox("normal","Button",button)
 var hover: StyleBoxFlat=button.duplicate()
 hover.bg_color=Color("42685d")
 theme.set_stylebox("hover","Button",hover)
 theme.set_stylebox("pressed","Button",hover)
 theme.set_color("font_color","Label",Color("eee7cd"))
 var root: Control=Control.new()
 root.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
 root.mouse_filter=Control.MOUSE_FILTER_IGNORE
 root.theme=theme
 add_child(root)
 var brand: Label=_label("SANCAK DİYARI",23)
 brand.position=Vector2(28,22)
 root.add_child(brand)
 campaign_hud.append(brand)
 phase_text=_label("Dünya hazırlanıyor…",23)
 phase_text.set_anchors_and_offsets_preset(Control.PRESET_CENTER_TOP)
 phase_text.position=Vector2(-245,24)
 phase_text.custom_minimum_size=Vector2(490,50)
 phase_text.horizontal_alignment=HORIZONTAL_ALIGNMENT_CENTER
 root.add_child(phase_text)
 campaign_hud.append(phase_text)
 _build_preparation_card(root,style)
 var card: PanelContainer=PanelContainer.new()
 card.set_anchors_and_offsets_preset(Control.PRESET_TOP_RIGHT)
 card.position=Vector2(-310,147)
 card.custom_minimum_size=Vector2(282,120)
 ranking_text=_label("İL LİGİ\nSefer başlamadı",17)
 card.add_child(ranking_text)
 root.add_child(card)
 campaign_hud.append(card)
 province_card=PanelContainer.new()
 province_card.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_LEFT)
 province_card.position=Vector2(28,-208)
 province_card.custom_minimum_size=Vector2(418,122)
 province_card.mouse_filter=Control.MOUSE_FILTER_IGNORE
 province_style=style.duplicate() as StyleBoxFlat
 province_style.set_border_width(SIDE_LEFT,4)
 province_card.add_theme_stylebox_override("panel",province_style)
 var province_layout := VBoxContainer.new()
 location_text=_label("",25)
 province_detail=_label("",17)
 province_layout.add_child(location_text)
 province_layout.add_child(province_detail)
 province_card.add_child(province_layout)
 root.add_child(province_card)
 campaign_hud.append(province_card)
 var help: Label=_label("W A S D  hareket   ·   Shift  hızlan   ·   F  araba   ·   Q  at   ·   Boşluk  zıpla\nB  Yayın paneli   ·   Esc  ayarlar   ·   P  seferi başlat   ·   H  3× savaş   ·   Windows  fareyi bırak",16)
 help.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_LEFT)
 help.position=Vector2(30,-65)
 root.add_child(help)
 campaign_hud.append(help)
 horse_button=_button(root,"At çağır  [ Q ]",func()->void:horse_requested.emit())
 horse_button.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_RIGHT)
 horse_button.position=Vector2(-174,-70)
 horse_button.hide()
 notice=_label("",22)
 notice.set_anchors_and_offsets_preset(Control.PRESET_CENTER_BOTTOM)
 notice.position=Vector2(-420,-145)
 notice.custom_minimum_size.x=840
 notice.horizontal_alignment=HORIZONTAL_ALIGNMENT_CENTER
 root.add_child(notice)
 _build_menu(root)
 _build_title(root)
 result=PanelContainer.new()
 result.set_anchors_and_offsets_preset(Control.PRESET_CENTER)
 result.position=Vector2(-320,-200)
 result.custom_minimum_size=Vector2(640,340)
 result_style=style.duplicate() as StyleBoxFlat
 result_style.bg_color=Color("122529")
 result_style.set_border_width(SIDE_TOP,4)
 result.add_theme_stylebox_override("panel",result_style)
 var result_box: VBoxContainer=VBoxContainer.new()
 result_box.alignment=BoxContainer.ALIGNMENT_CENTER
 result_box.add_theme_constant_override("separation",14)
 result_title=_label("",38)
 result_title.horizontal_alignment=HORIZONTAL_ALIGNMENT_CENTER
 result_title.autowrap_mode=TextServer.AUTOWRAP_WORD_SMART
 result_box.add_child(result_title)
 result_count=_label("",26)
 result_count.horizontal_alignment=HORIZONTAL_ALIGNMENT_CENTER
 result_box.add_child(result_count)
 result_text=_label("",22)
 result_text.horizontal_alignment=HORIZONTAL_ALIGNMENT_CENTER
 result_text.autowrap_mode=TextServer.AUTOWRAP_WORD_SMART
 result_box.add_child(result_text)
 var restart: Button=_button(result_box,"Yeni sefer",func()->void:result.hide();round_requested.emit("reset"))
 restart.custom_minimum_size.x=210
 restart.size_flags_horizontal=Control.SIZE_SHRINK_CENTER
 result.add_child(result_box)
 result.hide()
 root.add_child(result)
 if settings.has("window_mode") and not _development_launch():
  _apply_window_mode.call_deferred()

func show_province(title: String, details: String, color: Color) -> void:
 if location_text.text != title:
  location_text.text = title
 location_text.modulate = Color.WHITE.lerp(color, .42)
 province_style.border_color=Color("928260").lerp(color,.53)
 if province_detail.text != details:
  province_detail.text = details

func show_horse_state(summoned: bool,mounted: bool,show_button: bool) -> void:
 var title: String="Attan in  [ Q ]" if mounted else ("Ata bin  [ Q ]" if summoned else "At çağır  [ Q ]")
 if horse_button.text!=title:horse_button.text=title
 horse_button.visible=show_button

func _label(text: String,size: int=18) -> Label:
 var label: Label=Label.new()
 label.text=text
 label.add_theme_font_size_override("font_size",size)
 label.add_theme_color_override("font_shadow_color",Color(0,0,0,.65))
 label.add_theme_constant_override("shadow_offset_y",2)
 return label

func _button(parent: Node,text: String,callback: Callable) -> Button:
 var button: Button=Button.new()
 button.text=text
 button.custom_minimum_size.y=44
 button.pressed.connect(callback)
 parent.add_child(button)
 return button

func _title_content(parent: Node) -> VBoxContainer:
 title_screen=Control.new()
 title_screen.name="TitleScreen"
 title_screen.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
 title_screen.clip_contents=true
 parent.add_child(title_screen)
 var backdrop:=ColorRect.new()
 backdrop.color=TITLE_SHADE
 backdrop.mouse_filter=Control.MOUSE_FILTER_IGNORE
 title_screen.add_child(backdrop)
 backdrop.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
 if ResourceLoader.exists(TITLE_ART):
  var landscape:=TextureRect.new()
  landscape.texture=load(TITLE_ART) as Texture2D
  landscape.expand_mode=TextureRect.EXPAND_IGNORE_SIZE
  landscape.mouse_filter=Control.MOUSE_FILTER_IGNORE
  title_screen.add_child(landscape)
  if landscape.texture!=null:
   title_screen.resized.connect(_fit_title_art.bind(landscape))
   _fit_title_art(landscape)
 var shade:=TextureRect.new()
 var fade:=Gradient.new()
 fade.offsets=PackedFloat32Array([0.0,.34,.67,1.0])
 fade.colors=PackedColorArray([Color(.02,.03,.035,.64),Color(.02,.03,.035,.44),Color(.02,.03,.035,.04),Color(.02,.03,.035,0)])
 var overlay:=GradientTexture2D.new()
 overlay.gradient=fade
 overlay.fill_to=Vector2(1,0)
 shade.texture=overlay
 shade.expand_mode=TextureRect.EXPAND_IGNORE_SIZE
 shade.mouse_filter=Control.MOUSE_FILTER_IGNORE
 title_screen.add_child(shade)
 shade.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
 var margin:=MarginContainer.new()
 margin.add_theme_constant_override("margin_left",96)
 margin.mouse_filter=Control.MOUSE_FILTER_IGNORE
 title_screen.add_child(margin)
 margin.set_anchors_and_offsets_preset(Control.PRESET_TOP_WIDE)
 margin.anchor_top=.35
 margin.anchor_bottom=.35
 var content:=VBoxContainer.new()
 content.add_theme_constant_override("separation",12)
 content.size_flags_horizontal=Control.SIZE_SHRINK_BEGIN
 margin.add_child(content)
 var brand: Label=_label("tikmng.com  /  KUZEY GEÇİDİ" if siege_edition() else "WEGA  /  81 İL",19)
 brand.add_theme_color_override("font_color",MENU_ACCENT)
 content.add_child(brand)
 var heading: Label=_label("Bölge Savaşı" if siege_edition() else "Sancak Diyarı",75)
 var face:=SystemFont.new()
 face.font_names=PackedStringArray(["Georgia","Times New Roman"])
 heading.add_theme_font_override("font",face)
 heading.add_theme_color_override("font_color",Color("fff3d8"))
 content.add_child(heading)
 return content

func _fit_title_art(landscape: TextureRect) -> void:
 var image_size: Vector2=landscape.texture.get_size()
 var viewport_size: Vector2=title_screen.size
 var cover: float=maxf(viewport_size.x/image_size.x,viewport_size.y/image_size.y)
 landscape.size=image_size*cover
 landscape.position=(viewport_size-landscape.size)*Vector2(.80,.43)

func _title_button(content: VBoxContainer,caption: String,callback: Callable,primary: bool=false) -> Button:
 var button: Button=_button(content,caption,callback)
 button.custom_minimum_size=Vector2(308,48)
 button.size_flags_horizontal=Control.SIZE_SHRINK_BEGIN
 button.alignment=HORIZONTAL_ALIGNMENT_LEFT
 var style:=StyleBoxFlat.new()
 style.bg_color=Color("d6ad6a") if primary else Color(.065,.11,.12,.94)
 style.border_color=Color("e4bf7f") if primary else Color("8b7756")
 style.set_border_width_all(1)
 style.set_corner_radius_all(4)
 style.content_margin_left=17
 style.content_margin_right=17
 button.add_theme_stylebox_override("normal",style)
 var hover: StyleBoxFlat=style.duplicate()
 hover.bg_color=Color("efc98a") if primary else Color("2a3939")
 button.add_theme_stylebox_override("hover",hover)
 button.add_theme_stylebox_override("pressed",hover)
 var focus: StyleBoxFlat=style.duplicate()
 focus.draw_center=false
 focus.border_color=Color("fff1c1")
 focus.set_border_width_all(2)
 button.add_theme_stylebox_override("focus",focus)
 var ink: Color=Color("1b1710") if primary else Color("f7efdd")
 for key: String in ["font_color","font_hover_color","font_pressed_color","font_focus_color"]:
  button.add_theme_color_override(key,ink)
 return button

func _build_title(root: Control) -> void:
 title_actions=_title_content(root)
 if siege_edition():
  title_play=_title_button(title_actions,"Kalelere dön",func()->void:split_play_requested.emit(),true)
 else:
  title_play=_title_button(title_actions,"Oyna",func()->void:
   title_screen.hide()
   play_requested.emit(),true)
  _title_button(title_actions,"Görüntü ve ses ayarları",_open_settings)
  _title_button(title_actions,"Yayına bağlan",_open_connection)
 _title_button(title_actions,"Çıkış",func()->void:get_tree().quit())
 preparation_label=_label("Birlikler ve arazi hazırlanıyor…",20)
 preparation_label.hide()
 title_actions.add_child(preparation_label)
 title_play.grab_focus()

func show_graphics_loading(loading: bool) -> void:
 preparation_label.visible=loading
 for control: Control in title_actions.get_children():
  if control is Button:control.visible=not loading
 if not loading and title_screen.visible:title_play.grab_focus()

func show_split_view(enabled: bool) -> void:
 split_view=enabled
 if enabled:
  menu.hide()
  result.hide()
  title_screen.hide()
  horse_button.hide()
  notice.hide()
 for element: Control in campaign_hud:element.visible=not enabled
 preparation_card.hide()

func _build_preparation_card(root: Control,base_style: StyleBoxFlat) -> void:
 preparation_card=PanelContainer.new()
 preparation_card.set_anchors_and_offsets_preset(Control.PRESET_CENTER_TOP)
 preparation_card.position=Vector2(-228,18)
 preparation_card.custom_minimum_size.x=456
 preparation_card.mouse_filter=Control.MOUSE_FILTER_IGNORE
 var backing: StyleBoxFlat=base_style.duplicate()
 backing.bg_color=Color(0.07,0.13,0.16,0.93)
 backing.border_color=Color("b08a51")
 backing.set_border_width(SIDE_TOP,3)
 preparation_card.add_theme_stylebox_override("panel",backing)
 var stack: VBoxContainer=VBoxContainer.new()
 stack.add_theme_constant_override("separation",6)
 preparation_heading=_label("SEFER HAZIRLIĞI",16)
 preparation_heading.horizontal_alignment=HORIZONTAL_ALIGNMENT_CENTER
 preparation_heading.add_theme_color_override("font_color",MENU_ACCENT)
 stack.add_child(preparation_heading)
 preparation_clock=_label("",32)
 preparation_clock.horizontal_alignment=HORIZONTAL_ALIGNMENT_CENTER
 stack.add_child(preparation_clock)
 stack.add_child(Brand.badge())
 preparation_rules=_label("",17)
 preparation_rules.horizontal_alignment=HORIZONTAL_ALIGNMENT_CENTER
 preparation_rules.autowrap_mode=TextServer.AUTOWRAP_WORD_SMART
 stack.add_child(preparation_rules)
 preparation_card.add_child(stack)
 root.add_child(preparation_card)
 preparation_card.hide()

func show_campaign_clock(status: String,preparing: bool,countdown: String) -> void:
 var show_center_card: bool=not split_view and (preparing or status.begins_with("SANCAKLAR İLERLİYOR"))
 preparation_card.visible=show_center_card
 phase_text.visible=not show_center_card and not split_view
 if preparing:
  preparation_heading.text="SEFER HAZIRLIĞI"
  if preparation_clock.text!=countdown:preparation_clock.text=countdown
 else:
  if phase_text.text!=status:phase_text.text=status
  if show_center_card:
   var lines: PackedStringArray=status.split("\n")
   preparation_heading.text=lines[0]
   if preparation_clock.text!=countdown:preparation_clock.text=countdown
   preparation_rules.text=lines[1] if lines.size()>1 else ""

func _open_settings() -> void:
 _open_menu(display_tab)

func _open_connection() -> void:
 _open_menu(0)
 if live_account.editable:live_account.grab_focus()

func _open_menu(tab: int) -> void:
 menu_tabs.current_tab=tab
 menu.move_to_front()
 menu.show()
 menu_close.grab_focus()

func _input(event: InputEvent) -> void:
 if split_view or menu==null or not menu.visible or not live_account.has_focus():return
 if event is InputEventKey and event.pressed and not event.echo and event.physical_keycode==KEY_ESCAPE:
  menu.hide()
  get_viewport().set_input_as_handled()

func _unhandled_key_input(event: InputEvent) -> void:
 if siege_edition() or split_view or menu==null or not event is InputEventKey or not event.pressed or event.echo:return
 if preparation_label!=null and preparation_label.visible:return
 match event.physical_keycode:
  KEY_ESCAPE:
   if menu.visible:menu.hide()
   else:_open_settings()
  KEY_B:
   if menu.visible:menu.hide()
   else:_open_menu(0)
  _:
   return
 get_viewport().set_input_as_handled()

func _build_menu(root: Control) -> void:
 menu=PanelContainer.new()
 menu.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
 menu.offset_left=100
 menu.offset_top=60
 menu.offset_right=-100
 menu.offset_bottom=-60
 var backing: StyleBoxFlat=root.theme.get_stylebox("panel","PanelContainer").duplicate()
 backing.bg_color=Color("111e25")
 backing.border_color=Color("ad874d")
 backing.set_border_width(SIDE_TOP,3)
 menu.add_theme_stylebox_override("panel",backing)
 menu.theme=_menu_theme(root.theme,backing)
 var layout: VBoxContainer=VBoxContainer.new()
 layout.add_theme_constant_override("separation",12)
 var header: HBoxContainer=HBoxContainer.new()
 var heading: Label=_label("Yayın ve Eylemler",26)
 var right:=Brand.header_actions(header,heading)
 _button(right,"Ana menü",func()->void:title_requested.emit())
 menu_close=_button(right,"Kapat · B",func()->void:menu.hide())
 menu.theme=WegaMenu.make_theme()
 layout.add_child(header)
 _build_live_controls(layout)
 var tabs: TabContainer=TabContainer.new()
 menu_tabs=tabs
 tabs.add_theme_font_size_override("font_size",17)
 tabs.size_flags_vertical=Control.SIZE_EXPAND_FILL
 layout.add_child(tabs)
 gifts=GiftPanel.new()
 var gift_tab: VBoxContainer=_tab(tabs,"Hediyeler")
 if not siege_edition():_button(gift_tab,"OBS hediye bağlantısını kopyala",func()->void:gift_link_requested.emit())
 gift_tab.add_child(gifts)
 var gift_tab_index: int=tabs.get_tab_count()-1
 var gift_scroll: ScrollContainer=tabs.get_tab_control(gift_tab_index) as ScrollContainer
 gift_scroll.follow_focus=true
 gifts.setup(settings.display_rules,_save_gift_settings)
 tabs.tab_changed.connect(func(index: int)->void:
  if index!=gift_tab_index:gifts.cancel_selection())
 _build_engagement_tab(tabs)
 var previews: VBoxContainer=_tab(tabs,"Eylem Denemesi")
 gifts.setup_test(previews,_province_picker(),func(kind: String,count: int,region_id: int)->void:
  test_requested.emit(kind,count,region_id))
 _build_battle_tab(tabs)
 _build_campaign_tab(tabs)
 _build_rules_tab(tabs)
 _build_participants_tab(tabs)
 _build_display_tab(tabs)
 display_tab=tabs.get_tab_count()-1
 menu_notice=_label("",16)
 menu_notice.hide()
 layout.add_child(menu_notice)
 menu.add_child(layout)
 root.add_child(menu)
 menu.hide()
 menu.visibility_changed.connect(func()->void:
  title_actions.visible=not menu.visible
  if menu.visible:
   Input.mouse_mode=Input.MOUSE_MODE_VISIBLE
  else:
   gifts.cancel_selection()
   menu_notice.hide()
   if title_screen.visible:title_play.grab_focus())

func _menu_theme(base: Theme,backing: StyleBoxFlat) -> Theme:
 var theme: Theme=base.duplicate()
 var panel: StyleBoxFlat=backing.duplicate()
 panel.bg_color=Color("182831")
 panel.border_color=Color("415963")
 panel.set_border_width_all(1)
 theme.set_stylebox("panel","TabContainer",panel)
 theme.set_stylebox("panel","PopupMenu",panel)
 var normal: StyleBoxFlat=panel.duplicate()
 normal.bg_color=Color("233640")
 var hover: StyleBoxFlat=normal.duplicate()
 hover.bg_color=Color("324d59")
 hover.border_color=Color("79939e")
 var selected: StyleBoxFlat=normal.duplicate()
 selected.bg_color=Color("39404a")
 selected.border_color=Color("b68e55")
 var focus: StyleBoxFlat=normal.duplicate()
 focus.draw_center=false
 focus.border_color=MENU_ACCENT
 for type: String in ["Button","OptionButton"]:
  theme.set_stylebox("normal",type,normal)
  theme.set_stylebox("hover",type,hover)
  theme.set_stylebox("pressed",type,selected)
  theme.set_stylebox("focus",type,focus)
 theme.set_stylebox("normal","LineEdit",normal)
 theme.set_stylebox("focus","LineEdit",focus)
 theme.set_stylebox("tab_unselected","TabContainer",normal)
 theme.set_stylebox("tab_hovered","TabContainer",hover)
 theme.set_stylebox("tab_selected","TabContainer",selected)
 theme.set_color("font_selected_color","TabContainer",MENU_ACCENT)
 theme.set_color("font_unselected_color","TabContainer",MENU_MUTED)
 theme.set_color("font_color","Label",Color("f3eee1"))
 return theme

func _build_live_controls(layout: VBoxContainer) -> void:
 var connection: HBoxContainer=HBoxContainer.new()
 connection.add_theme_constant_override("separation",10)
 layout.add_child(connection)
 var account_label: Label=_label("Yayın hesabı",17)
 connection.add_child(account_label)
 live_account=LineEdit.new()
 live_account.placeholder_text="@kullanici"
 live_account.size_flags_horizontal=Control.SIZE_EXPAND_FILL
 live_account.text=str(settings.get("live_account",""))
 connection.add_child(live_account)
 live_connect=_button(connection,"Bağlan",func()->void:connect_requested.emit(live_account.text))
 live_disconnect=_button(connection,"Bağlantıyı kes",func()->void:disconnect_requested.emit())
 live_disconnect.disabled=true
 live_account.text_submitted.connect(func(value: String)->void:
  if not live_connect.disabled:connect_requested.emit(value))
 status_text=_label("Yayına bağlı değil · çevrimdışı dünya açık",16)
 status_text.autowrap_mode=TextServer.AUTOWRAP_WORD_SMART
 layout.add_child(status_text)
 live_rules_text=_label("",16)
 live_rules_text.autowrap_mode=TextServer.AUTOWRAP_WORD_SMART
 live_rules_text.add_theme_color_override("font_color",MENU_MUTED)
 layout.add_child(live_rules_text)
 update_engagement_rules(settings)

func _build_engagement_tab(tabs: TabContainer) -> void:
 var engagement: VBoxContainer=_tab(tabs,"Beğeni ve Takip")
 _engagement_heading(engagement,"Plakayla katılım","İlk geçerli plaka yorumu seçilen ile asker kazandırır. Kaydedilen kurallar hazırlık kartında görünür.")
 _number(engagement,"İlk katılım ödülü (asker)","join_troops",0,ENGAGEMENT_LIMIT)
 _engagement_heading(engagement,"Beğeni","Kişisel beğeniler birikir. İzleyici her yeni eşikte seçtiği ile asker kazandırır. Ödülü kapatmak için 0 asker gir.")
 var likes: HBoxContainer=HBoxContainer.new()
 likes.add_theme_constant_override("separation",24)
 engagement.add_child(likes)
 _number(likes,"Kişisel beğeni eşiği","likes_threshold",1,ENGAGEMENT_LIMIT)
 _number(likes,"Beğeni ödülü (asker)","likes_troops",0,ENGAGEMENT_LIMIT)
 _engagement_heading(engagement,"Takip","Benzersiz yeni takipçiler, seçtikleri il için birlikte sayılır. Ödülü kapatmak için 0 asker gir.")
 var follows: HBoxContainer=HBoxContainer.new()
 follows.add_theme_constant_override("separation",24)
 engagement.add_child(follows)
 _number(follows,"İl başına yeni takipçi eşiği","follows_threshold",1,ENGAGEMENT_LIMIT)
 _number(follows,"Takip ödülü (asker)","follows_troops",0,ENGAGEMENT_LIMIT)
 var keys: Array[String]=[]
 keys.assign(ENGAGEMENT_DEFAULTS.keys())
 _button(engagement,"Katılım, beğeni ve takip ayarlarını kaydet",_save_fields.bind(keys))

func _engagement_heading(parent: VBoxContainer,title: String,message: String) -> void:
 var heading: Label=_label(title,20)
 heading.add_theme_color_override("font_color",MENU_ACCENT)
 parent.add_child(heading)
 var description: Label=_label(message,17)
 description.autowrap_mode=TextServer.AUTOWRAP_WORD_SMART
 description.add_theme_color_override("font_color",MENU_MUTED)
 parent.add_child(description)

func update_engagement_rules(values: Dictionary) -> void:
 var join_rule: String="Yoruma plakanı yaz (ör. 07)"
 if int(values.join_troops)>0:join_rule+=" · +%d asker"%int(values.join_troops)
 var rules: PackedStringArray=[join_rule]
 if int(values.likes_troops)>0:
  rules.append("Her %d kişisel beğeni · +%d asker"%[values.likes_threshold,values.likes_troops])
 if int(values.follows_troops)>0:
  rules.append("İl başına her %d yeni takipçi · +%d asker"%[values.follows_threshold,values.follows_troops])
 preparation_rules.text="\n".join(rules)
 live_rules_text.text="   |   ".join(rules)

func _build_battle_tab(tabs: TabContainer) -> void:
 var battle: VBoxContainer=_tab(tabs,"Savaş Kontrolü")
 var pickers: GridContainer=GridContainer.new()
 pickers.columns=2
 pickers.add_theme_constant_override("h_separation",14)
 pickers.add_theme_constant_override("v_separation",8)
 battle.add_child(pickers)
 pickers.add_child(_label("Kaynak il",17))
 pickers.add_child(_label("Hedef il",17))
 var source: OptionButton=_province_picker()
 var target: OptionButton=_province_picker(41)
 for picker: OptionButton in [source,target]:
  picker.size_flags_horizontal=Control.SIZE_EXPAND_FILL
  picker.custom_minimum_size.y=44
  pickers.add_child(picker)
 var actions: GridContainer=GridContainer.new()
 actions.columns=2
 actions.add_theme_constant_override("h_separation",12)
 actions.add_theme_constant_override("v_separation",8)
 battle.add_child(actions)
 var front_actions: Array[Button]=[]
 for entry: Array in [["Saldırı emri ver","order"],["Savaş denemesi","test"],["Cepheyi izle","watch"],["Denemeyi bitir","stop"]]:
  var button: Button=_button(actions,entry[0],_emit_battle_control.bind(entry[1],source,target))
  button.size_flags_horizontal=Control.SIZE_EXPAND_FILL
  if entry[1]!="stop":front_actions.append(button)
 var hint: Label=_label("Deneme için komşu iki il seç. Saldırı emri gerçek sefere uygulanır. Cepheyi izle seçeneği kamerayı o bölgeye götürür.",17)
 hint.add_theme_color_override("font_color",MENU_MUTED)
 hint.autowrap_mode=TextServer.AUTOWRAP_WORD_SMART
 battle.add_child(hint)
 battle_status=_label("",17)
 battle_status.add_theme_color_override("font_color",MENU_ACCENT)
 battle_status.autowrap_mode=TextServer.AUTOWRAP_WORD_SMART
 battle.add_child(battle_status)
 var update_selection: Callable=func(_index: int)->void:
  var valid: bool=source.selected>=0 and target.selected>=0 and source.get_selected_id()!=target.get_selected_id()
  for button: Button in front_actions:button.disabled=not valid
  show_battle_control_status("" if valid else "Cephe için iki farklı il seç.")
 source.item_selected.connect(update_selection)
 target.item_selected.connect(update_selection)
 update_selection.call(-1)

func _emit_battle_control(action: String,source: OptionButton,target: OptionButton) -> void:
 var source_id: int=source.get_selected_id() if source.selected>=0 else 0
 var target_id: int=target.get_selected_id() if target.selected>=0 else 0
 if action=="stop" or (source_id>0 and target_id>0 and source_id!=target_id):
  battle_control.emit(action,source_id,target_id)

func show_battle_control_status(message: String) -> void:
 battle_status.text=message
 battle_status.visible=not message.is_empty()

func _build_campaign_tab(tabs: TabContainer) -> void:
 var game: VBoxContainer=_tab(tabs,"Sefer")
 _number(game,"Hazırlık süresi (saniye)","preparation_seconds",0,3600)
 _number(game,"Savaş süresi (saniye, 0 = sınırsız)","battle_seconds",0,86400)
 _number(game,"Zafer hedefi (il, 0 = kapalı)","goal",0,81)
 var most_regions: CheckBox=CheckBox.new()
 most_regions.text="Hedefe ulaşılmadan süre dolarsa en çok ili alan sancak kazanır"
 most_regions.button_pressed=bool(settings.get("most_regions",true))
 fields.most_regions=most_regions
 game.add_child(most_regions)
 var auto_next: CheckBox=CheckBox.new()
 auto_next.text="Sonuçtan sonra otomatik yeni hazırlık"
 auto_next.button_pressed=bool(settings.get("auto_next",false))
 fields.auto_next=auto_next
 game.add_child(auto_next)
 _button(game,"Sefer ayarlarını kaydet",_save_fields.bind(CAMPAIGN_FIELDS))
 var hint: Label=_label("Hazırlık süresini geri sayım sırasında değiştirebilirsin. Süre dolunca savaş başlar.",16)
 hint.autowrap_mode=TextServer.AUTOWRAP_WORD_SMART
 game.add_child(hint)
 var actions: HBoxContainer=HBoxContainer.new()
 _button(actions,"Hazırlığı başlat",func()->void:round_requested.emit("prepare"))
 _button(actions,"Seferi başlat  [ P ]",func()->void:round_requested.emit("battle"))
 _button(actions,"Seferi sıfırla",func()->void:round_requested.emit("reset"))
 game.add_child(actions)

func _build_rules_tab(tabs: TabContainer) -> void:
 var rules: VBoxContainer=_tab(tabs,"Kurallar")
 for line: String in ["Katılım · İlk geçerli plaka, Beğeni ve Takip sekmesinde ayarlanan başlangıç askerini verir.",
  "Takviye · Beğeni eşiği kişiye, yeni takipçi eşiği ile göre hesaplanır. Hediye eylemi seçilmiş ile uygulanır.",
  "Birlikler · Plakanın üstündeki sayı bölgedeki asker ve araçların toplamıdır. İl kartı her türü ayrı gösterir.",
  "Karargâh · Hediye eyleminin ayarlanan miktarı kadar yükselir. Üç kademe saniyede 5, 10 ve 15 asker üretir.",
  "Zafer · Sefer sekmesindeki il hedefine ulaşan sancak kazanır. Hedefe ulaşılmadan süre dolduğunda aynı sekmedeki sonuç ayarı uygulanır."]:
  var rule: Label=_label(line,18)
  rule.autowrap_mode=TextServer.AUTOWRAP_WORD_SMART
  rules.add_child(rule)

func _build_participants_tab(tabs: TabContainer) -> void:
 var participants: VBoxContainer=_tab(tabs,"Katılımcılar")
 participants.add_child(_label("Plaka veya il adı yazarak katılma · kişiye bağlı son tercih",19))
 var username: LineEdit=LineEdit.new()
 username.placeholder_text="Kullanıcı adı"
 participants.add_child(username)
 region_picker=_province_picker()
 participants.add_child(region_picker)
 _button(participants,"Katılımcıyı ekle",func()->void:join_requested.emit(username.text,region_picker.get_selected_id()))
 participants.add_child(_label("Yayıncı için bağımsız asker dağıtımı",20))
 manual_picker=_province_picker()
 participants.add_child(manual_picker)
 amount=SpinBox.new()
 amount.min_value=1
 amount.max_value=1000000000
 amount.value=1000
 amount.step=250
 participants.add_child(amount)
 _button(participants,"Seçilen bölgeye asker ekle",func()->void:troops_requested.emit(manual_picker.get_selected_id(),int(amount.value)))

func _build_display_tab(tabs: TabContainer) -> void:
 var display: VBoxContainer=_tab(tabs,"Görüntü ve Ses")
 var graphics: OptionButton=OptionButton.new()
 for option: String in ["Akıcı","Dengeli","Yüksek"]:graphics.add_item(option)
 graphics.select(clampi(int(settings.get("graphics",2)),0,2))
 fields.graphics=graphics
 display.add_child(_label("Grafik kalitesi"))
 display.add_child(graphics)
 _number(display,"Kamera görüş açısı","fov",65,100)
 _effects_slider(display)
 var window_mode:=OptionButton.new()
 window_mode.add_item("Pencere")
 window_mode.add_item("Pencereli tam ekran")
 var fullscreen: bool=get_window().mode in [Window.MODE_FULLSCREEN,Window.MODE_EXCLUSIVE_FULLSCREEN]
 window_mode.select(clampi(int(settings.get("window_mode",int(fullscreen))),0,1))
 fields.window_mode=window_mode
 display.add_child(_label("Ekran modu"))
 display.add_child(window_mode)
 _button(display,"Görüntü ve sesi kaydet",func()->void:
  _save_fields(DISPLAY_FIELDS)
  _apply_window_mode())

func _apply_window_mode() -> void:
 if DisplayServer.get_name()=="headless":return
 var mode: Window.Mode=Window.MODE_FULLSCREEN if int(settings.get("window_mode",0))==1 else Window.MODE_WINDOWED
 # A windowed preference also allows the desktop's maximized state.
 if mode==Window.MODE_WINDOWED and get_window().mode==Window.MODE_MAXIMIZED:return
 if get_window().mode!=mode:get_window().mode=mode

func _tab(tabs: TabContainer,title: String) -> VBoxContainer:
 var scroll: ScrollContainer=ScrollContainer.new()
 scroll.name=title
 tabs.add_child(scroll)
 var box: VBoxContainer=VBoxContainer.new()
 box.size_flags_horizontal=Control.SIZE_EXPAND_FILL
 box.add_theme_constant_override("separation",14)
 scroll.add_child(box)
 return box

func _province_picker(preferred_id: int=16) -> OptionButton:
 var picker: OptionButton=OptionButton.new()
 for region: Dictionary in world.regions:picker.add_item("%02d · %s"%[int(region.id),region.name],int(region.id))
 picker.select(picker.get_item_index(preferred_id))
 return picker

func _number(parent: Node,title: String,key: String,minimum: float,maximum: float) -> void:
 var row: HBoxContainer=HBoxContainer.new()
 row.size_flags_horizontal=Control.SIZE_EXPAND_FILL
 var text: Label=_label(title)
 text.size_flags_horizontal=Control.SIZE_EXPAND_FILL
 row.add_child(text)
 var spin: SpinBox=SpinBox.new()
 spin.min_value=minimum
 spin.max_value=maximum
 spin.step=1
 spin.value=float(settings.get(key,minimum))
 spin.custom_minimum_size.x=160
 fields[key]=spin
 row.add_child(spin)
 parent.add_child(row)

func _effects_slider(parent: Node) -> void:
 var row:=HBoxContainer.new()
 var title: Label=_label("Ses efektleri")
 row.add_child(title)
 var slider:=HSlider.new()
 slider.min_value=0
 slider.max_value=100
 slider.step=1
 slider.value=float(settings.get("effects",68))
 slider.custom_minimum_size=Vector2(220,32)
 slider.size_flags_horizontal=Control.SIZE_EXPAND_FILL
 row.add_child(slider)
 var value: Label=_label("%%%d"%int(slider.value))
 value.custom_minimum_size.x=54
 row.add_child(value)
 slider.value_changed.connect(func(percent: float)->void:
  value.text="%%%d"%int(percent)
  RealmBattleAudio.set_level(percent))
 fields.effects=slider
 parent.add_child(row)

func _save_gift_settings() -> void:
 var rules: Variant=gifts.collect()
 if rules==null:return
 settings.display_rules=rules
 settings_saved.emit(settings.duplicate(true))

func _save_fields(keys: Array[String]) -> void:
 for key: String in keys:
  var field: Control=fields[key]
  if field is CheckBox:settings[key]=field.button_pressed
  elif field is OptionButton:settings[key]=field.selected
  elif field is SpinBox:
   field.apply()
   settings[key]=int(field.value)
  elif field is Range:
   settings[key]=field.value
 settings_saved.emit(settings.duplicate(true))

func toast(message: String) -> void:
 notice.text=message
 notice_seconds=4
 if menu.visible:
  menu_notice.text=message
  menu_notice.show()

func show_live_status(value: Dictionary) -> void:
 var state: String=str(value.get("status","disconnected"))
 var active: bool=state in ["connecting","connected","reconnecting","retrying","waiting"] or int(value.get("nextRetryAt",0))>0
 live_connect.disabled=active
 live_disconnect.disabled=state=="disconnected" and not active
 live_account.editable=not active
 status_text.text=str(value.get("message",state))
 status_text.modulate=Color("9ed5aa") if state=="connected" else (Color("ffd39a") if active else Color("f0dfcc"))

func _process(delta: float) -> void:
 if notice==null:return
 notice_seconds=maxf(0,notice_seconds-delta)
 notice.visible=notice_seconds>0
 if notice_seconds==0 and menu_notice.visible:menu_notice.hide()

func show_result(text: String,tint: Color=Color("ffda8c"),title: String="",count: int=-1) -> void:
 result_title.text=title
 result_title.visible=not title.is_empty()
 result_title.add_theme_color_override("font_color",tint)
 result_count.text="%d il"%count
 result_count.visible=count>=0
 result_count.add_theme_color_override("font_color",tint)
 result_style.border_color=tint
 result_text.text=text
 result_text.visible=not text.is_empty()
 result.show()
 Input.mouse_mode=Input.MOUSE_MODE_VISIBLE
