using System;
using System.Runtime.InteropServices;
using N=TikMnG.Carrot.NativeRuntime;
namespace TikMnG.Carrot {
 // Unity's cancellable exit callback keeps its main-thread save continuation
 // alive until GameCheckpoint has matched the completed native publication.
 public static class NativeExit {
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]delegate byte WantsFn(IntPtr method);
  static WantsFn callback,original;static IntPtr app;static bool requested,inside,allow;
  public static void Install(){
   app=N.Class("UnityEngine.CoreModule.dll","UnityEngine","Application");
   var target=N.MethodPointer(app,"Internal_ApplicationWantsToQuit",0);IntPtr trampoline;
   callback=Wants;Doorstop.Entrypoint.Hook(target,callback,out trampoline);original=(WantsFn)Marshal.GetDelegateForFunctionPointer(trampoline,typeof(WantsFn));
  }
  static byte Wants(IntPtr method){
   if(allow){allow=false;return original(method);}if(inside||requested)return 0;
   try{
    if(GameCheckpoint.PendingClose){requested=true;return 0;}
    var player=N.Static(N.Class("CarrotPlanet.dll","CarrotPlanet.Net","NetPlayer"),"get_Local");
    var world=N.Static(N.Class("CarrotPlanet.dll","CarrotPlanet.Net","NetWorld"),"get_Instance");
    if(player!=IntPtr.Zero||world!=IntPtr.Zero){
     // We are already inside Application's exit callback. Re-requesting
     // Session.Quit here schedules another curtain/quit and can deadlock.
     requested=true;inside=true;
     try{NativeHelpers.CleanupBeforeQuit(world);var closing=GameCheckpoint.BeforeQuit();GameCheckpoint.AfterQuit(closing);}
     finally{inside=false;}
     return 0;
    }
    return original(method);
   }catch(Exception e){N.Log("Exit deferred: "+e.Message);return 0;}
  }
  public static void Tick(){
   if(!requested)return;
   // A close requested during world loading stays pending until Enter has
   // bound the real save. A failed publication remains PendingClose and cannot retry.
   if(!GameCheckpoint.CloseCommitted&&GameCheckpoint.CanCaptureClose){
    try{
     var world=N.Static(N.Class("CarrotPlanet.dll","CarrotPlanet.Net","NetWorld"),"get_Instance");
     NativeHelpers.CleanupBeforeQuit(world);
     var closing=GameCheckpoint.BeforeQuit();GameCheckpoint.AfterQuit(closing);
    }catch(Exception e){N.Log("Exit deferred: "+e.Message);}
   }
   if(GameCheckpoint.PendingClose||!GameCheckpoint.CloseCommitted||!string.IsNullOrEmpty(GameCheckpoint.CloseError))return;
   requested=false;allow=true;N.Static(app,"Quit",N.Arg.I(0));
  }
 }
}
