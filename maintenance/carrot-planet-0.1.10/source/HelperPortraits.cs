using System;
using System.Globalization;
using System.Collections.Generic;
using System.IO;
using System.Text.RegularExpressions;
using N=TikMnG.Carrot.NativeRuntime;
using A=TikMnG.Carrot.NativeRuntime.Arg;
using U=TikMnG.Carrot.NativeUi;
namespace TikMnG.Carrot {
 public static class HelperPortraits {
  public sealed class Anchor {public int Id;public byte[] Position;public string Avatar,Sender;public float Scale=1f;}
  sealed class Slot {
   public IntPtr Root,Picture,Fallback,Name,Texture;
   public string Avatar,Sender,NameText;
   public DateTime RetryAt;
   public bool Loaded,Shown;
   public float X,Y,Size;
  }
  const float PhotoSize=38,NameHeight=19,Gap=5;
  static readonly Slot[] slots=new Slot[266]; // 10 robot leases + 256 viewer rabbits.
  static readonly Regex avatarKey=new Regex(@"\A[a-f0-9]{64}\z");
  static readonly string portraits=Path.Combine(Path.GetDirectoryName(typeof(HelperPortraits).Assembly.Location),"control","portraits");
  static byte[] Enum(int n){var b=new byte[8];Buffer.BlockCopy(BitConverter.GetBytes(n),0,b,0,4);return b;}
  static byte[] Length(float n){var b=new byte[12];Buffer.BlockCopy(BitConverter.GetBytes(n),0,b,0,4);return b;}

