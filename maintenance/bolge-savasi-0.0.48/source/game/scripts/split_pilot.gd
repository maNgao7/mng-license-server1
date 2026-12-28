extends Node3D
class_name RealmSplitPilot

const FieldEffects=preload("res://scripts/split_battle_effects.gd")
const AIM_COLOR:=Color("fff3dd")
const SELECT_COLOR:=Color("ffcf70")
const AIM_RANGE: float=105.0
const JET_CRUISE:=38.0
const JET_TURN_RATE:=1.8
const TRACK_GAUGE:=2.4
const JUMP_SPEED:=6.6
const JUMP_GRAVITY:=20.0
const JET_PITCH_LIMIT:=.62

var active:=false
var spectator_only:=false
var _return_time:=-1.
var _return_pose:Transform3D
var _free_velocity:=Vector3.ZERO
var _dolly:=0.0
var _victory_age:=-1.0
var _victory_focus:=Vector3.ZERO
var _victory_side:=1.0
const FALL_HOLD:=2.85
const PULL_BACK:=2.55
var _victory_from:Transform3D
var _shock_camera:Camera3D
var _shock_time:=0.
var _shock_power:=0.
var _shock_pan:=0.
var _shock_cooldown:=0.
var controls_enabled:=false
var _terrain:RealmTerrain
var _traveler:RealmTraveler
var _visuals:RealmSplitVisuals
var _camera:Camera3D
var _listener:AudioListener3D
var _traveler_listener:AudioListener3D
var _overlay:CanvasLayer
var _overlay_root:Control
var _hint:Label
const Cockpit=preload("res://scripts/siege_cockpit_audio.gd")
const Sight=preload("res://scripts/siege_sight.gd")
const CADENCE:=[RealmSplitVisuals.FIRE_GAP,1.14,.159,1.08]
var _sight:=Sight.new()
var _cockpit:=Cockpit.new()
var _speed_ratio:=.0
var _kick:=.0
var _tap:=false
var _yaw:=0.0
var _pitch:=-.10
var _fire_ready:=0.0
var _traveler_was_visible:=true
var _horse_was_visible:=false
var _aim_refresh_remaining:float=0.0
var _controlled_kind:int=-1
var _velocity:=Vector3.ZERO
var _crouch_held:=false
var _sprint_held:=false
var _jump_pending:=false
var _crouch:=0.0
var _jump_height:=0.0
var _jump_speed:=0.0
var _follow_anchor:=Vector3.ZERO
var _tracks:=Vector2.ZERO
var _jet_speed:=JET_CRUISE
var _jet_rate:=0.0
var _jet_mouse:=0.0
var _jet_return:=0.0
var _bank:=0.0
var _entry_angles:=Vector2.ZERO
var _entry_distance:=0.0
var _follow_time:=0.0
var _follow_zoom:=1.0
var _zoom_target:=1.0
var _scoped:=false
var _chase_fov:float
var _chase_pose:Transform3D

func setup(terrain:RealmTerrain,traveler:RealmTraveler,visuals:RealmSplitVisuals)->void:
 _terrain=terrain
 _traveler=traveler
 _visuals=visuals
 for fort in visuals.castles:fort.connect("masonry_landed",_stone_strike)
 add_child(_cockpit)
 _visuals._effects.cockpit_enabled=true
 _visuals.player_hit.connect(_sight.hit)
 _camera=Camera3D.new()
 _camera.name="SplitFreeFlightCamera"
 _camera.fov=traveler.camera.fov
 _camera.near=.12
 _camera.far=2600.0
 add_child(_camera)
 _camera.current=false
 _listener=AudioListener3D.new()
 _camera.add_child(_listener)
 for child:Node in _traveler.camera.get_children():
  if child is AudioListener3D:_traveler_listener=child;break
 _overlay=CanvasLayer.new()
 _overlay.layer=60
 add_child(_overlay)
 _build_overlay()

func _build_overlay()->void:
 _overlay_root=Control.new()
 _overlay_root.mouse_filter=Control.MOUSE_FILTER_IGNORE
 _overlay.add_child(_overlay_root)
 _overlay_root.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
 _hint=Label.new()
 _hint.mouse_filter=Control.MOUSE_FILTER_IGNORE
 _overlay_root.add_child(_hint)
 _hint.anchor_left=.5
 _hint.anchor_right=.5
 _hint.anchor_top=1.0
 _hint.anchor_bottom=1.0
 _hint.offset_left=-540.0
 _hint.offset_right=540.0
 _hint.offset_top=-82.0
 _hint.offset_bottom=-20.0
 _hint.horizontal_alignment=HORIZONTAL_ALIGNMENT_CENTER
 _hint.vertical_alignment=VERTICAL_ALIGNMENT_CENTER
 _hint.add_theme_font_size_override("font_size",18)
 _hint.add_theme_color_override("font_color",Color("f3e7ce"))
 _hint.add_theme_color_override("font_outline_color",Color("10202c"))
 _hint.add_theme_constant_override("outline_size",5)
 _hint.add_theme_color_override("font_shadow_color",Color(0.025,0.045,0.055,.92))
 _hint.add_theme_constant_override("shadow_offset_x",2)
 _hint.add_theme_constant_override("shadow_offset_y",2)
 _overlay_root.add_child(_sight)
 _set_overlay_visible(false)

