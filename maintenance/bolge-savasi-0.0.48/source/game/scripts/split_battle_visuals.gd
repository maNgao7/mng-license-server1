extends Node3D
class_name RealmSplitVisuals
## The split-mode controller owns time and the authoritative unit counts.
## Add this node to the active world, call setup once, then render each frame.

const Vehicles = preload("res://scripts/combat_models.gd")
const FieldEffects = preload("res://scripts/split_battle_effects.gd")
const Wrecks = preload("res://scripts/split_wrecks.gd")
const FleetCarrier = preload("res://scripts/split_carrier.gd")
const Escort = preload("res://scripts/siege_escort.gd")
const OFFSHORE_GAP := 12.0
const SplitGuard: PackedScene = preload("res://assets/models/split-guard.glb")
const DetailGuard: PackedScene = preload("res://assets/models/split-guard-detail.glb")
const GUARD_STRIDE = preload("res://shaders/guard_stride.gdshader")
const TANK_COAT=preload("res://shaders/split_vehicle_surface.gdshader")
const TEAM_KEYS: Array[StringName] = [&"red", &"blue"]
const TEAM_CLOTH: Array[Color] = [Color("#23c774"), Color("#ec3842")]
# Match the close guard's per-face UV2 garment tags on the six simpler surfaces.
const LOD_GARMENT := {"FactionCloth": .60, "GuardBootLeather": .66, "GuardBronze": .72,
 "GuardHide": .78, "GuardIron": .84, "Skin": .90}
const LANES := 29
const RANKS := 24
const INFANTRY_BUDGET := 1800
const CLOSE_INFANTRY_BUDGET := 144
const MID_INFANTRY_BUDGET := 208
const FALLEN_BUDGET := 144
const FALLEN_SECONDS := 2.4
const TANK_BUDGET := 36
const TANK_SCALE := 7.6
const HELICOPTER_BUDGET := 10
const JET_BUDGET := 12
const GROUND_INTERVAL := 1.0 / 30.0
const RESERVE_RECHECK_STEP := 5.0
const FRONT_LANES := 83
const FRONT_RANKS := 30
const FRONT_LINE_DISTANCE := 2.7
const LANE_STEP := 1.55
const RANK_STEP := 1.28
const MUSTER_DISTANCE := 4.5
const FORMATION_LENGTH := (RANKS - 1) * RANK_STEP + MUSTER_DISTANCE + 0.3
const SAMPLE_SPACING := 2.25
const FRONT_STAGE_MAX := 46.0
const FRONT_KEEP_DISTANCE := 30.0
const FRONT_MOVE_SPEED := 4.6
const FRONT_CACHE_MARGIN := 9.0
const TANK_CLEARANCE := 2.6
const TANK_SPACING := 5.15
const CLOSE_RANGE_SQUARED := 21.0 * 21.0
const QUIET_GROUND_INTERVAL := 1.0 / 60.0
const SORTIE_TIME := 17.5
const JET_TAKEOFF_TIME := 1.2
const JET_LANDING_TIME := 1.7

class VehicleSlot:
 var model: Node3D
 var next_dust:=-INF
 var track_origin:=Vector3.INF
 var track_phase:=0.0
 var turn_phase:=0.0
 var course_progress:=0.0
 var driving_speed:=0.0
 var avoidance:=0.0
 var steer_until:=-1.0
 var last_yaw:=0.0
 var air_speed:=Vector3.ZERO
 var muzzle: Node3D
 var turret: Node3D
 var rotor: Node3D
 var tail: Node3D
 var engine: AudioStreamPlayer3D
 var pad: MeshInstance3D
 var target := Vector3.INF
 var base := Vector3.INF
 var route_cycle := -1
 var shot_beat := -1
 var firing_until := -1.0
 var reappear_at := -1.0
 var role_index:=0
 var last_wreck_at:float=-INF
 var deploy_born:float=-INF
 var deploy_gate:=0
 var health:=0.0
 var maximum_health:=0.0
 var destroyed:=false
 var player_controlled:=false
 var target_unit:WeakRef
 var target_unit_kind:=0
 var target_generation:=0
 var generation:=0
 var visual_aim:=Vector3.INF
 var visual_aim_due:=0.0
 var targeted_until:float=-INF

signal player_hit(lethal:bool)
const MAGAZINE:=30
const RELOAD_TIME:=1.85
const FIRE_GAP:=.096

class InfantrySlot:
 var rounds:=30
 var reload_until:=-1.0
 var trigger_at:=-1.0
 var burst_left:=0
 var burst_target:WeakRef
 var burst_kind:=0
 var pose_slot:=-1
 var origin_z: float
 var point := Vector3.INF
 var heading := 0.0
 var gait := 0.0
 var spacing_point:=Vector3.INF
 var last_contact:=-1
 var stride_phase := 0.0
 var stride_direction:=Vector2.RIGHT # forward, right in the aiming frame
 var velocity:=Vector3.ZERO
 var intent:=Vector3.INF
 var rethink_at:=-1.0
 var brace := 0.0
 var seed := 0.0
 var flash_until := -1.0
 var aim_yaw:=0.0
 var aim_weight:=0.0
 var raise_rifle:=0.0
 var hop := 0.0
 var hop_started := -1.0
 var next_hop := 0.0
 var visual_lod:=2
 var deploy_born:float=-INF
 var deploy_gate:=0
 var deploy_lane:=0.0
 var health:=3
 var destroyed:=false
 var player_controlled:=false
 var next_pose:=0.0
 var pose_until:=0.0
 var patrol_target:=Vector3.INF
 var patrol_due:=0.0
 var represented:=1
 var on_field:=false
 var targeted_until:float=-INF

class FallenGuard:
 var point:=Vector3.ZERO
 var heading:=0.0
 var scale:=.83
 var born:=-INF
 var drift:=0.0

class Formation:
 var spacing:Dictionary[int,InfantrySlot]={}
 var boots:AudioStreamPlayer3D
 var clatter:AudioStreamPlayer3D
 var walker:=Vector3.INF
 var pace:=0.0
 var direction: float
 var cloth: Color
 var near_guards: MultiMesh
 var mid_guards: MultiMesh
 var far_guards: MultiMesh
 var fallen_guards:MultiMesh
 var fallen_buffer:=PackedFloat32Array()
 var fallen:Array[FallenGuard]=[]
 var fallen_cursor:=0
 var actual_troops:=0
 var casualty_fraction:=0.0
 var fallen_total:=0
 var tank_wreck_cursor:=0
 var near_buffer := PackedFloat32Array()
 var mid_buffer := PackedFloat32Array()
 var far_buffer := PackedFloat32Array()
 var tanks: Array[VehicleSlot] = []
 var helicopters: Array[VehicleSlot] = []
 var jets: Array[VehicleSlot] = []
 var lanes := PackedVector3Array()
 var contact_slots := PackedVector3Array()
 var battery := PackedVector3Array()
 var escorts:Array[Escort]=[]
 var salvo_index:=0
 var next_salvo:=0.0
 var carrier:Node3D
 var ship_center:=Vector3.ZERO
 var gate_exit:=Vector3.ZERO
 var dispatch_routes:Array[Curve3D]=[]
 var next_tank_exit:=0.0
 var next_gate:=0
 var next_guard_exit:=0.0
 var deploy_quota:=0
 var deploy_started:=false
 var launch_wave:=false
 var shooters:Array[InfantrySlot]=[]
 var riflemen := PackedVector3Array()
 var rifle_actors: Array[InfantrySlot] = []
 var visible_actors: Array[InfantrySlot] = []
 var world_candidates := PackedInt32Array()
 var reserves := PackedInt32Array()
 var reserve_actors: Dictionary[int, InfantrySlot] = {}
 var vanguard: Array[InfantrySlot] = []
 var last_ground_elapsed := -1.0
 var ground_due := 0.0
 var totals := Vector4i.ZERO
 var peak_troops: int = 0
 var reserve_margin: float = -1.0
 var armor_cells: Dictionary = {}
 var paint: Dictionary[Material, Material] = {}
 var tank_paint:Dictionary[Material,Material]={}
 var actual_vehicles := Vector3i.ZERO
 var last_cosmetic_loss:=Vector3(-INF,-INF,-INF)
 var pending_infantry_losses:Array[InfantrySlot]=[]
 var pending_vehicle_losses:Dictionary[int,Array]= {}
 var marching_count := 0
 var braced_count := 0

var _terrain: RealmTerrain
var _land_mask:=PackedByteArray()
var _mask_width:=0
var _mask_height:=0
const Fortress = preload("res://scripts/siege_castle.gd")
var castles: Array[Node3D] = []
var castle_hp: Array[int] = [-1,-1]
var castle_max: Array[int] = [RealmSplitWar.CASTLE_MAX_HP,RealmSplitWar.CASTLE_MAX_HP]
var gates: Array[Vector3] = []

# Choose a dry, level footprint near each mainland extremity. A gate must
# have a dry approach as well, even where the coastline ends in an island.
func _place_castles() -> void:
 for side:int in 2:
  var direction:=1.0 if side==0 else -1.0
  var chosen:Vector3=_land_by_x[0 if side==0 else -1]
  var best:=INF
  for point:Vector3 in _land_by_x:
   if point.x*direction>-_terrain.width*.32:continue
   var low:=point.y
   var high:=point.y
   var dry:=true
   for dx:float in [-5.6,0.0,4.3,6.85,12.25]:
    var reach:=Fortress.HALF_WIDTH if dx>=4.3 else 6.3
    for edge:int in range(-6,7):
     var dz:=reach*float(edge)/6.0
     var x:=point.x+dx*direction
     if not _dry(x,point.z+dz):
      dry=false
      break
     var y:=_terrain.travel_surface_height(x,point.z+dz)
     low=minf(y,low)
     high=maxf(y,high)
    if not dry:break
   if not dry:continue
   var score:=direction*point.x+absf(point.z)*.055+(high-low)*1.3
   if score<best:
    best=score
    chosen=Vector3(point.x,high-.06,point.z)
  var fort:=Fortress.new()
  fort.name="WestCastle" if side==0 else "EastCastle"
  add_child(fort)
  fort.position=chosen
  fort.setup(TEAM_CLOTH[side],direction)
  castles.append(fort)
  gates.append(_ground_point(chosen.x+direction*12.25,chosen.z))

func _sync_castles(state:Dictionary,instant:bool)->void:
 for side:int in 2:
  var team:Dictionary=state.get(TEAM_KEYS[side],{})
  var hp:=int(team.get("castle_hp",RealmSplitWar.CASTLE_MAX_HP))
  var last:=castle_hp[side]
  var maximum:=int(team.get("castle_max_hp",RealmSplitWar.CASTLE_MAX_HP))
  var resized:=castle_max[side]!=maximum
  castle_max[side]=maximum
  if last==hp and not instant and not resized:continue
  var fort:Node3D=castles[side]
  var silent:=instant or last<0 or hp>last or resized
  fort.set_health(float(hp)/maximum,silent)
  castle_hp[side]=hp
  if silent or hp==last:continue
  var view:=get_viewport().get_camera_3d()
  if view==null:continue
  var impact:=to_global(_wall_target(side,fort.position.z-17.0+sin(hp*.083)*32.0,float(hp)))
  if hp==0:
   RealmBattleAudio.play_siege_destruction(self,impact,view.global_position,true)
  elif (hp*10)/maximum!=(last*10)/maximum or last==maximum:
   RealmBattleAudio.play_siege_damage(self,impact,view.global_position,true)
   _effects.crash_blast(to_local(impact),FieldEffects.TANK,_last_battle_elapsed)

var _teams: Array[Formation] = []
var _effects: FieldEffects
var _wrecks: Wrecks
var _wreck_clock := 0.0
var _land_samples := PackedVector3Array()
var _land_by_x: Array[Vector3] = []
var _advance_side := -1
var forest:Node3D
var _advance_slots:=PackedVector3Array()
var _last_siege_beat:=-1
var _siege_cursor:=0
# Keep an open strip for enemy fire, including the stepped coastal wing.
const STANDOFF:=20.0
const ASSAULT_RANGE:=32.0

# Convert the saved full-map coordinate to the actual gap between the two
# standoff lines. No invisible strip behind the wall must be recaptured.
func battle_line(x:float)->float:
 if not is_instance_valid(forest) or gates.size()<2:return front_line(x)
 var limit:=gates[1].x-STANDOFF if x>=0. else -gates[0].x-STANDOFF
 return clampf(x/(_terrain.width*.5),-1.,1.)*limit

func front_line(x:float)->float:
 if gates.size()<2:return x
 return clampf(x,gates[0].x+STANDOFF,gates[1].x-STANDOFF)

func _approach_limit(direction:float)->float:
 return gates[1 if direction>0.0 else 0].x-direction*STANDOFF

func _outside_keep(point:Vector3)->bool:
 if point.x>gates[1].x-2.0 or point.x<gates[0].x+2.0:return false
 if point.z<minf(gates[0].z,gates[1].z)-18.0:
  return point.x<gates[1].x-18.0 and point.x>gates[0].x+18.0
 return true

var _can_fire := false
var _remaining_units: Array[int] = [0, 0]
var _at_boundary := false
var _boundary_since := -1.0
var _last_progress := -1.0
var _best_gap := INF
var _live_front_x := 0.0
var _front_speed := 0.0
var _live_pressure := 0.0
var _layout_x := INF
var _layout_pressure := 0.0
var _reserve_layout_x := INF
var _reserve_layout_pressure := INF
var _sample_front_offsets := PackedVector2Array()
var _contact_layout_x := INF
var _contact_layout_pressure := INF
var _phase: StringName
var _last_elapsed := -1.0
var _last_battle_elapsed := 0.0
var _last_rifle_beat := -1
var _viewer := Vector3.INF
var _warming: bool = false
var _combat_rng:=RandomNumberGenerator.new()
var _pending_impacts:Array[Dictionary]=[]
var _field_losses:Array[Dictionary]=[]
var _controlled_unit:Dictionary={}
var _graphics_quality:int=3
var _formation_limit:=INFANTRY_BUDGET
# Counts of the visible local-space formations, keyed by red/blue. Their exact
# positions remain available in the two visible MultiMeshes on each team.
var world_distribution: Dictionary = {}

func setup(terrain: RealmTerrain, distant_mesh: Mesh) -> void:
 if _terrain != null:
  return
 _terrain = terrain
 # Cache the immutable red channel once. Avoid many Image.get_pixel()
 # calls for coastal checks on every footstep.
 if terrain.ids!=null:
  var mask:Image=terrain.ids.duplicate()
  mask.convert(Image.FORMAT_R8)
  _mask_width=mask.get_width()
  _mask_height=mask.get_height()
  _land_mask=mask.get_data()
 _combat_rng.seed = 20261217
 top_level = true
 _build_land_samples()
 _land_by_x.assign(_land_samples)
 _land_by_x.sort()
 _place_castles()
 # Reserve positions cannot sit inside the keep, its flanking walls, or the exit.
 var outside:=PackedVector3Array()
 var offsets:=PackedVector2Array()
 for index:int in _land_samples.size():
  var sample:=_land_samples[index]
  var delta:=sample-castles[0 if sample.x<0.0 else 1].position
  if not _outside_keep(sample) or (absf(delta.x)<15.7 and absf(delta.z)<Fortress.HALF_WIDTH+1.7):continue
  outside.append(sample)
  offsets.append(_sample_front_offsets[index])
 _land_samples=outside
 _sample_front_offsets=offsets
 _land_by_x.assign(_land_samples)
 _land_by_x.sort()
 var model: Node3D=DetailGuard.instantiate()
 var guard: MeshInstance3D=model.find_child("BorderGuard",true,false)
 var near_mesh: Mesh=_animated_guard(guard.mesh)
 model.free()
 var mid_model: Node3D=SplitGuard.instantiate()
 var mid_guard: MeshInstance3D=mid_model.find_child("BorderGuard",true,false)
 var mid_mesh:Mesh=_animated_guard(mid_guard.mesh)
 mid_model.free()
 var far_mesh: Mesh = _animated_guard(distant_mesh) if distant_mesh != null else mid_mesh
 var bounds := AABB(Vector3(-terrain.width * 0.5, -1.0, -terrain.depth * 0.5),
  Vector3(terrain.width, 24.0, terrain.depth)).grow(3.0)
 _setup_treads()
 _effects = FieldEffects.new()
 _effects.name = "SplitFieldEffects"
 add_child(_effects)
 _effects.setup(bounds.grow(100.0))
 _wrecks=Wrecks.new()
 _wrecks.name="PersistentSplitWrecks"
 add_child(_wrecks)
 _wrecks.setup(terrain)
 for index: int in TEAM_KEYS.size():
  var team := Formation.new()
  team.direction = 1.0 if index == 0 else -1.0
  team.cloth = TEAM_CLOTH[index]
  _setup_carrier(team)
  team.boots=RealmBattleAudio.player(self,RealmBattleAudio.as_loop(preload("res://assets/audio/march.wav")),54.0,14.0)
  team.clatter=RealmBattleAudio.player(self,RealmBattleAudio.as_loop(preload("res://assets/audio/siege-tracks.wav")),62.0,16.0)
  team.boots.bus=RealmBattleAudio.SPLIT_DIRECT_BUS
  team.clatter.bus=RealmBattleAudio.SPLIT_ENGINE_BUS
  team.near_guards = _guard_batch(near_mesh, CLOSE_INFANTRY_BUDGET, bounds)
  team.mid_guards = _guard_batch(mid_mesh, MID_INFANTRY_BUDGET, bounds)
  team.far_guards = _guard_batch(far_mesh, INFANTRY_BUDGET, bounds)
  team.fallen_guards=_guard_batch(mid_mesh,FALLEN_BUDGET,bounds)
  team.fallen_buffer.resize(FALLEN_BUDGET*20)
  for n:int in FALLEN_BUDGET:team.fallen.append(FallenGuard.new())
  team.near_buffer.resize(CLOSE_INFANTRY_BUDGET*20)
  team.mid_buffer.resize(MID_INFANTRY_BUDGET*20)
  team.far_buffer.resize(INFANTRY_BUDGET*20)
  if not is_instance_valid(forest) or DisplayServer.get_name()=="headless":
   _grow_pool(team.tanks,TANK_BUDGET,team,FieldEffects.TANK)
   _grow_pool(team.helicopters,HELICOPTER_BUDGET,team,FieldEffects.ROTOR)
   _grow_pool(team.jets,JET_BUDGET,team,FieldEffects.JET)
  _teams.append(team)

# A single batch follows the same closed outline as the drive wheels.
const PAD_COUNT:=32
var _treads:=MultiMesh.new()
var _belt:=Curve3D.new()
var _pad_cursor:=0

func _setup_treads()->void:
 _belt.bake_interval=.004
 for i:int in Vehicles.TRACK_OUTLINE.size()+1:
  var q:Vector2=Vehicles.TRACK_OUTLINE[i%Vehicles.TRACK_OUTLINE.size()]
  _belt.add_point(Vector3(0,q.y,q.x))
 var pad:=BoxMesh.new()
 pad.size=Vector3(.051,.007,.019)
 var metal:=StandardMaterial3D.new()
 metal.albedo_color=Color("514f4b")
 metal.roughness=.66
 metal.metallic=.52
 pad.material=metal
 _treads.transform_format=MultiMesh.TRANSFORM_3D
 _treads.mesh=pad
 _treads.instance_count=8*PAD_COUNT*2
 _treads.visible_instance_count=0
 var body:=MultiMeshInstance3D.new()
 body.multimesh=_treads
 body.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
 add_child(body)

func _draw_belt(slot:VehicleSlot)->void:
 if _pad_cursor>=_treads.instance_count:return
 var length:=_belt.get_baked_length()
 var hull:=slot.model.transform
 for side:float in [-.115,.115]:
  var phase:=slot.track_phase+side*slot.turn_phase
  for i:int in PAD_COUNT:
   var d:=fposmod(phase+length*i/PAD_COUNT,length)
   var p:=_belt.sample_baked(d)
   var tangent:=_belt.sample_baked(fposmod(d+.005,length))-p
   var orient:=Basis(Vector3.RIGHT,-atan2(tangent.y,tangent.z))
   p.x=side
   _treads.set_instance_transform(_pad_cursor,hull*Transform3D(orient,p))
   _pad_cursor+=1

