extends Node3D

const TerrainScript=preload("res://scripts/terrain.gd")
const TravelerScript=preload("res://scripts/traveler.gd")
const InterfaceScript=preload("res://scripts/interface.gd")
const ArmyScript=preload("res://scripts/army_view.gd")
const Store=preload("res://scripts/safe_store.gd")
const WarScript=preload("res://scripts/domain/war_state.gd")
const DisplayRules=preload("res://scripts/domain/display_rules.gd")
const FieldDressing=preload("res://scripts/field_dressing.gd")
const HeadquartersScene=preload("res://scenes/headquarters.tscn")
const SplitRules=preload("res://scripts/domain/split_war.gd")
const SplitInterface=preload("res://scripts/split_interface.gd")
const SplitVisuals=preload("res://scripts/split_battle_visuals.gd")
const SplitOverlay=preload("res://scripts/split_overlay.gd")
const SplitPilot=preload("res://scripts/split_pilot.gd")
const FIRST_SIEGE_GIFTS:=[
 [{"id":"5269","amount":100},{"id":"5585","amount":5000},{"id":"5336","amount":10000}],
 [{"id":"5655","amount":100},{"id":"5660","amount":5000},{"id":"7168","amount":10000}]
]
const SPLIT_SAVE: String="user://split-war-v1.json"
const SETTINGS_SCHEMA: int=2
const DEFAULT_SETTINGS={"schema":SETTINGS_SCHEMA,"preparation_seconds":240,"battle_seconds":600,"goal":41,
 "auto_next":false,"fov":78,"effects":68,"graphics":2,"live_account":"","most_regions":true,
 "join_troops":100,"likes_threshold":50,"likes_troops":3,"follows_threshold":1,"follows_troops":0}

var world: Dictionary
var terrain: RealmTerrain
var battlefield_trees: FieldDressing
var traveler: RealmTraveler
var ui: RealmInterface
var armies: RealmArmyView
var war: RefCounted
var live: RealmLive
var settings: Dictionary
var records: Dictionary
var live_records_dirty: bool=false
var checkpoint_due: float=0.0
var resume_campaign: bool=false
var campaign_overlay: RealmSplitOverlay
var campaign_gifts: int=0
var started: bool=false
var split_mode: bool=false
var siege_edition:=InterfaceScript.siege_edition()
var castle_listener: AudioListener3D
var castle_camera: Camera3D
var castle_focus: int=-1
var _castle_pan:Tween
var castle_camera_manual:=false
var split_ready: bool=false
var split_war: RealmSplitWar
var split_test_war: RealmSplitWar
var split_account: String=""
# A confirmed room owns the official opening. Keep a stopped match off the
# field while the application waits for the same stream to reconnect.
var split_room: String=""
var suspended_match: Dictionary={}
var split_transition: bool=false
var split_hidden_campaign_nodes: Dictionary={}
var split_ui: RealmSplitInterface
var split_visuals: RealmSplitVisuals
var split_overlay: RealmSplitOverlay
var split_pilot: RealmSplitPilot
var split_config: Dictionary={}
var split_dirty: bool=false
var split_update_due: float=0.0
var split_save_due: float=0.0
var split_writer: Thread
var split_last_phase: String=""
var split_last_hold: int=0
var split_support_sender: Dictionary={}
# Bounded, anonymous gift cards. Settlement never depends on the presentation queue.
var split_gift_notices:Array=[[],[]]
var split_pointer_released: bool=true
var split_resume_on_click: bool=false
var normal_view: Dictionary={}
var window_focused: bool=true
var resume_on_click: bool=false
var clock: float=0
var ui_clock: float=0
var current_region: int=-1
var battle_rate: float=1.0
var banner_notice: Control
const WOOD_IMPACT = preload("res://assets/audio/banner-impact.wav")
const WAR_HORN=preload("res://assets/audio/war_start_horn.wav")
const GRASS_STEPS: Array[AudioStreamWAV]=[
 preload("res://assets/audio/footstep_grass_01.wav"),preload("res://assets/audio/footstep_grass_02.wav"),
 preload("res://assets/audio/footstep_grass_03.wav"),preload("res://assets/audio/footstep_grass_04.wav")]
var plaque_sound: AudioStreamPlayer
var horn_sound: AudioStreamPlayer
var traveler_steps: AudioStreamPlayer
var step_sample: int=0
var result_view_due: float = -1.0
const RegionMarkers=preload("res://scripts/region_markers.gd")
var markers: RegionMarkers
var labels: Dictionary={}
var anchors: Dictionary={}
var recent_effects: Dictionary={}
var plate_routes: Dictionary={}
var like_balances: Dictionary={}
var like_receipts: Dictionary={}
var engagement_room: String=""
var follow_balances: Dictionary={}
var pending_follows: Dictionary={}
var following_accounts: Dictionary={}
var field_dirty: Dictionary={}
var receiving_live_page: bool=false
var page_arrivals: Dictionary[int,Dictionary]={}
var page_toast: String=""
var pending_headquarters: Dictionary[int,int]={}
var last_hud_second: int=-1
var province_names: Dictionary={}
var display_tests: Array[Dictionary]=[]
var test_inventory: Dictionary[int,Dictionary]={}
var headquarters_views: Dictionary[int,Node3D]={}
var headquarters_previews: Dictionary[int,Node3D]={}
var headquarters_demo_troops: Dictionary[int,int]={}
var test_war: RealmWar
var test_source: int=0
var test_target: int=0
var test_view_return: Dictionary={}
var watch_source: int=0
var watch_target: int=0
var battle_serial: int=0
var result_recorded: bool=false
var capture_mode: bool=false
var review_frame: bool=false
var instance_guard: TCPServer=TCPServer.new()
var sunlight: DirectionalLight3D
var field_environment: Environment
var siege_light:Node3D
const INSTANCE_PORT: int=46821

func _ready() -> void:
 var args: PackedStringArray=OS.get_cmdline_user_args()
 review_frame="--march-capture" in args or "--battle-capture" in args or "--commander-capture" in args or "--patrol-capture" in args or "--coast-capture" in args or "--horse-capture" in args or "--catalog-capture" in args or "--far-front-capture" in args or "--formation-capture" in args or "--antalya-capture" in args or "--battle-panel-capture" in args
 var qa: bool="--smoke" in args or "--capture" in args or review_frame or "--script" in OS.get_cmdline_args()
 var instance_port:=46827 if siege_edition else INSTANCE_PORT
 if not qa and instance_guard.listen(instance_port,"127.0.0.1")!=OK:
  var request: StreamPeerTCP=StreamPeerTCP.new()
  request.connect_to_host("127.0.0.1",instance_port)
  print("REALM_ALREADY_RUNNING")
  get_tree().quit(0)
  return
 settings=DEFAULT_SETTINGS.duplicate(true)
 var saved_settings: Dictionary=Store.read_json("user://settings-v1.json",{})
 settings.merge(saved_settings,true)
 _migrate_campaign_defaults(saved_settings)
 _validate_engagement()
 settings.display_rules=DisplayRules.clean(settings.get("display_rules",DisplayRules.DEFAULTS))
 if not saved_settings.has("effects") and saved_settings.has("master"):
  settings.effects=clampi(int(saved_settings.master),0,100)
 RealmBattleAudio.set_level(float(settings.effects))
 records=Store.read_json("user://records-v1.json",{"schema":1,"province_wins":{},"participant_preferences":{}})
 if records.get("display_receipts") is Dictionary:recent_effects=records.display_receipts
 records.display_receipts=recent_effects
 _inputs()
 var map_file:="res://data/kuzey-gecidi.json" if siege_edition else "res://data/world.json"
 world=JSON.parse_string(FileAccess.get_file_as_string(map_file))
 for region: Dictionary in world.regions:
  province_names[str(region.name).to_lower().replace("i̇","i")]=int(region.id)
  var color: Color=TerrainScript.starting_color(int(region.id))
  region.color=[color.r,color.g,color.b]
 _environment()
 terrain=TerrainScript.new()
 add_child(terrain)
 terrain.build(world,siege_edition)
 _apply_graphics()
 war=WarScript.new()
 war.setup(world.regions)
 if records.participant_preferences is Dictionary:
  war.participant_preferences=records.participant_preferences.duplicate(true)
 var saved_campaign: Variant=records.get("active_campaign",{})
 if saved_campaign is Dictionary and not saved_campaign.is_empty():
  resume_campaign=war.restore_checkpoint(saved_campaign)
 if resume_campaign:
  _restore_engagement(records.get("engagement",{}))
  var saved_gifts: Variant=records.get("campaign_gifts",0)
  if (saved_gifts is int or saved_gifts is float) and is_finite(float(saved_gifts)):
   campaign_gifts=int(clampf(float(saved_gifts),0.0,float(SplitOverlay.MAX_COUNT)))
 for username: String in war.participant_preferences:
  _remember_plate(username,int(war.participant_preferences[username]))
 war.battle_event.connect(_battle_event)
 war.phase_changed.connect(_phase_changed)
 war.headquarters_changed.connect(_show_headquarters)
 var detailed: Array[int]=[16,41,77]
 var centers: Array[Vector3]=[]
 for region: Dictionary in world.regions:
  var center: Array=region.center
  var position_3d: Vector3=Vector3(float(center[0]),float(region.height),float(center[1]))
  position_3d.y=terrain.height_at(position_3d.x,position_3d.z)
  centers.append(position_3d)
  anchors[int(region.id)]=position_3d
 if not siege_edition:_roads(detailed)
 var field:=FieldDressing.new()
 add_child(field)
 field.build(terrain,world.regions)
 if siege_edition:
  battlefield_trees=field
  field.enable_siege()
 traveler=TravelerScript.new()
 add_child(traveler)
 traveler.setup(terrain)
 var start: Array=world.regions[15].center
 traveler.position=Vector3(float(start[0])+1,0,float(start[1])+5.5)
 traveler.position.y=terrain.height_at(traveler.position.x,traveler.position.z)+.2
 traveler.camera.fov=float(settings.fov)
 traveler.snap_camera()
 traveler_steps=_local_cue(-5.0)
 traveler.footstep.connect(_play_traveler_step)
 horn_sound=_local_cue(-8.0)
 horn_sound.stream=WAR_HORN
 armies=ArmyScript.new()
 add_child(armies)
 armies.setup(terrain,centers,traveler)
 armies.set_active(review_frame)
 armies.formation_shadows=int(settings.graphics)>=2
 ui=InterfaceScript.new()
 add_child(ui)
 markers=RegionMarkers.new()
 ui.add_child(markers)
 markers.setup(anchors,traveler,traveler.camera)
 labels=markers.markers
 for id: int in labels:field_dirty[id]=true
 ui.setup(world,settings)
 if resume_campaign and not siege_edition:ui.title_play.text="Sefere devam et"
 _setup_banner_notice()
 markers.visible=review_frame
 if siege_edition:ui.split_play_requested.connect(_open_split)
 else:ui.play_requested.connect(_play)
 ui.title_requested.connect(_return_campaign_title)
 if not siege_edition:ui.gift_link_requested.connect(_copy_campaign_gift_link)
 ui.horse_requested.connect(traveler.toggle_horse)
 traveler.horse_feedback.connect(ui.toast)
 ui.round_requested.connect(_round_action)
 ui.settings_saved.connect(_save_settings)
 ui.join_requested.connect(_join)
 ui.test_requested.connect(_test_display)
 ui.battle_control.connect(_battle_control)
 ui.troops_requested.connect(func(id: int,count: int)->void:
  if war.add_troops(id,count):ui.toast("%s · +%s asker"%[world.regions[id-1].name,count]))
 ui.connect_requested.connect(_connect_live)
 ui.disconnect_requested.connect(func()->void:
  if live!=null:live.disconnect_account())
 ui.menu.visibility_changed.connect(_menu_changed)
 ui.result.visibility_changed.connect(_menu_changed)
 if DisplayServer.get_name()!="headless":window_focused=get_window().has_focus()
 get_window().focus_exited.connect(_suspend_field_input)
 get_window().focus_entered.connect(_resume_field_input)
 _setup_live()
 if not siege_edition and not capture_mode and DisplayServer.get_name()!="headless":_campaign_gift_link()
 _update_hud()
 if siege_edition:
  ui.show_graphics_loading(false)
  await _open_split()
  print("SIEGE_READY ",split_ready," ",OS.get_user_data_dir())
  if split_ready and OS.has_feature("template") and OS.has_environment("MNG_LIVE_OWNER_TOKEN"):
   var marker:=OS.get_environment("BOLGE_READY_FILE").replace("\\","/")
   if marker.is_absolute_path() and marker.begins_with(OS.get_environment("TEMP").replace("\\","/").trim_suffix("/")+"/") and marker.simplify_path()==marker and not FileAccess.file_exists(marker):
    var ack:=FileAccess.open(marker,FileAccess.WRITE)
    if ack!=null:
     ack.store_string(str(OS.get_process_id()))
     ack.close()
   var account:=RealmLive.normalize_account(OS.get_environment("BOLGE_ACCOUNT"))
   if not account.is_empty():
    split_ui.account.text=account
    _connect_split_live(account)
 elif not qa and DisplayServer.get_name()!="headless":
  ui.show_graphics_loading(true)
  _warm_world_graphics.call_deferred()
 print("REALM_READY %s · %d patrol centers" % [ProjectSettings.get_setting("application/config/version"), anchors.size()])
 if "--smoke" in args:_smoke.call_deferred()
 elif "--capture" in args:_capture.call_deferred()
 elif "--battle-capture" in args:_capture_battle.call_deferred()
 elif "--march-capture" in args:_capture_battle.call_deferred(true)
 elif "--commander-capture" in args:_capture_commander.call_deferred()
 elif "--patrol-capture" in args:_capture_patrol.call_deferred()
 elif "--coast-capture" in args:_capture_coast.call_deferred()
 elif "--horse-capture" in args:_capture_horse.call_deferred()
 elif "--catalog-capture" in args:_capture_catalog.call_deferred()
 elif "--far-front-capture" in args:_capture_far_front.call_deferred()
 elif "--formation-capture" in args:_capture_formation.call_deferred()
 elif "--antalya-capture" in args:_capture_antalya.call_deferred()
 elif "--battle-panel-capture" in args:_capture_battle_panel.call_deferred()

func _warm_world_graphics() -> void:
 await RenderingServer.frame_post_draw
 var camera: Camera3D=traveler.camera
 var point: Vector3=to_local(camera.global_position-camera.global_basis.z*7.5)
 armies.stage_first_draw(point)
 var castle: Node3D=_create_headquarters(16)
 castle.position=point-Vector3.UP*.9
 castle.call("set_stage",3)
 await RenderingServer.frame_post_draw
 await RenderingServer.frame_post_draw
 castle.queue_free()
 armies.finish_first_draw()
 ui.show_graphics_loading(false)