func _set_overlay_visible(enabled:bool)->void:
 if is_instance_valid(_overlay_root):_overlay_root.visible=enabled

func _show_hint(message:String)->void:
 _hint.visible=not spectator_only and not _sight.scoped
 _sight.show_ammo=not spectator_only
 if _hint.text!=message:_hint.text=message

func _set_crosshair_color(tint:Color)->void:
 _sight.free_color=tint
 _sight.queue_redraw()

func _unit_name(kind:int)->String:
 match kind:
  FieldEffects.TANK:return "Tank"
  FieldEffects.ROTOR:return "Helikopter"
  FieldEffects.JET:return "Jet"
  _:return "Piyade"

func _show_free_hint(action:String="Nişan al ve E ile seç · Boşluğa bakıp E ile karaktere dön")->void:
 if spectator_only:
  if action.begins_with("Nişan "):action="E  Birim seç     ·     1 / 2  Kaleler     ·     3  Cephe"
  _show_hint("%s\nWASD  Gez     ·     Tekerlek  Yakınlaş     ·     Boşluk / Ctrl  Yükseklik     ·     B  Menü"%action)
  return
 _show_hint("SERBEST KAMERA · %s\nWASD hareket · Fare bakış · Boşluk/Ctrl yüksel/alçal · Shift hız · B menü"%action)

func _show_unit_hint(kind:int)->void:
 var look:="WASD hareket · Shift koş · R şarjör değiştir"
 match kind:
  FieldEffects.RIFLE:
   if spectator_only:look="WASD hareket · Ctrl çömel · Shift koş · Boşluk zıpla · R şarjör"
  FieldEffects.TANK:
   look="W/S sür · A/D gövdeyi çevir · Shift hız · Fare taret"
   if spectator_only:look+=" · Sağ tuşu basılı tutarak nişan al"
  FieldEffects.ROTOR:look="WASD uç · Shift hız · Boşluk yüksel · Ctrl alçal"
  FieldEffects.JET:
   look="Otomatik uçuş · Fare veya A/D dön · W/S hız · Shift turbo · Boşluk/Ctrl irtifa"
   if spectator_only:look="Fare yön ve irtifa · A/D dön · W/S hız · Shift turbo · Boşluk/Ctrl irtifa"
 _show_hint("%s · %s\nTekerlek kamera · Sol tık ateş · E serbest kamera · B menü"%[_unit_name(kind).to_upper(),look])

func _pick_aimed_unit()->Dictionary:
 return _visuals.pick_unit_on_ray(_camera.global_position,-_camera.global_basis.z,AIM_RANGE)

func _refresh_aim_hint(delta:float)->void:
 _aim_refresh_remaining-=delta
 if _aim_refresh_remaining>0.0:return
 _aim_refresh_remaining=.12
 var target:Dictionary=_pick_aimed_unit()
 if target.is_empty():
  _set_crosshair_color(AIM_COLOR)
  _show_free_hint()
 else:
  var team:String="Yeşil" if int(target.get("side",0))==0 else "Kırmızı"
  _set_crosshair_color(SELECT_COLOR)
  _show_free_hint("%s %s · E ile kontrol et"%[team,_unit_name(int(target.unit_kind))])

func _clear_shock()->void:
 if is_instance_valid(_shock_camera):
  _shock_camera.h_offset=0.
  _shock_camera.v_offset=0.
 _shock_camera=null
 _shock_power=0.

func _stone_strike(point:Vector3,weight:float)->void:
 if not spectator_only or _shock_cooldown>0.:return
 var view:=get_viewport().get_camera_3d()
 if not is_instance_valid(view):return
 var local:=view.to_local(point)
 var distance:=local.length()
 var power:=weight*(1.-smoothstep(14.,103.,distance))
 if power<.035:return
 _clear_shock()
 _shock_camera=view
 _shock_time=0.
 _shock_cooldown=.85
 _shock_power=power*clampf(distance*.0032,.011,.145)*tan(deg_to_rad(view.fov*.5))
 _shock_pan=clampf(local.x/maxf(distance,1.),-1.,1.)

func _shake_step(dt:float)->void:
 _shock_cooldown=maxf(0.,_shock_cooldown-dt)
 if _shock_power<=0.:return
 _shock_time+=dt
 if not is_instance_valid(_shock_camera) or not _shock_camera.current or _shock_time>=.19:
  _clear_shock()
  return
 # One impact and a return to centre. Ignore the trailing shower of chips.
 var u:=_shock_time/.19
 var pulse:=_shock_power*sin(PI*u)*(1.-u)*1.56
 _shock_camera.v_offset=-pulse
 _shock_camera.h_offset=pulse*_shock_pan*.34


