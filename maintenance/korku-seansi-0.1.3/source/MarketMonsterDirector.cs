using System;
using System.Collections;
using System.Collections.Generic;
using System.Reflection;
using Fusion;
using HarmonyLib;
using UnityEngine;
using UnityEngine.AI;
using LastCall.Monster;
using LastCall.Net;
using LastCall.Noise;
using LastCall.Player;
using LastCall.Shift;
using LastCall.Store;

namespace TikMnG.Market {
 // Main's delayed Initialize: AddComponent<MarketMonsterDirector>().Initialize().
 // Main's Update: monsters.Tick(). Diagnostics: monsters.DiagnosticState.
 // No Awake, UI, shaders, secondary runner, LIVE owner or synthetic sound.
 internal sealed class MarketMonsterDirector : MonoBehaviour {
  internal static MarketMonsterDirector Instance;
  internal const int MaxPopulation = 12;
  int population=3;
  internal int Population {get{return population;}}
  int PatrolColumns {get{return (int)Math.Ceiling(Math.Sqrt(Population));}}
  int PatrolRows {get{return (Population+PatrolColumns-1)/PatrolColumns;}}
  internal void ConfigurePopulation(int count){int next=Math.Max(3,Math.Min(MaxPopulation,count));if(next==population)return;population=next;starts.Clear();roundActive=false;nextReconcile=0;foreach(var slot in slots){slot.Placed=false;slot.PendingAction=0;slot.ActionRush=false;if(Valid(slot.Ai))slot.Ai.SetPaused(true);}}
  const float MovementSpeedMultiplier = 2.07f;
  const float ActionPulseLifetime = 1f;
  const float PlayerClearance = 24f, MonsterClearance = 18f;
  static readonly FieldInfo SpawnerField = AccessTools.Field(typeof(ShiftDirector), "monsterSpawner");
  static readonly FieldInfo SeedField = AccessTools.Field(typeof(MonsterSpawner), "seedSync");
  static readonly FieldInfo PrefabField = AccessTools.Field(typeof(MonsterSpawner), "monsterPrefab");
  static readonly FieldInfo RiflePrefabField = AccessTools.Field(typeof(MonsterSpawner), "riflemanPrefab");
  static readonly FieldInfo KeepOutField = AccessTools.Field(typeof(MonsterSpawner), "monstersKeepOutOfSafeZone");
  static readonly PropertyInfo RifleProperty = AccessTools.Property(typeof(MonsterSpawner), "Rifleman");
  static readonly FieldInfo BrainField = AccessTools.Field(typeof(MonsterAI), "brain");
  static readonly FieldInfo SpeedField = AccessTools.Field(typeof(MonsterAI), "nightSpeedMultiplier");
  static readonly FieldInfo PatrolField = AccessTools.Field(typeof(MonsterAI), "patrolArea");
  static readonly FieldInfo SettingsField = AccessTools.Field(typeof(MonsterBrain), "settings");
  static readonly FieldInfo HeardField = AccessTools.Field(typeof(MonsterAI), "heard");
  static readonly FieldInfo QuietField = AccessTools.Field(typeof(MonsterBrain), "quietTimer");
  static readonly MethodInfo StartPatrol = AccessTools.Method(typeof(MonsterBrain), "StartPatrol");
  static readonly FieldInfo DestinationField = AccessTools.Field(typeof(MonsterBrain), "destination");
  static readonly string[] ResetTimers = { "CatchHold", "SmashTimer", "SmashCooldown", "ImpactTimer", "StunTimer", "IdleVoiceTimer", "RampageCooldown", "RampageRoll" };
  static readonly string[] ResetLists = { "pendingNoise", "heard", "livingPlayers" };
  sealed class Slot {
   internal MonsterAI Ai;
   internal NavMeshAgent Agent;
   internal Vector3 Start;
   internal int StartIndex = -1;
   internal int RelocatedCatchCount = -1;
   internal long PendingAction, HeardAction;
   internal Vector3 ActionPosition;
   internal bool ActionRush;
   internal bool Placed;
  }
  readonly List<Slot> slots = new List<Slot>();
  readonly List<Vector3> starts = new List<Vector3>();
  readonly List<Vector3> players = new List<Vector3>();
  readonly NavMeshPath path = new NavMeshPath();
  Harmony harmony;
  ShiftDirector director;
  MonsterSpawner spawner;
  NetworkObject savedRiflePrefab;
  bool initialized, rifleSuppressed, roundActive, qaPaused;
  int build = -1, rounds, spawned, despawned, relocations;
  string lastRelocatedId = "", relocationError = "";
  Vector3 lastRelocatedPosition;
  Vector3 lastActionSoundPosition;
  float lastActionSoundTime, lastActionStrength;
  long actionSoundPulses, actionSoundDeliveries;
  int lastActionRecipients, lastActionDelivered;
  float nextBind, nextReconcile;
  string status = "waiting", error = "";

