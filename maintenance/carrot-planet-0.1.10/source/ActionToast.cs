using System;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Text.RegularExpressions;
using N=TikMnG.Carrot.NativeRuntime;
using A=TikMnG.Carrot.NativeRuntime.Arg;
using U=TikMnG.Carrot.NativeUi;
namespace TikMnG.Carrot {
 public static class ActionToast {
  enum Origin { Local,Like,Gift,Follow,Chat }
  sealed class Notice {
   public string Sender,Gift,GiftId,Message,AvatarFile;
   public int GiftCount,TriggerCount;
   public Origin Source;
  }
  sealed class View {
   public IntPtr Plate,Inside,Avatar,Picture,Initial,Who,Source,What,GiftImage,Detail,GiftTexture,AvatarTexture;
   public Notice Bound;
   public double RetryAvatarAt;
   public bool AvatarShown;
  }
  static readonly ToastFlow<Notice> flow=new ToastFlow<Notice>();
  static readonly View[] views=new View[ToastFlow<Notice>.Capacity];
  static readonly CultureInfo Turkish=CultureInfo.GetCultureInfo("tr-TR");
  static readonly Regex giftId=new Regex(@"\A[0-9]{1,20}\z");
  static readonly string giftDirectory=Path.Combine(Path.GetDirectoryName(typeof(ActionToast).Assembly.Location),"TikMnGAssets","gifts");
  const double ReactionSeconds=3.2;
  const float CardWidth=300,CardHeight=70,Gap=5,Bottom=145;
  static double Now(){return (double)Stopwatch.GetTimestamp()/Stopwatch.Frequency;}
  public static int ActiveCount {get {flow.Expire(Now());return flow.Count;}}
  public static int Count {get {return ActiveCount;}}