func _motion_loop(voice:AudioStreamPlayer3D,point:Vector3,level:float,pitch:float,dt:float)->void:
 var moving:=point.is_finite() and _phase==&"battle" and not _warming
 if moving:
  voice.position=point
  if not voice.playing:
   voice.volume_db=-40.0
   voice.play(fposmod(voice.get_instance_id()*.023,voice.stream.get_length()))
  voice.pitch_scale=lerpf(voice.pitch_scale,pitch,1.0-exp(-dt*9.0))
 elif not voice.playing:return
 voice.volume_db=move_toward(voice.volume_db,level if moving else -50.0,dt*185.0)
 if not moving and voice.volume_db<=-48.0:voice.stop()

func _draw_motion(team:Formation,viewer:Vector3,dt:float)->void:
 var nearest:=Vector3.INF
 var speed:=0.0
 var radius:=team.clatter.max_distance*team.clatter.max_distance
 for slot:VehicleSlot in team.tanks:
  if not slot.model.visible or slot.destroyed:
   slot.track_origin=Vector3.INF
   continue
  var point:=slot.model.position
  var offset:=point-slot.track_origin
  slot.track_origin=point
  var distance:=point.distance_squared_to(viewer)
  if offset.is_finite() and offset.length_squared()<9.0 and dt>.0001:
   var travel:=offset.dot(slot.model.basis.z.normalized())
   var turn:=wrapf(slot.model.rotation.y-slot.last_yaw,-PI,PI)
   slot.turn_phase=fposmod(slot.turn_phase+turn,_belt.get_baked_length()/.115)
   if is_instance_valid(forest) and _phase==&"battle" and not _warming and offset.length_squared()>.000001:
    forest.crush_trees(point-offset,point)
    if _graphics_quality>0 and distance<8100.0 and absf(travel)>dt*.95 and (_last_elapsed>=slot.next_dust or slot.next_dust>_last_elapsed+.35):
     slot.next_dust=_last_elapsed+.17
     var track:=point-offset.normalized()*1.47
     for side:float in [-1.,1.]:
      var mark:=track+slot.model.basis.x.normalized()*side*.91
      mark.y=_terrain.travel_surface_height(mark.x,mark.z)
      _effects.ground_mark(mark,_last_elapsed,true)
   # The bottom run must move backwards relative to the hull.
   slot.track_phase=fposmod(slot.track_phase-travel/TANK_SCALE,_belt.get_baked_length())
   if distance<radius and absf(travel)+absf(turn)>.08*dt:
    nearest=point
    speed=(absf(travel)+absf(turn))/dt
    radius=distance
  slot.last_yaw=slot.model.rotation.y
  if distance<29.0*29.0:_draw_belt(slot)
 _motion_loop(team.clatter,nearest,-6.0,clampf(.8+speed*.04,.8,1.32),dt)
 _motion_loop(team.boots,team.walker,-5.5,.88+team.pace*.18,dt)

func set_graphics_quality(quality:int)->void:
 _graphics_quality=clampi(quality,0,3)
 for fort in castles:fort.set_detail(_graphics_quality>=2)
 # Only the small close-detail batch casts dynamic infantry shadows. Medium
 # and distant crowds never enter the costly shadow pass.
 for team:Formation in _teams:
  for child:Node in get_children():
   if child is MultiMeshInstance3D and child.multimesh==team.near_guards:
    child.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_ON if _graphics_quality>=3 else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF

func _setup_carrier(team:Formation)->void:
 var direction:=team.direction
 var side:=0 if direction>0 else 1
 var ship_center:=Vector3(-direction*(_terrain.width*.5+OFFSHORE_GAP),.05,_terrain.depth*(.16 if direction>0 else -.16))
 team.ship_center=ship_center
 team.gate_exit=gates[side]
 team.carrier=FleetCarrier.new()
 team.carrier.name="WestFleetBase" if direction>0.0 else "EastFleetBase"
 add_child(team.carrier)
 team.carrier.position=ship_center
 team.carrier.setup(team.cloth,direction)
 # Two staggered pairs leave the flight deck and turning circles clear.
 for n:int in 4:
  var escort:=Escort.new()
  escort.name=("GreenFrigate" if side==0 else "RedFrigate")+str(n+1)
  add_child(escort)
  var lane:float=[-22.0,-46.0,-11.0,21.0][n]
  var offset:float=[19.0,14.0,46.0,45.0][n]
  escort.position=Vector3(-direction*(_terrain.width*.5+offset),.05,direction*lane)
  escort.scale=Vector3.ONE*(.83 if n%2==1 else .94)
  escort.setup(team.cloth,direction)
  team.escorts.append(escort)
 team.next_salvo=3.25+side*1.2
 _make_castle_routes(team,castles[side].position)

func _make_castle_routes(team:Formation,keep:Vector3)->void:
 const STEP:=3.0
 var columns:=floori(_terrain.width/STEP)
 var rows:=floori(_terrain.depth/STEP)
 var offset:=Vector2(-_terrain.width*.5+STEP*.5,-_terrain.depth*.5+STEP*.5)
 var grid:=AStarGrid2D.new()
 grid.region=Rect2i(0,0,columns,rows)
 grid.diagonal_mode=AStarGrid2D.DIAGONAL_MODE_ONLY_IF_NO_OBSTACLES
 grid.update()
 var dry_cells:Array[Vector2i]=[]
 for y:int in rows:
  for x:int in columns:
   var id:=Vector2i(x,y)
   var point:=offset+Vector2(id)*STEP
   if _dry(point.x,point.y):
    dry_cells.append(id)
   else:
    grid.set_point_solid(id,true)
 # The middle route is reserved for armor, three smaller arches per flank.
 for lane:int in range(-3,4):
  var inland:=Vector2(-team.direction*34.0,_terrain.depth*(.09+lane*.049))
  var goal:=_nearest_land_cell(dry_cells,offset,STEP,inland)
  var gate_z:=signi(lane)*(Fortress.SIDE_GATE+(absi(lane)-2)*Fortress.POSTERN_STEP)
  var lateral:=Vector3.BACK*gate_z*Fortress.KEEP_SCALE
  var landing:=_ground_point(team.gate_exit.x,team.gate_exit.z+lateral.z)
  var route:=Curve3D.new()
  var forward:=Vector3.RIGHT*team.direction
  route.add_point(keep+lateral+forward*1.15+Vector3.UP*.24)
  route.add_point(keep+lateral+forward*6.5+Vector3.UP*.29)
  route.add_point(keep+lateral+forward*7.45+Vector3.UP*.15)
  route.add_point(landing)
  var approach:=landing
  for stride:int in range(1,6):
   var x:=landing.x+forward.x*3.0*stride
   if not _dry(x,landing.z):break
   approach=_ground_point(x,landing.z)
   route.add_point(approach)
  var start:=_nearest_land_cell(dry_cells,offset,STEP,Vector2(approach.x,approach.z))
  if start.x>=0 and goal.x>=0:
   for id:Vector2i in grid.get_id_path(start,goal,true):
    var point:=offset+Vector2(id)*STEP
    route.add_point(_ground_point(point.x,point.y))
  team.dispatch_routes.append(route)

func _nearest_land_cell(cells:Array[Vector2i],offset:Vector2,step:float,target:Vector2)->Vector2i:
 var best:=Vector2i(-1,-1)
 var best_distance:=INF
 for id:Vector2i in cells:
  var distance:float=(offset+Vector2(id)*step).distance_squared_to(target)
  if distance<best_distance:
   best_distance=distance
   best=id
 return best

func warm_mobilization()->void:
 # Prepare the fixed representative pool before the first visible frame.
 for team:Formation in _teams:
  for kind:int in [FieldEffects.TANK,FieldEffects.ROTOR,FieldEffects.JET]:
   var pool:Array[VehicleSlot]=team.tanks if kind==FieldEffects.TANK else team.helicopters if kind==FieldEffects.ROTOR else team.jets
   var cap:int=[0,TANK_BUDGET,HELICOPTER_BUDGET,JET_BUDGET][kind]
   while pool.size()<cap:
    _grow_pool(pool,mini(cap,pool.size()+8),team,kind)
    await get_tree().process_frame

func preview_reinforcement(side:int)->void:
 _teams[side].next_guard_exit=_last_elapsed+.1

func warm_frame() -> void:
 _warming=true
 var sample: Dictionary={"phase":"battle","frontline":0.0,"phase_elapsed":5.2,
  "red":{"troops":1200,"tank":2,"helicopter":2,"jet":2},"blue":{"troops":1200,"tank":2,"helicopter":2,"jet":2}}
 render(sample,1.0)
 var front: Vector3=_ground_point(_layout_x,_terrain.depth*.13)
 for kind: int in range(4):
  _effects.shoot(front+Vector3(-2.0,1.2+kind*.25,0.0),front+Vector3(2.0,0,kind*.6),kind,TEAM_CLOTH[0],5.0)
 _effects.render(5.3,Vector3.INF)
 for kind: int in range(1,4):
  _wrecks.spawn(kind,Transform3D(Basis.from_scale(Vector3.ONE*2.2),front+Vector3(kind*2.0,3.0 if kind>1 else 0.0,0)),0.0,TEAM_CLOTH[0])
 _wrecks.render(1.0)

func finish_warm_frame() -> void:
 _warming=false
 reset_round_view()

## Discard visual-only round state without touching any reusable mesh/pool.
func reset_round_view() -> void:
 RealmBattleAudio.stop_siege(self)
 castle_hp.fill(-1)
 control_unit({})
 _can_fire=false
 _remaining_units.fill(0)
 _advance_side=-1
 _advance_slots.clear()
 if is_instance_valid(forest):forest.reset_trees()
 _reset_boundary()
 _pending_impacts.clear()
 _field_losses.clear()
 if is_instance_valid(_effects):
  _effects.clear()
 if is_instance_valid(_wrecks):_wrecks.clear()
 _wreck_clock=0.0
 _phase=&""
 _last_elapsed=-1.0
 _last_battle_elapsed=0.0
 _last_rifle_beat=-1
 _layout_x=INF
 _layout_pressure=0.0
 _live_front_x=0.0
 _front_speed=0.0
 _live_pressure=0.0
 _reserve_layout_x=INF
 _reserve_layout_pressure=INF
 _contact_layout_x=INF
 _contact_layout_pressure=INF
 world_distribution.clear()
 _treads.visible_instance_count=0
 for team: Formation in _teams:
  team.clatter.stop()
  team.boots.stop()
  team.walker=Vector3.INF
  team.peak_troops=0
  _clear_fallen(team)
  team.reserve_margin=-1.0
  team.totals=Vector4i.ZERO
  team.last_ground_elapsed=-1.0
  team.ground_due=0.0
  team.reserves.clear()
  team.reserve_actors.clear()
  team.actual_vehicles=Vector3i.ZERO
  team.last_cosmetic_loss=Vector3(-INF,-INF,-INF)
  team.vanguard.clear()
  team.world_candidates.clear()
  team.lanes.clear()
  team.contact_slots.clear()
  team.battery.clear()
  team.riflemen.clear()
  team.shooters.clear()
  team.rifle_actors.clear()
  team.visible_actors.clear()
  team.near_guards.visible_instance_count=0
  team.mid_guards.visible_instance_count=0
  team.far_guards.visible_instance_count=0
  for slot: VehicleSlot in team.tanks + team.helicopters + team.jets:
   slot.model.hide()
   slot.track_origin=Vector3.INF
   if slot.pad!=null:slot.pad.hide()
   if slot.engine!=null:slot.engine.stop()
   slot.shot_beat=-1
   slot.firing_until=-1.0
   slot.route_cycle=-1
   slot.target=Vector3.INF
   slot.reappear_at=-1.0
   slot.last_wreck_at=-INF
   slot.deploy_born=-INF

func render(state: Dictionary, delta: float) -> void:
 if not is_instance_valid(_terrain) or not is_inside_tree() or not _terrain.is_inside_tree():
  return
 global_transform = _terrain.global_transform
 var phase: StringName = StringName(state.get("phase", "ready"))
 var elapsed := maxf(0.0, float(state.get("phase_elapsed", 0.0)))
 if not is_finite(elapsed):
  elapsed = 0.0
 _pad_cursor=0
 var battle := phase == &"battle"
 var phase_changed := phase != _phase or elapsed < _last_elapsed
 for index:int in 2:
  var army:Dictionary=state.get(TEAM_KEYS[index],{})
  _remaining_units[index]=0
  for key:String in ["troops","tank","jet","helicopter"]:
   _remaining_units[index]+=clampi(int(army.get(key,0)),0,RealmSplitWar.MAX_COUNTER)
 var both_present:=_remaining_units[0]>0 and _remaining_units[1]>0
 var frontier := battle_line(_local_front(float(state.get("frontline", 0.0))))
 var advancing:=-1
 if battle and not both_present:
  if _remaining_units[0]>0:advancing=0
  elif _remaining_units[1]>0:advancing=1
 elif battle and is_instance_valid(forest):
  var pushing:=int(state.get("advance_team",0))-1
  if pushing>=0 and absf(_approach_limit(_teams[pushing].direction)-frontier)<1.5:advancing=pushing
 # A push, including one in range of a wall, does not silence the defenders.
 var can_fire:=both_present and phase!=&"result"
 if _can_fire and not can_fire:_cease_fire()
 # A reinforcement can arrive while the stronger army is still pushing at
 # the limit. Discard shots AND delayed blast effects before drawing the frame.
 if both_present and not _can_fire and _advance_side>=0:
  _cease_fire()
  _reset_boundary()
 _can_fire=can_fire
 if phase_changed or advancing!=_advance_side:
  _advance_side=advancing
  _reset_boundary()
  _layout_x=INF
  for team:Formation in _teams:
   team.ground_due=0.0
   if phase_changed:
    for jet:VehicleSlot in team.jets:jet.route_cycle=-1
 if phase_changed:
  _effects.clear()
  _pending_impacts.clear()
  _field_losses.clear()
  if phase==&"ready" or _phase==&"":
   _wrecks.clear()
   _wreck_clock=0.0
  _last_rifle_beat = -1
  if phase != &"result":
   _last_battle_elapsed = 0.0
  for team: Formation in _teams:
   team.last_ground_elapsed=elapsed
   for actor:InfantrySlot in team.reserve_actors.values():actor.patrol_due=0.0
   if phase==&"ready" or _phase==&"":
    team.peak_troops=0
    _clear_fallen(team)
    team.reserves.clear()
    team.reserve_actors.clear()
    team.vanguard.clear()
    team.actual_vehicles=Vector3i.ZERO
    team.last_cosmetic_loss=Vector3(-INF,-INF,-INF)
   for slot: VehicleSlot in team.tanks + team.helicopters + team.jets:
    slot.shot_beat = -1
    slot.firing_until = -1.0
    if phase != &"result":
     slot.route_cycle = -1
     slot.reappear_at = -1.0
    slot.last_wreck_at=-INF
    slot.deploy_born=-INF
   if phase==&"battle":
    for tank:VehicleSlot in team.tanks:tank.target=Vector3.INF
 _phase = phase
 _last_elapsed = elapsed
 _sync_castles(state,phase==&"ready" and phase_changed)
 _wreck_clock+=maxf(delta,0.0)
 if battle:
  _last_battle_elapsed = elapsed
 var pressure: float=float(state.get("front_pressure",0.0))
 if not is_finite(pressure):pressure=0.0
 if is_instance_valid(forest) and not phase_changed and battle:
  pressure=move_toward(_live_pressure,pressure,delta*1.8)
 if phase_changed or not battle:
  _front_speed=0.
 elif delta>0.:
  # The simulation advances in quarter-second steps. Smooth the measured
  # ground gained between snapshots before leading a moving column.
  _front_speed=lerpf(_front_speed,(frontier-_live_front_x)/delta,1.-exp(-delta*2.6))
 _live_front_x=frontier
 _live_pressure=pressure
 var largest_army: int=1
 for index: int in _teams.size():
  var army: Dictionary=state.get(TEAM_KEYS[index],{})
  _teams[index].peak_troops=maxi(_teams[index].peak_troops,clampi(int(army.get("troops",0)),0,RealmSplitWar.MAX_COUNTER))
  largest_army=maxi(largest_army,_teams[index].peak_troops)
 # Keep the representative count fixed during a huge battle, including when
 # the camera changes. The untouched troop counters remain authoritative.
 var draw_limit:=INFANTRY_BUDGET
 if is_instance_valid(forest) or largest_army>=100000:draw_limit=1050
 if _formation_limit!=draw_limit:
  _formation_limit=draw_limit
  _contact_layout_x=INF
  _layout_x=INF
  for team:Formation in _teams:team.ground_due=0.0
 var new_layout := absf(frontier - _layout_x) >= 1.35 or absf(pressure-_layout_pressure)>=.24
 if _advance_side>=0 and is_equal_approx(frontier,_approach_limit(_teams[_advance_side].direction)) and frontier!=_layout_x:new_layout=true
 if new_layout:
  _layout_x = frontier
  _layout_pressure=pressure
  if _advance_side>=0:
   _layout_advance(_teams[_advance_side],frontier)
  for team: Formation in _teams:
   _layout_lanes(team, frontier)
 # Full-map candidate work is independent of the more frequent local front updates.
 if absf(frontier-_reserve_layout_x)>=RESERVE_RECHECK_STEP or absf(pressure-_reserve_layout_pressure)>=.40:
  _reserve_layout_x=frontier
  _reserve_layout_pressure=pressure
  _layout_world_samples(frontier)
 if _advance_side>=0 and not both_present:
  _contact_layout_x=INF
 elif absf(frontier-_contact_layout_x)>=.70 or absf(pressure-_contact_layout_pressure)>=.20:
  _contact_layout_x=frontier
  _contact_layout_pressure=pressure
  _layout_contact_slots()
 var camera: Camera3D = get_viewport().get_camera_3d()
 var viewer := to_local(camera.global_position) if camera != null else Vector3.INF
 _viewer=viewer
 for index: int in _teams.size():
  var team: Formation = _teams[index]
  var side: Dictionary = state.get(TEAM_KEYS[index], {})
  var troop_count: int=clampi(int(side.get("troops",0)),0,RealmSplitWar.MAX_COUNTER)
  # Above the draw limit, use one shared scale so stronger armies look larger
  # and visual casualties/relief reflect the live totals.
  var troop_models: int=mini(troop_count,draw_limit)
  if largest_army>draw_limit and troop_count>0:
   # A surviving small squad still reads as an actual squad. Never render
   # more than the real remaining number; both teams use the same scale.
   troop_models=mini(troop_models,maxi(mini(troop_count,10),ceili(float(troop_count)/float(largest_army)*draw_limit)))
  if is_instance_valid(forest) and battle and troop_count>0:
   # Enemy arrivals cannot silently remove our surviving representatives.
   troop_models=maxi(troop_models,mini(troop_count,64))
   if not phase_changed and largest_army>draw_limit:
    var survivors:=team.totals.x-team.pending_infantry_losses.size()
    troop_models=maxi(troop_models,mini(troop_count,mini(draw_limit,survivors)))
  var totals := Vector4i(
   troop_models,
   _display_count(int(side.get("tank", 0)), TANK_BUDGET, 2.2),
   _display_count(int(side.get("helicopter", 0)), HELICOPTER_BUDGET, 2.0),
   _display_count(int(side.get("jet", 0)), JET_BUDGET, 1.8))
  var actual:=Vector3i(int(side.get("tank",0)),int(side.get("helicopter",0)),int(side.get("jet",0)))
  if (battle or (phase==&"result" and phase_changed)) and not _warming:
   if team.actual_troops>troop_count or not team.pending_infantry_losses.is_empty():
    _show_infantry_losses(team,troop_count,troop_models,largest_army)
   _show_vehicle_losses(team,actual,totals,elapsed)
  if battle and not _warming:
   if troop_count>0 and (not team.deploy_started or (is_instance_valid(forest) and team.actual_troops==0)):
    team.deploy_started=true
    team.launch_wave=bool(state.get("gate_opening",false)) or (is_instance_valid(forest) and not phase_changed)
    team.deploy_quota=totals.x if team.launch_wave else mini(60,mini(totals.x,maxi(6,ceili(totals.x*.15))))
   elif troop_models>team.totals.x:
    team.deploy_quota=mini(60,team.deploy_quota+troop_models-team.totals.x)
  team.actual_troops=troop_count
  team.actual_vehicles=actual
  if phase==&"result" and is_instance_valid(forest):
   if phase_changed:
    team.clatter.stop()
    team.boots.stop()
    for slot:VehicleSlot in team.tanks+team.helicopters+team.jets:
     if slot.engine!=null:slot.engine.stop()
   _render_fallen(team)
   continue
  var ground_interval:=QUIET_GROUND_INTERVAL if troop_models<=300 else GROUND_INTERVAL
  if largest_army>=100000:ground_interval=1.0/20.0
  team.ground_due-=maxf(delta,0.0)
  # Loss receipts and vehicle slots update immediately. Stagger the two
  # infantry batches even when the live counters change every frame.
  var material_change:=totals.x>team.totals.x or (totals.x==0 and team.totals.x>0)
  if phase_changed or team.ground_due<=0.0 or material_change or (largest_army<100000 and team.totals!=totals):
   if phase_changed:team.ground_due=ground_interval*(1.0 if index==0 else .5)
   else:team.ground_due=ground_interval+minf(0.,maxf(-ground_interval*.5,team.ground_due))
   team.totals = totals
   _cache_armor_cells(team)
   world_distribution[TEAM_KEYS[index]] = _draw_infantry(team, elapsed, viewer)
  else:
   team.totals=Vector4i(team.totals.x,totals.y,totals.z,totals.w)
  _draw_support(team, _teams[1 - index], elapsed, viewer, delta)
  _draw_motion(team,viewer,maxf(delta,0.0))
  _render_fallen(team)
 _treads.visible_instance_count=_pad_cursor
 if battle and _can_fire:
  _rifle_exchange(elapsed)
 if _advance_side>=0 and not both_present:
  _update_boundary(elapsed)
  if _at_boundary:_siege_volley(elapsed)
 for side:int in 2:_naval_support(side,elapsed)
 _effects.set_focus(int(controlled_state().get("kind",-1)) if battle else -1)
 _wrecks.render(_wreck_clock)
 for impact: Dictionary in _wrecks.take_impacts():
  _effects.crash_blast(impact.point,int(impact.kind),elapsed)
 _effects.render(elapsed,viewer,battle and _can_fire and _teams[0].totals.x>0 and _teams[1].totals.x>0)
 if battle and _can_fire:_resolve_impacts(elapsed)

