class_name RealmSplitInterface
extends Control

signal start_requested
signal reset_requested
signal close_mode_requested
signal configuration_saved(value: Dictionary)
signal presentation_changed(key: String, value: int)
signal connect_requested(account: String)
signal disconnect_requested
signal manual_troops_requested(red: int, blue: int)
signal test_start_requested(red: int, blue: int)
signal test_troops_requested(red: int, blue: int)
signal test_stop_requested
signal action_trial_requested(side: int, amount: int, kind: String, gift_id: String)
signal gift_reset_requested

const BattleNotice = preload("res://scripts/siege_victory.gd")
const Brand=preload("res://scripts/wega_brand.gd")
const Menu=preload("res://scripts/b_menu_style.gd")
const SIEGE_WORDMARK:=["tik","mng",".com"]
const SIEGE_COLORS:=[Color("8ce7d2"),Color.WHITE,Color("ff8188")]
const WAITING_TEXT:="Yayın bağlantısı bekleniyor"
const WEST:=BattleNotice.WEST
const WEST_FILL:=Color("21bb70")
const EAST:=BattleNotice.EAST
const EAST_FILL:=Color("ec414e")
var gift_ids:Array[String]=[]
var gift_choices:Array[Button]=[]
var gift_catalog:Dictionary={}
var gift_grid:GridContainer
var gift_search:LineEdit
var gift_page:VBoxContainer
var tabs:TabContainer
var choice_index:=-1
var selected_gifts:Array[String]=[]
var gift_rate:Label
var direct_gifts:=false
var gift_rows:Array=[[],[]]
var gift_lists:Array[VBoxContainer]=[]
var add_actions:Array[Button]=[]
var choice_row:=0
var gift_archive:=ZIPReader.new()
var gift_textures:Dictionary={}
var gift_ready:=false
const GOLD:=Color("ffdb93")

var panel: PanelContainer
var account: LineEdit
var status: Label
var _connection_message:="Çevrimdışı"
var _disconnected:=true
var team_cards: Array[Dictionary]=[]
var gift_counts: Array[Label]=[]
var gift_milestones: Array[ProgressBar]=[]
var red_input: SpinBox
var blue_input: SpinBox
var trial_start: Button
var trial_stop: Button
var trial_reinforcements: HBoxContainer
var trial_add_red: Button
var trial_add_blue: Button
var manual_add: Button
var panel_start: Button
const SiegeSummary=preload("res://scripts/siege_summary.gd")
var summary:SiegeSummary
var reset_confirm:ConfirmationDialog
var panel_reset: Button
var test_badge: Label
var test_active: bool=false
var viewport_links: Dictionary={}
var options: Dictionary={}
var social_targets:Dictionary={}
var visual_options: Dictionary={}
var graphics_option: OptionButton
var hud_container: VBoxContainer
var connect_button: Button
var disconnect_button: Button
var feedback: Label
var guide: Label
var score_line: Label
var field_actions: HBoxContainer
var flying_camera:=false
var focus_lost:=false
var phase_name:=""
var close_button: Button
var boundary_card: PanelContainer
var boundary_title: Label
var boundary_detail: Label
var result_card: PanelContainer
var result_title: Label
var result_detail: Label
var result_notice: BattleNotice
var result_impact: AudioStreamPlayer
var result_winner := 0
const TroopToast=preload("res://scripts/troop_toast.gd")
const SUPPORT_LIMIT:=5
var _lanes:Array=[[],[]]
var _pulse:Array[float]=[0.,0.]
var _idle_cards:Array=[[],[]]
var _support_font:FontVariation
var _support_mask:ShaderMaterial
var support_stack: VBoxContainer
var support_cards: Array[PanelContainer]=[]
var support_textures: Dictionary={}

func setup(user: String, config: Dictionary, _width: float) -> void:
 name="SplitInterface"
 direct_gifts=bool(config.get("siege_progression",false))
 mouse_filter=Control.MOUSE_FILTER_IGNORE
 set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
 hud_container=VBoxContainer.new()
 hud_container.mouse_filter=Control.MOUSE_FILTER_IGNORE
 add_child(hud_container)
 hud_container.set_anchors_and_offsets_preset(Control.PRESET_CENTER_TOP)
 hud_container.offset_left=-368
 hud_container.offset_right=368
 hud_container.offset_top=35 if direct_gifts else 22
 gift_ready=gift_archive.open("res://data/gift-icons.zip")==OK
 for gift:Dictionary in JSON.parse_string(FileAccess.get_file_as_string("res://data/gift-catalog.json")):
  gift_catalog[str(gift.id)]=gift
 var teams:=HBoxContainer.new()
 teams.mouse_filter=Control.MOUSE_FILTER_IGNORE
 teams.add_theme_constant_override("separation",5)
 hud_container.add_child(teams)
 team_cards.append(_team_card(teams,"YEŞİL",WEST))
 var brand:=Brand.badge()
 brand.custom_minimum_size.x=150
 brand.size_flags_vertical=Control.SIZE_FILL
 _style_wordmark(brand)
 teams.add_child(brand)
 team_cards.append(_team_card(teams,"KIRMIZI",EAST,true))
 field_actions=HBoxContainer.new()
 field_actions.visible=not direct_gifts
 field_actions.mouse_filter=Control.MOUSE_FILTER_IGNORE
 add_child(field_actions)
 field_actions.set_anchors_and_offsets_preset(Control.PRESET_CENTER_BOTTOM)
 field_actions.offset_left=-535
 field_actions.offset_right=535
 field_actions.offset_top=-37
 field_actions.offset_bottom=-6
 field_actions.alignment=BoxContainer.ALIGNMENT_CENTER
 field_actions.add_theme_constant_override("separation",12)
 test_badge=_label("DENEME",15,GOLD)
 test_badge.add_theme_constant_override("outline_size",5)
 test_badge.hide()
 field_actions.add_child(test_badge)
 guide=_label("",16,Color("f7ead2"))
 guide.add_theme_constant_override("outline_size",5)
 guide.add_theme_color_override("font_outline_color",Color("0a121ce6"))
 guide.mouse_filter=Control.MOUSE_FILTER_IGNORE
 field_actions.add_child(guide)
 _build_boundary_card()
 _build_result_card()
 _build_support_stack()
 _build_panel(user,config)
 set_gift_icons(config)
 panel.visibility_changed.connect(func()->void:
  hud_container.visible=not panel.visible
  field_actions.visible=not direct_gifts and not panel.visible
  if direct_gifts:
   for card:TroopToast in support_cards:card.visible=not panel.visible
  if panel.visible:
   result_card.hide()
   boundary_card.hide())
 hide()

func _style_wordmark(badge:PanelContainer,in_header:=false)->void:
 var row:=badge.get_child(0)
 for segment:Label in row.get_children():
  if not in_header:segment.add_theme_font_size_override("font_size",16)
  if direct_gifts:
   var index:=segment.get_index()
   segment.text=SIEGE_WORDMARK[index]
   segment.add_theme_color_override("font_color",SIEGE_COLORS[index])

func _build_boundary_card() -> void:
 boundary_card=PanelContainer.new()
 boundary_card.mouse_filter=Control.MOUSE_FILTER_IGNORE
 add_child(boundary_card)
 boundary_card.set_anchors_and_offsets_preset(Control.PRESET_CENTER_BOTTOM)
 boundary_card.offset_left=-174
 boundary_card.offset_right=174
 boundary_card.offset_top=-130
 boundary_card.offset_bottom=-54
 var labels:=VBoxContainer.new()
 labels.mouse_filter=Control.MOUSE_FILTER_IGNORE
 boundary_card.add_child(labels)
 boundary_title=_label("",25,GOLD)
 boundary_title.horizontal_alignment=HORIZONTAL_ALIGNMENT_CENTER
 labels.add_child(boundary_title)
 boundary_detail=_label("",14)
 boundary_detail.horizontal_alignment=HORIZONTAL_ALIGNMENT_CENTER
 labels.add_child(boundary_detail)
 boundary_card.hide()

