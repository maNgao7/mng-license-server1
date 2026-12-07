using System;
using System.Collections.Generic;
using System.Reflection;
using System.Runtime.InteropServices;
using TikMnG.Carrot;

// Real NativeSpecialHarvest over a strict offline native transport seam.
// Checks the native harvest -> Put boundary, not Unity ABI, sale or visuals.
internal static class NativeSpecialHarvestRegression {
 internal static Delegate Hook,Original;
 internal static int OriginalCalls; internal static byte LastGolden;
 static int checks;
 static readonly IntPtr Player=(IntPtr)4,Field=(IntPtr)2;
 static void Check(bool ok,string name){checks++;if(!ok)throw new Exception(name);}
#if GIANT_GOLDEN_ABI
 internal static void OriginalGiant(IntPtr self,IntPtr player,IntPtr ground,double value,byte golden,IntPtr method){OriginalCalls++;LastGolden=golden;}
#else
 internal static void OriginalGiant(IntPtr self,IntPtr player,IntPtr ground,double value,IntPtr method){OriginalCalls++;}
 #endif
 internal static void InvokeGiant(IntPtr self,IntPtr player,IntPtr ground,double value){
#if GIANT_GOLDEN_ABI
 Hook.DynamicInvoke(self,player,ground,value,(byte)1,IntPtr.Zero);
#else
 Hook.DynamicInvoke(self,player,ground,value,IntPtr.Zero);
#endif
 }
 static void Tick(){NativeRuntime.Frame++;NativeSpecialHarvest.Tick(Player,Field);}
 static void Add(int id,int kind,float x,float y,float z){NativeRuntime.Candidates.Add(id);NativeRuntime.Kind[id]=kind;NativeRuntime.Grown[id]=true;NativeRuntime.Points[id]=NativeRuntime.Vector(x,y,z);}
 static void Clear(){NativeRuntime.Candidates.Clear();NativeRuntime.Attempts.Clear();NativeRuntime.Kind.Clear();NativeRuntime.Grown.Clear();NativeRuntime.Points.Clear();NativeRuntime.Frozen.Clear();NativeSpecialHarvest.Reset();}
 public static int Main(){
  try{
   NativeSpecialHarvest.Install();NativeSpecialHarvest.Install();Check(NativeRuntime.Hooks==1,"idempotent single giant-output hook");
   Add(1,0,0,0,0);Add(2,1,1,0,0);Add(3,2,0,0,1);Add(4,1,0,3,0);Add(5,2,20,0,0);
   Add(6,1,float.NaN,0,0);Add(7,1,0,0,0);NativeRuntime.Grown[7]=false;
   var samples=NativeSpecialHarvest.FindNearby(Field,Player);
   Check(samples.Count==3&&samples[0].Index==2&&samples[0].NativeKind==1&&samples[0].Kind=="Golden"&&samples[0].X==1f&&samples[0].Distance==1d,"QA reports verified real Golden index and native Ground coordinates");
   Check(samples[samples.Count-1].Index==3&&samples[samples.Count-1].Kind=="Giant"&&samples[samples.Count-1].Grown,"QA reports nearest verified native Giant");
   Check(NativeRuntime.Puts.Count==0&&NativeRuntime.Attempts.Count==0&&GameCheckpoint.Changes==0,"QA discovery is read-only without harvest, sale or checkpoint changes");
   Tick();
   Check(NativeRuntime.Attempts.Count==2&&NativeRuntime.Attempts[0]==2&&NativeRuntime.Attempts[1]==3,"walking harvests actual grown Golden/Giant only within 3D reach");
   Check(NativeRuntime.Grown[1]&&NativeRuntime.Grown[4]&&NativeRuntime.Grown[5],"ordinary carrots and elevated/distant specials remain");
   Check(NativeSpecialHarvest.TotalHarvested==2&&GameCheckpoint.Changes==1,"real two-slot removal reported once");
   Check(NativeRuntime.Puts.Count==2&&NativeRuntime.Puts[0]==1&&NativeRuntime.Puts[1]==NativeRuntime.GiantCount,"native giant bundle quantity enters Put without creating carry object");
   Check(OriginalCalls==0,"no local giant object ever handed to carry system");
   int calls=NativeRuntime.Attempts.Count;NativeSpecialHarvest.Tick(Player,Field);Check(NativeRuntime.Attempts.Count==calls,"duplicate same-frame tick does no work");
   Tick();Check(NativeRuntime.Attempts.Count==calls&&GameCheckpoint.Changes==1,"removed slots cannot be harvested or credited twice");
   Clear();Add(8,2,0,0,0);
   GameCheckpoint.Blocked=true;Tick();GameCheckpoint.Blocked=false;
   GameCheckpoint.PendingClose=true;Tick();GameCheckpoint.PendingClose=false;
   GameCheckpoint.CloseCommitted=true;Tick();GameCheckpoint.CloseCommitted=false;
   WorldSetup.Ready=false;Tick();WorldSetup.Ready=true;
   Doorstop.Entrypoint.SaveIsolationReady=false;Tick();Doorstop.Entrypoint.SaveIsolationReady=true;
   NativeRuntime.Host=false;Tick();NativeRuntime.Host=true;
   NativeRuntime.Server=false;Tick();NativeRuntime.Server=true;
   NativeRuntime.ActiveField=(IntPtr)9;Tick();NativeRuntime.ActiveField=Field;
   Check(NativeRuntime.Attempts.Count==0,"unready, mismatched, remote, closing and blocked worlds cannot mutate");
   Tick();Check(!NativeRuntime.Grown[8],"eligible world resumes without replay state");
   Clear();for(int i=0;i<20;i++)Add(20+i,1,0,0,0);
   long before=NativeSpecialHarvest.TotalHarvested;Tick();Check(NativeRuntime.Attempts.Count==8&&NativeSpecialHarvest.TotalHarvested-before==8,"native harvest work bounded to eight slots per frame");
   Clear();for(int i=0;i<130;i++)Add(100+i,0,0,0,0);Add(230,2,0,0,0);
   Tick();Check(NativeRuntime.Attempts.Count==0,"candidate scan bounded");Tick();Check(NativeRuntime.Attempts.Count==1,"rotating candidate scan cannot starve later special slots");
   Clear();Add(300,2,0,0,0);NativeRuntime.Frozen.Add(300);before=NativeSpecialHarvest.TotalHarvested;
   Tick();Check(NativeRuntime.Grown[300]&&NativeSpecialHarvest.TotalHarvested==before,"native Damage rejection cannot fabricate a harvest");
   Clear();Add(301,1,0,0,0);NativeRuntime.ThrowAfterHarvest=true;int changed=GameCheckpoint.Changes;
   Tick();NativeRuntime.ThrowAfterHarvest=false;
   Check(!NativeRuntime.Grown[301]&&GameCheckpoint.Changes==changed+1,"post-commit native failure still dirties actual removal checkpoint");
   calls=NativeRuntime.Puts.Count;Tick();Check(NativeRuntime.Puts.Count==calls,"post-commit failure is never retried");
   Clear();Add(302,2,0,0,0);NativeRuntime.ThrowAfterPut=true;calls=NativeRuntime.Puts.Count;
   Tick();NativeRuntime.ThrowAfterPut=false;Tick();
   Check(NativeRuntime.Puts.Count==calls+1&&OriginalCalls==0,"failed Put callback cannot duplicate reward or fall back to held giant");
   InvokeGiant((IntPtr)3,(IntPtr)5,IntPtr.Zero,7d);
   InvokeGiant((IntPtr)99,Player,IntPtr.Zero,7d);
   #if GIANT_GOLDEN_ABI
   Check(LastGolden==1,"new golden flag preserved in remote fallback ABI");
#endif
   Check(OriginalCalls==2,"remote player and foreign carry owner keep native behavior");
   Console.WriteLine("NativeSpecialHarvest: {0} checks passed (offline native seam; game/sales/ABI unverified).",checks);return 0;
  }catch(Exception e){Console.Error.WriteLine(e);return 1;}
 }
}
namespace Doorstop {
 public static class Entrypoint {
  public static bool SaveIsolationReady=true;
  public static void Hook(IntPtr target,Delegate replacement,out IntPtr original){
   NativeRuntime.Hooks++;NativeSpecialHarvestRegression.Hook=replacement;
   NativeSpecialHarvestRegression.Original=Delegate.CreateDelegate(replacement.GetType(),typeof(NativeSpecialHarvestRegression).GetMethod("OriginalGiant",BindingFlags.Static|BindingFlags.NonPublic));
   original=Marshal.GetFunctionPointerForDelegate(NativeSpecialHarvestRegression.Original);
  }
 }
}
namespace TikMnG.Carrot {
 public static class WorldSetup {public static bool Ready=true;}
 public static class GameCheckpoint {public static bool Blocked,PendingClose,CloseCommitted;public static int Changes;public static void Changed(){Changes++;}}
 public static class NativeRuntime {
  public sealed class Arg {
   public IntPtr Pointer;public int Number;public float Float;public double Double;public bool Flag;
   public static Arg I(int v){return new Arg{Number=v};}public static Arg F(float v){return new Arg{Float=v};}public static Arg D(double v){return new Arg{Double=v};}
   public static Arg B(bool v){return new Arg{Flag=v};}public static Arg Ref(IntPtr v){return new Arg{Pointer=v};}public static Arg Bytes(byte[] v){return new Arg();}
  }
  public static readonly List<int> Candidates=new List<int>(),Query=new List<int>(),Attempts=new List<int>(),Puts=new List<int>();
  public static readonly Dictionary<int,int> Kind=new Dictionary<int,int>();
  public static readonly Dictionary<int,bool> Grown=new Dictionary<int,bool>();
  public static readonly Dictionary<int,IntPtr> Points=new Dictionary<int,IntPtr>();
  public static readonly Dictionary<IntPtr,byte[]> Vectors=new Dictionary<IntPtr,byte[]>();
  public static readonly HashSet<int> Frozen=new HashSet<int>();
  public static int Frame,Hooks,GiantCount=25;static int vector=1000;
  public static bool Host=true,Server=true,ThrowAfterHarvest,ThrowAfterPut;
  public static IntPtr ActiveField=(IntPtr)2;
  public static IntPtr Vector(float x,float y,float z){var p=(IntPtr)(vector++);var data=new byte[12];Buffer.BlockCopy(new[]{x,y,z},0,data,0,12);Vectors[p]=data;return p;}
  public static IntPtr Class(string a,string ns,string n){return n=="NetWorld"?(IntPtr)101:n=="CarrotField"?(IntPtr)102:n=="NetCarry"?(IntPtr)103:n=="Time"?(IntPtr)104:n=="Logistics"?(IntPtr)105:(IntPtr)106;}
  public static IntPtr Method(IntPtr t,string n,int count){return (IntPtr)200;}
  public static IntPtr MethodPointer(IntPtr t,string n,int count){if(t!=(IntPtr)103||n!="ServerGiantPulled"||count!=
#if GIANT_GOLDEN_ABI
  4
#else
  3
#endif
  )throw new Exception("wrong hook");return (IntPtr)201;}
  public static IntPtr Static(IntPtr t,string n,params Arg[] args){
   if(n=="get_frameCount")return (IntPtr)Frame;if(n=="get_GiantCarrots")return (IntPtr)GiantCount;
   if(n=="get_Instance")return t==(IntPtr)101?(IntPtr)1:t==(IntPtr)102?ActiveField:t==(IntPtr)103?(IntPtr)3:IntPtr.Zero;
   throw new Exception("Unexpected static "+n);
  }
  public static IntPtr Call(IntPtr obj,string name,params Arg[] args){
   if(name=="get_IsHost")return Host&&obj==(IntPtr)4?(IntPtr)1:IntPtr.Zero;
   if(name=="get_IsServerInitialized")return Server?(IntPtr)1:IntPtr.Zero;
   if(name=="get_transform")return (IntPtr)12;if(name=="get_position")return Vector(0,0,0);
   if(obj==(IntPtr)10){if(name=="Clear"){Query.Clear();return IntPtr.Zero;}if(name=="get_Count")return (IntPtr)Query.Count;if(name=="get_Item")return (IntPtr)Query[args[0].Number];}
   if(obj==(IntPtr)2){
    if(name=="NearestGolden"){foreach(int id in Candidates){if(Kind[id]==1&&Grown[id]&&Query.Count<args[2].Number)Query.Add(id);}return IntPtr.Zero;}
    if(name=="NearestGiant"){foreach(int id in Candidates)if(Kind[id]==2&&Grown[id])return (IntPtr)id;return (IntPtr)(-1);}
    if(name=="QueryRadius"){if(args[1].Float!=2f||!args[3].Flag||args[4].Flag||args[5].Flag)throw new Exception("native query semantics");Query.AddRange(Candidates);return IntPtr.Zero;}
    int i=args[0].Number;if(name=="Kind")return (IntPtr)Kind[i];if(name=="IsGrown")return Grown[i]?(IntPtr)1:IntPtr.Zero;if(name=="Ground")return Points[i];
   }
   if(obj==(IntPtr)4&&name=="ServerHarvest"){
    int i=args[0].Number;Attempts.Add(i);if(args[2].Number!=10||args[1].Float!=1000000f)throw new Exception("wrong native harvest route");
    if(!Grown[i]||Frozen.Contains(i))return IntPtr.Zero;Grown[i]=false;
    if(Kind[i]==2)NativeSpecialHarvestRegression.InvokeGiant((IntPtr)3,obj,Points[i],500d);
    else Call(obj,"Put",Arg.I(1),Arg.D(10));
    if(ThrowAfterHarvest)throw new Exception("after native harvest commit");return IntPtr.Zero;
   }
   if(obj==(IntPtr)4&&name=="Put"){Puts.Add(args[0].Number);if(ThrowAfterPut)throw new Exception("after native Put commit");return IntPtr.Zero;}
   throw new Exception("Unexpected mutation/call "+obj+" "+name);
  }
  public static IntPtr RefField(IntPtr p,string n){if(n!="_patch")throw new Exception(n);return (IntPtr)20;}
  public static IntPtr TypeOf(IntPtr p){return (IntPtr)21;}public static IntPtr New(IntPtr t){return (IntPtr)10;}
  public static int Int(IntPtr p){return p.ToInt32();}public static int Byte(IntPtr p){return Int(p);}public static bool Bool(IntPtr p){return p!=IntPtr.Zero;}
  public static byte[] CopyUnboxed(IntPtr p,int count){return Vectors[p];}public static void Log(string text){}
 }
}
