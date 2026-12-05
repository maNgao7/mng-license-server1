// Offline contract harness. Compiles the REAL NativeEconomy/ModRules against
// these small runtime doubles. This exercises callbacks, not native IL2CPP ABI.
using System;
using System.Collections.Generic;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Threading;
using TikMnG.Carrot;

internal static class EconomyRegression {
 static int checks;
 static void Equal<T>(string label,T expected,T actual){checks++;if(!Object.Equals(expected,actual))throw new Exception(label+": expected "+expected+", got "+actual);}
 static void Put(int count,double value){Doorstop.Entrypoint.Invoke("Put",Fake.Player,count,value,IntPtr.Zero);}
 static void Credit(double value,int count,byte earned){Doorstop.Entrypoint.Invoke("Credit",Fake.World,value,count,earned,IntPtr.Zero);}
 static NativeEconomy.Result Tick(){return NativeEconomy.Tick(Fake.Player,Fake.World);}
 static void Success() {
  NativeEconomy.Install();Equal("install idempotent",4,Doorstop.Entrypoint.Hooks.Count);
  Equal("waiting",NativeEconomy.EconomyStatus.Waiting,NativeEconomy.Tick(IntPtr.Zero,IntPtr.Zero).Status);
  Doorstop.Entrypoint.SaveIsolationReady=false;Put(2,700);Equal("private root waits",2,Fake.Carried);Equal("wallet preserved before private root",100d,Fake.Bank);
  Doorstop.Entrypoint.SaveIsolationReady=true;
  Fake.Host=false;Equal("nonhost",NativeEconomy.EconomyStatus.NotHost,Tick().Status);Equal("nonhost basket unchanged",2,Fake.Carried);Fake.Host=true;
  Fake.CurrentWorld=IntPtr.Zero;Equal("stale world",NativeEconomy.EconomyStatus.Waiting,Tick().Status);Fake.CurrentWorld=Fake.World;
  var r=Tick();Equal("loaded basket actual sold",2L,r.Sold);Equal("loaded basket bank",102d,Fake.Bank);
  Put(1,990);Equal("instant outside station",103d,Fake.Bank);Equal("empty basket",0,Fake.Carried);
  Put(3,Double.NaN);Credit(Double.PositiveInfinity,7,1); // helper delivery uses actual count
  r=Tick();Equal("put and helper actual delta",11L,r.Sold);Equal("session total",13L,r.TotalSold);Equal("exact bank",113d,Fake.Bank);
  Equal("no replay",0L,Tick().Sold);Equal("normal status",NativeEconomy.EconomyStatus.Ready,r.Status);
  int saves=Fake.Saves;
  foreach(double bonus in new[]{50d,Double.NaN,Double.PositiveInfinity})Credit(bonus,0,1);
  Equal("no bonus coins",113d,Fake.Bank);Equal("no bonus saves",saves,Fake.Saves);
  Doorstop.Entrypoint.Invoke("StateOrder",Fake.Content,IntPtr.Zero);
  Doorstop.Entrypoint.Invoke("Progress",Fake.Content,(byte)4,100d,IntPtr.Zero);
  Equal("native order path disabled",0,Fake.OrderCalls);Equal("saved order index untouched",6,Fake.OrderIndex);
  Credit(-20,0,0);Credit(9,0,0);Equal("native spend and refund",102d,Fake.Bank);Equal("no sales from costs/refunds",0L,Tick().Sold);
  Fake.Server=false;Credit(100,5,1);Equal("client cannot credit",102d,Fake.Bank);Equal("client has no sold count",0L,Tick().Sold);Fake.Server=true;
  Equal("native save requests per committed sale",4,Fake.Saves);
  Exception threadError=null;var t=new Thread(delegate(){try{Tick();}catch(Exception e){threadError=e;}});t.Start();t.Join();Equal("tick is main thread only",true,threadError is InvalidOperationException);
 }
 static void Failure(string mode) {
  Fake.Mode=mode;
  if(mode=="precision")Fake.Bank=9007199254740992d;
  Put(1,999);
  var r=Tick();Equal("failure visible",NativeEconomy.EconomyStatus.Failed,r.Status);
  bool paid=mode=="after"||mode=="save";
  Equal("paid or restored basket",paid?0:1,Fake.Carried);
  Equal("actual confirmed sales",paid?1L:0L,r.Sold);
  Equal("original native wallet",mode=="precision"?9007199254740992d:paid?101d:100d,Fake.Bank);
  int calls=Fake.CreditCalls;
  Fake.Mode="";Equal("failure never replays",0L,Tick().Sold);Equal("no retry native credit",calls,Fake.CreditCalls);
 }
 public static int Main(string[] args) {
  try{NativeEconomy.Install();if(args.Length==0||args[0]=="success")Success();else Failure(args[0]);Console.WriteLine("CARROT_ECONOMY mode={0} checks={1} failures=0",args.Length==0?"success":args[0],checks);return 0;}
  catch(Exception e){Console.Error.WriteLine(e);return 1;}
 }
}