func observe(from:Transform3D)->void:
 _clear_shock()
 _set_scoped(false)
 _victory_age=-1.0
 _return_time=-1.
 _free_velocity=Vector3.ZERO
 _hint.offset_top=-97.0
 _hint.offset_bottom=-39.0
 if not active:toggle_mode()
 if not _visuals.controlled_state().is_empty():_visuals.control_unit({})
 _reset_infantry()
 _controlled_kind=-1
 _dolly=0
 _camera.global_transform=from
 _yaw=_camera.global_rotation.y
 _pitch=clampf(_camera.global_rotation.x,-1.38,.65)
 _camera.make_current()
 _listener.make_current()
 _show_free_hint()

func victory_view(fallen:int,show_fall:bool)->void:
 _set_scoped(false)
 _victory_from=get_viewport().get_camera_3d().global_transform
 _victory_side=1.0 if fallen==0 else -1.0
 _victory_focus=_visuals.castles[fallen].global_position+Vector3(0,9.5,-4.0)
 # Do not replay destruction when a completed round is reopened.
 observe(_victory_pose(0.0 if show_fall else FALL_HOLD+PULL_BACK))
 if show_fall:_victory_age=0.0

func _victory_pose(age:float)->Transform3D:
 var aspect:=maxf(1.0,get_viewport().get_visible_rect().size.aspect())
 var center:=_terrain.to_global(Vector3(1.5,0.,-4.))
 var lens:=tan(deg_to_rad(_camera.fov*.5))
 var end:=_overview_pose().origin
 var zoom:=smoothstep(0.,FALL_HOLD,age)
 var push:=Vector3(_victory_side*(36.0-6.0*zoom),11.0-2.0*zoom,7.5+3.0*zoom)
 var start:=_victory_focus+push*(maxf(1.,1.48/aspect)/lens)
 var pull:=smoothstep(FALL_HOLD,FALL_HOLD+PULL_BACK,age)
 var eye:=start.lerp(end,pull)+Vector3.UP*(12.*sin(PI*pull))
 var pose:=Transform3D(Basis.IDENTITY,eye).looking_at(_victory_focus.lerp(center,pull),Vector3.UP)
 if age>=.76:return pose
 var entry:=smoothstep(0.,.76,age)
 var blended:=_victory_from.interpolate_with(pose,entry)
 var travel:=minf(36.,_victory_from.origin.distance_to(eye)*.24)
 blended.origin.y+=travel*sin(PI*entry)
 return blended

func _overview_pose()->Transform3D:
 if spectator_only:
  # The idle field, first wave and final victory shot share the same lens and anchor.
  var aspect:=maxf(1.,get_viewport().get_visible_rect().size.aspect())
  var span:=maxf(74.,130./aspect)
  var center:=_terrain.to_global(Vector3(1.5,0.,-4.))
  var eye:=center+Vector3(0,.694,.72).normalized()*(span/tan(deg_to_rad(_camera.fov*.5)))
  return Transform3D(Basis.IDENTITY,eye).looking_at(center,Vector3.UP)
 var point:=_terrain.to_global(Vector3(0,33.0,42.0))
 return Transform3D(Basis.IDENTITY,point).looking_at(_terrain.to_global(Vector3(0,1,0)),Vector3.UP)

func overview(smooth:=false)->void:
 if not smooth or _camera.global_transform.is_equal_approx(_overview_pose()):
  observe(_overview_pose())
  return
 _set_scoped(false)
 _return_pose=_camera.global_transform
 observe(_return_pose)
 _return_time=0.

func toggle_mode()->bool:
 if not active:
  if not is_instance_valid(_traveler) or not is_instance_valid(_traveler.camera):return false
  active=true
  _traveler_was_visible=_traveler.visual_root.visible
  _horse_was_visible=_traveler.horse.visible
  _camera.global_transform=_traveler.camera.global_transform
  _yaw=_camera.global_rotation.y
  _pitch=clampf(_camera.global_rotation.x,-1.0,.65)
  _camera.rotation=Vector3(_pitch,_yaw,0.0)
  _traveler.camera.current=false
  _camera.make_current()
  _listener.make_current()
  _traveler.visual_root.hide()
  _traveler.horse.hide()
  _controlled_kind=-1
  _aim_refresh_remaining=0.0
  _set_crosshair_color(AIM_COLOR)
  _show_free_hint()
  return true
 if not _visuals.control_unit({}):return false
 _set_scoped(false)
 active=false
 controls_enabled=false
 _controlled_kind=-1
 _camera.current=false
 var local:Vector3=_terrain.to_local(_camera.global_position)
 local.x=clampf(local.x,-_terrain.width*.5-3.0,_terrain.width*.5+3.0)
 local.z=clampf(local.z,-_terrain.depth*.5-3.0,_terrain.depth*.5+3.0)
 local.y=_terrain.travel_surface_height(local.x,local.z)+.2
 _traveler.global_position=_terrain.to_global(local)
 _traveler.velocity=Vector3.ZERO
 _traveler.yaw=_yaw
 _traveler.snap_camera()
 _traveler.camera.make_current()
 if is_instance_valid(_traveler_listener):_traveler_listener.make_current()
 else:_listener.clear_current()
 _traveler.visual_root.visible=_traveler_was_visible
 _traveler.horse.visible=_horse_was_visible
 _set_overlay_visible(false)
 return true