func _build_result_card() -> void:
 result_card=PanelContainer.new()
 result_card.mouse_filter=Control.MOUSE_FILTER_IGNORE
 result_card.add_theme_stylebox_override("panel",StyleBoxEmpty.new())
 add_child(result_card)
 result_card.set_anchors_and_offsets_preset(Control.PRESET_CENTER_TOP)
 result_card.offset_left=-BattleNotice.BANNER_SIZE.x*.5
 result_card.offset_right=BattleNotice.BANNER_SIZE.x*.5
 result_card.offset_top=124 if direct_gifts else 92
 result_card.offset_bottom=result_card.offset_top+BattleNotice.BANNER_SIZE.y
 result_notice = BattleNotice.new()
 result_notice.wait_enter=direct_gifts
 result_card.add_child(result_notice)
 result_title=result_notice.title
 result_detail=result_notice.detail
 result_impact = AudioStreamPlayer.new()
 result_impact.bus = RealmBattleAudio.SPLIT_DIRECT_BUS
 result_impact.stream = preload("res://assets/audio/banner-impact.wav")
 result_impact.volume_db = -3.0
 add_child(result_impact)
 result_notice.impact.connect(func(_winner:int, _loser:int)->void: result_impact.play())
 result_card.hide()

func _build_support_stack() -> void:
 set_process(false)
 if direct_gifts:
  _support_font=FontVariation.new()
  _support_font.base_font=ThemeDB.fallback_font
  _support_font.variation_embolden=.60
  _support_mask=ShaderMaterial.new()
  _support_mask.shader=TroopToast.MASK
  return
 support_stack=VBoxContainer.new()
 support_stack.mouse_filter=Control.MOUSE_FILTER_IGNORE
 add_child(support_stack)
 support_stack.set_anchors_and_offsets_preset(Control.PRESET_CENTER_RIGHT)
 support_stack.offset_left=-218
 support_stack.offset_right=-12
 support_stack.offset_top=-102
 support_stack.grow_vertical=Control.GROW_DIRECTION_END
 support_stack.add_theme_constant_override("separation",4)


func _retire_support(lane:int)->void:
 var card:TroopToast=_lanes[lane].pop_front()
 support_cards.erase(card)
 card.hide()
 card.replace_picture(null)
 _idle_cards[lane].append(card)

func clear_support()->void:
 if not direct_gifts:return
 for lane:int in 2:
  while not _lanes[lane].is_empty():_retire_support(lane)
  _pulse[lane]=0.
  team_cards[lane].troops.self_modulate=Color.WHITE
 set_process(false)

func _process(delta:float)->void:
 for lane:int in 2:
  var cards:Array=_lanes[lane]
  var entry:Dictionary=team_cards[lane]
  var troops:Label=entry.troops
  _pulse[lane]=maxf(.0,_pulse[lane]-delta*4.5)
  while not cards.is_empty() and cards[0].age+delta>=TroopToast.LIFE:
   _retire_support(lane)
   _pulse[lane]=1.
  var flash:=_pulse[lane]
  troops.self_modulate=Color(1.+flash*2.,1.+flash*1.45,1.+flash*1.65)
  if cards.is_empty():continue
  var bar:Rect2=entry.bar.get_global_rect()
  bar.position-=global_position
  var target:=troops.get_global_rect().get_center()-global_position
  if panel.visible and summary!=null:
   var bounds:=summary.get_global_rect()
   bar=Rect2(bounds.position-global_position,Vector2((bounds.size.x-144.)*.5,bounds.size.y))
   if lane==1:bar.position.x+=bar.size.x+144.
   target=bar.get_center()
  for i:int in cards.size():
   cards[i].rise(delta,bar,target,i)
 if support_cards.is_empty() and _pulse[0]<=.0 and _pulse[1]<=.0:set_process(false)

func show_gift_credit(lane:int,amount:int,gift_id:String)->void:
 if not direct_gifts or lane not in [0,1] or amount<=0:return
 var caption:String=gift_catalog.get(gift_id,{}).get("name","Hediye")
 var texture:=_icon(gift_id) if gift_catalog.has(gift_id) else null
 _show_reinforcement(lane,amount,"",caption,texture)

func _show_reinforcement(lane:int,amount:int,username:String,caption:String,texture:Texture2D)->void:
 if _lanes[lane].size()>=SUPPORT_LIMIT:_retire_support(lane)
 var card:TroopToast
 if _idle_cards[lane].is_empty():
  card=TroopToast.new()
  add_child(card)
  card.build(lane==1,WEST if lane==0 else EAST,_support_font,_support_mask)
 else:
  card=_idle_cards[lane].pop_back()
 _lanes[lane].append(card)
 support_cards.append(card)
 card.present(username,caption,_count(amount),texture)
 if panel.visible:card.hide()
 set_process(true)

func show_support(side: int, amount: int, sender: Dictionary) -> void:
 if side not in [1,2] or amount<=0:return
 if direct_gifts:
  var key:=str(sender.get("username","")).strip_edges().trim_prefix("@").to_lower()
  _show_reinforcement(side-1,amount,key,str(sender.get("nickname",key)),support_textures.get(key))
  return
 var username: String=str(sender.get("username",""))
 if username.is_empty():return
 if support_cards.size()>=5:
  var oldest: PanelContainer=support_cards.pop_front()
  support_stack.remove_child(oldest)
  oldest.queue_free()
 var tint: Color=WEST if side==1 else EAST
 var card:=PanelContainer.new()
 card.mouse_filter=Control.MOUSE_FILTER_IGNORE
 card.add_theme_stylebox_override("panel",_style(Color("101923eb"),tint,7,4))
 card.set_meta("username",username)
 support_stack.add_child(card)
 support_cards.append(card)
 var line:=HBoxContainer.new()
 line.mouse_filter=Control.MOUSE_FILTER_IGNORE
 card.add_child(line)
 var tile:=PanelContainer.new()
 tile.mouse_filter=Control.MOUSE_FILTER_IGNORE
 tile.custom_minimum_size=Vector2(32,32)
 tile.add_theme_stylebox_override("panel",_style(Color("283544"),tint,0,0))
 line.add_child(tile)
 var nickname: String=str(sender.get("nickname",username)).strip_edges().left(48)
 if nickname.is_empty():nickname=username
 var initial:=_label(nickname.left(1).to_upper(),15,tint)
 initial.horizontal_alignment=HORIZONTAL_ALIGNMENT_CENTER
 tile.add_child(initial)
 var portrait:=TextureRect.new()
 portrait.mouse_filter=Control.MOUSE_FILTER_IGNORE
 portrait.expand_mode=TextureRect.EXPAND_IGNORE_SIZE
 portrait.stretch_mode=TextureRect.STRETCH_KEEP_ASPECT_COVERED
 portrait.texture=support_textures.get(username)
 tile.add_child(portrait)
 card.set_meta("portrait",portrait)
 var copy:=VBoxContainer.new()
 copy.mouse_filter=Control.MOUSE_FILTER_IGNORE
 copy.size_flags_horizontal=Control.SIZE_EXPAND_FILL
 copy.add_theme_constant_override("separation",0)
 line.add_child(copy)
 var name_text:=_label(nickname,11)
 name_text.text_overrun_behavior=TextServer.OVERRUN_TRIM_ELLIPSIS
 copy.add_child(name_text)
 var amount_text:=_label(("+%s asker" if direct_gifts else "+%s destek")%_count(amount),14,tint)
 amount_text.text_overrun_behavior=TextServer.OVERRUN_TRIM_ELLIPSIS
 copy.add_child(amount_text)
 get_tree().create_timer(2.8).timeout.connect(func()->void:
  if is_instance_valid(card) and not card.is_queued_for_deletion():
   support_cards.erase(card)
   card.queue_free())