  static void IgnorePointer(IntPtr e){N.Call(e,"set_pickingMode",A.I(1));}
  static IntPtr Image(IntPtr parent,int mode){
   var e=N.New(N.Class("UnityEngine.UIElementsModule.dll","UnityEngine.UIElements","Image"));
   N.Call(parent,"Add",A.Ref(e));N.Call(e,"set_scaleMode",A.I(mode));IgnorePointer(e);
   return e;
  }
  static IntPtr Text(IntPtr parent,float size,bool left){
   var label=U.Label(parent,"",0,0,0,0,size);
   var style=U.Style(label);
   if(left)N.Call(style,"set_unityTextAlign",A.Bytes(U.Enum(3)));
   N.Call(style,"set_overflow",A.Bytes(U.Enum(1)));
   N.Call(style,"set_textOverflow",A.Bytes(U.Enum(1)));
   IgnorePointer(label);
   return label;
  }
  public static void Build(IntPtr uiRoot){
   if(views[0]!=null)return;
   for(int i=0;i<views.Length;i++){
    var v=new View();
    // Two inset rounded boxes give a rose-pink border with existing native APIs.
    v.Plate=U.Box(uiRoot,0,0,0,0,1);U.Fill(v.Plate,.96f,.43f,.63f,1);
    HelperPortraits.Round(v.Plate,9,true);IgnorePointer(v.Plate);
    v.Inside=U.Box(v.Plate,0,0,0,0,.97f);U.Fill(v.Inside,.20f,.075f,.14f,.97f);
    HelperPortraits.Round(v.Inside,8,true);IgnorePointer(v.Inside);
    v.Avatar=U.Box(v.Plate,0,0,34,34,1);U.Fill(v.Avatar,.49f,.19f,.33f,1);
    HelperPortraits.Round(v.Avatar,17,true);IgnorePointer(v.Avatar);
    v.Picture=Image(v.Avatar,1);v.Initial=Text(v.Avatar,14,false);U.Ink(v.Initial,1,.85f,.91f);
    v.Who=Text(v.Plate,12,true);
    v.Source=Text(v.Plate,9,true);U.Ink(v.Source,1,.70f,.81f);
    v.GiftImage=Image(v.Plate,2);v.Detail=Text(v.Plate,10,true);U.Ink(v.Detail,1,.84f,.90f);
    v.What=Text(v.Plate,12,true);U.Ink(v.What,1,.92f,.95f);
    U.Display(v.Plate,false);views[i]=v;
   }
  }
  public static void Reattach(IntPtr uiRoot){foreach(var v in views)if(v!=null)N.Call(uiRoot,"Add",A.Ref(v.Plate));}
  static Origin ReadOrigin(string value){
   switch((value??"").Trim().ToLowerInvariant()){
    case "like":return Origin.Like;
    case "gift":return Origin.Gift;
    case "follow":return Origin.Follow;
    case "chat":return Origin.Chat;
    default:return Origin.Local;
   }
  }
  static string SourceText(Notice n){
   switch(n.Source){
    case Origin.Like:return n.TriggerCount>0?"BEĞENİ · "+n.TriggerCount.ToString("N0",Turkish):"BEĞENİ";
    case Origin.Gift:return "HEDİYE";
    case Origin.Follow:return "TAKİP";
    case Origin.Chat:return "SOHBET";
    default:return "YEREL";
   }
  }
  static string Plain(string value){
   return HelperPortraits.ShortText((value??"").Replace('<','‹').Replace('>','›').Replace('\n',' ').Replace('\r',' ').Trim(),96);
  }
  // The action owner submits only applied results. Arrival starts both clocks;
  // a hidden HUD or an image download never delays work or starts a replay.
  public static void Add(GameControl.Command command,string message){
   if(command==null||string.IsNullOrWhiteSpace(message))return;
   var origin=ReadOrigin(command.Source);
   string sender=NoticeIdentity.DisplayName(command.Sender,command.SenderHandle);
   if(string.IsNullOrWhiteSpace(sender))sender=origin==Origin.Local?"Deneme":"İzleyici";
   flow.Add(new Notice{
    Sender=sender,Source=origin,Gift=Plain(command.GiftName),Message=Plain(message),
    GiftId=giftId.IsMatch(command.GiftId??"")?command.GiftId:"",
    AvatarFile=HelperPortraits.AvatarFile(command.Avatar),GiftCount=Math.Max(1,command.GiftCount),
    TriggerCount=Math.Max(0,command.TriggerCount)
   },Now());
   NativeReactions.Show(message,DateTime.UtcNow.AddSeconds(ReactionSeconds));
  }
  static void SetText(IntPtr label,string value,int limit){N.Call(label,"set_text",A.String(HelperPortraits.ShortText(value,limit)));}
  static void Bind(View v,Notice notice){
   v.Bound=notice;
   SetText(v.Who,notice.Sender,32);SetText(v.Source,SourceText(notice),30);SetText(v.What,notice.Message,96);
   string gift=notice.Gift.Length>0?HelperPortraits.ShortText(notice.Gift,24):"Hediye";
   SetText(v.Detail,gift+" ×"+notice.GiftCount.ToString("N0",Turkish),44);
   U.Display(v.Detail,notice.Source==Origin.Gift);
   SetText(v.Initial,HelperPortraits.Initial(notice.Sender),2);
   N.Call(v.Picture,"set_image",A.Ref(IntPtr.Zero));U.Display(v.Picture,false);U.Display(v.Initial,true);
   v.AvatarShown=false;v.RetryAvatarAt=0;
   N.Call(v.GiftImage,"set_image",A.Ref(IntPtr.Zero));
   bool haveImage=false;
   if(notice.Source==Origin.Gift&&notice.GiftId.Length>0){
    string file=Path.Combine(giftDirectory,notice.GiftId+".png");
    if(File.Exists(file))try{v.GiftTexture=NativeImages.Load(file,v.GiftTexture);N.Call(v.GiftImage,"set_image",A.Ref(v.GiftTexture));haveImage=v.GiftTexture!=IntPtr.Zero;}
    catch(Exception e){v.GiftTexture=IntPtr.Zero;N.Log("Notification gift image: "+e.Message);}
   }
   U.Display(v.GiftImage,haveImage);
  }
  static void TryAvatar(View v,double now){
   if(v.AvatarShown||v.Bound.AvatarFile==null||now<v.RetryAvatarAt)return;
   v.RetryAvatarAt=now+.12;
   if(!File.Exists(v.Bound.AvatarFile))return;
   N.Call(v.Picture,"set_image",A.Ref(IntPtr.Zero));
   try{v.AvatarTexture=NativeImages.Load(v.Bound.AvatarFile,v.AvatarTexture);}
   catch{v.AvatarTexture=IntPtr.Zero;return;}
   if(v.AvatarTexture==IntPtr.Zero)return;
   N.Call(v.Picture,"set_image",A.Ref(v.AvatarTexture));
   U.Display(v.Picture,true);U.Display(v.Initial,false);v.AvatarShown=true;
  }
  static void Release(ref IntPtr texture){
   if(texture==IntPtr.Zero)return;
   try{NativeImages.Release(texture);texture=IntPtr.Zero;}catch(Exception e){N.Log("Notification image cleanup: "+e.Message);}
  }
  static void Hide(View v){
   U.Display(v.Plate,false);
   if(v.Bound==null)return;
   N.Call(v.Picture,"set_image",A.Ref(IntPtr.Zero));N.Call(v.GiftImage,"set_image",A.Ref(IntPtr.Zero));
   Release(ref v.AvatarTexture);Release(ref v.GiftTexture);v.Bound=null;
  }
  static void Place(View v,float width,float height,int fromBottom){
   float w=Math.Min(CardWidth,width-24),y=height-Bottom-CardHeight-fromBottom*(CardHeight+Gap);
   U.Rect(v.Plate,(width-w)/2,y,w,CardHeight);U.Rect(v.Inside,1.5f,1.5f,w-3,CardHeight-3);
   U.Rect(v.Avatar,10,18,34,34);U.Rect(v.Picture,0,0,34,34);U.Rect(v.Initial,0,0,34,34);
   U.Rect(v.Who,54,4,w-64,20);U.Rect(v.What,54,44,w-64,22);
   bool gift=v.Bound.Source==Origin.Gift;
   U.Rect(v.Source,54,25,gift?49:w-64,17);U.Rect(v.GiftImage,105,24,18,18);U.Rect(v.Detail,128,24,w-138,19);
  }
  public static void Tick(bool visible,float width,float height){TickAt(visible,width,height,Now());}
  static void TickAt(bool visible,float width,float height,double now){
   flow.Expire(now); // Always expire before checking visibility or native views.
   if(views[0]==null)return;
   for(int slot=0;slot<views.Length;slot++){
    var v=views[slot];int order=-1;
    for(int i=0;i<flow.Count;i++)if(flow[i].Slot==slot){order=i;break;}
    int fromBottom=flow.Count-1-order;
    int fitting=Math.Max(0,(int)((height-Bottom+Gap)/(CardHeight+Gap)));
    if(order<0||!visible||width<200||fromBottom>=fitting){Hide(v);continue;}
    var notice=flow[order].Value;
    if(!object.ReferenceEquals(v.Bound,notice))Bind(v,notice);
    TryAvatar(v,now);Place(v,width,height,fromBottom);
    U.Display(v.Plate,true);N.Call(v.Plate,"BringToFront");
   }
  }
 }
}