func _cease_fire()->void:
 _can_fire=false
 _pending_impacts.clear()
 _effects.clear()
 for team:Formation in _teams:
  team.ground_due=0.0
  team.shooters.clear()
  for actor:InfantrySlot in team.visible_actors:
   actor.flash_until=-1.0
   actor.burst_left=0
   actor.burst_target=null
  for slot:VehicleSlot in team.tanks+team.helicopters+team.jets:
   slot.firing_until=-1.0
   slot.visual_aim=Vector3.INF
   slot.visual_aim_due=0.
   slot.target_unit=null

func _reset_boundary()->void:
 _at_boundary=false
 _last_siege_beat=-1
 _siege_cursor=0
 _boundary_since=-1.0
 _last_progress=-1.0
 _best_gap=INF

## Scene side is zero-based. Only the domain owns siege timing.
func boundary_reached(side:int)->bool:
 return _at_boundary and side>=0 and side==_advance_side and _remaining_units[1-side]==0

func _advancing(team:Formation)->bool:
 return _advance_side>=0 and _teams[_advance_side]==team

func _advance_slot_count()->int:
 return _advance_slots.size()

func _advance_point(index:int)->Vector3:
 return _advance_slots[index]

# Keep the same assignment as the front advances. Spread along the wall,
# not down the map's X-sorted coastline where a single step can change Z by 100 m.
func _layout_advance(team:Formation,frontier:float)->void:
 _advance_slots.clear()
 var gate:=gates[1-_advance_side]
 for row:int in 82:
  for lane:int in 48:
   var seed:=float(row*48+lane)
   var offset:=float((lane+1)>>1)*(1.0 if lane%2==1 else -1.0)
   var z:=gate.z+offset*1.68-8.0+sin(seed*1.86)*.57
   var x:=frontier-team.direction*(row*1.54+.7+.65*cos(seed*2.13))
   if _dry(x,z) and _outside_keep(Vector3(x,0,z)):
    _advance_slots.append(_ground_point(x,z))
    if _advance_slots.size()>=_formation_limit:return

func _wall_target(side:int,z:float,seed:float)->Vector3:
 var home:=castles[side].position
 var forward:=1.0 if side==0 else -1.0
 var dz:=clampf(z-home.z+sin(seed*1.47)*4.1,-52.0,18.0)
 var face:=10.6
 if dz<-19.0:
  var bay:=clampi(floori((-dz/Fortress.KEEP_SCALE-Fortress.EXTENT)/Fortress.BAY_LENGTH),0,3)
  face=((Fortress.EAST_FRONT if side==1 else Fortress.WEST_FRONT)[bay]+.7)*Fortress.KEEP_SCALE
 return home+Vector3(forward*face,4.9+sin(seed*2.7)*1.9,dz)

func _update_boundary(elapsed:float)->void:
 if _at_boundary:return
 var team:=_teams[_advance_side]
 var gate:=gates[1-_advance_side]
 var gap:=INF
 for actor:InfantrySlot in team.visible_actors:
  if actor.destroyed or not actor.on_field or is_finite(actor.deploy_born):continue
  var distance:float=(gate.x-actor.point.x)*team.direction
  if actor.point.z>=gate.z-55.0 and actor.point.z<=gate.z+28.0:gap=minf(gap,distance)
  if gap<=ASSAULT_RANGE:break
 for tank:VehicleSlot in team.tanks:
  if tank.destroyed or not tank.model.visible or is_finite(tank.deploy_born):continue
  gap=minf(gap,(gate.x-tank.model.position.x)*team.direction-12.0)
 if gap<=ASSAULT_RANGE:
  _at_boundary=true
  return
 if (_approach_limit(team.direction)-_live_front_x)*team.direction>.1:return
 if _boundary_since<0.0:
  _boundary_since=elapsed
  _last_progress=elapsed
 if gap<_best_gap-.5:
  _best_gap=gap
  _last_progress=elapsed
 # A cut-off squad can call the frigate once the assault line reaches the keep.
 _at_boundary=elapsed-_last_progress>=4.0 or elapsed-_boundary_since>=15.0

func _siege_volley(elapsed:float)->void:
 if not boundary_reached(_advance_side):return
 var beat:=floori(elapsed*7.0)
 if beat==_last_siege_beat:return
 _last_siege_beat=beat
 var team:=_teams[_advance_side]
 var gate:=gates[1-_advance_side]
 var count:=team.rifle_actors.size()
 var fired:=0
 for i:int in mini(count,96):
  var actor:=team.rifle_actors[_siege_cursor%count]
  _siege_cursor+=1
  if actor.destroyed or actor.player_controlled or actor.flash_until>elapsed:continue
  if (gate.x-actor.point.x)*team.direction>46.0 or absf(actor.point.z-gate.z)>57.0:continue
  if not _take_round(actor,elapsed):continue
  var aim:=_wall_target(1-_advance_side,actor.point.z,actor.seed+beat)
  var muzzle:=actor.point+Basis(Vector3.UP,actor.heading)*Vector3(-.07,1.05-.14*actor.brace,-.73)
  _aim_rifle(actor,aim,team,elapsed)
  _effects.shoot(muzzle,aim,FieldEffects.RIFLE,team.cloth,elapsed)
  fired+=1
  if fired==4:break

func _naval_support(side:int,elapsed:float)->void:
 var team:=_teams[side]
 var retreat:=_phase==&"result"
 var siege:=boundary_reached(side)
 var aim:=_wall_target(1-side,gates[1-side].z-12.0,elapsed*.12) if siege else Vector3(_live_front_x,1.5,0)
 var salvo:=_phase==&"battle" and not _warming and elapsed>=team.next_salvo and (_can_fire or siege)
 var target:Dictionary={}
 if salvo:
  team.next_salvo=elapsed+4.7
  if _can_fire:
   target=_select_target(_teams[1-side],aim,FieldEffects.TANK)
   if not target.is_empty():aim=target.point
   else:salvo=false
 var muzzle:=Vector3.ZERO
 for index:int in team.escorts.size():
  var firing:=salvo and index==team.salvo_index
  var barrel:=team.escorts[index].sail(elapsed,retreat,aim,firing)
  if firing:muzzle=barrel
 if salvo:team.salvo_index=(team.salvo_index+1)%team.escorts.size()
 if not salvo:return
 if siege:_effects.shoot(muzzle,aim,FieldEffects.TANK,team.cloth,elapsed)
 else:_shoot_field(side,FieldEffects.TANK,target,muzzle,aim,elapsed,.65)

func take_losses() -> Array[Dictionary]:
 var events:=_field_losses.duplicate()
 _field_losses.clear()
 return events

func battle_elapsed()->float:
 return _last_elapsed

func pick_unit_on_ray(origin_world:Vector3,direction_world:Vector3,max_distance:=105.0,side_filter:=-1)->Dictionary:
 if not origin_world.is_finite() or direction_world.length_squared()<.0001:return {}
 var origin:=to_local(origin_world)
 var direction:Vector3=(to_local(origin_world+direction_world.normalized())-origin).normalized()
 var best:Dictionary={}
 var best_distance:=max_distance
 for side:int in _teams.size():
  if side_filter>=0 and side!=side_filter:continue
  var team:Formation=_teams[side]
  for actor:InfantrySlot in team.visible_actors:
   if actor.destroyed or not actor.point.is_finite():continue
   var point:=actor.point+Vector3.UP*(.86+actor.hop-.2*actor.brace)
   var distance:=_ray_unit_distance(origin,direction,point,.84-.16*actor.brace)
   if distance<best_distance:
    best_distance=distance
    best={"unit":actor,"unit_kind":0,"side":side,"point":to_global(point),"distance":distance}
  for kind:int in range(1,4):
   var slots:Array[VehicleSlot]=team.tanks if kind==FieldEffects.TANK else team.helicopters if kind==FieldEffects.ROTOR else team.jets
   for slot:VehicleSlot in slots:
    if slot.destroyed or slot.health<=0.0 or not is_instance_valid(slot.model) or not slot.model.visible:continue
    var point:=slot.model.position+Vector3.UP*(1.0 if kind==FieldEffects.TANK else 1.6)
    var radius:float=2.2 if kind==FieldEffects.TANK else (2.7 if kind==FieldEffects.ROTOR else 3.1)
    var distance:=_ray_unit_distance(origin,direction,point,radius)
    if distance<best_distance:
     best_distance=distance
     best={"unit":slot,"unit_kind":kind,"side":side,"point":to_global(point),"distance":distance}
 return best

static func _ray_unit_distance(origin:Vector3,direction:Vector3,center:Vector3,radius:float)->float:
 var offset:=center-origin
 var length_along:=offset.dot(direction)
 if length_along<=0.0:return INF
 var across_squared:=maxf(0.0,offset.length_squared()-length_along*length_along)
 var depth_squared:=radius*radius-across_squared
 return maxf(0.0,length_along-sqrt(depth_squared)) if depth_squared>=0.0 else INF

func control_unit(target:Dictionary)->bool:
 if not _controlled_unit.is_empty():
  _set_unit_control_flag(_controlled_unit,false)
  _controlled_unit.clear()
 if target.is_empty():return true
 var unit:Variant=target.get("unit")
 if unit==null or unit is InfantrySlot and (unit.destroyed or not unit.on_field) or unit is VehicleSlot and unit.destroyed:return false
 if unit is InfantrySlot or unit is VehicleSlot:
  unit.deploy_born=-INF
 _controlled_unit=target.duplicate()
 _set_unit_control_flag(_controlled_unit,true)
 return true

func _set_unit_control_flag(target:Dictionary,enabled:bool)->void:
 var unit:Variant=target.get("unit")
 if unit is InfantrySlot:
  unit.player_controlled=enabled
  unit.burst_left=0
  unit.burst_target=null
  unit.pose_slot=-1
  unit.brace=0.0
  unit.hop=0.0
  unit.hop_started=-1.0
  unit.aim_weight=0.0
  _teams[int(target.side)].ground_due=0.0
  unit.intent=Vector3.INF
  unit.velocity=Vector3.ZERO
  if enabled:unit.trigger_at=minf(unit.trigger_at,_last_elapsed+FIRE_GAP)
 elif unit is VehicleSlot:unit.player_controlled=enabled

# Both the live player transform and the next crowd upload consume this pose.
func set_infantry_pose(crouch:float,jump_height:float)->void:
 var soldier:=_controlled_unit.get("unit") as InfantrySlot
 if soldier==null:return
 soldier.brace=clampf(crouch,0.,1.)
 soldier.hop=maxf(jump_height,0.)

func controlled_state()->Dictionary:
 if _controlled_unit.is_empty():return {}
 var unit:Variant=_controlled_unit.unit
 if unit is InfantrySlot:
  if unit.destroyed or not unit.on_field or not unit.point.is_finite():return {}
  _finish_reload(unit,_last_elapsed)
  return {"position":to_global(unit.point+Vector3.UP*unit.hop),"kind":0,"side":int(_controlled_unit.side),"heading":unit.heading,
   "rounds":unit.rounds,"reload":maxf(0.0,unit.reload_until-_last_elapsed),"hp":unit.health}
 if unit is VehicleSlot:
  if unit.destroyed or not is_instance_valid(unit.model):return {}
  return {"position":unit.model.global_position,"kind":int(_controlled_unit.unit_kind),"side":int(_controlled_unit.side),"heading":unit.model.rotation.y}
 return {}

func _player_lane(side:int,point:Vector3,previous:Vector3)->bool:
 var direction:=_teams[side].direction
 var own:=(point.x-gates[side].x)*direction
 if own<2.1:
  # A driver who took the controls in a gate can continue out.
  return own>=(previous.x-gates[side].x)*direction and absf(point.z-previous.z)<.6
 return (point.x-_approach_limit(direction))*direction<=0.0 and _outside_keep(point)

func set_controlled_aircraft_attitude(pitch:float,bank:float)->void:
 if _controlled_unit.is_empty() or int(_controlled_unit.unit_kind)<FieldEffects.ROTOR:return
 var aircraft:VehicleSlot=_controlled_unit.unit
 aircraft.model.rotation.x=pitch
 aircraft.model.rotation.z=bank

func _flight_floor(point:Vector3)->float:
 var y:float=0.0
 for fort:Node3D in castles:
  var gap:=point-fort.position
  var along:=maxf(0.0,absf(gap.z+19.0)-42.0)
  var distance:=Vector2(maxf(absf(gap.x)-21.0,0.0),along).length()
  y=maxf(y,(1.0-smoothstep(0.0,30.0,distance))*(fort.position.y+22.0))
 return y

# Only the piloted rotor can use the low route. Sweep short steps so a slow
# frame or turbo cannot skip a pier. Slide along a blocked face instead of
# lifting the entire aircraft to rooftop height.
func _rotor_fits(p:Vector3,camera:=false)->bool:
 for fort:Node3D in castles:
  if absf(p.x-fort.position.x)>30. or p.y>fort.position.y+24.:continue
  if not fort.flight_gap(p,.16 if camera else 1.49,.19 if camera else 1.48):return false
 return true

func _rotor_floor(p:Vector3)->float:
 var surface:=_terrain.travel_surface_height(p.x,p.z)
 var low:=surface+.24 if _dry(p.x,p.z) else maxf(surface,.05)+.45
 for team:Formation in _teams:
  if team.carrier!=null and absf(p.x-team.ship_center.x)<7.5 and absf(p.z-team.ship_center.z)<25.:
   low=maxf(low,FleetCarrier.DECK_Y+team.ship_center.y+.16)
 return low

func _rotor_move(start:Vector3,goal:Vector3)->Vector3:
 var point:=start
 var steps:=clampi(ceili(start.distance_to(goal)/.46),1,32)
 var step:=(goal-start)/steps
 for i:int in steps:
  var next:=point+step
  next.y=clampf(next.y,_rotor_floor(next),74.)
  if _rotor_fits(next):
   point=next
   continue
  for axis:Vector3 in [Vector3.UP*step.y,Vector3.RIGHT*step.x,Vector3.BACK*step.z]:
   if axis.is_zero_approx():continue
   next=point+axis
   next.y=clampf(next.y,_rotor_floor(next),74.)
   if _rotor_fits(next):point=next
 return point

func rotor_camera_point(anchor_world:Vector3,desired_world:Vector3)->Vector3:
 var p:=to_local(anchor_world)+Vector3.UP*.62
 var goal:=to_local(desired_world)
 goal.y=maxf(goal.y,_terrain.travel_surface_height(goal.x,goal.z)+.65)
 var span:=p.distance_to(goal)
 if absf(p.x)<80.-span or p.y>26.+span:return to_global(goal)
 var steps:=clampi(ceili(span/.36),1,128)
 var step:=(goal-p)/steps
 for i:int in steps:
  var next:=p+step
  if not _rotor_fits(next,true):break
  p=next
 return to_global(p)

func move_controlled(world_delta:Vector3,yaw:float,vertical_delta:=0.0,hull_yaw:=NAN,view_pitch:=0.0,frame_dt:=0.0)->void:
 var state:=controlled_state()
 if state.is_empty():control_unit({});return
 var unit:Variant=_controlled_unit.unit
 var kind:int=int(state.kind)
 if kind==FieldEffects.ROTOR or kind==FieldEffects.JET:
  var aircraft:VehicleSlot=unit
  var local_delta:=to_local(aircraft.model.global_position+world_delta)-aircraft.model.position
  var goal:=_airspace(aircraft.model.position+local_delta+Vector3.UP*vertical_delta)
  if kind==FieldEffects.ROTOR:
   aircraft.model.position=_rotor_move(aircraft.model.position,goal)
  else:
   goal.y=clampf(goal.y,maxf(_rotor_floor(goal),_flight_floor(goal)),74.)
   aircraft.model.position=goal
  aircraft.model.rotation.y=yaw+PI
  aircraft.model.rotation.z=lerpf(aircraft.model.rotation.z,0.0,.12)
 elif unit is VehicleSlot:
  var armor:VehicleSlot=unit
  var local_delta:=to_local(armor.model.global_position+Vector3(world_delta.x,0.0,world_delta.z))-armor.model.position
  var destination:=armor.model.position+Vector3(local_delta.x,0.0,local_delta.z)
  if _dry(destination.x,destination.z) and _player_lane(state.side,destination,armor.model.position) and not _tank_position_blocked(armor,destination):
   armor.model.position=destination
   armor.model.position.y=_terrain.travel_surface_height(destination.x,destination.z)
  if is_finite(hull_yaw):armor.model.rotation.y=hull_yaw
  if armor.turret!=null:
   armor.turret.rotation.y=wrapf(yaw+PI-armor.model.rotation.y,-PI,PI)
   var gun:=armor.turret.get_node_or_null(^"GunPivot") as Node3D
   if gun!=null:gun.rotation.x=clampf(-view_pitch,-.38,.28)
  armor.target=armor.model.position
 else:
  var actor:InfantrySlot=unit
  var team:=_teams[int(state.side)]
  var dt:=clampf(frame_dt if frame_dt>0.0 else get_process_delta_time(),.0001,.08)
  var movement:=global_basis.inverse()*Vector3(world_delta.x,0,world_delta.z)
  var start:=actor.point
  var candidate:=start+movement
  # Project a blocked step along the obstruction rather than bouncing backwards.
  for delta:Vector3 in [movement,Vector3(movement.x,0,0),Vector3(0,0,movement.z)]:
   if delta.length_squared()<.0000001:continue
   candidate=_avoid_armor(team,start+delta,start)
   if not _dry(candidate.x,candidate.z) or not _player_lane(state.side,candidate,start):continue
   var shift:=(candidate-start).limit_length(movement.length())
   if shift.dot(delta)<=.0:continue
   candidate=start+shift
   candidate.y=_terrain.travel_surface_height(candidate.x,candidate.z)
   if absf(candidate.y-start.y)>.43:continue
   actor.point=candidate
   break
  var motion:=actor.point-start
  motion.y=0.0
  actor.velocity=motion/dt
  actor.aim_weight=0.0
  var sprint:=actor.velocity.length()>5.3 and actor.flash_until<_last_elapsed
  var facing:=atan2(-motion.x,-motion.z) if sprint else yaw
  actor.heading=lerp_angle(actor.heading,facing,1.-exp(-dt*23.))
  actor.raise_rifle=move_toward(actor.raise_rifle,.0 if sprint or actor.reload_until>_last_elapsed else 1.,dt*5.8)
  _stride(actor,motion,dt,motion.length())
  _update_player_mesh(actor,team)

