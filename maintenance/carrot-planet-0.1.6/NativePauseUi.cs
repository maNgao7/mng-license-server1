using System;
using System.Collections.Generic;
using N=TikMnG.Carrot.NativeRuntime;
using A=TikMnG.Carrot.NativeRuntime.Arg;
using U=TikMnG.Carrot.NativeUi;
namespace TikMnG.Carrot {
 // Preserve the native pause screen, callbacks, save confirmation and cursor.
 // Only presentation nodes and the producer command belong here.
 public static class NativePauseUi {
  static IntPtr website,producer,pauseRoot,menuParent;static int ticks;static bool wasOpen;
  static readonly List<IntPtr> retired=new List<IntPtr>();
  public static bool ProducerVisible {get;private set;}
  public static void Build(IntPtr root){
   if(website!=IntPtr.Zero){Reattach(root);return;}
   website=U.Label(root,"www.tikmng.com",0,0,225,38,22);U.Ink(website,1f,.71f,.28f);
   producer=U.Button(root,"Yapımcı",0,0,277,delegate(){GameControl.Enqueue("open_producer",0,"");});
   U.ClickWhen(producer,delegate(){return ProducerVisible;});
   U.Display(website,false);U.Display(producer,false);
  }
  public static void Reattach(IntPtr root){
   if(website!=IntPtr.Zero)N.Call(root,"Add",A.Ref(website));
   if(producer!=IntPtr.Zero&&menuParent==IntPtr.Zero)N.Call(root,"Add",A.Ref(producer));
  }
  static bool HasClass(IntPtr e,string name){return N.Bool(N.Call(e,"ClassListContains",A.String(name)));}
  static bool IsRetired(string text){return string.Equals(text,"Ekibin",StringComparison.OrdinalIgnoreCase)||string.Equals(text,"Sıkıştım",StringComparison.OrdinalIgnoreCase)||string.Equals(text,"Your crew",StringComparison.OrdinalIgnoreCase)||string.Equals(text,"Crew",StringComparison.OrdinalIgnoreCase)||string.Equals(text,"Unstuck",StringComparison.OrdinalIgnoreCase);}
  static void Inspect(IntPtr e,int depth){
   if(e==IntPtr.Zero||depth>10||e==producer||e==website)return;
   if(HasClass(e,"community-panel")||HasClass(e,"pause-privacy")){U.Display(e,false);return;}
   string kind=N.ObjectName(e);
   if(kind=="Button"||kind=="Label"){
    string text=N.ReadText(N.Call(e,"get_text")).Trim();
    if(IsRetired(text)){
     var button=e;
     for(int i=0;i<3&&N.ObjectName(button)!="Button";i++)button=N.Call(button,"get_parent");
     if(button!=IntPtr.Zero&&N.ObjectName(button)=="Button"){
      if(menuParent==IntPtr.Zero){menuParent=N.Call(button,"get_parent");N.Call(menuParent,"Add",A.Ref(producer));N.Call(U.Style(producer),"set_position",A.Bytes(U.Enum(0)));U.Length(producer,"left",0);U.Length(producer,"top",0);U.Length(producer,"marginTop",8);var bounds=N.CopyUnboxed(N.Call(button,"get_worldBound"),16);float width=BitConverter.ToSingle(bounds,8),height=BitConverter.ToSingle(bounds,12);if(width>0)U.Length(producer,"width",width);if(height>0)U.Length(producer,"height",height);}
      if(!retired.Contains(button))retired.Add(button);U.Display(button,false);return;
     }
    }
   }
   int count=N.Int(N.Call(e,"get_childCount"));for(int i=0;i<Math.Min(count,100);i++)Inspect(N.Call(e,"get_Item",A.I(i)),depth+1);
  }
  static bool Showing(IntPtr e){return e!=IntPtr.Zero&&N.Int(N.Call(N.Call(e,"get_resolvedStyle"),"get_display"))!=1;}
  public static void Tick(IntPtr ui,IntPtr root,float w,float h){
   ProducerVisible=false;if(website==IntPtr.Zero)return;
   var pause=N.Call(ui,"get_Pause");bool open=pause!=IntPtr.Zero&&N.Bool(N.Call(pause,"get_Visible"));
   U.Display(website,open);U.Display(producer,open);if(!open){wasOpen=false;return;}
   var current=N.RefField(pause,"Root");
   bool changed=current!=pauseRoot;if(changed){pauseRoot=current;menuParent=IntPtr.Zero;retired.Clear();}
   // Native RefreshLobby/locale refresh can restore styles; enforce only the
   // selected nodes, leaving every retained button and confirmation untouched.
   if(changed||!wasOpen||++ticks%12==0){Inspect(pauseRoot,0);HideCommunity(root,0);}wasOpen=true;
   foreach(var e in retired)U.Display(e,false);
   U.Display(N.RefField(pause,"_steamRow"),false);U.Display(N.RefField(pause,"_lobbyButtons"),false);
   bool overlay=N.Bool(N.Call(N.Call(ui,"get_Settings"),"get_Visible"))||N.Bool(N.Call(N.Call(ui,"get_Appearance"),"get_Visible"))||Showing(N.RefField(pause,"_confirm"))||U.PanelOpen();
   ProducerVisible=!overlay;U.Display(producer,ProducerVisible);U.Display(website,!overlay);
   U.Rect(website,Math.Max(16,w-263),28,225,38);
   if(menuParent==IntPtr.Zero){U.Display(producer,false);ProducerVisible=false;}
  }
  static void HideCommunity(IntPtr e,int depth){
   if(e==IntPtr.Zero||depth>9||e==producer||e==website)return;
   if(HasClass(e,"community-panel")){U.Display(e,false);return;}
   int count=N.Int(N.Call(e,"get_childCount"));for(int i=0;i<Math.Min(count,100);i++)HideCommunity(N.Call(e,"get_Item",A.I(i)),depth+1);
  }
 }
}
