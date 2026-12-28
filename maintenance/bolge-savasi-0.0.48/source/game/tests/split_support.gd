extends SceneTree
# Drives the same user interface, domain and live event callbacks as the Windows siege edition.
var app:Node3D
var checks:=0
var errors:Array[String]=[]
var folder:=OS.get_environment("SUPPORT_FRAMES")
var ui:RealmSplitInterface
var war:RealmSplitWar

func _initialize()->void:call_deferred("_run")
func check(ok:bool,what:String)->void:
 checks+=1
 if not ok:
  errors.append(what)
  push_error(what)

func event(kind:String,user:String,token:String,quantity:=1,room:="1234")->void:
 app.live.live_event.emit({"type":kind,"eventId":token,"username":user.to_lower(),"nickname":user,"liveRoomId":room,
  "likeCount":quantity,"comment":str(quantity)})

func donor(user:String,id:String,count:int,token:String)->void:
 var digest:=token.sha256_text()
 app.live.support_notice.emit({"username":user.to_lower(),"nickname":user,"eventId":digest})
 app.live._emit_gift_effect({"type":"gift_effect","giftId":id,"eventId":digest,"repeatCount":count})

func avatar(user:String,dark:bool)->void:
 var fill:="#275472" if dark else "#804560"
 var hair:="#39262b" if dark else "#472f49"
 var svg:='<svg width="96" height="96" xmlns="http://www.w3.org/2000/svg"><rect width="96" height="96" fill="%s"/><circle cx="48" cy="43" r="34" fill="%s"/><ellipse cx="48" cy="100" rx="43" ry="35" fill="#7ed6d7"/><rect x="39" y="51" width="18" height="26" rx="8" fill="#df946c"/><ellipse cx="48" cy="45" rx="25" ry="29" fill="#ffcb97"/><path d="M19 48 Q12 8 49 10 Q78 7 77 45 Q61 40 54 25 Q36 44 19 48" fill="%s"/><g fill="#251f36"><circle cx="38" cy="47" r="3"/><circle cx="58" cy="47" r="3"/></g><path d="M39 58 Q48 66 57 58" stroke="#b35045" stroke-width="3" fill="none"/></svg>'%[fill,hair,hair]
 var img:=Image.new()
 if img.load_svg_from_string(svg)!=OK:push_error("avatar SVG")
 app.live.portrait_updated.emit({"username":user.to_lower(),"texture":ImageTexture.create_from_image(img)})

func shot(tag:String)->void:
 if folder.is_empty():return
 # Screenshot readback time must not advance our explicit toast timeline.
 ui.set_process(false)
 for idx:int in 4:await RenderingServer.frame_post_draw
 var image:=root.get_texture().get_image()
 check(image.get_width()>=900 and image.get_height()>=550,"viewport")
 check(image.save_png(folder.path_join(tag+".png"))==OK,"capture "+tag)
 print("CAPTURE ",tag," ",image.get_size())

func select_team(prefix:String,target:int)->void:
 var group:ButtonGroup=ui.social_targets[prefix+"_target"]
 for button:BaseButton in group.get_buttons():
  if int(button.get_meta("target"))==target:button.button_pressed=true

