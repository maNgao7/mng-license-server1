extends SceneTree

# Isolated battlefield, no main scene, save store or LIVE. Run with
# --headless --path game --script res://tests/frontline_048.gd -- --siege
const Dressing = preload("res://scripts/field_dressing.gd")
const FX = preload("res://scripts/split_battle_effects.gd")
const DT := .1
var field := RealmSplitVisuals.new()
var terrain := RealmTerrain.new()
var failures := 0

func _initialize()->void:
 call_deferred("_run")

func _check(ok:bool,message:String)->void:
 if ok:return
 failures+=1
 push_error(message)

func _run()->void:
 root.add_child(terrain)
 var world:Dictionary=JSON.parse_string(FileAccess.get_file_as_string("res://data/kuzey-gecidi.json"))
 for region:Dictionary in world.regions:
  var color:=RealmTerrain.starting_color(region.id)
  region.color=[color.r,color.g,color.b]
 terrain.build(world,true)
 terrain.add_child(field)
 field.forest=Dressing.new()
 field.add_child(field.forest)
 field.setup(terrain,null)
 _opening()
 _protection(0)
 _protection(1)
 _march(1.,3)
 _march(-1.,12)
 _march(1.,36)
 _march(-1.,36)
 terrain.free()
 if failures==0:print("FRONTLINE 048 OK")
 quit(int(failures>0))

func _opening()->void:
 for count:int in [1000,2500]:
  var war:=RealmSplitWar.new()
  war.setup(terrain.width,{"siege_progression":true})
  if count!=1000:war.configure({"starting_troops":count})
  _check(war.start(),"Opening failed")
  var state:=war.state()
  state.gate_opening=true
  field.reset_round_view()
  field.render(state,0.)
  for team:RealmSplitVisuals.Formation in field._teams:
   _check(team.actual_troops==count and team.totals.x==mini(count,1050),"Incorrect opening representation")
   _check(team.actual_vehicles==Vector3i(3,2,1),"Starting vehicles changed")

func _protection(side:int)->void:
 field.reset_round_view()
 var enemy:=1-side
 var army:=field._teams[side]
 var direction:=army.direction
 var state:Dictionary={"phase":"battle","phase_elapsed":0.,"frontline":direction*terrain.width*.5,"advance_team":side+1}
 state[field.TEAM_KEYS[side]]={"troops":32,"tank":3,"helicopter":2,"jet":1}
 var defense:Dictionary={"troops":1}
 state[field.TEAM_KEYS[enemy]]=defense
 for n:int in 236:
  state.phase_elapsed=n*DT
  field._pending_impacts.clear()
  field.render(state,DT)
 _check(not field.boundary_reached(side) and not field._at_boundary and field._can_fire,"One defender must prevent siege")
 var fort:=field.castles[enemy].position
 var origin:=fort+Vector3(-direction*48.,7.,0.)
 var wall:=field._wall_target(enemy,fort.z,0.)
 for bay:float in [0.,-24.,-35.,-45.,-55.]:
  var aim:=field._wall_target(enemy,fort.z+bay,0.)
  _check(field._protected_wall(enemy,origin,aim),"Unprotected bay %s"%bay)
 for shot:FX.Shot in field._effects._shots:
  if is_finite(shot.time):
   # The defending fleet fires out from behind its own keep in a high arc.
   _check(not field._protected_wall(enemy,shot.target,shot.target),"Field shot aimed at a defended wall")
 var units:Array=[army.visible_actors[0],army.tanks[0],army.helicopters[0],army.jets[0]]
 for kind:int in units.size():
  var unit:Variant=units[kind]
  _check(field.control_unit({"side":side,"unit":unit,"unit_kind":kind}),"Could not pilot unit")
  var cursor:=field._effects._cursor
  _check(not field.fire_controlled(origin,origin.direction_to(wall),state.phase_elapsed) and field._effects._cursor==cursor,"Piloted fire reached defended wall for kind %d"%kind)
  field.control_unit({})
 defense.troops=0
 state.phase_elapsed+=DT
 field.render(state,DT)
 _check(field.boundary_reached(side),"Undefended castle unavailable")
 army.next_salvo=0.
 field._naval_support(side,state.phase_elapsed)
 var shot:FX.Shot=field._effects._shots[(field._effects._cursor-1)%FX.SHOT_BUDGET]
 _check(shot.kind==FX.TANK and is_finite(shot.time),"No undefended naval salvo")
 defense.troops=1
 state.phase_elapsed+=DT
 field.render(state,DT)
 _check(not field.boundary_reached(side) and not is_finite(shot.time),"Relief did not cancel wall strike")
 for blast:FX.Blast in field._effects._blasts:
  if blast.born>state.phase_elapsed:
   _check(not field._protected_wall(enemy,blast.point,blast.point),"Delayed blast on protected castle")
 defense.troops=0
 defense.tank=1
 state.phase_elapsed+=DT
 field.render(state,DT)
 _check(not field.boundary_reached(side) and field._can_fire,"Vehicle-only defense was ignored")