  // The native bot prefab spans 1.18 units vertically before the tier scale.
  // Reserve space above its ears for the antenna motion and the nameplate.
  internal static float HeadLift(float scale){return 1.32f*Math.Max(1,Math.Min(10,scale))+.12f;}
  internal static string ShortText(string value,int limit){
   if(value.Length<=limit)return value;
   int[] glyphs=StringInfo.ParseCombiningCharacters(value);
   return glyphs.Length>limit?value.Substring(0,glyphs[limit-1])+"…":value;
  }
  internal static string Initial(string text){
   for(int i=0;i<text.Length;i++)if(char.IsLetterOrDigit(text,i))return StringInfo.GetNextTextElement(text,i).ToUpperInvariant();
   return "?";
  }
  internal static string AvatarFile(string key){return !string.IsNullOrEmpty(key)&&avatarKey.IsMatch(key)?Path.Combine(portraits,key+".png"):null;}
  internal static void Round(IntPtr element,float radius,bool clip){
   var style=N.Call(element,"get_style");
   foreach(string edge in new[]{"borderTopLeftRadius","borderTopRightRadius","borderBottomLeftRadius","borderBottomRightRadius"})
    N.Call(style,"set_"+edge,A.Bytes(Length(radius*1.5f)));
   if(clip)N.Call(style,"set_overflow",A.Bytes(Enum(1)));
  }
  public static void Build(IntPtr ui){
   if(slots[0]!=null)return;
   for(int i=0;i<slots.Length;i++){
    var slot=new Slot();
    slot.Root=U.Box(ui,0,0,PhotoSize,PhotoSize,.98f);
    U.Fill(slot.Root,.36f,.19f,.51f,1);
    Round(slot.Root,PhotoSize/2,true);
    N.Call(slot.Root,"set_pickingMode",A.I(1));
    slot.Picture=N.New(N.Class("UnityEngine.UIElementsModule.dll","UnityEngine.UIElements","Image"));
    N.Call(slot.Root,"Add",A.Ref(slot.Picture));
    N.Call(slot.Picture,"set_scaleMode",A.I(1)); // ScaleAndCrop fills the rounded viewport.
    N.Call(slot.Picture,"set_pickingMode",A.I(1));
    slot.Fallback=U.Label(slot.Root,"?",0,0,PhotoSize,PhotoSize,18);
    U.Ink(slot.Fallback,1f,.83f,.48f);
    N.Call(slot.Fallback,"set_pickingMode",A.I(1));
    slot.Name=U.Label(ui,"",0,0,104,NameHeight,11);
    U.Fill(slot.Name,.12f,.075f,.22f,.94f);
    var nameStyle=N.Call(slot.Name,"get_style");
    Round(slot.Name,9,true);
    N.Call(nameStyle,"set_textOverflow",A.Bytes(Enum(1)));
    N.Call(slot.Name,"set_pickingMode",A.I(1));
    U.Display(slot.Root,false);
    U.Display(slot.Name,false);
    U.Display(slot.Picture,false);
    slots[i]=slot;
   }
  }
  public static void Reattach(IntPtr ui){
   foreach(var slot in slots)if(slot!=null){N.Call(ui,"Add",A.Ref(slot.Root));N.Call(ui,"Add",A.Ref(slot.Name));}
  }
  static bool Project(IntPtr camera,Anchor anchor,float sw,float sh,float width,float height,out float x,out float y,out float size){
   x=y=size=0;
   byte[] p=anchor.Position;
   if(p==null||p.Length!=12)return false;
   float px=BitConverter.ToSingle(p,0),py=BitConverter.ToSingle(p,4),pz=BitConverter.ToSingle(p,8);
   float r=(float)Math.Sqrt(px*px+py*py+pz*pz);
   if(!(r>=1)||float.IsInfinity(r))return false;
   float lift=1+HeadLift(anchor.Scale)/r;
   byte[] crown=new byte[12];
   Buffer.BlockCopy(new[]{px*lift,py*lift,pz*lift},0,crown,0,12);
   byte[] screenPoint=N.CopyUnboxed(N.Call(camera,"WorldToScreenPoint",A.Bytes(crown)),12);
   float depth=BitConverter.ToSingle(screenPoint,8);
   if(!(depth>0))return false;
   x=BitConverter.ToSingle(screenPoint,0)/sw*width;
   y=(1-BitConverter.ToSingle(screenPoint,4)/sh)*height;
   size=PhotoSize*Math.Max(.68f,Math.Min(1,1.2f-depth/100));
   return x>=size/2&&x<=width-size/2&&y>=size+NameHeight+2*Gap&&y<=height;
  }
  static void UpdateIdentity(Slot slot,Anchor anchor,bool changed,DateTime now){
   if(changed){
    slot.Sender=anchor.Sender;
    slot.NameText=ShortText(NoticeIdentity.DisplayName(slot.Sender,null)??"",25);
    string initial=Initial(slot.NameText);
    if(slot.NameText.Length==0)slot.NameText="İzleyici";
    N.Call(slot.Name,"set_text",A.String(slot.NameText));
    N.Call(slot.Fallback,"set_text",A.String(initial));
   }
   if(slot.Avatar!=anchor.Avatar){
    slot.Avatar=anchor.Avatar;
    slot.Loaded=false;
    slot.RetryAt=DateTime.MinValue;
    N.Call(slot.Picture,"set_image",A.Ref(IntPtr.Zero));
    U.Display(slot.Picture,false);
    U.Display(slot.Fallback,true);
   }
   if(slot.Loaded||now<slot.RetryAt)return;
   slot.RetryAt=now.AddSeconds(1);
   string path=AvatarFile(slot.Avatar);
   if(path==null||!File.Exists(path))return;
   try{slot.Texture=NativeImages.Load(path,slot.Texture);}
   catch{slot.Texture=IntPtr.Zero;return;}
   N.Call(slot.Picture,"set_image",A.Ref(slot.Texture));
   U.Display(slot.Picture,true);
   U.Display(slot.Fallback,false);
   slot.Loaded=true;
  }
  static void Place(Slot slot,float x,float y,float size,float viewportWidth){
   if(slot.Shown&&Math.Abs(slot.X-x)<.5f&&Math.Abs(slot.Y-y)<.5f&&Math.Abs(slot.Size-size)<.5f)return;
   float nameWidth=Math.Min(viewportWidth,Math.Min(160,Math.Max(58,18+slot.NameText.Length*6)));
   U.Rect(slot.Name,Math.Max(0,Math.Min(viewportWidth-nameWidth,x-nameWidth/2)),y-Gap-NameHeight,nameWidth,NameHeight);
   U.Rect(slot.Root,x-size/2,y-NameHeight-2*Gap-size,size,size);
   U.Rect(slot.Picture,1,1,size-2,size-2);
   U.Rect(slot.Fallback,0,0,size,size);
   slot.X=x;slot.Y=y;slot.Size=size;
  }
  public static void Tick(IList<Anchor> anchors,bool visible,float width,float height){
   IntPtr camera=IntPtr.Zero;
   float sw=0,sh=0;
   if(visible&&anchors!=null&&anchors.Count>0){
    camera=N.Static(N.Class("UnityEngine.CoreModule.dll","UnityEngine","Camera"),"get_main");
    var screen=N.Class("UnityEngine.CoreModule.dll","UnityEngine","Screen");
    sw=N.Int(N.Static(screen,"get_width"));sh=N.Int(N.Static(screen,"get_height"));
   }
   DateTime now=DateTime.UtcNow;
   for(int i=0;i<slots.Length;i++){
    var slot=slots[i];
    if(slot==null)continue;
    float x=0,y=0,size=0;
    bool show=camera!=IntPtr.Zero&&sw>0&&sh>0&&i<anchors.Count&&Project(camera,anchors[i],sw,sh,width,height,out x,out y,out size);
    if(show){
     bool changed=slot.NameText==null||slot.Sender!=anchors[i].Sender;
     UpdateIdentity(slot,anchors[i],changed,now);
     if(changed)slot.Size=0;
     Place(slot,x,y,size,width);
    }
    if(slot.Shown!=show){
     U.Display(slot.Root,show);
     U.Display(slot.Name,show);
     slot.Shown=show;
    }
   }
  }
 }
}