# Crowd transforms are batched at 24–30 Hz. Rewrite just the controlled
# instance at render rate, including its independent foot cycle and recoil.
func _update_player_mesh(actor:InfantrySlot,team:Formation)->void:
 var index:=actor.pose_slot
 if index<0 or index>=team.near_guards.visible_instance_count:return
 var cycle:=actor.stride_phase+actor.seed*.78
 var reach:=cos(cycle)*actor.gait*.5
 var scale_factor:=.83+.09*sin(actor.seed*3.77)
 var orientation:=Basis(Vector3.UP,actor.heading).scaled(Vector3.ONE*scale_factor)
 var tint:=team.cloth
 var impulse:=clampf((actor.flash_until-_last_elapsed)/.093,.0,1.)
 tint.a=.40*(1.-impulse) if impulse>.0 else 1.-.60*actor.raise_rifle
 team.near_guards.set_instance_transform(index,Transform3D(orientation,actor.point+Vector3.UP*actor.hop))
 team.near_guards.set_instance_color(index,tint)
 team.near_guards.set_instance_custom_data(index,Color(.5+reach*actor.stride_direction.x,
  .5+sin(cycle)*actor.gait*.5,.5+reach*actor.stride_direction.y,actor.brace))

static func _finish_reload(actor:InfantrySlot,elapsed:float)->void:
 if actor.reload_until>=0.0 and elapsed>=actor.reload_until:
  actor.rounds=MAGAZINE
  actor.reload_until=-1.0

static func _take_round(actor:InfantrySlot,elapsed:float)->bool:
 _finish_reload(actor,elapsed)
 if actor.reload_until>=0.0 or actor.rounds<=0 or elapsed+.0001<actor.trigger_at:return false
 actor.rounds-=1
 actor.trigger_at=elapsed+FIRE_GAP
 if actor.rounds==0:actor.reload_until=elapsed+RELOAD_TIME
 return true

func reload_controlled()->bool:
 var actor:InfantrySlot=_controlled_unit.get("unit") as InfantrySlot
 if actor==null or actor.destroyed or actor.rounds>=MAGAZINE or actor.reload_until>=0.0:return false
 actor.reload_until=_last_elapsed+RELOAD_TIME
 return true

# Return the first terrain intersection, resolved to a few centimetres.
func _ground_range(origin:Vector3,ray:Vector3,limit:float)->float:
 var lo:=0.0
 var hi:=.42
 while hi<limit:
  var pt:=origin+ray*hi
  if pt.y<=maxf(0.,_terrain.travel_surface_height(pt.x,pt.z)):
   for j:int in 6:
    var mid:=(lo+hi)*.5
    pt=origin+ray*mid
    if pt.y<=maxf(.0,_terrain.travel_surface_height(pt.x,pt.z)):hi=mid
    else:lo=mid
   return hi
  lo=hi
  hi+=clampf((pt.y-2.4)*.6,.9,7.)
 return limit

# Check the entire segment. A manual shot can end on terrain behind the wall,
# and a shot at a unit on the far side can cross a stepped coastal battery.
func _protected_wall(side:int,origin:Vector3,aim:Vector3)->bool:
 if _remaining_units[side]<=0:return false
 var home:=castles[side].position
 var direction:=1.0 if side==0 else -1.0
 if minf((origin.x-home.x)*direction,(aim.x-home.x)*direction)>25.:return false
 var a:Vector3=(origin-home)/Fortress.KEEP_SCALE
 var b:Vector3=(aim-home)/Fortress.KEEP_SCALE
 a.x*=direction
 b.x*=direction
 var body:=AABB(Vector3(-11.8,-4.,-13.6),Vector3(19.6,18.8,28.1))
 if body.has_point(b) or body.intersects_segment(a,b)!=null:return true
 if minf(a.z,b.z)>-Fortress.EXTENT:return false
 var faces:Vector4=Fortress.WEST_FRONT if side==0 else Fortress.EAST_FRONT
 for i:int in 4:
  var back:=faces[i]-Fortress.COURT_DEPTH-Fortress.SEA_FOOT
  var end:float=Fortress.EXTENT+(i+1)*Fortress.BAY_LENGTH
  var extra:float=Fortress.SEA_FOOT if i==3 else 0.
  var bay:=AABB(Vector3(back,-4.,-end-extra),Vector3(faces[i]+2.-back,14.2,Fortress.BAY_LENGTH+extra))
  if bay.has_point(b) or bay.intersects_segment(a,b)!=null:return true
 return false

func fire_controlled(origin_world:Vector3,direction_world:Vector3,elapsed:float)->bool:
 if (_phase!=&"battle" and not _can_fire) or controlled_state().is_empty():return false
 var side:int=int(_controlled_unit.side)
 if direction_world.length_squared()<.0001:return false
 var direction:=direction_world.normalized()
 var local_ray:Vector3=(global_basis.inverse()*direction).normalized()
 var view_origin:=to_local(origin_world)
 var reach:=_ground_range(view_origin,local_ray,260.)
 var target:=pick_unit_on_ray(origin_world,direction,reach,1-side)
 var unit:Variant=_controlled_unit.unit
 var kind:int=int(_controlled_unit.unit_kind)
 var weapon:int=kind
 var muzzle_world:=origin_world+direction_world.normalized()*.65
 if unit is InfantrySlot:
  var body_size:float=.83+.09*sin(unit.seed*3.77)
  muzzle_world=to_global(unit.point+Vector3.UP*unit.hop+Basis(Vector3.UP,unit.heading)*Vector3(-.08,1.24-.34*unit.brace,-.8)*body_size)
 elif unit is VehicleSlot and unit.muzzle!=null:
  muzzle_world=unit.muzzle.global_position
 elif unit is VehicleSlot and kind==FieldEffects.JET:
  muzzle_world=unit.model.to_global(Vehicles.MISSILE_MUZZLES[0])
 var origin:=to_local(muzzle_world)
 var target_point:=view_origin+local_ray*reach
 if not target.is_empty():
  target_point=view_origin+local_ray*float(target.distance)
 if _protected_wall(1-side,view_origin,target_point):return false
 var axis:=origin.direction_to(target_point)
 var dist:=origin.distance_to(target_point)
 var clear_distance:=_ground_range(origin,axis,dist)
 if clear_distance<dist-.04:
  target={}
  target_point=origin+axis*clear_distance
 if _protected_wall(1-side,origin,target_point):return false
 if unit is InfantrySlot and not _take_round(unit,elapsed):return false
 if not target.is_empty() and _phase==&"battle":
  _register_field_hit(side,weapon,target,origin,target_point,elapsed,1.0,true)
 _effects.shoot_aimed(origin,target_point,weapon,_teams[side].cloth,elapsed)
 if unit is VehicleSlot and kind==FieldEffects.TANK:
  unit.firing_until=elapsed+.42
  _tank_pressure(origin,axis,elapsed)
 if unit is InfantrySlot:unit.flash_until=elapsed+.093
 return true

# A visual-only fall and cleanup consumes no game points and never changes
# the authoritative army. Large counts are represented by a bounded pool.
func _clear_fallen(team:Formation)->void:
 team.actual_troops=0
 team.casualty_fraction=0.0
 team.fallen_cursor=0
 team.fallen_total=0
 team.deploy_quota=0
 team.next_gate=0
 team.next_guard_exit=0.0
 team.deploy_started=false
 team.launch_wave=false
 team.next_tank_exit=0.0
 team.salvo_index=0
 team.next_salvo=3.25+(1.2 if team.direction<0.0 else 0.0)
 team.tank_wreck_cursor=0
 team.spacing.clear()
 team.shooters.clear()
 team.pending_infantry_losses.clear()
 team.pending_vehicle_losses.clear()
 for slot:VehicleSlot in team.tanks+team.helicopters+team.jets:
  slot.destroyed=false
  slot.health=slot.maximum_health
  slot.target_unit=null
  slot.player_controlled=false
  slot.air_speed=Vector3.ZERO
  slot.driving_speed=0.0
  slot.course_progress=0.0
  slot.steer_until=-1.0
  slot.visual_aim=Vector3.INF
  slot.visual_aim_due=0.
  slot.targeted_until=-INF
 for fallen:FallenGuard in team.fallen:fallen.born=-INF
 if team.fallen_guards!=null:team.fallen_guards.visible_instance_count=0

func _show_infantry_losses(team:Formation,_troop_count:int,_wanted:int,_largest:int)->void:
 # A representative dies exactly where its last game impact occurred. No second
 # arbitrary casualty is selected. Remaining army counts refill the visual pool.
 var count:=mini(48,team.pending_infantry_losses.size())
 for index:int in count:
  var actor:InfantrySlot=team.pending_infantry_losses.pop_front()
  if actor.point.is_finite():
   var corpse:=team.fallen[team.fallen_cursor]
   team.fallen_cursor=(team.fallen_cursor+1)%FALLEN_BUDGET
   corpse.point=actor.point
   corpse.heading=actor.heading
   corpse.scale=.83+.09*sin(actor.seed*3.77)
   corpse.born=_wreck_clock
   corpse.drift=-1.0 if team.fallen_total%2==0 else 1.0
   team.fallen_total+=1
  actor.destroyed=true
  actor.point=Vector3.INF
  actor.deploy_born=-INF
 team.reserve_margin=INF

func _render_fallen(team:Formation)->void:
 var count:=0
 for corpse:FallenGuard in team.fallen:
  var age:=_wreck_clock-corpse.born
  if age<0.0 or age>=FALLEN_SECONDS-.00001:continue
  var down:=smoothstep(0.0,.43,age)
  var fade:=1.0-smoothstep(1.35,FALLEN_SECONDS,age)
  var position:=corpse.point+Vector3.UP*(.11*sin(down*PI)+.15*down)
  var basis:=Basis(Vector3.UP,corpse.heading)*Basis(Vector3.RIGHT,-PI*.48*down)*Basis(Vector3.BACK,corpse.drift*.17*down)
  basis=basis.scaled(Vector3.ONE*corpse.scale*maxf(.05,fade))
  _write_guard(team.fallen_buffer,count,basis,position,team.cloth,Color(.5,.5,.5,0))
  count+=1
 if count>0:team.fallen_guards.buffer=team.fallen_buffer
 team.fallen_guards.visible_instance_count=count

# Only actual game inventory decreases create wreck visuals. No new gameplay
# damage or scoring is produced by the visual effect.
func _show_vehicle_losses(team: Formation, _actual: Vector3i, _totals: Vector4i, elapsed: float) -> void:
 for kind:int in range(1,4):
  var queue:Array=team.pending_vehicle_losses.get(kind,[])
  # When an authoritative snapshot removed vehicles outside this renderer,
  # retire actual visible representatives across the field instead of hiding
  # a contiguous tail of the pool. Existing impact losses take precedence.
  var removed:=maxi(0,team.actual_vehicles[kind-1]-_actual[kind-1]-queue.size())
  if removed>0:
   var slots:Array[VehicleSlot]=team.tanks if kind==FieldEffects.TANK else team.helicopters if kind==FieldEffects.ROTOR else team.jets
   var candidates:Array[VehicleSlot]=[]
   for slot:VehicleSlot in slots:
    if not slot.destroyed and slot.model.visible and not queue.has(slot):candidates.append(slot)
   var visible_loss:=mini(removed,maxi(0,candidates.size()-_totals[kind]))
   for n:int in visible_loss:
    var choice:=_combat_rng.randi_range(0,candidates.size()-1)
    queue.append(candidates.pop_at(choice))
  for slot:VehicleSlot in queue:
   if not is_instance_valid(slot.model):continue
   if _controlled_unit.get("unit")==slot:control_unit({})
   _wrecks.spawn(kind,slot.model.transform,_wreck_clock,team.cloth)
   slot.last_wreck_at=_wreck_clock
   slot.destroyed=true
   slot.health=0.0
   slot.deploy_born=-INF
   slot.target=Vector3.INF
   slot.model.hide()
   slot.reappear_at=elapsed+7.0+fposmod(float(slot.role_index)*1.71,5.0)
   if slot.engine!=null:slot.engine.stop()
  team.pending_vehicle_losses.erase(kind)

static func _display_count(value: int, cap: int, _growth: float) -> int:
 # All small vehicle counts are shown. Massive totals remain bounded.
 return clampi(value,0,cap)

func _local_front(world_x: float) -> float:
 if not is_finite(world_x):
  world_x = 0.0
 var point := _terrain.global_position
 point.x = world_x
 return clampf(_terrain.to_local(point).x, -_terrain.width * 0.5, _terrain.width * 0.5)

func _layout_lanes(team: Formation, frontier: float) -> void:
 team.lanes.clear()
 team.battery.clear()
 for lane: int in FRONT_LANES:
  var offset:=float((lane+1)>>1)*(1.0 if lane%2==1 else -1.0)
  var z:=offset*(_terrain.depth*.96/float(FRONT_LANES))
  var local_front: float=_lane_front(frontier,z)
  var run := _land_run(local_front - team.direction * 2.6, z, -team.direction)
  if run.y >= 0.0:
   team.lanes.append(run)
 if is_instance_valid(forest):
  _layout_armor(team,frontier)
  return
 # The same low-cost progressive land grid used by infantry fills the whole half.
 # Interleave depth bands so even the first few visible vehicles are widely spaced.
 if _advancing(team):
  for index:int in _advance_slot_count():
   var point:=_advance_point(index)
   if not _point_near_battery(team.battery,point):team.battery.append(point)
   if team.battery.size()>=TANK_BUDGET:break
  return
 for band:int in 3:
  var remaining:=mini(TANK_BUDGET, (band+1)*ceili(float(TANK_BUDGET)/3.0))
  for id:int in _land_samples.size():
   if team.battery.size()>=remaining:break
   var point:=_land_samples[id]
   var depth:=(_lane_front(frontier,point.z)-point.x)*team.direction
   if depth < 10.0+float(band)*15.0:continue
   if band<2 and depth>35.0+float(band)*25.0:continue
   if _point_near_battery(team.battery,point):continue
   if not _dry(point.x-1.6,point.z) or not _dry(point.x+1.6,point.z) or not _dry(point.x,point.z-1.6) or not _dry(point.x,point.z+1.6):continue
   team.battery.append(point)
 if team.battery.size()<TANK_BUDGET:
  for point:Vector3 in _land_samples:
   if team.battery.size()>=TANK_BUDGET:break
   if (_lane_front(frontier,point.z)-point.x)*team.direction<5.0 or _point_near_battery(team.battery,point):continue
   team.battery.append(point)
 if team.lanes.is_empty():
  for index: int in 14:
   var z := lerpf(-0.46, 0.46, float(index) / 13.0) * _terrain.depth
   var run := _land_run(_lane_front(frontier,z) - team.direction * 2.6, z, -team.direction)
   if run.y >= 0.0:
    team.lanes.append(run)

# Fixed lane order keeps each tank on its own stretch of a moving front.
# Leave a lane down the middle for the next wave coming through the gate.
func _layout_armor(team:Formation,frontier:float)->void:
 const FLANKS:=[1.5,-1.5,3.5,-3.5,.5,-.5,2.5,-2.5,4.5,-4.5]
 for index:int in TANK_BUDGET:
  var row:=floori(float(index)/FLANKS.size())
  var flank:float=FLANKS[index%FLANKS.size()]
  var z:=4.5+flank*6.25
  var depth:=6.8+row*6.7+sin(flank*3.4)*.85
  var x:=lerpf(frontier,_lane_front(frontier,z),.55)-team.direction*depth
  # Compress each column separately near its own wall. Keeping a lane's
  # index stable avoids scrambling the entire convoy when one lane closes.
  var room:=2.65+(3-row)*5.35
  if z<minf(gates[0].z,gates[1].z)-18.:room=maxf(room,18.5)
  if (x-team.gate_exit.x)*team.direction<room:x=team.gate_exit.x+team.direction*room
  if not _outside_keep(Vector3(x,0,z)) or not _dry(x,z):continue
  team.battery.append(_ground_point(x,z))

func _point_near_battery(points:PackedVector3Array,candidate:Vector3)->bool:
 for previous:Vector3 in points:
  if previous.distance_squared_to(candidate)<36.0:return true
 return false

func _lane_front(frontier: float,z: float,pressure: float = NAN) -> float:
 if is_nan(pressure):pressure=_layout_pressure
 var flank: float=.45+.55*smoothstep(.12,.8,absf(sin(z*.079)))
 return front_line(frontier+sin(z*.32)*.55+sin(z*.81)*.25+pressure*(sin(z*.36)*2.6+sin(z*.91)*.7+flank*5.0))

## Returns the first dry run long enough to stage a rank, or a shorter dry
## patch as a fallback. Vector components store start X, dry length and lane Z.
func _land_run(start: float, z: float, rearward: float, samples: int = 46,
  preferred_length: float = 5.5) -> Vector3:
 const STEP := 0.65
 var first := Vector3(0.0, -1.0, z)
 var span_start := 0.0
 var length := -1.0
 for sample: int in samples + ceili(FORMATION_LENGTH / STEP):
  var x := start + rearward * STEP * float(sample)
  if absf(x) > _terrain.width * 0.5:
   break
  if _dry(x, z):
   if length < 0.0:
    if sample >= samples:
     break
    span_start = x
    length = 0.0
   else:
    length += STEP
   if length >= preferred_length:
    return Vector3(span_start, length, z)
  elif length >= 0.0:
   if length >= preferred_length:
    return Vector3(span_start, length, z)
   if length > first.y:
    first = Vector3(span_start, length, z)
   length = -1.0
 return Vector3(span_start, length, z) if length > first.y else first

func _dry(x: float, z: float) -> bool:
 if _mask_width==0:return _terrain.region_at(x,z)>0
 if absf(x)>_terrain.width*.5 or absf(z)>_terrain.depth*.5:return false
 var u:=clampi(int((x/_terrain.width+.5)*_mask_width),0,_mask_width-1)
 var v:=clampi(int((z/_terrain.depth+.5)*_mask_height),0,_mask_height-1)
 return _land_mask[v*_mask_width+u]!=0

func _ground_point(x: float, z: float) -> Vector3:
 return Vector3(x, _terrain.travel_surface_height(x, z), z)

## A power-of-two grid in progressive spatial order: early prefixes already
## span the map, and increasing the troop count fills the gaps between them.
## Each cell contributes at most one dry point, including partially wet cells.
func _build_land_samples() -> void:
 var columns := 1
 var rows := 1
 while columns < ceili(_terrain.width / SAMPLE_SPACING) and columns < 256:
  columns *= 2
 while rows < ceili(_terrain.depth / SAMPLE_SPACING) and rows < 256:
  rows *= 2
 var pitch := Vector2(_terrain.width / columns, _terrain.depth / rows)
 var fallback: Array[Vector2] = [Vector2.ZERO, Vector2(-.34,-.34), Vector2(.34,-.34),
  Vector2(-.34,.34), Vector2(.34,.34)]
 for order: int in columns * rows:
  var bits := order
  var x_bit := columns >> 1
  var z_bit := rows >> 1
  var cell := Vector2i.ZERO
  # Interleave the high coordinate bits first rather than filling rows from
  # one corner. Fixed XOR offsets put the first samples inside the quadrants.
  while x_bit > 0 or z_bit > 0:
   if x_bit > 0:
    if bits & 1:cell.x |= x_bit
    bits >>= 1
    x_bit >>= 1
   if z_bit > 0:
    if bits & 1:cell.y |= z_bit
    bits >>= 1
    z_bit >>= 1
  cell.x ^= floori(float(columns) / 3.0)
  cell.y ^= floori(float(rows) / 3.0)
  var center := (Vector2(cell) + Vector2(.5,.5)) * pitch - Vector2(_terrain.width,_terrain.depth) * .5
  var seed := float(cell.x * 131 + cell.y * 313)
  var point := center + pitch * Vector2(sin(seed*2.17),cos(seed*3.73)) * .27
  if not _dry(point.x,point.y):
   for offset: Vector2 in fallback:
    point = center + pitch * offset
    if _dry(point.x,point.y):break
  if _dry(point.x,point.y):
   _land_samples.append(_ground_point(point.x,point.y))
   var z: float=point.y
   var ripple: float=sin(z*.32)*.55+sin(z*.81)*.25
   var flank: float=.45+.55*smoothstep(.12,.8,absf(sin(z*.079)))
   var push: float=sin(z*.36)*2.6+sin(z*.91)*.7+flank*5.0
   _sample_front_offsets.append(Vector2(point.x-ripple,push))