func _inputs() -> void:
 for action: String in ["forward","back","left","right"]:
  if not InputMap.has_action(action):InputMap.add_action(action)
 var keys: Dictionary={"forward":KEY_W,"back":KEY_S,"left":KEY_A,"right":KEY_D,"jump":KEY_SPACE}
 for action: String in keys:
  if not InputMap.has_action(action):InputMap.add_action(action)
  var key: InputEventKey=InputEventKey.new()
  key.physical_keycode=keys[action]
  InputMap.action_add_event(action,key)

func _migrate_campaign_defaults(saved: Dictionary) -> void:
 if int(saved.get("schema",1))>=SETTINGS_SCHEMA:
  return
 # Carry the WhatsApp reference flow into old preview profiles while preserving
 # values the broadcaster explicitly changed in the earlier B menu.
 var changed: bool=false
 if int(saved.get("preparation_seconds",210))==210:
  settings.preparation_seconds=240
  changed=true
 if int(saved.get("likes_threshold",100))==100 and int(saved.get("likes_troops",100))==100:
  settings.likes_threshold=50
  settings.likes_troops=3
  changed=true
 settings.schema=SETTINGS_SCHEMA
 if changed and not capture_mode:
  Store.write_json("user://settings-v1.json",settings)

func _environment() -> void:
 var sky: Sky=Sky.new()
 var sky_mat:=ShaderMaterial.new()
 sky_mat.shader=preload("res://shaders/war_sky.gdshader")
 sky.sky_material=sky_mat
 var environment: Environment=Environment.new()
 field_environment=environment
 environment.background_mode=Environment.BG_SKY
 environment.sky=sky
 environment.ambient_light_source=Environment.AMBIENT_SOURCE_COLOR
 environment.ambient_light_color=Color("a2b6c6")
 environment.ambient_light_energy=.49
 environment.tonemap_mode=Environment.TONE_MAPPER_FILMIC
 environment.fog_enabled=true
 environment.fog_light_color=Color("939da8")
 environment.fog_density=.0026
 environment.fog_sky_affect=.09
 environment.fog_aerial_perspective=.42
 var holder: WorldEnvironment=WorldEnvironment.new()
 holder.environment=environment
 add_child(holder)
 sunlight=DirectionalLight3D.new()
 sunlight.rotation_degrees=Vector3(-28,-57,0)
 sunlight.light_color=Color("ffdcad")
 sunlight.light_energy=.84
 sunlight.shadow_bias=.07
 sunlight.shadow_normal_bias=.75
 sunlight.directional_shadow_mode=DirectionalLight3D.SHADOW_PARALLEL_4_SPLITS
 sunlight.directional_shadow_blend_splits=true
 sunlight.directional_shadow_fade_start=.77
 add_child(sunlight)
 if siege_edition:
  siege_light=preload("res://scripts/siege_atmosphere.gd").new()
  add_child(siege_light)
  siege_light.setup(environment,sunlight)
 _apply_graphics()

func _apply_graphics() -> void:
 var quality: int=clampi(int(settings.graphics),0,2)
 if split_mode:quality=clampi(int(split_config.get("split_graphics",3)),0,3)
 var antialias: int=mini(quality,2)
 get_viewport().msaa_3d=[Viewport.MSAA_DISABLED,Viewport.MSAA_2X,Viewport.MSAA_4X][antialias]
 sunlight.shadow_enabled=quality>0
 sunlight.directional_shadow_max_distance=78.0 if split_mode and quality==1 else (112.0 if split_mode and quality>=2 else (105.0 if quality==1 else 132.0))
 if field_environment!=null:
  var high:bool=split_mode and quality>=2
  field_environment.ambient_light_energy=.39 if high else .49
  field_environment.ambient_light_color=Color("b3c4d2") if high else Color("a2b6c6")
  field_environment.fog_density=.00135 if high else .0026
  field_environment.adjustment_enabled=high
  field_environment.adjustment_contrast=1.12 if high else 1.0
  field_environment.adjustment_saturation=1.07 if high else 1.0
  sunlight.light_energy=1.05 if high else .84
  if siege_edition:
   # Side light keeps both facades readable and the tower shadows on the shore.
   sunlight.rotation_degrees=Vector3(-40,-24,0)
   sunlight.light_energy=.91 if high else .79
   field_environment.ambient_light_source=Environment.AMBIENT_SOURCE_SKY if high else Environment.AMBIENT_SOURCE_COLOR
   field_environment.ambient_light_sky_contribution=.46
   field_environment.ambient_light_energy=.52 if high else .49
   field_environment.fog_density=.00079 if high else .0016
   field_environment.fog_light_color=Color("7893a3")
   field_environment.fog_sun_scatter=.18
   field_environment.glow_enabled=high
   field_environment.glow_bloom=.043
   field_environment.glow_intensity=.54
   field_environment.glow_hdr_threshold=1.28
   field_environment.adjustment_contrast=1.055
   field_environment.adjustment_saturation=1.025
  var sky_material:=field_environment.sky.sky_material as ShaderMaterial
  if siege_light!=null:siege_light.set_quality(quality)
  elif sky_material!=null:sky_material.set_shader_parameter("split_quality",high)
 if terrain!=null:terrain.material.set_shader_parameter("texture_detail",.74 if quality==0 else 1.0)
 if terrain!=null:
  terrain.water_material.set_shader_parameter("surface_detail",.32 if quality==0 else 1.0)
  terrain.water_material.set_shader_parameter("split_quality",split_mode and quality>=2)
  terrain.water_material.set_shader_parameter("sun_direction",sunlight.global_basis.z.normalized())
 if armies!=null:armies.formation_shadows=quality>=2

func _roads(ids: Array[int]) -> void:
 var material:=ShaderMaterial.new()
 material.shader=preload("res://shaders/road_surface.gdshader")
 material.set_shader_parameter("shale",preload("res://assets/terrain/shale.jpg"))
 for i: int in ids.size()-1:
  var a: Array=world.regions[ids[i]-1].center
  var b: Array=world.regions[ids[i+1]-1].center
  var begin: Vector3=Vector3(float(a[0]),0,float(a[1]))
  var end: Vector3=Vector3(float(b[0]),0,float(b[1]))
  var direction: Vector3=(end-begin).normalized()
  var side: Vector3=Vector3(-direction.z,0,direction.x)*1.0
  var surface: SurfaceTool=SurfaceTool.new()
  surface.begin(Mesh.PRIMITIVE_TRIANGLES)
  var has_surface: bool=false
  for step: int in 80:
   var p: Vector3=begin.lerp(end,float(step)/80.0)
   var q: Vector3=begin.lerp(end,float(step+1)/80.0)
   if terrain.region_at(p.x,p.z)==0 or terrain.region_at(q.x,q.z)==0:continue
   has_surface=true
   var points: Array[Vector3]=[p-side,q-side,p+side,p+side,q-side,q+side]
   var across: Array[float]=[0.0,0.0,1.0,1.0,0.0,1.0]
   for vertex: int in points.size():
    var point: Vector3=points[vertex]
    point.y=terrain.height_at(point.x,point.z)+.017
    surface.set_uv(Vector2(across[vertex],0.0))
    surface.add_vertex(point)
  if not has_surface:continue
  surface.generate_normals()
  var road: MeshInstance3D=MeshInstance3D.new()
  road.mesh=surface.commit()
  road.material_override=material
  add_child(road)

func _play() -> void:
 _open_field_view()
 armies.set_active(true)
 if war.phase=="staging":war.start_preparation(_options())

func _campaign_gift_link() -> String:
 if siege_edition:return ""
 if campaign_overlay==null:
  campaign_overlay=SplitOverlay.new(true)
  add_child(campaign_overlay)
 if not campaign_overlay.start():return ""
 _update_campaign_overlay()
 return campaign_overlay.url(SplitOverlay.CAMPAIGN_VIEW)

func _copy_campaign_gift_link() -> void:
 var link: String=_campaign_gift_link()
 if link.is_empty():
  ui.toast("OBS hediye bağlantısı açılamadı · 46826 numaralı bağlantı noktası kullanımda.")
  return
 DisplayServer.clipboard_set(link)
 ui.toast("Hediye bağlantısı kopyalandı. OBS'de Tarayıcı kaynağına yapıştır.")

func _update_campaign_overlay() -> void:
 if campaign_overlay==null:return
 var active: bool=started and not split_mode and war.phase!="staging"
 campaign_overlay.set_campaign_state(war.phase if active else "inactive",campaign_gifts if active else 0)

func _return_campaign_title() -> void:
 if split_mode:return
 if test_war!=null:_stop_battle_test()
 live_records_dirty=true
 if not _flush_live_records():return
 started=false
 _update_campaign_overlay()
 resume_campaign=war.phase in ["preparation","battle"]
 if war.phase=="results":war.reset_round()
 ui.menu.hide()
 ui.result.hide()
 ui.title_play.text="Sefere devam et" if resume_campaign else "Oyna"
 ui.title_screen.show()
 armies.set_active(false)
 _menu_changed()

func _open_split() -> void:
 if split_mode or split_transition:return
 if not _flush_live_records():return
 split_transition=true
 # The other mode does not silently inherit a live subscription or account.
 if live.get_status().get("status")!="disconnected":await live.disconnect_account()
 if not _flush_live_records():
  split_transition=false
  return
 normal_view={"position":traveler.position,"yaw":traveler.yaw,"pitch":traveler.pitch,"distance":traveler.distance}
 var saved: Dictionary={} if capture_mode else Store.read_json(SPLIT_SAVE,{})
 split_config={}
 split_config.merge(SplitRules.DEFAULT_SETTINGS)
 if siege_edition:
  split_config.merge(SplitRules.SIEGE_DEFAULTS,true)
  split_config.merge(SplitRules.Social.DEFAULTS,true)
  for side:int in 2:
   split_config[SplitRules.HP_KEYS[side]]=SplitRules.SIEGE_DEFAULT_HP
   split_config[SplitRules.CHAT_KEYS[side]]=1
   split_config[SplitRules.GIFT_KEYS[side]]=int(saved.get("settings",{}).get("gift_troops",1)) if saved.get("settings") is Dictionary else 1
 split_config["west_gift_id"]=SplitRules.RED_GIFT_ID
 split_config["east_gift_id"]=SplitRules.BLUE_GIFT_ID
 split_config["blast_density"]=60
 split_config["split_sfx"]=68
 split_config["split_graphics"]=3
 if saved.get("settings") is Dictionary:
  for key: String in split_config:
   if saved.settings.has(key):split_config[key]=saved.settings[key]
 # Migrate only the old untouched, idle preset. Keep custom values and running rounds.
 if siege_edition:
  split_config["siege_progression"]=true
  if saved.is_empty():
   split_config.gift_rows=FIRST_SIEGE_GIFTS.duplicate(true)
   for side:int in 2:
    split_config["west_gift_id" if side==0 else "east_gift_id"]=FIRST_SIEGE_GIFTS[side][0].id
    split_config[SplitRules.GIFT_KEYS[side]]=FIRST_SIEGE_GIFTS[side][0].amount
  if saved.get("settings") is Dictionary:
   var rows:=SplitRules.validated_rows(saved.settings.get("gift_rows"))
   if not rows.is_empty():split_config["gift_rows"]=rows
  var prior:Dictionary=saved.war if saved.get("war") is Dictionary else {}
  for key:String in SplitRules.HP_KEYS:
   if not prior.is_empty():
    split_config[key]=SplitRules.migrated_siege_hp(int(split_config[key]),int(prior.get("version",0)))
  if int(prior.get("version",0))<7 and prior.get("phase","ready")=="ready" and int(split_config.tank_threshold)==500 and int(split_config.helicopter_threshold)==1500 and int(split_config.jet_threshold)==3000:
   for key:String in ["tank_threshold","helicopter_threshold","jet_threshold"]:split_config[key]=SplitRules.SIEGE_DEFAULTS[key]
 split_account=RealmLive.normalize_account(str(saved.get("live_account","")))
 split_test_war=null
 split_war=SplitRules.new()
 split_war.setup(terrain.width,split_config)
 if saved.get("war") is Dictionary:
  if not split_war.restore(saved.war):
   split_transition=false
   ui.toast("Kale kaydı okunamadı. Eski kayıt korundu.")
   push_error("Kale kaydı açılamadı.")
   return
  split_war.configure(split_config)
 split_room=""
 suspended_match={}
 if siege_edition:
  split_config.merge(split_war.social.settings,true)
  split_config.starting_troops=split_war.starting_troops()
  var prior_room:=str(saved.get("siege_room",""))
  if not prior_room.is_empty() and split_war.state().phase=="battle":
   split_room=prior_room
   suspended_match=split_war.checkpoint()
  # A legacy result is already scored. Start at a clean, unoccupied field
  # without losing wins, gift receipts, pending credits or the user's rules.
  split_war.reset()
 split_mode=true
 _update_campaign_overlay()
 _apply_graphics()
 split_ready=false
 split_pointer_released=true
 split_resume_on_click=siege_edition or not window_focused
 split_last_phase=""
 split_last_hold=0
 split_support_sender.clear()
 split_gift_notices=[[],[]]
 split_dirty=false
 split_update_due=clock
 split_save_due=clock+12.0
 live.set_team_mode(true,not siege_edition)
 ui.show_split_view(true)
 markers.hide()
 armies.set_active(false)
 split_hidden_campaign_nodes.clear()
 for node: Node3D in headquarters_views.values()+headquarters_previews.values():
  if is_instance_valid(node):
   split_hidden_campaign_nodes[node]=node.visible
   node.hide()
 if is_instance_valid(banner_notice):banner_notice.hide()
 terrain.material.set_shader_parameter("split_campaign",true)
 split_visuals=SplitVisuals.new()
 add_child(split_visuals)
 split_visuals.forest=battlefield_trees
 split_visuals.setup(terrain,armies.distant_troops._territory.mesh)
 _apply_split_presentation()
 split_visuals.set_graphics_quality(int(split_config.split_graphics))
 horn_sound.bus=RealmBattleAudio.SPLIT_DIRECT_BUS
 traveler_steps.bus=RealmBattleAudio.SPLIT_DIRECT_BUS
 for emitter:Node in traveler.find_children("*","AudioStreamPlayer3D",true,false):
  if emitter is AudioStreamPlayer3D:emitter.bus=RealmBattleAudio.SPLIT_DIRECT_BUS
 split_pilot=SplitPilot.new()
 add_child(split_pilot)
 split_pilot.setup(terrain,traveler,split_visuals)
 split_pilot.spectator_only=siege_edition
 if not siege_edition:
  split_overlay=SplitOverlay.new()
  add_child(split_overlay)
  split_overlay.start()
 split_ui=SplitInterface.new()
 ui.add_child(split_ui)
 split_ui.setup(split_account,split_config,terrain.width)
 if siege_edition:
  split_war.gift_settled.connect(_show_settled_support)
 else:
  for view: String in ["gifts","red","blue"]:split_ui.viewport_links[view]=split_overlay.url(view)
 if siege_edition:split_ui.panel.visibility_changed.connect(_siege_panel_changed)
 split_ui.panel.visibility_changed.connect(_menu_changed)
 split_ui.start_requested.connect(_start_split_battle)
 split_ui.reset_requested.connect(_reset_split_battle)
 split_ui.close_mode_requested.connect(_close_split)
 split_ui.configuration_saved.connect(_save_split_configuration)
 split_ui.presentation_changed.connect(_split_presentation_changed)
 split_ui.manual_troops_requested.connect(_add_split_troops)
 if siege_edition:split_ui.action_trial_requested.connect(_trial_action)
 split_ui.test_start_requested.connect(_start_split_test)
 split_ui.test_troops_requested.connect(_add_split_test_troops)
 split_ui.test_stop_requested.connect(_stop_split_test)
 split_ui.gift_reset_requested.connect(_reset_split_gifts)
 split_ui.connect_requested.connect(_connect_split_live)
 split_ui.disconnect_requested.connect(func()->void:live.disconnect_account())
 split_ui.show_connection(live.get_status())
 var origin: Vector3=_split_viewpoint()
 _move_view(origin,origin+Vector3.FORWARD*8.0,-.50,14.0)
 castle_camera=Camera3D.new()
 castle_camera.fov=52.0
 castle_camera.far=900.0
 split_visuals.add_child(castle_camera)
 castle_listener=AudioListener3D.new()
 castle_camera.add_child(castle_listener)
 castle_camera.current=false
 castle_camera_manual=false
 if siege_edition:
  split_pilot.overview()
 if DisplayServer.get_name()!="headless":
  var cover:=ColorRect.new()
  cover.color=Color("111b22")
  cover.anchor_right=1.0
  cover.anchor_bottom=1.0
  ui.add_child(cover)
  var loading:=Label.new()
  loading.text="%s · Kaleler hazırlanıyor…" % world.map_name if siege_edition else "Yeşil ve Kırmızı kaleler hazırlanıyor…"
  loading.horizontal_alignment=HORIZONTAL_ALIGNMENT_CENTER
  loading.vertical_alignment=VERTICAL_ALIGNMENT_CENTER
  loading.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
  loading.add_theme_font_size_override("font_size",26)
  cover.add_child(loading)
  set_process(false)
  if siege_edition:await split_visuals.warm_mobilization()
  split_visuals.warm_frame()
  await RenderingServer.frame_post_draw
  await RenderingServer.frame_post_draw
  split_visuals.finish_warm_frame()
  cover.queue_free()
  set_process(true)
 split_ui.show()
 split_ready=true
 split_transition=false
 _update_split(0.0)

