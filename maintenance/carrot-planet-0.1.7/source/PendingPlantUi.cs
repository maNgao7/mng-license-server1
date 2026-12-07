using System;
using System.Diagnostics;
using System.IO;
using N=TikMnG.Carrot.NativeRuntime;
using A=TikMnG.Carrot.NativeRuntime.Arg;
using U=TikMnG.Carrot.NativeUi;
namespace TikMnG.Carrot {
 public static class PendingPlantUi {
  const float Width=270,Height=42;
  static readonly PendingPlantFlow flow=new PendingPlantFlow();
  static readonly Stopwatch clock=Stopwatch.StartNew();
  static IntPtr root,plate,photo,picture,initial,value,texture;
  static string identity,avatarFile;static bool portraitShown;static double retryAt;
  public static bool Visible {get{return flow.Visible;}}
  public static string Sender {get;private set;}
  public static bool PortraitShown {get{return portraitShown;}}
  static IntPtr Image(IntPtr parent){var image=N.New(N.Class("UnityEngine.UIElementsModule.dll","UnityEngine.UIElements","Image"));N.Call(parent,"Add",A.Ref(image));N.Call(image,"set_scaleMode",A.I(1));N.Call(image,"set_pickingMode",A.I(1));return image;}
  public static void Build(IntPtr parent){
   if(root!=IntPtr.Zero)return;
   root=U.Box(parent,0,0,Width+48,Height,0);N.Call(root,"set_pickingMode",A.I(1));
   photo=U.Box(root,0,1,40,40,1);U.Fill(photo,.49f,.19f,.33f,1);HelperPortraits.Round(photo,20,true);N.Call(photo,"set_pickingMode",A.I(1));
   picture=Image(photo);U.Rect(picture,0,0,40,40);initial=U.Label(photo,"?",0,0,40,40,17);U.Ink(initial,1,.85f,.91f);
   plate=U.Box(root,48,0,Width,Height,.94f);U.Fill(plate,.17f,.095f,.28f,.94f);HelperPortraits.Round(plate,8,true);N.Call(plate,"set_pickingMode",A.I(1));
   U.CarrotIcon(plate,5,1,.44f);
   var caption=U.Label(plate,"DİKİLMEYİ BEKLEYEN HAVUÇ",43,0,222,17,10.5f);U.Ink(caption,1,.82f,.47f);
   value=U.Label(plate,"0",43,14,222,28,22);U.Ink(value,1,.82f,.47f);
   U.Display(root,false);U.Display(picture,false);
  }
  public static void Reattach(IntPtr parent){if(root!=IntPtr.Zero)N.Call(parent,"Add",A.Ref(root));}
  public static void Tick(bool visible,float width){
   if(root==IntPtr.Zero)return;double now=clock.Elapsed.TotalSeconds;flow.Update(GameControl.PendingPlantTotal,now);
   U.Display(root,visible&&flow.Visible);
   if(!flow.Visible){if(identity!=null){N.Call(picture,"set_image",A.Ref(IntPtr.Zero));NativeImages.Release(texture);texture=IntPtr.Zero;identity=avatarFile=Sender=null;portraitShown=false;}return;}
   // Align the complete compact group with the existing 310-unit counter.
   U.Rect(root,width/2-(Width+48)/2,172+flow.Offset(now),Width+48,Height);
   N.Call(value,"set_text",A.String(flow.Text));
   var gift=GameControl.PendingPlantGift;string key=gift==null?"":gift.Id;
   if(identity!=key){
    identity=key;Sender=gift==null?"":NoticeIdentity.DisplayName(gift.Sender,gift.SenderHandle);
    avatarFile=gift==null?null:HelperPortraits.AvatarFile(gift.Avatar);portraitShown=false;retryAt=0;
    N.Call(picture,"set_image",A.Ref(IntPtr.Zero));U.Display(picture,false);U.Display(initial,true);U.Display(photo,gift!=null);
    N.Call(initial,"set_text",A.String(HelperPortraits.Initial(Sender??"")));
   }
   if(!visible||portraitShown||now<retryAt||avatarFile==null)return;
   retryAt=now+.5;
   if(!File.Exists(avatarFile))return;
   try{texture=NativeImages.Load(avatarFile,texture);N.Call(picture,"set_image",A.Ref(texture));U.Display(picture,true);U.Display(initial,false);portraitShown=true;}
   catch(Exception e){texture=IntPtr.Zero;N.Log("Pending planting portrait: "+e.Message);}
  }
 }
}