func _layout_world_samples(frontier: float) -> void:
 var red := PackedInt32Array()
 var blue := PackedInt32Array()
 for index: int in _sample_front_offsets.size():
  var sample: Vector2=_sample_front_offsets[index]
  var signed_front: float=sample.x-frontier-sample.y*_reserve_layout_pressure
  if signed_front<=FRONT_CACHE_MARGIN:red.append(index)
  if signed_front>=-FRONT_CACHE_MARGIN:blue.append(index)
 _teams[0].world_candidates=red
 _teams[1].world_candidates=blue

func _owned_depth(team: Formation, point: Vector3) -> float:
 if _advancing(team):return (_live_front_x-point.x)*team.direction
 return (_lane_front(_live_front_x,point.z,_live_pressure) - point.x) * team.direction

func _cache_armor_cells(team:Formation)->void:
 team.armor_cells.clear()
 for tank:VehicleSlot in team.tanks:
  if tank.destroyed or not tank.model.visible:continue
  var center:=tank.model.position
  var cell:=Vector2i(floori(center.x/4.0),floori(center.z/4.0))
  for dx:int in range(-1,2):
   for dz:int in range(-1,2):
    var key:=cell+Vector2i(dx,dz)
    if not team.armor_cells.has(key):team.armor_cells[key]=[]
    team.armor_cells[key].append(center)

# Cheap local crowd clearance; no physics body per animated instance.
func _avoid_armor(team:Formation,candidate:Vector3,previous:Vector3)->Vector3:
 var cell:=Vector2i(floori(candidate.x/4.0),floori(candidate.z/4.0))
 var point:=candidate
 for formation:Formation in _teams:
  if not formation.armor_cells.has(cell):continue
  for center:Vector3 in formation.armor_cells[cell]:
   var offset:=Vector2(point.x-center.x,point.z-center.z)
   if offset.length_squared()>=TANK_CLEARANCE*TANK_CLEARANCE:continue
   if offset.length_squared()<.001:offset=Vector2(0.0,team.direction)
   offset=offset.normalized()*(TANK_CLEARANCE+.13)
   var safe:=Vector3(center.x+offset.x,point.y,center.z+offset.y)
   if _dry(safe.x,safe.z) and (not previous.is_finite() or _owned_depth(team,safe)>.1 or _owned_depth(team,previous)<.1):point=safe
   else:return previous if previous.is_finite() else candidate
 return point

func _tank_position_blocked(slot:VehicleSlot,point:Vector3)->bool:
 for team:Formation in _teams:
  for other:VehicleSlot in team.tanks:
   if other==slot or other.destroyed or not other.model.visible or not other.target.is_finite():continue
   var dx:=other.model.position.x-point.x
   if absf(dx)>TANK_SPACING:continue
   var dz:=other.model.position.z-point.z
   if dx*dx+dz*dz<TANK_SPACING*TANK_SPACING:return true
 return false

func _contact_point(direction: float, z: float, back: float) -> Vector3:
 var line:=_lane_front(_live_front_x,z,_live_pressure)
 if is_instance_valid(forest):
  var home:=gates[int(direction<0.)]
  var room:float=(line-home.x)*direction-2.5
  if z<minf(gates[0].z,gates[1].z)-18.:room-=16.
  if room<2.:return Vector3.INF
  # Fold deeper ranks back into usable ground as the pocket contracts.
  # Clamping the whole rear guard to the wall creates a second pile-up.
  if back>room:back=1.5+fposmod(back-1.5,room-1.5)
 var x:float=line-direction*back
 if _dry(x,z):
  return _ground_point(x,z)
 return Vector3.INF

func _layout_contact_slots() -> void:
 # Interleave five ranks so even a small surviving squad has depth.
 # Paired stretches are preferred, but a coastline cannot erase an entire side.
 var unpaired: Array[PackedVector3Array]=[PackedVector3Array(),PackedVector3Array()]
 for team: Formation in _teams:team.contact_slots.clear()
 for rank: int in FRONT_RANKS:
  for lane: int in FRONT_LANES:
   var offset: float=float((lane+1)>>1)*(1.0 if lane%2==1 else -1.0)
   var z: float=_terrain.depth*.035+offset*(_terrain.depth*.94/float(FRONT_LANES))+sin(float(lane)*.56)*.13
   var row:=rank
   if is_instance_valid(forest):
    row=rank-rank%5+posmod(lane*3+rank*2,5)
   var depth: float=FRONT_LINE_DISTANCE+row*1.72+sin(float(lane)*1.74)*.22
   var center:=_lane_front(_live_front_x,z,_live_pressure)
   var red_dry:=_dry(center-depth,z)
   var blue_dry:=_dry(center+depth,z)
   if not red_dry and not blue_dry:continue
   var coordinate:=Vector3(z,z+.09*sin(float(rank)*2.8+float(lane)*.7),depth)
   if red_dry and blue_dry:
    _teams[0].contact_slots.append(coordinate)
    _teams[1].contact_slots.append(coordinate)
   elif red_dry:unpaired[0].append(coordinate)
   else:unpaired[1].append(coordinate)
  if _teams[0].contact_slots.size()>=_formation_limit and _teams[1].contact_slots.size()>=_formation_limit:break
 for index: int in _teams.size():
  if _teams[index].contact_slots.size()<_formation_limit:
   _teams[index].contact_slots.append_array(unpaired[index])

# Boot contact uses actual ground travel in the rifle frame. Keep the cycle
# continuous when the player changes direction or a squad starts retreating.
static func _stride(actor:InfantrySlot,motion:Vector3,dt:float,distance:float)->void:
 if dt<=0.0:return
 var pace:=distance/dt
 var amount:=smoothstep(.025,.8,pace)*lerpf(.49,1.0,smoothstep(.42,4.65,pace))
 actor.gait=lerpf(actor.gait,amount,1.0-exp(-dt*18.0))
 if distance<.0001:return
 var yaw:=lerp_angle(actor.heading,actor.aim_yaw,actor.aim_weight)
 var forward:=-(motion.x*sin(yaw)+motion.z*cos(yaw))/distance
 var right:=(motion.x*cos(yaw)-motion.z*sin(yaw))/distance
 var desired:=Vector2(forward,right).limit_length()
 actor.stride_direction=actor.stride_direction.lerp(desired,1.0-exp(-dt*23.0))
 var cadence:=lerpf(5.4,2.62,smoothstep(1.1,5.8,pace))*(1.0+.064*sin(actor.seed*7.31))
 actor.stride_phase=fposmod(actor.stride_phase+minf(dt*18.5,distance*cadence),TAU)

# Snapshot the previous frame so the last soldier to move never gets priority.
# A bounded 3x3 grid search also works with the high-count proxy formations.
const PERSONAL_RADIUS:=.86
const LOCAL_CELLS:=[-513,-512,-511,-1,0,1,511,512,513]

func _spacing_key(point:Vector3)->int:
 return floori(point.x/PERSONAL_RADIUS)+512*floori(point.z/PERSONAL_RADIUS)

func _clearance(team:Formation, actor:InfantrySlot, point:Vector3)->Vector3:
 var key:=_spacing_key(point)
 var push:=Vector3.ZERO
 for offset:int in LOCAL_CELLS:
  var other:InfantrySlot=team.spacing.get(key+offset)
  if other==null or actor==other:continue
  var delta:=point-other.spacing_point
  delta.y=0.0
  var d2:=delta.length_squared()
  if d2>=PERSONAL_RADIUS*PERSONAL_RADIUS:continue
  if d2<.00001:
   push+=Vector3(cos(actor.seed),0,sin(actor.seed))*.78
  else:
   var d:=sqrt(d2)
   push+=delta*((PERSONAL_RADIUS-d)/d)
 return push.limit_length(.68)

func _move_guard(team: Formation, actor: InfantrySlot, target: Vector3, dt: float, run: bool, face_front:=true) -> void:
 var previous := actor.point
 var speed := FRONT_MOVE_SPEED*(1.04+.12*sin(actor.seed)) if run else 1.9+.35*sin(actor.seed)
 if not previous.is_finite() or not _dry(previous.x,previous.z):
  actor.point=_avoid_armor(team,target,Vector3.INF)
  actor.heading=-team.direction*PI*.5
  actor.gait=0.0
  actor.velocity=Vector3.ZERO
  actor.intent=Vector3.INF
  return
 var owned:=_owned_depth(team,previous)
 var mobile:=run and is_instance_valid(forest)
 var retreat:=mobile and (owned<1.8 or (target.x-previous.x)*team.direction< -1.25)
 var goal:=target
 if run:
  # Give each guard time to react. Do not drag an entire rank to a new
  # raster slot in a single frame or jitter a firing stance for tiny shifts.
  if retreat or _last_elapsed>=actor.rethink_at or not actor.intent.is_finite() or owned<.75:
   var rhythm:=fposmod(actor.seed*8.37+floorf(_last_elapsed*.72)*.391,1.0)
   actor.rethink_at=_last_elapsed+lerpf(.19,.81,rhythm)
   actor.intent=target
   if owned>1.2 and previous.distance_squared_to(target)<.44:actor.intent=previous
  goal=actor.intent
 var dest:=goal-previous
 dest.y=0.0
 if retreat:
  # First recover depth, then work sideways into a gap. A new dry lane
  # on the other flank must not make a retreating soldier run parallel
  # to the border while it overtakes him.
  var buffer:=3.6+sin(actor.seed*4.17)*1.45
  var back:=maxf(-dest.x*team.direction,buffer-owned)
  dest.x=-team.direction*back
  dest.z=clampf(dest.z,-back*.6-1.,back*.6+1.)
 var distance:=dest.length()
 # Ease the last metre instead of snapping between two fixed walking speeds.
 if run:
  var depth:=owned
  var hurry:=smoothstep(3.5,17.0,distance)*smoothstep(4.5,16.0,depth)
  speed*=lerpf(.59,1.0,smoothstep(2.6,7.0,depth))+hurry*.48
  var drive:=dest.x*team.direction/maxf(.001,distance)
  speed=minf(speed,lerpf(1.96+.25*sin(actor.seed),7.25,smoothstep(-.50,.92,drive)))
  if actor.flash_until>_last_elapsed-.24 and owned>1.0:speed*=.22
  if retreat:
   # The old ~2 m/s backpedal could never escape a 4+ m/s front.
   speed=lerpf(4.2,7.8,smoothstep(.6,3.8,-dest.x*team.direction))+.45*sin(actor.seed)
 if run and (mobile or owned>.18):
  var apart:=_clearance(team,actor,previous)
  if apart.length_squared()>.0001:
   # Ease past a neighbour with the same foot and heading integration as walking.
   var away:=apart.normalized()
   var towards:=minf(0.0,dest.dot(away))
   dest-=away*towards*smoothstep(.0,.26,apart.length())
   dest+=apart*2.3
   distance=dest.length()
 var arrival_speed:=speed*clampf(distance/1.65,.14,1.0)
 var target_velocity:=dest.normalized()*arrival_speed if dest.length_squared()>.012 else Vector3.ZERO
 actor.velocity=actor.velocity.move_toward(target_velocity,dt*((25. if retreat else 13.5)+2.6*cos(actor.seed)))
 var step:=previous+actor.velocity.limit_length(distance/maxf(dt,.001))*dt
 if not mobile and owned<.09:
  # Back up only as far as the advancing line requires.
  var edge:=previous+Vector3(team.direction*(owned-.16),0,0)
  if _dry(edge.x,edge.z):step=edge
 step=_avoid_armor(team,step,previous)
 var minimum_depth:=0.0 if _advancing(team) else .06
 if mobile:
  # A tick or pressure wave may already have crossed this actor. Walk
  # back over multiple frames, accepting each step that recovers ground.
  minimum_depth=minf(minimum_depth,owned+dt*.5)
  step=previous+(step-previous).limit_length(dt*9.)
 if not _dry(step.x,step.z) or _owned_depth(team,step)<minimum_depth:
  # A short side-step on dry ground avoids clipping a coastal bend.
  var a:=Vector3(step.x,previous.y,previous.z)
  var b:=Vector3(previous.x,previous.y,step.z)
  if _dry(a.x,a.z) and _owned_depth(team,a)>=minimum_depth:step=a
  elif _dry(b.x,b.z) and _owned_depth(team,b)>=minimum_depth:step=b
  else:
   # A coastal bend can block both axial moves. Try short alternate dry
   # directions without teleporting or turning the actor towards its rear.
   step=previous
   var heading:=dest.normalized()
   var length:=minf(arrival_speed*dt,dest.length())
   for angle:float in [.65,-.65,1.20,-1.20,1.57,-1.57]:
    var around:=previous+heading.rotated(Vector3.UP,angle)*length
    if _dry(around.x,around.z) and _owned_depth(team,around)>=minimum_depth:
     step=_avoid_armor(team,around,previous)
     if mobile:step=previous+(step-previous).limit_length(dt*9.)
     break
 if step.distance_squared_to(previous)>0.000001:
  step.y=_terrain.travel_surface_height(step.x,step.z)
  var motion:=step-previous
  var yaw:=atan2(-motion.x,-motion.z)
  # Art direction: never swivel a marching or low-pose actor toward its own rear.
  var forward_yaw:float=-team.direction*PI*.5
  if run and face_front:
   var aim_offset:=atan2(-team.direction*motion.z,maxf(.001,absf(motion.x)))
   yaw=forward_yaw+clampf(aim_offset,-.58,.58)*(.36 if motion.x*team.direction<0.0 else .92)
  actor.heading=lerp_angle(actor.heading,yaw,1.0-exp(-dt*10.0))
 elif face_front:
  actor.heading=lerp_angle(actor.heading,-team.direction*PI*.5,1.0-exp(-dt*7.0))
 var travel:=step-previous
 _stride(actor,travel,dt,Vector2(travel.x,travel.z).length())
 actor.point=step

# Move a living rear figure into a gap at its current world position. Do not
# create a new soldier on the front while a reserve is already available.
func _promote_reserve(team:Formation,target:Vector3)->InfantrySlot:
 var best_index: int=-1
 var best_distance:=INF
 var count:=team.reserves.size()
 if count==0:return null
 var stride:=maxi(1,count/32)
 var offset:=_combat_rng.randi_range(0,count-1)
 for n:int in mini(32,count):
  var index:=posmod(offset+n*stride,count)
  var actor:InfantrySlot=team.reserve_actors.get(team.reserves[index])
  if actor==null or actor.destroyed or actor.player_controlled or not actor.point.is_finite():continue
  var distance:=actor.point.distance_squared_to(target)
  if distance<best_distance:best_index=index;best_distance=distance
 if best_index<0:return null
 var id:=team.reserves[best_index]
 team.reserves.remove_at(best_index)
 var actor:InfantrySlot=team.reserve_actors[id]
 team.reserve_actors.erase(id)
 actor.patrol_due=0.0
 actor.pose_until=0.0
 return actor

func _sync_infantry(team: Formation, elapsed: float) -> void:
 var movement_delta := clampf(elapsed-team.last_ground_elapsed,0.0,.12) if team.last_ground_elapsed>=0.0 else 0.0
 team.last_ground_elapsed=elapsed
 var requested: int=team.totals.x
 var engaged:=_phase==&"battle"
 var advancing:=_advancing(team)
 # Small armies remain on the visible front. Large armies fill both the
 # contact ranks and the rest of their territory.
 var front_share:=lerpf(.40,1.0,smoothstep(8.0,80.0,_last_battle_elapsed)) if engaged else .40
 var leader_count: int=requested if advancing or team.launch_wave else mini(requested,maxi(60,ceili(requested*front_share)))
 var promotions_left:=12
 var approach: float=(1.0-smoothstep(0.0,5.0,_last_battle_elapsed))*5.2
 var start_quota:=mini(team.deploy_quota,requested) if not team.dispatch_routes.is_empty() else 0
 team.deploy_quota=0
 var active_leaders: int=0
 var slot_count:=mini(leader_count,_advance_slot_count()) if advancing else team.contact_slots.size()
 for slot_index:int in slot_count:
  if active_leaders>=leader_count:break
  var offset_seed:=float(active_leaders)*1.71+team.direction
  var depth:=0.0
  var lane_z:float
  var desired:Vector3
  if advancing:
   desired=_advance_point(slot_index)
   lane_z=desired.z
  else:
   var coordinate:=team.contact_slots[slot_index]
   lane_z=coordinate.y
   var stagger:=maxf(0.0,1.0-smoothstep(0.0,4.0+fposmod(offset_seed,2.0),_last_battle_elapsed))*1.8
   # Hold a position for a few seconds, alternating cover and movement
   # with an independent cadence per soldier. No synchronized sine sweeps.
   var period:=2.5+fposmod(offset_seed*4.57,3.25)
   var order:=floorf((elapsed+fposmod(offset_seed*1.73,period))/period) if engaged else 0.0
   var lateral:=sin(offset_seed*2.39)*.51+sin(order*2.07+offset_seed*5.7)*.69
   var bias:=sin(order*1.49+offset_seed*4.33)
   depth=maxf(1.85,coordinate.z+approach+stagger+sin(offset_seed*1.13)*.85+bias*(.52 if coordinate.z<24.0 else 1.56))
   desired=_contact_point(team.direction,lane_z+lateral,depth)
   if not desired.is_finite():desired=_contact_point(team.direction,coordinate.x,depth-1.0)
   if not desired.is_finite():continue
  if active_leaders==team.vanguard.size():
   var fresh:InfantrySlot=null
   if engaged and promotions_left>0 and not team.reserves.is_empty():
    fresh=_promote_reserve(team,desired)
    if fresh!=null:promotions_left-=1
   if fresh==null and engaged and not team.reserves.is_empty():break
   if fresh==null:fresh=InfantrySlot.new()
   fresh.seed=offset_seed
   fresh.next_hop=3.0+fposmod(offset_seed*7.67,14.0)
   team.vanguard.append(fresh)
  var slot: InfantrySlot=team.vanguard[active_leaders]
  # Keep survivors at their last positions instead of materializing a new
  # front guard and dropping a living soldier from the end of the queue.
  if slot.destroyed and team.vanguard.size()>requested:
   while team.vanguard.size()>requested and slot.destroyed:
    slot=team.vanguard.pop_back()
   team.vanguard[active_leaders]=slot
  if slot.destroyed:
   var replacement:InfantrySlot=null
   if engaged and promotions_left>0:
    replacement=_promote_reserve(team,desired)
    if replacement!=null:promotions_left-=1
   if replacement==null and engaged and not team.reserves.is_empty():
    active_leaders+=1
    continue
   slot=replacement if replacement!=null else InfantrySlot.new()
   slot.seed=offset_seed
   slot.next_pose=elapsed+2.0+fposmod(offset_seed*3.7,12.0)
   team.vanguard[active_leaders]=slot
  if slot.player_controlled:
   slot.origin_z=lane_z
   active_leaders+=1
   continue
  if start_quota>0 and engaged and active_leaders>=maxi(0,leader_count-start_quota) and (not slot.point.is_finite() or elapsed<.01) and not is_finite(slot.deploy_born):
   const POSTERNS:=[1,5,2,4,0,6]
   slot.deploy_gate=POSTERNS[team.next_gate%6]
   var paired:=team.launch_wave
   var stagger:=fposmod(slot.seed*5.328,.062 if paired else .105)
   slot.deploy_born=maxf(elapsed,team.next_guard_exit)+stagger
   slot.deploy_lane=sin(slot.seed*4.1)*.35
   if paired:slot.deploy_lane=(.45 if team.next_gate<6 else -.45)+slot.deploy_lane*.32
   team.next_gate=(team.next_gate+1)%(12 if paired else 6)
   if team.next_gate==0:team.next_guard_exit=maxf(elapsed,team.next_guard_exit)+(.19 if paired else .27)
  if is_finite(slot.deploy_born):
   if engaged and _dispatch_guard(team,slot,elapsed):
    active_leaders+=1
    continue
   slot.deploy_born=-INF
  if slot.next_pose<=0.0:slot.next_pose=elapsed+2.0+fposmod(offset_seed*3.7,12.0)
  if engaged and not advancing and depth<19.0 and elapsed>=slot.next_pose:
   slot.pose_until=elapsed+1.0+fposmod(slot.seed*2.1,2.2)
   slot.next_pose=slot.pose_until+5.0+fposmod(slot.seed*4.9,10.0)
  var low_pose:=.89 if engaged and not advancing and elapsed<slot.pose_until and (not slot.point.is_finite() or slot.point.distance_squared_to(desired)<8.0) else 0.0
  if not slot.point.is_finite() and engaged and not advancing:
   var staging:=_contact_point(team.direction,lane_z,depth+minf(6.0,2.0+fposmod(offset_seed,4.0)))
   if staging.is_finite():slot.point=staging;slot.heading=-team.direction*PI*.5
  # Kneeling pauses locomotion until the individual stance ends; movement
  # and pose are blended independently to keep boots grounded.
  if low_pose>0.0 and slot.point.is_finite() and _owned_depth(team,slot.point)>.32 and (not is_instance_valid(forest) or (desired.x-slot.point.x)*team.direction> -1.25):
   slot.velocity=Vector3.ZERO
   slot.gait=lerpf(slot.gait,0.0,1.0-exp(-movement_delta*11.0))
   slot.heading=lerp_angle(slot.heading,-team.direction*PI*.5,1.0-exp(-movement_delta*8.0))
  else:_move_guard(team,slot,desired,movement_delta,engaged)
  slot.brace=lerpf(slot.brace,low_pose*(1.0-slot.gait),1.0-exp(-movement_delta*8.0))
  # Rare short game locomotion transitions. The visual hull remains on the ground.
  if engaged and slot.gait>.65 and slot.brace<.12 and elapsed>=slot.next_hop and slot.hop_started<0.0 and posmod(active_leaders,19)==0 and absf(slot.point.y-desired.y)>.55:
   slot.hop_started=elapsed
   slot.next_hop=elapsed+12.0+fposmod(slot.seed*7.0,17.0)
  if slot.hop_started>=0.0:
   var hop_t:=clampf((elapsed-slot.hop_started)/.40,0.0,1.0)
   slot.hop=.28*sin(PI*hop_t)
   if hop_t>=1.0:slot.hop_started=-1.0;slot.hop=0.0
  slot.origin_z=lane_z
  active_leaders+=1
 if team.vanguard.size()>active_leaders:
  for index:int in range(active_leaders,team.vanguard.size()):
   team.vanguard[index].on_field=false
  team.vanguard.resize(active_leaders)
 var reserve_exclusion: float=24.0 if active_leaders>0 else 9.0
 var reserve_goal: int=requested-team.vanguard.size()
 # With a stationary front, reserve sets only need work when a count changes.
 if team.reserves.size()==reserve_goal and is_equal_approx(team.reserve_margin,reserve_exclusion+_reserve_layout_x*team.direction) and team.pending_infantry_losses.is_empty():
  return
 team.reserve_margin=reserve_exclusion+_reserve_layout_x*team.direction
 var keep: Dictionary[int,bool]={}
 var reserves:=PackedInt32Array()
 for id: int in team.reserves:
  if reserves.size()>=reserve_goal:break
  var previous_actor:InfantrySlot=team.reserve_actors.get(id)
  if previous_actor!=null and previous_actor.player_controlled:
   reserves.append(id);keep[id]=true;continue
  if _owned_depth(team,_land_samples[id])<=reserve_exclusion:continue
  if previous_actor!=null and previous_actor.destroyed:continue
  reserves.append(id)
  keep[id]=true
 if reserves.size()<reserve_goal:
  for margin: float in [reserve_exclusion,9.0]:
   for id: int in team.world_candidates:
    if reserves.size()>=reserve_goal:break
    if keep.has(id) or _owned_depth(team,_land_samples[id])<=margin:continue
    var old_actor:InfantrySlot=team.reserve_actors.get(id)
    if old_actor!=null and old_actor.destroyed:team.reserve_actors.erase(id)
    reserves.append(id)
    keep[id]=true
   if reserves.size()>=reserve_goal:break
 team.reserves=reserves
 for id: int in team.reserve_actors.keys():
  if not keep.has(id):
   team.reserve_actors[id].on_field=false
   team.reserve_actors.erase(id)