func _castle_view(side:int)->void:
 if not is_instance_valid(castle_camera):return
 if _castle_pan!=null and _castle_pan.is_valid():_castle_pan.kill()
 if side<0:
  if castle_focus>=0:
   if siege_edition and split_pilot!=null and split_pilot.active:
    if castle_camera.current:split_pilot.observe(castle_camera.global_transform)
    split_pilot._camera.make_current()
    split_pilot._listener.make_current()
   else:
    traveler.camera.make_current()
    castle_listener.clear_current()
  castle_focus=-1
  return
 if split_pilot!=null and split_pilot.active:
  if not siege_edition or not split_visuals.controlled_state().is_empty():return
  split_pilot.set_controls_enabled(false)
 var prior:=get_viewport().get_camera_3d().global_transform
 castle_focus=side
 var focus:Vector3=split_visuals.castles[side].position+Vector3(0,3.1,-18.5)
 castle_camera.position=focus+Vector3(68.0 if side==0 else -72.0,22.0,6.4)
 castle_camera.look_at(split_visuals.to_global(focus+Vector3.UP*1.58))
 castle_camera.make_current()
 castle_listener.make_current()
 if siege_edition and not capture_mode:
  var goal:=castle_camera.global_transform
  castle_camera.global_transform=prior
  _castle_pan=castle_camera.create_tween().set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_IN_OUT)
  _castle_pan.tween_method(func(t:float)->void:castle_camera.global_transform=prior.interpolate_with(goal,t),0.,1.,.78)

func _split_viewpoint() -> Vector3:
 var nearest: Vector3=anchors[16]
 var target:=Vector3(8.0,0.0,terrain.depth*.20)
 for center: Vector3 in anchors.values():
  if center.distance_squared_to(target)<nearest.distance_squared_to(target):nearest=center
 return nearest

func _close_split() -> void:
 if not split_mode or split_transition:return
 split_transition=true
 _menu_changed()
 # Stop this mode's local receiver before the normal campaign is visible.
 if live.get_status().get("status")!="disconnected":await live.disconnect_account()
 split_dirty=true
 if not _flush_split():
  split_transition=false
  _menu_changed()
  return
 live.set_team_mode(false)
 horn_sound.stop()
 horn_sound.bus=RealmBattleAudio.EFFECTS_BUS
 traveler_steps.bus=RealmBattleAudio.EFFECTS_BUS
 for emitter:Node in traveler.find_children("*","AudioStreamPlayer3D",true,false):
  if emitter is AudioStreamPlayer3D:emitter.bus=RealmBattleAudio.EFFECTS_BUS
 _castle_view(-1)
 split_ui.hide()
 if split_pilot!=null and split_pilot.active:split_pilot.toggle_mode()
 if split_pilot!=null:split_pilot.queue_free()
 if split_overlay!=null:split_overlay.stop()
 split_ui.queue_free()
 if split_overlay!=null:split_overlay.queue_free()
 split_visuals.queue_free()
 split_ui=null
 split_overlay=null
 split_visuals=null
 split_pilot=null
 split_war=null
 split_test_war=null
 split_mode=false
 _apply_graphics()
 split_transition=false
 split_ready=false
 started=false
 resume_campaign=war.phase in ["preparation","battle"]
 ui.title_play.text="Kalelere dön" if siege_edition else ("Sefere devam et" if resume_campaign else "Oyna")
 terrain.material.set_shader_parameter("split_campaign",false)
 for node: Variant in split_hidden_campaign_nodes:
  if is_instance_valid(node):node.visible=split_hidden_campaign_nodes[node]
 split_hidden_campaign_nodes.clear()
 if is_instance_valid(banner_notice):banner_notice.show()
 # Retain the campaign's own saved account regardless of the split selection.
 ui.live_account.text=str(settings.live_account)
 traveler.position=normal_view.position
 traveler.yaw=normal_view.yaw
 traveler.pitch=normal_view.pitch
 traveler.distance=normal_view.distance
 traveler.velocity=Vector3.ZERO
 traveler.snap_camera()
 ui.show_split_view(false)
 ui.title_screen.show()
 ui.title_play.grab_focus()
 _menu_changed()
 _update_hud()

func _broadcast_status(value:Dictionary)->void:
 if split_ui!=null:split_ui.show_connection(value)
 if not siege_edition or not split_ready or split_transition or not split_mode:return
 if value.get("status")!="connected" or value.get("isConnected")==false or value.get("isLive")==false:return
 var room:=str(value.get("roomId",value.get("room_id",""))).strip_edges()
 if split_account.is_empty() or RealmLive.normalize_account(str(value.get("username","")))!=split_account:return
 if room.is_empty() or room.length()>32 or room[0] not in "123456789" or not room.is_valid_int():return
 if split_room==room and suspended_match.is_empty():return
 var resume:=split_room==room and not suspended_match.is_empty()
 if resume:
  if not split_war.restore(suspended_match):
   split_ui.feedback.text="Yarım kalan savaş açılamadı. Kayıt korundu."
   return
  split_war.configure(split_config)
 else:
  if split_war.state().phase!="ready":split_war.reset()
  if not split_war.start():return
 split_room=room
 suspended_match={}
 split_dirty=true
 split_save_due=clock
 # The first page can include rewards. Its commit saves the opening and
 # those receipts together. The menu and local rehearsal stay independent.
 if split_test_war!=null:return
 split_last_hold=int(split_war.state().hold_team)
 split_last_phase=""
 split_update_due=0.
 split_visuals.reset_round_view()
 _castle_view(-1)
 castle_camera_manual=false
 split_pilot.overview(true)
 split_resume_on_click=true
 if DisplayServer.get_name()!="headless":
  horn_sound.play()
  horn_sound.stream_paused=split_ui.panel.visible
 _update_split(0.)
 _menu_changed()

func _start_split_battle() -> void:
 # The P shortcut is for the classic edition. Siege starts on room admission.
 if siege_edition:return
 if not split_ready or split_transition or split_test_war!=null:return
 if not split_war.start():return
 _castle_view(-1)
 castle_camera_manual=false
 split_pointer_released=false
 if DisplayServer.get_name()!="headless":horn_sound.play()
 split_dirty=true
 _flush_split()
 _update_split(0.0)
 _menu_changed()

func _reset_split_battle() -> void:
 if not split_ready or split_transition:return
 if siege_edition:
  if split_last_phase=="result":
   _enter_next_round()
   return
  if split_test_war!=null:
   _start_split_test(split_war.starting_troops(),split_war.starting_troops())
   return
  if split_room.is_empty() or split_war.state().phase=="ready":return
  split_visuals.control_unit({})
  split_resume_on_click=true
 elif split_test_war!=null:return
 split_war.reset()
 if siege_edition:split_ui.clear_support()
 if not siege_edition and split_pilot.active:split_pilot.toggle_mode()
 castle_camera_manual=false
 if siege_edition:
  _castle_view(-1)
  split_war.start()
  split_pilot.overview()
 split_visuals.reset_round_view()
 split_update_due=0.0
 split_pointer_released=true
 split_dirty=true
 _flush_split()
 _update_split(0.0)
 _menu_changed()

func _add_local_support(army: RealmSplitWar,west:int,east:int)->bool:
 if not siege_edition:return army.add_troops(west,east)
 var before:=[army.troop_count(0),army.troop_count(1)]
 if not army.add_troops(west,east):return false
 for side:int in 2:
  var added:int=army.troop_count(side)-before[side]
  if added>0:
   split_ui.show_support(side+1,added,{"nickname":"Deneme" if army==split_test_war else "Yayıncı"})
 return true

func _add_split_troops(red: int,blue: int) -> void:
 if not split_ready or split_transition or split_test_war!=null:return
 if siege_edition and split_war.state().phase!="battle":return
 if not _add_local_support(split_war,red,blue):
  split_ui.feedback.text="Geçerli asker sayısı girin veya yeni tur açın."
  return
 split_dirty=true
 split_update_due=0.0
 if _flush_split():split_ui.feedback.text="Gerçek tura asker eklendi."
 _update_split(0.0)

func _start_split_test(red: int,blue: int) -> void:
 if not split_ready or split_transition:return
 if red<0 or blue<0 or (red==0 and blue==0):
  split_ui.feedback.text="En az bir tarafa asker ekleyin."
  return
 if split_test_war==null and split_war.state().phase=="battle":
  split_dirty=true
  if not _flush_split():return
 var simulation:=SplitRules.new()
 simulation.setup(terrain.width,split_config)
 # Explicit trial totals allow one-sided rehearsal without modifying the live army.
 if siege_edition and red==simulation.starting_troops() and blue==simulation.starting_troops():
  simulation.start()
 elif not simulation.add_troops(red,blue) or not simulation.start(false):return
 _castle_view(-1)
 if siege_edition:split_pilot.overview()
 castle_camera_manual=false
 split_test_war=simulation
 split_visuals.reset_round_view()
 split_last_phase=""
 split_update_due=0.0
 split_ui.set_test_mode(true)
 split_ui.panel.hide()
 split_pointer_released=false
 if DisplayServer.get_name()!="headless":horn_sound.play()
 _update_split(0.0)
 _menu_changed()

func _trial_action(side:int,amount:int,kind:String,gift_id:String)->void:
 if not siege_edition or not split_ready or split_transition or side not in [0,1] or amount<1:return
 if split_test_war==null or split_test_war.state().phase!="battle":
  _start_split_test(split_war.starting_troops(),split_war.starting_troops())
 if split_test_war==null or split_test_war.state().phase!="battle":
  split_ui.panel.show()
  return
 var before:=split_test_war.troop_count(side)
 if not split_test_war.add_troops(amount if side==0 else 0,amount if side==1 else 0):return
 var credited:=split_test_war.troop_count(side)-before
 if kind=="gift":split_ui.show_gift_credit(side,credited,gift_id)
 else:
  var label:String={"like":"Beğeni","follow":"Takip","chat":"%d yaz"%(side+1)}.get(kind,"Deneme")
  split_ui.show_support(side+1,credited,{"nickname":label})
 _castle_view(-1)
 castle_camera_manual=false
 split_pointer_released=true
 split_visuals.preview_reinforcement(side)
 split_pilot.overview()
 split_update_due=0.
 _update_split(0.)
 _menu_changed()

func _add_split_test_troops(red:int,blue:int)->void:
 if not split_ready or split_transition or split_test_war==null:return
 if not _add_local_support(split_test_war,red,blue):
  split_ui.feedback.text="Deneme için geçerli asker miktarı girin."
  return
 split_update_due=0.0
 split_ui.feedback.text="Deneme ordusu takviye edildi. Gerçek tur değişmedi."
 _update_split(0.0)

func _stop_split_test() -> void:
 if split_test_war==null:return
 split_test_war=null
 _castle_view(-1)
 if siege_edition:
  split_last_hold=int(split_war.state().hold_team)
  split_pilot.overview()
 castle_camera_manual=false
 if siege_edition:split_resume_on_click=true
 horn_sound.stop()
 split_ui.set_test_mode(false)
 split_visuals.reset_round_view()
 split_last_phase=""
 split_update_due=0.0
 split_pointer_released=true
 _update_split(0.0)
 split_ui.feedback.text="Deneme bitti; gerçek tur korundu."
 _menu_changed()

func _reset_split_gifts() -> void:
 if not split_ready or split_transition:return
 split_war.reset_gifts()
 if not suspended_match.is_empty():
  suspended_match.gifts=[0,0]
  suspended_match.claimed_bar_milestones=[0,0]
 split_dirty=true
 split_update_due=0.0
 if _flush_split():split_ui.feedback.text="Hediye barı sıfırlandı. Savaş değişmedi."
 _update_split(0.0)

func _connect_split_live(account: String) -> void:
 if split_transition or not split_ready:return
 var username: String=RealmLive.normalize_account(account)
 if not username.is_empty():
  if siege_edition and split_ui.options.has("starting_troops"):
   var field:SpinBox=split_ui.options.starting_troops
   if field.get_line_edit().has_focus():field.apply()
   split_config.starting_troops=int(field.value)
   split_war.configure({"starting_troops":int(field.value)})
  split_account=username
  split_dirty=true
  if not _flush_split():return
 live.connect_account(account)

func _save_split_configuration(value: Dictionary) -> void:
 if split_transition:return
 split_config.merge(value,true)
 _apply_split_presentation()
 _apply_graphics()
 split_visuals.set_graphics_quality(int(split_config.split_graphics))
 split_war.configure(value)
 split_ui.set_gift_icons(split_config)
 split_update_due=0.0
 if split_test_war!=null:split_test_war.configure(value)
 split_dirty=true
 if _flush_split():split_ui.feedback.text="Ayarlar kaydedildi."
 _update_split(0.0)