func update_support_portrait(data: Dictionary) -> void:
 var username:=str(data.get("username","")).strip_edges().trim_prefix("@").to_lower()
 var texture: Variant=data.get("texture")
 if username.is_empty() or not texture is Texture2D:return
 support_textures.erase(username)
 support_textures[username]=texture
 if support_textures.size()>56:support_textures.erase(support_textures.keys()[0])
 for card: PanelContainer in support_cards:
  if card.get_meta("username")==username:
   if card is TroopToast:card.replace_picture(texture)
   else:
    var portrait: TextureRect=card.get_meta("portrait")
    portrait.texture=texture

func _icon(id:String)->Texture2D:
 if not gift_ready:return null
 if not gift_textures.has(id):
  var image:=Image.new()
  if image.load_png_from_buffer(gift_archive.read_file(id+".png"))!=OK:return null
  image.resize(48,48,Image.INTERPOLATE_LANCZOS)
  if gift_textures.size()>96:gift_textures.clear()
  gift_textures[id]=ImageTexture.create_from_image(image)
 return gift_textures[id]

func set_gift_icons(config:Dictionary)->void:
 gift_ids=[str(config.get("west_gift_id","5655")),str(config.get("east_gift_id","5269"))]
 selected_gifts.assign(gift_ids)
 if direct_gifts:
  gift_rows=RealmSplitWar.validated_rows(config.get("gift_rows"))
  if gift_rows.is_empty():gift_rows=RealmSplitWar.primary_rows(gift_ids,config)
  for side:int in 2:_draw_gifts(side)
  return
 for i:int in 2:
  _refresh_selection(i)
 if not direct_gifts:gift_rate.text="Her 100 hediyede +%s asker"%_count(int(config.get("gift_troops",100)))

func _refresh_selection(i:int)->void:
 var id:=selected_gifts[i]
 gift_choices[i].icon=_icon(id)
 gift_choices[i].text=gift_catalog.get(id,{}).get("name","Hediye seç")

func _team_card(parent: HBoxContainer,title: String,tint: Color,mirror: bool=false) -> Dictionary:
 var card:=PanelContainer.new()
 card.mouse_filter=Control.MOUSE_FILTER_IGNORE
 card.size_flags_horizontal=Control.SIZE_EXPAND_FILL
 var backing:=_style(Color("101727f5"),tint.darkened(.46),7,3)
 backing.shadow_color=Color("05091966")
 backing.shadow_size=3
 card.add_theme_stylebox_override("panel",backing)
 parent.add_child(card)
 var row:=HBoxContainer.new()
 row.mouse_filter=Control.MOUSE_FILTER_IGNORE
 row.add_theme_constant_override("separation",6)
 card.add_child(row)
 var crest:=BattleNotice.TeamCrest.new(mirror)
 var life:=VBoxContainer.new()
 life.mouse_filter=Control.MOUSE_FILTER_IGNORE
 life.size_flags_horizontal=Control.SIZE_EXPAND_FILL
 life.add_theme_constant_override("separation",1)
 row.add_child(life if mirror else crest)
 row.add_child(crest if mirror else life)
 var face:=FontVariation.new()
 face.base_font=ThemeDB.fallback_font
 face.variation_embolden=.45
 var headline:=HBoxContainer.new()
 headline.mouse_filter=Control.MOUSE_FILTER_IGNORE
 headline.add_theme_constant_override("separation",7)
 life.add_child(headline)
 var troops:=_label("",19,tint)
 troops.size_flags_horizontal=Control.SIZE_EXPAND_FILL
 troops.mouse_filter=Control.MOUSE_FILTER_IGNORE
 troops.horizontal_alignment=HORIZONTAL_ALIGNMENT_CENTER
 troops.vertical_alignment=VERTICAL_ALIGNMENT_CENTER
 troops.add_theme_font_override("font",face)
 troops.custom_minimum_size.y=25
 # The two wings must keep equal minimum widths even for asymmetric armies.
 troops.clip_text=true
 headline.add_child(troops)
 var prompt:=_label("2 yaz" if mirror else "1 yaz",16,Color("0d1425"))
 prompt.mouse_filter=Control.MOUSE_FILTER_IGNORE
 prompt.add_theme_font_override("font",face)
 prompt.horizontal_alignment=HORIZONTAL_ALIGNMENT_CENTER
 prompt.vertical_alignment=VERTICAL_ALIGNMENT_CENTER
 var tag:=_style(tint,tint,9,0)
 tag.set_corner_radius_all(5)
 prompt.add_theme_stylebox_override("normal",tag)
 prompt.size_flags_vertical=Control.SIZE_SHRINK_CENTER
 headline.add_child(prompt)
 if direct_gifts and mirror:headline.move_child(prompt,0)
 var fill:=_style(Color("be2d46") if mirror else Color("098554"),tint,0,0)
 fill.set_corner_radius_all(4)
 fill.set_border_width_all(0)
 fill.border_width_top=2
 var track:=_style(Color("262d41"),Color("475068"),0,0)
 track.set_corner_radius_all(4)
 var bar:=ProgressBar.new()
 bar.mouse_filter=Control.MOUSE_FILTER_IGNORE
 bar.show_percentage=false
 bar.custom_minimum_size.y=23
 bar.add_theme_stylebox_override("background",track)
 bar.add_theme_stylebox_override("fill",fill)
 bar.max_value=RealmSplitWar.SIEGE_DEFAULT_HP if direct_gifts else RealmSplitWar.CASTLE_MAX_HP
 if mirror:bar.fill_mode=ProgressBar.FILL_END_TO_BEGIN
 life.add_child(bar)
 var hp:=_label("",16,Color.WHITE)
 hp.mouse_filter=Control.MOUSE_FILTER_IGNORE
 hp.add_theme_font_override("font",face)
 hp.horizontal_alignment=HORIZONTAL_ALIGNMENT_CENTER
 hp.vertical_alignment=VERTICAL_ALIGNMENT_CENTER
 hp.add_theme_color_override("font_outline_color",Color("091020e6"))
 hp.add_theme_constant_override("outline_size",4)
 bar.add_child(hp)
 hp.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
 # Keep the two health bars the same width regardless of the score.
 var victories:=HBoxContainer.new()
 victories.mouse_filter=Control.MOUSE_FILTER_IGNORE
 victories.add_theme_constant_override("separation",4)
 bar.add_child(victories)
 victories.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_LEFT if mirror else Control.PRESET_BOTTOM_RIGHT)
 victories.grow_horizontal=Control.GROW_DIRECTION_END if mirror else Control.GROW_DIRECTION_BEGIN
 victories.alignment=BoxContainer.ALIGNMENT_BEGIN if mirror else BoxContainer.ALIGNMENT_END
 victories.offset_top=5
 victories.visible=direct_gifts
 var earned:=_label("+1 Zafer",14,Color("181a26"))
 var badge:=_style(GOLD,GOLD.lightened(.25),7,1)
 badge.set_corner_radius_all(6)
 earned.add_theme_stylebox_override("normal",badge)
 earned.add_theme_font_override("font",face)
 earned.mouse_filter=Control.MOUSE_FILTER_IGNORE
 victories.add_child(earned)
 earned.hide()
 var wins:=_label("",14,Color("f7f8ff"))
 var slate:=_style(Color("101727ef"),tint.darkened(.35),9,1)
 slate.set_corner_radius_all(6)
 wins.add_theme_stylebox_override("normal",slate)
 wins.mouse_filter=Control.MOUSE_FILTER_IGNORE
 wins.add_theme_font_override("font",face)
 victories.add_child(wins)
 if mirror:victories.move_child(wins,0)
 return {"title":title,"troops":troops,"prompt":prompt,"card":card,"hp":hp,"bar":bar,"wins":wins,"earned":earned}