func _check_waiting_menu()->void:
 # Exercise the UI signals without connecting this menu to the official war or save.
 var config:Dictionary=app.split_config.duplicate(true)
 config.erase("starting_troops")
 var idle:=RealmSplitWar.new()
 idle.setup(300.,config)
 var menu:=RealmSplitInterface.new()
 root.add_child(menu)
 menu.setup("",config,300.)
 menu.show()
 menu.toggle_panel()
 menu.update_state(idle.state())
 menu.set_field_hint(true,false)
 check(menu.status.text=="Yayın bağlantısı bekleniyor" and not menu.guide.visible and not menu.field_actions.visible,"ready status only in B")
 check(menu.summary.notice=="BEKLENİYOR","waiting does not look like a paused battle")
 for area:Control in [menu.hud_container,menu.panel]:
  var wordmark:=""
  for label:Label in area.find_children("*","Label",true,false):
   if label.text in ["tik","mng",".com"]:wordmark+=label.text
   check(not label.text.to_lower().contains("wega"),"no intro branding in siege labels")
  check(wordmark=="tikmng.com","lowercase siege wordmark")
 check(menu.manual_add.disabled and menu.panel_reset.disabled and menu.panel_start.disabled,"no official controls while waiting")
 var requests:Array=[]
 menu.start_requested.connect(func()->void:requests.append("start"))
 menu.reset_requested.connect(func()->void:requests.append("reset"))
 menu.manual_troops_requested.connect(func(_a:int,_b:int)->void:requests.append("add"))
 menu.panel_start.pressed.emit()
 menu.panel_reset.pressed.emit()
 menu.reset_confirm.confirmed.emit()
 menu.manual_add.pressed.emit()
 check(requests.is_empty() and menu.panel.visible and not menu.reset_confirm.visible,"disabled actions cannot bypass waiting")
 var field:SpinBox=menu.options.starting_troops
 check(field.value==1000 and field.min_value==1 and field.max_value==1000000 and field.step==1,"1,000 per team with whole-number limits")
 var gifts:=menu.gift_rows.duplicate(true)
 var saved:Dictionary={}
 menu.configuration_saved.connect(func(value:Dictionary)->void:saved.merge(value))
 field.value=1000000
 menu._save_values()
 check(saved.get("starting_troops")==1000000 and saved.get("gift_rows")==gifts,"save starting armies without changing gifts")
 menu.tabs.current_tab=2
 menu.test_start_requested.connect(func(a:int,b:int)->void:requests.append([a,b]))
 menu.red_input.get_line_edit().text="25"
 menu.blue_input.get_line_edit().text="48"
 menu.trial_start.pressed.emit()
 check(not menu.trial_start.disabled and requests==[[25,48]],"custom trial works offline")
 menu.tabs.current_tab=0
 menu.action_trial_requested.connect(func(side:int,amount:int,kind:String,_id:String)->void:requests.append([side,amount,kind]))
 var chat:SpinBox=menu.options.west_chat
 var action:=chat.get_parent().get_node("Dene") as Button
 action.pressed.emit()
 check(not action.disabled and requests.back()==[0,int(chat.value),"chat"],"Dene works offline")
 menu.free()

func _press_trial(field:SpinBox,side:int,amount:int,kind:String,gift_id:String="")->void:
 var button:=field.get_parent().get_node_or_null("Dene") as Button
 var label:="%s %d %s"%[kind,side,gift_id]
 check(button!=null and button.text=="Dene" and button.is_visible_in_tree() and not button.disabled,"usable trial "+label)
 if button==null:return
 var running:RealmSplitWar=app.split_test_war
 var expected:=[1000,1000]
 if running!=null:expected=[running.troop_count(0),running.troop_count(1)]
 expected[side]+=amount
 if kind=="chat":
  # Press before the focused edit has committed its text to the SpinBox.
  field.get_line_edit().grab_focus()
  field.get_line_edit().text=str(amount)
 else:field.value=amount
 var received:Array=[]
 var record:=func(team:int,count:int,source:String,id:String)->void:received.append([team,count,source,id])
 ui.action_trial_requested.connect(record)
 button.pressed.emit()
 ui.action_trial_requested.disconnect(record)
 check(received==[[side,amount,kind,gift_id]],"one trial request with current values "+label)
 var trial:RealmSplitWar=app.split_test_war
 check(not ui.panel.visible and trial!=null and ui.test_active,"trial closes B "+label)
 check(app.split_pilot._camera.current and app.split_pilot._camera.global_transform.is_equal_approx(app.split_pilot._overview_pose()),"trial opens at battlefield camera "+label)
 if trial!=null:
  check(running==null or running==trial,"keep running trial "+label)
  check([trial.troop_count(0),trial.troop_count(1)]==expected,"only selected army reinforced "+label)
 if not ui.panel.visible:ui.toggle_panel()
 check(int(field.value)==amount,"unsaved amount retained "+label)

