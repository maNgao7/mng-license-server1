// Real GameCheckpoint.cs + NativeExit.cs, offline native/storage fault doubles.
// No game, UI, LIVE, Steam files or original user saves are opened.
using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using TikMnG.Carrot;

internal static class CheckpointExitRegression {
 static int checks;
 static void Equal<T>(string label,T expected,T actual){checks++;if(!Object.Equals(expected,actual))throw new Exception(label+": expected "+expected+", got "+actual);}
 static string Hash(string path){using(var h=SHA256.Create())return BitConverter.ToString(h.ComputeHash(File.ReadAllBytes(path))).Replace("-","").ToLowerInvariant();}
 static void Committed() {
  Equal("close no longer pending",false,GameCheckpoint.PendingClose);Equal("explicit completion",true,GameCheckpoint.CloseCommitted);
  Equal("no close error","",GameCheckpoint.CloseError);Equal("journal matches actual file",Hash(Fake.Planet),File.ReadAllText(Fake.Journal).Split('|')[0]);
  Equal("gift remainder preserved","42",File.ReadAllText(Fake.Journal).Split('|')[1]);Equal("world still alive",true,Fake.World!=IntPtr.Zero&&Fake.Local!=IntPtr.Zero);
  Equal("handles released",0,NativeRuntime.Handles.Count);Equal("work detached once",1,GameControl.Detaches);
 }
 static void Failed(bool inflight) {
  Equal("failure keeps exit pending",true,GameCheckpoint.PendingClose);Equal("failure is visible",true,!String.IsNullOrEmpty(GameCheckpoint.CloseError));
  Equal("failure cannot grant exit",false,GameCheckpoint.CloseCommitted);Equal("no leaked task handles",0,NativeRuntime.Handles.Count);
  Equal("work was not detached",0,GameControl.Detaches);
  if(inflight)Equal("no false clean journal",true,File.ReadAllText(Fake.Journal).StartsWith("inflight:"));
 }
 static void ChangedWhileLocked() {
  string preparedHash=Hash(Fake.Planet);
  // Simulate a native autosave after Prepare/Enter, held with exclusive sharing.
  File.WriteAllText(Fake.Planet,"native-autosave-in-progress");
  using(var busy=new FileStream(Fake.Planet,FileMode.Open,FileAccess.ReadWrite,FileShare.None)){
   bool denied=false;try{File.ReadAllBytes(Fake.Planet);}catch(IOException){denied=true;}
   Equal("fixture really denies native planet reads",true,denied);
   GameCheckpoint.Changed(true);
   Equal("busy autosave does not block gift work",false,GameCheckpoint.Blocked);
   Equal("durable changed journal published while planet locked",1,WorkJournal.Writes);
   string[] saved=File.ReadAllText(Fake.Journal).Split('|');
   Equal("inflight identity uses pre-Host prepared hash","inflight:"+preparedHash,saved[0]);
   Equal("gift remainder survives busy autosave","42",saved[1]);
   Equal("Changed does not start a close",false,GameCheckpoint.PendingClose);
   Equal("Changed cannot certify a clean checkpoint",false,GameCheckpoint.CloseCommitted);
   Equal("Changed reports no checkpoint error","",GameCheckpoint.CloseError);
   Equal("Changed does not request native saving",0,Fake.SaveRequests);
   Equal("Changed does not invalidate native coalescing",0,Fake.FrameInvalidations);
   Equal("Changed leaves current work attached",0,GameControl.Detaches);
   Equal("Changed does not retain native tasks",0,NativeRuntime.Handles.Count);
  }
  Equal("native autosave bytes untouched","native-autosave-in-progress",File.ReadAllText(Fake.Planet));
 }
 static void Run(string mode) {
  Fake.Setup(mode);
  if(mode=="loading_exit"){
   NativeExit.Install();Equal("loading close waits",(byte)0,Doorstop.Entrypoint.Wants());
   NativeExit.Tick();Equal("no save before world bind",0,Fake.SaveRequests);Equal("no early exit",0,Fake.ApplicationQuits);
   GameCheckpoint.Enter(new IntPtr(7));GameControl.Detaches=0;
   NativeExit.Tick();Equal("loading close resumes after binding",1,Fake.SaveRequests);
   Fake.Complete(Fake.Pending,"loading-exit-completed");GameCheckpoint.Tick();Committed();NativeExit.Tick();NativeExit.Tick();
   Equal("loading close exits once",1,Fake.AcceptedExits);Equal("loading close avoids native quit recursion",0,Fake.NativeQuits);return;
  }
  if(mode.StartsWith("restore_",StringComparison.Ordinal)){
   bool accepted=mode=="restore_domain"||mode=="restore_legacy"||mode=="restore_legacy_host";
   Equal("only matching clean domain/prepared legacy identity unblocks work",!accepted,GameCheckpoint.Blocked);
   Equal("work replay only on matching clean identity",accepted?1:0,GameControl.Restores);
   Equal("mismatch restores receipts without replay",accepted?0:1,GameControl.ReceiptRestores);
   Equal("recovery leaves journal evidence unchanged",Fake.InitialJournal,File.ReadAllText(Fake.Journal));
   Equal("recovery does not republish evidence",0,WorkJournal.Writes);
   Equal("recovery does not request native saving",0,Fake.SaveRequests);
   Equal("recovery does not start a close",false,GameCheckpoint.PendingClose);
   Equal("recovery does not certify a close",false,GameCheckpoint.CloseCommitted);
   return;
  }
  if(mode=="changed_locked"){ChangedWhileLocked();return;}
  if(mode=="exit"||mode=="pending_exit"||mode=="capture_error_exit"||mode=="veto") {
   // Emulate an already-started Shutdown/leave checkpoint, not its native hook.
   if(mode=="pending_exit"){NativeHelpers.CleanupBeforeQuit(Fake.World);var leaving=GameCheckpoint.BeforeQuit();GameCheckpoint.AfterQuit(leaving);}
   NativeExit.Install();Equal("first application exit canceled",(byte)0,Doorstop.Entrypoint.Wants());
   Equal("one helper cleanup",1,NativeHelpers.Cleanups);Equal("cleanup uses current world",Fake.World,NativeHelpers.LastWorld);
   Equal("cleanup precedes checkpoint capture",true,NativeHelpers.CleanedBeforeCapture);
   Equal("Wants never requests Session.Quit",0,Fake.NativeQuits);
   if(mode=="capture_error_exit") {NativeExit.Tick();Failed(false);Equal("native Quit not called after capture error",0,Fake.NativeQuits);Equal("no application exit",0,Fake.ApplicationQuits);return;}
   Equal("checkpoint requested before Wants returns",1,Fake.SaveRequests);
   if(mode=="exit"||mode=="pending_exit") {
    Equal("pending request canceled again",(byte)0,Doorstop.Entrypoint.Wants());NativeExit.Tick();
    Equal("no native Session.Quit request",0,Fake.NativeQuits);Equal("no premature application exit",0,Fake.ApplicationQuits);
    Equal("pending exit does not repeat cleanup",1,NativeHelpers.Cleanups);Equal("pending exit does not repeat save",1,Fake.SaveRequests);
    Fake.Complete(Fake.Pending,"native-exit-completed");GameCheckpoint.Tick();Committed();NativeExit.Tick();NativeExit.Tick();
    Equal("one final application Quit",1,Fake.ApplicationQuits);Equal("one accepted exit",1,Fake.AcceptedExits);Equal("completion never requests Session.Quit",0,Fake.NativeQuits);return;
   }
   Doorstop.Entrypoint.Veto=true;NativeExit.Tick();Equal("original veto respected",0,Fake.AcceptedExits);
   Doorstop.Entrypoint.Veto=false;Equal("allow consumed despite veto",(byte)0,Doorstop.Entrypoint.Wants());Equal("no bypassed live-world exit",0,Fake.AcceptedExits);return;
  }
  GameCheckpoint.Closing close=null;bool threw=false;
  try{close=GameCheckpoint.BeforeQuit();}catch{threw=true;}
  if(mode=="unbound") {Equal("unbound world refuses capture",true,threw);Equal("unbound no false success",false,GameCheckpoint.CloseCommitted);Equal("unbound has error",true,!String.IsNullOrEmpty(GameCheckpoint.CloseError));Equal("no save for unverified world",0,Fake.SaveRequests);return;}
  if(mode=="nopub"||mode=="nullpub"||mode=="throw"||mode=="journal_error") {
   Equal("request/capture failure propagates",true,threw);Failed(mode!="journal_error");
   Equal("no save before durable journal",mode=="journal_error"?0:1,Fake.SaveRequests);return;
  }
  Equal("capture succeeded",false,threw);Equal("one explicit native request",1,Fake.SaveRequests);
  Equal("same-frame coalescing was invalidated",1,Fake.FrameInvalidations);Equal("actual new task",true,Fake.Pending!=Fake.Previous);
  Equal("idempotent BeforeQuit",true,Object.ReferenceEquals(close,GameCheckpoint.BeforeQuit()));Equal("no second native request",1,Fake.SaveRequests);
  if(mode=="successor")Fake.Pending=Fake.Task(false);
  if(mode=="reset")Fake.Pending=Fake.Previous;
  GameCheckpoint.AfterQuit(close);
  if(mode=="fault"||mode=="cancel"||mode=="missing"||mode=="reset") {Failed(true);return;}
  if(mode=="async"||mode=="successor") {
   Equal("incomplete NEW task still pending",true,GameCheckpoint.PendingClose);Equal("incomplete task has no clean journal",true,File.ReadAllText(Fake.Journal).StartsWith("inflight:"));
   Fake.Complete(Fake.Pending,"native-latest-completed");GameCheckpoint.Tick();
  }
  Committed();int writes=WorkJournal.Writes;GameCheckpoint.Tick();GameCheckpoint.AfterQuit(close);Equal("completion cannot repeat",writes,WorkJournal.Writes);
  Equal("Tick never queries world destruction",0,Fake.WorldQueries);
 }
 public static int Main(string[] args) {
  try{string mode=args.Length==0?"normal":args[0];Run(mode);Console.WriteLine("CARROT_CHECKPOINT_EXIT mode={0} checks={1} failures=0",mode,checks);return 0;}
  catch(Exception e){Console.Error.WriteLine(e);return 1;}
  finally{Fake.Cleanup();}
 }
}
internal static class Fake {
 internal sealed class TaskState {public bool Complete,Fault,Cancel;}
 internal static readonly Dictionary<IntPtr,TaskState> Tasks=new Dictionary<IntPtr,TaskState>();
 internal static IntPtr Local=new IntPtr(1),World=new IntPtr(2),Pending,Previous;
 internal static string Mode,Planet,Journal,Root,InitialJournal;internal static int SavedFrame=17,Frame=17,SaveRequests,FrameInvalidations,NativeQuits,ApplicationQuits,AcceptedExits,WorldQueries;
 static long next=100;
 internal static IntPtr Task(bool complete){var p=new IntPtr(next++);Tasks[p]=new TaskState{Complete=complete};return p;}
 internal static void Complete(IntPtr task,string bytes){File.WriteAllText(Planet,bytes);Tasks[task].Complete=true;}
 internal static void Setup(string mode) {
  Mode=mode;string root=Root=Path.Combine(Path.GetDirectoryName(typeof(Fake).Assembly.Location),"carrot-checkpoint-exit-"+Guid.NewGuid().ToString("N"));
  Directory.CreateDirectory(Path.Combine(root,"slot1"));Planet=Path.Combine(root,"slot1","planet.json");Journal=Path.Combine(root,"slot1","tikmng-work-v1.json");
  Environment.SetEnvironmentVariable("CARROT_USER_DATA",root);File.WriteAllText(Planet,"native-before");Previous=Pending=Task(true);
  if(mode.StartsWith("restore_",StringComparison.Ordinal)){
   string raw=CheckpointFingerprint.RawHash(Planet);
   // Opaque domain token: distinguishes the two namespaces without duplicating
   // JSON canonicalization. All existing plaintext modes keep raw SHA behavior.
   CheckpointFingerprint.FixedDomain="native-v2:"+raw;
   string checkpoint=mode=="restore_domain"?CheckpointFingerprint.FixedDomain:raw;
   if(mode=="restore_inflight_domain")checkpoint="inflight:"+CheckpointFingerprint.FixedDomain;
   if(mode=="restore_inflight_legacy")checkpoint="inflight:"+raw;
   if(mode=="restore_domain_mismatch")checkpoint="native-v2:"+new string('0',64);
   if(mode=="restore_legacy_mismatch")checkpoint=new string('0',64);
   if(mode=="restore_legacy_stale")File.WriteAllText(Planet,"native-changed-before-Prepare");
   InitialJournal=checkpoint+"|42";File.WriteAllText(Journal,InitialJournal);
  }
  GameCheckpoint.Prepare(0);
  if(mode=="restore_legacy_host")File.WriteAllText(Planet,"native-Host-changed-after-Prepare");
  if(mode!="unbound"&&mode!="loading_exit")GameCheckpoint.Enter(new IntPtr(7));GameControl.Detaches=0;WorldQueries=0;
 }
 internal static void Cleanup() {
  if(Root==null||!Directory.Exists(Root))return;
  string target=Path.GetFullPath(Root),qa=Path.GetDirectoryName(typeof(Fake).Assembly.Location);
  if(!String.Equals(Path.GetDirectoryName(target),qa,StringComparison.OrdinalIgnoreCase)||
     !Path.GetFileName(target).StartsWith("carrot-checkpoint-exit-",StringComparison.Ordinal))throw new Exception("Unsafe fixture cleanup path");
  Directory.Delete(target,true);
 }
 internal static void SaveNow() {
  SaveRequests++;if(WorkJournal.Writes==0)throw new Exception("native save requested before durable remainder");
  if(Previous!=IntPtr.Zero&&!NativeRuntime.Handles.ContainsValue(Previous))throw new Exception("old task was not rooted");
  if(Mode=="throw")throw new IOException("native SaveNow failed");
  // Actual native same-frame guard. The production close must override it.
  if(SavedFrame==Frame||Mode=="nopub")return;
  SavedFrame=Frame;if(Mode=="nullpub"){Pending=IntPtr.Zero;return;}
  Pending=Task(Mode!="async"&&Mode!="exit"&&Mode!="pending_exit"&&Mode!="loading_exit");Tasks[Pending].Fault=Mode=="fault";Tasks[Pending].Cancel=Mode=="cancel";
  if(Mode=="missing")File.Delete(Planet);
  else if(Tasks[Pending].Complete&&Mode!="same_hash")File.WriteAllText(Planet,"native-after-explicit-save");
 }
}
namespace Doorstop {
 public static class Entrypoint {
  static Delegate callback,original;public static bool Veto;
  public static byte Original(IntPtr method){return Veto?(byte)0:(byte)1;}
  public static void Hook(IntPtr target,Delegate replacement,out IntPtr pointer){callback=replacement;original=Delegate.CreateDelegate(replacement.GetType(),typeof(Entrypoint).GetMethod("Original"));pointer=Marshal.GetFunctionPointerForDelegate(original);}
  public static byte Wants(){return (byte)callback.DynamicInvoke(IntPtr.Zero);}
 }
}
namespace TikMnG.Carrot {
 // Framework/plaintext seam only. Real JSON canonicalization is tested by
 // native-checkpoint-fingerprint-check.cjs under CoreCLR with the real source.
 public static class CheckpointFingerprint {
  public static string FixedDomain;
  public static string ForFile(string path){return FixedDomain??RawHash(path);}
  public static string LegacyForFile(string path){return FixedDomain??RawHash(path);}
  public static string[] CompatibleBackupHashes(string path){return new string[0];}
  public static string RawHash(string path){
   if(!File.Exists(path))return "new";
   using(var sha=SHA256.Create())using(var input=new FileStream(path,FileMode.Open,FileAccess.Read,FileShare.Read))
    return BitConverter.ToString(sha.ComputeHash(input)).Replace("-","").ToLowerInvariant();
  }
 }
 public sealed class NativeWorkState {public string WorldKey,CheckpointId,Error="";public int PendingPlant=42;}
 public static class WorkJournal {
  public static int Writes;
  public static NativeWorkState Load(string path){if(!File.Exists(path))return new NativeWorkState();var parts=File.ReadAllText(path).Split('|');return new NativeWorkState{CheckpointId=parts[0],PendingPlant=Int32.Parse(parts[1])};}
  public static void Save(string path,NativeWorkState state){if(Fake.Mode=="journal_error"||Fake.Mode=="capture_error_exit")throw new IOException("journal publication failed");File.WriteAllText(path,state.CheckpointId+"|"+state.PendingPlant);Writes++;}
 }
 public static class WorldSetup {public const string StorageSchema="test";}
 public static class GameControl {
  public static int Detaches,Restores,ReceiptRestores;
  public static NativeWorkState CaptureWork(){return new NativeWorkState();}
  public static void DetachWorldWork(bool remove){Detaches++;}
  public static void RestoreReceipts(NativeWorkState state){ReceiptRestores++;}
  public static void RestoreWork(NativeWorkState state){Restores++;}
 }
 public static class NativeUi {public static void Message(string message){}}
 public static class NativeHelpers {
  public static int Cleanups;public static IntPtr LastWorld;public static bool CleanedBeforeCapture;
  public static void CleanupBeforeQuit(IntPtr world){
   if(Cleanups==0)CleanedBeforeCapture=WorkJournal.Writes==0&&Fake.SaveRequests==0&&!GameCheckpoint.PendingClose;
   Cleanups++;LastWorld=world;
  }
 }
 public static class NativeRuntime {
  public static readonly Dictionary<UIntPtr,IntPtr> Handles=new Dictionary<UIntPtr,IntPtr>();
  static readonly Dictionary<IntPtr,object> boxed=new Dictionary<IntPtr,object>();static long next=10000;static uint nextHandle=1;
  static IntPtr Box(object value){var p=new IntPtr(next++);boxed[p]=value;return p;}
  public static IntPtr Class(string image,string ns,string name){return new IntPtr(name=="SaveSystem"?10:name=="NetPlayer"?11:name=="NetWorld"?12:name=="Application"?14:15);}
  public static IntPtr MethodPointer(IntPtr type,string name,int count){return new IntPtr(99);}
  public static void Log(string message){}
  public static string ReadText(IntPtr p){return (string)boxed[p];}
  public static int Int(IntPtr p){return (int)boxed[p];}
  public static bool Bool(IntPtr p){return (bool)boxed[p];}
  public static UIntPtr Keep(IntPtr p){var h=new UIntPtr(nextHandle++);Handles.Add(h,p);return h;}
  public static void Release(UIntPtr h){if(!Handles.Remove(h))throw new Exception("double native handle release");}
  public static IntPtr StaticRef(IntPtr type,string field){if(field!="_pending")throw new Exception(field);return Fake.Pending;}
  public static void SetStatic(IntPtr type,string field,byte[] bytes){if(field!="_savedFrame")throw new Exception(field);Fake.SavedFrame=BitConverter.ToInt32(bytes,0);Fake.FrameInvalidations++;}
  public static IntPtr Static(IntPtr type,string name,params Arg[] args) {
   if(name=="PlanetOf")return Box(Fake.Planet);if(name=="get_Active")return Box(0);
   if(name=="get_Local"){Fake.WorldQueries++;return Fake.Local;}if(name=="get_Instance"){Fake.WorldQueries++;return Fake.World;}
   if(name=="SaveNow"){Fake.SaveNow();return IntPtr.Zero;}
   if(name=="Quit"&&type.ToInt32()==15){Fake.NativeQuits++;throw new InvalidOperationException("Session.Quit must not be requested from ApplicationWantsToQuit");}
   if(name=="Quit"&&type.ToInt32()==14){Fake.ApplicationQuits++;if(Doorstop.Entrypoint.Wants()!=0)Fake.AcceptedExits++;return IntPtr.Zero;}
   throw new Exception("Unexpected native static "+name);
  }
  public static IntPtr Call(IntPtr obj,string name){var task=Fake.Tasks[obj];if(name=="get_IsCompleted")return Box(task.Complete);if(name=="get_IsFaulted")return Box(task.Fault);if(name=="get_IsCanceled")return Box(task.Cancel);throw new Exception(name);}
  public sealed class Arg {public static Arg I(int n){return new Arg();}}
 }
}