func _draw_gifts(side:int)->void:
 var list:=gift_lists[side]
 for old:Node in list.get_children():
  list.remove_child(old)
  old.queue_free()
 var tone:=WEST if side==0 else EAST
 selected_gifts[side]=gift_rows[side][0].id
 for j:int in gift_rows[side].size():
  var rule:Dictionary=gift_rows[side][j]
  var row:=HBoxContainer.new()
  list.add_child(row)
  row.add_theme_constant_override("separation",7)
  var caption:String=gift_catalog.get(rule.id,{}).get("name","Hediye seç")
  var pick:=_button(row,caption,_choose_gift.bind(side,j))
  pick.icon=_icon(rule.id)
  pick.clip_text=true
  pick.expand_icon=true
  pick.tooltip_text=caption
  pick.size_flags_horizontal=Control.SIZE_EXPAND_FILL
  pick.custom_minimum_size.y=42
  pick.add_theme_stylebox_override("normal",Menu.box(Menu.ROW,tone.darkened(.55),9,9,4))
  var amount:=SpinBox.new()
  amount.min_value=1
  amount.max_value=100000
  amount.value=rule.amount
  amount.custom_minimum_size.x=114
  amount.alignment=HORIZONTAL_ALIGNMENT_CENTER
  amount.value_changed.connect(func(v:float)->void:rule.amount=int(v))
  row.add_child(amount)
  _trial_button(row,_request_action_trial.bind(side,amount,"gift",rule.id))
  var rm:=_button(row,"×",_remove_gift.bind(side,j),true)
  rm.add_theme_font_size_override("font_size",21)
  rm.custom_minimum_size.x=35
  rm.disabled=gift_rows[side].size()==1
  rm.tooltip_text="Her takımda bir hediye kalmalı" if rm.disabled else "Eylemi kaldır"
 var full:bool=gift_rows[side].size()>=RealmSplitWar.MAX_TEAM_GIFTS
 add_actions[side].disabled=full
 add_actions[side].text="4 hediye seçildi" if full else "+ Eylem ekle"


func _apply_amounts(side:int)->void:
 for child:Node in gift_lists[side].get_children():
  var amount:=child.get_child(1) as SpinBox
  if amount.get_line_edit().has_focus():amount.apply()
  gift_rows[side][child.get_index()].amount=int(amount.value)


func _remove_gift(side:int,index:int)->void:
 if gift_rows[side].size()<2:return
 _apply_amounts(side)
 gift_rows[side].remove_at(index)
 _draw_gifts(side)


func _taken(id:String)->bool:
 if not direct_gifts:return selected_gifts[1-choice_index]==id
 for side:int in 2:
  for index:int in gift_rows[side].size():
   if side==choice_index and index==choice_row:continue
   if gift_rows[side][index].id==id:return true
 return false


func _choose_gift(index:int,row:=0)->void:
 if direct_gifts:
  if row<0 and gift_rows[index].size()>=RealmSplitWar.MAX_TEAM_GIFTS:return
  _apply_amounts(index)
  feedback.text="Yeşil kale için hediye seç" if index==0 else "Kırmızı kale için hediye seç"
 choice_index=index
 choice_row=row
 gift_search.clear()
 tabs.hide()
 gift_page.show()
 _search("")
 gift_search.grab_focus()

func _search(value:String)->void:
 for item:Node in gift_grid.get_children():
  gift_grid.remove_child(item)
  item.queue_free()
 var query:=value.strip_edges().to_lower().replace("i̇","i")
 var shown:=0
 for id:String in gift_catalog:
  var info:Dictionary=gift_catalog[id]
  if not query.is_empty() and not str(info.name).to_lower().replace("i̇","i").contains(query) and id!=query:continue
  var item:=_button(gift_grid,"%s  ·  %s"%[info.name,info.coins],_select_gift.bind(id))
  item.icon=_icon(id)
  item.clip_text=true
  item.expand_icon=true
  item.custom_minimum_size.y=52
  item.size_flags_horizontal=Control.SIZE_EXPAND_FILL
  item.disabled=_taken(id)
  if item.disabled:item.tooltip_text="Bu hediye seçili"
  shown+=1
  if shown==36:break
 if shown==0:gift_grid.add_child(_label("Hediye bulunamadı.",16))

func _select_gift(id:String)->void:
 if choice_index<0 or _taken(id):return
 if direct_gifts:
  if choice_row==-1:gift_rows[choice_index].append({"id":id,"amount":1})
  else:gift_rows[choice_index][choice_row].id=id
  _draw_gifts(choice_index)
  _cancel_choice()
  return
 selected_gifts[choice_index]=id
 _refresh_selection(choice_index)
 _cancel_choice()

func _cancel_choice()->void:
 tabs.show()
 gift_page.hide()
 choice_index=-1
 feedback.text=""

func _tab(title:String)->VBoxContainer:
 var container:=ScrollContainer.new()
 container.name=title
 container.horizontal_scroll_mode=ScrollContainer.SCROLL_MODE_DISABLED
 container.follow_focus=true
 tabs.add_child(container)
 var page:=VBoxContainer.new()
 page.size_flags_horizontal=Control.SIZE_EXPAND_FILL
 page.add_theme_constant_override("separation",12)
 container.add_child(page)
 return page

func _troop_field(parent: HBoxContainer,caption: String,tint: Color,initial: int) -> SpinBox:
 var field:=VBoxContainer.new()
 field.size_flags_horizontal=Control.SIZE_EXPAND_FILL
 parent.add_child(field)
 field.add_child(_label(caption,15,tint))
 var count:=SpinBox.new()
 count.min_value=0
 count.max_value=100000000
 count.step=1
 count.value=initial
 count.custom_minimum_size.y=34
 field.add_child(count)
 return count

func _troop_values() -> Array[int]:
 red_input.apply()
 blue_input.apply()
 return [int(red_input.value),int(blue_input.value)]

func _manual_add() -> void:
 if manual_add.disabled:return
 var values:=_troop_values()
 manual_troops_requested.emit(values[0],values[1])

func _trial_start() -> void:
 var values:=_troop_values()
 test_start_requested.emit(values[0],values[1])

func _trial_add(red_side: bool) -> void:
 if not test_active:return
 var button: Button=trial_add_red if red_side else trial_add_blue
 if button.disabled:return
 var field: SpinBox=red_input if red_side else blue_input
 field.apply()
 var count: int=int(field.value)
 test_troops_requested.emit(count if red_side else 0,0 if red_side else count)

func set_test_mode(enabled: bool) -> void:
 if enabled!=test_active:clear_support()
 test_active=enabled
 test_badge.visible=enabled
 trial_stop.visible=enabled
 trial_reinforcements.visible=enabled
 trial_add_red.disabled=not enabled
 trial_add_blue.disabled=not enabled
 _refresh_battle_actions()

func _waiting_for_live()->bool:
 return direct_gifts and not test_active and phase_name in ["","ready"]

func _refresh_battle_actions()->void:
 var waiting:=_waiting_for_live()
 manual_add.disabled=waiting or test_active or phase_name=="result"
 panel_start.disabled=direct_gifts or test_active or phase_name!="ready"
 panel_reset.disabled=waiting or (test_active and not direct_gifts)
 status.text=WAITING_TEXT if waiting and _disconnected else _connection_message

func _trial_button(row:HBoxContainer,activate:Callable)->void:
 var button:=_button(row,"Dene",activate,true)
 button.name="Dene"
 button.custom_minimum_size=Vector2(58,33)
 button.add_theme_color_override("font_color",GOLD)
 button.tooltip_text="Bu eylemi kaydetmeden deneme savaşında uygula."

func _request_action_trial(side:int,field:SpinBox,kind:String,gift_id:String="")->void:
 if not direct_gifts or not panel.visible or choice_index>=0:return
 if side not in [0,1]:
  feedback.text="Denemek için Yeşil veya Kırmızı seç."
  return
 if kind=="gift" and gift_id.is_empty():
  feedback.text="Denemek için bir hediye seç."
  return
 if field.get_line_edit().has_focus():field.apply()
 var amount:=int(field.value)
 if amount<1:
  feedback.text="Geçerli bir asker sayısı gir."
  return
 feedback.text=""
 panel.hide()
 action_trial_requested.emit(side,amount,kind,gift_id)

func _trial_social(prefix:String)->void:
 var target:BaseButton=social_targets[prefix+"_target"].get_pressed_button()
 var side:=int(target.get_meta("target"))-1 if target!=null else -1
 _request_action_trial(side,options[prefix+"_troops"],"like" if prefix=="likes" else "follow")