func _dispatch_guard(team:Formation,actor:InfantrySlot,elapsed:float)->bool:
 var age:=elapsed-actor.deploy_born
 var route:=team.dispatch_routes[actor.deploy_gate]
 if age<0.0:
  actor.point=route.get_point_position(0)
  actor.gait=0.0
  return true
 var length:=route.get_baked_length()
 var travelled:=maxf(0.0,age)*(7.35+sin(actor.seed*1.8)*.65)
 if travelled>=length:
  actor.deploy_born=-INF
  return false
 var point:=route.sample_baked(travelled)
 var tangent:=_route_tangent(route,travelled)
 var spread:=smoothstep(11.0,39.0,travelled)
 var drift:=actor.deploy_lane*(1.0+spread*4.3)+sin(travelled*.19+actor.seed)*.4*spread
 if team.launch_wave:drift+=sin(actor.seed*2.75)*1.7*spread
 var offset:=Vector3(-tangent.z,0,tangent.x)*drift
 if travelled<route.get_point_position(0).distance_to(route.get_point_position(2)) or _dry(point.x+offset.x,point.z+offset.z):point+=offset
 if travelled>9.0:point.y=_terrain.travel_surface_height(point.x,point.z)
 if travelled>15.0:point=_avoid_armor(team,point,actor.point)
 var heading:float=-team.direction*PI*.5
 var difference:=wrapf(atan2(-tangent.x,-tangent.z)-heading,-PI,PI)
 var face:=heading+clampf(difference,-.66,.66)
 actor.heading=lerp_angle(actor.heading,face,.29) if actor.gait>0.0 else face
 actor.point=point
 actor.gait=1.0 if age>=0.0 else 0.0
 actor.stride_phase=fposmod(travelled*(2.21+.11*sin(actor.seed))+actor.seed,TAU)
 actor.stride_direction=Vector2.RIGHT
 actor.velocity=tangent*6.45
 actor.brace=0.0
 actor.hop=0.0
 if is_instance_valid(forest) and travelled>12.5 and _owned_depth(team,point)<4.0:
  actor.deploy_born=-INF
  return false
 return true

func _reserve_guard(team: Formation,id: int,_elapsed: float,dt: float) -> InfantrySlot:
 var anchor:=_land_samples[id]
 var actor:InfantrySlot=team.reserve_actors.get(id)
 if actor==null:
  actor=InfantrySlot.new()
  actor.seed=float(id)*.183
  actor.point=anchor
  actor.heading=-team.direction*PI*.5
  team.reserve_actors[id]=actor
 if actor.player_controlled or actor.destroyed:return actor
 var engaged:=_phase==&"battle"
 # A seeded waypoint is held for several seconds. This avoids every reserve
 # turning in place on a sine wave and leaves stable spacing across the map.
 if actor.patrol_due<=_elapsed or not actor.patrol_target.is_finite() or _owned_depth(team,actor.patrol_target)<.2:
  var cycle:=floorf(_elapsed/5.0)+actor.seed
  var advance:=minf(26.0,maxf(0.0,_owned_depth(team,actor.point)-11.0)) if engaged else 0.0
  var base:=actor.point if engaged else anchor
  var desired:=base+Vector3(team.direction*(advance+sin(cycle*2.43)*1.1),0.0,cos(cycle*1.73)*2.0)
  if engaged and (not _dry(desired.x,desired.z) or _owned_depth(team,desired)<.2):
   # Stay on the current land instead of returning to the original rear anchor.
   desired=actor.point
   for side_step:float in [3.0,-3.0,6.0,-6.0,10.0,-10.0]:
    var alternate:=base+Vector3(team.direction*minf(advance,6.0),0.0,side_step)
    if _dry(alternate.x,alternate.z) and _owned_depth(team,alternate)>.2:
     desired=alternate
     break
  actor.patrol_target=desired if _dry(desired.x,desired.z) and _owned_depth(team,desired)>.2 else anchor
  actor.patrol_due=_elapsed+(2.9+fposmod(actor.seed*2.17,.9) if engaged and advance>0 else 4.5+fposmod(actor.seed*2.17,5.0))
 _move_guard(team,actor,actor.patrol_target,dt,engaged,engaged)
 actor.brace=lerpf(actor.brace,.38*(1.0-actor.gait) if engaged and _owned_depth(team,actor.point)<24.0 else 0.0,1.0-exp(-dt*9.0))
 return actor

func _draw_infantry(team: Formation, elapsed: float, viewer: Vector3) -> Dictionary:
 var dt:=clampf(elapsed-team.last_ground_elapsed,0.0,.12) if team.last_ground_elapsed>=0.0 else 0.0
 team.spacing.clear()
 if _phase==&"battle":
  for guard:InfantrySlot in team.visible_actors:
   if not guard.destroyed and guard.point.is_finite():
    guard.spacing_point=guard.point
    team.spacing[_spacing_key(guard.point)]=guard
 _sync_infantry(team,elapsed)
 team.riflemen.clear()
 team.rifle_actors.clear()
 team.visible_actors.clear()
 var close_limit:int=[24,48,92,CLOSE_INFANTRY_BUDGET][_graphics_quality]
 var mid_limit:int=[48,96,144,MID_INFANTRY_BUDGET][_graphics_quality]
 var near_count := 0
 var mid_count := 0
 var far_count := 0
 var near_front := 0
 var far_rear := 0
 team.marching_count=0
 team.walker=Vector3.INF
 var walk_radius:=team.boots.max_distance*team.boots.max_distance
 team.braced_count=0
 var front_count := team.vanguard.size()
 # For very large army totals, each visible figure represents a bounded
 # share of the official counter. Losing that figure reduces its share.
 @warning_ignore("integer_division")
 var represented:=maxi(1,team.actual_troops/maxi(1,team.totals.x))
 var remainder:=team.actual_troops%maxi(1,team.totals.x)
 # Fill the expensive mesh budget with the soldiers nearest the viewer,
 # not the first soldiers in the row order. The nearest figures retain detail.
 var actors: Array[InfantrySlot]=[]
 var near_buckets:=PackedInt32Array()
 # Overview shots do not need the near-camera sorting pass.
 var near_possible:=viewer.is_finite() and viewer.y<60.
 if near_possible:near_buckets.resize(47)
 for index: int in front_count+team.reserves.size():
  var actor:InfantrySlot=team.vanguard[index] if index<front_count else _reserve_guard(team,team.reserves[index-front_count],elapsed,dt)
  actors.append(actor)
  if near_possible and elapsed>=actor.deploy_born:
   var distance:=viewer.distance_squared_to(actor.point)
   if distance<2116.0:near_buckets[int(sqrt(distance))]+=1
 var near_radius:=34.0
 var mid_radius:=46.0
 var accumulated:=0
 var near_filled:=false
 for bucket: int in near_buckets.size():
  accumulated+=near_buckets[bucket]
  if not near_filled and accumulated>=close_limit:
   near_radius=minf(near_radius,float(bucket+1));near_filled=true
  if accumulated>=close_limit+mid_limit:
   mid_radius=minf(mid_radius,float(bucket+1));break
 var reserve_slot:=int(int(_controlled_unit.get("unit_kind",-1))==0 and int(_controlled_unit.side)==int(team.direction<0.))
 for index: int in actors.size():
  var march:InfantrySlot=actors[index]
  march.on_field=not march.destroyed and march.point.is_finite() and (not is_finite(march.deploy_born) or elapsed>=march.deploy_born)
  if not march.on_field:continue
  march.represented=represented+int(index<remainder)
  var point := march.point
  var depth := _owned_depth(team,point)
  var gait := march.gait
  var brace := march.brace
  var flash:=clampf((march.flash_until-elapsed)/.17,0.0,1.0) if _can_fire or _at_boundary else 0.0
  team.marching_count+=int(gait>.14)
  team.braced_count+=int(brace>.3)
  var camera_distance := viewer.distance_squared_to(point)
  if gait>.17 and camera_distance<walk_radius:
   walk_radius=camera_distance
   team.walker=point
   team.pace=gait
  var size := 0.83 + 0.09 * sin(march.seed * 3.77)
  var linger:=1.5 if march.visual_lod<2 else 0.0
  var close := march.player_controlled or (camera_distance < near_radius*near_radius and near_count < close_limit-reserve_slot)
  march.pose_slot=near_count if march.player_controlled else -1
  var middle:=not close and camera_distance<(mid_radius+linger)*(mid_radius+linger) and mid_count<mid_limit
  march.visual_lod=0 if close else 1 if middle else 2
  if not close and not middle:
   size *= lerpf(1.0,1.38,smoothstep(46.0,130.0,sqrt(camera_distance))) if viewer.is_finite() else 1.0
  var slot := near_count if close else mid_count if middle else far_count
  var cycle := march.stride_phase + march.seed * .78
  var step := sin(cycle) * gait
  var recent:=march.flash_until>0.0 and elapsed<march.flash_until+.32
  var firing:=recent and not march.player_controlled
  march.aim_weight=move_toward(march.aim_weight,1.0 if firing else 0.0,dt*(10.0 if firing else 4.0))
  var prepared:=march.reload_until<=elapsed and (recent or (not is_finite(march.deploy_born) and depth<18.0 and gait<.6))
  if not march.player_controlled:march.raise_rifle=move_toward(march.raise_rifle,1.0 if prepared else 0.0,dt*(9.0 if prepared else 3.0))
  var yaw:=lerp_angle(march.heading,march.aim_yaw,march.aim_weight)
  var basis:Basis=Basis(Vector3.UP,yaw).scaled(Vector3.ONE*size)
  var reach:=cos(cycle)*gait*.5
  var pose:=Color(.5+reach*march.stride_direction.x,.5+step*.5,.5+reach*march.stride_direction.y,brace)
  var tint:=team.cloth
  # The instance color's spare alpha encodes lift, then a brief recoil impulse.
  tint.a=1.0-.60*march.raise_rifle if flash<=0.0 else .40*(1.0-flash)
  var render_point:=point+Vector3.UP*march.hop
  if close:
   _write_guard(team.near_buffer,slot,basis,render_point,tint,pose)
   if _graphics_quality>=2 and gait>.66 and march.hop<.025 and _phase==&"battle" and not _warming:
    var heel:=floori(cycle/PI)
    if heel!=march.last_contact:
     if march.last_contact>=0 and posmod(heel+index,4)==0:
      _effects.ground_mark(point+basis.x*(.125 if heel%2==0 else -.125),elapsed,false)
     march.last_contact=heel
  elif middle:
   _write_guard(team.mid_buffer,slot,basis,render_point,tint,pose)
  else:
   _write_guard(team.far_buffer,slot,basis,render_point,tint,pose)
  team.visible_actors.append(march)
  if depth <= (95.0 if _phase==&"battle" else FRONT_STAGE_MAX) and not is_finite(march.deploy_born):
   team.riflemen.append(point)
   team.rifle_actors.append(march)
  near_front += int(depth <= 20.0)
  far_rear += int(depth > FRONT_KEEP_DISTANCE)
  near_count += int(close)
  mid_count += int(middle)
  far_count += int(not close and not middle)
 if near_count>0:team.near_guards.buffer=team.near_buffer
 if mid_count>0:team.mid_guards.buffer=team.mid_buffer
 if far_count>0:team.far_guards.buffer=team.far_buffer
 team.near_guards.visible_instance_count = near_count
 team.mid_guards.visible_instance_count = mid_count
 team.far_guards.visible_instance_count = far_count
 return {"visible":near_count+mid_count+far_count,"reserve":team.reserves.size(),"front":front_count,
  "near_front":near_front,"far_rear":far_rear,"moving":team.marching_count,"braced":team.braced_count,"detailed":near_count,"medium":mid_count}

# RenderingServer's MultiMesh layout: three affine rows, color, then custom data.
static func _write_guard(buffer: PackedFloat32Array,index: int,basis: Basis,
 point: Vector3,tint: Color,pose: Color) -> void:
 var i: int=index*20
 buffer[i]=basis.x.x
 buffer[i+1]=basis.y.x
 buffer[i+2]=basis.z.x
 buffer[i+3]=point.x
 buffer[i+4]=basis.x.y
 buffer[i+5]=basis.y.y
 buffer[i+6]=basis.z.y
 buffer[i+7]=point.y
 buffer[i+8]=basis.x.z
 buffer[i+9]=basis.y.z
 buffer[i+10]=basis.z.z
 buffer[i+11]=point.z
 buffer[i+12]=tint.r
 buffer[i+13]=tint.g
 buffer[i+14]=tint.b
 buffer[i+15]=tint.a
 buffer[i+16]=pose.r
 buffer[i+17]=pose.g
 buffer[i+18]=pose.b
 buffer[i+19]=pose.a

func _rifle_exchange(elapsed: float) -> void:
 var beat:=floori(elapsed/(FIRE_GAP*.5))
 if beat==_last_rifle_beat:return
 _last_rifle_beat=beat
 for side:int in 2:_rifle_side(side,beat,elapsed)

func _aim_rifle(actor:InfantrySlot,target:Vector3,team:Formation,elapsed:float)->void:
 var delta:=target-actor.point
 var forward:float=-team.direction*PI*.5
 actor.aim_yaw=forward+clampf(wrapf(atan2(-delta.x,-delta.z)-forward,-PI,PI),-.67,.67)
 actor.flash_until=elapsed+.121


func _rifle_side(side:int,_beat:int,elapsed:float)->void:
 var team: Formation=_teams[side]
 var opposing: Formation=_teams[1-side]
 var count: int=team.rifle_actors.size()
 if count==0:return
 # Keep a bounded set of active shooters, not a new random rifle every frame.
 # An individual finishes the burst, pauses, then makes room for a squadmate.
 var ratio:=float(team.actual_troops)/maxf(1.,team.actual_troops+opposing.actual_troops)
 var limit:=mini(count,clampi(roundi(3.+6.*ratio),3,9))
 for i:int in range(team.shooters.size()-1,-1,-1):
  var gunner:=team.shooters[i]
  if gunner.destroyed or not gunner.on_field or gunner.player_controlled or gunner.burst_left<=0:
   team.shooters.remove_at(i)
 for n:int in mini(count,limit*3):
  if team.shooters.size()>=limit:break
  var choice:=_combat_rng.randi_range(0,count-1)
  if n==0 and _viewer.is_finite():
   var nearest:=INF
   for i:int in count:
    var guard:=team.rifle_actors[i]
    if guard.destroyed or guard.player_controlled or guard.trigger_at>elapsed or guard.burst_left>0:continue
    var d:=guard.point.distance_squared_to(_viewer)
    if d<nearest:nearest=d;choice=i
  var actor:=team.rifle_actors[choice]
  if actor.player_controlled or actor.destroyed or actor.trigger_at>elapsed or actor.reload_until>elapsed or team.shooters.has(actor):continue
  var target_info:=_select_target(opposing,actor.point,FieldEffects.RIFLE)
  if target_info.is_empty():continue
  actor.burst_target=weakref(target_info.unit)
  actor.burst_kind=target_info.unit_kind
  actor.burst_left=_combat_rng.randi_range(3,7)
  team.shooters.append(actor)
 for actor:InfantrySlot in team.shooters:
  if actor.trigger_at>elapsed:continue
  var enemy:Variant=actor.burst_target.get_ref() if actor.burst_target!=null else null
  var info:={"unit":enemy,"unit_kind":actor.burst_kind}
  if enemy==null or enemy.destroyed or (enemy is InfantrySlot and not enemy.on_field):
   actor.burst_left=0
   continue
  var aim:Vector3=enemy.point+Vector3.UP*(.95-.22*enemy.brace) if enemy is InfantrySlot else enemy.model.position+Vector3.UP
  if actor.point.distance_squared_to(aim)>155.*155. or not _take_round(actor,elapsed):
   actor.burst_left=0
   continue
  actor.burst_left-=1
  if actor.burst_left<=0 or actor.rounds==0:
   actor.burst_left=0
   actor.trigger_at=elapsed+_combat_rng.randf_range(.43,1.13)
  _aim_rifle(actor,aim,team,elapsed)
  var size:=.83+.09*sin(actor.seed*3.77)
  var basis:=Basis(Vector3.UP,lerp_angle(actor.heading,actor.aim_yaw,actor.aim_weight))
  var muzzle:=actor.point+basis*Vector3(-.08,1.24-.18*actor.brace,-.84)*size+Vector3.UP*actor.hop
  var chance:=lerpf(.215,.072,smoothstep(12.,98.,muzzle.distance_to(aim)))*(.86+.32*ratio)
  if actor.gait>.75:chance*=.62
  if actor.brace>.46:chance*=1.17
  _shoot_field(side,FieldEffects.RIFLE,info,muzzle,aim,elapsed,chance)