func _check_action_trials()->void:
 var settings:Dictionary=app.split_config.duplicate(true)
 var official:=war.checkpoint().duplicate(true)
 ui.toggle_panel()
 ui.tabs.current_tab=1
 select_team("likes",0)
 ui.feedback.text=""
 var off:=ui.options.likes_troops.get_parent().get_node_or_null("Dene") as Button
 if off!=null:off.pressed.emit()
 check(off!=null and ui.panel.visible and app.split_test_war==null and not ui.feedback.text.is_empty(),"disabled social target keeps B open")
 select_team("likes",1)
 select_team("follows",2)
 _press_trial(ui.options.likes_troops,0,31,"like")
 _press_trial(ui.options.follows_troops,1,47,"follow")
 ui.tabs.current_tab=0
 for side:int in 2:
  _press_trial(ui.options[RealmSplitWar.CHAT_KEYS[side]],side,17+side,"chat")
  for _extra:int in range(1,RealmSplitWar.MAX_TEAM_GIFTS):
   ui.add_actions[side].pressed.emit()
   for id:String in ui.gift_catalog:
    if not ui._taken(id):
     ui._select_gift(id)
     break
  check(ui.gift_lists[side].get_child_count()==RealmSplitWar.MAX_TEAM_GIFTS,"all gift rows present")
  for row:Node in ui.gift_lists[side].get_children():
   var index:=row.get_index()
   _press_trial(row.get_child(1) as SpinBox,side,61+10*side+index,"gift",ui.gift_rows[side][index].id)
 await shot("deneme-eylemleri")
 if not folder.is_empty():
  for list:VBoxContainer in ui.gift_lists:
   var row:=list.get_child(0) as HBoxContainer
   check(row.get_combined_minimum_size().x<=list.size.x and ui.panel.get_global_rect().encloses(row.get_global_rect()),"compact gift actions fit")
  ui.tabs.current_tab=3
  await shot("baslangic-askeri")
  var field:SpinBox=ui.options.starting_troops
  check(field.is_visible_in_tree() and ui.tabs.get_tab_control(3).get_global_rect().encloses(field.get_global_rect()),"compact opening army field fits")
 ui.toggle_panel()
 app._stop_split_test()
 check(app.split_config==settings and war.checkpoint()==official,"instant trials preserve settings and live war")