func _march(direction:float,count:int)->void:
 field.reset_round_view()
 var state:Dictionary={"phase":"battle","gate_opening":true,"red":{"troops":96,"tank":count},"blue":{"troops":96,"tank":count}}
 var last:Dictionary={}
 var max_step:=0.
 var min_gap:=INF
 var worst_lag:=0.
 var worst_end:=0.
 var detail:=""
 var frames:=901 if count==36 else 501
 for frame:int in frames:
  var time:=frame*DT
  state.phase_elapsed=time
  state.frontline=direction*clampf((time-27.)*6.,0.,112.)
  state.front_pressure=direction*smoothstep(26.,29.,time)*.84
  if count==36:
   state.frontline=direction*clampf((time-27.)*7.,0.,terrain.width*.5)
   if time>54.:
    state.frontline-=direction*(time-54.)*6.
    state.front_pressure=-.85*direction
  # Keep the same live representatives for the whole movement measurement.
  field._pending_impacts.clear()
  field.render(state,DT)
  for team:RealmSplitVisuals.Formation in field._teams:
   var points:=PackedVector3Array()
   for slot:RealmSplitVisuals.VehicleSlot in team.tanks:
    if not slot.model.visible:continue
    var point:=slot.model.position
    var step:Vector3=point-last.get(slot,point)
    max_step=maxf(max_step,Vector2(step.x,step.z).length())
    last[slot]=point
    for other:Vector3 in points:
     min_gap=minf(min_gap,Vector2(point.x-other.x,point.z-other.z).length())
    points.append(point)
    var lag:=field._owned_depth(team,point)
    if frame>=440 and lag>worst_lag:
     worst_lag=lag
     detail=str(time," ",team.direction," ",slot.role_index," ",point," -> ",slot.target)
    if frame==frames-1:worst_end=maxf(worst_end,lag)
   if frame==440 and count!=36:
    var distribution:=PackedInt32Array()
    distribution.resize(8)
    var z0:=INF
    var z1:=-INF
    for guard:RealmSplitVisuals.InfantrySlot in team.visible_actors:
     distribution[clampi(floori(field._owned_depth(team,guard.point)/2.),0,7)]+=1
     z0=minf(z0,guard.point.z)
     z1=maxf(z1,guard.point.z)
    print("Foot ",distribution," spread ",z1-z0)
    _check(distribution[0]<28 and z1-z0>=35.,"Crowded border")
    for guard:RealmSplitVisuals.InfantrySlot in team.visible_actors:guard.targeted_until=-INF
    for slot:RealmSplitVisuals.VehicleSlot in team.tanks:slot.targeted_until=-INF
    var chosen:Dictionary={}
    for n:int in 9:
     var hit:=field._select_target(team,Vector3(field._live_front_x+team.direction*14.,1.,0.),FX.RIFLE)
     if not hit.is_empty():chosen[hit.unit]=true
    _check(chosen.size()==9,"Gunners focused on the same target")
   if frame==frames-1:_check(points.size()==count,"Tanks missing after dispatch")
 print("march ",direction," tanks ",count," max step ",max_step," min gap ",min_gap," lag ",worst_lag," end ",worst_end)
 print(detail)
 _check(max_step<1.5 and min_gap>=5.14,"Armor warped or stacked")
 _check(worst_lag<38.,"Armor left in backfield")