func _team_setting(parent:VBoxContainer,caption:String,key:String,config:Dictionary)->HBoxContainer:
 var row:=HBoxContainer.new()
 row.add_theme_constant_override("separation",10)
 parent.add_child(row)
 var label:=_label(caption,16,Menu.INK)
 label.size_flags_horizontal=Control.SIZE_EXPAND_FILL
 row.add_child(label)
 var amount:=SpinBox.new()
 amount.min_value=1
 amount.step=1
 if key=="starting_troops":
  amount.max_value=RealmSplitWar.MAX_STARTING_TROOPS
  amount.value=int(config.get(key,RealmSplitWar.OPENING_TROOPS))
 else:
  amount.max_value=RealmSplitWar.HP_LIMIT if key.ends_with("_hp") else 100000
  amount.value=int(config.get(key,RealmSplitWar.Social.DEFAULTS.get(key,1)))
 amount.custom_minimum_size=Vector2(138,33)
 amount.alignment=HORIZONTAL_ALIGNMENT_CENTER
 row.add_child(amount)
 options[key]=amount
 return row

func _social_settings(config:Dictionary)->void:
 var content:=_tab("Beğeni ve Takip")
 var cards:=HBoxContainer.new()
 cards.add_theme_constant_override("separation",20)
 content.add_child(cards)
 for prefix:String in ["likes","follows"]:
  var likes:=prefix=="likes"
  var accent:=Color("9dc7ff") if likes else Menu.ACCENT
  var block:=PanelContainer.new()
  block.size_flags_horizontal=Control.SIZE_EXPAND_FILL
  var frame:=Menu.box(Menu.INSET.lerp(accent,.04),accent.darkened(.52),12,16,16)
  frame.border_width_top=3
  block.add_theme_stylebox_override("panel",frame)
  cards.add_child(block)
  var tile:=VBoxContainer.new()
  tile.add_theme_constant_override("separation",11)
  block.add_child(tile)
  tile.add_child(_label("BEĞENİ" if likes else "TAKİP",18,accent))
  _team_setting(tile,"Kişi başına beğeni" if likes else "Yeni takipçi sayısı",prefix+"_threshold",config)
  var reward_row:=_team_setting(tile,"Verilecek asker",prefix+"_troops",config)
  _trial_button(reward_row,_trial_social.bind(prefix))
  tile.add_child(_label("Askerin gideceği takım",15,Menu.MUTED))
  var buttons:=HBoxContainer.new()
  buttons.add_theme_constant_override("separation",6)
  tile.add_child(buttons)
  var group:=ButtonGroup.new()
  var action:=prefix+"_target"
  social_targets[action]=group
  for target:int in 3:
   var tint:Color=[Menu.MUTED,WEST,EAST][target]
   var button:=Button.new()
   button.text=RealmSplitWar.Social.TARGETS[target]
   button.custom_minimum_size.y=38
   button.size_flags_horizontal=Control.SIZE_EXPAND_FILL
   button.toggle_mode=true
   button.button_group=group
   button.set_meta("target",target)
   button.button_pressed=target==int(config.get(action,0))
   button.add_theme_color_override("font_color",tint)
   for state:String in ["pressed","hover_pressed"]:
    button.add_theme_stylebox_override(state,Menu.box(tint,tint,9,8,5))
    button.add_theme_color_override("font_"+state+"_color",Menu.DARK_INK)
   buttons.add_child(button)
  var hint:=_label("Her izleyicinin beğenisi ayrı birikir. Her eşikte asker eklenir, artan beğeni kalır." if likes else "Her takipçi aynı yayında bir kez sayılır. Hedefe ulaşınca seçtiğin takıma asker eklenir.",15,Menu.MUTED)
  hint.autowrap_mode=TextServer.AUTOWRAP_WORD_SMART
  hint.custom_minimum_size.y=56
  tile.add_child(hint)
  _button(tile,"Bildirimi önizle",_preview_social.bind(prefix))
 var note:=_label("“Dene” deneme savaşına asker ekler. “Bildirimi önizle” yalnızca bildirimi gösterir.",15,Menu.MUTED)
 note.autowrap_mode=TextServer.AUTOWRAP_WORD_SMART
 content.add_child(note)

func _preview_social(prefix:String)->void:
 var target:=int(social_targets[prefix+"_target"].get_pressed_button().get_meta("target"))
 if target==0:
  feedback.text="Önizlemek için Yeşil veya Kırmızı seç."
  return
 var amount:SpinBox=options[prefix+"_troops"]
 if amount.get_line_edit().has_focus():amount.apply()
 show_support(target,int(amount.value),{"nickname":"Beğeni" if prefix=="likes" else "Takip"})
 if not _lanes[target-1].is_empty():_lanes[target-1].back().show()
 feedback.text="Önizleme gösteriliyor. Asker sayısı değişmedi."

