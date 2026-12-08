using System;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using HarmonyLib;
using UnityEngine;
using UnityEngine.InputSystem;
using LastCall.Player;
using LastCall.Store;
using LastCall.Shift;
namespace TikMnG.Market {
 internal sealed class MarketSurvival : MonoBehaviour {
  internal readonly SurvivalRound Round=new SurvivalRound();
  internal readonly SurvivalClock Clock=new SurvivalClock();
  MarketWinStore progress;MarketSurvivalHud hud;MarketExitGuide guide;MarketDoor door;MarketExitGate ownedGate;MarketCampaignVictory victory;
  MarketDeathPresentation death;bool pauseAfterFailure;double failureBegan;MarketStageTransition stageTransition;int failedFromStage;
  bool wasJammed;byte wasState;Vector3 outward,previous;bool havePrevious,needsBegin;
  readonly TimerKeyLatch timerKey=new TimerKeyLatch();internal int TimerKeyPresses;
  [DllImport("user32.dll")]static extern short GetAsyncKeyState(int key);
  [DllImport("user32.dll")]static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")]static extern uint GetWindowThreadProcessId(IntPtr window,out uint process);
  static readonly uint ProcessId=(uint)System.Diagnostics.Process.GetCurrentProcess().Id;
  MatchPhase lastPhase;bool sawPhase;double lastClock,victoryUntil;string error="";
  string recordedFailure="";double nextFailureSave;
  internal Vector3 Centre,IdealCentre;
  internal int RoundsStarted,AutomaticRestarts;
  internal long Wins {get{return progress==null?0:Staged?progress.CampaignWins:progress.Wins;}}
  internal bool Staged {get{return MarketPlugin.Instance.Settings.stagedDifficulty;}}
  internal int Stage {get{return progress==null?1:progress.Stage;}}
  internal bool CampaignFinished {get{return Staged&&progress!=null&&progress.CampaignComplete;}}
  internal int CreatureCount {get{return Staged?MarketDifficulty.Creatures(Stage):5;}}
  internal int Duration {get{return Staged?MarketDifficulty.Seconds(Stage):MarketPlugin.Instance.Settings.escapeSeconds;}}
  internal object CampaignDiagnostics {get{return new{enabled=Staged,stage=Stage,total=MarketDifficulty.Stages,creatures=CreatureCount,seconds=Duration,complete=CampaignFinished};}}
  internal MarketDoor ExitDoor {get{return door;}}
  internal Vector3 ExitOutward {get{return outward;}}
  internal string Error {get{return error;}}
  internal bool DeathActive {get{return death!=null&&death.Active;}}
  internal object DeathDiagnostics {get{return death==null?null:death.Diagnostics;}}
  internal void Initialize(string dataRoot){progress=new MarketWinStore(Path.Combine(dataRoot,"survival-wins-v1.json"));hud=gameObject.AddComponent<MarketSurvivalHud>();guide=gameObject.AddComponent<MarketExitGuide>();death=gameObject.AddComponent<MarketDeathPresentation>();death.Initialize();victory=gameObject.AddComponent<MarketCampaignVictory>();victory.Initialize(RestartCampaign);stageTransition=gameObject.AddComponent<MarketStageTransition>();stageTransition.Initialize();lastClock=Time.realtimeSinceStartupAsDouble;}
  internal object TransitionDiagnostics {get{return stageTransition==null?null:stageTransition.Diagnostics;}}
  internal bool GuideVisible {get{return guide!=null&&guide.Visible;}}
  internal object ExitLighting {get{return ownedGate==null?null:new{open=ownedGate.IsOpen,level=ownedGate.LightLevel,intensity=ownedGate.InteriorIntensity};}}
  internal void ToggleTimer(){if(Round.Phase!="surviving")return;Clock.Toggle();lastClock=Time.realtimeSinceStartupAsDouble;}
  internal void ApplyEscapeSettings(double seconds){Round.SetDuration(Staged?Duration:seconds);havePrevious=false;lastClock=Time.realtimeSinceStartupAsDouble;UpdateDoor();MarketPlugin.Instance.RestartPatrol(MarketPlugin.Director());}
  internal void RestartCampaign(){
   if(!CampaignFinished)return;
   var d=MarketPlugin.Director();var p=MarketPlugin.LocalPlayer();Vector3 centre,ideal;
   if(d==null||p==null||!MarketRoundSpawn.TryCentre(d,p,out centre,out ideal))throw new InvalidOperationException("Yeni etap için merkez hazırlanıyor.");
   progress.RestartCampaign();victory.Render(false,Wins);stageTransition.Clear();AutomaticRestarts++;Begin(d,p,centre,ideal);MarketPlugin.Instance.Announce("good_luck");
  }
  void Update(){
   if(progress==null)return;
   double now=Time.realtimeSinceStartupAsDouble,delta=Math.Max(0,now-lastClock);lastClock=now;
   var director=MarketPlugin.Director();var player=MarketPlugin.LocalPlayer();
   if(director==null){hud.Render(false,Round.Remaining,Wins,Round.Phase,"");guide.Render(false,Vector3.zero,false);return;}
   bool entered=(!sawPhase||lastPhase!=MatchPhase.ShiftActive)&&director.Phase==MatchPhase.ShiftActive;
   if(entered)needsBegin=true;
   if(needsBegin&&director.Phase==MatchPhase.ShiftActive){
    Vector3 centre,ideal;
    var readyHealth=player==null?null:player.GetComponent<PlayerHealth>();
    if(readyHealth!=null&&!readyHealth.IsDead&&MarketRoundSpawn.TryCentre(director,player,out centre,out ideal)){Begin(director,player,centre,ideal);needsBegin=false;delta=0;}
    else error="Merkezdeki açık alan hazırlanıyor";
   }
   if(director.Phase==MatchPhase.Lobby&&(!sawPhase||lastPhase!=MatchPhase.Lobby)){ReleaseDoor();if(death==null||!death.Active)Round.Reset(Duration);error="";havePrevious=false;needsBegin=false;victoryUntil=0;}
   lastPhase=director.Phase;sawPhase=true;
   bool final=CampaignFinished&&!MarketPlugin.EntranceActive;
   victory.Render(final,Wins);
   if(final){if(Clock.Running)Clock.Toggle();hud.Render(false,0,Wins,"won","");guide.Render(false,Vector3.zero,false);return;}
   var health=player==null?null:player.GetComponent<PlayerHealth>();
   bool alive=health!=null&&!health.IsDead;
   uint foreground;GetWindowThreadProcessId(GetForegroundWindow(),out foreground);short native=GetAsyncKeyState(80);
   bool pressed=timerKey.Press(Keyboard.current!=null&&Keyboard.current.pKey.wasPressedThisFrame,(native&1)!=0,(native&0x8000)!=0,now);
   if(foreground==ProcessId&&pressed&&!MarketPlugin.PanelOpen&&!LastCall.Core.GameMenuState.IsOpen&&alive&&Round.Phase=="surviving"&&(death==null||!death.Active)){TimerKeyPresses++;ToggleTimer();}
   if(Round.Phase=="surviving"||Round.Phase=="exit_open"){
    // A native catch wins the race against a simultaneous deadline or exit.
    Round.Advance(Clock.Elapsed(delta),health!=null&&(bool)health.IsDead);
    if(director.Phase==MatchPhase.RunFail||director.Phase==MatchPhase.Results)Round.Advance(0,true);
    if(door==null&&player!=null)SelectDoor(director,player);
    UpdateDoor();
    if(player!=null&&havePrevious&&alive&&Round.Phase=="exit_open"&&door!=null&&Crossed(previous,player.transform.position))TryWin(director,health);
   }
   if(Round.Phase=="failed"&&death!=null&&death.Begin(Round.Id,now)){pauseAfterFailure=true;failureBegan=now;stageTransition.Clear();MarketPlugin.Instance.ActionRoundEnded();if(Clock.Running)Clock.Toggle();}
   if(Round.Phase=="failed"&&recordedFailure!=Round.Id&&now>=nextFailureSave){
    try{int previousStage=Stage;if(progress.Penalize(Round.Id,Staged))failedFromStage=previousStage;recordedFailure=Round.Id;error="";}
    catch(Exception e){nextFailureSave=now+2;error="Ölüm sonrası WIN kaydedilemedi: "+e.GetBaseException().Message;Debug.LogError(error);}
   }
   if(death!=null&&death.Active){
    var view=player==null?null:player.GetComponent<PlayerView>();
    if(recordedFailure==Round.Id&&death.TryRequestRestart(now,director.RunOver,view!=null&&view.InCaughtSequence)){
     // ResetRun(false) calls RespawnPlayers/Revive and reseeds natively.
     // Existing MarketStartPolicy requests start once the lobby is ready.
     try{director.RequestNewRun(false);AutomaticRestarts++;}
     catch(Exception e){error="Ölüm sonrası yeni tur başlatılamadı: "+e.GetBaseException().Message;Debug.LogError(error);}
    }
    death.NoteWaiting(now-failureBegan);
   }
   if(player!=null){previous=player.transform.position;havePrevious=true;}
   string hint=error.Length>0?error:progress.Error??(now<victoryUntil?"+1 WIN · Yeni tur":Round.Phase=="idle"?(director.Phase==MatchPhase.Briefing?"Tur hazırlanıyor":"Turu başlat: B"):Round.Phase=="exit_open"?"Kapıdan geç":Round.Phase=="won"||Round.Phase=="failed"?"Yeni tur: B":"10 dakika yakalanmadan dayan");
   if(Round.Phase=="surviving")hint=Clock.Running?"P · Süreyi durdur":"P · Süreyi başlat / devam et";
   hud.Render(!MarketPlugin.EntranceActive&&(death==null||!death.Active),Round.Remaining,Wins,Round.Phase,hint,MarketPlugin.Instance.Settings.winGoal,Round.Limit,Staged?Stage:0,CreatureCount);
   bool showExit=(death==null||!death.Active)&&door!=null&&((Round.Phase=="surviving"&&Round.Remaining<=30)||Round.Phase=="exit_open");
   guide.Render(showExit,door==null?Vector3.zero:door.Centre,Round.Phase=="exit_open");
  }
  void Begin(ShiftDirector director,PlayerMotor player,Vector3 centre,Vector3 ideal){
   MarketRearView.ResetRound();
   if(MarketPlugin.Instance.Jump!=null)MarketPlugin.Instance.Jump.ResetRound();
   MarketRoundSpawn.Place(player,centre);Centre=centre;IdealCentre=ideal;RoundsStarted++;
   if(MarketPlugin.Instance.Health!=null)MarketPlugin.Instance.Health.BeginRound();
   ReleaseDoor();Round.Begin(Guid.NewGuid().ToString("N"),Duration);Clock.Begin();error="";havePrevious=false;SelectDoor(director,player);
   MarketPlugin.Instance.RestartPatrol(director);
   if(pauseAfterFailure){pauseAfterFailure=false;death.Reveal(Time.realtimeSinceStartupAsDouble,player.GetComponent<PlayerHealth>());if(Staged){if(failedFromStage!=Stage)stageTransition.Show(failedFromStage,Stage);MarketPlugin.Instance.Announce("stage_retry");}}
   MarketPlugin.Instance.ActionRoundBegan();
  }
  void SelectDoor(ShiftDirector director,PlayerMotor player){
   if(player==null||door!=null)return;
   var point=director.ExitPoint;
   door=MarketDoor.Live.Where(x=>x!=null&&x.GetComponent<MarketExitGate>()==null&&x.gameObject.scene==player.gameObject.scene&&x.Hinges!=null&&x.Hinges.Count>0).OrderBy(x=>(x.Centre-point).sqrMagnitude).FirstOrDefault();
   if(door==null){
    // Anchor to the map's fixed spawn, never the player's current look/position.
    // Looking around or moving during the lobby must not relocate the exit.
    var sync=director.GetComponent<LastCall.Net.StoreSeedSync>();
    var spawns=sync==null||sync.ActiveMap==null?null:sync.ActiveMap.SpawnPointsOf(SpawnPointType.Player);
    if(spawns==null||spawns.Count==0){error="Çıkış için başlangıç noktası hazırlanıyor";return;}
    var spawn=spawns[0].transform;
    Vector3 away=-spawn.forward;away.y=0;away.Normalize();
    Vector3 position=spawn.position+away*6;RaycastHit floor;
    if(Physics.Raycast(position+Vector3.up*2,Vector3.down,out floor,5)&&floor.normal.y>.7f)position.y=floor.point.y;
    else position.y=spawn.position.y;
    ownedGate=MarketExitGate.Create(position,away,player.gameObject.scene);door=ownedGate.Door;
   }
   wasJammed=door.Jammed;wasState=door.State;
   Vector3 normal=door.Normal;normal.y=0;normal.Normalize();
   float direction=Vector3.Dot(point-door.Centre,normal);
   if(Mathf.Abs(direction)<.1f)direction=-Vector3.Dot(player.transform.position-door.Centre,normal);
   outward=ownedGate!=null?ownedGate.transform.forward:normal*(direction>=0?1:-1);error="";UpdateDoor();
  }
  internal byte DoorState(MarketDoor candidate,byte requested){
   if(candidate!=door)return requested;
   if(Round.Phase=="surviving")return 0;
   if(Round.Phase=="exit_open"||Round.Phase=="won")return (byte)(Vector3.Dot(outward,door.Normal)>0?1:2);
   return requested;
  }
  void UpdateDoor(){
   if(door==null)return;
   bool locked=Round.Phase=="surviving";
   if(door.Jammed!=locked)door.SetJammed(locked);
   if(ownedGate!=null)ownedGate.SetOpen(Round.Phase=="exit_open"||Round.Phase=="won");
   if(locked||Round.Phase=="exit_open"||Round.Phase=="won")door.SetState(DoorState(door,door.State));
  }
  bool Crossed(Vector3 from,Vector3 to){
   Vector3 centre=door.Centre;float before=Vector3.Dot(from-centre,outward),after=Vector3.Dot(to-centre,outward);
   if(before>0||after<=0)return false;
   Vector3 at=Vector3.Lerp(from,to,-before/(after-before));
   float lateral=Vector3.Dot(at-centre,Vector3.Cross(Vector3.up,outward));
   return SurvivalRound.CrossedExit(before,after,lateral,at.y-centre.y,door.Width,door.Height);
  }
  void TryWin(ShiftDirector director,PlayerHealth health){
   try{
    if(health==null||health.IsDead||Round.Phase!="exit_open")return;
    var player=MarketPlugin.LocalPlayer();Vector3 centre,ideal;
    if(!MarketRoundSpawn.TryCentre(director,player,out centre,out ideal)){error="Yeni tur için merkez hazırlanıyor";return;}
    int previousStage=Stage;progress.Award(Round.Id,Staged);
    if(!Round.CompleteExit(!health.IsDead,true))return;
    if(CampaignFinished){stageTransition.Clear();if(Clock.Running)Clock.Toggle();MarketPlugin.Instance.ActionRoundEnded();MarketPlugin.Instance.CloseForCatch();MarketPlugin.Instance.RestartPatrol(director);MarketPlugin.Instance.Announce("campaign_win");return;}
    // A successful exit immediately starts the next mod round on the same
    // loaded market. No native death camera, results delay, lobby or night
    // progression interrupts the stream. Real failure still uses native Kill.
    AutomaticRestarts++;Begin(director,player,centre,ideal);
    if(Staged&&previousStage!=Stage)stageTransition.Show(previousStage,Stage);
    MarketPlugin.Instance.Announce(Staged?(Stage==10?"stage_final":"stage_next"):"escape_win");
    victoryUntil=Time.realtimeSinceStartupAsDouble+2.2;
   }catch(Exception e){error="WIN kaydedilemedi: "+e.GetBaseException().Message;Debug.LogError(error);}
  }
  internal bool ShiftStage(string actionId,int delta){
   if(!Staged)throw new InvalidOperationException("Etap eylemi için Standart 10 Etap açık olmalı.");
   var d=MarketPlugin.Director();var p=MarketPlugin.LocalPlayer();
   var h=p==null?null:p.GetComponent<PlayerHealth>();
   if(d==null||p==null||h==null||h.IsDead||MarketPlugin.Instance.Health.Catching||DeathActive||CampaignFinished||(Round.Phase!="surviving"&&Round.Phase!="exit_open"))throw new InvalidOperationException("Etap değişimi için canlı turu bekleyin.");
   Vector3 centre,ideal;if(!MarketRoundSpawn.TryCentre(d,p,out centre,out ideal))throw new InvalidOperationException("Yeni etap için merkez hazırlanıyor.");
   int old=Stage;if(!progress.ChangeStage(actionId,delta))return false;
   AutomaticRestarts++;Begin(d,p,centre,ideal);stageTransition.Show(old,Stage);
   MarketPlugin.Instance.Announce(delta>0?(Stage==10?"stage_final":"stage_next"):"stage_retry");return true;
  }
  internal void FastForward(double seconds){Round.Advance(seconds,false);UpdateDoor();}
  void ReleaseDoor(){if(ownedGate!=null){var oldRoot=ownedGate.gameObject;ownedGate=null;door=null;Destroy(oldRoot);return;}if(door==null)return;var old=door;door=null;old.SetJammed(wasJammed);old.SetState(wasState);}
  void OnDestroy(){ReleaseDoor();}
 }
}
