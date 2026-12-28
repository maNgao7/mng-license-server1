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
 var pilot:Variant=app.split_pilot
 var field:Variant=app.split_visuals
 pilot.set_process(false)
 app._start_split_test(1000,1000)
 for i in 76:app._update_split(.1)
 app._castle_view(-1)
 pilot.overview()
 pilot.set_controls_enabled(true)
 var team:Variant=field._teams[0]
 var actor:Variant=team.visible_actors[0]
 var shooter:=RealmSplitVisuals.InfantrySlot.new()
 for i:int in 30:
  assert(RealmSplitVisuals._take_round(shooter,1.+i*.1))
 assert(shooter.rounds==0)
 assert(not RealmSplitVisuals._take_round(shooter,4.05))
 assert(RealmSplitVisuals._take_round(shooter,6.) and shooter.rounds==29)
 print("PILOT magazine capacity, reload and reserve OK")
 var engine:=_capture(RealmBattleAudio.PILOT_ENGINE_BUS)
 var gun:=_capture(RealmBattleAudio.PILOT_FIRE_BUS)
 for kind:int in 4:
  var unit:Variant=[actor,team.tanks[0],team.helicopters[0],team.jets[0]][kind]
  assert(field.control_unit({"unit":unit,"unit_kind":kind,"side":0}))
  pilot._begin_control(field.controlled_state())
  pilot._yaw=-PI*.5
  pilot._pitch=-.15
  pilot._follow_time=1.
  app._update_split(.04)
  pilot.set_controls_enabled(true)
  for j:int in 36:pilot._process(.016)
  app._update_split(.05)
  pilot._process(.016)
  assert(pilot._sight.kind==kind)
  if kind!=1:
   var old_mode:=Input.mouse_mode
   Input.mouse_mode=Input.MOUSE_MODE_CAPTURED
   _button(pilot,MOUSE_BUTTON_RIGHT,true)
   assert(not pilot._scoped and not pilot._sight.scoped)
   _button(pilot,MOUSE_BUTTON_RIGHT,false)
   Input.mouse_mode=old_mode
  if kind==0:
   assert(actor.pose_slot>=0)
   actor.trigger_at=-1.
   actor.rounds=30
   actor.reload_until=-1.
  else:
   assert(unit.model.visible)
  pilot._cockpit.clear()
  engine.clear_buffer()
  gun.clear_buffer()
  for sample:int in 4:pilot._cockpit.set_unit(kind,.8,.075)
  if kind==1:assert(pilot._cockpit._loops[4].playing)
  var fx:Variant=field._effects
  var idx:int=fx._cursor
  var ring:int=fx._backblast_cursor
  assert(pilot._try_fire(kind))
  if kind==1:assert(fx._backblast_cursor!=ring)
  assert(not pilot._try_fire(kind))
  if kind==1:assert(is_zero_approx(fx._shots[idx].arc))
  await process_frame
  # Wait for the audio mixer itself, even on the first shader compilation frame.
  var end:=Time.get_ticks_msec()+1600
  while mini(engine.get_frames_available(),gun.get_frames_available())<9000 and Time.get_ticks_msec()<end:
   await process_frame
  print("PILOT frames ",engine.get_frames_available()," / ",gun.get_frames_available())
  var motor_peak:=_peak(engine)
  var gun_peak:=_peak(gun)
  print("PILOT ",kind," movement peak=",motor_peak," shot peak=",gun_peak)
  if motor_peak<.00005 or gun_peak<.00005:
   push_error("Silent channel for %d"%kind)
   quit(1)
   return
  pilot._process(.016)
  await shot(["piyade","tank","helikopter","jet"][kind])
  if kind==1:await _tank_scope(pilot,field,unit)
  if kind==2:
   var original:Vector3=unit.model.position
   for bay:int in [1,2]:
    var entry:Vector3=field.castles[0].position+Vector3(2.25*1.54-10.,.19,-(12.5+(bay+.5)*6.9)*1.54)
    unit.model.position=entry
    for n:int in 40:
     field.move_controlled(Vector3(.5,0,0),-PI*.5)
     if n==19:field.move_controlled(Vector3.ZERO,-PI*.5,3.)
    print("ARCH ",bay," ",entry," -> ",unit.model.position)
    assert(unit.model.position.x>entry.x+19. and unit.model.position.y<1.7)
   unit.model.position=original
  if kind==0:
   assert(actor.rounds==29)
   assert(field.reload_controlled() and not field.reload_controlled())
   actor.reload_until=-1.
   actor.trigger_at=-1.
   var rival:Variant=field._teams[1].visible_actors[0]
   field._pending_impacts.clear()
   rival.point=actor.point+Vector3.RIGHT*7.
   rival.health=3
   var origin:Vector3=field.to_global(actor.point+Vector3.UP*.98)
   var ray:Vector3=origin.direction_to(field.to_global(rival.point+Vector3.UP*.86))
   assert(field.fire_controlled(origin,ray,field.battle_elapsed()))
   assert(pilot._sight.hit_time==0. and rival.health==3)
   field._resolve_impacts(field.battle_elapsed()+.3)
   assert(pilot._sight.hit_time>0. and not pilot._sight.lethal and rival.health==2)
   await shot("isabet")
   print("PILOT delayed hit marker OK")
 pilot._cockpit.clear()
 field.control_unit({})
 # Exercise the last three individual losses on a running field, with a
 # specific surviving tank that must keep its instance, location and HP.
 app._start_split_test(300,0)
 for j:int in 40:app._update_split(.1)
 var sim:RealmSplitWar=app.split_test_war
 var tank:Variant=team.tanks[0]
 assert(tank.model.visible and not tank.destroyed)
 var original_hp:float=tank.health
 var serial:int=tank.generation
 sim.field_loss(0,0,297)
 app._update_split(.08)
 assert(team.visible_actors.size()==3)
 var initial:int=team.fallen_total
 for n:int in 3:
  var target:Variant=team.visible_actors[0]
  var event:Dictionary={"due":0.,"unit":target,"side":0,"kind":0,"damage":10.}
  field._pending_impacts.append(event)
  field._pending_impacts.append(event)
  field._resolve_impacts(field.battle_elapsed())
  app._update_split(.08)
  app._update_split(.08)
  assert(sim.troop_count(0)==2-n and team.visible_actors.size()==2-n)
  assert(team.fallen_total==initial+n+1)
  assert(tank==team.tanks[0] and tank.model.visible and not tank.destroyed and tank.generation==serial and tank.health==original_hp)
 assert(sim.state().red.tank==1 and sim.state().red.jet==1 and sim.state().red.helicopter==1)
 print("PILOT 3 individual losses, armor identity and support preserved")
 for bus:StringName in [RealmBattleAudio.PILOT_ENGINE_BUS,RealmBattleAudio.PILOT_FIRE_BUS]:
  var channel:=AudioServer.get_bus_index(bus)
  AudioServer.remove_bus_effect(channel,AudioServer.get_bus_effect_count(channel)-1)
 app.queue_free()
 await create_timer(.55).timeout
 print("PILOT PASS")
 quit()