func toggle_control()->bool:
 if not active or not controls_enabled:return false
 _set_scoped(false)
 var current:Dictionary=_visuals.controlled_state()
 if not current.is_empty():
  if not _visuals.control_unit({}):return false
  _release_view()
  _aim_refresh_remaining=.5
  _show_free_hint("Birim bırakıldı · Nişan al ve E ile yeni birim seç")
  return true
 _controlled_kind=-1
 var target:Dictionary=_pick_aimed_unit()
 if target.is_empty():
  _aim_refresh_remaining=.5
  _set_crosshair_color(AIM_COLOR)
  _show_free_hint("Birim bulunamadı · Nişangâhı askere, tanka, jete veya helikoptere getir")
  return false
 if not _visuals.control_unit(target):return false
 var state:Dictionary=_visuals.controlled_state()
 if state.is_empty():
  _visuals.control_unit({})
  return false
 _begin_control(state)
 return true

func _begin_control(state:Dictionary)->void:
 _return_time=-1.
 _free_velocity=Vector3.ZERO
 _set_scoped(false)
 _reset_infantry()
 _follow_anchor=state.position
 _controlled_kind=int(state.kind)
 _velocity=Vector3.ZERO
 _tracks=Vector2.ZERO
 _jet_speed=JET_CRUISE
 _jet_rate=0.0
 _jet_mouse=0.0
 _jet_return=0.0
 _bank=0.0
 _dolly=0.0
 _fire_ready=0.0
 _kick=0.0
 _tap=false
 _speed_ratio=0.
 _yaw=_camera.rotation.y
 _pitch=_camera.rotation.x
 if _controlled_kind==FieldEffects.JET:
  # Aircraft models face +Z. Pilot yaw and the camera face -Z.
  _yaw=wrapf(float(state.get("heading",_yaw+PI))-PI,-PI,PI)
  # Picking a jet from overhead must not command a dive.
  _pitch=0.0 if spectator_only else clampf(_pitch,-.25,.12)
 _entry_angles=Vector2(_camera.rotation.x-_pitch,angle_difference(_yaw,_camera.rotation.y))
 _entry_distance=_camera.global_position.distance_to(state.position)
 _follow_time=0.0
 _follow_zoom=1.0
 _zoom_target=1.0
 _set_crosshair_color(AIM_COLOR)
 _show_unit_hint(_controlled_kind)

func _release_view()->void:
 _set_scoped(false)
 _reset_infantry()
 _controlled_kind=-1
 _yaw=_camera.rotation.y
 _pitch=_camera.rotation.x
 _camera.rotation.z=0.0
 _set_crosshair_color(AIM_COLOR)

func _clear_infantry_input()->void:
 _crouch_held=false
 _sprint_held=false
 _jump_pending=false

func _reset_infantry()->void:
 _clear_infantry_input()
 _crouch=0.0
 _jump_speed=0.0
 _jump_height=0.0

func set_controls_enabled(enabled:bool)->void:
 var next_enabled:bool=active and enabled
 if next_enabled and not controls_enabled:_aim_refresh_remaining=0.0
 if spectator_only and controls_enabled and not next_enabled:
  _clear_infantry_input()
  if _controlled_kind==FieldEffects.RIFLE:_velocity=Vector3.ZERO
 controls_enabled=next_enabled
 _set_overlay_visible(controls_enabled)
 if not controls_enabled:
  _tap=false
  _set_scoped(false)

func _set_scoped(enabled:bool)->void:
 if enabled==_scoped:return
 if enabled:
  if not spectator_only or _controlled_kind!=FieldEffects.TANK or not controls_enabled:return
  if _visuals.controlled_state().get("kind",-1)!=FieldEffects.TANK:return
  _chase_fov=_camera.fov
  _chase_pose=_camera.global_transform
  _camera.fov=rad_to_deg(2.*atan(tan(deg_to_rad(_chase_fov*.5))/Sight.MAGNIFICATION))
  _pitch=clampf(_pitch,-.28,.38) # GunPivot travel in move_controlled.
  _follow_time=maxf(_follow_time,.42)
 else:
  _camera.fov=_chase_fov
  _camera.global_transform=_chase_pose
 _scoped=enabled
 # Keep both HP bars legible above the optical mask.
 _overlay.layer=-1 if enabled else 60
 _hint.visible=not enabled and not spectator_only
 _sight.scoped=enabled
 _sight.queue_redraw()
 if not enabled:_cockpit.set_scoped(false)