internal static class Fake {
 public static readonly IntPtr Player=new IntPtr(100),World=new IntPtr(101),Content=new IntPtr(102),Wallet=new IntPtr(103);
 public static IntPtr CurrentWorld=World;
 public static double Bank=100,BagValue;
 public static int Carried,Saves,OrderCalls,OrderIndex=6,CreditCalls;
 public static bool Host=true,Server=true;
 public static string Mode="";
 public static void NativePut(IntPtr player,int count,double value,IntPtr method){Carried+=count;BagValue+=value;}
 public static void NativeCredit(IntPtr world,double value,int count,byte earned,IntPtr method){CreditCalls++;if(Mode=="before")throw new Exception("credit before mutation");Bank+=value;if(Mode=="after")throw new Exception("credit after mutation");}
 public static void NativeStateOrder(IntPtr content,IntPtr method){OrderCalls++;OrderIndex++;Bank+=100;}
 public static void NativeProgress(IntPtr content,byte kind,double amount,IntPtr method){OrderCalls++;OrderIndex++;Bank+=100;}
}
namespace Doorstop {
 public static class Entrypoint {
  public static bool SaveIsolationReady=true;
  public static readonly Dictionary<string,Delegate> Hooks=new Dictionary<string,Delegate>();
  static readonly List<Delegate> originals=new List<Delegate>();
  public static void Hook(IntPtr pointer,Delegate replacement,out IntPtr original) {
   string name=NativeRuntime.Names[pointer];Hooks.Add(name,replacement);
   Delegate fn=Delegate.CreateDelegate(replacement.GetType(),typeof(Fake).GetMethod("Native"+name));originals.Add(fn);
   original=Marshal.GetFunctionPointerForDelegate(fn);
  }
  public static void Invoke(string name,params object[] args){Hooks[name].DynamicInvoke(args);}
 }
}
namespace TikMnG.Carrot {
 public static class NativeRuntime {
  public static readonly Dictionary<IntPtr,string> Names=new Dictionary<IntPtr,string>();
  static readonly Dictionary<string,IntPtr> targets=new Dictionary<string,IntPtr>();
  static readonly Dictionary<IntPtr,object> boxed=new Dictionary<IntPtr,object>();
  static long next=1000;
  static IntPtr Box(object value){var p=new IntPtr(next++);boxed[p]=value;return p;}
  public static IntPtr Class(string asm,string ns,string name){return new IntPtr(name=="NetPlayer"?1:name=="NetWorld"?2:name=="SaveSystem"?3:4);}
  public static IntPtr Method(IntPtr type,string name,int count){return MethodPointer(type,name,count);}
  public static IntPtr MethodPointer(IntPtr type,string name,int count){IntPtr p;if(!targets.TryGetValue(name,out p)){p=new IntPtr(next++);targets.Add(name,p);Names.Add(p,name);}return p;}
  public static void Log(string text){}
  public static bool Bool(IntPtr p){return (bool)boxed[p];}
  public static int Int(IntPtr p){return (int)boxed[p];}
  public static double Double(IntPtr p){return (double)boxed[p];}
  public static IntPtr RefField(IntPtr obj,string name){if(obj==Fake.World&&name=="_bank")return Fake.Wallet;throw new Exception("Unexpected field "+name);}
  public static IntPtr Static(IntPtr type,string name,params Arg[] args){try{if(name=="get_Instance")return Fake.CurrentWorld;if(name=="SaveSoon"){Fake.Saves++;if(Fake.Mode=="save")throw new Exception("save failed");return IntPtr.Zero;}throw new Exception("Unexpected static "+name);}finally{foreach(var a in args)a.Dispose();}}
  public static IntPtr Call(IntPtr obj,string name,params Arg[] args) {
   try {
    if(name=="get_Carried")return Box(Fake.Carried);
    if(name=="get_IsHost")return Box(Fake.Host);
    if(name=="get_IsServerInitialized")return Box(Fake.Server);
    if(name=="get_Value"&&obj==Fake.Wallet)return Box(Fake.Bank);
    if(name=="ServerTakeAll"){
     int taken=Fake.Carried;Marshal.WriteInt32(args[0].Pointer,taken);Marshal.Copy(BitConverter.GetBytes(Fake.BagValue),0,args[1].Pointer,8);Fake.Carried=0;Fake.BagValue=0;
     if(Fake.Mode=="take")throw new Exception("take failed after output");return Box(taken>0);
    }
    if(name=="Credit"){Doorstop.Entrypoint.Invoke(name,obj,ReadDouble(args[0]),Marshal.ReadInt32(args[1].Pointer),Marshal.ReadByte(args[2].Pointer),IntPtr.Zero);return IntPtr.Zero;}
    throw new Exception("Unexpected call "+name);
   }finally{foreach(var a in args)a.Dispose();}
  }
  static double ReadDouble(Arg arg){return (double)Marshal.PtrToStructure(arg.Pointer,typeof(double));}
  public sealed class Arg:IDisposable {
   public IntPtr Pointer;bool owned;
   public static Arg Ref(IntPtr p){return new Arg{Pointer=p};}
   static Arg Bytes(byte[] b){var a=new Arg{Pointer=Marshal.AllocHGlobal(b.Length),owned=true};Marshal.Copy(b,0,a.Pointer,b.Length);return a;}
   public static Arg I(int n){return Bytes(BitConverter.GetBytes(n));}
   public static Arg D(double n){return Bytes(BitConverter.GetBytes(n));}
   public static Arg B(bool n){return Bytes(new[]{n?(byte)1:(byte)0});}
   public void Dispose(){if(owned){Marshal.FreeHGlobal(Pointer);owned=false;}}
  }
 }
}