func _build_panel(user: String,config: Dictionary) -> void:
 panel=PanelContainer.new()
 add_child(panel)
 panel.set_anchors_and_offsets_preset(Control.PRESET_CENTER)
 _fit_panel()
 resized.connect(_fit_panel)
 panel.theme=Menu.make_theme()
 if direct_gifts:
  var stone:=Menu.box(Color("112333"),Color("c3a56a"),14,19,16)
  stone.shadow_color=Color(0,0,0,.58)
  stone.shadow_size=16
  panel.add_theme_stylebox_override("panel",stone)
  panel.theme.set_stylebox("panel","TabContainer",Menu.box(Color("0b1a28"),Color("405669"),10,14,12))
  panel.theme.set_stylebox("tab_selected","TabContainer",Menu.box(GOLD,Color.TRANSPARENT,8,17,9))
  panel.theme.set_stylebox("tab_unselected","TabContainer",Menu.box(Color("203a4c"),Color.TRANSPARENT,8,17,9))
 else:panel.add_theme_stylebox_override("panel",Menu.box(Menu.BASE,Menu.EDGE,15,18,16))
 var body:=VBoxContainer.new()
 body.add_theme_constant_override("separation",6)
 panel.add_child(body)
 var header:=HBoxContainer.new()
 body.add_child(header)
 var title:=_label("Yayın ve Eylemler",25,GOLD if direct_gifts else Menu.ACCENT)
 var right:=Brand.header_actions(header,title)
 if direct_gifts:_style_wordmark(header.get_child(1),true)
 close_button=_button(right,"Kapat · B",func()->void:panel.hide())
 var content:=body
 var connection:=HBoxContainer.new()
 connection.add_theme_constant_override("separation",8)
 content.add_child(connection)
 account=LineEdit.new()
 account.placeholder_text="TikTok yayın hesabı"
 account.text=user
 account.size_flags_horizontal=Control.SIZE_EXPAND_FILL
 account.custom_minimum_size.y=34
 connection.add_child(account)
 connect_button=_button(connection,"Bağlan",_connect)
 disconnect_button=_button(connection,"Bağlantıyı kes",func()->void:disconnect_requested.emit())
 account.text_submitted.connect(func(_value: String)->void:
  if not connect_button.disabled:_connect())
 status=_label("Çevrimdışı",16,Color("c2ced6"))
 status.autowrap_mode=TextServer.AUTOWRAP_WORD_SMART
 content.add_child(status)
 if direct_gifts:
  summary=SiegeSummary.new()
  content.add_child(summary)
 tabs=TabContainer.new()
 tabs.use_hidden_tabs_for_min_size=false
 tabs.size_flags_vertical=Control.SIZE_EXPAND_FILL
 body.add_child(tabs)
 content=_tab("Kale ve Eylemler" if direct_gifts else "Hediyeler")
 if not direct_gifts:content.add_child(_label("Asker ekle",21,Menu.ACCENT))
 var cards:=HBoxContainer.new()
 cards.add_theme_constant_override("separation",20)
 content.add_child(cards)
 for i:int in 2:
  var tile:=VBoxContainer.new()
  tile.size_flags_horizontal=Control.SIZE_EXPAND_FILL
  var tint:=WEST if i==0 else EAST
  if direct_gifts:
   var block:=PanelContainer.new()
   block.size_flags_horizontal=Control.SIZE_EXPAND_FILL
   var frame:=Menu.box(Menu.INSET.lerp(tint,.045),tint.darkened(.5),12,16,12)
   frame.border_width_top=3
   block.add_theme_stylebox_override("panel",frame)
   cards.add_child(block)
   block.add_child(tile)
   tile.add_theme_constant_override("separation",8)
   tile.add_child(_label("1    YEŞİL KALE" if i==0 else "2    KIRMIZI KALE",18,tint))
   _team_setting(tile,"Kale HP",RealmSplitWar.HP_KEYS[i],config)
   var chat_key:String=RealmSplitWar.CHAT_KEYS[i]
   var chat_row:=_team_setting(tile,"“%d” yazana asker"%(i+1),chat_key,config)
   _trial_button(chat_row,_request_action_trial.bind(i,options[chat_key],"chat"))
   var columns:=HBoxContainer.new()
   tile.add_child(columns)
   var gift_caption:=_label("HEDİYE",13,Menu.MUTED)
   gift_caption.size_flags_horizontal=Control.SIZE_EXPAND_FILL
   columns.add_child(gift_caption)
   var reward_title:=_label("ASKER ADEDİ",13,Menu.MUTED)
   reward_title.custom_minimum_size.x=210
   columns.add_child(reward_title)
   var list:=VBoxContainer.new()
   tile.add_child(list)
   gift_lists.append(list)
   var add:=_button(tile,"+ Eylem ekle",_choose_gift.bind(i,-1))
   add.add_theme_color_override("font_color",tint)
   add.add_theme_stylebox_override("normal",Menu.box(Menu.ROW,tint.darkened(.56),8,7,4))
   add_actions.append(add)
  else:
   cards.add_child(tile)
   tile.add_child(_label("1   YEŞİL" if i==0 else "2   KIRMIZI",16,tint))
   var pick:=_button(tile,"Hediye seç",_choose_gift.bind(i))
   pick.custom_minimum_size.y=68
   gift_choices.append(pick)
  var count_label:=_label("0",16,Menu.MUTED)
  gift_counts.append(count_label)
  tile.add_child(count_label)
  var meter:=_bar(WEST_FILL if i==0 else EAST_FILL,Color("303745"),5)
  meter.max_value=RealmSplitWar.BAR_GIFTS_PER_MILESTONE
  gift_milestones.append(meter)
  tile.add_child(meter)
  meter.visible=not direct_gifts
 if direct_gifts:
  content.add_child(_label("Her turda ilk 1 veya 2 mesajı sayılır. Hediyeler seçilen takıma ayarladığın kadar asker ekler.",15,Menu.MUTED))
 else:
  var reward:=HBoxContainer.new()
  content.add_child(reward)
  reward.add_child(_label("Her 100 hediyede verilecek asker   ",17))
  var gain:=SpinBox.new()
  gain.min_value=1
  gain.max_value=100000
  gain.value=int(config.get("gift_troops",100))
  gain.custom_minimum_size.x=150
  reward.add_child(gain)
  options.gift_troops=gain
  gift_rate=_label("",15,Menu.MUTED)
  content.add_child(gift_rate)
  content.add_child(_label("Sohbete 1 veya 2 yazan izleyici tarafını seçer. Hediyeler seçilen kaleye takviye sağlar.",16))
  var links:=HBoxContainer.new()
  links.add_theme_constant_override("separation",8)
  content.add_child(links)
  for view: String in ["gifts","red","blue"]:
   var captions: Dictionary={"gifts":"İki barı kopyala","red":"Yeşil barı kopyala","blue":"Kırmızı barı kopyala"}
   _button(links,captions[view],_copy_link.bind(view))
 _button(content,"Hediye barını sıfırla",func()->void:gift_reset_requested.emit())
 if direct_gifts:_social_settings(config)
 var trial_page:=_tab("Eylem Denemesi")
 var battle_page:=_tab("Savaş ve WIN")
 content=battle_page
 score_line=_label("",20,GOLD)
 content.add_child(score_line)
 content.add_child(_label("Rakip kaleyi yıkınca takımına bir zafer eklenir.",19,Menu.ACCENT))
 if direct_gifts:
  _team_setting(content,"Başlangıç askeri","starting_troops",config)
  var hint:=_label("Yayına bağlanınca iki takım da bu sayıda asker, 3 tank, 2 helikopter ve 1 jet alır.",16,Menu.MUTED)
  hint.autowrap_mode=TextServer.AUTOWRAP_WORD_SMART
  content.add_child(hint)
  content.add_child(_label("Zaferden sonra yeni turu Enter ile başlat. Bu eşikler yalnızca takviyeleri etkiler.",15,Menu.MUTED))
 else:content.add_child(_label("İki kale de 1.000 canla başlar. Savunma gelirse hasar durur. Yıkımdan 2 saniye sonra yeni tur başlar.",16))
 var fields:=HBoxContainer.new()
 fields.add_theme_constant_override("separation",9)
 content.add_child(fields)
 for key: String in ["tank_threshold","helicopter_threshold","jet_threshold"]:
  var captions: Dictionary={"tank_threshold":"Tank için asker",
   "helicopter_threshold":"Helikopter için asker","jet_threshold":"Jet için asker"}
  var field:=VBoxContainer.new()
  field.size_flags_horizontal=Control.SIZE_EXPAND_FILL
  fields.add_child(field)
  field.add_child(_label(captions[key],15))
  var value:=SpinBox.new()
  value.min_value=1
  value.max_value=100000000
  value.step=1
  value.value=int(config.get(key,RealmSplitWar.DEFAULT_SETTINGS[key]))
  field.add_child(value)
  options[key]=value
 if direct_gifts:content.add_child(_label("Araçlar sırayla açılır. En yüksek asker eşiğinde döngü yeniden başlar.",15,Menu.MUTED))
 content=_tab("Oyun Ayarları")
 if direct_gifts:content.add_child(_label("Görüntü ve ses",21,GOLD))
 var visual_fields:=HBoxContainer.new()
 visual_fields.add_theme_constant_override("separation",16)
 content.add_child(visual_fields)
 _visual_slider(visual_fields,"blast_density","Patlama yoğunluğu",int(config.get("blast_density",60)))
 _visual_slider(visual_fields,"split_sfx","Savaş sesi",int(config.get("split_sfx",68)))
 var graphics_row:=HBoxContainer.new()
 content.add_child(graphics_row)
 graphics_row.add_child(_label("Grafik kalitesi",15))
 graphics_option=OptionButton.new()
 graphics_option.size_flags_horizontal=Control.SIZE_EXPAND_FILL
 for label:String in ["Akıcı","Dengeli","Yüksek","Ultra"]:graphics_option.add_item(label)
 graphics_option.select(clampi(int(config.get("split_graphics",3)),0,3))
 graphics_option.item_selected.connect(func(index:int)->void:presentation_changed.emit("split_graphics",index))
 graphics_row.add_child(graphics_option)
 if direct_gifts:
  content.add_child(_label("Kalabalık savaşlarda daha akıcı görüntü için Akıcı seçeneğini kullan.",15,Menu.MUTED))
  content.add_child(HSeparator.new())
  content.add_child(_label("Birlik kontrolü",19,GOLD))
  content.add_child(_label("E   Birliğe geç veya geri dön                 Shift   Koş           Ctrl   Eğil           Boşluk   Zıpla",16))
 content=trial_page
 if direct_gifts:
  content.add_child(_label("Deneme savaşı",21,GOLD))
  content.add_child(_label("İki ordunun büyüklüğünü belirle. Denemeyi bitirdiğinde gerçek savaşına geri dönersin.",15,Menu.MUTED))
 else:content.add_child(_label("ASKER EKLE  /  EYLEM DENEMESİ",19,GOLD))
 var numbers:=HBoxContainer.new()
 numbers.add_theme_constant_override("separation",10)
 content.add_child(numbers)
 red_input=_troop_field(numbers,"Yeşil asker",WEST,RealmSplitWar.OPENING_TROOPS if direct_gifts else 15000)
 blue_input=_troop_field(numbers,"Kırmızı asker",EAST,RealmSplitWar.OPENING_TROOPS if direct_gifts else 10000)
 var test_actions:=HBoxContainer.new()
 test_actions.add_theme_constant_override("separation",8)
 content.add_child(test_actions)
 manual_add=_button(test_actions,"Gerçek tura asker ekle",_manual_add)
 trial_start=_button(test_actions,"Deneme savaşı başlat",_trial_start)
 trial_stop=_button(test_actions,"Denemeyi bitir",func()->void:test_stop_requested.emit())
 if direct_gifts:Menu.accent(trial_start,GOLD)
 trial_stop.hide()
 trial_reinforcements=HBoxContainer.new()
 trial_reinforcements.add_theme_constant_override("separation",10)
 content.add_child(trial_reinforcements)
 trial_add_red=_button(trial_reinforcements,"Denemeye yeşil asker ekle",_trial_add.bind(true))
 trial_add_blue=_button(trial_reinforcements,"Denemeye kırmızı asker ekle",_trial_add.bind(false))
 for button: Button in [trial_add_red,trial_add_blue]:
  button.size_flags_horizontal=Control.SIZE_EXPAND_FILL
  button.disabled=true
 trial_add_red.add_theme_color_override("font_color",WEST)
 trial_add_blue.add_theme_color_override("font_color",EAST)
 trial_reinforcements.hide()
 var actions:=HBoxContainer.new()
 actions.add_theme_constant_override("separation",8)
 battle_page.add_child(actions)
 panel_start=_button(actions,"Savaşı başlat",_request_start)
 if not direct_gifts:panel_reset=_button(actions,"Yeni tur",func()->void:reset_requested.emit())
 panel_start.visible=not direct_gifts
 gift_page=VBoxContainer.new()
 gift_page.size_flags_vertical=Control.SIZE_EXPAND_FILL
 body.add_child(gift_page)
 gift_page.hide()
 var search_line:=HBoxContainer.new()
 gift_page.add_child(search_line)
 gift_search=LineEdit.new()
 gift_search.placeholder_text="Hediye adı veya numarasıyla ara"
 gift_search.text_changed.connect(_search)
 gift_search.size_flags_horizontal=Control.SIZE_EXPAND_FILL
 search_line.add_child(gift_search)
 _button(search_line,"Vazgeç",_cancel_choice)
 var results:=ScrollContainer.new()
 results.size_flags_vertical=Control.SIZE_EXPAND_FILL
 gift_page.add_child(results)
 gift_grid=GridContainer.new()
 gift_grid.columns=3
 gift_grid.size_flags_horizontal=Control.SIZE_EXPAND_FILL
 results.add_child(gift_grid)
 feedback=_label("",15,GOLD)
 body.add_child(feedback)
 var footer:=HBoxContainer.new()
 body.add_child(footer)
 Menu.accent(_button(footer,"Ayarları kaydet",_save_values),Menu.ACCENT)
 var space:=Control.new()
 space.size_flags_horizontal=Control.SIZE_EXPAND_FILL
 footer.add_child(space)
 if direct_gifts:
  footer.add_theme_constant_override("separation",10)
  panel_reset=_button(footer,"Yeni tur başlat",_request_round)
  Menu.accent(panel_reset,GOLD)
  reset_confirm=ConfirmationDialog.new()
  reset_confirm.title="Yeni tur başlat"
  reset_confirm.ok_button_text="Yeni tur başlat"
  reset_confirm.cancel_button_text="Vazgeç"
  reset_confirm.confirmed.connect(_begin_round)
  panel.add_child(reset_confirm)
  panel.hidden.connect(reset_confirm.hide)
 _button(footer,"Ana menü",func()->void:close_mode_requested.emit())
 _button(footer,"Oyuna dön",func()->void:panel.hide())
 _refresh_battle_actions()
 panel.hide()

