using System;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using N=TikMnG.Ant.NativeRuntime;
using A=TikMnG.Ant.NativeRuntime.Arg;
namespace TikMnG.Ant {
 public sealed class AntLevelShortcut {
  bool shrinkHeld,growHeld;
  public int Step(bool allowed,bool shrink,bool grow,float now,int level){
   bool shrinkPressed=shrink&&!shrinkHeld,growPressed=grow&&!growHeld;shrinkHeld=shrink;growHeld=grow;
   // A held key used in a menu must be released before it can affect the game.
   if(!allowed||shrink&&grow)return level;
   int step=0;
   if(shrinkPressed)step-=AntProgression.LevelStep;
   if(growPressed)step+=AntProgression.LevelStep;
   return Math.Max(0,Math.Min(AntProgression.MaxLevel,level+step));
  }
 }
 public static class AntGame {
  [DllImport("user32.dll")]static extern short GetAsyncKeyState(int key);
  [DllImport("user32.dll")]static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")]static extern uint GetWindowThreadProcessId(IntPtr window,out uint process);
  public static string DataRoot,ControlRoot,Status="Bahçe hazırlanıyor";
  public static int Level=AntProgression.DefaultLevel;public static bool Enabled=true;
  static double intakeCredit;static int helperCursor;
  public static long Remaining {get{return AntNativeFood.LogicalRemaining;}}public static long Eaten {get{return AntNativeFood.Eaten;}}
  public static int Helpers {get{return helpers.Count;}}public static float PrisonSeconds {get{return Math.Max(0,prisonUntil-Utc);}}
  static IntPtr player,transform,motor,carry;static V3 baseScale,origin,prisonOrigin;static int lastFrame=-1;static float lastTime,ioAt,saveAt,bootAt;static bool ready,booted;
  public static bool IsReady {get{return ready;}}
  static float prisonUntil;static bool held,priorControl,priorFrozen,saveIsolated,lastMenuOpen,oldCursorVisible;static int oldCursorLock;static List<IntPtr> cage=new List<IntPtr>();
  static bool bWasDown,rightWasDown,escapeWasDown,shrinkWasDown,growWasDown;static float lastBPress=-10;static bool focused,controlAllowed;
  static readonly AntLevelShortcut levelShortcut=new AntLevelShortcut();
  static readonly AntPressLatch menuKey=new AntPressLatch();
  static readonly AntPressLatch shrinkKey=new AntPressLatch(),growKey=new AntPressLatch();
  public static void MenuBEvent(bool down){if(menuKey.Step(down)&&!AntMenu.IsEditing)ToggleMenuInput();}
  public static void LevelKeyEvent(int key,bool down){
   var latch=key==1?shrinkKey:growKey;bool pressed=latch.Step(down);
   if(down&&!pressed)return;
   bool allowed=ready&&focused&&controlAllowed&&!AntMenu.IsOpen&&!AntMenu.IsEditing&&!AntShell.SettingsOpen;
   int next=levelShortcut.Step(allowed,shrinkKey.IsHeld,growKey.IsHeld,U.Time,Level);
   if(next!=Level){Level=next;ApplyLevel();}
  }
  static bool Pressed(IntPtr keyboard,string key){if(keyboard==IntPtr.Zero)return false;var control=N.Call(keyboard,key);return control!=IntPtr.Zero&&N.Bool(N.Call(control,"get_wasPressedThisFrame"));}
  public static void ToggleMenuInput(){float now=U.Time;if(now-lastBPress<=.18f)return;lastBPress=now;AntMenu.Toggle();N.Log("B menu="+AntMenu.IsOpen);}
  public static bool VacuumSelected {get{var bar=N.Static(Cl("Player","AntHotbar"),"get_Instance");return bar!=IntPtr.Zero&&N.Int(N.Call(bar,"get_Current"))==1;}} public static bool IsCollecting {get{
   if(!ready||!focused||!controlAllowed||AntMenu.IsOpen||PrisonSeconds>0||AntDigestion.Free==0)return false;
   var input=N.Call(player,"get_Input");if(input==IntPtr.Zero||N.Bool(N.Call(input,"get_Blocked")))return false;
   var hotbar=N.Static(Cl("Player","AntHotbar"),"get_Instance");int slot=hotbar==IntPtr.Zero?0:N.Int(N.Call(hotbar,"get_Current"));
   if(slot>=0&&slot<=1&&(GetAsyncKeyState(1)&0x8000)!=0)return true; return AntInteractionRules.CanCollect(ready,focused,controlAllowed,AntMenu.IsOpen,false,slot,N.Bool(N.Call(input,"get_PickupHeld")),N.Bool(N.Call(input,"get_BiteHeld")),N.Bool(N.Call(input,"get_VacuumHeld")),AntDigestion.Free);
  }}
  static readonly HashSet<string> receipts=new HashSet<string>();static readonly List<Helper> helpers=new List<Helper>();
  static readonly DateTime Epoch=DateTime.UtcNow;
  static float Utc {get{return (float)(DateTime.UtcNow-Epoch).TotalSeconds;}}
  static string currentAvatar,currentSource,currentGift,lastEventSource;static int currentTriggerCount;static string currentSenderHandle;static long currentIssuedAtMs;static int? currentHelperLevel;
  public sealed class Command {public string Id{get;set;}public string Action{get;set;}public int Amount{get;set;}public int? Level{get;set;}public string Sender{get;set;}public string Text{get;set;}public string Avatar{get;set;}public string Source{get;set;}public string SenderHandle{get;set;}public long IssuedAtMs{get;set;}public string GiftName{get;set;}public int TriggerCount{get;set;}}
  public sealed class SavedHelper {public string Sender{get;set;}public string Avatar{get;set;}public float Seconds{get;set;}public int Level{get;set;}public bool Big{get;set;}}
  public sealed class Snapshot {public int Schema{get;set;}public int Level{get;set;}public string Field{get;set;}public string[] Receipts{get;set;}public float Prison{get;set;}public List<SavedHelper> Helpers{get;set;}public long Stored{get;set;}public long DumpRemaining{get;set;}public long Pooped{get;set;}}
  sealed class Helper {public IntPtr Root;public AntHelperVisual Visual;public V3 Position,Target,Direction;public float Ends,NextEat,NextTarget,SpawnDistance,FallSpeed,Travelled,NoTargetSeconds;public double EatCredit;public long Collected;public int Level,TargetSlot=-1,IntakeCursor;public bool Big,Moving;public string Sender,Avatar,Handle;public AntNativeFood.HelperTargetSearch Search;}
  public sealed class HelperView {public V3 Position;public string Sender,Avatar;public float Height;}
  public static IEnumerable<HelperView> HelperViews(){return helpers.Select(h=>new HelperView{Position=h.Position,Sender=h.Sender,Avatar=h.Avatar,Height=Math.Max(.22f,baseScale.Y*AntProgression.HelperScaleFor(h.Level,h.Big)*.23f)});}
  static IntPtr Cl(string ns,string name){return N.Class("Assembly-CSharp.dll","SfANT.Gameplay."+ns,name);}
  public static void Initialize(string root){
   DataRoot=Environment.GetEnvironmentVariable("ANT_USER_DATA");if(string.IsNullOrWhiteSpace(DataRoot))DataRoot=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData),"TikMnG","AntGarden","v1");
   ControlRoot=Environment.GetEnvironmentVariable("ANT_CONTROL_ROOT");if(string.IsNullOrWhiteSpace(ControlRoot))ControlRoot=Path.Combine(root,"control");Directory.CreateDirectory(DataRoot);Directory.CreateDirectory(Path.Combine(ControlRoot,"inbox"));Directory.CreateDirectory(Path.Combine(ControlRoot,"outbox"));
   AntVacuumEffects.LoadVolume();AntWin.Initialize(DataRoot);
   Snapshot prior=null;
   var file=Path.Combine(DataRoot,"world-v1.json");if(File.Exists(file))try{prior=JsonSerializer.Deserialize<Snapshot>(File.ReadAllText(file));if(prior==null||(prior.Schema!=1&&prior.Schema!=2))throw new Exception("Kayıt sürümü");}
   catch(Exception e){prior=null;File.Copy(file,file+".invalid-"+DateTime.UtcNow.Ticks,true);N.Log("Safe fresh garden fallback: "+e.Message);}
   try{StartFreshSession(prior);}catch(Exception e){if(prior==null)throw;N.Log("Safe fresh garden fallback: "+e.Message);StartFreshSession(null);}
  }
  static void StartFreshSession(Snapshot prior){Level=AntProgression.DefaultLevel;Enabled=true;AntNativeFood.PrepareFreshSession();if(prior!=null)AntNativeFood.RestoreWaitingForFreshSession(prior.Field);AntDigestion.Reset();prisonUntil=0;receipts.Clear();if(prior!=null&&prior.Receipts!=null)foreach(var id in prior.Receipts)if(!string.IsNullOrEmpty(id)&&id.Length<=200&&receipts.Count<50000)receipts.Add(id);}
  public static void PlayerUpdate(IntPtr ant){
   if(player==IntPtr.Zero){player=ant;transform=U.Transform(ant);baseScale=U.Scale(transform);origin=U.Position(transform);motor=N.Call(ant,"get_Motor");carry=N.Invoke(N.Exact(U.Core("GameObject"),"GetComponent","System.Type"),U.GameObject(ant),A.Ref(N.TypeObject(Cl("Player","AntCarry"))));
    N.Static(Cl("Regions","Region"),"OpenEveryRegion");for(int unlock=1;unlock<=4;unlock++)N.Static(Cl("Abilities","GameUnlocks"),"Grant",A.I(unlock));AntFruitField.Initialize(origin,Math.Max(.01f,baseScale.X));
    AntGardenBounds.Initialize(origin);AntAtmosphere.Apply();AntNativeFood.BindField(origin);
    float startZ=AntFruitVolume.StartZ,startY=U.Ground(0,startZ,origin.Y)+.6f;
    origin=new V3(0,startY,startZ);
    byte[] facing=new byte[16];Buffer.BlockCopy(new float[]{0,0,0,1},0,facing,0,16);
    N.Invoke(N.Exact(Cl("Player","AntController"),"Teleport","UnityEngine.Vector3","UnityEngine.Quaternion"),player,A.Bytes(origin.Bytes()),A.Bytes(facing));
    AntHelperVisual.Prewarm(player);ready=true;ApplyLevel();AntAbilities.Apply(player);AntMovement.Apply(player);AntBelly.Bind(player);AntVacuumEffects.BindVolume();N.Log("ANT_GARDEN_READY at "+origin.X+","+origin.Y+","+origin.Z);Status="B · Yayın ve eylemler";
   }
  }
  static void StartNative(){
   if(booted||AntShell.SettingsOpen)return;var menu=U.Find(Cl("UI","MainMenuUI"));if(menu==IntPtr.Zero)return;
   AntLocalization.Apply();
   if(!saveIsolated){var save=Cl("Saving","SaveSystem");var old=N.StaticRef(save,"background");if(old!=IntPtr.Zero)N.Call(old,"Flush");var folder=Path.Combine(DataRoot,"native-saves");Directory.CreateDirectory(folder);var local=N.Construct(Cl("Saving","FileSaveStorage"),A.String(folder));var background=N.Construct(Cl("Saving","BackgroundSaveStorage"),A.Ref(local));N.SetStaticRef(save,"storage",background);N.SetStaticRef(save,"background",background);saveIsolated=true;N.Log("Native saves isolated to mod data");}
   string scene=N.ReadText(N.RefField(menu,"pileSceneName"));if(string.IsNullOrWhiteSpace(scene))scene=N.ReadText(N.RefField(menu,"gameSceneName"));if(string.IsNullOrWhiteSpace(scene))throw new Exception("Bahçe sahnesi bulunamadı");
   if(!N.Bool(N.Static(Cl("Saving","SaveSystem"),"PrepareNewGame",A.String(scene),A.I(0))))throw new Exception("Mod bahçesi hazırlığı kabul edilmedi");
   bool loaded=N.Bool(N.Static(Cl("SceneFlow","SceneTransition"),"Load",A.String(scene)));if(!loaded)N.Static(N.Class("UnityEngine.CoreModule.dll","UnityEngine.SceneManagement","SceneManager"),"LoadScene",A.String(scene));booted=true;N.Log("Native garden transition: "+scene+" transition="+loaded);
  }
  public static void Tick(){
   int f=U.Frame;if(f==lastFrame)return;lastFrame=f;float now=U.Time,dt=Math.Min(.1f,Math.Max(0,now-lastTime));lastTime=now;AntShell.Tick();
   if(!ready){if(now>bootAt){bootAt=now+1;StartNative();}return;}
   if(!N.Bool(N.Static(U.Core("Object"),"op_Implicit",A.Ref(player))))return;AntAbilities.Tick(player);AntMovement.Tick(player);AntWindow.Tick();AntBelly.Tick();
   uint focusedProcess;GetWindowThreadProcessId(GetForegroundWindow(),out focusedProcess);bool gameFocused=focusedProcess==(uint)System.Diagnostics.Process.GetCurrentProcess().Id;focused=gameFocused;
   var keyboard=gameFocused?N.Static(N.Class("Unity.InputSystem.dll","UnityEngine.InputSystem","Keyboard"),"get_current"):IntPtr.Zero;
   bool bDown=gameFocused&&(GetAsyncKeyState(66)&0x8000)!=0,bPressed=bDown&&!bWasDown||Pressed(keyboard,"get_bKey");if(!bDown&&bWasDown)MenuBEvent(false);bWasDown=bDown;
   bool escapeDown=gameFocused&&(GetAsyncKeyState(27)&0x8000)!=0,escapePressed=escapeDown&&!escapeWasDown;escapeWasDown=escapeDown;
   if(escapePressed)AntShell.Escape();
   if(gameFocused&&!AntMenu.IsEditing&&bPressed)MenuBEvent(true);
   var cursor=U.Core("Cursor");if(AntMenu.IsOpen){if(!lastMenuOpen){oldCursorLock=AntShell.HasStarted?1:0;oldCursorVisible=oldCursorLock==0;}N.Static(cursor,"set_lockState",A.I(0));N.Static(cursor,"set_visible",A.B(true));}else if(lastMenuOpen&&!AntShell.SettingsOpen){N.Static(cursor,"set_lockState",A.I(oldCursorLock));N.Static(cursor,"set_visible",A.B(oldCursorVisible));}lastMenuOpen=AntMenu.IsOpen;
   bool control=gameFocused&&Enabled&&!AntMenu.IsOpen&&!AntShell.BlocksGameplay&&!AntNativeFood.IsPreparing;controlAllowed=control;
   if(N.Bool(N.Call(player,"get_ControlEnabled"))!=control)N.Call(player,"SetControlEnabled",A.B(control));
   bool shrinkDown=gameFocused&&(GetAsyncKeyState(49)&0x8000)!=0,growDown=gameFocused&&(GetAsyncKeyState(50)&0x8000)!=0;
   if(shrinkDown!=shrinkWasDown)LevelKeyEvent(1,shrinkDown);if(growDown!=growWasDown)LevelKeyEvent(2,growDown);
   shrinkWasDown=shrinkDown;growWasDown=growDown;
   if(!gameFocused){LevelKeyEvent(1,false);LevelKeyEvent(2,false);}
   V3 p=U.Position(transform);if(PrisonSeconds>0){if(!held)BuildCage(p);AntCageVisual.Tick(player,prisonOrigin,PrisonSeconds);var confined=AntCageVisual.ClampPosition(p);if((confined-p).Length>.001f){U.Position(transform,confined);p=confined;}}else if(held)Release();
   var viewCamera=N.Static(U.Core("Camera"),"get_main");AntNativeFood.SetView(viewCamera,viewCamera==IntPtr.Zero?p:U.Position(U.Transform(viewCamera)));AntNativeFood.Tick(p);AntVacuumEffects.Tick();
   bool rightDown=gameFocused&&(GetAsyncKeyState(2)&0x8000)!=0;bool rightPressed=rightDown&&!rightWasDown;rightWasDown=rightDown;
   if(control&&rightPressed&&AntDigestion.BeginDump()){AntDumpSound.Play();Save();}
   bool wasEmptying=AntDigestion.IsEmptying;long emptied=AntDigestion.Advance(control?dt:0);AntPoop.Tick(player,dt,emptied,wasEmptying&&!AntDigestion.IsEmptying);if(wasEmptying&&!AntDigestion.IsEmptying)Save();
   if(IsCollecting){int bite=AntProgression.PlayerBiteAmount(Level,AntDigestion.TotalEaten);intakeCredit=AntIntakeSchedule.Accrue(intakeCredit,dt,bite,AntProgression.BiteInterval(Level));int budget=Math.Min(AntDigestion.Free,Math.Min(AntProgression.MaxBitePerTick,(int)intakeCredit));if(budget>0)intakeCredit=Math.Max(0,intakeCredit-AntNativeFood.Eat(AimPoint(p),Radius*.55f,budget,true,VacuumSelected));}else intakeCredit=0;
   TickHelpers(dt,now);
   bool publish=now>=ioAt;if(publish){ioAt=now+.12f;string show=Path.Combine(ControlRoot,"open-menu.request");if(File.Exists(show)){AntMenu.SetOpen(true);File.Delete(show);}Drain();}
   AntDumpSound.Tick();AntWin.Tick(dt);if(publish)WriteState();
   if(now>=saveAt){saveAt=now+2;Save();}
  }
  static V3 AimPoint(V3 p){var cam=N.Static(U.Core("Camera"),"get_main");var forward=cam==IntPtr.Zero?new V3(0,0,1):(V3)Marshal.PtrToStructure(N.Unbox(N.Call(U.Transform(cam),"get_forward")),typeof(V3));return AntVacuumEffects.MouthPosition(p)+forward*(Math.Min(6,Radius*.55f)*.45f);} public static float Radius {get{return AntProgression.PlayerVacuumRadius(Level,AntDigestion.TotalEaten)/.55f;}}
  static void ApplyLevel(){U.Scale(transform,baseScale*AntProgression.BodyScale(Level));try{var stats=N.Call(player,"get_Stats");foreach(int kind in new[]{5,6,8,12,13,14,40}){var stat=N.Call(stats,"GetStat",A.I(kind));int max=N.Int(N.Call(stat,"get_MaxLevel"));N.Call(stats,"SetLevel",A.I(kind),A.I(Math.Min(AntProgression.NativeStatLevel(Level),max)));}}catch(Exception e){N.Log("Optional native stat sync: "+e.Message);}AntMovement.RefreshBodyScale();}
  public static void ApplyWithLevel(string action,int amount,string sender,string id,int? helperLevel){int? prior=currentHelperLevel;try{currentHelperLevel=helperLevel;Apply(action,amount,sender,id);}finally{currentHelperLevel=prior;}}
  public static void Apply(string action,int amount,string sender,string id){
   int? helperLevel=currentHelperLevel;
   if(!ready)throw new Exception("Bahçe henüz hazır değil");if(string.IsNullOrEmpty(id)||id.Length>200)throw new Exception("Eylem kimliği geçersiz");if(receipts.Contains(id)){Save();return;}if(receipts.Count>=50000)throw new Exception("Eylem kayıt sınırı dolu; bekleyen işler korundu");if(amount<0||amount>AntProgression.MaxActionAmount)throw new Exception("Miktar 0–1.000.000.000 olmalı");
   switch(action){case "add_win":case "remove_win":if(amount<1)throw new Exception("WIN miktarı en az 1 olmalı.");AntWin.ApplyAction(id,action=="add_win"?amount:-amount);break;case "plant":AntNativeFood.Add(amount);AntWaitingFruit.Add(amount,sender,currentAvatar,id);break;case "collect":AntNativeFood.Remove(amount);break;case "upgrade_tool":Level=Math.Min(AntProgression.MaxLevel,Level+amount);ApplyLevel();break;case "downgrade_tool":Level=Math.Max(0,Level-amount);ApplyLevel();break;case "viewer_join":if(!string.IsNullOrEmpty(currentSenderHandle)&&System.Text.RegularExpressions.Regex.IsMatch(currentSenderHandle,@"^[a-z0-9_.]{1,64}$")&&currentIssuedAtMs>0){long left=currentIssuedAtMs+(long)amount*1000-DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();if(left>0&&left<=(long)amount*1000&&!helpers.Any(h=>h.Handle==currentSenderHandle))SpawnHelper(left/1000f,sender,currentAvatar,currentSenderHandle);}break;case "helper_timed":case "helper_big_timed":if(amount<1||amount>3600)throw new Exception("Yardım süresi 1–3600 saniye");if(helperLevel.HasValue&&(helperLevel<0||helperLevel>AntProgression.MaxLevel))throw new Exception("Yardımcı kademesi 0–500 olmalı");SpawnHelper(amount,sender,currentAvatar,null,AntProgression.HelperLevel(helperLevel,action=="helper_big_timed"),action=="helper_big_timed");break;case "prison":if(amount<1||amount>3600)throw new Exception("Hapis süresi 1–3600 saniye");prisonUntil=Math.Max(Utc,prisonUntil)+amount;break;case "prison_release":prisonUntil=Math.Max(Utc,prisonUntil-amount);if(PrisonSeconds<=0)Release();break;default:throw new Exception("Bilinmeyen eylem: "+action);}
   receipts.Add(id);if(amount>0&&action=="plant")AntDumpSound.Enqueue(AntDumpSound.Cue.Plant);if(amount>0&&action=="collect")AntDumpSound.Enqueue(AntDumpSound.Cue.Remove);lastEventSource=currentSource;Status=(string.IsNullOrWhiteSpace(sender)?"Yayıncı":sender)+" · "+action+" · "+amount;AntOverlay.Push(sender,action,amount,currentAvatar,currentSource,currentGift,currentTriggerCount);Save();
  }
  static void Drain(){int done=0;foreach(var file in Directory.GetFiles(Path.Combine(ControlRoot,"inbox"),"*.json").OrderBy(File.GetLastWriteTimeUtc).ThenBy(x=>x,StringComparer.Ordinal).Take(128)){try{var cmd=JsonSerializer.Deserialize<Command>(File.ReadAllText(file));currentAvatar=cmd.Avatar;currentSource=cmd.Source;currentSenderHandle=cmd.SenderHandle;currentIssuedAtMs=cmd.IssuedAtMs;currentGift=cmd.GiftName;currentTriggerCount=cmd.TriggerCount;ApplyWithLevel(cmd.Action,cmd.Amount,cmd.Sender,cmd.Id,cmd.Level);File.Delete(file);if(++done>=8)break;}catch(IOException){throw;}catch(Exception e){Status=e.Message;N.Log("Pending command: "+e.Message);}finally{currentAvatar=currentSource=currentGift=currentSenderHandle=null;currentIssuedAtMs=0;currentTriggerCount=0;}}}
  static void Atomic(string path,string text){var temp=path+".tmp";File.WriteAllText(temp,text);if(File.Exists(path))File.Replace(temp,path,null);else File.Move(temp,path);}
  public static void Save(){if(!ready)return;Atomic(Path.Combine(DataRoot,"world-v1.json"),JsonSerializer.Serialize(new Snapshot{Schema=2,Level=Level,Field=AntNativeFood.Save(),Stored=AntDigestion.Stored,DumpRemaining=AntDigestion.DumpRemaining,Pooped=AntDigestion.Pooped,Receipts=receipts.ToArray(),Prison=PrisonSeconds,Helpers=helpers.Select(h=>new SavedHelper{Sender=h.Sender,Avatar=h.Avatar,Seconds=Math.Max(0,h.Ends-Utc),Level=h.Level,Big=h.Big}).ToList()}));}
  static void WriteState(){float body=U.Scale(transform).X;Atomic(Path.Combine(ControlRoot,"state.json"),JsonSerializer.Serialize(new{schema=1,frame=U.Frame,runtimeSeconds=U.Time,wins=AntWin.Progress.Wins,winTarget=AntWin.Progress.Target,winCountdown=AntWin.Progress.Countdown,winRefillPending=AntWin.Progress.RefillPending,remaining=Remaining,eaten=Eaten,level=Level,collecting=IsCollecting,playerY=U.Position(transform).Y,positionedFruitCount=AntNativeFood.PositionedCount,fruitPreparing=AntNativeFood.IsPreparing,fruitInFlight=AntNativeFood.InFlight,fallingFruit=AntNativeFood.FallingCount,nativeFoodCount=AntNativeFood.Remaining,nativeActualCount=AntNativeFood.ActualCount,nativeDrawnCount=AntNativeFood.DrawnCount,nativeLiveCount=AntNativeFood.LiveCount,capsuleReady=AntMovement.CapsuleReady,capsuleWorldRadius=AntMovement.WorldCapsuleRadius,cameraMinimumZoom=AntMovement.MinimumZoom,flightCeiling=AntFlight.FlyHeight,pendingFruitAdd=AntNativeFood.PendingAdd,waitingFruit=AntNativeFood.Waiting,excessWaitingFruit=AntNativeFood.ExcessWaiting,arrivingFruit=AntNativeFood.PendingAdd,rainUnits=AntNativeFood.RainUnits,rainModels=AntNativeFood.RainModels,lastRainOrigin=new{x=AntNativeFood.LastRainOrigin.X,y=AntNativeFood.LastRainOrigin.Y,z=AntNativeFood.LastRainOrigin.Z},vacuumActive=AntVacuumEffects.ActiveCount,vacuumStarted=AntVacuumEffects.Started,vacuumArrived=AntVacuumEffects.Arrived,portraitTextures=AntOverlay.LoadedPortraits,portraitDraws=AntOverlay.PortraitDraws,lastEventSource=lastEventSource,bodyScale=body,biteAmount=AntProgression.BiteAmount(Level),biteInterval=AntProgression.BiteInterval(Level),vacuumRadius=AntProgression.VacuumRadius(Level),helperState=helpers.Select(h=>new{username=h.Handle,kind=h.Big?"big":"normal",helperLevel=h.Level,rate=AntProgression.HelperRateFor(h.Level,h.Big),scaleRatio=U.Scale(U.Transform(h.Root)).X/Math.Max(.0001f,body),seconds=Math.Max(0,h.Ends-Utc),collected=h.Collected,position=new{x=h.Position.X,y=h.Position.Y,z=h.Position.Z},target=new{x=h.Target.X,y=h.Target.Y,z=h.Target.Z},hasTarget=h.TargetSlot>=0,targetSlot=h.TargetSlot,moving=h.Moving,travelled=h.Travelled,noTargetSeconds=h.NoTargetSeconds,targetSearchVisits=h.Search.Visited,nativeModel=h.Visual.NativeModel}).ToArray(),belly=AntDigestion.Stored,eatenByPlayer=AntDigestion.TotalEaten,fatGrowth=AntProgression.FatGrowth(AntDigestion.TotalEaten),bellyBound=AntBelly.Bound,bellyVisualScale=AntBelly.AppliedScale,maximized=AntWindow.Maximized,borderless=AntWindow.Borderless,cameraFov=AntMovement.CameraFov,dumpSounds=AntDumpSound.Played,plantSounds=AntDumpSound.PlantPlayed,removeSounds=AntDumpSound.RemovePlayed,bellyCapacity=AntDigestion.Capacity,dumpRemaining=AntDigestion.DumpRemaining,pooped=AntDigestion.Pooped,helpers=Helpers,prisonSeconds=PrisonSeconds,status=Status,enabled=Enabled,ready=true,menuOpen=AntMenu.IsOpen,settingsOpen=AntShell.SettingsOpen,antBaseScale=baseScale.X,position=U.Position(transform),at=DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}));}
  public static void NewRound(bool clearWaiting=false){if(!ready)return;AntWin.Progress.CancelCountdown();AntVacuumEffects.Reset();AntNativeFood.Reset(clearWaiting);AntDigestion.Reset();AntPoop.Reset();Status="Yeni bahçe";Save();}
  static void BuildCage(V3 p){held=true;prisonOrigin=p;priorControl=N.Bool(N.Call(player,"get_ControlEnabled"));priorFrozen=N.Bool(N.Call(motor,"get_Frozen"));N.Call(motor,"SetFrozen",A.B(false));AntCageVisual.Tick(player,p,PrisonSeconds);}
  static void Release(){AntCageVisual.Clear();foreach(var o in cage)U.Destroy(o);cage.Clear();if(held&&motor!=IntPtr.Zero){N.Call(motor,"SetFrozen",A.B(priorFrozen));N.Call(player,"SetControlEnabled",A.B(priorControl));}held=false;}
  static void SpawnHelper(float seconds,string sender,string avatar=null,string handle=null,int helperLevel=0,bool big=false){if(helpers.Count>=64)throw new Exception("Yardımcı alanı dolu; eylem sırada bekliyor");var owner=U.Position(transform);var offset=AntHelperRules.SpawnOffset(helpers.Count);var p=AntHelperRules.SpawnAt(owner,offset,AntNativeFood.WalkHeight(owner.X+offset.X,owner.Z+offset.Z));var visual=AntHelperVisual.Create(player,p);
   visual.Tick(baseScale.X*AntProgression.HelperScaleFor(helperLevel,big),new V3(0,0,1),false,U.Time);
   helpers.Add(new Helper{Root=visual.Root,Visual=visual,Position=p,Target=p,Direction=new V3(0,0,1),Search=new AntNativeFood.HelperTargetSearch(helpers.Count*7919),SpawnDistance=(p-owner).Length,Ends=Utc+Math.Max(1,seconds),Sender=sender,Avatar=avatar??currentAvatar,Handle=handle,Level=helperLevel,Big=big});
  }
  // Fruit altitude is not a flight destination. Travel horizontally at the
  // existing helper speed; follow the walking surface and fall after a cut.
  public static V3 HelperStep(V3 position,V3 target,bool hasTarget,float ground,float dt,int level,ref float fallSpeed){
   dt=float.IsNaN(dt)||float.IsInfinity(dt)?0:Math.Max(0,Math.Min(.1f,dt));
   var next=hasTarget?AntHelperRules.Move(position,new V3(target.X,position.Y,target.Z),dt,level):position;
   if(float.IsNaN(ground)||float.IsInfinity(ground))ground=position.Y;
   if(ground>=position.Y){next.Y=Math.Min(ground,position.Y+8f*dt);fallSpeed=0;}
   else{fallSpeed=Math.Max(0,fallSpeed)+9.81f*dt;next.Y=Math.Max(ground,position.Y-fallSpeed*dt);if(next.Y<=ground)fallSpeed=0;}
   return next;
  }
  static void TickHelpers(float dt,float now){
   for(int i=helpers.Count-1;i>=0;i--)if(Utc>=helpers[i].Ends){AntHelperVisual.Release(helpers[i].Visual);helpers.RemoveAt(i);}
   if(helpers.Count==0)return;helperCursor=(helperCursor+1)%helpers.Count;
   var workClock=System.Diagnostics.Stopwatch.StartNew();int collected=0;
   for(int step=0;step<helpers.Count;step++){
   var h=helpers[(helperCursor+step)%helpers.Count];
   if(h.TargetSlot>=0&&!AntNativeFood.IsHelperTargetValid(h.TargetSlot)){h.TargetSlot=-1;h.NextTarget=0;}
   var delta=h.Target-h.Position;float distanceSq=delta.X*delta.X+delta.Z*delta.Z;
   if((h.TargetSlot<0||distanceSq<.75f*.75f)&&now>=h.NextTarget&&workClock.Elapsed.TotalMilliseconds<3){
    int slot;if(AntNativeFood.TryHelperTarget(h.Search,h.Position,workClock,out slot)){h.TargetSlot=slot;h.Target=AntNativeFood.HelperTargetPosition(slot);}else h.TargetSlot=-1;
    h.NextTarget=now+.05f;
   }
   bool hasTarget=h.TargetSlot>=0;delta=h.Target-h.Position;
   var horizontal=hasTarget?AntHelperRules.Move(h.Position,new V3(h.Target.X,h.Position.Y,h.Target.Z),dt,h.Level):h.Position;
   var next=HelperStep(h.Position,h.Target,hasTarget,AntNativeFood.WalkHeight(horizontal.X,horizontal.Z),dt,h.Level,ref h.FallSpeed);
   var motion=next-h.Position;float travelled=(float)Math.Sqrt(motion.X*motion.X+motion.Z*motion.Z);bool moving=travelled>.001f;h.Moving=moving;h.Travelled+=travelled;h.NoTargetSeconds=hasTarget?0:h.NoTargetSeconds+Math.Max(0,dt);
   if(moving)h.Direction=new V3(delta.X,0,delta.Z);
   if(motion.Length>.0001f){h.Position=next;U.Position(U.Transform(h.Root),h.Position);}
   float size=baseScale.X*AntProgression.HelperScaleFor(h.Level,h.Big);h.Visual.Tick(size,h.Direction,moving,now);
   h.EatCredit=Math.Min(AntProgression.MaxBitePerTick,h.EatCredit+Math.Max(0,dt)*AntProgression.HelperRateFor(h.Level,h.Big));
   if(now>=h.NextEat&&collected<768&&workClock.Elapsed.TotalMilliseconds<3){int accrued=(int)h.EatCredit;int budget=Math.Min(768-collected,Math.Min(h.Big?256:64,accrued));h.EatCredit-=accrued;var mouth=h.Visual.MouthPosition(h.Position,h.Direction,size);int taken=AntNativeFood.EatHelperTargets(h.Position,AntProgression.HelperReachFor(h.Level,h.Big),budget,ref h.IntakeCursor,workClock,mouth);h.Collected+=taken;collected+=taken;h.NextEat=now+AntProgression.HelperBiteInterval(h.Level);}
  }}
 }
}
