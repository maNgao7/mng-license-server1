using System;
using System.Runtime.InteropServices;
using N=TikMnG.Carrot.NativeRuntime;
using A=TikMnG.Carrot.NativeRuntime.Arg;

namespace TikMnG.Carrot {
 public static class NativeHandHarvest {
  public const int MaxPerUse=30;
  public const float Radius=1.6f;
  const int CandidateLimit=192,Normal=0,Paws=0;
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
  delegate void PawArc(IntPtr player,IntPtr field,int picked,IntPtr method);
  static PawArc hook,original;
  static IntPtr playerType,fieldType,candidates,aimCandidates;
  static int errors;
  public static long Sequence {get;private set;}
  public static int LastCount {get;private set;}
  public static byte[] LastCenter {get;private set;}
  public static DateTime VisibleUntil {get;private set;}

  public static void Install(){
   playerType=N.Class("CarrotPlanet.dll","CarrotPlanet.Net","NetPlayer");
   fieldType=N.Class("CarrotPlanet.dll","CarrotPlanet","CarrotField");
   var target=N.MethodPointer(playerType,"ServerPawArc",2);
   IntPtr trampoline;
   hook=HarvestCircle;
   Doorstop.Entrypoint.Hook(target,hook,out trampoline);
   original=(PawArc)Marshal.GetDelegateForFunctionPointer(trampoline,typeof(PawArc));
  }

  static bool IsPrivateHost(IntPtr player,IntPtr field){
   return Doorstop.Entrypoint.SaveIsolationReady&&WorldSetup.Ready&&field!=IntPtr.Zero&&
    field==N.Static(fieldType,"get_Instance")&&player==N.Static(playerType,"get_Local")&&
    N.Bool(N.Call(player,"get_IsHost"));
  }

  static void Query(IntPtr field,byte[] center,float radius,ref IntPtr list){
   if(list==IntPtr.Zero)list=N.New(N.TypeOf(N.RefField(field,"_patch")));
   N.Call(list,"Clear");
   N.Call(field,"QueryRadius",A.Bytes(center),A.F(radius),A.Ref(list),A.B(true),A.B(false),A.B(false));
  }

  static bool NormalAndGrown(IntPtr field,int index){
   return N.Byte(N.Call(field,"Kind",A.I(index)))==Normal&&N.Bool(N.Call(field,"IsGrown",A.I(index)));
  }

  static byte[] Ground(IntPtr field,int index){return N.CopyUnboxed(N.Call(field,"Ground",A.I(index)),12);}

  internal static void AimFront(IntPtr player,IntPtr tools,IntPtr field) {
   var center=NativeHarvestAim.FrontPoint(player);
   Query(field,center,Radius,ref aimCandidates);
   int picked=-1,count=N.Int(N.Call(aimCandidates,"get_Count"));
   for(int i=0;i<count;i++) {
    int index=N.Int(N.Call(aimCandidates,"get_Item",A.I(i)));
    if(NormalAndGrown(field,index)&&InRadius(center,Ground(field,index))){picked=index;break;}
   }
   N.Call(tools,"set_TargetCarrot",A.I(picked));
   N.Call(tools,"set_AimPoint",A.Bytes(center));
   N.Call(tools,"set_AimValid",A.B(picked>=0));
  }

  static bool InRadius(byte[] center,byte[] point){
   float x=BitConverter.ToSingle(center,0)-BitConverter.ToSingle(point,0);
   float y=BitConverter.ToSingle(center,4)-BitConverter.ToSingle(point,4);
   float z=BitConverter.ToSingle(center,8)-BitConverter.ToSingle(point,8);
   return x*x+y*y+z*z<=Radius*Radius;
  }

  static void HarvestCircle(IntPtr player,IntPtr field,int picked,IntPtr method){
   int harvested=0;
   try{
    if(!IsPrivateHost(player,field)){original(player,field,picked,method);return;}
    if(GameCheckpoint.Blocked||GameCheckpoint.PendingClose||GameCheckpoint.CloseCommitted)return;
    // The native server already validated the paw and popped its first carrot.
    harvested=1;
    LastCenter=NativeHarvestAim.FrontPoint(player);
    Query(field,LastCenter,Radius,ref candidates);
    int count=Math.Min(CandidateLimit,N.Int(N.Call(candidates,"get_Count")));
    for(int i=0;i<count&&harvested<MaxPerUse;i++){
     int index=N.Int(N.Call(candidates,"get_Item",A.I(i)));
     if(index==picked||!NormalAndGrown(field,index)||!InRadius(LastCenter,Ground(field,index)))continue;
     try{N.Call(player,"ServerHarvest",A.I(index),A.F(1000000f),A.I(Paws));}
     finally{if(!N.Bool(N.Call(field,"IsGrown",A.I(index))))harvested++;}
    }
   }catch(Exception e){if(errors++<6)N.Log("Native paw harvest: "+e);}
   finally{
    if(harvested>0){
     LastCount=harvested;
     Sequence++;
     VisibleUntil=DateTime.UtcNow.AddMilliseconds(460);
     GameCheckpoint.Changed();
    }
   }
  }

  public static void QaUse(IntPtr player,IntPtr field,byte[] position){
   if(Environment.GetEnvironmentVariable("CARROT_QA")!="1"||!IsPrivateHost(player,field))
    throw new InvalidOperationException("El hasad\u0131 testi etkin de\u011fil.");
   var tools=N.Call(player,"get_Tools");
   AimFront(player,tools,field);
   int index=N.Int(N.Call(tools,"get_TargetCarrot"));
   if(index>=0){
    N.Call(player,"RpcLogic___CmdUse___179315752",A.I(Paws),A.Bytes(NativeHarvestAim.FrontPoint(player)),A.I(index));
    return;
   }
   throw new InvalidOperationException("El menzilinde toplanabilir havu\u00e7 bulunamad\u0131.");
  }
 }
}