func _apply_split_presentation()->void:
 if split_visuals==null:return
 split_config["blast_density"]=clampi(int(split_config.get("blast_density",60)),0,100)
 split_config["split_sfx"]=clampi(int(split_config.get("split_sfx",68)),0,100)
 split_config["split_graphics"]=clampi(int(split_config.get("split_graphics",3)),0,3)
 split_visuals._effects.set_blast_density(float(split_config.blast_density))
 split_visuals._wrecks.set_blast_density(float(split_config.blast_density))
 RealmBattleAudio.set_split_level(float(split_config.split_sfx))

func _split_presentation_changed(key:String,value:int)->void:
 if split_visuals==null or split_transition or key not in ["blast_density","split_sfx","split_graphics"]:return
 if key=="split_graphics":
  split_config[key]=clampi(value,0,3)
  _apply_graphics()
  split_visuals.set_graphics_quality(int(split_config[key]))
 else:
  split_config[key]=clampi(value,0,100)
  _apply_split_presentation()
 split_dirty=true
 # Apply immediately; the separate save button or background tick writes it.
 split_save_due=clock+.65
 if split_ui!=null:split_ui.feedback.text="Ayar uygulandı."

func _begin_split_save() -> bool:
 if split_war==null:return true
 if split_war.settle_bar_rewards():split_dirty=true
 if not split_dirty:return true
 split_save_due=clock+12.0
 if capture_mode:
  split_dirty=false
  return true
 var checkpoint:=split_war.checkpoint() if suspended_match.is_empty() else suspended_match
 var snapshot: Dictionary={"settings":split_config.duplicate(),"live_account":split_account,"war":checkpoint}
 if siege_edition:snapshot["siege_room"]=split_room
 var writer:=Thread.new()
 var error: Error=writer.start(Store.write_json.bind(SPLIT_SAVE,snapshot),Thread.PRIORITY_LOW)
 if error!=OK:
  _split_save_error()
  return false
 split_writer=writer
 split_dirty=false
 return true

func _finish_split_save() -> bool:
 if split_writer==null:return true
 var writer: Thread=split_writer
 split_writer=null
 var error: int=writer.wait_to_finish()
 if error!=OK:
  _split_save_error()
  return false
 return true

func _split_save_error() -> void:
 split_dirty=true
 if split_ui!=null:split_ui.feedback.text="Savaş kaydı yazılamadı."

func _flush_split() -> bool:
 # Closing or changing modes must leave a completed on-disk snapshot.
 if not _finish_split_save() or not _begin_split_save():return false
 return _finish_split_save()

func _commit_split_live_page() -> bool:
 # Event receipt acknowledgement is deferred until the new snapshot is durable.
 while split_writer!=null and split_writer.is_alive():
  await get_tree().process_frame
 if not _finish_split_save() or not _begin_split_save():return false
 while split_writer!=null and split_writer.is_alive():
  await get_tree().process_frame
 return _finish_split_save()

func _enter_next_round()->void:
 var active:RealmSplitWar=split_test_war if split_test_war!=null else split_war
 if not active.next_round():return
 split_visuals.reset_round_view()
 split_last_hold=0
 castle_camera_manual=false
 split_pointer_released=true
 split_resume_on_click=true
 split_update_due=0.0
 _castle_view(-1)
 split_pilot.overview(true)
 if split_test_war==null:
  split_dirty=true
  _flush_split()
 if DisplayServer.get_name()!="headless":horn_sound.play()
 _update_split(0.0)
 _menu_changed()

func _siege_panel_changed()->void:
 if split_ui==null or split_visuals==null:return
 # Only freeze the simulation, its child animations and the controlled unit.
 # The connection owner, save worker and UI remain responsive.
 var paused:bool=split_ui.panel.visible
 var mode:=Node.PROCESS_MODE_DISABLED if paused else Node.PROCESS_MODE_INHERIT
 split_visuals.process_mode=mode
 split_pilot.process_mode=mode
 split_ui.result_notice.process_mode=mode
 if horn_sound.playing:horn_sound.stream_paused=paused
 if split_ui.result_impact.playing:split_ui.result_impact.stream_paused=paused
 split_update_due=0.
 if paused and split_ready:_update_split(0.)

func _update_split(delta: float) -> void:
 if not split_ready:return
 if split_writer!=null and not live.page_commit_in_progress and not split_writer.is_alive():_finish_split_save()
 if split_war.settle_bar_rewards():split_dirty=true
 var active: RealmSplitWar=split_test_war if split_test_war!=null else split_war
 if siege_edition and split_ui.panel.visible:
  if clock>=split_update_due:
   var frozen:=active.state()
   var official:=split_war.state() if split_test_war!=null else frozen
   split_ui.update_state(frozen,official)
   split_update_due=clock+.12
  if split_dirty and clock>=split_save_due and split_writer==null and not live.page_commit_in_progress:_begin_split_save()
  return
 # The split field owns casualties in this mode; do not drain the separate
 # abstract loss timer from the round model.
 var advancing: int=active.advance_team()
 var arrived: int=advancing if advancing!=0 and split_visuals.boundary_reached(advancing-1) else 0
 active.tick(delta,true,arrived)
 if active.restart_if_due():
  split_visuals.reset_round_view()
  split_last_hold=0
  castle_camera_manual=false
  split_pointer_released=false
  split_update_due=0
  if siege_edition:
   _castle_view(-1)
   split_pilot.overview()
  if split_test_war==null:
   split_dirty=true
   _flush_split()
 var snapshot: Dictionary=active.state()
 var wave: float=clampf((float(snapshot.red.troops)-float(snapshot.blue.troops))/maxf(1.0,float(snapshot.red.troops)+float(snapshot.blue.troops)),-1.0,1.0)
 var pressure: float=wave*smoothstep(0.0,12.0,float(snapshot.phase_elapsed)) if snapshot.phase=="battle" else 0.0
 # The combat line stops short of the keep. Once it falls, put the colour
 # boundary beyond the coastline, without moving any of the combatants.
 var painted_front:float=split_visuals.battle_line(float(snapshot.frontline))
 if siege_edition and snapshot.phase=="result" and int(snapshot.winner) in [1,2]:
  painted_front=terrain.width*(1. if int(snapshot.winner)==1 else -1.)
 terrain.material.set_shader_parameter("split_frontline",painted_front)
 if not siege_edition:terrain.material.set_shader_parameter("split_pressure",pressure)
 snapshot["front_pressure"]=pressure
 if siege_edition and snapshot.phase=="battle" and (split_last_phase!="battle" or float(snapshot.phase_elapsed)<.05):
  snapshot["gate_opening"]=active.has_opening_armies()
 split_visuals.render(snapshot,delta)
 if siege_edition:terrain.material.set_shader_parameter("split_pressure",split_visuals._live_pressure)
 var impacts_applied:=false
 for loss:Dictionary in split_visuals.take_losses():
  if active.field_loss(int(loss.side),int(loss.kind),int(loss.count)):
   impacts_applied=true
   if split_test_war==null:split_dirty=true
 if impacts_applied:
  snapshot=active.state()
  wave=clampf((float(snapshot.red.troops)-float(snapshot.blue.troops))/maxf(1.0,float(snapshot.red.troops)+float(snapshot.blue.troops)),-1.0,1.0)
  pressure=wave*smoothstep(0.0,12.0,float(snapshot.phase_elapsed)) if snapshot.phase=="battle" else 0.0
  if not siege_edition:terrain.material.set_shader_parameter("split_pressure",pressure)
  snapshot["front_pressure"]=pressure
  if (not siege_edition and (int(snapshot.advance_team)!=0 or clock>=split_update_due)) or snapshot.phase!=split_last_phase:split_visuals.render(snapshot,0.0)
 var health_changed:=int(snapshot.red.castle_hp)!=int(split_ui.team_cards[0].bar.value) or int(snapshot.blue.castle_hp)!=int(split_ui.team_cards[1].bar.value)
 var result_expired:bool=not siege_edition and snapshot.phase=="result" and float(snapshot.phase_elapsed)>=SplitRules.RESTART_SECONDS and split_ui.result_card.visible
 if health_changed or result_expired or impacts_applied or clock>=split_update_due or snapshot.phase!=split_last_phase or int(snapshot.hold_team)!=split_last_hold:
  split_update_due=clock+.12
  split_last_hold=int(snapshot.hold_team)
  var live_state: Dictionary=split_war.state() if split_test_war!=null else snapshot
  split_ui.update_state(snapshot,live_state)
  if split_overlay!=null:split_overlay.set_state(live_state)
 if snapshot.phase!=split_last_phase:
  var just_fell:=split_last_phase=="battle"
  split_last_phase=snapshot.phase
  if snapshot.phase=="result":
   split_pointer_released=true
   if siege_edition:
    # Frame the winning field below the result banner, even while piloting.
    castle_camera_manual=false
    split_visuals.control_unit({})
    _castle_view(-1)
    if int(snapshot.winner) in [1,2]:split_pilot.victory_view(2-int(snapshot.winner),just_fell)
    else:split_pilot.overview()
   if split_test_war==null:
    split_dirty=true
    _flush_split()
  _menu_changed()
 if not live.page_commit_in_progress and clock>=split_save_due and (split_dirty or (split_test_war==null and snapshot.phase=="battle")):
  split_dirty=true
  if split_writer==null:_begin_split_save()

func _show_settled_support(side:int,accepted:int)->void:
 # Gifts at victory settle on Enter. Use the actual credit, including the counter cap.
 var notices:Array=split_gift_notices[side]
 if split_test_war!=null:
  notices.clear()
  return
 # A restored credit may have no in-memory card. The settlement remains authoritative.
 if notices.is_empty() and accepted>0:split_ui.show_gift_credit(side,accepted,"")
 for item:Dictionary in notices:
  var amount:=mini(int(item.amount),accepted-int(item.offset))
  if amount>0:split_ui.show_gift_credit(side,amount,item.gift_id)
 notices.clear()

func _show_viewer_support(team:int,amount:int,viewer:String,event:Dictionary)->void:
 if amount<=0:return
 split_ui.show_support(team,amount,{"username":viewer,"nickname":event.get("nickname",viewer)})
 if not split_ui.support_textures.has(viewer):live.request_support_portrait(viewer)

func _split_social(event:Dictionary)->void:
 if not siege_edition:return
 var viewer:=str(event.get("username","")).strip_edges().trim_prefix("@").to_lower()
 var receipt:=str(event.get("eventId","")).strip_edges()
 var kind:=str(event.type)
 var count:int=int(event.get("likeCount",0)) if kind=="like" else 1
 if viewer.is_empty() or receipt.is_empty() or count<1:return
 var target_key:="likes_target" if kind=="like" else "follows_target"
 if split_war.social.settings[target_key]==0:return
 var room:=str(event.get("liveRoomId","")).strip_edges()
 var user_id:=str(event.get("userId","")).strip_edges()
 var account:=_account_key("id:"+user_id if user_id.is_valid_int() and user_id.to_int()>0 else viewer)
 var grant:=split_war.social_support(kind,account,room,receipt,count)
 # Checkpoint remainders and deduplication before acknowledging even a partial page.
 split_dirty=true
 if grant.is_empty():return
 split_update_due=0.0
 _show_viewer_support(grant.team,grant.amount,viewer,event)

func _split_live_event(event: Dictionary) -> void:
 match event.get("type",""):
  "like","follow":_split_social(event)
  "chat":
   var viewer:=str(event.get("username","")).strip_edges().trim_prefix("@").to_lower()
   var choice:=str(event.get("comment",event.get("text",""))).strip_edges()
   if viewer.is_empty() or choice not in ["1","2"]:return
   var side:=int(choice)-1
   var before:=split_war.troop_count(side)
   if split_war.chat(choice,_account_key(viewer)):
    var added:=split_war.troop_count(side)-before
    if siege_edition:_show_viewer_support(side+1,added,viewer,event)
    split_dirty=true
    split_update_due=0.0
  "gift_effect":
   var classic_notice:=split_support_sender
   split_support_sender={}
   if event.size()!=4 or not event.has_all(["type","giftId","repeatCount","eventId"]):return
   var gift_id:=str(event.giftId)
   var rule:=split_war.gift_rule(gift_id)
   if rule.x<0:return
   var offset:=split_war.pending_troops(rule.x)
   if not split_war.gift(gift_id,int(event.repeatCount),str(event.eventId)):return
   split_dirty=true
   split_update_due=0.0
   if not siege_edition:
    if classic_notice.get("eventId")==event.eventId:
     split_ui.show_support(rule.x+1,int(event.repeatCount),classic_notice)
    return
   var amount:=split_war.pending_troops(rule.x)-offset
   if amount<=0:return
   var notices:Array=split_gift_notices[rule.x]
   if notices.size()>=SplitInterface.SUPPORT_LIMIT:notices.pop_front()
   notices.append({"offset":offset,"amount":amount,"gift_id":gift_id})

func _local_cue(level: float) -> AudioStreamPlayer:
 var player:=AudioStreamPlayer.new()
 player.bus=RealmBattleAudio.EFFECTS_BUS
 player.volume_db=level
 add_child(player)
 return player

func _play_traveler_step() -> void:
 traveler_steps.stream=GRASS_STEPS[step_sample]
 traveler_steps.play()
 step_sample=(step_sample+1)%GRASS_STEPS.size()

func _options() -> Dictionary:
 return {"preparation_seconds":float(settings.preparation_seconds),
  "battle_seconds":float(settings.battle_seconds),"province_goal":clampi(int(settings.goal),0,81),
  "automatic_next_round":bool(settings.auto_next),"award_time_leader":bool(settings.most_regions),"join_troops":int(settings.join_troops)}

func _round_action(action: String) -> void:
 if test_war!=null:_stop_battle_test()
 if not started:_open_field_view()
 match action:
  "prepare":
   if war.phase=="results":war.reset_round()
   war.start_preparation(_options())
  "battle":
   if war.phase=="staging":war.start_preparation(_options())
   if war.phase=="preparation":
    _sync_campaign_options()
    war.province_goal=clampi(int(settings.goal),0,81)
    war.start_battle()
  "reset":
   war.reset_round()
   result_recorded=false
   war.start_preparation(_options())
 _flush_live_records()
 _update_hud()

func _sync_campaign_options() -> void:
 war.join_troops=int(settings.join_troops)
 war.award_time_leader=bool(settings.most_regions)
 war.automatic_next_round=bool(settings.auto_next)
 if war.phase!="battle":war.battle_seconds=clampf(float(settings.battle_seconds),0.0,86400.0)