func _button(pilot:RealmSplitPilot,button:MouseButton,down:bool)->void:
 var event:=InputEventMouseButton.new()
 event.button_index=button
 event.pressed=down
 pilot._unhandled_input(event)

func _tank_scope(pilot:RealmSplitPilot,field:RealmSplitVisuals,tank:RealmSplitVisuals.VehicleSlot)->void:
 var previous_mode:=Input.mouse_mode
 Input.mouse_mode=Input.MOUSE_MODE_CAPTURED
 var camera:=pilot._camera
 var fov:=camera.fov
 var zoom:=pilot._zoom_target
 assert("Sağ tuş" in pilot._hint.text)
 pilot.spectator_only=false
 _button(pilot,MOUSE_BUTTON_RIGHT,true)
 assert(not pilot._scoped)
 pilot.spectator_only=true
 pilot._pitch=-.035
 for i:int in 20:pilot._process(.06)
 _button(pilot,MOUSE_BUTTON_RIGHT,true)
 _button(pilot,MOUSE_BUTTON_WHEEL_UP,true)
 var motion:=InputEventMouseMotion.new()
 motion.relative=Vector2(45.,-15.)
 var yaw:=pilot._yaw
 pilot._unhandled_input(motion)
 pilot._process(.016)
 assert(pilot._scoped and pilot._sight.scoped and camera.fov<fov*.5)
 assert(RealmBattleAudio._scoped)
 assert(is_equal_approx(pilot._yaw,yaw-.0023*45./3.) and pilot._pitch>-.035)
 assert(is_equal_approx(pilot._zoom_target,zoom))
 var axis:Vector3=-camera.global_basis.z
 assert(axis.dot(tank.muzzle.global_basis.z.normalized())>.99999)
 var tip:=camera.unproject_position(tank.muzzle.global_position)
 var center:=root.get_visible_rect().size*.5
 assert(absf(tip.x-center.x)<2. and tip.y>center.y*1.35 and tip.y<center.y*1.88)
 await shot("tank_durbun")
 var fx:=field._effects
 var idx:int=fx._cursor
 _button(pilot,MOUSE_BUTTON_LEFT,true)
 pilot._process(.016)
 _button(pilot,MOUSE_BUTTON_LEFT,false)
 var shell:=fx._shots[idx]
 assert(fx._cursor!=idx and is_zero_approx(shell.arc))
 assert(field.to_global(shell.origin).is_equal_approx(tank.muzzle.global_position))
 assert(camera.global_position.direction_to(field.to_global(shell.target)).dot(axis)>.9999)
 assert(not pilot._try_fire(1))
 _button(pilot,MOUSE_BUTTON_RIGHT,false)
 assert(not pilot._scoped and not pilot._sight.scoped and is_equal_approx(camera.fov,fov))
 assert(not RealmBattleAudio._scoped)
 assert(camera.global_position.distance_to(tank.model.global_position)>5. and not pilot._hint.visible and not pilot._sight.show_ammo)
 _button(pilot,MOUSE_BUTTON_RIGHT,true)
 pilot._process(.016)
 assert(pilot._scoped and RealmBattleAudio._scoped)
 app.split_ui.toggle_panel()
 assert(not pilot.controls_enabled and not pilot._scoped and is_equal_approx(camera.fov,fov))
 assert(not RealmBattleAudio._scoped)
 app.split_ui.toggle_panel()
 assert(not pilot._scoped)
 pilot.set_controls_enabled(true)
 Input.mouse_mode=Input.MOUSE_MODE_CAPTURED
 _button(pilot,MOUSE_BUTTON_RIGHT,true)
 pilot._process(.016)
 assert(pilot._scoped and RealmBattleAudio._scoped)
 var released:=pilot.toggle_control()
 assert(released and not RealmBattleAudio._scoped)
 assert(not pilot._scoped and not pilot._sight.scoped and is_equal_approx(camera.fov,fov))
 Input.mouse_mode=previous_mode
 print("PILOT tank scope aim, muzzle, fire, release, panel and exit OK")

func _capture(bus:StringName)->AudioEffectCapture:
 var capture:=AudioEffectCapture.new()
 capture.buffer_length=.6
 var id:=AudioServer.get_bus_index(bus)
 assert(id>=0)
 AudioServer.add_bus_effect(id,capture)
 return capture
func _peak(capture:AudioEffectCapture)->float:
 var value:=.0
 for frame:Vector2 in capture.get_buffer(capture.get_frames_available()):
  value=maxf(value,frame.abs().x)
 return value
