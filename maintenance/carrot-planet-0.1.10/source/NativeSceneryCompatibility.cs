using System;
using System.Runtime.InteropServices;
using N=TikMnG.Carrot.NativeRuntime;

namespace TikMnG.Carrot {
 // Demo5.2 newly clears crop footprints for mounds and wild mushrooms after
 // restoring old HP. The established million-carrot mod has no such side jobs.
 // Keep these new prop collections empty in this private mod process. This
 // leaves existing terrain, houses, shrine footprints and all saved HP intact.
 public static class NativeSceneryCompatibility {
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]delegate void EnsureFn(IntPtr method);
  static EnsureFn moundsHook,wildHook;
  static IntPtr scenery,vectorType,intType,emptyVectors,emptyInts;
  static UIntPtr vectorHandle,intHandle;
  static bool installed;
  public static void Install(){
   if(installed)return;
   bool build27311335=NativeToolProgression.IsBuild27311335();
   bool build27292742=NativeToolProgression.IsBuild27292742();
   bool build27230861=NativeToolProgression.IsBuild27230861();
   bool newest=NativeToolProgression.NewestBuild();
   if(!build27311335&&!build27292742&&!build27230861&&!newest&&!NativeToolProgression.CurrentBuild())return;
   scenery=N.Class("CarrotPlanet.dll","CarrotPlanet","Scenery");
   vectorType=N.Class("UnityEngine.CoreModule.dll","UnityEngine","Vector3");
   intType=N.Class("mscorlib.dll","System","Int32");
   var m=N.MethodPointer(scenery,"EnsureMounds",0);var w=N.MethodPointer(scenery,"EnsureWild",0);
   long module=N.GetModuleHandle("GameAssembly.dll").ToInt64();
   if(m.ToInt64()-module!=(build27311335?0x5ccd70:build27292742?0x5b0390:build27230861?0x56b980:newest?0x56a5a0:0x568cc0)||
      w.ToInt64()-module!=(build27311335?0x5cd910:build27292742?0x5b0f30:build27230861?0x56c520:newest?0x56b140:0x569860))throw new InvalidOperationException("Unverified new side-scenery ABI.");
   // Resolve every field before installing either detour.
   foreach(string f in new[]{"_mounds","_moundFwd","_moundIds","_wild","_wildFwd"})N.StaticRef(scenery,f);
   emptyVectors=N.EmptyArray(vectorType);emptyInts=N.EmptyArray(intType);
   vectorHandle=N.Keep(emptyVectors);intHandle=N.Keep(emptyInts);
   moundsHook=EmptyMounds;wildHook=EmptyWild;IntPtr unused;
   Doorstop.Entrypoint.Hook(m,moundsHook,out unused);Doorstop.Entrypoint.Hook(w,wildHook,out unused);
   installed=true;N.Log("DEMO52_SIDE_SCENERY_DISABLED; native terrain and existing crop/save selections retained.");
  }
  static void EmptyMounds(IntPtr method){
   if(N.StaticRef(scenery,"_mounds")==emptyVectors)return;
   N.SetStaticRef(scenery,"_mounds",emptyVectors);N.SetStaticRef(scenery,"_moundFwd",emptyVectors);N.SetStaticRef(scenery,"_moundIds",emptyInts);
  }
  static void EmptyWild(IntPtr method){if(N.StaticRef(scenery,"_wild")==emptyVectors)return;N.SetStaticRef(scenery,"_wild",emptyVectors);N.SetStaticRef(scenery,"_wildFwd",emptyVectors);}
 }
}
