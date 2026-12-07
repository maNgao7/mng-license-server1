using System;
using N=TikMnG.Carrot.NativeRuntime;
using A=TikMnG.Carrot.NativeRuntime.Arg;
namespace TikMnG.Carrot {
 public static class NativeToolUi {
  public static int RetiredCardsHidden {get;private set;}
  public static void Tick(IntPtr ui){
   var player=N.Static(N.Class("CarrotPlanet.dll","CarrotPlanet.Net","NetPlayer"),"get_Local");if(player==IntPtr.Zero)return;
   int equipped=N.Byte(N.Call(N.Call(player,"get_Tools"),"get_Tool"));
   if(equipped==9){N.Call(N.Call(player,"get_Tools"),"Select",A.I(3));equipped=3;}
   NativeToolProgression.Observe(player);
   var hud=N.Call(ui,"get_Hud");var bar=N.RefField(hud,"_actionBar");if(bar!=IntPtr.Zero){NativeUi.Display(N.RefField(bar,"_title"),false);var slots=N.RefField(bar,"_slots");int count=N.Int(N.Call(slots,"get_Count"));for(int i=0;i<Math.Min(count,20);i++){var slot=N.Call(slots,"get_Item",A.I(i));int tool=N.ReadField(slot,"Tool",1)[0];NativeUi.Display(N.RefField(slot,"Root"),tool==equipped);}}
   var terminal=N.Call(ui,"get_Terminal");var cards=N.RefField(terminal,"_cards");RetiredCardsHidden=0;
   if(cards!=IntPtr.Zero){int n=N.Int(N.Call(cards,"get_Count"));for(int i=0;i<Math.Min(n,1024);i++){var card=N.Call(cards,"get_Item",A.I(i));var def=N.RefField(card,"Def");if(def==IntPtr.Zero)continue;string id=N.ReadText(N.RefField(def,"Id"));if(id.IndexOf("flamer",StringComparison.OrdinalIgnoreCase)>=0){NativeUi.Display(N.RefField(card,"Root"),false);RetiredCardsHidden++;}}}
  }
 }
}
