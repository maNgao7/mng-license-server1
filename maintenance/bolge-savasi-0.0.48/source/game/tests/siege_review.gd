extends SceneTree
var app:Node3D
var folder:=OS.get_environment("SANCAK_SCREENSHOTS")
func _initialize()->void:
 call_deferred("_run")
func shot(label:String)->void:
 for frame:int in 4:
  await RenderingServer.frame_post_draw
 var texture:=root.get_texture().get_image()
 if texture.save_png(folder.path_join(label+".png"))!=OK:push_error("save failed")
 print("FRAME ",label)
func _run()->void:
 if folder.is_empty() or not "--siege" in OS.get_cmdline_user_args():
  quit(1)
  return
 app=load("res://scenes/main.tscn").instantiate()
 app.capture_mode=true
 root.add_child(app)
 for frame:int in 120:
  if app.split_ready:break
  await process_frame
 if not app.split_ready:
  quit(1)
  return
 app.set_process(false)
 assert(app.split_pilot.active and not app.traveler.visual_root.visible)
 for fort in app.split_visuals.castles:
  assert(absf(fort.position.x)>app.terrain.width*.38 and fort.HALF_WIDTH>=16.0)
 print("gates ",app.split_visuals.gates)
 assert(app.world.map_name=="Kuzey Geçidi")
 for region:Dictionary in app.world.regions:assert(region.name.begins_with("Kesim "))
 var opening_pose:Transform3D=app.split_pilot._camera.global_transform
 assert(opening_pose.is_equal_approx(app.split_pilot._overview_pose()))
 var viewport_size:=root.get_visible_rect().size
 var field_center:Vector2=app.split_pilot._camera.unproject_position(app.terrain.to_global(Vector3.ZERO))/viewport_size
 assert(field_center.distance_to(Vector2(.5,.5))<.04)
 assert(opening_pose.is_equal_approx(app.split_pilot._victory_pose(10.)))
 assert(app.split_war.state().phase=="ready" and app.split_war.troop_count(0)==0)
 await shot("bekleme")
 print("SIEGE_FRAMING ",viewport_size," field_center=",field_center)
 if "--framing" in OS.get_cmdline_user_args():
  app._suspend_field_input()
  await shot("acilis")
  app._start_split_test(1000,1000)
  for j:int in 65:app._update_split(.1)
  assert(app.split_pilot._camera.global_transform.is_equal_approx(opening_pose))
  await shot("deneme")
  app._stop_split_test()
  assert(app.split_pilot._camera.global_transform.is_equal_approx(opening_pose))
  app.queue_free()
  await create_timer(.55).timeout
  quit()
  return
 app.split_account="demo.local"
 app.live._apply_reply_status({"status":{"username":"demo.local","roomId":"12345","status":"connected"}})
 var start_state:Dictionary=app.split_war.state()
 assert(start_state.red.castle_hp==1000000 and start_state.blue.castle_hp==1000000)
 assert(start_state.phase=="battle" and start_state.red.troops==1000 and start_state.blue.tank==3)
 assert(start_state.red.helicopter==2 and start_state.red.jet==1)
 for army in app.split_visuals._teams:
  assert(army.launch_wave and army.vanguard.size()==1000 and army.visible_actors.size()<20)
  for soldier in army.vanguard:assert(is_finite(soldier.deploy_born))
 await shot("acilis")
 var pilot:Variant=app.split_pilot
 var eye:Vector3=pilot._camera.global_position
 pilot._stone_strike(eye+Vector3.FORWARD*160.,1.)
 assert(pilot._shock_power==0.)
 pilot._stone_strike(eye+Vector3.FORWARD*29.,1.)
 pilot._shake_step(.06)
 assert(pilot._camera.v_offset<-.01 and absf(pilot._camera.v_offset)<.14)
 pilot._shake_step(.14)
 pilot._stone_strike(eye+Vector3.FORWARD*29.,1.)
 assert(pilot._camera.v_offset==0. and pilot._shock_power==0.)
 print("SIEGE_CONTACT near single pulse, no repeats, distant silent")
 for i:int in 110:app.split_pilot._process(.05)
 assert(app.split_pilot._camera.global_transform.is_equal_approx(opening_pose))
 await shot("genel")
 pilot.observe(Transform3D(Basis.IDENTITY,Vector3(-20,12,3)))
 pilot.overview(true)
 for i:int in 19:pilot._process(.05)
 assert(pilot._camera.global_transform.is_equal_approx(opening_pose))
 for fleet in app.split_visuals._teams:
  for ship in fleet.escorts:
   var cam:Camera3D=app.split_pilot._camera
   var center:=cam.unproject_position(ship.global_position)
   print("FLEET ",center)
 app._castle_view(0)
 await shot("bati")
 app.castle_camera.position=Vector3(-88,6,-29)
 app.castle_camera.look_at(app.split_visuals.to_global(Vector3(-110,2.4,-29)))
 await shot("kopru")
 app._castle_view(1)
 await shot("dogu")
 app.split_ui.toggle_panel()
 await shot("menu")
 app.split_ui._choose_gift(0)
 await shot("hediye")
 app.split_ui._cancel_choice()
 var ui:Variant=app.split_ui
 for side:int in 2:
  for row:int in range(ui.gift_rows[side].size(),4):
   ui.add_actions[side].pressed.emit()
   assert(ui.choice_index==side and ui._taken(ui.selected_gifts[1-side]))
   for id:String in ui.gift_catalog:
    if not ui._taken(id):
     ui._select_gift(id)
     break
   assert(ui.gift_rows[side].size()==row+1)
  for row:int in range(1,4):ui.gift_lists[side].get_child(row).get_child(1).value=10*(side+1)+row
  assert(ui.add_actions[side].disabled)
 ui.options.west_chat.value=7
 ui.options.east_chat.value=9
 ui._save_values()
 print("FRAME rows ",app.split_config.gift_rows)
 assert(app.split_config.gift_rows[0][3].amount==13 and app.split_config.gift_rows[1][3].amount==23)
 assert(app.split_overlay==null and ui.viewport_links.is_empty() and app.campaign_overlay==null)
 assert(app._campaign_gift_link().is_empty() and app.campaign_overlay==null)
 for button:Button in ui.find_children("*","Button",true,false):assert(not button.text.to_lower().contains("kopyala"))
 assert(ui.gift_rows[0].size()==4 and ui.gift_rows[1].size()==4)
 await shot("eylemler")
 var donor:Dictionary={"type":"gift_effect","giftId":app.split_config.gift_rows[1][2].id,"repeatCount":2,"eventId":"demo"}
 app._live_event(donor)
 app._live_event(donor)
 for num:int in [1,2,1]:
  app._live_event({"type":"chat","username":"user"+str(num),"comment":str(num)})
 app._update_split(0.0)
 var revised:Dictionary=app.split_war.state()
 assert(revised.red.troops==1007 and revised.blue.troops==1053)
 ui._remove_gift(1,2)
 ui._save_values()
 assert(app.split_war.gift_rule(donor.giftId).x==-1)
 print("FRAME 8 gifts, repeated receipt, removal and chat pass")
 app.split_ui.toggle_panel()
 app._start_split_test(1000,1000)
 for j:int in 17:app._update_split(.1)
 assert(app.split_pilot._camera.current and app.split_pilot._camera.global_transform.is_equal_approx(opening_pose))
 app._castle_view(0)
 await shot("cikis")
 var team:Variant=app.split_visuals._teams[0]
 var guard:Variant=null
 for candidate:Variant in team.vanguard:
  if candidate.on_field and is_finite(candidate.deploy_born):
   guard=candidate
   break
 assert(guard!=null)
 var focus:Vector3=guard.point+Vector3.UP*.76
 var view:=Transform3D(Basis.IDENTITY,focus+Vector3(2.10,.50,1.2)).looking_at(focus)
 app._castle_view(-1)
 app.split_pilot.observe(view)
 app._update_split(.10)
 await shot("asker_modeli")
 app._castle_view(-1)
 app._menu_changed()
 for j:int in 125:app._update_split(.12)
 print("FRAME field ",team.visible_actors.size()," riflemen ",team.rifle_actors.size()," tanks ",team.totals.y)
 assert(team.visible_actors.size()>750 and team.rifle_actors.size()>1)
 app.split_pilot.observe(Transform3D(Basis.IDENTITY,Vector3(-10,4.5,14)).looking_at(Vector3(0,1,4)))
 for frame in 18:app._update_split(.10)
 await shot("cephe")
 var strides:Dictionary={}
 for actor in team.rifle_actors:
  strides[int(actor.rethink_at*30.0)]=true
 assert(strides.size()>=6)
 var mover:Variant=team.rifle_actors[0]
 mover.heading=0.0
 mover.aim_weight=0.0
 for movement:Vector3 in [Vector3.FORWARD,Vector3.BACK,Vector3.RIGHT,Vector3.LEFT]:
  for j in 8:RealmSplitVisuals._stride(mover,movement*.09,.033,.09)
  assert(mover.stride_direction.dot(Vector2(-movement.z,movement.x))>.9)
 var neighbour:Variant=team.rifle_actors[1]
 var sample_origin:=Vector3(5.12,0,0)
 var clearance_grid:Dictionary=team.spacing.duplicate()
 team.spacing.clear()
 neighbour.spacing_point=sample_origin+Vector3.RIGHT*.29
 team.spacing[app.split_visuals._spacing_key(neighbour.spacing_point)]=neighbour
 assert(app.split_visuals._clearance(team,mover,sample_origin).x<-.3)
 assert(app.split_visuals._clearance(team,mover,sample_origin+Vector3.BACK*2)==Vector3.ZERO)
 team.spacing=clearance_grid
 print("STEP independent=",strides.size()," side, back, forward and clearance OK")
 for team_view in app.split_visuals._teams:
  for ship in team_view.escorts:
   assert(app.terrain.region_at(ship.position.x,ship.position.z)==0)
   assert(absf(ship.position.z-team_view.ship_center.z)>30.0 or absf(ship.position.x-team_view.ship_center.x)>24.0)
 app._start_split_test(500000,500000)
 assert(app.split_pilot._camera.current and app.split_pilot._camera.global_transform.is_equal_approx(opening_pose))
 var laps:Array[float]=[]
 for i in 95:
  var start:=Time.get_ticks_usec()
  app._update_split(.03)
  await RenderingServer.frame_post_draw
  if i>=5:laps.append((Time.get_ticks_usec()-start)/1000.0)
 laps.sort()
 print("LOADTEST 500k x 2 process+draw ms median=",laps[45]," p95=",laps[85]," hp=",app.split_test_war.state().red.castle_hp)
 await shot("milyon")
 app._split_presentation_changed("split_graphics",0)
 app._start_split_test(1000000,1000000)
 assert(app.split_test_war.state().red.troops==1000000)
 for i in 10:app._update_split(.06)
 for squad in app.split_visuals._teams:
  assert(squad.totals.x<=1050 and squad.near_guards.visible_instance_count<=24 and squad.mid_guards.visible_instance_count<=48)
 app._split_presentation_changed("split_graphics",3)
 print("LOADTEST 1M x 2 pass")

 app._start_split_test(1000000,3000000)
 await shot("oylar")
 for side:int in 2:
  var card:Dictionary=app.split_ui.team_cards[side]
  var count:Label=card.troops
  assert(count.text==["1.000.000","3.000.000"][side])
  assert(card.prompt.text==["1 yaz","2 yaz"][side])
  assert(count.get_theme_font("font").get_string_size(count.text,HORIZONTAL_ALIGNMENT_LEFT,-1,count.get_theme_font_size("font_size")).x<=count.size.x)
  assert(not count.get_global_rect().intersects(card.prompt.get_global_rect()))
 print("STEP grouped vote totals, separate prompts OK")
 app._start_split_test(0,100000)
 for i:int in 450:
  app._update_split(.1)
  if app.split_test_war.state().hold_team==2:break
 assert(app.split_test_war.state().hold_team==2)
 var previous_line:float=app.split_visuals._live_front_x
 app._add_split_test_troops(200000,0)
 for i:int in 65:app._update_split(.1)
 var relief:Dictionary=app.split_test_war.state()
 print("RELIEF start=",previous_line," end=",app.split_visuals._live_front_x," survivors=",relief.red.troops," vs ",relief.blue.troops)
 assert(relief.red.troops>relief.blue.troops and relief.blue.troops>0 and app.split_visuals._live_front_x>previous_line+6.)
 assert(relief.hold_team==0 and relief.red.castle_hp==1000000 and app.castle_focus==-1)
 app._castle_view(-1)
 app.split_pilot.overview()
 await shot("takviye")
 app._start_split_test(389158667,0)
 for j:int in 1300:
  app._update_split(.1)
  if app.split_test_war.state().hold_team!=0:break
 assert(app.split_test_war.state().hold_team==1)
 print("SIEGE at ",app.split_test_war.state().phase_elapsed)
 for j:int in 15:app._update_split(.1)
 assert(app.split_test_war.state().blue.castle_hp==800000 and app.split_test_war.state().hold_remaining==6.0)
 assert(ui.team_cards[1].hp.text=="KIRMIZI   800.000 HP" and is_equal_approx(ui.team_cards[1].bar.ratio,.8))
 for actor in team.visible_actors:
  assert(actor.point.x<=app.split_visuals.gates[1].x-16.0)
 assert(app.split_visuals._siege_cursor>0)
 var fallen:Node3D=app.split_visuals.castles[1]
 await create_timer(.53).timeout
 assert(fallen._crack_cursor>0 and fallen._health>.79)
 await shot("kusatma")
 for j:int in 7:
  for k:int in 3:app._update_split(.25)
  await create_timer(.46).timeout
 print("SIEGE last salvo hp=",app.split_test_war.state().blue.castle_hp," sounds=",fallen._stone_cursor," hold=",app.split_test_war.state().hold_team)
 assert(app.split_test_war.state().blue.castle_hp==100000 and fallen._stone_cursor>0)
 await shot("sur")
 for j:int in 3:app._update_split(.25)
 assert(app.split_test_war.state().blue.castle_hp==0)
 await create_timer(.24).timeout
 assert(app.split_ui.result_notice._active.winner==1)
 assert(app.split_pilot._victory_age>=0. and app.split_pilot._camera.current)
 var crown:Node3D=fallen._model.get_node("Crown")
 var start_y:float=crown.position.y
 app.split_ui.toggle_panel()
 var frozen:float=app.split_pilot._victory_age
 for i:int in 4:await process_frame
 assert(frozen==app.split_pilot._victory_age and crown.position.y==start_y)
 app.split_ui.toggle_panel()
 app._update_split(0.)
 assert(app.split_ui.result_card.visible)
 var cracks:int=fallen._crack_cursor
 var hits:int=fallen._stone_cursor
 assert(app.terrain.material.get_shader_parameter("split_frontline")>app.terrain.width*.5)
 var green:Dictionary=app.split_ui.team_cards[0]
 assert(absf(green.wins.get_global_rect().end.x-green.bar.get_global_rect().end.x)<1.5)
 await shot("balta")
 await create_timer(.80).timeout
 assert(fallen._smoke.visible_instance_count>=10 and fallen._fire.visible_instance_count==5)
 assert(crown.visible and crown.position.y<start_y and crown.position.y>1.)
 await shot("kubbe")
 for i:int in 260:
  if app.split_pilot._victory_age<0. or app.split_pilot._victory_age>3.12:break
  await process_frame
 print("SIEGE_FALL y=",crown.position.y," cracks=",cracks,"->",fallen._crack_cursor," hits=",hits,"->",fallen._stone_cursor)
 assert(fallen._crack_cursor>cracks)
 assert(fallen._stone_cursor>hits)
 assert(crown.position.y<1.2)
 await shot("enkaz")
 for i:int in 220:
  if app.split_pilot._victory_age<0.:break
  await process_frame
 var victory_height:float=app.split_pilot._camera.position.y
 assert(app.split_pilot._camera.global_transform.is_equal_approx(opening_pose))
 print("SIEGE_CAMERA opening_y=",opening_pose.origin.y," victory_y=",victory_height," fractures=",fallen._crack_cursor," impacts=",fallen._stone_cursor)
 assert(app.split_pilot._shock_power==0.)
 await shot("zafer")
 if app.split_test_war.state().red.wins!=1 or app.split_war.state().red.wins!=0:push_error("victory")
 app._update_split(2.05)
 assert(app.split_test_war.state().phase=="result" and app.split_ui.result_card.visible)
 assert(team.escorts.size()==4)
 for escort in team.escorts:assert(not escort.visible)
 var enter:=InputEventKey.new()
 enter.keycode=KEY_ENTER
 enter.pressed=true
 app.window_focused=true
 app._split_key_input(enter)
 assert(app.split_pilot._camera.current and app.split_pilot._camera.global_transform.is_equal_approx(opening_pose))
 var fresh:Dictionary=app.split_test_war.state()
 assert(fresh.phase=="battle" and fresh.red.wins==1 and fresh.red.castle_hp==1000000 and fresh.blue.castle_hp==1000000 and fresh.red.troops==1000 and fresh.blue.troops==1000)
 assert(fresh.blue.tank==3)
 assert(is_zero_approx(app.terrain.material.get_shader_parameter("split_frontline")))
 for escort in team.escorts:assert(escort.visible)
 assert(fallen._smoke.visible_instance_count==0 and fallen._fire.visible_instance_count==0)
 assert(is_equal_approx(crown.position.y,4.78))
 assert(fallen._rubble.visible_instance_count==0 and fallen._crack_cursor==0)
 for voice:AudioStreamPlayer3D in fallen._stone_players+fallen._crack_players:assert(not voice.playing)
 await shot("yenitur")
 app._start_split_test(0,1000000)
 for j:int in 750:
  app._update_split(.1)
  if app.split_test_war.state().phase=="result":break
 assert(app.split_test_war.state().winner==2)
 assert(app.terrain.material.get_shader_parameter("split_frontline") < -app.terrain.width*.5)
 var notice:Control=app.split_ui.result_notice
 assert(app.split_pilot._victory_pose(1.).origin.x<0. and app.split_pilot._victory_age>=0.)
 assert(notice._active.winner==2 and notice._active.province==1)
 await create_timer(.27).timeout
 await shot("balta_kirmizi")
 var red:Dictionary=app.split_ui.team_cards[1]
 assert(absf(red.wins.global_position.x-red.bar.global_position.x)<1.5 and red.earned.visible)
 app.split_ui.toggle_panel()
 app.split_ui.panel_reset.pressed.emit()
 assert(not app.split_ui.panel.visible and app.split_test_war.state().blue.wins==1)
 assert(is_zero_approx(app.terrain.material.get_shader_parameter("split_frontline")))
 assert(app.split_pilot._victory_age<0.)
 for i:int in 20:app.split_pilot._process(.05)
 assert(app.split_pilot._camera.global_transform.is_equal_approx(opening_pose))
 app._stop_split_test()
 assert(app.split_pilot._camera.global_transform.is_equal_approx(opening_pose))
 print("SIEGE_REVIEW_OK")
 app.queue_free()
 await create_timer(.55).timeout
 quit()