  public void Initialize() {
   if (initialized) return;
   if (Instance != null && Instance != this) throw new InvalidOperationException("Monster director already owns this session.");
   Instance = this;
   harmony = new Harmony("com.tikmng.lastcallmarket.monsters");
   harmony.PatchAll(typeof(MarketMonsterDirectorPatches));
   initialized = true;
  }
  public void Tick() {
   if (!initialized || Time.unscaledTime < nextBind) return;
   nextBind = Time.unscaledTime + .5f;
   var current = MarketPlugin.Director();
   if (current == director && spawner != null) return;
   Release();
   director = current;
   if (current != null) spawner = SpawnerField.GetValue(current) as MonsterSpawner;
   status = spawner == null ? "waiting" : "waiting_for_map";
  }
  public void SetQaPaused(bool value) {
   if (Environment.GetEnvironmentVariable("MARKET_QA") != "1") return;
   qaPaused = value;
   // Do not touch native catch/stun timers. This flag gates simulation at its
   // normal Paused branch; native simulation time continues advancing.
   foreach (var slot in slots) if (Valid(slot.Ai)) slot.Ai.SetPaused(value || !roundActive);
  }
  internal void RestartContinuousRound(ShiftDirector owner) {
   if (owner == null || owner != director || !owner.HasStateAuthority) return;
   // Reposition/reinitialize this population once at the new round boundary.
   // Keep all five network objects: no extra spawns or accumulation per WIN.
   foreach (var item in slots) { item.Placed = false; item.PendingAction = 0; item.ActionRush = false; if (Valid(item.Ai)) item.Ai.SetPaused(true); }
   starts.Clear(); roundActive = false; nextReconcile = 0; status = "preparing_next_patrol";
  }
  public object DiagnosticState {
   get {
    var monsters = new List<object>();
    foreach (var slot in slots) {
     var ai = slot.Ai;
     if (!Valid(ai)) continue;
     var brain = BrainField.GetValue(ai) as MonsterBrain;
     var settings = brain == null ? default(MonsterBrainSettings) : (MonsterBrainSettings)SettingsField.GetValue(brain);
     var area = (Rect)PatrolField.GetValue(ai);
     monsters.Add(new { id = ai.Object.Id.ToString(), state = ai.State.ToString(), paused = (bool)ai.Paused,
      slot = slot.StartIndex, position = Position(ai.transform.position), spawn = Position(slot.Start),
      patrolBounds = new[] { area.xMin, area.yMin, area.width, area.height },
      moveSpeed = ai.MoveSpeed, agentSpeed = slot.Agent == null ? 0f : slot.Agent.speed,
      nativeSpeedMultiplier = (float)SpeedField.GetValue(ai),
      patrolSpeed = settings.PatrolSpeed, investigateSpeed = settings.InvestigateSpeed, huntSpeed = settings.HuntSpeed,
      actionRush = slot.ActionRush && brain != null && brain.State == MonsterState.Investigate,
      actionHeard = slot.HeardAction, actionPending = slot.PendingAction != 0,
      actionPosition = slot.HeardAction == 0 ? null : Position(slot.ActionPosition),
      destination = brain == null ? null : Position((Vector3)DestinationField.GetValue(brain)),
      huntTarget = ai.HuntTargetIndex, onNavMesh = slot.Agent != null && slot.Agent.isOnNavMesh });
    }
    return new { target = Population, count = monsters.Count, status = status, error = error,
     speedMultiplier = MovementSpeedMultiplier, patrolColumns = PatrolColumns, patrolRows = PatrolRows,
     nightSpeedMultiplier = director == null || director.CurrentNight == null ? 0f : director.CurrentNight.MonsterSpeedMultiplier,
     baseHuntSpeed = director == null || director.CurrentShift == null ? 0f : director.CurrentShift.HuntSpeed,
     qaPaused = qaPaused, active = roundActive, build = build, rounds = rounds,
     relocations = relocations, lastRelocatedId = lastRelocatedId,relocationDistance=lastRelocationDistance,relocationTarget=100,recoveryMoved=lastRecoveryMoved,recoveryMinimumDistance=lastRecoveryMinDistance,
     lastRelocatedPosition = relocations == 0 ? null : Position(lastRelocatedPosition), relocationError = relocationError,
     actionSound = new { pulses = actionSoundPulses, deliveries = actionSoundDeliveries,
      recipients = lastActionRecipients, delivered = lastActionDelivered,
      position = actionSoundPulses == 0 ? null : Position(lastActionSoundPosition),
      age = actionSoundPulses == 0 ? -1f : Time.unscaledTime - lastActionSoundTime,
      strength = lastActionStrength, pendingLifetime = ActionPulseLifetime },
     spawned = spawned, despawned = despawned, monsters = monsters.ToArray() };
   }
  }
  static float[] Position(Vector3 p) { return new[] { p.x, p.y, p.z }; }
  static bool Valid(MonsterAI ai) { return ai != null && ai.Object != null && ai.Object.IsValid && ai.HasStateAuthority; }
  bool Owns(MonsterSpawner candidate) {
   return initialized && candidate != null && candidate == spawner && candidate.Object != null && candidate.Object.IsValid && candidate.HasStateAuthority;
  }
  // Called beside an audible action or a verified positive native microphone
  // sample, never UI audition. Returns recipients for the next hearing step;
  // diagnostics separately count actual delivery. No extra noise/audio emitted.
  internal int HearActionSound(Vector3 position, GameObject source, float strength) {
   if (!roundActive || !Owns(spawner) || director == null || director.Phase != MatchPhase.ShiftActive || source == null || !Finite(position.x) || !Finite(position.y) || !Finite(position.z) || !Finite(strength) || strength <= 0f) return 0;
   var player = source.GetComponent<PlayerHealth>();
   if (player == null || player.Object == null || !player.Object.IsValid || player.Runner != spawner.Runner || player.IsDead) return 0;
   lastActionSoundPosition = position;
   lastActionStrength = strength;
   lastActionSoundTime = Time.unscaledTime;
   actionSoundPulses++;
   lastActionRecipients = lastActionDelivered = 0;
   foreach (var slot in slots) {
    if (!slot.Placed || !Valid(slot.Ai) || slot.Ai.Runner != spawner.Runner || slot.Ai.gameObject.scene != source.scene) continue;
   // Latest wins: five slots, never an accumulating sound/event queue.
    slot.PendingAction = actionSoundPulses;
    lastActionRecipients++;
   }
   return lastActionRecipients;
  }
  static bool Finite(float value) { return !Single.IsNaN(value) && !Single.IsInfinity(value); }
  internal static bool FreshActionPulse(float now, float emitted) { return now >= emitted && now - emitted <= ActionPulseLifetime; }
  internal static HeardNoise ActionNoise(Vector3 position, float strength, float distance) {
   // An unattributed lure selects native Investigate, bypassing DetectRange
   // without fabricating a near distance or a live player target. In Hunt it
   // follows native TryLure, which clears the former hunt target.
   return new HeardNoise(position, Math.Min(NoiseSystem.MaxLoudness, 10f * strength), distance, -1, true);
  }
  internal void AfterCollectNoise(MonsterAI ai) {
   if (!Valid(ai) || !roundActive || qaPaused || director == null || director.Phase != MatchPhase.ShiftActive) return;
   var slot = slots.Find(delegate(Slot item) { return item.Ai == ai; });
   if (slot == null || !slot.Placed || slot.PendingAction == 0) return;
   if (!FreshActionPulse(Time.unscaledTime, lastActionSoundTime)) { slot.PendingAction = 0; return; }
   var health = MarketPlugin.Instance == null ? null : MarketPlugin.Instance.Health;
   if ((bool)ai.Paused || health != null && health.Catching || ai.IsStunned || ai.State == MonsterState.Tag || ai.State == MonsterState.Smash) return;
   var heard = HeardField.GetValue(ai) as List<HeardNoise>;
   if (heard == null || BrainField.GetValue(ai) == null) return;
   // The explicit action takes priority for this one hearing step only. The
   // original noise collection/radius/doors resume normally on the next tick.
   heard.Clear();
   heard.Add(ActionNoise(lastActionSoundPosition, lastActionStrength, Vector3.Distance(ai.transform.position, lastActionSoundPosition)));
   slot.ActionPosition = lastActionSoundPosition;
   slot.HeardAction = slot.PendingAction;
   slot.PendingAction = 0;
   slot.ActionRush = true;
   actionSoundDeliveries++;
   if (slot.HeardAction == actionSoundPulses) lastActionDelivered++;
  }
  internal static float ActionRushSpeed(MonsterState state, float nativeSpeed, float huntSpeed, bool rushing) {
   return rushing && state == MonsterState.Investigate ? Math.Max(nativeSpeed, huntSpeed) : nativeSpeed;
  }
  internal void AfterSpeedFor(MonsterBrain brain, MonsterState state, ref float speed) {
   foreach (var slot in slots) {
    if (!slot.ActionRush || !Valid(slot.Ai) || BrainField.GetValue(slot.Ai) != brain) continue;
    if (state != MonsterState.Investigate) { slot.ActionRush = false; return; }
    var settings = (MonsterBrainSettings)SettingsField.GetValue(brain);
    speed = ActionRushSpeed(state, speed, settings.HuntSpeed, true);
    return;
   }
  }
  internal void BeforeSpawner(MonsterSpawner candidate) {
   if (!Owns(candidate)) return;
   if (!rifleSuppressed) {
    savedRiflePrefab = RiflePrefabField.GetValue(candidate) as NetworkObject;
    rifleSuppressed = true;
   }
   // Prevent the stock spawner from creating the sight-driven enemy at all.
   RiflePrefabField.SetValue(candidate, null);
  }
  internal void AfterSpawner(MonsterSpawner candidate) {
   if (!Owns(candidate) || director == null || !ShiftDirector.Ready(director)) return;
   try {
    var rifle = candidate.Rifleman;
    if (rifle != null && rifle.Object != null && rifle.Object.IsValid && rifle.HasStateAuthority) {
     var obj = rifle.Object;
     rifle.SetPaused(true);
     RifleProperty.SetValue(candidate, null, null);
     candidate.Runner.Despawn(obj);
    }
    var sync = SeedField.GetValue(candidate) as StoreSeedSync;
    var map = sync == null || !sync.IsUpToDate ? null : sync.ActiveMap as StoreMap;
    if (map == null || !candidate.IsPlaced || !Valid(candidate.Monster)) {
     if (roundActive) ClearPopulation();
     status = "waiting_for_store_map";
     return;
    }
    if (director.Phase != MatchPhase.ShiftActive) {
     if (roundActive || slots.Count > 0) ClearPopulation();
     status = "waiting_for_round";
     return;
    }
    if (roundActive && build != sync.BuildCount) ClearPopulation();
    if (Time.unscaledTime < nextReconcile) return;
    nextReconcile = Time.unscaledTime + .5f;
    if (!roundActive) {
     CollectPlayers(candidate.Runner, map);
     if (players.Count == 0) { status = "waiting_for_player"; return; }
     CollectPopulation(candidate);
     if (!SelectStarts(candidate, map)) {
      status = "waiting_for_safe_spawns";
      foreach (var slot in slots) if (Valid(slot.Ai)) slot.Ai.SetPaused(true);
      return;
     }
     build = sync.BuildCount;
     roundActive = true;
     rounds++;
    } else CollectPopulation(candidate);
    for (int index = 0; index < Population; index++) {
     // A despawn must not shift the surviving monsters onto another slot's
     // start. Reconcile by stable start identity, not compacted list index.
     var item = slots.Find(delegate(Slot slot) { return slot.StartIndex == index; });
     if (item == null) item = slots.Find(delegate(Slot slot) { return slot.StartIndex < 0; });
     if (item == null) {
      // Re-check current players before a delayed replacement, never spawn on
      // a player who moved into an original round-start point.
      CollectPlayers(candidate.Runner, map);
      Vector3 start = starts[index];
      if (!SafeFromPlayers(start) || !SafeFromMonsters(start)) {
       status = "waiting_for_safe_replacement";
       return;
      }
      var prefab = PrefabField.GetValue(candidate) as NetworkObject;
      if (prefab == null) throw new InvalidOperationException("Native blind monster prefab is missing.");
      int captured = index;
      var obj = candidate.Runner.Spawn(prefab, start, Quaternion.identity, null,
       delegate(NetworkRunner runner, NetworkObject spawnedObject) {
        var ai = spawnedObject.GetComponent<MonsterAI>();
        InitializeBrain(ai, map, sync.CurrentSeed, captured, start);
       });
      if (obj == null) throw new InvalidOperationException("Runner did not spawn a blind monster.");
      var monster = obj.GetComponent<MonsterAI>();
      item = new Slot { Ai = monster, Agent = monster.GetComponent<NavMeshAgent>() };
      slots.Add(item);
      spawned++;
     }
     item.StartIndex = index;
     if (!item.Placed) {
      Place(item, map, sync.CurrentSeed, index, starts[index]);
      item.Placed = true;
     }
    }
    error = "";
    status = qaPaused ? "qa_paused" : "patrolling";
   } catch (Exception e) {
    string message = e.GetBaseException().Message;
    if (error != message) Debug.LogError("TIKMNG_MONSTERS: " + message);
    error = message;
    status = "error";
   }
  }
  void CollectPlayers(NetworkRunner runner, StoreMap map) {
   players.Clear();
   foreach (var player in runner.ActivePlayers) {
    NetworkObject obj;
    if (runner.TryGetPlayerObject(player, out obj) && obj != null && obj.IsValid) players.Add(obj.transform.position);
   }
   // Lobby/respawn anchors also stay clear, even during a transient absence.
   var anchors = map.SpawnPointsOf(SpawnPointType.Player);
   if (anchors != null) foreach (var anchor in anchors) if (anchor != null) players.Add(anchor.transform.position);
  }
  void CollectPopulation(MonsterSpawner owner) {
   slots.RemoveAll(delegate(Slot slot) { return !Valid(slot.Ai) || slot.Ai.Runner != owner.Runner; });
   AddExisting(owner.Monster);
   foreach (var ai in UnityEngine.Object.FindObjectsByType<MonsterAI>(FindObjectsSortMode.None)) {
    if (Valid(ai) && ai.Runner == owner.Runner) AddExisting(ai);
   }
   // Keep the stock primary: ShiftDirector owns and dereferences it.
   int primary = slots.FindIndex(delegate(Slot slot) { return slot.Ai == owner.Monster; });
   if (primary > 0) { var slot = slots[primary]; slots.RemoveAt(primary); slots.Insert(0, slot); }
   while (slots.Count > Population) {
    int last = slots.Count - 1;
    Despawn(slots[last].Ai);
    slots.RemoveAt(last);
   }
  }
  void AddExisting(MonsterAI ai) {
   if (!Valid(ai) || slots.Exists(delegate(Slot slot) { return slot.Ai == ai; })) return;
   slots.Add(new Slot { Ai = ai, Agent = ai.GetComponent<NavMeshAgent>() });
  }
  Rect Patrol(Rect area, int slot) {
   float width = area.width / PatrolColumns, depth = area.height / PatrolRows;
   return new Rect(area.xMin + (slot % PatrolColumns) * width, area.yMin + (slot / PatrolColumns) * depth, width, depth);
  }
  bool SelectStarts(MonsterSpawner owner, StoreMap map) {
   starts.Clear();
   var agent = owner.Monster.GetComponent<NavMeshAgent>();
   if (agent == null || !agent.enabled || !agent.isOnNavMesh) return false;
   int mask = agent.areaMask;
   var filter = new NavMeshQueryFilter { agentTypeID = agent.agentTypeID, areaMask = mask };
   Vector3 origin = agent.nextPosition;
   for (int slot = 0; slot < Population; slot++) {
    Rect area = Patrol(map.PatrolArea, slot);
    bool found = false;
    // A bounded grid per sector, chosen from map bounds, not player position.
    for (int z = 0; z < 5 && !found; z++) for (int x = 0; x < 5 && !found; x++) {
     Vector3 point = new Vector3(area.xMin + area.width * (.18f + x * .16f), origin.y, area.yMin + area.height * (.18f + z * .16f));
     NavMeshHit hit;
     if (!NavMesh.SamplePosition(point, out hit, 4f, filter) || Math.Abs(hit.position.y - origin.y) > 1.5f) continue;
     if (!area.Contains(new Vector2(hit.position.x, hit.position.z)) || !SafeFromPlayers(hit.position)) continue;
     bool separated = true;
     foreach (var other in starts) if (FlatDistanceSquared(other, hit.position) < MonsterClearance * MonsterClearance) separated = false;
     if (!separated || !NavMesh.CalculatePath(origin, hit.position, filter, path) || path.status != NavMeshPathStatus.PathComplete) continue;
     starts.Add(hit.position);
     found = true;
    }
    if (!found) { starts.Clear(); return false; }
   }
   return true;
  }
  bool SafeFromPlayers(Vector3 point) {
   foreach (var player in players) if (FlatDistanceSquared(player, point) < PlayerClearance * PlayerClearance) return false;
   return true;
  }
  bool SafeFromMonsters(Vector3 point, MonsterAI except = null) {
   foreach (var slot in slots) if (slot.Ai != except && Valid(slot.Ai) && FlatDistanceSquared(slot.Ai.transform.position, point) < MonsterClearance * MonsterClearance) return false;
   return true;
  }
  bool SafeRecoverySpacing(Vector3 point,MonsterAI except){foreach(var slot in slots)if(slot.Ai!=except&&Valid(slot.Ai)&&FlatDistanceSquared(slot.Ai.transform.position,point)<64)return false;return true;}
  // Health calls this after the full native caught presentation, before
  // restoring the player. Never guess an offender when it is null.
  // False means no safe relocation occurred; the caller may retry later.
  internal bool RelocateAfterCatch(MonsterAI catcher) {
   return Relocate(catcher,true);
  }
  internal bool RelocateAllAfterCatch(MonsterAI catcher){
   bool success=Relocate(catcher,true);int moved=success?1:0;float minimum=success?lastRelocationDistance:float.PositiveInfinity;
   foreach(var slot in slots)if(slot.Ai!=catcher&&Valid(slot.Ai)){
    if(Relocate(slot.Ai,false)){moved++;minimum=Mathf.Min(minimum,lastRelocationDistance);}else success=false;
   }
   lastRecoveryMoved=moved;lastRecoveryMinDistance=float.IsInfinity(minimum)?0:minimum;return success&&moved==Population;
  }
  int lastRecoveryMoved;float lastRecoveryMinDistance;
  bool Relocate(MonsterAI catcher,bool actualCatcher){
   if (!initialized || !roundActive || !Owns(spawner) || director == null || !director.HasStateAuthority || director.Phase != MatchPhase.ShiftActive || !Valid(catcher) || catcher.Runner != spawner.Runner) return false;
   var item = slots.Find(delegate(Slot slot) { return slot.Ai == catcher; });
   if (item == null || !item.Placed || item.StartIndex < 0 || item.StartIndex >= Population || item.Agent == null || !item.Agent.enabled || !item.Agent.isOnNavMesh || actualCatcher&&catcher.CatchCount <= 0) return false;
   // Native CatchCount increments after Kill returns. Repeated completion of
   // the same catch succeeds without teleporting or clearing the brain twice.
   if (actualCatcher&&item.RelocatedCatchCount == catcher.CatchCount) return true;
   try {
    var sync = SeedField.GetValue(spawner) as StoreSeedSync;
    var map = sync == null || !sync.IsUpToDate ? null : sync.ActiveMap as StoreMap;
    if (map == null || build != sync.BuildCount) return false;
    CollectPlayers(spawner.Runner, map);
    if (players.Count == 0) return false;
    // The native throw/camera sequence may have moved the live player. Keep
    // the original catch/return position clear as well as all current players.
    if(actualCatcher)players.Add((Vector3)AccessTools.Property(typeof(MonsterAI), "CatchVictim").GetValue(catcher, null));
    // Recover far from the victim across the connected store, rather than in
    // the catcher's old small sector. Prefer >=100m, then the farthest safe
    // reachable point if the current map geometry cannot supply 100m.
    var area = map.PatrolArea;
    var origin = item.Agent.nextPosition;
    var filter = new NavMeshQueryFilter { agentTypeID = item.Agent.agentTypeID, areaMask = item.Agent.areaMask };
    var candidates=new List<Vector3>();
    for (int z = 0; z < 13; z++) for (int x = 0; x < 13; x++) {
     var point = new Vector3(area.xMin + area.width * (.02f + x * .08f), origin.y, area.yMin + area.height * (.02f + z * .08f));
     NavMeshHit hit;
     if (!NavMesh.SamplePosition(point, out hit, 4f, filter) || Math.Abs(hit.position.y - origin.y) > 1.5f) continue;
     if (!area.Contains(new Vector2(hit.position.x, hit.position.z)) || !SafeFromPlayers(hit.position) || !SafeRecoverySpacing(hit.position, catcher)) continue;
     candidates.Add(hit.position);
    }
    candidates.Sort((a,b)=>RelocationScore(b).CompareTo(RelocationScore(a)));
    foreach(var target in candidates){
     if (!NavMesh.CalculatePath(origin, target, filter, path) || path.status != NavMeshPathStatus.PathComplete) continue;
     Place(item, map, sync.CurrentSeed, item.StartIndex, target);
     // Place rebuilds only this brain and clears its timers/noise/impact queue.
     // Also discard the old catch facing, motion path and hunt-stall progress.
     AccessTools.Property(typeof(MonsterAI), "CatchVictim").SetValue(catcher, target, null);
     AccessTools.Field(typeof(MonsterAI), "huntProgressFrom").SetValue(catcher, target);
     AccessTools.Field(typeof(MonsterAI), "huntStalledSeconds").SetValue(catcher, 0f);
     item.Agent.ResetPath();
     item.Agent.velocity = Vector3.zero;
     AccessTools.Property(typeof(MonsterAI), "MoveSpeed").SetValue(catcher, 0f, null);
     AccessTools.Property(typeof(MonsterAI), "State").SetValue(catcher, MonsterState.Patrol, null);
     item.RelocatedCatchCount = catcher.CatchCount;
     if (item.StartIndex < starts.Count) starts[item.StartIndex] = target;
     relocations++;
     lastRelocatedId = catcher.Object.Id.ToString();
     lastRelocatedPosition = target;lastRelocationDistance=Mathf.Sqrt(NearestPlayerSquared(target));
     relocationError = "";
     return true;
    }
    relocationError = "No connected patrol point meets 24m player / 18m monster clearance.";
   } catch (Exception e) {
    relocationError = e.GetBaseException().Message;
    Debug.LogError("TIKMNG_CATCH_RELOCATION: " + relocationError);
   }
   return false;
  }
  float lastRelocationDistance;
  float NearestPlayerSquared(Vector3 point){float distance=float.PositiveInfinity;foreach(var player in players)distance=Mathf.Min(distance,FlatDistanceSquared(player,point));return distance;}
  float RelocationScore(Vector3 point){float distance=Mathf.Sqrt(NearestPlayerSquared(point));return distance>=100?1000-Mathf.Abs(distance-100):distance;}
  static float FlatDistanceSquared(Vector3 a, Vector3 b) { float x = a.x - b.x, z = a.z - b.z; return x * x + z * z; }
  void InitializeBrain(MonsterAI ai, StoreMap map, int seed, int slot, Vector3 start) {
   bool keepOut = (bool)KeepOutField.GetValue(spawner);
   ai.Initialize(Patrol(map.PatrolArea, slot), keepOut ? map.SafeZone : default(Rect), keepOut ? map.SafeZoneNavArea : 0, start, unchecked(seed + slot * 7919));
  }
  void Place(Slot item, StoreMap map, int seed, int slot, Vector3 start) {
   var ai = item.Ai;
   if (!Valid(ai) || item.Agent == null) throw new InvalidOperationException("Native monster agent is not ready.");
   item.PendingAction = 0; item.ActionRush = false; item.HeardAction = 0;
   InitializeBrain(ai, map, seed, slot, start);
   // Native SetShift rebuilds brain speeds, including Hunt, from this value.
   // Apply once from the night's base, so continuous WINs cannot compound it.
   ai.SetShift(director.CurrentShift, unchecked(seed + slot * 7919), director.CurrentNight.MonsterSpeedMultiplier * MovementSpeedMultiplier);
   // Reset holds/queued sounds at round placement or after a completed catch;
   // never interrupt the native caught presentation while it is playing.
   foreach (string name in ResetTimers) AccessTools.Property(typeof(MonsterAI), name).SetValue(ai, TickTimer.None, null);
   AccessTools.Property(typeof(MonsterAI), "ImpactPending").SetValue(ai, (NetworkBool)false, null);
   foreach (string name in ResetLists) ((IList)AccessTools.Field(typeof(MonsterAI), name).GetValue(ai)).Clear();
   AccessTools.Field(typeof(MonsterAI), "pendingLine").SetValue(ai, null);
   if (!item.Agent.Warp(start)) throw new InvalidOperationException("Native agent could not reach its safe start.");
   ai.transform.position = start;
   item.Start = start;
   KeepPatrolling(BrainField.GetValue(ai) as MonsterBrain);
   ai.SetPaused(qaPaused);
  }
  internal static void KeepPatrolling(MonsterBrain brain) {
   if (brain == null) return;
   // Only change the sleep policy. Hearing, hunt's last-heard destination,
   // contact catches, search timing and native waypoint pauses stay intact.
   QuietField.SetValue(brain, 0f);
   if (brain.State == MonsterState.Dormant || brain.State == MonsterState.Return) StartPatrol.Invoke(brain, null);
  }
  internal void BeforeMonster(MonsterAI ai) {
   if (!Valid(ai)) return;
   var slot = slots.Find(delegate(Slot item) { return item.Ai == ai; });
   if (slot == null) return;
   bool pause = qaPaused || MarketPlugin.CampaignFinished || !roundActive || !slot.Placed || director == null || director.Phase != MatchPhase.ShiftActive;
   var health = MarketPlugin.Instance == null ? null : MarketPlugin.Instance.Health;
   // The catcher must finish its native Tag/CatchHold animation. Temporarily
   // gate only the other monsters to prevent overlapping contact sequences.
   pause = pause || (health != null && health.Catching && ai != health.CurrentCatcher);
   ai.SetPaused(pause);
   if (!pause) KeepPatrolling(BrainField.GetValue(ai) as MonsterBrain);
  }
  internal void ResetRound(ShiftDirector owner) {
   if (owner == null || owner != director || !owner.HasStateAuthority) return;
   ClearPopulation();
   nextReconcile = 0;
  }
  void Despawn(MonsterAI ai) {
   if (!Valid(ai)) return;
   ai.SetPaused(true);
   ai.Runner.Despawn(ai.Object);
   despawned++;
  }
  void ClearPopulation() {
   var primary = spawner == null ? null : spawner.Monster;
   foreach (var item in slots) {
    if (!Valid(item.Ai)) continue;
    if (item.Ai == primary) item.Ai.SetPaused(true);
    else Despawn(item.Ai);
   }
   slots.Clear();
   starts.Clear();
   roundActive = false;
   build = -1;
  }
  void Release() {
   ClearPopulation();
   if (rifleSuppressed && spawner != null) RiflePrefabField.SetValue(spawner, savedRiflePrefab);
   spawner = null;
   director = null;
   rifleSuppressed = false;
   savedRiflePrefab = null;
   nextReconcile = 0;
  }
  void OnDestroy() {
   try { Release(); }
   finally {
    if (harmony != null) harmony.UnpatchSelf();
    if (Instance == this) Instance = null;
   }
  }
 }
 // Explicit PatchAll(type), separate from MarketPatches and its owner ID.
 internal static class MarketMonsterDirectorPatches {
  static readonly FieldInfo Contacts=AccessTools.Field(typeof(MonsterAI),"livingPlayers");
  static readonly FieldInfo HealthIndex=AccessTools.Field(typeof(MonsterAI),"healthByIndex");
  [HarmonyPatch(typeof(MonsterAI),"CollectPlayers"),HarmonyPostfix]
  static void ValidContactOnly(MonsterAI __instance){
   var owner=MarketPlugin.Instance;
   if(owner==null||owner.Health==null||!owner.Health.RejectNativeContact(__instance))return;
   // This mod is an offline solo session. Filtering before brain.Tick avoids
   // its unconditional CatchCount/audio/Tag block after a rejected Kill.
   var contacts=Contacts.GetValue(__instance) as IList;if(contacts!=null)contacts.Clear();
   var health=HealthIndex.GetValue(__instance) as IDictionary;if(health!=null)health.Clear();
  }
  [HarmonyPatch(typeof(MonsterSpawner), "FixedUpdateNetwork"), HarmonyPrefix]
  static void BeforeSpawn(MonsterSpawner __instance) { var d = MarketMonsterDirector.Instance; if (d != null) d.BeforeSpawner(__instance); }
  [HarmonyPatch(typeof(MonsterSpawner), "FixedUpdateNetwork"), HarmonyPostfix]
  static void AfterSpawn(MonsterSpawner __instance) { var d = MarketMonsterDirector.Instance; if (d != null) d.AfterSpawner(__instance); }
  [HarmonyPatch(typeof(MonsterAI), "FixedUpdateNetwork"), HarmonyPrefix]
  static void BeforeSimulation(MonsterAI __instance) { var d = MarketMonsterDirector.Instance; if (d != null) d.BeforeMonster(__instance); }
  [HarmonyPatch(typeof(MonsterAI), "CollectNoise"), HarmonyPostfix]
  static void AfterHearing(MonsterAI __instance) { var d = MarketMonsterDirector.Instance; if (d != null) d.AfterCollectNoise(__instance); }
  [HarmonyPatch(typeof(MonsterBrain), "SpeedFor"), HarmonyPostfix]
  static void AfterDecisionSpeed(MonsterBrain __instance, MonsterState state, ref float __result) { var d = MarketMonsterDirector.Instance; if (d != null) d.AfterSpeedFor(__instance, state, ref __result); }
  [HarmonyPatch(typeof(ShiftDirector), "BeginShift"), HarmonyPostfix]
  static void BeginRound(ShiftDirector __instance) { var d = MarketMonsterDirector.Instance; if (d != null) d.ResetRound(__instance); }
  [HarmonyPatch(typeof(ShiftDirector), "ResetRun"), HarmonyPrefix]
  static void EndRound(ShiftDirector __instance) { var d = MarketMonsterDirector.Instance; if (d != null) d.ResetRound(__instance); }
 }
}