func _gunner_view()->void:
 var tank:=_visuals._controlled_unit.get("unit") as RealmSplitVisuals.VehicleSlot
 if tank==null or not is_instance_valid(tank.muzzle):
  _set_scoped(false)
  return
 # CannonMuzzle looks down +Z. Keep the actual barrel lip two thirds of
 # the way down the lens, even with a custom chase FOV or turret recoil.
 var gun:=tank.muzzle.global_basis.orthonormalized()
 var height:=.25*.66*tan(deg_to_rad(_camera.fov*.5))
 var eye:=tank.muzzle.to_global(Vector3(0.,height,-.25))
 _camera.global_transform=Transform3D(Basis(-gun.x,gun.y,-gun.z),eye)

func _infantry_key(event:InputEventKey)->bool:
 if not spectator_only or not controls_enabled or _controlled_kind!=FieldEffects.RIFLE:return false
 var key:=event.physical_keycode if event.physical_keycode!=KEY_NONE else event.keycode
 match key:
  KEY_CTRL:
   if not event.echo:_crouch_held=event.pressed
  KEY_SHIFT:
   if not event.echo:_sprint_held=event.pressed
  KEY_SPACE:
   if event.pressed and not event.echo and _jump_height==0.0:_jump_pending=true
  _:return false
 return true

func _look(relative:Vector2)->void:
 if relative.length_squared()>.01:
  _return_time=-1.
 if _scoped:
  _yaw-=relative.x*.0023/Sight.MAGNIFICATION
  _pitch=clampf(_pitch-relative.y*.0018/Sight.MAGNIFICATION,-.28,.38)
  return
 if _controlled_kind==FieldEffects.JET:
  _jet_mouse=clampf(_jet_mouse-relative.x*.0023,-1.25,1.25)
 else:
  _yaw-=relative.x*.0023
 if spectator_only and _controlled_kind==FieldEffects.JET:
  _pitch=clampf(_pitch-relative.y*.0018,-JET_PITCH_LIMIT,JET_PITCH_LIMIT)
 else:
  _pitch=clampf(_pitch-relative.y*.0018,-1.38,.72)
 if _controlled_kind!=FieldEffects.JET and not spectator_only:
  _camera.rotation=Vector3(_pitch,_yaw,_camera.rotation.z)

func _unhandled_input(event:InputEvent)->void:
 if not active or not controls_enabled or Input.mouse_mode!=Input.MOUSE_MODE_CAPTURED:return
 if event is InputEventMouseButton and event.button_index==MOUSE_BUTTON_RIGHT and spectator_only and _controlled_kind==FieldEffects.TANK:
  _set_scoped(event.pressed)
  get_viewport().set_input_as_handled()
 elif event is InputEventKey and _infantry_key(event):
  get_viewport().set_input_as_handled()
 elif event is InputEventKey and event.pressed and not event.echo and event.keycode==KEY_R and _controlled_kind==0:
  if _visuals.reload_controlled():_cockpit.reload_rifle()
  get_viewport().set_input_as_handled()
 elif event is InputEventMouseMotion:
  _look(event.relative)
  get_viewport().set_input_as_handled()
 elif event is InputEventMouseButton and event.pressed and event.button_index in [MOUSE_BUTTON_WHEEL_UP,MOUSE_BUTTON_WHEEL_DOWN]:
  if _scoped:
   get_viewport().set_input_as_handled()
   return
  if not _visuals.controlled_state().is_empty():
   _zoom_target=clampf(_zoom_target*(.83 if event.button_index==MOUSE_BUTTON_WHEEL_UP else 1.20),.36,5.5)
  elif spectator_only:
   var step:=clampf(_camera.global_position.y*.19,1.25,24.0)
   _dolly=clampf(_dolly+(step if event.button_index==MOUSE_BUTTON_WHEEL_UP else -step),-64.0,64.0)
  else:
   _camera.fov=clampf(_camera.fov+(-5.0 if event.button_index==MOUSE_BUTTON_WHEEL_UP else 5.0),35.0,90.0)
  get_viewport().set_input_as_handled()
 elif event is InputEventMouseButton and event.pressed and event.button_index==MOUSE_BUTTON_LEFT:
  _tap=_controlled_kind>=0
  get_viewport().set_input_as_handled()

func _try_fire(kind:int)->bool:
 if _fire_ready>0.0:return false
 if not _visuals.fire_controlled(_camera.global_position,-_camera.global_basis.z,_visuals.battle_elapsed()):return false
 _fire_ready=CADENCE[kind]
 _sight.fired()
 _cockpit.fired(kind)
 if kind==0 and _visuals.controlled_state().get("rounds",1)==0:_cockpit.reload_rifle()
 _kick=minf(.022,_kick+float([.005,.019,.002,.006][kind]))
 return true