func _run()->void:
 if not "--siege" in OS.get_cmdline_user_args():
  quit(2)
  return
 app=load("res://scenes/main.tscn").instantiate()
 app.capture_mode=true
 root.add_child(app)
 for j:int in 180:
  if app.split_ready:break
  await process_frame
 if not app.split_ready:
  quit(3)
  return
 app.set_process(false)
 ui=app.split_ui
 ui.set_process(false)
 war=app.split_war
 check(ui.gift_rows==app.FIRST_SIEGE_GIFTS,"factory gifts")
 for lane:int in 2:
  for item:Dictionary in ui.gift_rows[lane]:
   check(war.gift_rule(item.id)==Vector2i(lane,item.amount),"factory reward "+item.id)
 # Exercise the original custom two-rule fixture after checking installation.
 app._save_split_configuration({"gift_rows":[[{"id":"5655","amount":1}],[{"id":"5269","amount":1}]],"west_gift_id":"5655","east_gift_id":"5269","west_reward":1,"east_reward":1})
 _check_waiting_menu()
 app._update_split(12.)
 app._start_split_battle()
 app._reset_split_battle()
 app._add_split_troops(33,99)
 check(war.state().phase=="ready" and war.troop_count(0)==0 and war.troop_count(1)==0 and war.state().phase_elapsed==0.,"wait for admission")
 check(app.split_visuals._teams[0].visible_actors.is_empty(),"empty field before LIVE")
 app.split_account="test.local"
 for status:Dictionary in [{"status":"connecting"},{"status":"waiting"},{"status":"error"},{"status":"connected","roomId":"0"},{"status":"connected","roomId":"123","username":"other"}]:
  if not status.has("username"):status.username=app.split_account
  app.live._apply_reply_status({"status":status})
  check(war.state().phase=="ready","no spurious start "+str(status.status))
 app._start_split_test(72,49)
 check(app.split_test_war.troop_count(1)==49 and war.troop_count(1)==0,"rehearsal without LIVE")
 app._stop_split_test()
 var confirmed:Dictionary={"status":{"status":"connected","roomId":"1234","username":"test.local"}}
 app.live._apply_reply_status(confirmed)
 app.live._set_status("connecting","")
 app.live._apply_reply_status(confirmed)
 check(war.state().phase=="battle" and war.state().red.tank==3,"verified room opens a single wave")
 check(app.live._team_mode and not app.live._gift_notices and not app.live.support_notice.has_connections(),"team mode without donor information")
 check(app.split_overlay==null and ui.viewport_links.is_empty(),"no external gift endpoint")
 check(war.state().red.castle_hp==1000000 and war.state().blue.castle_hp==1000000,"both siege forts open at 1,000,000 HP")
 check(war.troop_count(0)==1000 and war.troop_count(1)==1000 and ui.support_cards.is_empty(),"opening is silent")
 event("like","Deniz","off",500)
 event("follow","Ece","off2")
 check(ui.support_cards.is_empty() and war.troop_count(1)==1000,"actions start disabled")
 ui.toggle_panel()
 var frozen:=war.state()
 var t:float=app.split_visuals.battle_elapsed()
 app._update_split(4.0)
 check(war.state().phase_elapsed==frozen.phase_elapsed and app.split_visuals.battle_elapsed()==t and not app.split_visuals.can_process(),"B pauses battle and field clock")
 check(ui.summary.counts[0]=="1.000" and ui.summary.health[1]=="1.000.000 HP","both fort stats")
 for slot:int in 2:
  var card:Dictionary=ui.team_cards[slot]
  check(card.hp.text==card.title+"   1.000.000 HP" and is_equal_approx(card.bar.ratio,1.),"single remaining HP number")
 await shot("kaleler")
 ui.tabs.current_tab=2
 await shot("deneme")
 ui.tabs.current_tab=4
 await shot("ayarlar")
 ui.tabs.current_tab=1
 check(ui.tabs.get_tab_title(1)=="Beğeni ve Takip","social tab")
 select_team("likes",1)
 select_team("follows",2)
 ui.options.follows_threshold.value=2
 ui.options.follows_troops.value=1000
 ui.options.likes_threshold.value=100
 ui.options.likes_troops.value=50
 ui.options.west_chat.value=7
 ui.options.east_chat.value=9
 ui.gift_lists[0].get_child(0).get_child(1).value=500
 ui._save_values()
 check(war.social.settings.likes_target==1 and war.social.settings.follows_target==2,"targets")
 await shot("sosyal")
 check(ui.tabs.get_tab_control(1).get_h_scroll_bar().visible==false,"no overflow")
 ui._preview_social("likes")
 ui._preview_social("follows")
 ui._process(.35)
 check(ui.support_cards.size()==2 and war.troop_count(0)==1000 and war.troop_count(1)==1000,"preview cannot grant")
 await shot("onizleme")
 ui.clear_support()
 ui.toggle_panel()
 await process_frame
 check(app.split_visuals.can_process(),"B resumes")
 app._castle_view(0)
 event("like","Deniz","l1",250)
 event("like","Deniz","l1",250)
 event("like","Can","l2",50)
 event("follow","Can","f1")
 event("follow","Can","f2")
 check(war.troop_count(0)==1100 and war.troop_count(1)==1000 and ui.support_cards.size()==1,"repeat filter and partial threshold")
 var card:Variant=ui.support_cards.front()
 check(card._initial.visible and card._count.text=="+100","immediate fallback and correct amount")
 avatar("Deniz",true)
 check(not card._initial.visible and card._picture.texture!=null and ui.support_cards.size()==1,"late portrait replaces initial")
 var saved:Dictionary=JSON.parse_string(JSON.stringify(war.checkpoint()))
 var copy:=RealmSplitWar.new()
 check(copy.restore(saved),"restore social receipts and counters")
 check(copy.social_support("like",app._account_key("deniz"),"1234","l1",250).is_empty(),"like replay after restart")
 check(copy.social_support("follow",app._account_key("can"),"1234","f3",1).is_empty(),"same follower after restart")
 check(copy.social_support("like",app._account_key("deniz"),"1234","new",50).get("amount")==50,"like carry after restart")
 check(copy.social_support("follow",app._account_key("ece"),"1234","f4",1).get("amount")==1000,"follow carry after restart")
 saved.erase("social")
 var legacy:=RealmSplitWar.new()
 check(legacy.restore(saved) and legacy.social.settings.follows_target==0,"old save accepted")
 avatar("Ece",false)
 event("follow","Ece","f4")
 event("follow","Ece","f4")
 check(war.troop_count(1)==2000 and ui.support_cards.size()==2,"second follower rewards red once")
 ui._process(.35)
 var first:float=card.position.y
 var right_card:Variant=ui.support_cards.back()
 for side:int in 2:
  var item:Variant=[card,right_card][side]
  var info:Dictionary=ui.team_cards[side]
  var bar:Rect2=info.bar.get_global_rect()
  check(absf(item.get_global_rect().get_center().x-bar.get_center().x)<1. and item.get_global_rect().position.y>bar.end.y,"reinforcement below correct HP bar")
  check((info.prompt.global_position.x<info.troops.global_position.x)==(side==1),"mirrored chat prompt")
 check(card.size.x*card.scale.x<=150 and right_card.size.x*right_card.scale.x<=150,"compact width")
 check(ui.support_cards.back()._count.text=="+1.000" and ui.support_cards.back()._picture.texture!=null,"cached portrait and thousand separator")
 app._update_split(0.0)
 await shot("takviye")
 ui._process(.17)
 check(is_equal_approx(card.position.y,first),"holds under the bar for a second")
 event("chat","Mert","msg1",1)
 event("chat","Mert","msg2",2)
 event("chat","Ada","msg3",2)
 event("like","Deniz","l3",50)
 donor("Selin","5655",2,"gift1")
 donor("Selin","5655",2,"gift1")
 donor("Kerem","5269",3,"gift2")
 donor("Mira","6666666",1,"unmapped")
 check(war.state().red.gifts==2 and war.state().blue.gifts==3,"bars count only unique mapped gifts")
 check(war.troop_count(0)==1157 and war.troop_count(1)==2009,"separate bar before settlement")
 check(app.split_support_sender.is_empty() and app.split_gift_notices[0]==[{"offset":0,"amount":1000,"gift_id":"5655"}],"no gift donor in queue")
 check(ui.support_cards.size()==5,"no early gift credit")
 app._update_split(0)
 check(war.troop_count(0)==2157 and war.troop_count(1)==2012,"both vote and gift routes")
 check(ui.gift_counts[0].text=="2 hediye" and ui.gift_counts[1].text=="3 hediye","both gift counters")
 avatar("Selin",true)
 for lane:int in 2:
  var gift_card:Variant=ui._lanes[lane].back()
  var icon:=ui._icon("5655" if lane==0 else "5269")
  check(str(gift_card.get_meta("username")).is_empty() and icon!=null and gift_card._picture.texture==icon,"gift icon independent of sender")
 check(ui.support_cards.size()==7 and ui._lanes[0].size()==4 and ui._lanes[1].size()==3,"separate queues")
 ui._process(.30)
 for lane:Array in ui._lanes:
  for i:int in range(1,lane.size()):
   check(lane[i].position.y-lane[i-1].position.y>=46.0,"spacing")
 await shot("akis")
 if not folder.is_empty():
  ui.set_process(false)
  root.size=Vector2i(1000,640)
  await shot("kompakt")
 for i:int in 15:ui.show_support(1,3000000+i,{"username":"green"+str(i),"nickname":"Test Uzun Ad Soyad Tekrar"})
 ui.show_support(2,RealmSplitWar.MAX_COUNTER,{"username":"red","nickname":"Test"})
 ui._process(.25)
 check(ui._lanes[0].size()==5 and ui._lanes[1].size()==4,"burst on green leaves red visible")
 check(ui._lanes[1].back()._count.text=="+9.007.199.254.740.991","no 32 bit overflow")
 await shot("yogun")
 for tip:Variant in ui.support_cards:
  var font:Font=tip._count.get_theme_font("font")
  check(font.get_string_size(tip._count.text,HORIZONTAL_ALIGNMENT_LEFT,-1,tip._count.get_theme_font_size("font_size")).x<=tip._count.size.x+1.0,"full number fits")
 var flying:Variant=ui._lanes[0].front()
 var from:float=flying.position.y
 var before:int=war.troop_count(0)
 ui._process(1.17-flying.age)
 check(flying.position.y<from and flying.scale.x<.7,"shrinks into the same counter")
 await shot("sayaca")
 ui._process(.19)
 check(ui._pulse[0]>0. and war.troop_count(0)==before,"counter pulse awards no duplicate")
 ui._process(2.4)
 check(ui.support_cards.is_empty(),"expiry")
 app._add_split_troops(12,25)
 check(ui.support_cards.size()==2 and ui._lanes[0].back()._count.text=="+12" and not ui._lanes[1].back()._picture.texture,"manual add and clean pooled cards")
 ui.clear_support()
 select_team("likes",2)
 select_team("follows",2)
 ui._save_values()
 event("like","Mert","l4",100)
 check(war.troop_count(1)==2087 and ui._lanes[1].size()==1,"both actions can target same side")
 app._start_split_test(1000,1000)
 app._add_split_test_troops(800,0)
 check(ui._lanes[0].size()==1 and ui._lanes[0].back()._count.text=="+800" and war.troop_count(0)==2169,"trial isolated")
 app._stop_split_test()
 event("like","Ada","partial",75)
 event("follow","Mert","partial-follow")
 war.field_loss(1,0,war.troop_count(1))
 war.tick(.25,true,1)
 check(war.state().hold_remaining==26.25,"2,169 surviving attackers need 35 salvos")
 war.tick(26.,true,1)
 check(war.state().phase=="battle" and war.state().blue.castle_hp==21650 and war.state().hold_remaining==.25,"last salvo still pending")
 war.tick(.25,true,1)
 app._update_split(0.0)
 check(war.state().phase=="result" and ui.support_cards.is_empty(),"victory")
 check(ui.team_cards[0].earned.visible and not ui.team_cards[1].earned.visible and ui.team_cards[0].wins.text=="1 Zafer","winner earns a single visible point")
 check(app.castle_focus==-1 and app.split_pilot._camera.current and app.split_pilot._victory_age>=0.,"victory shows the falling fortress")
 await shot("kazanan")
 donor("Selin","5655",2,"between")
 check(ui.support_cards.is_empty(),"awaiting Enter")
 app.live._apply_reply_status(confirmed)
 check(war.state().phase=="result","status does not skip Enter")
 app._enter_next_round()
 check(app.split_pilot._victory_age<0.,"early Enter cancels victory shot")
 check(not ui.team_cards[0].earned.visible and ui.team_cards[0].wins.text=="1 Zafer","win persists across Enter")
 check(war.state().red.castle_hp==1000000 and war.state().blue.castle_hp==1000000,"Enter repairs both siege forts")
 check(war.troop_count(0)==2000 and ui.support_cards.size()==1 and ui.support_cards.front()._count.text=="+1.000","delayed gift shown once")
 event("follow","Can","f5")
 event("follow","Ece","f6")
 check(war.troop_count(1)==1000,"no duplicate follow in new round")
 event("like","Ada","fresh",25)
 event("follow","Mina","another")
 check(war.troop_count(1)==2050,"same live room retains partial progress across Enter")
 event("follow","Can","f7",1,"999")
 event("follow","Ece","f8",1,"999")
 check(war.troop_count(1)==3050,"fresh room")
 ui.toggle_panel()
 ui.panel_reset.pressed.emit()
 check(ui.reset_confirm.visible and war.troop_count(1)==3050,"active battle protected")
 ui.reset_confirm.confirmed.emit()
 check(not ui.panel.visible and war.troop_count(1)==1000 and war.state().red.wins==1,"new round keeps wins")
 app._update_split(.5)
 check(war.state().phase_elapsed>0.,"new round runs")
 app._start_split_test(400,700)
 ui.toggle_panel()
 app._update_split(5.)
 check(app.split_test_war.state().phase_elapsed==0. and ui.summary.counts[1]=="700","trial frozen independently")
 ui.panel_reset.pressed.emit()
 ui.reset_confirm.confirmed.emit()
 check(app.split_test_war.state().red.troops==1000 and war.state().red.wins==1,"trial reset isolated")
 app._stop_split_test()
 ui.clear_support()
 await _check_action_trials()
 if not folder.is_empty():
  root.size=Vector2i(1600,900)
  await process_frame
 donor("Ghost","5655",2,"after")
 app._update_split(0)
 ui._process(.25)
 await shot("hediye")
 var credited:=war.troop_count(0)
 ui.gift_reset_requested.emit()
 donor("Ghost","5655",2,"after")
 app._update_split(0)
 check(war.state().red.gifts==0 and war.troop_count(0)==credited,"bar reset neither reverses nor replays credit")
 var replay:=RealmSplitWar.new()
 check(replay.restore(JSON.parse_string(JSON.stringify(war.checkpoint()))) and not replay.gift("5655",2,"after".sha256_text()),"no replay after restart")
 var other:=RealmSplitWar.new()
 other.setup(300,{"siege_progression":true,"likes_threshold":100,"likes_troops":31,"likes_target":2,"follows_target":1})
 other.start()
 other.social_support("like","abc".sha256_text(),"room","raw-1",98)
 var state:=other.checkpoint()
 var resumed:=RealmSplitWar.new()
 check(resumed.restore(JSON.parse_string(JSON.stringify(state))),"old threshold persists")
 check(resumed.social_support("like","abc".sha256_text(),"room","raw-2",2).get("amount")==31,"restored threshold pays")
 check(resumed.social_support("follow","abc".sha256_text(),"room","raw-3",1).get("team")==1,"reverse target")
 check(not JSON.stringify(resumed.checkpoint()).contains("raw-"),"no raw ids in snapshot")
 ui.options.starting_troops.value=1731
 app._save_split_configuration({"starting_troops":1731})
 app._reset_split_battle()
 check(war.troop_count(0)==1731 and war.troop_count(1)==1731 and war.state().red.tank==3,"saved size used on next official round")
 app._start_split_test(1000,1000)
 check(app.split_test_war.troop_count(1)==1000,"custom trial independent of configured opening")
 app._stop_split_test()
 app.live._set_status("disconnected","")
 await app._close_split()
 await process_frame
 check(not app.split_mode and app.campaign_overlay==null and app.ui.title_screen.visible,"return to title without an overlay")
 await app._open_split()
 app.set_process(false)
 check(app.split_ready and app.split_overlay==null and app.split_ui.viewport_links.is_empty() and not app.live._gift_notices,"reopen stays anonymous")
 print("SIEGE_SUPPORT checks=",checks," errors=",errors)
 app.queue_free()
 war=null
 ui=null
 await create_timer(.50).timeout
 quit(0 if errors.is_empty() else 1)
