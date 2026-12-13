using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Threading;
using N=TikMnG.Carrot.NativeRuntime;
using A=TikMnG.Carrot.NativeRuntime.Arg;

namespace TikMnG.Carrot {
 // Pinned metadata108 / GameAssembly 8f480fe6...c758. Golden=1 is the
 // metallic-looking carrot in this build; there is no separate Metal kind.
 // Bootstrap.Install; GameControl.Tick(player,field) after checkpoint entry;
 // Reset at world detach. No field/HP/carry-list/bank writes or fake stock.
 public static class NativeSpecialHarvest {
  public const float WalkRadius=2f;
  public const int MaxHarvestsPerTick=8,MaxCandidatesPerTick=128;
  const byte Golden=1,Giant=2,Pickup=10;
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
  delegate void GiantFn(IntPtr self,IntPtr player,IntPtr ground,double value,IntPtr method);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
  delegate void GiantGoldenFn(IntPtr self,IntPtr player,IntPtr ground,double value,byte golden,IntPtr method);
  static GiantFn giantHook,oldGiant;
  static GiantGoldenFn goldenHook,oldGolden;
  static IntPtr worldType,fieldType,carryType,timeType,logisticsType,list,trackedField;
  static readonly object installLock=new object();
  static bool attempted,installed;
  static int thread,lastFrame=-1,cursor,errors;
  public static bool Installed {get{return installed;}}
  public static long TotalHarvested {get;private set;}
  public static string Status {get;private set;}
  public sealed class Sample {
   public int Index {get;internal set;}
   public int NativeKind {get;internal set;}
   public string Kind {get;internal set;}
   public bool Grown {get;internal set;}
   public float X {get;internal set;}
   public float Y {get;internal set;}
   public float Z {get;internal set;}
   public double Distance {get;internal set;}
  }
  public static void Install(){
   lock(installLock){
    if(installed)return;
    if(attempted)throw new InvalidOperationException("NativeSpecialHarvest installation previously failed.");
    attempted=true;
    worldType=N.Class("CarrotPlanet.dll","CarrotPlanet.Net","NetWorld");
    fieldType=N.Class("CarrotPlanet.dll","CarrotPlanet","CarrotField");
    carryType=N.Class("CarrotPlanet.dll","CarrotPlanet.Net","NetCarry");
    logisticsType=N.Class("CarrotPlanet.dll","CarrotPlanet","Logistics");
    timeType=N.Class("UnityEngine.CoreModule.dll","UnityEngine","Time");
    var playerType=N.Class("CarrotPlanet.dll","CarrotPlanet.Net","NetPlayer");
    try{N.Method(fieldType,"QueryRadius",7);}catch(Exception){N.Method(fieldType,"QueryRadius",6);}
    N.Method(fieldType,"Kind",1);N.Method(fieldType,"IsGrown",1);
    N.Method(fieldType,"Ground",1);N.Method(playerType,"ServerHarvest",3);N.Method(playerType,"Put",2);
    N.Method(logisticsType,"get_GiantCarrots",0);
    // Build27208859 adds the golden flag; keep the older ABI independently.
    IntPtr target;bool goldenAbi;
    try{target=N.MethodPointer(carryType,"ServerGiantPulled",4);goldenAbi=true;}
    catch{target=N.MethodPointer(carryType,"ServerGiantPulled",3);goldenAbi=false;}
    IntPtr original;
    if(goldenAbi){goldenHook=GiantPulledGolden;Doorstop.Entrypoint.Hook(target,goldenHook,out original);oldGolden=(GiantGoldenFn)Marshal.GetDelegateForFunctionPointer(original,typeof(GiantGoldenFn));}
    else{giantHook=GiantPulled;Doorstop.Entrypoint.Hook(target,giantHook,out original);oldGiant=(GiantFn)Marshal.GetDelegateForFunctionPointer(original,typeof(GiantFn));}
    installed=true;Status="Özel havuç hasadı hazır.";
   }
  }
  static void MainThread(){
   int current=Thread.CurrentThread.ManagedThreadId;Interlocked.CompareExchange(ref thread,current,0);
   if(thread!=current)throw new InvalidOperationException("NativeSpecialHarvest requires the Unity main thread.");
  }
  static void Error(Exception e){Status="Özel havuç hasadı: "+e.Message;if(errors++<8)N.Log("NativeSpecialHarvest: "+e);}
  static bool Host(IntPtr player){
   var world=N.Static(worldType,"get_Instance");
   return Doorstop.Entrypoint.SaveIsolationReady&&player!=IntPtr.Zero&&world!=IntPtr.Zero&&
    N.Bool(N.Call(player,"get_IsHost"))&&N.Bool(N.Call(world,"get_IsServerInitialized"));
  }
  static void GiantPulled(IntPtr self,IntPtr player,IntPtr ground,double value,IntPtr method){
   if(!CreditGiant(self,player,value))oldGiant(self,player,ground,value,method);
  }
  static void GiantPulledGolden(IntPtr self,IntPtr player,IntPtr ground,double value,byte golden,IntPtr method){
   if(!CreditGiant(self,player,value))oldGolden(self,player,ground,value,golden,method);
  }
  static bool CreditGiant(IntPtr self,IntPtr player,double value){
   // Native Harvest already committed Damage(Popped) before this callback.
   // Replace only its carry-object output; keep native HP, pop FX and stats.
   // One native giant bundle is Logistics.GiantCarrots, not an invented count.
   try{
    if(!Host(player)||self!=N.Static(carryType,"get_Instance"))return false;
    MainThread();
    int count=N.Int(N.Static(logisticsType,"get_GiantCarrots"));
    if(count<1)throw new InvalidOperationException("Native giant bundle count is invalid.");
    N.Call(player,"Put",A.I(count),A.D(value)); // existing NativeEconomy owns sale
   }catch(Exception e){
    // Put may throw after committing. Never retry it or also create a held item.
    Error(e);
   }
   return true;
  }
  public static void Reset(){MainThread();trackedField=IntPtr.Zero;cursor=0;lastFrame=-1;}
  // QA-only read path: at most eight native Golden results within 32m and
  // the nearest native Giant within 128m. No harvest, stock/HP/save edits,
  // teleport or presentation. Caller can serialize these public DTO getters.
  // Queries may populate the native field's ordinary read/materialization cache.
  public static IList<Sample> FindNearby(IntPtr field,IntPtr player){
   MainThread();
   if(!installed||!WorldSetup.Ready||field==IntPtr.Zero||field!=N.Static(fieldType,"get_Instance")||!Host(player))
    throw new InvalidOperationException("Special-carrot QA requires the ready active private host field.");
   if(list==IntPtr.Zero)list=N.New(N.TypeOf(N.RefField(field,"_patch")));
   byte[] origin=N.CopyUnboxed(N.Call(N.Call(player,"get_transform"),"get_position"),12);
   N.Call(list,"Clear");
   N.Call(field,"NearestGolden",A.Bytes(origin),A.F(32f),A.I(8),A.Ref(list));
   int count=N.Int(N.Call(list,"get_Count"));
   if(count<0||count>8)throw new InvalidOperationException("Unexpected native Golden QA result count.");
   var result=new List<Sample>();
   for(int i=0;i<count;i++)AddSample(result,field,origin,N.Int(N.Call(list,"get_Item",A.I(i))),Golden);
   int giant=N.Int(N.Call(field,"NearestGiant",A.Bytes(origin),A.F(128f)));
   if(giant>=0)AddSample(result,field,origin,giant,Giant);
   return result;
  }
  static void AddSample(List<Sample> samples,IntPtr field,byte[] origin,int index,int expectedKind){
   int kind=N.Byte(N.Call(field,"Kind",A.I(index)));
   bool grown=N.Bool(N.Call(field,"IsGrown",A.I(index)));
   if(kind!=expectedKind||!grown)return;
   byte[] point=N.CopyUnboxed(N.Call(field,"Ground",A.I(index)),12);
   double distance=0;
   for(int i=0;i<3;i++){
    double d=(double)BitConverter.ToSingle(point,4*i)-BitConverter.ToSingle(origin,4*i);
    distance+=d*d;
   }
   if(double.IsNaN(distance)||double.IsInfinity(distance))return;
   samples.Add(new Sample{Index=index,NativeKind=kind,Kind=kind==Giant?"Giant":"Golden",Grown=grown,
    X=BitConverter.ToSingle(point,0),Y=BitConverter.ToSingle(point,4),Z=BitConverter.ToSingle(point,8),Distance=Math.Sqrt(distance)});
  }
  static bool Near(byte[] origin,byte[] point){
   double distance=0;
   for(int i=0;i<3;i++){
    float a=BitConverter.ToSingle(origin,4*i),b=BitConverter.ToSingle(point,4*i);
    if(float.IsNaN(a)||float.IsInfinity(a)||float.IsNaN(b)||float.IsInfinity(b))return false;
    double d=(double)a-b;distance+=d*d;
   }
   return distance<=WalkRadius*WalkRadius;
  }
  public static void Tick(IntPtr player,IntPtr field){
   if(!installed)return;
   MainThread();
   int frame=N.Int(N.Static(timeType,"get_frameCount"));if(frame==lastFrame)return;lastFrame=frame;
   if(!WorldSetup.Ready||GameCheckpoint.Blocked||GameCheckpoint.PendingClose||GameCheckpoint.CloseCommitted||
    field==IntPtr.Zero||field!=N.Static(fieldType,"get_Instance")||!Host(player)){trackedField=IntPtr.Zero;cursor=0;return;}
   int harvested=0;
   try{
    if(field!=trackedField){trackedField=field;cursor=0;}
    if(list==IntPtr.Zero)list=N.New(N.TypeOf(N.RefField(field,"_patch")));
    N.Call(list,"Clear");
    byte[] origin=N.CopyUnboxed(N.Call(N.Call(player,"get_transform"),"get_position"),12);
    N.Call(field,"QueryRadius",A.Bytes(origin),A.F(WalkRadius),A.Ref(list),A.B(true),A.B(false),A.B(false));
    int count=N.Int(N.Call(list,"get_Count"));
    if(count<0||count>8192)throw new InvalidOperationException("Unexpected nearby carrot count.");
    if(cursor>=count)cursor=0;
    for(int seen=0;seen<Math.Min(count,MaxCandidatesPerTick)&&harvested<MaxHarvestsPerTick;seen++){
     int index=N.Int(N.Call(list,"get_Item",A.I(cursor)));cursor=(cursor+1)%count;
     int kind=N.Byte(N.Call(field,"Kind",A.I(index)));
     if((kind!=Golden&&kind!=Giant)||!N.Bool(N.Call(field,"IsGrown",A.I(index))))continue;
     // Recheck actual 3D distance: nearby upper decks must not be pulled below.
     if(!Near(origin,N.CopyUnboxed(N.Call(field,"Ground",A.I(index)),12)))continue;
     try{N.Call(player,"ServerHarvest",A.I(index),A.F(1000000f),A.I(Pickup));}
     finally{
      if(!N.Bool(N.Call(field,"IsGrown",A.I(index)))){harvested++;TotalHarvested++;}
     }
    }
    Status=harvested>0?"Özel havuçlar yerel hasat ve satış yoluna aktarıldı.":"Yakındaki özel havuçlar bekleniyor.";
   }catch(Exception e){Error(e);}
   finally{if(harvested>0)GameCheckpoint.Changed();}
  }
 }
}
