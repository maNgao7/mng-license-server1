using System;
using System.Collections.Generic;
using System.Reflection;
using TikMnG.Carrot;

class ToolProgressionTests {
 static int checks;
 static bool nested,failNative;
 static float seen;
 static readonly IntPtr Player=new IntPtr(11),Tools=new IntPtr(12),View=new IntPtr(13),Hold=new IntPtr(14);
 static readonly Type Native=typeof(NativeToolProgression);
 static void Check(bool ok,string message){checks++;if(!ok)throw new Exception(message);}
 static void Near(double actual,double expected,string message){Check(Math.Abs(actual-expected)<.0001,message+": "+actual+" expected "+expected);}
 static void Set(string name,object value){Native.GetField(name,BindingFlags.Static|BindingFlags.NonPublic).SetValue(null,value);}
 static void Property(string name,object value){Set("<"+name+">k__BackingField",value);}
 static void Bind(string name,string method){var f=Native.GetField(name,BindingFlags.Static|BindingFlags.NonPublic);f.SetValue(null,Delegate.CreateDelegate(f.FieldType,typeof(ToolProgressionTests).GetMethod(method,BindingFlags.Static|BindingFlags.NonPublic)));}
 static void Run(string name,params object[] args){try{Native.GetMethod(name,BindingFlags.Static|BindingFlags.NonPublic).Invoke(null,args);}catch(TargetInvocationException e){throw e.InnerException;}}
 static void Update(IntPtr self,IntPtr method){seen=NativeToolProgression.StatValue("VacRadius",8);}
 static void Rake(IntPtr self,IntPtr from,IntPtr right,IntPtr to,IntPtr toRight,byte on,IntPtr method){seen=NativeToolProgression.StatValue("ForkWidth",10);Check(on==1,"Native rake on flag survives");}
 static void Vacuum(IntPtr self,IntPtr point,float dt,byte on,IntPtr method){
  if(failNative)throw new Exception("native fixture failure");
  seen=NativeToolProgression.StatValue("VacRadius",8);
  if(nested){nested=false;Run("Vacuum",new IntPtr(99),point,dt,on,method);Near(seen,8,"Nested other owner keeps base area");seen=NativeToolProgression.StatValue("VacRadius",8);nested=true;}
  Near(dt,.125,"Native delta unchanged");Check(on==1,"Native vacuum flag survives");
 }
 static void Launcher(IntPtr self,IntPtr point,IntPtr owner,byte bomblet,byte single,IntPtr method){seen=NativeToolProgression.StatValue("LauncherRadius",12);Check(bomblet==1&&single==0,"Native projectile flags survive");}
 static void ViewLate(IntPtr self,IntPtr method){
  if(NativeRuntime.Tool==1)NativeRuntime.Scales[NativeRuntime.Model(self,"_rakeHead")]=NativeRuntime.Vector(NativeToolProgression.StatValue("ForkWidth",10),1,1);
 }
 static void HoldLate(IntPtr self,IntPtr method){ViewLate(self,method);}
 static void Main(){
  var approved=ToolProgression.StrikeAreaPolicy.ApprovedBase;var smooth=ToolProgression.StrikeAreaPolicy.MonotonicFloor;
  int[] tools={0,1,1,2,2,2,3,3,3,4,4,4};
  float[] radii={1.6f,5f,(float)(5*Math.Sqrt(1.3)),8f,(float)(8*Math.Sqrt(1.3)),10.4f,12f,(float)(12*Math.Sqrt(1.3)),15.6f,6.4f,(float)(6.4*Math.Sqrt(1.3)),8.32f};
  Check(ToolProgression.Count==12&&ToolProgression.MaxTier==11,"Exactly twelve journal tiers");
  Check(!ToolProgression.Valid(-1)&&!ToolProgression.Valid(12),"Invalid tiers rejected");
  for(int t=0;t<12;t++){
   Check(ToolProgression.Tool(t)==tools[t],"Expected native model family at "+t);Near(ToolProgression.Radius(t,approved),radii[t],"Approved radius "+t);
   Check(ToolProgression.Name(t).Length>0,"Tier label exists");
   Check(ToolProgression.Next(t,1,int.MaxValue)==11&&ToolProgression.Next(t,-1,int.MaxValue)==0,"No amount overflow");
   Check(ToolProgression.Next(t,1,0)==Math.Min(11,t+1),"Legacy invalid zero amount means one");
   if(t>0&&tools[t]==tools[t-1])Near(Math.Pow(ToolProgression.Radius(t,approved)/ToolProgression.Radius(t-1,approved),2),1.3,"Area grows thirty percent, not radius");
   if(t>0)Check(ToolProgression.Radius(t,smooth)>=ToolProgression.Radius(t-1,smooth),"Recommended policy never loses area at family transition");
   for(int delta=1;delta<=11;delta++){
    Check(ToolProgression.Next(t,1,delta)==Math.Min(11,t+delta),"Upgrade clamp");
    Check(ToolProgression.Next(t,-1,delta)==Math.Max(0,t-delta),"Downgrade clamp");
   }
  }
  Near(ToolProgression.Radius(9,smooth),15.6,"Strike floor meets launcher III");
  Near(ToolProgression.Radius(10,smooth),15.6*Math.Sqrt(1.3),"Soft strike II");Near(ToolProgression.Radius(11,smooth),20.28,"Soft strike III");
  Check(ToolProgression.FirstTier(9)==6&&ToolProgression.FirstTier(4)==9,"Native-only save migration is not a tier index");
  var assemblies=new[]{NativeToolProgression.Build27230861AssemblyHash,NativeToolProgression.NewestAssemblyHash,NativeToolProgression.AssemblyHash,NativeToolProgression.PreviousAssemblyHash,NativeToolProgression.LegacyAssemblyHash};
  var metadata=new[]{NativeToolProgression.Build27230861MetadataHash,NativeToolProgression.NewestMetadataHash,NativeToolProgression.MetadataHash,NativeToolProgression.PreviousMetadataHash,NativeToolProgression.LegacyMetadataHash};
  for(int i=0;i<assemblies.Length;i++)
   for(int j=0;j<metadata.Length;j++)
    Check(NativeToolProgression.SupportedHashes(assemblies[i],metadata[j])==(i==j),"Exact pinned pairs only: assembly "+i+", metadata "+j);
  Check(!NativeToolProgression.SupportedHashes(NativeToolProgression.NewestAssemblyHash,NativeToolProgression.MetadataHash),"New assembly with old metadata rejected");
  Check(NativeToolProgression.SupportedHashes(NativeToolProgression.AssemblyHash.ToUpperInvariant(),NativeToolProgression.MetadataHash),"Exact current hash pair accepted");
   Check(NativeToolProgression.SupportedHashes(NativeToolProgression.PreviousAssemblyHash,NativeToolProgression.PreviousMetadataHash),"Verified previous build retains its own table");
   Check(!NativeToolProgression.SupportedHashes(NativeToolProgression.AssemblyHash,NativeToolProgression.PreviousMetadataHash)&&!NativeToolProgression.SupportedHashes(NativeToolProgression.PreviousAssemblyHash,NativeToolProgression.MetadataHash),"Cross-build native pairs fail closed");
  Check(!NativeToolProgression.SupportedHashes("unknown",NativeToolProgression.MetadataHash)&&!NativeToolProgression.SupportedHashes(NativeToolProgression.AssemblyHash,"unknown"),"Unknown or mixed hash pairs rejected");
  Bind("oldUpdate","Update");Bind("oldRake","Rake");Bind("oldVacuum","Vacuum");Bind("oldLauncher","Launcher");Bind("oldView","ViewLate");Bind("oldHold","HoldLate");
  // Offline transport fixture: no Install, Dobby, game process or installed writes.
  Property("Installed",true);Property("Policy",approved);NativeToolProgression.Observe(Player);
  Check(NativeToolProgression.HasSelection&&NativeToolProgression.CurrentTier==0,"Ready native player starts at paws");
  Check(NativeToolProgression.Shift(Player,1,2)==2&&NativeRuntime.Tool==1,"Normal public upgrade selects real family and intra-family tier");
  int selects=NativeRuntime.Selects;NativeToolProgression.SetTier(Player,1);NativeToolProgression.SetTier(Player,2);
  Check(NativeRuntime.Selects==selects,"Intra-family changes do not restart native tool or cooldown");
  Run("Rake",Player,IntPtr.Zero,IntPtr.Zero,IntPtr.Zero,IntPtr.Zero,(byte)1,IntPtr.Zero);Near(seen,10*Math.Sqrt(1.3),"Native server rake gets scaled real width");
  Run("Rake",new IntPtr(99),IntPtr.Zero,IntPtr.Zero,IntPtr.Zero,IntPtr.Zero,(byte)1,IntPtr.Zero);Near(seen,10,"Other rake owner unchanged");
  NativeToolProgression.SetTier(Player,5);Near(NativeToolProgression.RadiusForTool(2),10.4,"Ring uses selected vacuum tier");
  Run("Update",Tools,IntPtr.Zero);Near(seen,10.4,"Normal native input update sees tiered radius");
  Run("Vacuum",Player,IntPtr.Zero,.125f,(byte)1,IntPtr.Zero);Near(seen,10.4,"Native server vacuum uses same radius");
  nested=true;Run("Vacuum",Player,IntPtr.Zero,.125f,(byte)1,IntPtr.Zero);nested=false;Near(seen,10.4,"Nested callback restores local scope");
  failNative=true;try{Run("Vacuum",Player,IntPtr.Zero,.125f,(byte)1,IntPtr.Zero);}catch(Exception e){Check(e.Message=="native fixture failure","Native callback invoked once and exception preserved");}failNative=false;
  Near(NativeToolProgression.StatValue("VacRadius",8),8,"Failed callback cannot leak radius to helpers");
  NativeToolProgression.SetTier(Player,8);Run("Launcher",IntPtr.Zero,IntPtr.Zero,Player,(byte)1,(byte)0,IntPtr.Zero);Near(seen,15.6,"Native launcher uses matching tier radius");
  Run("Launcher",IntPtr.Zero,IntPtr.Zero,new IntPtr(99),(byte)1,(byte)0,IntPtr.Zero);Near(seen,12,"Other projectile owner unchanged");
  foreach(string name in new[]{"PawReach","PawDamage","BotReach","ForkDamage","VacDps","StrikeLength"})Near(NativeToolProgression.StatValue(name,123),123,"Unrelated stat unchanged: "+name);
  Near(NativeToolProgression.RadiusForTool(0),1.6,"Viewer/helper paw baseline never increases");
  Near(NativeToolProgression.RadiusForTool(9),0,"No retired flamer ring");
  NativeToolProgression.SetTier(Player,5);
  var vacuumModel=NativeRuntime.Model(View,"_vacuum");var heldVacuum=NativeRuntime.Model(Hold,"_vacuum");
  for(int frame=0;frame<5;frame++){
   Run("ViewLate",View,IntPtr.Zero);Run("HoldLate",Hold,IntPtr.Zero);
   Near(BitConverter.ToSingle(NativeRuntime.Scales[vacuumModel],0),2.6,"Visible view model grows once, no accumulation");
   Near(BitConverter.ToSingle(NativeRuntime.Scales[heldVacuum],0),2.6,"Visible third-person model matches tier");
  }
  NativeToolProgression.SetTier(Player,2);Run("ViewLate",View,IntPtr.Zero);
  Near(BitConverter.ToSingle(NativeRuntime.Scales[NativeRuntime.Model(View,"_rakeHead")],0),10*Math.Sqrt(1.3),"Rake native X width is not scaled twice");
  NativeToolProgression.Reset();Near(BitConverter.ToSingle(NativeRuntime.Scales[vacuumModel],0),2,"World detach restores original model scale");
  Check(!NativeToolProgression.HasSelection,"Detach drops only transient selection");
  NativeRuntime.Tool=3;NativeToolProgression.Observe(Player);Check(NativeToolProgression.CurrentTier==6,"Old native family migrates to rank I");
  NativeToolProgression.SetTier(Player,8);NativeToolProgression.Observe(Player);Check(NativeToolProgression.CurrentTier==8,"Repeated UI observation preserves tier");
  NativeRuntime.Tool=2;NativeToolProgression.Observe(Player);Check(NativeToolProgression.CurrentTier==3,"Native hotkey change is recognized");
  NativeRuntime.RefuseSelect=true;try{NativeToolProgression.SetTier(Player,8);throw new Exception("selection accepted");}catch(InvalidOperationException){}NativeRuntime.RefuseSelect=false;
  Check(NativeToolProgression.CurrentTier==3&&NativeRuntime.Tool==2,"Failed native selection cannot commit journal tier");
  try{NativeToolProgression.SetTier(Player,12);throw new Exception("invalid tier accepted");}catch(ArgumentOutOfRangeException){}
  WorldSetup.Ready=false;try{NativeToolProgression.Shift(Player,1,1);throw new Exception("unready accepted");}catch(InvalidOperationException){}WorldSetup.Ready=true;
  Check(!NativeToolProgression.HasSelection,"Unready worlds cannot retain an active modifier");
  NativeRuntime.Tool=2;NativeToolProgression.Observe(Player);
  GameCheckpoint.Blocked=true;
  try{NativeToolProgression.Shift(Player,1,1);throw new Exception("blocked checkpoint accepted");}catch(InvalidOperationException){}
  Near(NativeToolProgression.StatValue("VacRadius",8),8,"Blocked checkpoints have no active stat modifier");
  GameCheckpoint.Blocked=false;GameCheckpoint.PendingClose=true;
  try{NativeToolProgression.SetTier(Player,8);throw new Exception("pending close accepted");}catch(InvalidOperationException){}
  GameCheckpoint.PendingClose=false;GameCheckpoint.CloseCommitted=true;
  try{NativeToolProgression.SetTier(Player,8);throw new Exception("committed close accepted");}catch(InvalidOperationException){}
  GameCheckpoint.CloseCommitted=false;
  Property("Policy",smooth);NativeRuntime.Tool=4;NativeToolProgression.Observe(Player);NativeToolProgression.SetTier(Player,11);Near(NativeToolProgression.RadiusForTool(4),20.28,"Strike policy flows into actual aim API");
  Console.WriteLine("TOOL_PROGRESSION checks="+checks+" failures=0 (offline native transport)");
 }
}