func _select_target(enemy: Formation, origin: Vector3, weapon: int) -> Dictionary:
 var best: Dictionary={}
 var best_score:=INF
 # Vary visual endpoints across the rendered army instead of repeatedly selecting
 # the exact same closest representation. Bounded samples keep scene work cheap.
 var candidates:=enemy.rifle_actors if weapon==FieldEffects.RIFLE else enemy.visible_actors
 var count:=candidates.size()
 var offset:=_combat_rng.randi_range(0,maxi(count-1,0))
 var spread:=_terrain.depth*(.056 if weapon==FieldEffects.RIFLE else .36)
 var preferred_z:=origin.z+_combat_rng.randf_range(-spread,spread)
 var side:=int(enemy.direction<0.)
 for n:int in mini(count,36):
  var actor:InfantrySlot=candidates[posmod(offset+n*maxi(1,count/36),count)]
  if actor.destroyed or not actor.on_field or not actor.point.is_finite():continue
  var distance:=origin.distance_to(actor.point)
  if distance>155.0 or (weapon==FieldEffects.RIFLE and (origin.x-actor.point.x)*enemy.direction<0.0):continue
  var score:=distance*.38+absf(actor.point.z-preferred_z)*.7+_combat_rng.randf_range(0.0,22.0)
  if actor.targeted_until>_last_elapsed:score+=180.
  if score<best_score and not _protected_wall(side,origin,actor.point+Vector3.UP):
   best_score=score
   best={"unit":actor,"unit_kind":0,"point":actor.point+Vector3.UP*(1.05+actor.hop-.30*actor.brace)}
 for kind: int in range(1,4):
  var slots:Array[VehicleSlot]=enemy.tanks if kind==FieldEffects.TANK else enemy.helicopters if kind==FieldEffects.ROTOR else enemy.jets
  for slot:VehicleSlot in slots:
   if slot.destroyed or slot.health<=0.0 or not is_instance_valid(slot.model) or not slot.model.visible:continue
   var point:Vector3=slot.model.position
   var distance:=origin.distance_to(point)
   if distance>175.0 or (weapon==FieldEffects.RIFLE and (origin.x-point.x)*enemy.direction<0.0):continue
   var score:=distance*.38+absf(point.z-preferred_z)*.7+_combat_rng.randf_range(0.0,22.0)+9.0
   if slot.targeted_until>_last_elapsed:score+=180.
   if score<best_score and not _protected_wall(side,origin,point+Vector3.UP):
    best_score=score
    best={"unit":slot,"unit_kind":kind,"point":point+Vector3.UP*(1.0 if kind==FieldEffects.TANK else 1.6)}
 # Keep a burst on its chosen target, but give the next shooter first pick
 # of other reachable opponents. A last surviving unit remains eligible.
 if not best.is_empty():best.unit.targeted_until=_last_elapsed+.72
 return best

func _lock_target(slot:VehicleSlot,info:Dictionary)->void:
 var unit:Variant=info.get("unit")
 slot.target_unit=weakref(unit) if unit!=null else null
 slot.target_unit_kind=int(info.get("unit_kind",0))
 slot.target_generation=unit.generation if unit is VehicleSlot else 0

func _target_from_slot(enemy:Formation,slot:VehicleSlot,weapon:int=FieldEffects.JET)->Dictionary:
 var unit:Variant=slot.target_unit.get_ref() if slot.target_unit!=null else null
 var point:=Vector3.INF
 if unit is InfantrySlot and not unit.destroyed and unit.on_field:
  point=unit.point+Vector3.UP*(1.05+unit.hop-.30*unit.brace)
 elif unit is VehicleSlot and not unit.destroyed and unit.generation==slot.target_generation and unit.health>0.0 and is_instance_valid(unit.model) and unit.model.visible:
  point=unit.model.position+Vector3.UP*(1.0 if slot.target_unit_kind==FieldEffects.TANK else 1.6)
 if point.is_finite() and not _protected_wall(int(enemy.direction<0.),slot.model.position,point):
  return {"unit":unit,"unit_kind":slot.target_unit_kind,"point":point}
 var info:=_select_target(enemy,slot.model.position,weapon)
 _lock_target(slot,info)
 return info

func _shoot_field(side:int,weapon:int,target:Dictionary,origin:Vector3,aim:Vector3,elapsed:float,accuracy:float)->void:
 if target.is_empty() or _protected_wall(1-side,origin,aim):return
 if not _register_field_hit(side,weapon,target,origin,aim,elapsed,accuracy):
  aim=_miss_point(origin,aim,weapon)
  if _protected_wall(1-side,origin,aim):return
 _effects.shoot(origin,aim,weapon,_teams[side].cloth,elapsed)

func _register_field_hit(attacker_side:int,weapon:int,target:Dictionary,origin:Vector3,aim:Vector3,
  elapsed:float,accuracy:float,player_shot:=false)->bool:
 if _warming or target.is_empty() or not origin.is_finite() or not aim.is_finite():return false
 if _combat_rng.randf()>accuracy:return false
 var distance:=origin.distance_to(aim)
 var travel:=FieldEffects.travel_time(distance,weapon,player_shot)
 var hit_damage:=_field_damage(weapon,int(target.unit_kind))
 _pending_impacts.append({"due":elapsed+travel,"side":1-attacker_side,"kind":int(target.unit_kind),
  "unit":target.unit,"generation":target.unit.generation if target.unit is VehicleSlot else 0,"damage":hit_damage,"point":aim,"source":_controlled_unit.get("unit") if player_shot else null})
 return true

func _miss_point(origin:Vector3,target:Vector3,weapon:int)->Vector3:
 var direction:=origin.direction_to(target)
 var lateral:=Vector3(-direction.z,0.0,direction.x)
 if lateral.length_squared()<.001:lateral=Vector3.RIGHT
 else:lateral=lateral.normalized()
 var spread:float=4.0 if weapon==FieldEffects.RIFLE else 6.5 if weapon==FieldEffects.ROTOR else 8.0
 return target+lateral*_combat_rng.randf_range(-spread,spread)+Vector3.UP*_combat_rng.randf_range(-1.4,2.8)

func _field_damage(weapon:int,target_kind:int)->float:
 if target_kind==0:
  return 1.0 if weapon==FieldEffects.RIFLE or weapon==FieldEffects.ROTOR else 3.0 if weapon==FieldEffects.TANK else 4.0
 if weapon==FieldEffects.TANK:return 3.0
 if weapon==FieldEffects.JET:return 4.0
 if weapon==FieldEffects.ROTOR:return 1.0
 return .25

func _resolve_impacts(elapsed:float)->void:
 for index:int in range(_pending_impacts.size()-1,-1,-1):
  var impact:Dictionary=_pending_impacts[index]
  if float(impact.due)>elapsed:continue
  _pending_impacts.remove_at(index)
  var unit:Variant=impact.get("unit")
  if not (unit is InfantrySlot or unit is VehicleSlot):continue
  var side:int=int(impact.side)
  var kind:int=int(impact.kind)
  var damage:float=float(impact.damage)
  if side<0 or side>=_teams.size():continue
  if unit is InfantrySlot:
   var actor:InfantrySlot=unit
   if actor.destroyed or not actor.on_field:continue
   actor.health-=maxi(1,roundi(damage))
   if actor.health<=0:
    actor.destroyed=true
    if _controlled_unit.get("unit")==actor:control_unit({})
    _teams[side].pending_infantry_losses.append(actor)
    _field_losses.append({"side":side,"kind":0,"count":actor.represented})
    _remaining_units[side]-=actor.represented
  elif unit is VehicleSlot:
   var slot:VehicleSlot=unit
   if slot.destroyed or slot.generation!=int(impact.generation):continue
   slot.health-=damage
   if slot.health<=0.0:
    slot.destroyed=true
    if _controlled_unit.get("unit")==slot:control_unit({})
    var queue:Array=_teams[side].pending_vehicle_losses.get(kind,[])
    queue.append(slot)
    _teams[side].pending_vehicle_losses[kind]=queue
    _field_losses.append({"side":side,"kind":kind,"count":1})
    _remaining_units[side]-=1
  if impact.get("source")!=null and _controlled_unit.get("unit")==impact.source:
   player_hit.emit(unit.destroyed)
  if _remaining_units[side]<=0:
   _cease_fire()
   return

func _aim_point(team: Formation, z: float) -> Vector3:
 var closest := INF
 var best := Vector3.INF
 for lane: Vector3 in team.lanes:
  var difference := absf(lane.z - z)
  if difference < closest:
   closest = difference
   best = lane
 return _ground_point(best.x, best.z) + Vector3.UP * 0.07 if best.is_finite() else best

func _animated_guard(mesh: Mesh) -> Mesh:
 if not mesh is ArrayMesh:
  return mesh
 var copy := mesh.duplicate() as ArrayMesh
 for surface: int in copy.get_surface_count():
  var material := copy.surface_get_material(surface)
  var stride: ShaderMaterial
  if material is BaseMaterial3D:
   stride = ShaderMaterial.new()
   stride.shader = GUARD_STRIDE
   stride.set_shader_parameter("tone", material.albedo_color)
   stride.set_shader_parameter("metallic", material.metallic)
   stride.set_shader_parameter("roughness", material.roughness)
   stride.set_shader_parameter("field_detail", true)
   stride.set_shader_parameter("faction_cloth", material.resource_name == "FactionCloth")
  elif material is ShaderMaterial and material.shader == GUARD_STRIDE:
   # The far material is also in use by the normal campaign.
   stride = material.duplicate() as ShaderMaterial
  else:
   continue
  stride.set_shader_parameter("split_pose",true)
  if (copy.surface_get_format(surface) & Mesh.ARRAY_FORMAT_TEX_UV2) == 0:
   stride.set_shader_parameter("split_lod_garment", LOD_GARMENT.get(material.resource_name, 0.0))
  copy.surface_set_material(surface, stride)
 return copy

func _guard_batch(mesh: Mesh, capacity: int, bounds: AABB) -> MultiMesh:
 var instance := MultiMeshInstance3D.new()
 instance.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
 var batch := MultiMesh.new()
 batch.transform_format = MultiMesh.TRANSFORM_3D
 batch.use_colors = true
 batch.use_custom_data = true
 batch.mesh = mesh
 batch.instance_count = capacity
 batch.visible_instance_count = 0
 batch.custom_aabb = bounds
 instance.multimesh = batch
 add_child(instance)
 return batch

func _draw_support(team: Formation, enemy: Formation, elapsed: float,
  viewer: Vector3, delta: float) -> void:
 for kind:int in range(1,4):
  var slots:Array[VehicleSlot]=team.tanks if kind==FieldEffects.TANK else team.helicopters if kind==FieldEffects.ROTOR else team.jets
  if kind==FieldEffects.TANK and is_instance_valid(forest) and team.battery.size()<team.totals.y:
   for tank:VehicleSlot in slots:
    if team.battery.size()>=team.totals.y:break
    if tank.model.visible and not tank.destroyed:team.battery.append(tank.model.position)
  var wanted:int=mini(team.totals.y,team.battery.size()) if kind==FieldEffects.TANK else team.totals[kind]
  _grow_pool(slots,wanted,team,kind)
  var active_count:=0
  # Existing surviving representatives stay visible, regardless of array order.
  for index:int in slots.size():
   var slot:VehicleSlot=slots[index]
   if slot.destroyed:continue
   if active_count>=wanted or (kind!=FieldEffects.TANK and not slot.base.is_finite()):
    slot.model.hide()
    continue
   slot.model.show()
   active_count+=1
  # Huge armies have replacements after a delay, only while the authoritative
  # inventory has more vehicles than the visible budget. A wreck never revives.
  if active_count<wanted and _phase==&"battle":
   for slot:VehicleSlot in slots:
    if active_count>=wanted:break
    if not slot.destroyed or elapsed<slot.reappear_at or not is_finite(slot.reappear_at):continue
    if kind!=FieldEffects.TANK and not slot.base.is_finite():continue
    slot.generation+=1
    slot.destroyed=false
    slot.health=slot.maximum_health
    slot.reappear_at=-1.0
    slot.last_wreck_at=-INF
    slot.route_cycle=-1
    slot.shot_beat=-1
    slot.target=Vector3.INF
    slot.target_unit=null
    slot.visual_aim=Vector3.INF
    slot.visual_aim_due=0.
    slot.targeted_until=-INF
    slot.model.show()
    active_count+=1
  var occupied:Dictionary[int,bool]={}
  for slot:VehicleSlot in slots:
   if slot.pad!=null:slot.pad.visible=slot.model.visible and not slot.destroyed
   if not slot.model.visible or slot.destroyed:
    if slot.engine!=null and slot.engine.playing:slot.engine.stop()
    continue
   if kind==FieldEffects.TANK:
    var position_index:=slot.role_index%team.battery.size()
    while occupied.has(position_index):position_index=(position_index+1)%team.battery.size()
    occupied[position_index]=true
    _tank(slot,team,enemy,position_index,elapsed,delta)
   elif kind==FieldEffects.ROTOR:
    _helicopter(slot,team,enemy,slot.role_index,elapsed,viewer,delta)
   else:
    _jet(slot,team,enemy,slot.role_index,elapsed,viewer,delta)

func _grow_pool(pool: Array[VehicleSlot], count: int, team: Formation, kind: int) -> void:
 while pool.size() < count:
  var index := pool.size()
  var slot := VehicleSlot.new()
  slot.role_index=index
  match kind:
   FieldEffects.TANK:
    slot.model = Vehicles.split_tank()
    slot.model.scale = Vector3.ONE * TANK_SCALE
    slot.turret = slot.model.get_node(^"Turret")
    slot.muzzle = slot.turret.get_node(^"GunPivot/CannonMuzzle")
   FieldEffects.ROTOR:
    slot.model = Vehicles.helicopter()
    slot.model.scale = Vector3.ONE * 2.85
    slot.rotor = slot.model.get_node(^"MainRotor")
    slot.tail = slot.model.get_node(^"TailRotor")
    slot.muzzle = slot.model.get_node(^"NoseGunMuzzle")
    slot.base = _airfield(team, index, false)
   FieldEffects.JET:
    slot.model = Vehicles.jet()
    slot.model.scale = Vector3.ONE * 3.55
    slot.base = _airfield(team, index, true)
  slot.maximum_health=7.5 if kind==FieldEffects.TANK else 5.0 if kind==FieldEffects.ROTOR else 6.0
  slot.health=slot.maximum_health
  _paint_armor(slot.model, team, kind)
  if kind==FieldEffects.TANK:
   (slot.model.get_node(^"Chassis") as MeshInstance3D).cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_ON
   (slot.turret.get_node(^"TurretArmor") as MeshInstance3D).cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_ON
  slot.model.hide()
  add_child(slot.model)
  if kind != FieldEffects.TANK and slot.base.is_finite() and team.carrier==null:
   slot.pad=_launch_pad(slot.base,team.cloth,kind==FieldEffects.JET)
   slot.pad.hide()
  if kind != FieldEffects.TANK:
   slot.engine = RealmBattleAudio.approach_player(self, kind == FieldEffects.JET, true)
  else:slot.engine=RealmBattleAudio.split_vehicle_player(self)
  pool.append(slot)

func _launch_pad(point: Vector3,tint: Color,runway: bool) -> MeshInstance3D:
 var instance:=MeshInstance3D.new()
 var slab:=BoxMesh.new()
 slab.size=Vector3(3.7 if runway else 2.5,.055,1.35 if runway else 2.5)
 instance.mesh=slab
 var asphalt:=StandardMaterial3D.new()
 asphalt.albedo_color=Color("333b3b").lerp(tint,.13)
 asphalt.roughness=.96
 instance.material_override=asphalt
 instance.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
 instance.position=point+Vector3.UP*.035
 add_child(instance)
 var markings:=MultiMeshInstance3D.new()
 var mesh:=BoxMesh.new()
 mesh.size=Vector3.ONE
 var surface:=StandardMaterial3D.new()
 surface.albedo_color=Color("e6d6af")
 surface.roughness=.91
 mesh.material=surface
 var batch:=MultiMesh.new()
 batch.transform_format=MultiMesh.TRANSFORM_3D
 batch.mesh=mesh
 batch.instance_count=6 if runway else 3
 for i: int in batch.instance_count:
  var center:=Vector3.ZERO
  var size:=Vector3(.40,.016,.07)
  if runway:center=Vector3((float(i)-2.5)*.55,.038,0)
  elif i<2:
   center=Vector3((float(i)*2.0-1.0)*.43,.038,0)
   size=Vector3(.08,.016,.85)
  else:
   center=Vector3(0,.038,0)
   size=Vector3(.86,.016,.08)
  batch.set_instance_transform(i,Transform3D(Basis.from_scale(size),center))
 markings.multimesh=batch
 markings.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
 instance.add_child(markings)
 return instance

func _paint_armor(model: Node3D, team: Formation, kind: int) -> void:
 for part: MeshInstance3D in model.find_children("*", "MeshInstance3D", true, false):
  for surface: int in part.mesh.get_surface_count():
   var source := part.mesh.surface_get_material(surface) as StandardMaterial3D
   if source == null:
    continue
   var armor := source.resource_name == "GreenCombatArmor"
   var jet_alloy := kind == FieldEffects.JET and is_equal_approx(source.metallic, 0.2)
   if kind==FieldEffects.TANK and source.resource_name!="CombatGlass":
    if not team.tank_paint.has(source):
     var coating:=ShaderMaterial.new()
     coating.shader=TANK_COAT
     coating.set_shader_parameter("team_tint",Color("e0ede5").lerp(team.cloth,.86) if armor else Color.WHITE)
     coating.set_shader_parameter("metal_strength",.16 if armor else .07)
     team.tank_paint[source]=coating
    part.set_surface_override_material(surface,team.tank_paint[source]);continue
   if not (armor or jet_alloy):
    continue
   if not team.paint.has(source):
    var paint := source.duplicate() as StandardMaterial3D
    paint.albedo_color = Color("ecf0ec").lerp(team.cloth,.87)
    if kind==FieldEffects.TANK:
     paint.metallic=.16;paint.roughness=.78
    team.paint[source] = paint
   part.set_surface_override_material(surface, team.paint[source])

# Smooth corners over a hull length. Tanks queue behind the gate if the
# leading vehicle slows down. Blocked time is never converted to distance.
func _route_tangent(route:Curve3D,distance:float)->Vector3:
 var before:=route.sample_baked(maxf(0.0,distance-1.55))
 var after:=route.sample_baked(minf(distance+2.1,route.get_baked_length()))
 return Vector3(after.x-before.x,0,after.z-before.z).normalized()

func _exit_tank(slot:VehicleSlot,team:Formation,destination:Vector3,elapsed:float,delta:float)->bool:
 var model:=slot.model
 var route:=team.dispatch_routes[3]
 if elapsed<slot.deploy_born:
  model.hide()
  return true
 var dt:=clampf(delta,0,.12)
 var distance:=slot.course_progress
 var travelled:=distance+dt*10.0 if slot.target.is_finite() else 0.0
 # Only follow the common centreline through the arch. The inland part of
 # the infantry path can turn back at a grid cell and jam the whole convoy.
 if distance>=16.0:return false
 travelled=minf(travelled,16.0)
 var heading:=_route_tangent(route,travelled)
 var point:=route.sample_baked(travelled)
 if travelled>10.0:point.y=_terrain.travel_surface_height(point.x,point.z)
 if _tank_position_blocked(slot,point):
  if not slot.target.is_finite():model.hide()
  elif _outside_keep(model.position):return false
  return true
 model.position=point
 var yaw:=atan2(heading.x,heading.z)
 model.rotation.y=rotate_toward(model.rotation.y,yaw,dt*1.58) if slot.target.is_finite() else yaw
 slot.course_progress=travelled
 slot.target=destination
 slot.driving_speed=10.0
 return true

func _can_drive(slot:VehicleSlot,point:Vector3,team:Formation)->bool:
 if not _dry(point.x,point.z):return false
 if not _outside_keep(point):
  # The player may give back control while still inside the central arch.
  if (point.x-team.gate_exit.x)*team.direction>2.0 or absf(point.z-team.gate_exit.z)>1.5:return false
  if (point.x-slot.model.position.x)*team.direction<=0.:return false
 if (point.x-_approach_limit(team.direction))*team.direction>.01:return false
 return not _tank_position_blocked(slot,point)