func _save_settings(value: Dictionary) -> void:
 var live_account: String=str(settings.live_account)
 var old_preparation: int=int(settings.preparation_seconds)
 var old_likes: int=int(settings.likes_threshold)
 var old_follows: int=int(settings.follows_threshold)
 settings=value.duplicate(true)
 settings.live_account=live_account
 _validate_engagement()
 ui.update_engagement_rules(settings)
 if int(settings.likes_threshold)!=old_likes:like_balances.clear()
 if int(settings.follows_threshold)!=old_follows:follow_balances.clear()
 _sync_campaign_options()
 if war.phase=="preparation":
  war.province_goal=clampi(int(settings.goal),0,81)
 elif war.phase=="battle":
  war.set_province_goal(clampi(int(settings.goal),0,81))
 if int(settings.preparation_seconds)!=old_preparation:
  war.set_preparation_duration(clampf(float(settings.preparation_seconds),0.0,3600.0))
 _update_hud()
 var error: Error=OK if capture_mode else Store.write_json("user://settings-v1.json",settings)
 if error!=OK:ui.toast("Ayar kaydedilemedi · %s"%error_string(error))
 else:
  live_records_dirty=true
  if _flush_live_records():ui.toast("Ayarların kaydedildi.")
 traveler.camera.fov=float(settings.fov)
 _apply_graphics()
 RealmBattleAudio.set_level(float(settings.effects))

func _validate_engagement() -> void:
 for key: String in ["join_troops","likes_threshold","likes_troops","follows_threshold","follows_troops"]:
  var minimum: int=1 if key.ends_with("threshold") else 0
  settings[key]=clampi(int(settings.get(key,DEFAULT_SETTINGS[key])),minimum,1000000)

func _menu_changed() -> void:
 if split_mode:
  var can_control: bool=split_ready and not (siege_edition and split_last_phase=="result") and not split_transition and split_ui!=null and not split_ui.panel.visible and window_focused and not split_resume_on_click
  var flying: bool=split_pilot!=null and split_pilot.active
  traveler.controls_enabled=can_control and not flying
  if split_pilot!=null:split_pilot.set_controls_enabled(can_control and castle_focus<0)
  if split_ui!=null:split_ui.set_field_hint(flying and castle_focus<0,split_resume_on_click or not window_focused)
  markers.hide()
  var capture_mouse: bool=can_control and (flying or not split_pointer_released)
  Input.mouse_mode=Input.MOUSE_MODE_CAPTURED if capture_mouse else Input.MOUSE_MODE_VISIBLE
  return
 var field_open: bool=started and not ui.title_screen.visible and not ui.menu.visible and not ui.result.visible
 traveler.controls_enabled=field_open and window_focused and not resume_on_click and war.phase!="results"
 markers.visible=field_open
 if ui.menu.visible:ui.menu.move_to_front()
 Input.mouse_mode=Input.MOUSE_MODE_CAPTURED if traveler.controls_enabled else Input.MOUSE_MODE_VISIBLE

func _suspend_field_input() -> void:
 window_focused=false
 if split_mode:split_resume_on_click=true
 _menu_changed()

func _resume_field_input() -> void:
 window_focused=true
 resume_on_click=false
 _menu_changed()

func _input(event: InputEvent) -> void:
 if ui==null or (not started and not split_mode):return
 if split_mode:
  if event is InputEventKey:_split_key_input(event)
  return
 if event is InputEventKey and event.pressed and (event.physical_keycode==KEY_META or event.keycode==KEY_META):
  resume_on_click=true
  _menu_changed()
 elif event is InputEventMouseButton and event.pressed and event.button_index==MOUSE_BUTTON_LEFT:
  var modal_visible: bool=split_ui.panel.visible if split_mode and split_ui!=null else ui.menu.visible or ui.result.visible
  if resume_on_click and window_focused and not modal_visible:
   resume_on_click=false
   _menu_changed()

func _split_key_input(event: InputEventKey) -> void:
 if not split_ready or split_transition or split_ui==null or not window_focused or not event.pressed:return
 var key: Key=event.physical_keycode if event.physical_keycode!=KEY_NONE else event.keycode
 if key==KEY_META or event.keycode==KEY_META:
  split_resume_on_click=true
  _menu_changed()
  return
 var panel_open: bool=split_ui.panel.visible
 # Never let system shortcuts (notably Alt+Tab) reach the travel camera.
 if event.alt_pressed or event.ctrl_pressed or event.meta_pressed:
  if not panel_open and key in [KEY_TAB,KEY_E,KEY_B,KEY_ESCAPE,KEY_P]:get_viewport().set_input_as_handled()
  return
 if panel_open:
  # Tab navigates the menu; B is ordinary text in an editable account/number field.
  if key==KEY_ESCAPE or (key==KEY_B and not split_ui.is_editing_text()):
   get_viewport().set_input_as_handled()
   if not event.echo:split_ui.toggle_panel()
  return
 if siege_edition and key in [KEY_ENTER,KEY_KP_ENTER] and split_last_phase=="result":
  get_viewport().set_input_as_handled()
  if not event.echo:_enter_next_round()
  return
 if siege_edition and key in [KEY_1,KEY_2,KEY_3] and split_last_phase=="result":return
 if siege_edition and key==KEY_3 and not event.echo:
  castle_camera_manual=true
  _castle_view(-1)
  split_pilot.overview(true)
  _menu_changed()
  get_viewport().set_input_as_handled()
  return
 if key in [KEY_1,KEY_2] and not event.echo and (not split_pilot.active or siege_edition):
  castle_camera_manual=true
  var side:=0 if key==KEY_1 else 1
  _castle_view(-1 if castle_focus==side else side)
  _menu_changed()
  get_viewport().set_input_as_handled()
  return
 if castle_focus>=0 and key in [KEY_W,KEY_A,KEY_S,KEY_D,KEY_E,KEY_SPACE,KEY_CTRL]:
  _leave_castle()
 elif key in [KEY_W,KEY_A,KEY_S,KEY_D,KEY_E,KEY_SPACE]:castle_camera_manual=true
 if key not in [KEY_TAB,KEY_E,KEY_B,KEY_ESCAPE,KEY_P]:return
 # Keep Tab available to the panel only. Field control uses E.
 get_viewport().set_input_as_handled()
 if event.echo:return
 match key:
  KEY_B,KEY_ESCAPE:
   split_ui.toggle_panel()
  KEY_P:
   _start_split_battle()
  KEY_E:
   if split_pilot==null:return
   split_resume_on_click=false
   var entering: bool=not split_pilot.active
   if entering and not split_pilot.toggle_mode():return
   _menu_changed()
   if not split_pilot.toggle_control() and not entering and not siege_edition:
    if split_pilot.toggle_mode():
     split_pointer_released=split_last_phase=="result"
     _menu_changed()

func _unhandled_key_input(event: InputEvent) -> void:
 if not event is InputEventKey or not event.pressed or event.echo:return
 if split_mode:return
 if event.physical_keycode in [KEY_B,KEY_ESCAPE]:
  ui.menu.visible=not ui.menu.visible
  get_viewport().set_input_as_handled()
 if event.physical_keycode==KEY_P and started and not ui.menu.visible:_round_action("battle")
 if event.physical_keycode==KEY_H and started and not ui.menu.visible and not ui.result.visible:
  _toggle_battle_rate()
  get_viewport().set_input_as_handled()

func _leave_castle()->void:
 castle_camera_manual=true
 if siege_edition:split_pilot.observe(castle_camera.global_transform)
 _castle_view(-1)
 _menu_changed()

func _unhandled_input(event: InputEvent) -> void:
 if not split_mode or not split_ready or split_transition or not window_focused or split_ui==null or split_ui.panel.visible:return
 if castle_focus>=0 and event is InputEventMouseButton and event.button_index in [MOUSE_BUTTON_WHEEL_UP,MOUSE_BUTTON_WHEEL_DOWN]:
  _leave_castle()
  split_pilot._unhandled_input(event)
  return
 if event is InputEventMouseButton and event.button_index==MOUSE_BUTTON_LEFT and event.pressed:
  # A click that restores field focus is consumed, not also used to fire a unit.
  if castle_focus>=0:_leave_castle()
  if split_resume_on_click:
   split_resume_on_click=false
   if split_last_phase!="result":split_pointer_released=false
   _menu_changed()
   get_viewport().set_input_as_handled()
   return
  if split_last_phase=="result" or (split_pilot!=null and split_pilot.active):return
  split_pointer_released=false
  _menu_changed()
  get_viewport().set_input_as_handled()

func _toggle_battle_rate() -> void:
 battle_rate=3.0 if battle_rate==1.0 else 1.0
 armies.battle_rate=battle_rate
 ui.toast("Savaş hızı · %d×"%int(battle_rate))
 _update_hud()


func _process(delta: float) -> void:
 if instance_guard.is_connection_available():
  var request: StreamPeerTCP=instance_guard.take_connection()
  request.disconnect_from_host()
  get_window().grab_focus()
 if war==null or ui==null or review_frame:return
 clock+=delta
 if split_mode:
  _update_split(delta)
  return
 if current_region!=terrain.region_at(traveler.position.x,traveler.position.z):
  _update_location()
 if result_view_due>=0.0:
  if clock>=result_view_due:
   result_view_due=-1.0
   _show_champion()
  return
 if started:war.tick(delta*battle_rate if war.phase=="battle" else delta)
 if started and war.phase in ["preparation","battle"] and clock>=checkpoint_due:
  live_records_dirty=true
  _flush_live_records()
 if test_war!=null:
  test_war.tick(delta*battle_rate)
  if test_war.phase=="results":_stop_battle_test()
 if not display_tests.is_empty():_expire_tests()
 if not page_arrivals.is_empty() or not page_toast.is_empty():_show_live_page_feedback()
 for id: int in pending_headquarters.keys().slice(0,2):
  var stage: int=pending_headquarters[id]
  pending_headquarters.erase(id)
  if stage==war.headquarters_stage(id):_show_headquarters(id,stage)
 ui_clock+=delta
 if ui_clock>.3:
  ui_clock=0
  _update_hud()

func _update_hud() -> void:
 var seconds: int=maxi(0,int(ceil(war.remaining)))
 var phase_name: String={"staging":"DÜNYA HAZIR","preparation":"SEFER HAZIRLIĞI","battle":"SANCAKLAR İLERLİYOR","results":"SEFER TAMAMLANDI"}.get(war.phase,war.phase)
 var province_goal: int=clampi(int(settings.goal),0,81)
 var no_time_limit: bool=war.phase=="battle" and war.battle_seconds==0.0
 var rule: String="İlk %d ili alan kazanır"%province_goal if province_goal>0 else ("Zafer hedefi kapalı" if no_time_limit else ("Süre bitince en çok ili alan kazanır" if settings.most_regions else "Süre dolunca sefer biter"))
 if war.phase=="battle":
  rule+="   |   Plakanı yaz, orduna katıl"
 var rate: String="   ·   %d×"%int(battle_rate) if war.phase=="battle" else ""
 @warning_ignore("integer_division")
 var countdown: String="%02d:%02d"%[seconds/60,seconds%60]
 if no_time_limit:countdown="Süresiz"
 if test_war!=null:
  ui.show_campaign_clock("SAVAŞ DENEMESİ   ·   %02d → %02d\nCanlı sefer ayrı devam ediyor · B ile bitir"%[test_source,test_target],false,"")
 else:
  ui.show_campaign_clock("%s  ·  %s%s\n%s"%[phase_name,countdown,rate,rule],war.phase=="preparation",countdown)
 _update_battle_status()
 _update_location()
 @warning_ignore("integer_division")
 var second: int=Time.get_ticks_msec()/1000
 if second!=last_hud_second:
  last_hud_second=second
  var ranking: Array=_visible_war().top3(true)
  var top: String="İL LİGİ\n"
  if ranking.is_empty():top+="Katılım bekleniyor"
  for entry: Dictionary in ranking:
   var owner: int=int(entry.get("id",entry.get("faction",0)))
   if owner>0:top+="%s  ·  %d il\n"%[world.regions[owner-1].name,int(entry.get("provinces",entry.get("province_count",0)))]
  ui.ranking_text.text=top
 for region_id: int in field_dirty:
  _refresh_marker(region_id,current_region)
  _sync_display(region_id)
 field_dirty.clear()

func _refresh_marker(id: int,focus: int) -> void:
 var field: RealmWar=_visible_war()
 if labels.has(id) and field.provinces.has(id):
  var demo: Dictionary=test_inventory.get(id,{}) if test_war==null else {}
  labels[id].update(_unit_total(field.provinces[id],demo)+int(headquarters_demo_troops.get(id,0)),
   Color(terrain.palette.get_pixel(id,0),1.0),
   id==focus,not demo.is_empty() or headquarters_previews.has(id) or test_war!=null)

func _unit_total(province: Dictionary,demo: Dictionary) -> int:
 var total: int=int(province.troops)+int(demo.get("soldier",0))
 for kind: String in ["tank","jet","helicopter"]:
  total+=int(province.units.get(kind,0))+int(demo.get(kind,0))
 return total

func _update_location() -> void:
 var id: int = terrain.region_at(traveler.position.x, traveler.position.z)
 ui.show_horse_state(traveler.horse.visible,traveler.horse_mounted,started and not ui.menu.visible and not ui.result.visible)
 if id!=current_region:
  _refresh_marker(current_region,id)
  _refresh_marker(id,id)
  current_region=id
  terrain.show_current_region(id)
 if id == 0:
  var point:=Vector2(traveler.position.x,traveler.position.z)
  ui.show_province("Boğaz geçidi" if terrain.is_traversable(point) else "Açık deniz","",Color("7fd4e8"))
  return
 var state: Dictionary = _visible_war().provinces[id]
 var owner: Dictionary = world.regions[int(state.owner)-1]
 var assets: Dictionary=state.get("units",{})
 var shield: String=""
 for order: Dictionary in armies.formations:
  if not order.in_contact or order.has("transition_started") or id not in [int(order.origin),int(order.target)]:continue
  shield=" · İlerliyor" if (order.front>=0.0)==(id==int(order.origin)) else " · Savunmada"
  break
 var demo: Dictionary=test_inventory.get(id,{}) if test_war==null else {}
 var headquarters_stage: int=_visible_war().headquarters_stage(id)
 var preview: Node3D=headquarters_previews.get(id)
 if is_instance_valid(preview):headquarters_stage=int(preview.stage)
 var produced: int=int(headquarters_demo_troops.get(id,0))
 var rate_text: String=""
 if headquarters_stage>0:
  rate_text="\nKarargâh %d · +%d asker/sn"%[headquarters_stage,headquarters_stage*WarScript.HEADQUARTERS_SOLDIERS_PER_STAGE]
 var heading: String="%02d · %s" % [id,world.regions[id-1].name]
 if not demo.is_empty() or is_instance_valid(preview) or test_war!=null:heading+=" · Deneme"
 ui.show_province(heading,
  "%s sancağı%s   ·   %s birlik\nAsker  %s    Tank  %s    Jet  %s    Helikopter  %s%s" %
  [owner.name,shield,_format_count(_unit_total(state,demo)+produced),_format_count(int(state.troops)+int(demo.get("soldier",0))+produced),_format_count(int(assets.get("tank",0))+int(demo.get("tank",0))),
  _format_count(int(assets.get("jet",0))+int(demo.get("jet",0))),_format_count(int(assets.get("helicopter",0))+int(demo.get("helicopter",0))),rate_text],
  Color(terrain.palette.get_pixel(id,0),1.0))

