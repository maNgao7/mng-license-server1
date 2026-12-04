using System;
using System.Collections.Generic;
using System.Reflection;
using System.Runtime.InteropServices;
using TikMnG.Carrot;

// Strict offline native transport. No replacement encounter scheduler or blast.
internal static class NativeCreaturesRegression {
 internal static readonly Dictionary<string,Delegate> Hooks=new Dictionary<string,Delegate>();
 internal static readonly List<Delegate> Originals=new List<Delegate>();
 internal static int SpawnCalls,TickCalls;
 internal static int BlastCalls,ProbeIndex;
 internal static bool ProbeShielded;
 internal static byte Done;
 internal static bool ThrowAfterInsert;
 static int checks;
 static void Check(bool ok,string message){checks++;if(!ok)throw new Exception(message);}
 internal static IntPtr OriginalSpawn(IntPtr self,byte kind,IntPtr dir,IntPtr target,byte force,IntPtr method){
  SpawnCalls++;int boomers=0;foreach(var c in NativeRuntime.All)if(NativeRuntime.Kinds[c]==0)boomers++;
  if(kind==0&&boomers>=3&&force==0)return IntPtr.Zero;
  int id=NativeRuntime.Next++;var created=(IntPtr)(1000+id);
  NativeRuntime.Ids[created]=id;NativeRuntime.Kinds[created]=kind;NativeRuntime.Targets[created]=target;NativeRuntime.All.Add(created);
  if(ThrowAfterInsert){ThrowAfterInsert=false;throw new Exception("native scream failed after insertion");}
  return created;
 }
 internal static byte OriginalTick(IntPtr self,IntPtr creature,float dt,IntPtr method){TickCalls++;return Done;}
 internal static void OriginalBlast(IntPtr self,IntPtr creature,IntPtr method){BlastCalls++;ProbeShielded=NativeCreatures.ProtectsFromCurrentBlast(ProbeIndex);}
 static bool Blast(IntPtr creature,int index){ProbeIndex=index;Hooks["OnBoomerExploded"].DynamicInvoke((IntPtr)2,creature,IntPtr.Zero);return ProbeShielded;}
 static IntPtr Ambient(byte kind){return (IntPtr)Hooks["Spawn"].DynamicInvoke((IntPtr)20,kind,IntPtr.Zero,(IntPtr)4,(byte)0,IntPtr.Zero);}
 static byte OwnerTick(IntPtr c){byte done=(byte)Hooks["TickBoomer"].DynamicInvoke((IntPtr)20,c,.02f,IntPtr.Zero);if(done!=0)NativeRuntime.All.Remove(c);return done;}
 static void Clear(){NativeRuntime.All.Clear();NativeCreatures.Reset();}
 public static int Main(){
  try{
   NativeCreatures.Install();NativeCreatures.Install();Check(Hooks.Count==3,"idempotent native hooks");
   var natural=Ambient(0);Check(natural==IntPtr.Zero&&SpawnCalls==0&&NativeCreatures.AmbientSuppressed==1,"random harvest boomer is suppressed without native insertion");
   natural=OriginalSpawn((IntPtr)20,0,IntPtr.Zero,(IntPtr)4,0,IntPtr.Zero);
   Done=0;Check(OwnerTick(natural)==0&&TickCalls==1,"natural boomer runs native Wake/Run/Fuse instead of early retirement");
   Done=1;Check(OwnerTick(natural)==1&&TickCalls==2,"native terminal result returned to native owner for removal");
   Check(Ambient(1)!=IntPtr.Zero&&Ambient(2)!=IntPtr.Zero,"native wanderer and clover spawn unchanged");
   NativeCreatures.Reset();Check(Ambient(0)==IntPtr.Zero,"world detach does not re-enable random harvest boomers");
   natural=OriginalSpawn((IntPtr)20,0,IntPtr.Zero,(IntPtr)4,0,IntPtr.Zero);Done=0;int ticks=TickCalls;OwnerTick(natural);
   Check(TickCalls==ticks+1,"already existing native boomer tick remains valid");
   Clear();var gift=NativeCreatures.Spawn((IntPtr)4,(IntPtr)1);
   Check(gift.Success&&gift.NativeId==NativeRuntime.Next-1&&NativeRuntime.All.Count==1,"gift spawn confirmed by native ID/kind/target and actual list insertion");
   ticks=TickCalls;OwnerTick(NativeRuntime.All[0]);Check(TickCalls==ticks+1,"gift uses same original native behavior");
   Check(NativeCreatures.Spawn((IntPtr)4,(IntPtr)1).Success&&NativeCreatures.Spawn((IntPtr)4,(IntPtr)1).Success,"three real gift boomers supported");
   int attempts=SpawnCalls;Check(!NativeCreatures.Spawn((IntPtr)4,(IntPtr)1).Success&&SpawnCalls==attempts&&NativeRuntime.All.Count==3,"full gift capacity cannot fabricate a creature");
   Done=1;foreach(var c in NativeRuntime.All.ToArray())OwnerTick(c);
   Check(NativeCreatures.Spawn((IntPtr)4,(IntPtr)1).Success,"completed native creature frees manual capacity");
   Clear();for(int i=0;i<3;i++)OriginalSpawn((IntPtr)20,0,IntPtr.Zero,(IntPtr)4,0,IntPtr.Zero);attempts=SpawnCalls;
   Check(!NativeCreatures.Spawn((IntPtr)4,(IntPtr)1).Success&&NativeRuntime.All.Count==3&&SpawnCalls==attempts+1,"gift respects real shared native cap occupied by natural encounters");
   Clear();ThrowAfterInsert=true;attempts=SpawnCalls;gift=NativeCreatures.Spawn((IntPtr)4,(IntPtr)1);
   Check(gift.Success&&NativeRuntime.All.Count==1&&SpawnCalls==attempts+1,"post-insert native error counts proven gift once and does not replay spawn");
   attempts=SpawnCalls;NativeRuntime.Host=false;
   Check(!NativeCreatures.Spawn((IntPtr)4,(IntPtr)1).Success,"remote host guard");NativeRuntime.Host=true;
   Check(!NativeCreatures.Spawn((IntPtr)4,(IntPtr)99).Success&&SpawnCalls==attempts,"inactive world rejected without mutation");
   Clear();
   var shield=new NativeCreatures.PlantingShield();
   Check(NativeCreatures.Spawn((IntPtr)4,(IntPtr)1,shield).Success,"combined boomer uses the native spawn");
   IntPtr combined=NativeRuntime.All[0];shield.Record(101);shield.Record(102);
   var ambient=OriginalSpawn((IntPtr)20,0,IntPtr.Zero,(IntPtr)4,0,IntPtr.Zero);
   Check(Blast(combined,101),"this event's planted slot is protected");
   Check(!Blast(combined,201),"ordinary carrots in the same explosion remain damageable");
   Check(!Blast(ambient,101),"a different boomer is not shielded");
   Check(!NativeCreatures.ProtectsFromCurrentBlast(101),"scope ends before other native harvesting");
   NativeCreatures.ForgetProtectedPlot(101);
   Check(!Blast(combined,101)&&Blast(combined,102),"removed and replanted slot no longer belongs to the event");
   Done=1;OwnerTick(combined);
   Check(!Blast(combined,102),"ended creature cannot retain a shield");
   Check(NativeCreatures.Spawn((IntPtr)4,(IntPtr)1,new NativeCreatures.PlantingShield(true)).Success,"recovered combined series can still explode");
   Check(Blast(NativeRuntime.All[1],888),"recovered explosion with no slot provenance preserves crops");
   Check(BlastCalls==7,"all blasts call through to native effects and knockback");
   Console.WriteLine("NativeCreatures: {0} checks passed (offline native seam; random timing/blast/ABI unverified).",checks);return 0;
  }catch(Exception e){Console.Error.WriteLine(e);return 1;}
 }
}
namespace Doorstop {
 public static class Entrypoint {
  public static void Hook(IntPtr target,Delegate replacement,out IntPtr original){
   string name=target==(IntPtr)100?"Spawn":target==(IntPtr)101?"TickBoomer":"OnBoomerExploded";
   if(NativeCreaturesRegression.Hooks.ContainsKey(name))throw new Exception("duplicate detour");
   NativeCreaturesRegression.Hooks[name]=replacement;
   var method=typeof(NativeCreaturesRegression).GetMethod(name=="Spawn"?"OriginalSpawn":name=="TickBoomer"?"OriginalTick":"OriginalBlast",BindingFlags.Static|BindingFlags.NonPublic);
   var native=Delegate.CreateDelegate(replacement.GetType(),method);NativeCreaturesRegression.Originals.Add(native);
   original=Marshal.GetFunctionPointerForDelegate(native);
  }
 }
}
namespace TikMnG.Carrot {
 public static class NativeHelpers {public static byte[] NearPoint(byte[] position){return position;}}
 public static class NativeRuntime {
  public sealed class Arg {
   public int Number;public IntPtr Pointer;public byte[] Data;public bool Flag;
   public static Arg I(int x){return new Arg{Number=x};}public static Arg Ref(IntPtr x){return new Arg{Pointer=x};}
   public static Arg Bytes(byte[] x){return new Arg{Data=x};}public static Arg B(bool x){return new Arg{Flag=x};}
  }
  public static readonly List<IntPtr> All=new List<IntPtr>();
  public static readonly Dictionary<IntPtr,int> Ids=new Dictionary<IntPtr,int>();
  public static readonly Dictionary<IntPtr,byte> Kinds=new Dictionary<IntPtr,byte>();
  public static readonly Dictionary<IntPtr,IntPtr> Targets=new Dictionary<IntPtr,IntPtr>();
  public static int Next=1;public static bool Host=true;
  public static IntPtr Class(string assembly,string ns,string name){return name=="Wildlife"?(IntPtr)10:name=="NetContent"?(IntPtr)11:(IntPtr)12;}
  public static IntPtr Method(IntPtr t,string n,int count){return (IntPtr)50;}
  public static IntPtr MethodPointer(IntPtr t,string n,int count){if(n=="Spawn"&&count==4)return (IntPtr)100;if(n=="TickBoomer"&&count==2)return (IntPtr)101;if(n=="OnBoomerExploded"&&count==1&&t==(IntPtr)11)return (IntPtr)102;throw new Exception("wrong ABI");}
  public static IntPtr Static(IntPtr t,string n){if(n!="get_Instance")throw new Exception(n);return t==(IntPtr)11?(IntPtr)2:t==(IntPtr)12?(IntPtr)1:IntPtr.Zero;}
  public static IntPtr RefField(IntPtr p,string n){if(p==(IntPtr)2&&n=="_wild")return (IntPtr)20;if(n=="Target")return Targets[p];throw new Exception(n);}
  public static byte[] ReadField(IntPtr p,string n,int size){if(p==(IntPtr)20&&n=="_nextId")return BitConverter.GetBytes(Next);if(n=="Id")return BitConverter.GetBytes(Ids[p]);if(n=="Kind")return new[]{Kinds[p]};throw new Exception(n);}
  public static IntPtr Call(IntPtr p,string n,params Arg[] args){
   if(n=="get_IsHost")return Host?(IntPtr)1:IntPtr.Zero;
   if(n=="get_transform")return (IntPtr)30;if(n=="get_position")return (IntPtr)31;
   if(p==(IntPtr)20){
    if(n=="get_All")return (IntPtr)21;
    if(n=="Find"){foreach(var c in All)if(Ids[c]==args[0].Number)return c;return IntPtr.Zero;}
    if(n=="Spawn")return (IntPtr)NativeCreaturesRegression.Hooks["Spawn"].DynamicInvoke(p,(byte)args[0].Number,IntPtr.Zero,args[2].Pointer,(byte)(args[3].Flag?1:0),IntPtr.Zero);
   }
   if(p==(IntPtr)21){if(n=="get_Count")return (IntPtr)All.Count;if(n=="get_Item")return All[args[0].Number];}
   throw new Exception("Unexpected native call "+p+" "+n);
  }
  public static int Int(IntPtr p){return p.ToInt32();}public static bool Bool(IntPtr p){return p!=IntPtr.Zero;}
  public static byte[] CopyUnboxed(IntPtr p,int size){return new byte[size];}public static void Log(string text){}
 }
}
