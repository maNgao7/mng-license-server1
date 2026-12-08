using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using TikMnG.Carrot;

// Compile the complete production GameControl + WorkJournal. Only native/game
// dependencies below are transport doubles. Exercise Enqueue/inbox -> Tick;
// no IL2CPP, game, asset staging, LIVE connection or production save is used.
class FartBridgeNativeRegression {
 static int checks;
 static readonly BindingFlags Flags=BindingFlags.Static|BindingFlags.NonPublic;
 static void Check(bool ok,string message){checks++;if(!ok)throw new Exception(message);}
 static T Get<T>(string key){return (T)typeof(GameControl).GetField(key,Flags).GetValue(null);}
 static void Set(string key,object value){typeof(GameControl).GetField(key,Flags).SetValue(null,value);}
 static Queue<GameControl.Command> Queue {get{return Get<Queue<GameControl.Command>>("queue");}}
 static HashSet<string> Receipts {get{return Get<HashSet<string>>("receipts");}}
 static GameControl.Command Gift(string id,string action,int amount){return new GameControl.Command{Id=id,Action=action,Amount=amount,Text="",Sender="Viewer",SenderHandle="viewer",Source="gift",TriggerCount=7,GiftName="Rose",GiftId="5655",GiftCount=7,Triggers=7,Avatar="portrait-key"};}
 static string Next(string id){using(var sha=SHA256.Create())return BitConverter.ToString(sha.ComputeHash(Encoding.UTF8.GetBytes(id+":next"))).Replace("-","").ToLowerInvariant();}
 static void Fresh(){GameControl.DetachWorldWork(true);Queue.Clear();Get<HashSet<string>>("queuedIds").Clear();Set("player",IntPtr.Zero);Set("field",IntPtr.Zero);Set("world",IntPtr.Zero);Set("frame",0);Set("lastIO",long.MaxValue);NativeRuntime.InWorld=true;NativeRuntime.CropMode=false;NativeFart.Clear();ActionToast.Count=0;GameCheckpoint.Changes=0;}
 static void Tick(){GameControl.Tick();}
 static void Inbox(GameControl.Command c,string dir){File.WriteAllText(Path.Combine(dir,"inbox",c.Id+".json"),JsonSerializer.Serialize(c));Set("lastIO",-1000L);Tick();Set("lastIO",long.MaxValue);}
 static void SamePresentation(GameControl.Command a,GameControl.Command b){Check(a.Sender==b.Sender&&a.SenderHandle==b.SenderHandle&&a.Source==b.Source&&a.TriggerCount==b.TriggerCount&&a.GiftName==b.GiftName&&a.GiftId==b.GiftId&&a.GiftCount==b.GiftCount&&a.Triggers==b.Triggers&&a.Avatar==b.Avatar,"Every tail retains identity and presentation");}
 static void Main(string[] args){
  string dir=args[0];Directory.CreateDirectory(Path.Combine(dir,"inbox"));Directory.CreateDirectory(Path.Combine(dir,"outbox"));Set("initialized",true);Set("io",dir);
  Fresh();var upgrade=Gift("tier-first","upgrade_tool",1);Inbox(upgrade,dir);
  Check(NativeToolProgression.CurrentTier==1&&NativeRuntime.Tool==1,"first upgrade selects the actual rake family");
  Inbox(upgrade,dir);Check(NativeToolProgression.CurrentTier==1,"same gift ID cannot upgrade twice");
  Inbox(Gift("tier-second","upgrade_tool",1),dir);
  Check(NativeToolProgression.CurrentTier==2&&NativeRuntime.Tool==1,"second real gift improves the same rake instead of skipping to vacuum");
  var tierFile=Path.Combine(dir,"tier-work.json");WorkJournal.Save(tierFile,GameControl.CaptureWork());var tierSaved=WorkJournal.Load(tierFile);
  Check(tierSaved.ToolTier==2&&tierSaved.Error=="","upgraded rake tier is atomically saved with receipts");
  Fresh();NativeRuntime.Tool=0;GameControl.RestoreWork(tierSaved);Tick();
  Check(NativeToolProgression.CurrentTier==2&&NativeRuntime.Tool==1,"native family and expanded tier resume together after reopen");
  Inbox(upgrade,dir);Check(NativeToolProgression.CurrentTier==2,"restored receipt still rejects old upgrade");
  Fresh();var firstPlant=Gift("last-profile-one","plant",100000);firstPlant.Sender="Birinci";firstPlant.IssuedAtMs=100;
  Inbox(firstPlant,dir);Check(GameControl.PendingPlantGift.Sender=="Birinci"&&GameControl.PendingPlantTotal==100000,"full-capacity queued gift immediately owns pending identity and amount");
  var secondPlant=Gift("last-profile-two","plant",25000);secondPlant.Sender="İkinci";secondPlant.IssuedAtMs=200;Inbox(secondPlant,dir);
  Check(GameControl.PendingPlantGift.Sender=="İkinci"&&GameControl.PendingPlantTotal==125000,"latest distinct planting gift replaces portrait while amounts accumulate");
  Inbox(firstPlant,dir);Check(GameControl.PendingPlantGift.Sender=="İkinci"&&GameControl.PendingPlantTotal==125000,"replayed old gift cannot replace latest portrait or inflate pending amount");
  WorkJournal.Save(tierFile,GameControl.CaptureWork());var lastGiftSave=WorkJournal.Load(tierFile);Fresh();GameControl.RestoreWork(lastGiftSave);
  Check(GameControl.PendingPlantGift.Sender=="İkinci"&&GameControl.PendingPlantTotal==125000,"latest pending gift identity and complete amount survive reopen");
  Fresh();NativeCreatures.Blocked=true;Set("creatureAt",0L);
  for(int i=0;i<127;i++)Queue.Enqueue(Gift("saturated-compound-"+i,"plant_creature",100));
  Tick();Check(Receipts.Contains("saturated-compound-0")&&Get<GameControl.Command>("activePlant")!=null,"127 compound gifts cannot deadlock before any planting starts");
  Check(GameControl.PendingPlantTotal==12700&&Queue.Count<=128,"compound continuation preserves the full accepted amount within queue bounds");
  Fresh();var jobs=Get<Queue<GameControl.Command>>("plantQueue");
  for(int i=0;i<64;i++)jobs.Enqueue(Gift("full-job-"+i,"plant",100));
  foreach(string id in new[]{"fifo-A","fifo-B","fifo-C","fifo-D","fifo-E"})Queue.Enqueue(Gift(id,"plant",10));
  Queue.Enqueue(Gift("independent-collect","collect",1));Tick();
  Check(Receipts.Contains("independent-collect")&&!Receipts.Contains("fifo-A"),"collection passes capacity-blocked planting without dropping FIFO jobs");
  Tick();Check(Receipts.Contains("fifo-A")&&!Receipts.Contains("fifo-E"),"the first freed planting slot goes to A, not a rotated newer gift");
  foreach(string action in new[]{"fart_small","fart_big"}){
   Fresh();var source=Gift("gift-"+action,action,5);NativeFart.Blocked=true;
   Inbox(source,dir);
   Check(NativeFart.LaunchCount==0&&Queue.Count==1&&Queue.Peek().Id==source.Id,"Blocked native flight retains one original job");
   Check(!Receipts.Contains(source.Id)&&ActionToast.Count==0,"Blocked command has no receipt or notice");
   NativeFart.Blocked=false;Tick();
   Check(NativeFart.LaunchCount==1&&NativeFart.TotalCount==5&&Queue.Count==0,"All five gifts enter a single continuous flight");
   Check(Receipts.Contains(source.Id)&&ActionToast.Count==1,"One accepted gift batch has one receipt and one notice");
   Inbox(source,dir);Check(NativeFart.TotalCount==5&&ActionToast.Count==1,"Retransmitted gift batch has no extra effect or notice");
   var more=Gift("more-"+action,action,2);Inbox(more,dir);
   Check(NativeFart.LaunchCount==1&&NativeFart.TotalCount==7&&Queue.Count==0,"New gifts extend active flight without waiting for landing");
   Check(ActionToast.Count==2&&Receipts.Contains(more.Id),"New distinct gift event is announced once");
   foreach(int amount in new[]{0,-1,1000001,int.MaxValue}){Fresh();GameControl.Enqueue(action,amount,"");Tick();Check(NativeFart.Attempts==0&&Receipts.Count==0&&ActionToast.Count==0,"Invalid count rejected before native mutation/receipt");}
   Fresh();NativeRuntime.InWorld=false;GameControl.Enqueue(action,1,"");Tick();Check(Queue.Count==1&&NativeFart.Attempts==0,"Normal title/wait path retains world action");NativeRuntime.InWorld=true;Tick();Check(NativeFart.LaunchCount==1&&Queue.Count==0,"World entry resumes one-count job");
   Fresh();Tick();for(int i=0;i<128;i++)GameControl.Enqueue("open_panel",0,"");
   typeof(GameControl).GetMethod("Execute",Flags).Invoke(null,new object[]{Gift("capacity-"+action,action,2)});
   Check(NativeFart.TotalCount==2&&Queue.Count==128,"Aggregated flight needs no continuation queue slot");
   Fresh();for(int i=0;i<128;i++)GameControl.Enqueue(action,2,"");
   for(int i=0;i<32;i++){Tick();Check(Queue.Count<=128&&NativeFart.LaunchCount==1&&Queue.Sum(c=>c.Amount)+NativeFart.TotalCount==256,"Full queue extends one bounded continuous flight without loss");}
   Check(Queue.Count==0&&NativeFart.TotalCount==256,"All count units applied once");

  }
  Fresh();NativeCreatures.Spawns=0;Set("creatureAt",0L);
  var creature=Gift("creature-combo","creature",1);creature.Triggers=3;
  Inbox(creature,dir);
  Check(NativeCreatures.Spawns==1&&Queue.Count==1&&Queue.Peek().Action=="creature_series"&&Queue.Peek().Amount==2,"Three-gift creature combo retains two pending native creatures");
  Inbox(creature,dir);Check(NativeCreatures.Spawns==1&&Queue.Count==1,"Duplicate creature parent cannot expand combo twice");
  Set("creatureAt",0L);Tick();
  Check(NativeCreatures.Spawns==2&&Queue.Count==1&&Queue.Peek().Amount==1&&Receipts.Contains(Next(creature.Id)),"Each native creature records one receipt and one deterministic remainder");
  Set("creatureAt",0L);Tick();
  Check(NativeCreatures.Spawns==3&&Queue.Count==0,"All three creature gifts spawn exactly once across cooldowns");
  Fresh();Environment.SetEnvironmentVariable("CARROT_QA",null);GameControl.Enqueue("qa_fart_dash",1,"");Tick();Check(NativeFart.DashCount==0&&Receipts.Count==0,"QA dash denied in normal session");
  Environment.SetEnvironmentVariable("CARROT_QA","1");GameControl.Enqueue("qa_fart_dash",1,"");Tick();Check(NativeFart.DashCount==1&&NativeFart.LaunchCount==0&&ActionToast.Count==0,"QA route invokes same manual short dash only");Environment.SetEnvironmentVariable("CARROT_QA",null);
  Fresh();GameControl.Enqueue("fart_big",1,"");Tick();int menuResets=NativeFart.Resets;
  Environment.SetEnvironmentVariable("CARROT_QA","1");GameControl.Enqueue("open_panel",0,"");GameControl.Enqueue("qa_close_panel",0,"");Tick();Environment.SetEnvironmentVariable("CARROT_QA",null);
  Check(NativeFart.Active&&NativeFart.SoundPlaying&&NativeFart.Resets==menuResets,"Menu open/close does not reset active flight or audio");
  Fresh();GameControl.Enqueue("fart_small",1,"");for(int i=0;i<12;i++)Tick();using(var doc=JsonDocument.Parse(File.ReadAllText(Path.Combine(dir,"state.json")))){
   foreach(string key in new[]{"fartActive","fartRising","fartSoundPlaying","fartHeight","fartPeakHeight","fartLaunchCount","fartDashCount","fartActiveClouds","fartError"})Check(doc.RootElement.TryGetProperty(key,out _unused),"Exported native QA diagnostic: "+key);
   Check(doc.RootElement.GetProperty("fartLaunchCount").GetInt64()==1,"Exported diagnostics report actual native counters");
  }
  Fresh();Set("creatureAt",0L);NativeCreatures.Blocked=true;var compound=Gift("compound-notice","plant_creature",1000);compound.Triggers=1;
  int beforeCompound=NativeCreatures.Spawns;
  Inbox(compound,dir);Check(ActionToast.Count==0,"Compound notice waits for an actual planted carrot, never wildlife availability");
  var planting=Get<GameControl.Command>("activePlant");
  Check(planting!=null&&Get<int>("pendingPlant")==1000&&Receipts.Contains(compound.Id),"Native wildlife refusal cannot block the compound planting amount or parent receipt");
  Check(Queue.Count==1&&Queue.Peek().Id==Next(compound.Id)&&Queue.Peek().Amount==1&&Queue.Peek().NoticeShown,"Exactly one silent creature continuation retains its deterministic ID");
  Inbox(compound,dir);Check(Queue.Count==1&&Get<int>("pendingPlant")==1000,"Duplicate compound gift cannot enqueue planting or creatures twice");
  Check(NativeCreatures.Spawns==beforeCompound,"Blocked wildlife has not consumed any creature");
  typeof(GameControl).GetMethod("Announce",Flags).Invoke(null,new object[]{planting,"1000 HAVUÇ EKİLİYOR"});
  Check(ActionToast.Count==1&&planting.NoticeShown,"First applied crop owns the single compound notice");
  var stored=(NativeWorkCommand)typeof(GameControl).GetMethod("Stored",Flags).Invoke(null,new object[]{planting});
  var restored=(GameControl.Command)typeof(GameControl).GetMethod("Restored",Flags).Invoke(null,new object[]{stored});
  Check(restored.NoticeShown,"Notice marker survives native work save and restore");
  typeof(GameControl).GetMethod("Announce",Flags).Invoke(null,new object[]{restored,"1000 HAVUÇ EKİLİYOR"});
  Check(ActionToast.Count==1,"Restored continuation cannot announce the same action twice");
  var compoundWork=GameControl.CaptureWork();Fresh();GameControl.RestoreWork(compoundWork);NativeCreatures.Blocked=true;Set("creatureAt",0L);Tick();
  Check(Get<int>("pendingPlant")==1000&&Queue.Count==1&&Receipts.Contains(compound.Id),"Restart preserves accepted planting and blocked creature independently");
  NativeCreatures.Blocked=false;Set("creatureAt",0L);Tick();
  Check(NativeCreatures.Spawns==beforeCompound+1&&Queue.Count==0&&Receipts.Contains(Next(compound.Id)),"Creature resumes once when wildlife capacity returns");
  Check(ActionToast.Count==0,"Resumed creature never repeats the planted action notice");
  Check(Math.Abs(GameControl.CropWorkSpeedMultiplier-1.8)<0.000001&&Math.Abs(GameControl.CropWorkBudgetMs-3.6)<0.000001,"Native crop pacing has the requested 80 percent work increase");
  int maxCropFrame=0;
  foreach(int amount in new[]{1,115,116,117,5005}){
   Fresh();NativeRuntime.CropMode=true;NativeRuntime.CropRemaining=100000;NativeRuntime.HarvestCalls=0;
   var crop=Gift("crop-exact-"+amount,"collect",amount);crop.Triggers=1;
   Inbox(crop,dir);maxCropFrame=Math.Max(maxCropFrame,NativeRuntime.HarvestCalls);
   for(int step=0;Get<int>("pendingCollect")>0&&step<200;step++){
    int before=NativeRuntime.HarvestCalls;Tick();int changed=NativeRuntime.HarvestCalls-before;
    Check(changed<=GameControl.CollectSlotsPerFrame,"One accelerated frame retains the hard native work cap");maxCropFrame=Math.Max(maxCropFrame,changed);
   }
   Check(NativeRuntime.HarvestCalls==amount&&Get<int>("pendingCollect")==0,"Accelerated collection completes the exact chosen quantity including a partial last frame");
   Inbox(crop,dir);Check(NativeRuntime.HarvestCalls==amount&&ActionToast.Count==1,"Duplicate gift ID cannot repeat the accelerated job or notice");
   var second=Gift("crop-second-"+amount,"collect",amount);second.Triggers=1;Inbox(second,dir);
   for(int step=0;Get<int>("pendingCollect")>0&&step<200;step++)Tick();
   Check(NativeRuntime.HarvestCalls==amount*2&&ActionToast.Count==2,"A genuine second gift ID delivers the same quantity a second time");
  }
  Check(maxCropFrame>64&&maxCropFrame<=116,"Actual production Work loop crosses the previous 64-slot cap without exceeding the new cap");
  NativeRuntime.CropMode=false;
  foreach(string closingFlag in new[]{"Blocked","PendingClose","CloseCommitted"}){
   Fresh();typeof(GameCheckpoint).GetField(closingFlag).SetValue(null,true);
   var join=new GameControl.Command{Id="closing-join-"+closingFlag,Action="viewer_join",Amount=60,Source="chat",SenderHandle="viewer",IssuedAtMs=123456789};
   Inbox(join,dir);string file=Path.Combine(dir,"inbox",join.Id+".json");
   Check(Queue.Count==1&&!Receipts.Contains(join.Id)&&File.Exists(file)&&!File.Exists(file+".pending"),"join during "+closingFlag+" stays queued in the readable inbox");
   var storedJoin=(NativeWorkCommand)typeof(GameControl).GetMethod("Stored",Flags).Invoke(null,new object[]{Queue.Peek()});
   var restoredJoin=(GameControl.Command)typeof(GameControl).GetMethod("Restored",Flags).Invoke(null,new object[]{storedJoin});
   Check(restoredJoin.IssuedAtMs==join.IssuedAtMs,"issued time survives queued work restoration");
   typeof(GameCheckpoint).GetField(closingFlag).SetValue(null,false);File.Delete(file);
  }
  Console.WriteLine("CARROT_FART_BRIDGE_NATIVE checks="+checks+" failures=0");
 }
 static JsonElement _unused;
}