func _format_count(number: int) -> String:
 var digits: String=str(number)
 var index: int=digits.length()-3
 while index>0:
  digits=digits.insert(index,".")
  index-=3
 return digits


func _battle_event(event: Dictionary) -> void:
 if test_war!=null:return
 _render_battle_event(event)

func _render_battle_event(event: Dictionary) -> void:
 if ui==null:return
 armies.on_battle(event,world.regions,traveler.position)
 var kind: String=str(event.get("type",""))
 if kind=="banner_shift" or kind=="joined":last_hud_second=-1
 if kind=="troops_added" and bool(event.get("headquarters",false)):
  var id: int=int(event.get("region_id",0))
  var view: Node3D=headquarters_views.get(id)
  if test_war==null and is_instance_valid(view) and view.visible and traveler.position.distance_squared_to(view.position)<55.0*55.0:
   view.call("march_out")
 for field: String in ["region_id","from","to"]:
  var changed: int=int(event.get(field,0))
  if changed>0:field_dirty[changed]=true
 if kind=="banner_shift":
  var region: int=int(event.get("region_id",0))
  var faction: int=int(event.get("banner",0))
  var field: RealmWar=_visible_war()
  if not (field.provinces.has(region) and field.factions.has(faction)):return
  var source: int=int(event.get("from",0))
  var target: int=int(event.get("to",0))
  var neighbor: int=target if source==region else source
  var origin: Vector3=anchors.get(neighbor,anchors[region])
  terrain.sweep_region_color(region,faction,(anchors[region]-origin).normalized())
  _refresh_marker(region,current_region)
  _refresh_marker(int(event.get("from",0)),current_region)
  _refresh_marker(int(event.get("to",0)),current_region)
  _sync_display(source)
  _sync_display(target)
  if region==current_region or source==current_region or target==current_region:_update_location()
  armies.banner_pulse(region,terrain.contact_center(origin,anchors[region],neighbor,region))
  if banner_notice!=null:banner_notice.call("push_result",faction,region,Color(terrain.palette.get_pixel(region,0),1.0))

func _setup_banner_notice() -> void:
 const NOTICE_PATH="res://scripts/province_change_notice.gd"
 if not ResourceLoader.exists(NOTICE_PATH):return
 var notice_script: Script=load(NOTICE_PATH)
 if notice_script==null:return
 banner_notice=notice_script.new()
 ui.add_child(banner_notice)
 plaque_sound=AudioStreamPlayer.new()
 plaque_sound.bus=RealmBattleAudio.EFFECTS_BUS
 plaque_sound.stream=WOOD_IMPACT
 plaque_sound.volume_db=-2.5
 add_child(plaque_sound)
 if banner_notice.has_signal("impact"):
  banner_notice.connect("impact",_play_plaque_hit)

func _play_plaque_hit(_winner: int,_province: int) -> void:
 plaque_sound.play()


func _phase_changed(phase: String) -> void:
 live_records_dirty=true
 if phase=="battle" and started and horn_sound!=null:horn_sound.play()
 if test_war!=null and phase in ["staging","results"]:_stop_battle_test()
 if phase=="staging":
  _sync_campaign_options()
  campaign_gifts=0
  result_view_due=-1.0
  if plaque_sound!=null:plaque_sound.stop()
  if banner_notice!=null and phase=="staging":banner_notice.call("clear")
  if phase=="staging":
   battle_rate=1.0
   if armies!=null:armies.battle_rate=1.0
  like_balances.clear()
  follow_balances.clear()
  pending_follows.clear()
  display_tests.clear()
  test_inventory.clear()
  page_arrivals.clear()
  page_toast=""
  pending_headquarters.clear()
  _clear_headquarters_previews()
  if armies!=null:armies.reset_field()
 if armies!=null and phase!="results":armies.set_active(started or review_frame)
 if markers!=null:markers.visible=phase!="results" and (started or review_frame) and not ui.menu.visible
 if ui!=null and phase!="results":
  ui.result.hide()
 if ui!=null and phase!="staging":_update_hud()
 if phase=="staging":
  result_recorded=false
  terrain.reset_region_owners()
  last_hud_second=-1
  for id: int in labels:field_dirty[id]=true
  _update_hud()
 _update_campaign_overlay()
 if phase=="results" and ui!=null:
  if not result_recorded and war.winner>0:
   result_recorded=true
   var key: String=str(war.winner)
   records.province_wins[key]=int(records.province_wins.get(key,0))+1
  _flush_live_records()
  traveler.controls_enabled=false
  if (banner_notice!=null and banner_notice.is_processing()) or not terrain.color_changes.is_empty():
   result_view_due=clock+2.16
  else:
   _show_champion()

func _show_champion() -> void:
 if war.phase!="results":return
 armies.set_active(false)
 var winner: int=int(war.winner)
 var ranking: Array=war.top3(true)
 var title: String="TUR ŞAMPİYONU" if winner>0 else "SEFER TAMAMLANDI"
 var total: int=int(war.factions[winner].province_count) if winner>0 else -1
 var tone:=Color("ffda8c")
 var text: String="İl hedefine ulaşan sancak olmadı." if winner==0 else "%02d  ·  %s Sancağı"%[winner,world.regions[winner-1].name]
 if winner>0:
  tone=Color("ffda8c").lerp(Color(terrain.starting_palette.get_pixel(winner,0),1.0),.28)
 for entry: Dictionary in ranking:
  var id: int=int(entry.get("id",entry.get("faction",0)))
  if id>0 and id!=winner:text+="\n%02d · %s   /   %d il"%[id,world.regions[id-1].name,int(entry.get("provinces",entry.get("province_count",0)))]
 ui.show_result(text,tone,title,total)


func _join(username: String,id: int,receipt: String="") -> void:
 if war.phase not in ["preparation","battle"]:
  _live_toast("Sefer başlayınca plaka yazarak katılabilirsin.")
  return
 var receipts: Dictionary=records.get("receipts",{})
 if not receipt.is_empty() and receipts.has(receipt):return
 if war.join(username,id,receipt):
  _remember_plate(username,id)
  var account: String=_account_key(username)
  _award_likes(account,id)
  if pending_follows.erase(account):_award_follow(id,account)
  if not receipt.is_empty():
   receipts[receipt]=true
   records.receipts=receipts
  live_records_dirty=true
  if receipt.is_empty():_flush_live_records()
  _live_toast("%s · %s ordusuna katıldı"%[username,world.regions[id-1].name])

func _setup_live() -> void:
 live=RealmLive.new()
 add_child(live)
 live.status_changed.connect(ui.show_live_status)
 live.status_changed.connect(_broadcast_status)
 live.live_event.connect(_live_event)
 if not siege_edition:live.support_notice.connect(func(data:Dictionary)->void:split_support_sender=data.duplicate())
 live.portrait_updated.connect(func(data:Dictionary)->void:
  if is_instance_valid(split_ui):split_ui.update_support_portrait(data))
 live.event_page_started.connect(func()->void:receiving_live_page=true)
 live.event_page_finished.connect(func()->void:receiving_live_page=false)
 live.commit_live_page=func()->bool:
  if split_mode:return await _commit_split_live_page()
  return _flush_live_records()
 live.setup(ProjectSettings.globalize_path("user://"))
 ui.show_live_status(live.get_status())

func _flush_live_records() -> bool:
 if not live_records_dirty:return true
 checkpoint_due=clock+12.0
 records.participant_preferences=war.participant_preferences.duplicate(true)
 if war.phase in ["preparation","battle"]:
  records.active_campaign=war.checkpoint()
  records.campaign_gifts=campaign_gifts
  records.engagement={"room":engagement_room,"like_balances":like_balances,"like_receipts":like_receipts,
   "follow_balances":follow_balances,"pending_follows":pending_follows,"following_accounts":following_accounts}
 else:
  records.erase("active_campaign")
  records.erase("campaign_gifts")
  records.erase("engagement")
 if capture_mode or Store.write_json("user://records-v1.json",records)==OK:
  live_records_dirty=false
  return true
 ui.toast("Canlı yayın kaydı diske yazılamadı.")
 return false

func _restore_engagement(saved: Variant) -> void:
 if not saved is Dictionary:return
 engagement_room=str(saved.get("room",""))
 for key: String in ["like_balances","like_receipts","pending_follows","following_accounts"]:
  if saved.get(key) is Dictionary:set(key,saved[key].duplicate(true))
 if saved.get("follow_balances") is Dictionary:
  for key: Variant in saved.follow_balances:
   follow_balances[int(key)]=saved.follow_balances[key]

func _notification(what: int) -> void:
 if what==NOTIFICATION_PREDELETE and split_writer!=null:
  _finish_split_save()
  return
 if what!=NOTIFICATION_WM_CLOSE_REQUEST or war==null or ui==null:return
 if split_mode:
  split_dirty=true
  _flush_split()
  return
 if not started:return
 if war.phase in ["preparation","battle"] or live_records_dirty:
  _save_field_before_quit()

func _save_field_before_quit() -> void:
 live_records_dirty=true
 _flush_live_records()

func _connect_live(account: String) -> void:
 if live==null:
  ui.status_text.text="Yayın bileşeni hazır değil."
  return
 var username: String=RealmLive.normalize_account(account)
 if not username.is_empty():
  settings.live_account=username
  if not capture_mode:Store.write_json("user://settings-v1.json",settings)
  ui.live_account.text=username
 live.connect_account(account)

func _live_event(event: Dictionary) -> void:
 if split_mode:
  _split_live_event(event)
  return
 var kind: String=str(event.get("type",""))
 if kind=="gift_effect":
  _live_display(event)
  return
 if kind=="like":
  _live_likes(event)
  return
 if kind=="follow":
  _live_follow(event)
  return
 if kind!="chat" or war.phase not in ["preparation","battle"]:return
 var message: String=str(event.get("comment",event.get("text",""))).strip_edges().to_lower().trim_prefix("#").strip_edges()
 var id: int=int(message) if message.is_valid_int() else 0
 if id==0:id=int(province_names.get(message.replace("i̇","i"),0))
 if id>=1 and id<=81:
  var receipt: String=str(event.get("eventId",event.get("id","")))
  var username: String=str(event.get("username",event.get("uniqueId","")))
  _join(username,id,receipt)

func _account_key(username: String) -> String:
 return ("sancak-province-v1:"+username.strip_edges().trim_prefix("@").to_lower()).sha256_text()

func _live_likes(event: Dictionary) -> void:
 if war.phase not in ["preparation","battle"]:return
 var username: String=str(event.get("username",event.get("uniqueId",""))).strip_edges()
 var receipt: String=str(event.get("eventId",event.get("id","")))
 var count: int=int(event.get("likeCount",0))
 if username.is_empty() or receipt.is_empty() or count<=0:return
 _engagement_room_changed(str(event.get("liveRoomId","")),str(event.get("liveSessionId","")))
 if like_receipts.has(receipt):return
 like_receipts[receipt]=true
 live_records_dirty=true
 var account: String=_account_key(username)
 like_balances[account]=int(like_balances.get(account,0))+mini(count,1000000000)
 var id: int=int(plate_routes.get(account,0))
 if id>0:_award_likes(account,id)

func _award_likes(account: String,id: int) -> void:
 var balance: int=int(like_balances.get(account,0))
 var threshold: int=int(settings.likes_threshold)
 @warning_ignore("integer_division")
 var batches: int=balance/threshold
 if batches<=0:return
 var troops: int=batches*int(settings.likes_troops)
 like_balances[account]=balance%threshold
 if troops<=0:return
 if not war.add_troops(id,troops):return
 _live_toast("%02d · Beğeni takviyesi +%s asker"%[id,_format_count(troops)])

func _engagement_room_changed(room: String,session: String) -> void:
 var key: String=room if not room.is_empty() else (session if engagement_room.is_empty() else "")
 if key.is_empty() or engagement_room==key:return
 engagement_room=key
 like_balances.clear()
 like_receipts.clear()
 follow_balances.clear()
 pending_follows.clear()
 following_accounts.clear()

func _live_follow(event: Dictionary) -> void:
 if war.phase not in ["preparation","battle"]:return
 var username: String=str(event.get("username",event.get("uniqueId",""))).strip_edges()
 if username.is_empty():return
 _engagement_room_changed(str(event.get("liveRoomId","")),str(event.get("liveSessionId","")))
 var account: String=_account_key(username)
 if following_accounts.has(account):return
 following_accounts[account]=true
 live_records_dirty=true
 var id: int=int(plate_routes.get(account,0))
 if id==0:
  pending_follows[account]=true
 else:
  _award_follow(id,account)

func _award_follow(id: int,account: String) -> void:
 var threshold: int=int(settings.follows_threshold)
 var count: int=int(follow_balances.get(id,0))+1
 follow_balances[id]=count%threshold
 var troops: int=int(settings.follows_troops)
 if count<threshold or troops<=0:return
 var event_key: String="follow:%s:%s"%[engagement_room,account]
 if war.add_troops(id,troops,event_key):
  _live_toast("%02d · Takip takviyesi +%s asker"%[id,_format_count(troops)])

func _remember_plate(username: String, id: int) -> void:
 var account: String=username.strip_edges().trim_prefix("@").to_lower()
 if not account.is_empty() and id>=1 and id<=81:
  plate_routes[_account_key(account)]=id

func _sync_display(id: int) -> void:
 var field: RealmWar=_visible_war()
 if field.phase=="results" or not field.provinces.has(id):return
 var province: Dictionary=field.provinces[id]
 var units: Dictionary=province.get("units",{})
 var demo: Dictionary=test_inventory.get(id,{}) if test_war==null else {}
 var produced: int=int(headquarters_demo_troops.get(id,0))
 if not demo.is_empty() or produced>0:
  units=units.duplicate()
  for kind: String in demo:units[kind]=int(units.get(kind,0))+int(demo[kind])
  units["soldier"]=int(units.get("soldier",0))+produced
 armies.sync_province(id,int(province.owner),int(province.troops),units,Color(terrain.palette.get_pixel(id,0),1.0))

func _display_region() -> int:
 var point: Vector3=traveler.position
 var id: int=terrain.region_at(point.x,point.z)
 if id>0:return id
 var nearest: float=INF
 for key: int in anchors:
  var d: float=point.distance_squared_to(anchors[key])
  if d<nearest:
   nearest=d
   id=key
 return id