func _request_start()->void:
 if direct_gifts or panel_start.disabled:return
 panel.hide()
 start_requested.emit()

func _request_round()->void:
 if panel_reset.disabled:return
 if phase_name=="result":
  _begin_round()
  return
 reset_confirm.dialog_text="Denemeyi başlangıç ordularıyla yeniden başlatmak istiyor musun?" if test_active else "Mevcut birlikler sıfırlanacak. Zaferler ve kayıtlı ayarlar korunacak.\nYeni tur başlasın mı?"
 reset_confirm.popup_centered()

func _begin_round()->void:
 if not panel.visible or panel_reset.disabled:return
 if choice_index>=0:_cancel_choice()
 panel.hide()
 reset_requested.emit()

func _fit_panel() -> void:
 if panel==null:return
 # Leave the gift bar visible, even at the minimum supported window height.
 # The header stays fixed while the settings/actions scroll when necessary.
 var viewport_size:=get_viewport_rect().size
 var available:=minf(804. if direct_gifts else 690.0,maxf(210.0,viewport_size.y-(32. if direct_gifts else 98.0)))
 var half_width:=minf(540. if direct_gifts else 486.0,maxf(100.0,viewport_size.x*.5-16.0))
 panel.offset_left=-half_width
 panel.offset_right=half_width
 panel.offset_top=-available*.5
 panel.offset_bottom=available*.5

func _visual_slider(parent: HBoxContainer,key: String,caption: String,initial: int) -> void:
 var field:=VBoxContainer.new()
 field.size_flags_horizontal=Control.SIZE_EXPAND_FILL
 field.add_theme_constant_override("separation",1)
 parent.add_child(field)
 var heading:=HBoxContainer.new()
 field.add_child(heading)
 var title:=_label(caption,15)
 title.size_flags_horizontal=Control.SIZE_EXPAND_FILL
 heading.add_child(title)
 var readout:=_label("",14,GOLD)
 heading.add_child(readout)
 var slider:=HSlider.new()
 slider.min_value=0
 slider.max_value=100
 slider.step=1
 slider.value=clampi(initial,0,100)
 slider.custom_minimum_size.y=22
 field.add_child(slider)
 readout.text="%d%%"%int(slider.value)
 slider.value_changed.connect(func(amount:float)->void:
  readout.text="%d%%"%int(amount)
  presentation_changed.emit(key,int(amount)))
 visual_options[key]=slider

func _connect() -> void:
 connect_requested.emit(account.text)

func _save_values() -> void:
 if choice_index>=0 or selected_gifts[0]==selected_gifts[1]:
  feedback.text="Her kale için farklı bir hediye seç."
  return
 var value:Dictionary={"west_gift_id":selected_gifts[0],"east_gift_id":selected_gifts[1]}
 if direct_gifts:
  for i:int in 2:
   _apply_amounts(i)
   value[RealmSplitWar.GIFT_KEYS[i]]=gift_rows[i][0].amount
  value["gift_rows"]=RealmSplitWar.validated_rows(gift_rows)
  if value.gift_rows.is_empty():
   feedback.text="Her eylem için farklı bir hediye ve geçerli bir miktar seç."
   return
 for key:String in social_targets:
  value[key]=int(social_targets[key].get_pressed_button().get_meta("target"))
 for key: String in options:
  var field: SpinBox=options[key]
  if not direct_gifts or field.get_line_edit().has_focus():field.apply()
  value[key]=int(field.value)
 for key: String in visual_options:
  var slider: HSlider=visual_options[key]
  value[key]=clampi(int(slider.value),0,100)
 if graphics_option!=null:value["split_graphics"]=graphics_option.selected
 configuration_saved.emit(value)

func _copy_link(view: String) -> void:
 var link: String=viewport_links.get(view,"")
 if link.is_empty():
  feedback.text="Yayın bağlantısı açılamadı."
  return
 DisplayServer.clipboard_set(link)
 feedback.text="Bağlantı kopyalandı."