func _process(delta:float)->void:
 _shake_step(delta)
 if _scoped and Input.mouse_mode!=Input.MOUSE_MODE_CAPTURED:_set_scoped(false)
 if _return_time>=0. and active and _camera.current:
  var moving:=false
  if controls_enabled:
   for key:int in [KEY_W,KEY_A,KEY_S,KEY_D,KEY_SPACE,KEY_CTRL]:
    if Input.is_physical_key_pressed(key):moving=true
  if not moving:
   _return_time+=minf(.066,delta)
   var t:=smoothstep(0.,.84,_return_time)
   var pose:=_return_pose.interpolate_with(_overview_pose(),t)
   pose.origin.y+=minf(10.,_return_pose.origin.distance_to(pose.origin)*.24)*sin(t*PI)
   _camera.global_transform=pose
   _yaw=_camera.global_rotation.y
   _pitch=_camera.global_rotation.x
   if t>=1.:_return_time=-1.
   _cockpit.set_unit(-1,0.,delta)
   _sight.display(-1,.0,0,.0,.0,delta)
   return
  _return_time=-1.
 if _victory_age>=0.0:
  _victory_age+=minf(.066,delta)
  _camera.global_transform=_victory_pose(_victory_age)
  if _victory_age>=FALL_HOLD+PULL_BACK:_victory_age=-1.0
 delta=minf(.066,delta)
 _kick*=exp(-delta*15.)
 _fire_ready=maxf(0.0,_fire_ready-delta)
 if not active or not controls_enabled:
  # The battle keeps running under the menu. Finish an existing jump or
  # stand up without sampling any keys, moving the camera or firing.
  if active and spectator_only and _controlled_kind==FieldEffects.RIFLE and (_jump_height>0.0 or _crouch>0.0):
   _advance_infantry_pose(delta)
   _visuals.set_infantry_pose(_crouch,_jump_height)
  _cockpit.set_unit(-1,0.,delta)
  return
 var move:Vector2=Vector2(float(Input.is_physical_key_pressed(KEY_D))-float(Input.is_physical_key_pressed(KEY_A)),
  float(Input.is_physical_key_pressed(KEY_W))-float(Input.is_physical_key_pressed(KEY_S)))
 var fast:bool=Input.is_key_pressed(KEY_SHIFT)
 var vertical:float=float(Input.is_key_pressed(KEY_SPACE))-float(Input.is_key_pressed(KEY_CTRL))
 var state:Dictionary=_visuals.controlled_state()
 if state.is_empty():
  if _controlled_kind>=0:_control_lost()
  _cockpit.set_unit(-1,.0,delta)
  _sight.display(-1,.0,0,.0,.0,delta)
  var horizontal:=_camera_direction(move)
  var speed:=58.0 if fast else 24.0
  var destination:=_camera.global_position+(horizontal+Vector3.UP*vertical).normalized()*speed*delta if (horizontal+Vector3.UP*vertical).length_squared()>.001 else _camera.global_position
  if absf(_dolly)>.001:
   var shift:=_dolly*(1.0-exp(-delta*14.0))
   destination-=_camera.global_basis.z*shift
   _dolly-=shift
  var local:=_terrain.to_local(destination)
  local.x=clampf(local.x,-_terrain.width*.5-90.0,_terrain.width*.5+90.0)
  var limit:=maxf(185.0,246.0/tan(deg_to_rad(_camera.fov*.5))) if spectator_only else _terrain.depth*.5+120.0
  local.z=clampf(local.z,-limit,limit)
  local.y=clampf(local.y,_terrain.height_at(local.x,local.z)+1.2,limit if spectator_only else 180.0)
  _camera.global_position=_terrain.to_global(local)
  _camera.rotation=Vector3(_pitch,_yaw,0.0)
  _refresh_aim_hint(delta)
  return
 var kind:int=int(state.kind)
 var prior_position:Vector3=state.position
 if _controlled_kind!=kind:_begin_control(state)
 match kind:
  FieldEffects.JET:_fly_jet(state,move,vertical,fast,delta)
  FieldEffects.ROTOR:_fly_helicopter(state,move,vertical,fast,delta)
  FieldEffects.TANK:_drive_tank(state,move,fast,delta)
  _:_move_infantry(move,fast,delta)
 state=_visuals.controlled_state()
 if state.is_empty():
  _control_lost()
  return
 var step:Vector3=state.position-prior_position
 if spectator_only and kind==FieldEffects.RIFLE:
  # Vertical travel alone should not play footsteps or widen the sight.
  step.y=0.0
 var speed:=step.length()/maxf(.001,delta)
 if kind==1:speed=maxf(speed,absf(_tracks.x-_tracks.y)*1.45)
 _speed_ratio=clampf(speed/float([7.55,19.,54.,82.][kind]),0.,1.)
 _cockpit.set_unit(kind,_speed_ratio,delta)
 # set_unit resets the mix when selection and right-click share a frame.
 if _scoped:_cockpit.set_scoped(true)
 _follow_unit(state,delta)
 if (_tap or Input.is_mouse_button_pressed(MOUSE_BUTTON_LEFT)) and Input.mouse_mode==Input.MOUSE_MODE_CAPTURED:
  if _try_fire(kind):state=_visuals.controlled_state()
 _tap=false
 _sight.display(kind,_speed_ratio,int(state.get("rounds",0)),float(state.get("reload",0.))/RealmSplitVisuals.RELOAD_TIME,_fire_ready/CADENCE[kind],delta)