namespace TikMnG.Carrot {
 public static class NativeRuntime {
  public static bool InWorld=true;
  public static int Tool;
  public static bool CropMode;public static int CropRemaining,HarvestCalls;
  static readonly Dictionary<IntPtr,string> classes=new Dictionary<IntPtr,string>();
  public class Arg {public static Arg I(int v){return null;}public static Arg F(float v){return null;}public static Arg B(bool v){return null;}public static Arg Ref(IntPtr v){return null;}public static Arg Bytes(byte[] v){return null;}}
  public static IntPtr Class(string dll,string ns,string name){var p=new IntPtr(classes.Count+100);classes[p]=name;return p;}
  public static IntPtr Static(IntPtr c,string name,params Arg[] args){if(name=="get_Local"||name=="get_Instance")return InWorld?new IntPtr(classes[c]=="NetPlayer"?1:classes[c]=="CarrotField"?2:3):IntPtr.Zero;return IntPtr.Zero;}
  public static IntPtr Call(IntPtr c,string name,params Arg[] args){if(name=="get_Tool")return new IntPtr(Tool);if(CropMode){if(name=="get_GrownCount")return new IntPtr(CropRemaining);if(name=="IsGrown")return new IntPtr(CropRemaining>0?1:0);if(name=="ServerHarvest"){CropRemaining--;HarvestCalls++;return IntPtr.Zero;}}return new IntPtr(name=="get_IsHost"?1:name=="get_GrownCount"||name=="get_Count"?100:0);}
  public static int Int(IntPtr v){return v.ToInt32();}public static byte Byte(IntPtr v){return (byte)v.ToInt32();}public static bool Bool(IntPtr v){return v!=IntPtr.Zero;}public static double Double(IntPtr v){return 0;}
  public static Func<IntPtr,string,IntPtr> ReferenceReader;
  public static IntPtr StaticRef(IntPtr c,string name){return IntPtr.Zero;}public static IntPtr RefField(IntPtr c,string name){return ReferenceReader==null?IntPtr.Zero:ReferenceReader(c,name);}
  public static byte[] ReadField(IntPtr c,string name,int n){return new byte[n];}public static byte[] ReadStatic(IntPtr c,string name,int n){return new byte[n];}public static byte[] CopyUnboxed(IntPtr c,int n){return new byte[n];}
  public static void SetStatic(IntPtr c,string name,byte[] v){}public static void SetField(IntPtr c,string name,byte[] v){}public static string ReadText(IntPtr p){return "";}public static void Log(string s){}
 }
 public static class NativeFart {
  public static bool Active,Rising,SoundPlaying,Big;public static float Height,PeakHeight,DashMeters;public static long LaunchCount,DashCount;public static int ActiveClouds,Attempts,Resets;public static string Error="";
  public static bool Blocked;public static int TotalCount;
  public static bool TryLaunch(IntPtr player,bool big,int count){Attempts++;if(Blocked)return false;if(!Active)LaunchCount++;Active=Rising=SoundPlaying=true;Big=big;TotalCount+=count;ActiveClouds=1;return true;}
  public static void Reset(){Resets++;Active=Rising=SoundPlaying=false;ActiveClouds=0;}public static void QaDoubleSpace(IntPtr p){DashCount++;}public static void Clear(){Reset();LaunchCount=DashCount=0;Attempts=0;Blocked=false;TotalCount=0;}
 }
 public static class NativeToolProgression {
  public static int CurrentTier;public static bool HasSelection;
  public static string Name {get{return ToolProgression.Name(CurrentTier);}}
  public static float Radius {get{return ToolProgression.Radius(CurrentTier,ToolProgression.StrikeAreaPolicy.MonotonicFloor);}}
  public static void Install(ToolProgression.StrikeAreaPolicy p){}
  public static void Observe(IntPtr p){if(!HasSelection)CurrentTier=ToolProgression.FirstTier(NativeRuntime.Tool);HasSelection=p!=IntPtr.Zero;}
  public static int SetTier(IntPtr p,int tier){CurrentTier=tier;NativeRuntime.Tool=ToolProgression.Tool(tier);HasSelection=true;return tier;}
  public static int SelectFamily(IntPtr p,int family){return SetTier(p,ToolProgression.FirstTier(family));}
  public static int Shift(IntPtr p,int direction,int amount){return SetTier(p,ToolProgression.Next(CurrentTier,direction,amount));}
  public static void Reset(){CurrentTier=NativeRuntime.Tool=0;HasSelection=false;}
 }
 public static class PlanetPlanting {public static long Picks;public static float MaxDistance;}
 public static class PendingPlantUi {public static bool Visible,PortraitShown;public static string Sender;}
 public static class GameCheckpoint {public static bool Blocked,PendingClose,CloseCommitted;public static int Changes;public static void Changed(){Changes++;}public static void Changed(bool force){Changes++;}public static void Tick(){}public static void Enter(IntPtr f){}public static void Prepare(int slot){}}
 public static class NativePrison {public static int Seconds,WallStops,LockSounds;public static double Remaining;public static float[] Origin;public static bool Visible;public static void Reset(){}public static void Restore(double s,float[] p){}public static void Add(IntPtr p,int n){}public static double Release(int n){return 0;}public static void Tick(IntPtr p,bool ready){}}
 public static class NativeCreatures {public class PlantingShield {public PlantingShield(bool b){}public void Record(int i){}}public static int ProtectedHits,Spawns,AmbientSuppressed;public static bool Blocked;public static void Reset(){Blocked=false;}public static NativeHelpers.Result Spawn(IntPtr p,IntPtr w,PlantingShield s){if(Blocked)return new NativeHelpers.Result{Success=false};Spawns++;return new NativeHelpers.Result{Success=true};}}
 public static class NativeViewerRabbits {
  public class CapacityWait:Exception {}
  public class Snapshot {public int Id;public string Username,Sender,Avatar,Appearance;public float[] Position;public double Remaining,Moved;public float SpawnDistance;public long Harvested,Steps,IdleSteps;}
  public static long TotalHarvested;public static string Error;
  public static void Reset(){}public static void Tick(IntPtr w,IntPtr p,IntPtr f,bool ready){}
  public static bool Join(IntPtr w,IntPtr p,IntPtr f,byte[] position,int seconds,string username,string sender,string avatar,long issuedAtMs){throw new InvalidOperationException("Viewer joins are outside this fart-only double.");}
  public static Snapshot[] Snapshots(){return new Snapshot[0];}
 }
 public static class NativeHelpers {
  public enum SpawnStatus{Blocked,Capacity}public class Result{public bool Success;public string Message="";public float Distance;public SpawnStatus Status;}
  public class Snapshot{public string Id,Sender,Avatar;public float Scale;public byte[] Position;}public static Snapshot[] ActiveSnapshots=new Snapshot[0];
  public static void Reset(){}public static byte[] GiantSiblingPoint(byte[] p,int n){return p;}public static Result SpawnTimed(IntPtr w,IntPtr p,byte[] v,int seconds,string avatar,string sender,int tier){return new Result();}public static Result Tick(IntPtr w,IntPtr p,byte[] v){return new Result();}public static void TickLifetimes(IntPtr w){}
 }
 public static class NearbyPlanting {public static int Available;public static bool Building;public static void Reset(){}public static void Update(IntPtr f,byte[] p){}public static bool Next(IntPtr f,byte[] p,out int i){i=0;return false;}public static int[] QaGrown(IntPtr f,byte[] p,int n){return new int[0];}}
 public static class NearbyRemoval {public static int NearCount,LocalPicks;public static float MaxLocalDistance;public static void Reset(){}public static void Begin(IntPtr f,byte[] p){}public static bool NeedsBegin(IntPtr f){return false;}public static void Warm(){}public static bool Next(out int i){i=0;return NativeRuntime.CropMode&&NativeRuntime.CropRemaining>0;}}
 public static class NativeSpecialHarvest {public class Sample{public string Kind;public float X,Y,Z;}public static long TotalHarvested;public static string Status="";public static void Reset(){}public static void Tick(IntPtr p,IntPtr f){}public static Sample[] FindNearby(IntPtr f,IntPtr p){return new Sample[0];}}
 public static class WorldSetup {public const string StorageSchema="test";public static bool Ready=true,Refilling;public static int CompletedRefills,RefillPlotsDone,AuditedLayouts,StartingCarrots=1000000;public static float Radius;public static string Failure="",Status="",RefillPhase="",LastRefillAudit="";public static void Tick(){}public static bool MarkPlantSelection(int i){return true;}public static object AuditTemplates(){return null;}public static object AuditSelectionGeometry(){return null;}}
 public static class RoundSettings {public static int TargetWins=10;public static void Initialize(string p){}}
 public static class RoundFinish {public static string State="playing";public static int Countdown,Wins;public static void Advance(IntPtr f,bool ready,int n,bool planting){}}
 public static class RoundProgress {public static int TotalWins;}
 public static class NativeUi {public static void OpenPanel(){}public static void ClosePanel(){}public static void Message(string s){}public static void StartResult(bool ok,string text){}public static bool PanelOpen(){return false;}}
 public static class NativeGameStart {public static void Open(bool fresh){}}
 public static class NativeMenu {public static int RuleCount {get{return 0;}}public static void QaChoose(string id){}}
 public static class NativeMovement {public static void Tick(IntPtr p){}public static void QaCaptureRun(IntPtr p){}}
 public static class NativeExit {public static void Tick(){}}
 public static class NativeFieldCleanup {public static void Tick(){}}
 public static class NativeHandHarvest {public static long Sequence;public static int LastCount;public static void QaUse(IntPtr p,IntPtr f,byte[] v){}}
 public static class NativeHarvestAim {public static byte[] FrontPoint(IntPtr player){return new byte[12];}public static bool RingVisible;public static float DisplayRadius;public static long ExpandedBlasts;}
 public static class NativeSectorCleanup {public static long TotalCollected,SectorsCompleted;public static void Tick(IntPtr p,IntPtr f){}}
 public static class NativeRoundMode {public static long SuppressedDemoEndCount;public static bool NativeDemoEndVisible,Active;public static string Status="";}
 public static class NativeEconomy {public enum EconomyStatus{Failed}public class Result{public long TotalSold;public EconomyStatus Status;public string Message="";}public static Result Tick(IntPtr p,IntPtr w){return new Result();}}
 public static class ModRules {public static int[] HarvestTools={0,1,2,3,4};public static int NextTool(int current,int direction,int amount){return current;}}
 public static class ActionToast {public static int Count;public static int ActiveCount{get{return Count;}}public static void Add(GameControl.Command c,string message){Count++;}}
 public static class NoticeIdentity {public static string DisplayName(string sender,string handle){return sender??handle??"";}}
 public static class CarrotMapGlow {public static int VisibleCount;}
 public static class NativeReactions {public static string Current="";}
 public static class NativeToolUi {public static int RetiredCardsHidden;}
}
namespace Doorstop {public static class Entrypoint {public static bool SaveIsolationReady=true;}}
