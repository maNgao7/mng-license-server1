using System;
using System.Runtime.InteropServices;
using System.Threading;
using N=TikMnG.Carrot.NativeRuntime;
using A=TikMnG.Carrot.NativeRuntime.Arg;

namespace TikMnG.Carrot {
 // Install once from Bootstrap after the Dobby/runtime setup; Tick on Unity's
 // main thread. No UI, Team.Bank writes, save-root changes or replacement saves.
 // Evidence: inspection-20261202 metadata v108, Unity 6000.6.8f1, pinned hashes
 // in AGENTS.md. Harvest calls Put directly (not ServerAddToBasket).
 public static class NativeEconomy {
  public enum EconomyStatus { Ready,Waiting,NotHost,Failed }
  public sealed class Result {
   public long Sold {get;internal set;}
   public long TotalSold {get;internal set;}
   public EconomyStatus Status {get;internal set;}
   public string Message {get;internal set;}
  }
  // IL2CPP instance methods append MethodInfo*. Native bool/OrderKind are one
  // byte; Put and Credit return void. Keep delegates rooted for Dobby's lifetime.
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate void PutFn(IntPtr self,int count,double value,IntPtr method);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate void CreditFn(IntPtr self,double value,int count,byte earned,IntPtr method);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate void InstanceFn(IntPtr self,IntPtr method);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate void ProgressFn(IntPtr self,byte kind,double amount,IntPtr method);
  static PutFn putHook,oldPut;
  static CreditFn creditHook,oldCredit;
  static InstanceFn stateOrderHook;
  static ProgressFn progressHook;
  static IntPtr worldType,saveType;
  static readonly object installLock=new object();
  static bool attempted,installed;
  static int mainThread;
  static long totalSold,reportedSold;
  static string failure;
  [ThreadStatic] static bool draining;
  public static bool Installed {get{return installed;}}
  public static long TotalSold {get{return Interlocked.Read(ref totalSold);}}

  public static void Install() {
   lock(installLock) {
    if(installed)return;
    if(attempted)throw new InvalidOperationException("Economy installation already failed; restart the preview. "+failure);
    attempted=true;
    try {
     var player=N.Class("CarrotPlanet.dll","CarrotPlanet.Net","NetPlayer");
     worldType=N.Class("CarrotPlanet.dll","CarrotPlanet.Net","NetWorld");
     saveType=N.Class("CarrotPlanet.dll","CarrotPlanet.Net","SaveSystem");
     var content=N.Class("CarrotPlanet.dll","CarrotPlanet.Net","NetContent");
     // Resolve every required route before installing any patch. Do not use
     // guessed UpdateOrder: that name belongs to UI.ContentHud, not NetContent.
     var put=N.MethodPointer(player,"Put",2); // RVA 0x6bb120
     var credit=N.MethodPointer(worldType,"Credit",3); // RVA 0x6feb00
     var state=N.MethodPointer(content,"StateOrder",0); // RVA 0x68e3c0
     var progress=N.MethodPointer(content,"Progress",2); // RVA 0x67dae0
     var targets=new[]{put,credit,state,progress};
     for(int i=0;i<targets.Length;i++){if(targets[i]==IntPtr.Zero)throw new Exception("Empty economy hook target.");for(int j=0;j<i;j++)if(targets[i]==targets[j])throw new Exception("Economy hook targets alias.");}
     N.Method(player,"ServerTakeAll",2);N.Method(player,"get_Carried",0);N.Method(player,"get_IsHost",0);
     N.Method(worldType,"get_Instance",0);N.Method(worldType,"get_IsServerInitialized",0);N.Method(saveType,"SaveSoon",0);
     IntPtr trampoline;
     creditHook=Credit;Doorstop.Entrypoint.Hook(credit,creditHook,out trampoline);
     oldCredit=(CreditFn)Marshal.GetDelegateForFunctionPointer(trampoline,typeof(CreditFn));
     putHook=Put;Doorstop.Entrypoint.Hook(put,putHook,out trampoline);
     oldPut=(PutFn)Marshal.GetDelegateForFunctionPointer(trampoline,typeof(PutFn));
     // Freeze the order path without deleting/changing the saved order index.
     // Progress also awards orders directly from harvest/deposit, so both stop.
     stateOrderHook=delegate(IntPtr self,IntPtr method){};
     progressHook=delegate(IntPtr self,byte kind,double amount,IntPtr method){};
     Doorstop.Entrypoint.Hook(state,stateOrderHook,out trampoline);
     Doorstop.Entrypoint.Hook(progress,progressHook,out trampoline);
     installed=true;
     N.Log("NativeEconomy installed: Put -> TakeAll -> Credit; 1 carrot = 1 coin; native orders disabled.");
    }catch(Exception e){Fail("Economy install: "+e.Message);throw;}
   }
  }
  static void Fail(string text){if(failure==null){failure=text;N.Log(text);}}
  static bool Server(IntPtr world){return world!=IntPtr.Zero&&N.Bool(N.Call(world,"get_IsServerInitialized"));}
  static double Bank(IntPtr world){return N.Double(N.Call(N.RefField(world,"_bank"),"get_Value"));}
  static void Save(){try{N.Static(saveType,"SaveSoon");}catch(Exception e){Fail("Sale committed; native save request failed: "+e.Message);}}
  static bool Exact(double before,double after,int count){return !double.IsNaN(before)&&!double.IsInfinity(before)&&after>before&&after-before==(double)count;}