func toggle_panel() -> void:
 if panel.visible and choice_index>=0:
  _cancel_choice()
  return
 panel.visible=not panel.visible
 if panel.visible:close_button.grab_focus()

func is_editing_text() -> bool:
 var focused: Control=get_viewport().gui_get_focus_owner()
 return focused is LineEdit and panel.is_ancestor_of(focused) and (focused as LineEdit).editable

func set_field_hint(flying: bool,waiting_for_focus: bool) -> void:
 flying_camera=flying
 focus_lost=waiting_for_focus
 _hint_text()

func _hint_text()->void:
 if direct_gifts:
  guide.hide()
  guide.text=""
  return
 guide.visible=(not flying_camera or focus_lost) and not (phase_name=="result" and direct_gifts)
 if focus_lost:guide.text="Sahaya tıkla · Kontrolü aç    /    B  Menü"
 else:
  var action:="P  Savaşı başlat    /    " if not direct_gifts and phase_name=="ready" else ("Yeni tur başlıyor    /    " if phase_name=="result" else "")
  guide.text=action+"1 / 2  Kaleler     ·     WASD  Gez     ·     E  Birim seç     ·     B  Menü"

func show_connection(value: Dictionary) -> void:
 _connection_message=str(value.get("message","Çevrimdışı"))
 _disconnected=value.get("status","disconnected")=="disconnected"
 _refresh_battle_actions()
 var connected: bool=value.get("status","") in ["connected","connecting","waiting"]
 connect_button.disabled=connected
 disconnect_button.disabled=_disconnected
 account.editable=not connected
 if connected and value.has("username"):account.text=str(value.username)

func update_state(state: Dictionary,bar_state: Dictionary={}) -> void:
 var phase: String=state.phase
 if phase=="result" and phase!=phase_name:clear_support()
 phase_name=phase
 _hint_text()
 _refresh_battle_actions()
 trial_add_red.disabled=not test_active or phase!="battle"
 trial_add_blue.disabled=not test_active or phase!="battle"
 score_line.text="YEŞİL   %s     /     %s   KIRMIZI     ·     Kazanılan savaşlar"%[_count(int(state.red.wins)),_count(int(state.blue.wins))]
 _update_boundary_card(state)
 _update_result_card(state)
 for index: int in 2:
  var team: Dictionary=state.red if index==0 else state.blue
  var entry:Dictionary=team_cards[index]
  if direct_gifts:
   var wins:Label=entry.wins
   wins.text="%s Zafer"%_count(int(team.wins))
   var earned:Label=entry.earned
   var won:bool=phase=="result" and int(state.winner)==index+1
   if won and not earned.visible:
    earned.modulate.a=0.
    earned.create_tween().tween_property(earned,"modulate:a",1.,.16)
   earned.visible=won
  var soldiers:Label=entry.troops
  var count_text:=_count(int(team.troops))
  if soldiers.text!=count_text:
   soldiers.text=count_text
   # Full grouped totals, including asymmetric teams. The vote key stays fixed.
   var digits:=count_text.length()
   var points:=19 if digits<=13 else (16 if digits<=16 else 12)
   if soldiers.get_theme_font_size("font_size")!=points:
    soldiers.add_theme_font_size_override("font_size",points)
  entry.bar.max_value=int(team.get("castle_max_hp",RealmSplitWar.CASTLE_MAX_HP))
  entry.bar.value=int(team.castle_hp)
  if direct_gifts and panel.visible:
   summary.display(index,count_text,_count(int(team.castle_hp)),entry.bar.ratio,test_active,phase=="result",phase=="ready")
  var line: String="%s   %s HP"%[entry.title,_count(int(team.castle_hp))]
  if entry.hp.text!=line:
   entry.hp.text=line
   entry.hp.add_theme_font_size_override("font_size",13 if line.length()>25 else 16)
 var actual: Dictionary=bar_state if not bar_state.is_empty() else state
 var red: int=int(actual.red.gifts)
 var blue: int=int(actual.blue.gifts)
 var suffix:=" hediye" if direct_gifts else ""
 gift_counts[0].text=_count(red)+suffix
 gift_counts[1].text=_count(blue)+suffix
 gift_milestones[0].value=red%RealmSplitWar.BAR_GIFTS_PER_MILESTONE
 gift_milestones[1].value=blue%RealmSplitWar.BAR_GIFTS_PER_MILESTONE

func _update_boundary_card(state: Dictionary) -> void:
 var holding: int=int(state.hold_team)
 var winner: int=int(state.winner)
 var team: int=holding if holding!=0 else winner
 var show_card: bool=not direct_gifts and holding!=0 and not panel.visible
 if not show_card:
  boundary_card.hide()
  return
 var tint: Color=WEST if team==1 else EAST
 var title: String="YEŞİL TAKIM" if team==1 else "KIRMIZI TAKIM"
 if not boundary_card.visible or boundary_title.get_theme_color("font_color")!=tint:
  boundary_card.add_theme_stylebox_override("panel",_style(Color("101923f2"),tint,15,12))
  boundary_title.add_theme_color_override("font_color",tint)
 if holding!=0:
  boundary_title.text="%s · %d"%[title,ceili(float(state.hold_remaining))]
  boundary_detail.text="Kaleye saldırıyor · Takviye kuşatmayı durdurur"
 else:
  boundary_title.text=title+" KAZANDI"
  boundary_detail.text="+1 zafer"
 boundary_card.show()

func _update_result_card(state: Dictionary) -> void:
 var winner: int=int(state.winner)
 if state.phase!="result" or (not direct_gifts and float(state.phase_elapsed)>=RealmSplitWar.RESTART_SECONDS):
  if result_notice._active!=null:
   result_notice.clear()
   result_impact.stop()
   result_winner = 0
  result_card.hide()
  return
 result_card.visible=not panel.visible
 if result_notice._active==null or result_winner!=winner:
  result_winner=winner
  var tint:=WEST if winner==1 else (EAST if winner==2 else GOLD)
  result_notice.push_result(winner,3-winner if winner!=0 else 0,tint,float(state.phase_elapsed))
 # The active war already includes the win. Trial results stay in that war.
 result_notice.set_score(_count(int(state.red.wins)),_count(int(state.blue.wins)))

func _label(value: String,size: int,tint: Color=Color("f3eddd")) -> Label:
 var node:=Label.new()
 node.text=value
 node.add_theme_font_size_override("font_size",size)
 node.add_theme_color_override("font_color",tint)
 return node

func _button(parent: Control,value: String,activate: Callable,compact: bool=false) -> Button:
 var node:=Button.new()
 node.text=value
 node.custom_minimum_size.y=24 if compact else 34
 if compact:node.add_theme_font_size_override("font_size",14)
 node.add_theme_stylebox_override("normal",_style(Color("273643"),Color("596d78"),7 if compact else 10,4 if compact else 5))
 node.add_theme_stylebox_override("hover",_style(Color("374958"),GOLD,7 if compact else 10,4 if compact else 5))
 node.pressed.connect(activate)
 parent.add_child(node)
 return node

func _bar(fill: Color,track: Color,height: float) -> ProgressBar:
 var node:=ProgressBar.new()
 node.mouse_filter=Control.MOUSE_FILTER_IGNORE
 node.show_percentage=false
 node.custom_minimum_size.y=height
 node.add_theme_stylebox_override("background",_style(track,track,0,0))
 node.add_theme_stylebox_override("fill",_style(fill,fill,0,0))
 return node

func _style(fill: Color,stroke: Color,x: float,y: float) -> StyleBoxFlat:
 var style:=StyleBoxFlat.new()
 style.bg_color=fill
 style.border_color=stroke
 style.set_border_width_all(1)
 style.set_corner_radius_all(7)
 style.content_margin_left=x
 style.content_margin_right=x
 style.content_margin_top=y
 style.content_margin_bottom=y
 return style

func _count(value: int) -> String:
 var digits: String=str(value)
 var index: int=digits.length()-3
 while index>0:
  digits=digits.insert(index,".")
  index-=3
 return digits