namespace Doorstop {public static class Entrypoint {public static bool SaveIsolationReady=true;public static void Hook(IntPtr a,Delegate b,out IntPtr c){throw new Exception("Native hook forbidden in offline test");}}}
namespace TikMnG.Carrot {
 public static class GameCheckpoint {public static bool Blocked,PendingClose,CloseCommitted;}
 public static class WorldSetup {public static bool Ready=true;}
 public static class NativeRuntime {
  public static int Tool,Selects;public static bool RefuseSelect;
  public static readonly Dictionary<IntPtr,byte[]> Scales=new Dictionary<IntPtr,byte[]>();
  static readonly Dictionary<string,IntPtr> modelIds=new Dictionary<string,IntPtr>();
  public static byte[] Vector(float x,float y,float z){var bytes=new byte[12];Buffer.BlockCopy(new[]{x,y,z},0,bytes,0,12);return bytes;}
  public static IntPtr Model(IntPtr owner,string name){string key=owner+"/"+name;IntPtr value;if(!modelIds.TryGetValue(key,out value)){value=new IntPtr(200+modelIds.Count);modelIds.Add(key,value);Scales[value]=Vector(2,3,4);}return value;}
  public sealed class Arg {public object Value;public static Arg I(int v){return new Arg{Value=v};}public static Arg Ref(IntPtr v){return new Arg{Value=v};}public static Arg Bytes(byte[] v){return new Arg{Value=v};}}
  static IntPtr Box(int n){return new IntPtr(3000+n);}
  public static IntPtr Call(IntPtr obj,string name,params Arg[] args){
   switch(name){case "get_IsHost":return Box(1);case "get_Tools":return new IntPtr(12);case "get_Tool":return Box(Tool);case "Select":Selects++;if(!RefuseSelect)Tool=(int)args[0].Value;return IntPtr.Zero;
    case "get_localScale":return obj;case "set_localScale":Scales[obj]=(byte[])args[0].Value;return IntPtr.Zero;default:throw new Exception("Unexpected native call: "+name);}
  }
  public static IntPtr RefField(IntPtr obj,string name){if(name=="_tools")return new IntPtr(12);if(name=="_hold")return new IntPtr(14);return Model(obj,name);}
  public static IntPtr Static(IntPtr type,string name,params Arg[] args){if(name=="get_Local")return new IntPtr(11);if(name=="op_Implicit")return Box(1);throw new Exception("Unexpected native static: "+name);}
  public static int Byte(IntPtr obj){return (int)obj.ToInt64()-3000;}public static bool Bool(IntPtr obj){return Byte(obj)!=0;}
  public static byte[] CopyUnboxed(IntPtr obj,int size){return (byte[])Scales[obj].Clone();}
  public static IntPtr Class(string a,string b,string c){return IntPtr.Zero;}public static IntPtr MethodPointer(IntPtr a,string b,int c){throw new Exception("Native method binding forbidden in offline test");}
  public static IntPtr GetModuleHandle(string name){throw new Exception("Native module forbidden in offline test");}
  public static void Log(string message){Console.Error.WriteLine(message);}
 }
}