func _control_lost()->void:
 _visuals.control_unit({})
 _release_view()
 _aim_refresh_remaining=.75
 _show_free_hint("Birim kontrolü sona erdi · E ile başka birim seç")

func _camera_direction(move:Vector2)->Vector3:
 return Vector3(move.x,0.0,-move.y).normalized().rotated(Vector3.UP,_yaw)

func _advance_infantry_pose(delta:float)->void:
 if _jump_pending:
  _jump_speed=JUMP_SPEED
  _jump_pending=false
 if _jump_speed!=0.0 or _jump_height>0.0:
  _jump_height+=(_jump_speed-.5*JUMP_GRAVITY*delta)*delta
  _jump_speed-=JUMP_GRAVITY*delta
  if _jump_height<=0.0:
   _jump_height=0.0
   _jump_speed=0.0
 var low:=_crouch_held and _jump_height==0.0
 _crouch=move_toward(_crouch,1.0 if low else 0.0,delta*6.5)

func _move_infantry(move:Vector2,fast:bool,delta:float)->void:
 var sprint:bool
 if spectator_only:
  _advance_infantry_pose(delta)
  sprint=_sprint_held and not _crouch_held and not move.is_zero_approx()
 else:
  sprint=fast and move.y>0. and not Input.is_mouse_button_pressed(MOUSE_BUTTON_LEFT)
 var run_speed:=7.55 if sprint else 4.15
 if move.y<0.0:run_speed=4.6 if sprint else 2.58
 elif move.y==0.0:run_speed=6.1 if sprint else 3.28
 if spectator_only and _crouch_held:run_speed=1.85
 var target:=_camera_direction(move)*run_speed
 var accel:=13. if sprint else (19. if move.is_zero_approx() else 15.)
 _velocity=_velocity.lerp(target,1.-exp(-delta*accel))
 if _velocity.length_squared()<.001:_velocity=Vector3.ZERO
 if spectator_only:_visuals.set_infantry_pose(_crouch,_jump_height)
 _visuals.move_controlled(_velocity*delta,_yaw,.0,NAN,_pitch,delta)

func _drive_tank(state:Dictionary,move:Vector2,fast:bool,delta:float)->void:
 # Left/right track speeds in m/s. Opposite tracks pivot in place.
 var speed:=(_tracks.x+_tracks.y)*.5
 var limit:=19.0 if fast else 10.0
 if move.y<0.0:limit*=.45
 var bias:=move.x*lerpf(1.95,.72,clampf(absf(speed)/19.0,0.0,1.0))
 var drive:=move.y*(limit-absf(bias))
 var target:=Vector2(drive+bias,drive-bias)
 var braking:=absf(drive)<absf(speed) or speed*drive<0.0
 _tracks=_tracks.move_toward(target,delta*(17.0 if braking else 9.5))
 var turn:=(_tracks.y-_tracks.x)*delta/TRACK_GAUGE
 var hull:=float(state.get("heading",_yaw+PI))
 var distance:=(_tracks.x+_tracks.y)*.5*delta
 var forward:=Basis(Vector3.UP,hull+turn*.5).z
 _visuals.move_controlled(forward*distance,_yaw,0.0,hull+turn,_pitch)

func _fly_helicopter(state:Dictionary,move:Vector2,vertical:float,fast:bool,delta:float)->void:
 # Keep momentum in world space when the pilot looks around.
 var target:=_camera_direction(move)*(54.0 if fast else 27.0)
 if not spectator_only:target.y=vertical*(22.0 if fast else 12.0)
 var previous_y:=_velocity.y
 _velocity=_velocity.lerp(target,1.0-exp(-delta*3.8))
 if spectator_only:
  # Keep horizontal inertia, but arrest descent promptly on Ctrl release.
  var climb:=vertical*(16.0 if fast else 6.0)
  _velocity.y=lerpf(previous_y,climb,1.0-exp(-delta*(9.0 if vertical!=0.0 else 15.0)))
 var heading:=float(state.get("heading",_yaw+PI))-PI
 var yaw:=lerp_angle(heading,_yaw,1.0-exp(-delta*6.0))
 var local_velocity:=_velocity.rotated(Vector3.UP,-yaw)
 _bank=clampf(local_velocity.x*.009,-.32,.32)
 _move_aircraft(_velocity*delta,yaw,clampf(-local_velocity.z*.006,-.21,.21))