func _live_display(event: Dictionary) -> void:
 if war.phase not in ["preparation","battle"] or event.size()!=5:return
 var action: Dictionary=DisplayRules.resolve(event,settings.display_rules)
 if action.is_empty() or recent_effects.has(action.receipt):return
 var id: int=int(plate_routes.get(str(event.get("routeKey","")),0))
 if not war.provinces.has(id):return
 var headquarters_before: int=war.headquarters_stage(id) if action.kind==WarScript.HEADQUARTERS_KIND else -1
 if not war.add_units(id,action.kind,int(action.count),action.receipt):return
 recent_effects[action.receipt]=true
 if recent_effects.size()>4096:
  for key: String in recent_effects.keys().slice(0,256):recent_effects.erase(key)
 live_records_dirty=true
 if headquarters_before==-1 or war.headquarters_stage(id)>headquarters_before:
  campaign_gifts=mini(campaign_gifts+int(event.repeatCount),SplitOverlay.MAX_COUNT)
  _update_campaign_overlay()
 if test_war!=null:return
 if action.kind==WarScript.HEADQUARTERS_KIND:
  var stage: int=war.headquarters_stage(id)
  _live_toast("%02d · Karargâh %d · +%d asker/sn"%[id,stage,stage*WarScript.HEADQUARTERS_SOLDIERS_PER_STAGE])
  if id==current_region and not receiving_live_page:_update_location()
  return
 _live_toast("%02d · +%d %s"%[id,int(action.count),DisplayRules.NAMES[DisplayRules.KINDS.find(action.kind)]])
 if receiving_live_page:
  var arrivals: Dictionary=page_arrivals.get(id,{})
  arrivals[action.kind]=int(arrivals.get(action.kind,0))+int(action.count)
  page_arrivals[id]=arrivals
  return
 _refresh_marker(id,current_region)
 _sync_display(id)
 armies.play_arrival(id,action.kind,action.count)
 if id==current_region:_update_location()

func _live_toast(message: String) -> void:
 if receiving_live_page:page_toast=message
 else:ui.toast(message)

func _show_live_page_feedback() -> void:
 # Every award is booked synchronously. At most one nearby aggregate gets
 # a sound and label when many arrivals are received in the same frame.
 var viewer: Vector3=traveler.position
 var nearest: float=35.0*35.0
 var best: int=0
 for id: int in page_arrivals:
  var distance: float=viewer.distance_squared_to(anchors[id])
  if distance<nearest:
   best=id
   nearest=distance
 if best!=0 and test_war==null and war.phase in ["preparation","battle"]:
  var arrivals: Dictionary=page_arrivals[best]
  var kind: String=str(arrivals.keys().back())
  armies.play_arrival(best,kind,int(arrivals[kind]))
 page_arrivals.clear()
 if not page_toast.is_empty():
  ui.toast(page_toast)
  page_toast=""

func _test_display(kind: String,count: int,region_id: int=0) -> void:
 if kind not in DisplayRules.KINDS or count<1 or count>DisplayRules.amount_limit(kind):return
 if test_war!=null:
  ui.toast("Eylem denemesi için önce savaş denemesini bitir.")
  return
 if war.phase=="results":
  ui.toast("Yeni sefere geçince eylem denemesi açılır.")
  return
 _open_field_view()
 ui.menu.hide()
 var id: int=region_id if war.provinces.has(region_id) else _display_region()
 if kind==WarScript.HEADQUARTERS_KIND:
  _test_headquarters(id,count)
  return
 if display_tests.size()>=16:
  var oldest: Dictionary=display_tests.pop_front()
  _change_test_inventory(int(oldest.id),str(oldest.kind),-int(oldest.count))
 display_tests.append({"id":id,"kind":kind,"count":count,"until":clock+20.0})
 _change_test_inventory(id,kind,count)
 if region_id>0 and current_region!=id:_view_province(id)
 armies.play_arrival(id,kind,count)
 ui.toast("%02d · 20 sn deneme · +%s %s"%[id,_format_count(count),DisplayRules.NAMES[DisplayRules.KINDS.find(kind)]])

func _create_headquarters(id: int) -> Node3D:
 var view: Node3D=HeadquartersScene.instantiate()
 view.position=anchors[id]
 view.rotation.y=_headquarters_gate_yaw(id,view.position)
 add_child(view)
 view.call("setup",terrain,armies.model_mesh)
 return view

func _headquarters_gate_yaw(id: int,center: Vector3) -> float:
 # Score the full gate approach, including shoulders, rather than facing
 # the geographic center of a concave coast.
 var best: float=-INF
 var yaw: float=0.0
 for index: int in 24:
  var angle: float=TAU*index/24.0
  var forward:=Vector2(sin(angle),cos(angle))
  var side:=forward.orthogonal()
  var score: float=0.0
  for step: int in range(1,13):
   for shoulder: float in [-.65,0.0,.65]:
    var probe:=Vector2(center.x,center.z)+forward*float(step)*.57+side*shoulder
    if terrain.region_at(probe.x,probe.y)==id:
     score+=1.0 if shoulder==0.0 else .4
     score-=.12*absf(terrain.height_at(probe.x,probe.y)-center.y)
    else:
     score-=3.0
   if score<0.0:break
  if score>best:
   best=score
   yaw=angle
 return yaw

func _show_headquarters(id: int,stage: int) -> void:
 if test_war!=null:return
 if stage==0:pending_headquarters.erase(id)
 if receiving_live_page and stage>0:
  pending_headquarters[id]=stage
  return
 var view: Node3D=headquarters_views.get(id)
 if stage==0:
  if is_instance_valid(view):view.call("dismiss")
  headquarters_views.erase(id)
  return
 if not is_instance_valid(view):
  view=_create_headquarters(id)
  headquarters_views[id]=view
  view.soldier_exited.connect(func(point: Vector3)->void:
   if test_war==null and not headquarters_previews.has(id):
    armies.provinces[id-1].take_gate_arrival(point,armies.clock))
  view.visible=not headquarters_previews.has(id)
 view.call("set_stage",stage)

func _test_headquarters(id: int,stage: int) -> void:
 var active: Node3D=headquarters_views.get(id)
 if is_instance_valid(active):active.hide()
 var view: Node3D=headquarters_previews.get(id)
 if not is_instance_valid(view):
  view=_create_headquarters(id)
  headquarters_previews[id]=view
  view.soldier_exited.connect(func(point: Vector3)->void:
   if test_war!=null or headquarters_previews.get(id)!=view:return
   headquarters_demo_troops[id]=int(headquarters_demo_troops.get(id,0))+int(view.stage)*WarScript.HEADQUARTERS_SOLDIERS_PER_STAGE
   _refresh_test_province(id)
   armies.provinces[id-1].take_gate_arrival(point,armies.clock))
  view.tree_exited.connect(func()->void:
   if headquarters_previews.has(id) and headquarters_previews[id]!=view:return
   headquarters_previews.erase(id)
   headquarters_demo_troops.erase(id)
   if not is_inside_tree() or ui==null or not ui.is_inside_tree():return
   _refresh_test_province(id)
   var current: Node3D=headquarters_views.get(id)
   if is_instance_valid(current) and test_war==null:current.show())
 headquarters_demo_troops.erase(id)
 view.call("play_preview",stage)
 if id!=current_region:_view_province(id)
 _refresh_test_province(id)
 ui.toast("%02d · Karargâh %d · 20 sn deneme"%[id,stage])

func _clear_headquarters_previews() -> void:
 for id: int in headquarters_previews.keys():
  var view: Node3D=headquarters_previews[id]
  if is_instance_valid(view):
   view.hide()
   view.queue_free()
 headquarters_previews.clear()
 headquarters_demo_troops.clear()

func _expire_tests() -> void:
 var affected: Dictionary[int,bool]={}
 while not display_tests.is_empty() and clock>=float(display_tests.front().until):
  var test: Dictionary=display_tests.pop_front()
  var id: int=int(test.id)
  _change_test_inventory(id,str(test.kind),-int(test.count),false)
  affected[id]=true
 for id: int in affected:_refresh_test_province(id)

func _change_test_inventory(id: int,kind: String,delta: int,refresh: bool=true) -> void:
 var quantities: Dictionary=test_inventory.get(id,{})
 var amount: int=int(quantities.get(kind,0))+delta
 if amount>0:quantities[kind]=amount
 else:quantities.erase(kind)
 if quantities.is_empty():test_inventory.erase(id)
 else:test_inventory[id]=quantities
 if refresh:_refresh_test_province(id)

func _refresh_test_province(id: int) -> void:
 _sync_display(id)
 _refresh_marker(id,current_region)
 if current_region==id:_update_location()

func _visible_war() -> RealmWar:
 return test_war if test_war!=null else war

func _open_field_view() -> void:
 started=true
 ui.title_screen.hide()
 armies.set_active(true)
 _menu_changed()
 if resume_campaign:
  resume_campaign=false
  _restore_visible_field()
  _sync_campaign_options()
  war.set_province_goal(int(settings.goal))
  if war.phase=="preparation":war.set_preparation_duration(float(settings.preparation_seconds))
 _update_campaign_overlay()

func _battle_control(action: String,source: int,target: int) -> void:
 if action=="stop":
  _stop_battle_test()
  return
 if source==target or not anchors.has(source) or not anchors.has(target):
  ui.show_battle_control_status("Saldıran ve savunan için iki farklı il seç.")
  return
 watch_source=source
 watch_target=target
 if action=="order":
  if test_war!=null or war.phase not in ["preparation","battle"]:
   ui.show_battle_control_status("Önce seferi aç veya savaş denemesini bitir.")
   return
  var owner: int=int(war.provinces[source].owner)
  if not war.command_target(owner,target,source):
   ui.show_battle_control_status("Emir verilemedi. Saldıran ilde birlik ve hedefe giden açık bir yol olmalı.")
   return
  ui.show_battle_control_status("%02d → %02d · Saldırı emri verildi."%[source,target])
  return
 if action=="test":
  if war.phase=="results":
   ui.show_battle_control_status("Denemeden önce yeni bir sefer aç.")
   return
  if not _neighbors(source,target):
   ui.show_battle_control_status("Savaş denemesinde cepheyi hemen görmek için komşu iki il seç.")
   return
  _start_battle_test(source,target)
 elif action=="watch":
  if war.phase=="results":return
  _open_field_view()
  ui.menu.hide()
  _view_front(source,target)

func _start_battle_test(source: int,target: int) -> void:
 if test_war!=null:_stop_battle_test()
 _open_field_view()
 test_view_return={"position":traveler.position,"yaw":traveler.yaw,"pitch":traveler.pitch,
  "distance":traveler.distance,"horse":traveler.horse_mounted,"car":traveler.mounted}
 test_source=source
 test_target=target
 test_war=WarScript.new()
 test_war.setup(world.regions)
 test_war.battle_event.connect(_render_battle_event)
 test_war.add_troops(source,3800)
 test_war.add_troops(target,1350)
 test_war.add_units(source,"tank",3)
 test_war.add_units(source,"helicopter",2)
 test_war.add_units(source,"jet",2)
 test_war.add_units(target,"tank",1)
 test_war.command_target(source,target,source)
 test_war.start_preparation({"preparation_seconds":0,"battle_seconds":32,"province_goal":2})
 _restore_visible_field()
 test_war.tick(3.0)
 ui.menu.hide()
 _view_front(source,target)
 _update_hud()

func _stop_battle_test() -> void:
 if test_war==null:return
 test_war=null
 _restore_visible_field()
 if not test_view_return.is_empty():
  traveler.position=test_view_return.position
  traveler.yaw=float(test_view_return.yaw)
  traveler.pitch=float(test_view_return.pitch)
  traveler.distance=float(test_view_return.distance)
  traveler._set_horse_mounted(bool(test_view_return.horse))
  traveler.mounted=bool(test_view_return.car)
  if traveler.horse_mounted:traveler.horse.show()
  traveler.velocity=Vector3.ZERO
  traveler.snap_camera()
  test_view_return.clear()
 ui.toast("Savaş denemesi bitti.")
 _update_hud()

func _restore_visible_field() -> void:
 var field: RealmWar=_visible_war()
 armies.reset_field()
 armies.set_active(started)
 terrain.reset_region_owners()
 if banner_notice!=null:banner_notice.call("clear")
 _clear_headquarters_previews()
 for id: int in headquarters_views.keys():
  var view: Node3D=headquarters_views[id]
  view.visible=test_war==null and war.headquarters_stage(id)>0
 if test_war==null:
  for id: int in field.provinces:
   _show_headquarters(id,field.headquarters_stage(id))
 for id: int in field.provinces:
  terrain.set_region_owner(id,int(field.provinces[id].owner))
  field_dirty[id]=true
 _update_hud()
 for order: Dictionary in field.active_orders():
  armies.on_battle(order,world.regions,traveler.position)
  for formation: Dictionary in armies.formations:
   if int(formation.attack_id)!=int(order.attack_id):continue
   formation.age=order.age
   formation.front=order.front
   formation.front_goal=order.front
   formation.in_contact=order.in_contact
   break

func _update_battle_status() -> void:
 if not ui.menu.visible or not anchors.has(watch_source) or not anchors.has(watch_target):return
 for formation: Dictionary in armies.formations:
  if int(formation.origin)!=watch_source or int(formation.target)!=watch_target:continue
  var progress: int=roundi(clampf(float(formation.age)/float(formation.duration),0,1)*100)
  ui.show_battle_control_status("%02d → %02d · %%%d · Asker %s / %s"%[watch_source,watch_target,progress,
   _format_count(int(formation.left_strength)),_format_count(int(formation.right_strength))])
  return

func _view_province(id: int) -> void:
 var center: Vector3=anchors[id]
 var point: Vector3=center+Vector3(1,0,5)
 if terrain.region_at(point.x,point.z)!=id:point=center
 _move_view(point,center,-.54,10.5)

func _view_front(source: int,target: int) -> void:
 var origin: Vector3=anchors[source]
 var destination: Vector3=anchors[target]
 var neighbor: bool=_neighbors(source,target)
 var edge: Vector3=terrain.contact_center(origin,destination,source,target) if neighbor else destination
 var point: Vector3=edge.lerp(origin,.45) if neighbor else destination+Vector3(1,0,4)
 if terrain.region_at(point.x,point.z)==0:point=destination
 _move_view(point,edge,-.56,12.4)

func _neighbors(source: int,target: int) -> bool:
 for value: Variant in world.regions[source-1].neighbors:
  if int(value)==target:return true
 for value: Variant in world.regions[target-1].neighbors:
  if int(value)==source:return true
 return false

func _move_view(point: Vector3,focus: Vector3,pitch: float,distance: float) -> void:
 traveler._set_horse_mounted(false)
 traveler.horse.hide()
 traveler.mounted=false
 traveler.velocity=Vector3.ZERO
 traveler.position=Vector3(point.x,terrain.travel_surface_height(point.x,point.z)+.13,point.z)
 var direction: Vector3=point.direction_to(focus)
 if Vector2(direction.x,direction.z).length_squared()>.001:traveler.yaw=atan2(-direction.x,-direction.z)
 traveler.pitch=pitch
 traveler.distance=distance
 traveler.snap_camera()
 _update_location()

