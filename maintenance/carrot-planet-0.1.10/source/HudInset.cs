using System;
using N=TikMnG.Carrot.NativeRuntime;
using A=TikMnG.Carrot.NativeRuntime.Arg;
using U=TikMnG.Carrot.NativeUi;
namespace TikMnG.Carrot {
 public static class HudInset {
  static IntPtr lastRoot;static int ticks;
  public static void Tick(IntPtr ui,IntPtr root){
   var hud=N.Call(ui,"get_Hud");var nativeRoot=N.RefField(hud,"Root");
   // Symmetric margins preserve the crosshair's center while moving native
   // corner anchors inward. Values are absolute, never accumulated per tick.
   U.Length(nativeRoot,"marginLeft",30);U.Length(nativeRoot,"marginRight",30);
   U.Length(nativeRoot,"marginTop",14);U.Length(nativeRoot,"marginBottom",18);
   if(lastRoot!=root||++ticks%20==0){lastRoot=root;Brand(root,0);}
  }
  static void Brand(IntPtr e,int depth){
   if(e==IntPtr.Zero||depth>8)return;
   if(N.ObjectName(e)=="Label"){
    string text=N.ReadText(N.Call(e,"get_text"));
    if(text.StartsWith("Demo ",StringComparison.OrdinalIgnoreCase)&&text.Length<20)N.Call(e,"set_text",A.String("TikMnG"));
   }
   int n=N.Int(N.Call(e,"get_childCount"));for(int i=0;i<Math.Min(n,80);i++)Brand(N.Call(e,"get_Item",A.I(i)),depth+1);
  }
 }
}
