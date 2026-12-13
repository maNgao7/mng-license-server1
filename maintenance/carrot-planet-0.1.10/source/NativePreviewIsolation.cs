using System;
using N=TikMnG.Carrot.NativeRuntime;
using A=TikMnG.Carrot.NativeRuntime.Arg;
namespace TikMnG.Carrot {
 // Native title/editor rigs use the same preview spot and layer. Give each
 // camera its own model layer, including newly replaced bodies/accessories.
 public static class NativePreviewIsolation {
  const int TitleLayer=30,EditorLayer=31;
  static bool Alive(IntPtr obj){return obj!=IntPtr.Zero&&N.Bool(N.Static(N.Class("UnityEngine.CoreModule.dll","UnityEngine","Object"),"op_Implicit",A.Ref(obj)));}
  static void Isolate(IntPtr screen,int layer,bool visible){
   if(screen==IntPtr.Zero)return;
   var stage=N.RefField(screen,"_stage");
   if(!Alive(stage))return;
   var obj=N.Call(stage,"get_gameObject");
   if(N.Bool(N.Call(obj,"get_activeSelf"))!=visible)N.Call(obj,"SetActive",A.B(visible));
   if(!visible)return;
   var camera=N.Call(stage,"get_Camera");
   if(!Alive(camera))return;
   int mask=unchecked(1<<layer);
   if(N.Int(N.Call(camera,"get_cullingMask"))!=mask)N.Call(camera,"set_cullingMask",A.I(mask));
   var type=N.Class("CarrotPlanet.dll","CarrotPlanet.Characters","CharacterPreviewStage");
   var model=N.RefField(stage,"_model");
   if(Alive(model))N.Static(type,"SetLayer",A.Ref(model),A.I(layer));
   var pedestal=N.RefField(stage,"_pedestal");
   if(Alive(pedestal))N.Static(type,"SetLayer",A.Ref(pedestal),A.I(layer));
  }
  public static void Tick(IntPtr title,IntPtr appearance,bool titleVisible,bool editing){
   Isolate(title,TitleLayer,titleVisible&&!editing);
   Isolate(appearance,EditorLayer,editing);
  }
 }
}