func _drive_tank(slot:VehicleSlot,team:Formation,destination:Vector3,elapsed:float,dt:float)->void:
 var model:=slot.model
 var desired:=destination-model.position
 desired.y=0.0
 var lag:float=(_live_front_x-model.position.x)*team.direction
 if is_instance_valid(forest) and lag>20. and desired.x*team.direction>1.:
  # Following a reversal, catch up in the current lane first. Cutting
  # across the entire column to reclaim a flank can trap the rear ranks.
  var lateral:=maxf(2.,absf(desired.x)*.38)
  desired.z=lerpf(desired.z,clampf(desired.z,-lateral,lateral),smoothstep(20.,30.,lag))
 var distance:=desired.length()
 var heading:=atan2(desired.x,desired.z) if distance>.45 else model.rotation.y
 var pace:=lerpf(6.5,10.5,smoothstep(10.,30.,maxf(distance,lag-8.)))
 var cruise:=minf(pace,maxf(0.,distance-.34)*2.25)
 if distance>.45 and elapsed>=slot.steer_until:
  # Do not weave out of a moving file just because the leader is still
  # inside the long steering probe. The exact hull step is always checked.
  var following:=lag>12. and absf(desired.z)<3. and desired.x*team.direction>1. and _front_speed*team.direction>1.
  var probe:=desired.normalized()*minf(distance,.65 if following else 1.65)
  slot.avoidance=0.0
  if not _can_drive(slot,model.position+probe,team):
   var sign_bias:float=1.0 if slot.role_index%2==0 else -1.0
   for offset:float in [.64,-.64,1.16,-1.16,1.58,-1.58,1.96,-1.96]:
    var detour:=probe.rotated(Vector3.UP,offset*sign_bias)
    if _can_drive(slot,model.position+detour,team) and _can_drive(slot,model.position+detour*.15,team):
     slot.avoidance=offset*sign_bias
     break
   if slot.avoidance==0.0:cruise=0.0
   slot.steer_until=elapsed+.42
  else:slot.steer_until=elapsed+.14
 if distance>.45:heading+=slot.avoidance
 # Choose forward/reverse after selecting the free direction. A blocked
 # tank can pivot in place without flipping its intended turn every frame.
 var reverse:=cos(heading-model.rotation.y)<-.32
 if reverse:heading+=PI
 var yaw:=rotate_toward(model.rotation.y,heading,dt*lerpf(2.75,1.28,clampf(absf(slot.driving_speed)/9.,0,1)))
 var alignment:=smoothstep(.48,.96,cos(heading-yaw))
 slot.driving_speed=move_toward(slot.driving_speed,cruise*alignment*(-1.0 if reverse else 1.0),dt*14.)
 var next:=model.position+Vector3(sin(yaw),0,cos(yaw))*slot.driving_speed*dt
 if _can_drive(slot,next,team):
  model.position=_ground_point(next.x,next.z)
 else:
  slot.driving_speed=0.0
  if slot.avoidance==0.0 or alignment>.98:slot.steer_until=elapsed
 model.rotation.y=yaw
 slot.target=destination

func _tank_pressure(origin:Vector3,axis:Vector3,elapsed:float)->void:
 if not _dry(origin.x,origin.z):return
 _effects.tank_pressure(_ground_point(origin.x,origin.z),axis,elapsed)

func _tank(slot: VehicleSlot, team: Formation, enemy: Formation, index: int, elapsed: float, delta:float) -> void:
 var model: Node3D = slot.model
 if slot.player_controlled:
  var recoil:=maxf(0.0,slot.firing_until-elapsed)/.42
  slot.turret.position=Vector3(0.0,0.0,-.032)-slot.turret.basis.z*(.055*recoil)
  if slot.engine!=null and not _warming and DisplayServer.get_name()!="headless":RealmBattleAudio.update_split_vehicle(slot.engine,model.global_position,to_global(_viewer) if _viewer.is_finite() else _viewer,delta,true)
  return
 var destination:Vector3=team.battery[index]
 if is_instance_valid(forest) and _front_speed*team.direction>0.:
  var lead:=clampf(_front_speed*.68,-2.65,2.65)
  var next:=destination+Vector3.RIGHT*lead
  if (next.x-_live_front_x)*team.direction< -2. and _outside_keep(next) and _dry(next.x,next.z):
   destination=next
 model.scale=Vector3.ONE*TANK_SCALE
 if _phase==&"result":return
 if _phase==&"battle" and not team.dispatch_routes.is_empty() and not slot.target.is_finite() and not is_finite(slot.deploy_born):
  slot.deploy_gate=3
  slot.deploy_born=maxf(elapsed,team.next_tank_exit)
  team.next_tank_exit=slot.deploy_born+.64
  slot.course_progress=0.0
  slot.driving_speed=0.0
  slot.turret.rotation.y=0.0
 if is_finite(slot.deploy_born):
  if _exit_tank(slot,team,destination,elapsed,delta):
   if model.visible and slot.engine!=null and not _warming and DisplayServer.get_name()!="headless":
    RealmBattleAudio.update_split_vehicle(slot.engine,model.global_position,to_global(_viewer) if _viewer.is_finite() else _viewer,delta,true)
   return
  slot.deploy_born=-INF
 if not slot.target.is_finite():
  model.position=destination
  model.rotation.y=team.direction*PI*.5
  slot.target=destination
 else:
  _drive_tank(slot,team,destination,elapsed,clampf(delta,0.0,.12))
 if slot.engine!=null and not _warming and DisplayServer.get_name()!="headless":RealmBattleAudio.update_split_vehicle(slot.engine,model.global_position,to_global(_viewer) if _viewer.is_finite() else _viewer,delta,absf(slot.driving_speed)>.05)
 var bombarding:=boundary_reached(int(team.direction<0.)) and (enemy.gate_exit.x-model.position.x)*team.direction<76.0
 if not _can_fire and not bombarding:
  slot.turret.rotation.y=rotate_toward(slot.turret.rotation.y,0.0,delta*1.6)
  return
 var beat := floori((elapsed - _delay(team, slot.role_index, 0.54)) / 3.45)
 var target_info:Dictionary={}
 if bombarding:
  slot.visual_aim=_wall_target(1-_advance_side,model.position.z,float(slot.role_index+beat))
 elif beat!=slot.shot_beat and elapsed>=slot.visual_aim_due:
  # Traverse onto one living target. Re-rolling the choice every frame
  # both consumed all the nearby targets and kept the turret chasing them.
  target_info=_target_from_slot(enemy,slot,FieldEffects.TANK)
  slot.visual_aim=target_info.get("point",Vector3.INF)
  if target_info.is_empty():slot.visual_aim_due=elapsed+.18
 var target:=slot.visual_aim
 var recoil := maxf(0.0, slot.firing_until - elapsed) / 0.42
 var turret := slot.turret
 var gun:=turret.get_node_or_null(^"GunPivot") as Node3D
 if gun!=null:gun.rotation.x=0.0
 turret.position = Vector3(0.0, 0.0, -0.032) - turret.basis.z * (0.055 * recoil)
 if not target.is_finite():
  return
 var forward := model.to_local(to_global(target)) - turret.position
 turret.rotation.y = rotate_toward(turret.rotation.y,atan2(forward.x,forward.z),delta*2.9)
 if _phase == &"battle" and beat >= 0 and beat != slot.shot_beat and cos(turret.rotation.y-atan2(forward.x,forward.z))>.967:
  slot.target_unit=null
  slot.shot_beat = beat
  slot.firing_until = elapsed + 0.42
  var origin:=to_local(slot.muzzle.global_position)
  if origin.distance_squared_to(_viewer)<6400.:_tank_pressure(origin,target-origin,elapsed)
  if bombarding:_effects.shoot(origin,target,FieldEffects.TANK,team.cloth,elapsed)
  else:_shoot_field(int(team.direction<0.),FieldEffects.TANK,target_info,origin,target,elapsed,.62)

func _airfield(team: Formation, index: int, for_jet: bool) -> Vector3:
 if team.carrier!=null:
  var along:=(-22.0+float(index/2)*3.3) if for_jet else (-10.0+float(index/2)*7.0)
  var lane:float=(-2.60 if index%2==0 else -.35) if for_jet else (2.15 if index%2==0 else 5.1)
  return team.ship_center+Vector3(lane*team.direction,FleetCarrier.DECK_Y,along*team.direction)
 var x := -team.direction * _terrain.width * (0.19 if for_jet else 0.115)
 var z := _terrain.depth * (0.08 if for_jet else 0.16)
 z += float((index+1)>>1)*(1.0 if index%2==1 else -1.0)*5.8
 for row: int in 11:
  var lateral := float((row + 1) >> 1) * (1.0 if row % 2 == 1 else -1.0)
  var lane := z + lateral * 4.0
  for column: int in 17:
   var longitudinal := float((column + 1) >> 1) * (1.0 if column % 2 == 1 else -1.0)
   var launch_x := x + longitudinal * 4.0
   if launch_x * team.direction >= -6.0:
    continue
   if _dry(launch_x - 1.2, lane) and _dry(launch_x + 1.2, lane) and _dry(launch_x, lane - 1.15) and _dry(launch_x, lane + 1.15):
    return _ground_point(launch_x, lane)
 return Vector3.INF

func _helicopter(slot: VehicleSlot, team: Formation, enemy: Formation, index: int,
  elapsed: float, viewer: Vector3, delta: float) -> void:
 if slot.player_controlled:
  slot.rotor.rotation.y=elapsed*29.0+float(index)
  slot.tail.rotation.x=elapsed*42.0
  var altitude:=slot.model.position.y-_terrain.travel_surface_height(slot.model.position.x,slot.model.position.z)
  Vehicles.set_helicopter_gear(slot.model,altitude<.8)
  if slot.engine!=null and not _warming and DisplayServer.get_name()!="headless":
   RealmBattleAudio.update_approach(slot.engine,slot.model.global_position,to_global(viewer) if viewer.is_finite() else viewer,delta)
  return
 var age := _last_battle_elapsed - _delay(team, index, 1.05)
 var scan := maxf(0.0, age)
 var wing := 1.0 if index % 2 == 0 else -1.0
 var sector_z:=lerpf(-_terrain.depth*.42,_terrain.depth*.42,(float(index)+.5)/float(HELICOPTER_BUDGET))
 var home_front := Vector3(_live_front_x,1.0,sector_z*.62) if _advancing(team) else _aim_point(team, sector_z)
 if not home_front.is_finite():
  home_front = slot.base
 var sweep := scan * 0.54 + float(index) * 2.1
 var patrol := home_front + Vector3(-team.direction * (12.0 + 9.0 * cos(sweep)),
  0.0, wing * sin(sweep) * (7.0 + float(index)))
 patrol = _airspace(patrol)
 patrol.y = _terrain.height_at(patrol.x, patrol.z) + 7.05 + (index%3)*1.85 + 0.9 * cos(sweep * 0.7)
 var takeoff_end:=1.35 if team.carrier!=null else 0.0
 var fly := smoothstep(takeoff_end,5.0 if team.carrier!=null else 3.7,age)
 if _phase == &"result":
  fly *= 1.0 - smoothstep(0.0, 4.0, elapsed)
 var model: Node3D = slot.model
 var lift:=smoothstep(0.0,1.25,age)*(1.0-smoothstep(.1,.88,fly))
 var position := (slot.base + Vector3.UP * (0.22+lift*2.5)).lerp(patrol, fly)
 var dt:=clampf(delta,0.0,.12)
 if age>0.0 and _phase==&"battle":
  var desired_velocity:=((position-model.position)*4.2).limit_length(48.0)
  slot.air_speed=slot.air_speed.lerp(desired_velocity,1.0-exp(-dt*4.8))
  position=model.position+slot.air_speed*dt
 else:slot.air_speed=Vector3.ZERO
 position.y=maxf(position.y,maxf(_flight_floor(position),_terrain.height_at(position.x,position.z)+.22))
 model.position=position
 var beat := floori(age / 0.24)
 var target_info:Dictionary={}
 if _can_fire and (elapsed>=slot.visual_aim_due or not slot.visual_aim.is_finite() or (beat%10<4 and beat!=slot.shot_beat)):
  target_info=_select_target(enemy,position,FieldEffects.ROTOR)
  slot.visual_aim=target_info.point if not target_info.is_empty() else _aim_point(enemy,patrol.z+wing*2.8)
  slot.visual_aim_due=elapsed+.7
 var target:=slot.visual_aim
 var direction := Vector3(team.direction, 0.0, 0.0)
 if target.is_finite():
  direction = position.direction_to(target)
 var yaw := atan2(direction.x, direction.z)
 var local_speed:=slot.air_speed.rotated(Vector3.UP,-yaw)
 var tilt:=Vector3(clampf(local_speed.z*.009,-.18,.23),yaw,clampf(-local_speed.x*.019,-.36,.36))
 var blend:=1.0-exp(-dt*3.3)
 model.rotation=Vector3(lerpf(model.rotation.x,tilt.x,blend),lerp_angle(model.rotation.y,yaw,blend),lerpf(model.rotation.z,tilt.z,blend))
 slot.rotor.rotation.y = elapsed * (29.0 if fly > 0.0 else 1.8) + float(index)
 slot.tail.rotation.x = elapsed * (42.0 if fly > 0.0 else 2.5)
 Vehicles.set_helicopter_gear(model, fly < 0.23)
 if slot.engine != null and not _warming and DisplayServer.get_name()!="headless":
  if _phase == &"battle" and fly > 0.25:
   RealmBattleAudio.update_approach(slot.engine, model.global_position, to_global(viewer) if viewer.is_finite() else viewer, delta)
  elif slot.engine.playing:
   slot.engine.stop()
 if _can_fire and _phase == &"battle" and fly > 0.88 and beat % 10 < 4 and beat != slot.shot_beat and target.is_finite():
  slot.shot_beat = beat
  var origin:=to_local(slot.muzzle.global_position)
  _shoot_field(int(team.direction<0.),FieldEffects.ROTOR,target_info,origin,target,elapsed,.46)

func _jet(slot: VehicleSlot, team: Formation, enemy: Formation, index: int,
  elapsed: float, viewer: Vector3, delta: float) -> void:
 if slot.player_controlled:
  var altitude:=slot.model.position.y-_terrain.travel_surface_height(slot.model.position.x,slot.model.position.z)
  Vehicles.set_jet_thrust(slot.model,.95 if altitude>1.5 else .20)
  if slot.engine!=null and not _warming and DisplayServer.get_name()!="headless":
   RealmBattleAudio.update_approach(slot.engine,slot.model.global_position,to_global(viewer) if viewer.is_finite() else viewer,delta,maxf(0.0,fposmod(elapsed,12.0)))
  return
 var age := _last_battle_elapsed - _delay(team, index, 1.45)
 var cycle := floori(maxf(0.0, age) / SORTIE_TIME)
 var flight := fposmod(maxf(0.0, age), SORTIE_TIME)
 if _phase == &"result":
  flight += elapsed
 if slot.route_cycle != cycle:
  slot.route_cycle = cycle
  var target_info:=_select_target(enemy,slot.base,FieldEffects.JET) if _can_fire else {}
  _lock_target(slot,target_info)
  if _advancing(team):
   slot.target=_advance_point(0) if _advance_slot_count()>0 else Vector3.INF
  else:
   slot.target=target_info.point if not target_info.is_empty() else _aim_point(enemy, slot.base.z - 4.0 * index)
  if not slot.target.is_finite():
   slot.target = _aim_point(team, slot.base.z)
 var model: Node3D = slot.model
 var flying := age >= 0.0 and flight < SORTIE_TIME and slot.target.is_finite()
 var throttle := 0.0
 var clip := -1.0
 if flying:
  var turn_side := (1.0 if index % 2 == 0 else -1.0) * team.direction
  var bow:float=team.ship_center.z+team.direction*23.8 if team.carrier!=null else NAN
  model.position = _jet_path(slot.base, slot.target, team.direction, turn_side, flight,bow)
  var ahead := _jet_path(slot.base, slot.target, team.direction, turn_side, flight + 0.04,bow)
  var behind := _jet_path(slot.base, slot.target, team.direction, turn_side, flight - 0.04,bow)
  var movement := ahead - behind
  var heading := atan2(movement.x, movement.z) if movement.length_squared() > 0.00001 else ((0.0 if team.direction>0.0 else PI) if team.carrier!=null else team.direction*PI*.5)
  var pitch := -0.65 * atan2(movement.y, Vector2(movement.x, movement.z).length())
  var bank := turn_side * 0.4 * (smoothstep(6.4, 8.0, flight) - smoothstep(11.0, 14.0, flight))
  model.rotation = Vector3(pitch, heading, bank)
  throttle = 0.95 * (1.0 - smoothstep(SORTIE_TIME - JET_LANDING_TIME, SORTIE_TIME, flight))
  clip = flight - 0.35
  if _can_fire and _phase == &"battle" and flight >= 4.65 and flight < 5.9 and slot.shot_beat != cycle:
   slot.shot_beat = cycle
   var launcher: Vector3 = Vehicles.MISSILE_MUZZLES[index % 2]
   var origin:=to_local(model.to_global(launcher))
   var target_info:=_target_from_slot(enemy,slot)
   if not target_info.is_empty():
    _shoot_field(int(team.direction<0.),FieldEffects.JET,target_info,origin,target_info.point,elapsed,.94)
 else:
  model.position = slot.base + Vector3.UP * 0.12
  model.rotation = Vector3(0.0,(0.0 if team.direction>0.0 else PI) if team.carrier!=null else team.direction*PI*.5,0.0)
 Vehicles.set_jet_thrust(model, throttle)
 if slot.engine != null and not _warming and DisplayServer.get_name()!="headless":
  RealmBattleAudio.update_approach(slot.engine, model.global_position,
   to_global(viewer) if viewer.is_finite() else viewer, delta, clip if _phase == &"battle" else -1.0)

func _jet_path(base: Vector3, target: Vector3, direction: float, turn: float, time: float,bow:float=NAN) -> Vector3:
 var takeoff := base + Vector3.UP * 0.16
 var release := _airspace(target + Vector3(-direction * 15.0, 0.0, 0.0))
 release.y = target.y + 7.1
 var fly_past := _airspace(target + Vector3(direction * 17.0, 0.0, turn * 7.5))
 fly_past.y = target.y + 9.2
 var outbound := _airspace(takeoff + Vector3(direction * 12.0, 2.6, 0.0))
 var returning := _airspace(takeoff + Vector3(direction * 8.5, 1.7, turn * 6.5))
 var point: Vector3
 var carrier_takeoff:=Vector3(base.x,takeoff.y+.04,bow)
 if time<1.45 and is_finite(bow):
  return takeoff.lerp(carrier_takeoff,pow(clampf(time/1.45,0.0,1.0),1.55))
 if time < 4.8:
  var t := smoothstep(0.0, 1.0, time / JET_TAKEOFF_TIME) * clampf(time / 4.8, 0.0, 1.0)
  if is_finite(bow):
   t=clampf((time-1.45)/(4.8-1.45),0.0,1.0)
   point=carrier_takeoff.bezier_interpolate(carrier_takeoff+Vector3(direction*9.8,6.2,18.0*direction),release-Vector3(direction*28.0,0,0),release,t)
  else:
   point = takeoff.bezier_interpolate(outbound, release - Vector3(direction * 10.0, 1.8, 0.0), release, t)
 elif time < 7.4:
  var t := (time - 4.8) / 2.6
  point = release.bezier_interpolate(release + Vector3(direction * 10.0, 1.1, 0.0),
   fly_past - Vector3(direction * 4.0, 2.1, turn * 4.0), fly_past, t)
 else:
  var t := clampf((time - 7.4) / (SORTIE_TIME - 7.4), 0.0, 1.0)
  if is_finite(bow):
   var approach:=takeoff-Vector3.BACK*25.0*direction+Vector3.UP*3.5
   point=fly_past.bezier_interpolate(fly_past+Vector3(direction*9.0,13.0,-32.0*direction),approach,takeoff,t)
  else:
   point = fly_past.bezier_interpolate(fly_past + Vector3(direction * 12.0, 8.0, turn * 32.0),
    returning + Vector3(0.0, 2.8, turn * 22.0), takeoff, t)
 point = _airspace(point)
 point.y = maxf(point.y,maxf(_flight_floor(point),_terrain.height_at(point.x, point.z) + 0.12))
 return point

func _airspace(point: Vector3) -> Vector3:
 point.x = clampf(point.x, -_terrain.width * 0.5 - 48.0, _terrain.width * 0.5 + 48.0)
 point.z = clampf(point.z, -_terrain.depth * 0.5 - 24.0, _terrain.depth * 0.5 + 24.0)
 return point

func _delay(team: Formation, index: int, separation: float) -> float:
 return 0.42 + float(index) * separation + (0.55 if team.direction < 0.0 else 0.0)