func _capture_patrol() -> void:
 capture_mode=true
 ui.title_screen.hide()
 war.add_troops(6,650)
 war.add_units(6,"helicopter",2)
 war.add_units(6,"tank",2)
 traveler.controls_enabled=false
 traveler.position=anchors[6]+Vector3(1,.15,6)
 traveler.pitch=-.25
 traveler.yaw=.16
 traveler.distance=traveler.DEFAULT_DISTANCE
 traveler.snap_camera()
 _update_hud()
 await get_tree().create_timer(1.4).timeout
 await _save_review_frame("patrol-art-review.png")

func _smoke() -> void:
 capture_mode=true
 await get_tree().process_frame
 var highest: float=-INF
 for elevation: float in terrain.values:highest=maxf(highest,elevation)
 var result: Dictionary={"ready":true,"regions":world.regions.size(),"patrol_centers":anchors.size(),"terrain_vertices":terrain.values.size(),"character":traveler.model!=null,"car":traveler.car!=null,"phase":war.phase,"width":terrain.width,"highest_hill":highest}
 result.gifts=ui.gifts.catalog.size()
 result.icon=ui.gifts._icon("5655")!=null
 var directory: String=ProjectSettings.globalize_path("res://").path_join("../.checks")
 DirAccess.make_dir_recursive_absolute(directory)
 Store.write_json(directory.path_join("startup-result.json"),result)
 print("REALM_STARTUP_OK "+JSON.stringify(result))
 get_tree().quit(0)

func _capture() -> void:
 capture_mode=true
 var directory: String=ProjectSettings.globalize_path("res://").path_join("../.checks")
 DirAccess.make_dir_recursive_absolute(directory)
 await get_tree().create_timer(3.0).timeout
 await RenderingServer.frame_post_draw
 get_viewport().get_texture().get_image().save_png(directory.path_join("title.png"))
 ui.title_screen.hide()
 _play()
 traveler.controls_enabled=false
 traveler.mounted=true
 traveler.pitch=-.36
 traveler.snap_camera()
 await get_tree().create_timer(2.0).timeout
 await RenderingServer.frame_post_draw
 get_viewport().get_texture().get_image().save_png(directory.path_join("world.png"))
 traveler.mounted=false
 traveler.position=Vector3(traveler.position.x,traveler.position.y,traveler.position.z+2.5)
 traveler.yaw=PI*.79
 traveler.pitch=-.11
 traveler.distance=4.0
 ui.province_card.hide()
 traveler.snap_camera()
 await get_tree().create_timer(.6).timeout
 await RenderingServer.frame_post_draw
 get_viewport().get_texture().get_image().save_png(directory.path_join("padisah.png"))
 ui.province_card.show()
 ui.menu.show()
 await get_tree().create_timer(.5).timeout
 await RenderingServer.frame_post_draw
 get_viewport().get_texture().get_image().save_png(directory.path_join("menu.png"))
 print("REALM_CAPTURE_OK")
 get_tree().quit(0)

func _capture_battle(march_only: bool=false) -> void:
 capture_mode=true
 ui.title_screen.hide()
 Input.mouse_mode=Input.MOUSE_MODE_VISIBLE
 traveler.controls_enabled=false
 var origin_id: int=42
 var target_id: int=68 if march_only else 70
 war.add_troops(origin_id,800)
 war.add_troops(target_id,410)
 for kind: String in ["tank","helicopter","jet"]:war.add_units(origin_id,kind,2)
 var from: Array=world.regions[origin_id-1].center
 var to: Array=world.regions[target_id-1].center
 var origin:=Vector3(float(from[0]),0,float(from[1]))
 var destination:=Vector3(float(to[0]),0,float(to[1]))
 var direction: Vector3=(destination-origin).normalized()
 var sideways:=Vector3(-direction.z,0,direction.x)
 var watch: Vector3=destination-direction*5.3+sideways*3.9
 if march_only:watch=origin+direction*9.8+sideways*3.8
 traveler.position=Vector3(watch.x,terrain.height_at(watch.x,watch.z)+.12,watch.z)
 var focus: Vector3=destination-direction*4.6
 if march_only:focus=origin+direction*9.2
 traveler.yaw=atan2(-(focus.x-watch.x),-(focus.z-watch.z))
 traveler.model.rotation.y=traveler.yaw
 traveler.pitch=-.24 if march_only else -.225
 traveler.distance=4.0 if march_only else 3.1
 traveler.camera.fov=66 if march_only else 63
 if not march_only:traveler.model.hide()
 traveler.snap_camera()
 _update_hud()
 if march_only:
  ui.phase_text.text="ORDU YÜRÜYÜŞÜ"
  armies.on_battle({"type":"march","from":origin_id,"to":target_id,"faction_id":origin_id,
   "duration":6.0,"sequence":2300},world.regions,traveler.position)
  armies.formations[0].age=.75
  await get_tree().create_timer(4.8 if OS.has_feature("movie") else 2.5).timeout
  await _save_review_frame("march-art-review.png")
  return
 ui.phase_text.text="SANCAKLAR İLERLİYOR"
 armies.on_battle({"type":"attack","from":origin_id,"to":target_id,"faction":origin_id,
  "duration":6.0,"attack_id":2301},world.regions,traveler.position)
 if OS.has_feature("movie"):
  var start_event: Dictionary={"attack_id":2301,"from":origin_id,"to":target_id,
   "faction":origin_id,"defender_id":target_id,"attack_troops":400.0}
  armies.formations[0].age=.95
  await get_tree().create_timer(2.45).timeout
  var first: Dictionary=start_event.merged({"type":"exchange","second":4,"front":.12,
   "attacker_remaining":380,"defender_remaining":174,"defender_loss":46})
  armies.on_battle(first,world.regions,traveler.position)
  await get_tree().create_timer(.85).timeout
  var second: Dictionary=start_event.merged({"type":"exchange","second":5,"front":.46,
   "attacker_remaining":334,"attacker_loss":46,"defender_remaining":12})
  armies.on_battle(second,world.regions,traveler.position)
  await get_tree().create_timer(1.03).timeout
  war.provinces[target_id].troops=0.0
  war.provinces[target_id].owner=origin_id
  _battle_event(start_event.merged({"type":"banner_shift","region_id":target_id,"banner":origin_id,
   "attacker_remaining":334.0,"defender_loss":12.0,"defender_remaining":0.0}))
  await get_tree().create_timer(2.22).timeout
  war.winner=origin_id
  war.phase="results"
  _show_champion()
  await get_tree().create_timer(1.25).timeout
 else:
  armies.formations[0].age=4.29
  await get_tree().create_timer(.54).timeout
 await _save_review_frame("battle-art-review.png")

func _capture_catalog() -> void:
 capture_mode=true
 ui.title_screen.hide()
 _play()
 ui.menu.show()
 ui.menu_tabs.current_tab=0
 ui.gifts._open_catalog()
 await get_tree().create_timer(.42).timeout
 await _save_review_frame("catalog-art-review.png")

func _capture_antalya() -> void:
 capture_mode=true
 _play()
 _test_display("soldier",100000,7)
 _test_display("tank",4,7)
 _test_display("helicopter",3,7)
 _test_display("jet",2,7)
 traveler.yaw=-PI*.59
 traveler.pitch=-.57
 traveler.distance=23.0
 traveler.snap_camera()
 await get_tree().create_timer(1.45).timeout
 await _save_review_frame("antalya-art-review.png")

func _capture_battle_panel() -> void:
 capture_mode=true
 _open_field_view()
 ui.menu.show()
 for index: int in ui.menu_tabs.get_tab_count():
  if ui.menu_tabs.get_tab_title(index)=="Savaş Kontrolü":
   ui.menu_tabs.current_tab=index
   break
 await get_tree().create_timer(.33).timeout
 await _save_review_frame("battle-panel-art-review.png")

func _capture_far_front() -> void:
 capture_mode=true
 ui.title_screen.hide()
 markers.show()
 var origin: Vector3=anchors[42]
 var target: Vector3=anchors[70]
 var front: Vector3=terrain.contact_center(origin,target,42,70)
 var direction: Vector3=front.direction_to(anchors[34])
 var viewer: Vector3=front+direction*110.0
 viewer.y=10.5
 traveler.set_physics_process(false)
 traveler.model.hide()
 traveler.position=viewer
 var look: Vector3=viewer.direction_to(front+Vector3.UP*5)
 traveler.yaw=atan2(-look.x,-look.z)
 traveler.pitch=asin(look.y)
 traveler.distance=6.0
 traveler.camera.fov=65
 traveler.snap_camera()
 for id: int in [42,70,68,51,7,32]:war.add_troops(id,1200)
 _update_hud()
 var attack: Dictionary={"type":"attack","from":42,"to":70,"faction":42,"attack_id":2414,
  "duration":41.0,"approach":3.5,"attack_troops":1200,"target_troops":1100}
 armies.on_battle(attack,world.regions,viewer)
 armies.formations[0].age=5.0
 armies.on_battle(attack.merged({"type":"exchange","attacker_remaining":1200,"defender_remaining":1100},true),world.regions,viewer)
 ui.phase_text.text="SANCAKLAR İLERLİYOR"
 await get_tree().create_timer(1.1).timeout
 await _save_review_frame("far-front-art-review.png")

func _capture_formation() -> void:
 capture_mode=true
 ui.title_screen.hide()
 var origin: Vector3=anchors[42]
 var target: Vector3=anchors[70]
 var direction: Vector3=origin.direction_to(target).slide(Vector3.UP).normalized()
 var side:=Vector3(-direction.z,0,direction.x)
 var edge: Vector3=terrain.contact_center(origin,target,42,70)
 var viewer: Vector3=edge-direction*19.0+side*9.0
 viewer.y=12.0
 traveler.set_physics_process(false)
 traveler.position=viewer
 traveler.model.hide()
 var look: Vector3=viewer.direction_to(edge+Vector3.UP*.8)
 traveler.yaw=atan2(-look.x,-look.z)
 traveler.pitch=asin(look.y)
 traveler.distance=2.0
 traveler.snap_camera()
 war.start_preparation({"preparation_seconds":20.0})
 for id: int in [42,70]:war.add_troops(id,2400)
 _update_hud()
 var attack: Dictionary={"type":"attack","from":42,"to":70,"faction":42,"defender_id":70,
  "attack_id":2415,"duration":32.0,"approach":8.0,"attack_troops":2400,"target_troops":2400}
 armies.on_battle(attack,world.regions,viewer)
 if OS.get_environment("REALM_CAPTURE_ADVANCE")=="1":
  armies.formations[0].age=10.0
  armies.on_battle(attack.merged({"type":"exchange","attacker_remaining":2200,"defender_remaining":30},true),world.regions,viewer)
  war.provinces[42].troops=2200.0
  war.provinces[70].troops=0.0
  war.provinces[70].owner=42
  _battle_event(attack.merged({"type":"banner_shift","region_id":70,"banner":42,"attacker_remaining":2200,"defender_remaining":0},true))
  ui.phase_text.text="SANCAK DEĞİŞİMİ"
  await get_tree().create_timer(.90).timeout
 else:
  armies.formations[0].age=6.75
  ui.phase_text.text="ORDULAR SINIRDA TOPLANIYOR"
  await get_tree().create_timer(.55).timeout
 await _save_review_frame("formation-art-review.png")

func _capture_horse() -> void:
 capture_mode=true
 ui.title_screen.hide()
 traveler.controls_enabled=true
 var point: Vector3=anchors[6]+Vector3(2,0,4)
 traveler.position=Vector3(point.x,terrain.height_at(point.x,point.z)+.10,point.z)
 traveler.distance=5.5
 traveler.pitch=-.16
 traveler.yaw=0.0
 traveler.camera.fov=65
 traveler.snap_camera()
 _update_hud()
 ui.phase_text.text="Q · ATI ÇAĞIR"
 await get_tree().create_timer(.40).timeout
 var call_key:=InputEventKey.new()
 call_key.physical_keycode=KEY_Q
 call_key.pressed=true
 traveler._unhandled_input(call_key)
 await get_tree().create_timer(.95).timeout
 if not traveler.horse_mounted:traveler._unhandled_input(call_key)
 ui.phase_text.text="BOŞLUK · ZIPLA"
 Input.action_press("forward")
 await get_tree().create_timer(.44).timeout
 Input.action_press("jump")
 await get_tree().create_timer(.12).timeout
 Input.action_release("jump")
 await get_tree().create_timer(.48).timeout
 Input.action_release("forward")
 traveler.controls_enabled=false
 await get_tree().create_timer(.20).timeout
 await _save_review_frame("horse-art-review.png")

func _capture_commander() -> void:
 capture_mode=true
 markers.hide()
 ui.title_screen.hide()
 traveler.controls_enabled=false
 traveler.model.rotation.y=0.0
 traveler.yaw=.89*PI
 traveler.pitch=-.10
 traveler.distance=2.27
 var portrait: bool=OS.get_environment("REALM_COMMANDER_PORTRAIT")=="1"
 if portrait:
  traveler.yaw=.96*PI
  traveler.pitch=-.02
  traveler.distance=1.35
  traveler.camera.fov=53
 traveler.snap_camera()
 ui.province_card.hide()
 if OS.has_feature("movie"):
  var orbit: Tween=create_tween().set_parallel()
  orbit.set_trans(Tween.TRANS_SINE)
  orbit.tween_property(traveler,"yaw",2.01,4.0)
  orbit.tween_property(traveler,"distance",2.5,4.0)
  await orbit.finished
 await get_tree().create_timer(.60).timeout
 await _save_review_frame("commander-art-review.png")

func _capture_coast() -> void:
 capture_mode=true
 ui.title_screen.hide()
 traveler.controls_enabled=false
 var near_bank: Vector2=terrain.crossing_start
 var direction: Vector2=(terrain.crossing_end-near_bank).normalized()
 var overlook: bool=OS.get_environment("REALM_COAST_OVERLOOK")=="1"
 var shore_side:=Vector2(-direction.y,direction.x)
 var point: Vector2=near_bank-direction*(7.5 if overlook else 1.1)+shore_side*(0.0 if overlook else 3.7)
 if not terrain.is_traversable(point):point=near_bank+direction*.3
 traveler.position=Vector3(point.x,terrain.travel_surface_height(point.x,point.y)+.14,point.y)
 traveler.yaw=atan2(-direction.x,-direction.y)-(.12 if overlook else .36)
 traveler.model.rotation.y=traveler.yaw
 traveler.pitch=-.61 if overlook else -.15
 traveler.distance=26.0 if overlook else 4.5
 traveler.snap_camera()
 _update_location()
 await get_tree().create_timer(.65).timeout
 await _save_review_frame("coast-art-review.png")

func _save_review_frame(filename: String) -> void:
 await RenderingServer.frame_post_draw
 var target: String=OS.get_environment("REALM_CAPTURE_FILE")
 if target.is_empty():target=ProjectSettings.globalize_path("res://").path_join("../.checks/"+filename)
 var screenshot: Image=get_viewport().get_texture().get_image()
 var saved: Error=screenshot.save_png(target) if screenshot!=null else ERR_UNAVAILABLE
 print("REALM_BATTLE_CAPTURE "+str(saved))
 get_tree().quit(0 if saved==OK else 1)