func _fly_jet(state:Dictionary,move:Vector2,vertical:float,fast:bool,delta:float)->void:
 var point:=_visuals.to_local(state.position)
 var throttle:=58.0 if move.y>0.0 else JET_CRUISE
 if fast:throttle=82.0
 if move.y<0.0:throttle=22.0
 var mouse_rate:=clampf(_jet_mouse*6.0,-JET_TURN_RATE,JET_TURN_RATE)
 _jet_mouse=move_toward(_jet_mouse,0.0,absf(mouse_rate)*delta)
 var turn_rate:=clampf(mouse_rate-move.x*JET_TURN_RATE,-JET_TURN_RATE,JET_TURN_RATE)
 # Look past the turning radius. Keep the same turn side through a corner,
 # but give steering back as soon as the pilot has a clear inward heading.
 var ahead:=point-Basis(Vector3.UP,_yaw).z*(_jet_speed*.82+6.0)
 var at_edge:=not ahead.is_equal_approx(_visuals._airspace(ahead))
 if not at_edge and absf(_jet_return)<PI*.5 and absf(turn_rate)>.1:
  _jet_return=0.0
 if _jet_return==0.0 and at_edge:
  _jet_return=angle_difference(_yaw,atan2(point.x,point.z))
  if absf(_jet_return)>PI-.15 and absf(turn_rate)>.1:
   _jet_return=signf(turn_rate)*PI
 if _jet_return!=0.0:
  _jet_mouse=0.0
  throttle=minf(throttle,JET_CRUISE)
  turn_rate=clampf(_jet_return*4.0,-JET_TURN_RATE,JET_TURN_RATE)
 _jet_speed=move_toward(_jet_speed,throttle,delta*(44.0 if throttle<_jet_speed else 28.0))
 _jet_rate=lerpf(_jet_rate,turn_rate,1.0-exp(-delta*7.0))
 var turn:=_jet_rate*delta
 if _jet_return!=0.0:
  _jet_return-=turn
  if absf(_jet_return)<.20:_jet_return=0.0
 _yaw=wrapf(_yaw+turn,-PI,PI)
 _bank=-.76*_jet_rate/JET_TURN_RATE
 var climb:=vertical*(35.0 if fast else 21.0)
 if spectator_only and vertical==0.0 and absf(_pitch)>.012:
  climb=tan(_pitch)*_jet_speed
 elif vertical==0.0:
  # A jet taken on the deck lifts off even with the throttle untouched.
  var ground:=maxf(0.0,_terrain.travel_surface_height(point.x,point.z))
  climb=clampf((ground+6.0-point.y)*2.4,0.0,10.0)
 _velocity.y=lerpf(_velocity.y,climb,1.0-exp(-delta*5.0))
 var forward:Vector3=-Basis(Vector3.UP,_yaw-turn*.5).z
 var motion:=forward*_jet_speed+Vector3.UP*_velocity.y
 var tilt:=1.0 if spectator_only else .65
 _move_aircraft(motion*delta,_yaw,-tilt*atan2(_velocity.y,_jet_speed))

func _move_aircraft(motion:Vector3,yaw:float,pitch:float)->void:
 _visuals.move_controlled(Vector3(motion.x,0.0,motion.z),yaw,motion.y)
 if _visuals.has_method(&"set_controlled_aircraft_attitude"):
  _visuals.call(&"set_controlled_aircraft_attitude",pitch,_bank)

func _follow_unit(state:Dictionary,delta:float)->void:
 var kind:int=int(state.kind)
 var anchor:Vector3=state.position
 var infantry:=spectator_only and kind==FieldEffects.RIFLE
 if infantry:
  # Position already includes the jump. Dampen ground steps and stance changes
  # at the shoulder so turning the mouse never drags the sight off the aim ray.
  anchor.y-=.53*_crouch
  _follow_anchor=_follow_anchor.lerp(anchor,1.0-exp(-delta*24.0))
  anchor=_follow_anchor
 _follow_zoom=lerpf(_follow_zoom,_zoom_target,1.0-exp(-delta*15.0))
 var lift:float=[1.45,2.92,1.95,2.2][kind]
 var distance:float=4.3 if kind==FieldEffects.RIFLE else (11.0 if kind==FieldEffects.JET else 6.6)
 # Orbit into the chase view from the E ray, including a head-on jet pickup.
 _follow_time+=delta
 var entry:=1.0-smoothstep(0.0,.42,_follow_time)
 var view:=Vector3(_pitch+_kick+_entry_angles.x*entry,_yaw+_entry_angles.y*entry,-_bank*.14)
 var back:=Basis.from_euler(view).z
 var desired:=anchor+back*lerpf(distance*_follow_zoom,_entry_distance,entry)+Vector3.UP*lift*(1.0-entry)
 if kind==0:
  desired+=Basis(Vector3.UP,_yaw).x*.52*(1.-entry)
 var follow:=1.0-exp(-delta*(26.0 if kind==FieldEffects.JET else 18.0))
 var smoothed:=desired if infantry or _scoped else _camera.global_position.lerp(desired,follow)
 if spectator_only and kind==FieldEffects.ROTOR:
  _camera.global_position=_visuals.rotor_camera_point(anchor,smoothed)
  _camera.rotation=view
  return
 var local:=_terrain.to_local(smoothed)
 local.y=maxf(local.y,_terrain.travel_surface_height(local.x,local.z)+.65)
 if _scoped:
  # Resume behind the moving hull immediately, without flying through it.
  _chase_pose=Transform3D(Basis.from_euler(view),_terrain.to_global(local))
  _gunner_view()
  return
 _camera.global_position=_terrain.to_global(local)
 _camera.rotation=view