  static void Credit(IntPtr self,double value,int count,byte earned,IntPtr method) {
   // Costs and unearned refunds retain their original native implementation.
   if(!installed){oldCredit(self,value,count,earned,method);return;}
   double normalized=ModRules.NormalizeCredit(value,count,earned!=0);
   if(count<=0){if(normalized!=0||value==0)oldCredit(self,normalized,count,earned,method);return;}
   double before=0;bool started=false,counted=false;
   try {
    if(!Server(self))return; // Native Credit is itself server-only.
    before=Bank(self);
    if(!Exact(before,before+normalized,count)){Fail("Native wallet cannot represent the exact carrot credit.");return;}
    started=true;
    oldCredit(self,normalized,count,1,method);
    if(!Exact(before,Bank(self),count)){Fail("Native carrot credit could not be confirmed; automatic basket sales stopped.");return;}
    Interlocked.Add(ref totalSold,count);
    counted=true;
    // Positive native Credit does not schedule SaveSoon (negative costs do).
    Save();
   }catch(Exception e){
    // A native callback may fail after committing its SyncVar. Report a proven
    // payment once even then, and never restore/replay that paid basket.
    try{if(started&&!counted&&Exact(before,Bank(self),count)){Interlocked.Add(ref totalSold,count);Save();}}catch{}
    Fail("Native carrot credit failed; inspect wallet before retry: "+e.Message);
   }
  }
  static void Put(IntPtr self,int count,double value,IntPtr method) {
   // Let native Put own its SyncVar and carried value. The returned basket is
   // drained immediately, wherever the player is; no Stations/InHall/ServerBeam.
   oldPut(self,count,installed&&count>0?(double)count:value,method);
   if(!installed||count<=0||draining||failure!=null)return;
   try {
    if(!Doorstop.Entrypoint.SaveIsolationReady)return;
    var world=N.Static(worldType,"get_Instance");
    if(Server(world))Drain(self,world);
   }catch(Exception e){Fail("Immediate carrot sale: "+e.Message);}
  }
  static void Drain(IntPtr player,IntPtr world) {
   if(draining||failure!=null||N.Int(N.Call(player,"get_Carried"))<=0)return;
   double before=Bank(world);
   int carried=N.Int(N.Call(player,"get_Carried"));
   if(!Exact(before,before+carried,carried)){Fail("Native wallet cannot represent the exact basket credit.");return;}
   using(var count=A.I(0))using(var value=A.D(0)) {
    draining=true;
    int taken=0;double originalValue=0;bool creditStarted=false;
    try {
     // Actual ref outputs, not a carried snapshot, are the sold quantity.
     bool ok=N.Bool(N.Call(player,"ServerTakeAll",A.Ref(count.Pointer),A.Ref(value.Pointer)));
     taken=Marshal.ReadInt32(count.Pointer);originalValue=(double)Marshal.PtrToStructure(value.Pointer,typeof(double));
     if(!ok||taken<=0){if(taken>0)throw new Exception("TakeAll returned inconsistent count.");return;}
     creditStarted=true;
     long soldBefore=TotalSold;
     N.Call(world,"Credit",A.D((double)taken),A.I(taken),A.B(true));
     if(TotalSold-soldBefore!=taken)throw new Exception("Native credit did not confirm the taken count.");
    }catch(Exception e) {
     // Restore only when the wallet is provably unchanged. Never put a paid
     // basket back after a save error or uncertain native partial commit.
     if(taken==0){taken=Marshal.ReadInt32(count.Pointer);originalValue=(double)Marshal.PtrToStructure(value.Pointer,typeof(double));}
     try{if(taken>0&&N.Int(N.Call(player,"get_Carried"))==carried-taken&&(!creditStarted||Bank(world)==before))oldPut(player,taken,originalValue,IntPtr.Zero);}
     catch(Exception restore){Fail("Basket restore requires inspection: "+restore.Message);}
     Fail("Basket sale stopped without automatic replay: "+e.Message);
    }finally{draining=false;}
   }
  }
  public static Result Tick(IntPtr player,IntPtr world) {
   int thread=Thread.CurrentThread.ManagedThreadId;
   Interlocked.CompareExchange(ref mainThread,thread,0);
   if(mainThread!=thread)throw new InvalidOperationException("NativeEconomy.Tick requires Unity's main thread.");
   EconomyStatus status=EconomyStatus.Ready;
   string message="1 carrot = 1 coin";
   try {
    if(!installed||!Doorstop.Entrypoint.SaveIsolationReady||player==IntPtr.Zero||world==IntPtr.Zero){status=EconomyStatus.Waiting;message="Waiting for the private native world.";}
    else if(!N.Bool(N.Call(player,"get_IsHost"))||!Server(world)){status=EconomyStatus.NotHost;message="Host world required.";}
    else if(N.Static(worldType,"get_Instance")!=world){status=EconomyStatus.Waiting;message="Waiting for the current native world.";}
    else if(failure==null)Drain(player,world); // Reopened/previously carried basket.
   }catch(Exception e){Fail("Economy tick: "+e.Message);}
   if(failure!=null){status=EconomyStatus.Failed;message=failure;}
   long total=TotalSold,previous=Interlocked.Exchange(ref reportedSold,total);
   return new Result{Sold=total-previous,TotalSold=total,Status=status,Message=message};
  }
 }
}
