using System;
using System.IO;
using System.Collections.Generic;
using System.Globalization;
using N=TikMnG.Ant.NativeRuntime;
using A=TikMnG.Ant.NativeRuntime.Arg;
namespace TikMnG.Ant {
 public static class AntOverlay {
  sealed class Notice {public string Sender,Text,Avatar;public float Ends;}
  sealed class ImageSlot {public IntPtr Texture;public DateTime Stamp,NextCheck;public long Bytes;public int ShortSide;public LinkedListNode<string> Node;}
  static readonly List<Notice> notices=new List<Notice>();
  static readonly Dictionary<string,ImageSlot> images=new Dictionary<string,ImageSlot>();
  static readonly LinkedList<string> imageOrder=new LinkedList<string>();
  static int imageBudget;static IntPtr white,labelMethod,content,nameStyle,detailStyle,noticeDetailStyle,helperStyle,roundTextureMethod,prisonStyle,prisonTitleStyle,waitingCountStyle,waitingNameStyle;static bool labelContent;
  public static long PortraitDraws{get;private set;}static bool repaint;
  public static int LoadedPortraits{get{int count=0;foreach(var slot in images.Values)if(slot.Texture!=IntPtr.Zero)count++;return count;}}
  static IntPtr Gui {get{return N.Class("UnityEngine.IMGUIModule.dll","UnityEngine","GUI");}}
  static A Color(float r,float g,float b,float a){var bytes=new byte[16];Buffer.BlockCopy(new float[]{r,g,b,a},0,bytes,0,16);return A.Bytes(bytes);}
  static A Rect(float x,float y,float w,float h){var b=new byte[16];Buffer.BlockCopy(new float[]{x,y,w,h},0,b,0,16);return A.Bytes(b);}
  static IntPtr Style(int size,float r,float g,float b){var s=N.New(N.Class("UnityEngine.IMGUIModule.dll","UnityEngine","GUIStyle"));N.Call(s,"set_fontSize",A.I(size));N.Call(s,"set_alignment",A.I(3));N.Call(s,"set_richText",A.B(false));N.Call(s,"set_padding",A.Ref(N.Construct(U.Core("RectOffset"),A.I(0),A.I(0),A.I(0),A.I(0))));N.Call(N.Call(s,"get_normal"),"set_textColor",Color(r,g,b,1));
   // Some style setters are stripped from this build; clipping is optional.
   IntPtr clip;try{clip=N.Exact(N.TypeOf(s),"set_clipping","UnityEngine.TextClipping");}catch{clip=IntPtr.Zero;}if(clip!=IntPtr.Zero)N.Invoke(clip,s,A.I(1));return s;
  }
  static void Init(){if(nameStyle!=IntPtr.Zero)return;
   try{labelMethod=N.Exact(Gui,"Label","UnityEngine.Rect","System.String","UnityEngine.GUIStyle");labelContent=false;}
   catch{labelMethod=N.Exact(Gui,"Label","UnityEngine.Rect","UnityEngine.GUIContent","UnityEngine.GUIStyle");labelContent=true;content=N.New(N.Class("UnityEngine.IMGUIModule.dll","UnityEngine","GUIContent"));}
   white=N.Static(U.Core("Texture2D"),"get_whiteTexture");detailStyle=Style(15,1,.84f,.91f);noticeDetailStyle=Style(17,1,.84f,.91f);helperStyle=Style(13,1,1,1);nameStyle=Style(19,1,1,1);waitingCountStyle=Style(25,1,1,1);waitingNameStyle=Style(18,1,1,1);
  }
  static void Label(float x,float y,float w,float h,string text,IntPtr style){A value;if(labelContent){N.Call(content,"set_text",A.String(text??""));value=A.Ref(content);}else value=A.String(text??"");N.Invoke(labelMethod,IntPtr.Zero,Rect(x,y,w,h),value,A.Ref(style));}
  static void Fill(float x,float y,float w,float h,float r,float g,float b,float a){N.Static(Gui,"set_color",Color(r,g,b,a));N.Invoke(N.Exact(Gui,"DrawTexture","UnityEngine.Rect","UnityEngine.Texture"),IntPtr.Zero,Rect(x,y,w,h),A.Ref(white));N.Static(Gui,"set_color",Color(1,1,1,1));}
  static uint PngInt(byte[] bytes,int at){return ((uint)bytes[at]<<24)|((uint)bytes[at+1]<<16)|((uint)bytes[at+2]<<8)|bytes[at+3];}
  static int PortraitSide(string path){
   // Read the real PNG dimensions even if an atomic upgrade preserved mtime.
   var header=new byte[24];using(var stream=new FileStream(path,FileMode.Open,FileAccess.Read,FileShare.Read|FileShare.Delete)){int at=0;while(at<header.Length){int read=stream.Read(header,at,header.Length-at);if(read==0)return 0;at+=read;}}
   byte[] magic={137,80,78,71,13,10,26,10};for(int i=0;i<8;i++)if(header[i]!=magic[i])return 0;
   if(PngInt(header,8)!=13||header[12]!=73||header[13]!=72||header[14]!=68||header[15]!=82)return 0;
   uint w=PngInt(header,16),h=PngInt(header,20);if(w==0||h==0||w>NativeImages.MaxDimension||h>NativeImages.MaxDimension||(ulong)w*h>NativeImages.MaxPixels)return 0;
   return (int)Math.Min(w,h);
  }
  static IntPtr Portrait(string key){
   if(!repaint)return IntPtr.Zero;
   if(string.IsNullOrEmpty(key)||!System.Text.RegularExpressions.Regex.IsMatch(key,"^[a-f0-9]{64}$"))return IntPtr.Zero;
   ImageSlot slot;var now=DateTime.UtcNow;
   if(!images.TryGetValue(key,out slot)){
    if(imageBudget<=0)return IntPtr.Zero;
    if(images.Count>=80){string old=imageOrder.First.Value;var gone=images[old];try{NativeImages.Release(gone.Texture);}catch{return IntPtr.Zero;}images.Remove(old);imageOrder.RemoveFirst();}
    slot=new ImageSlot{Node=imageOrder.AddLast(key)};images.Add(key,slot);
   }else{imageOrder.Remove(slot.Node);imageOrder.AddLast(slot.Node);}
   if(now<slot.NextCheck||imageBudget<=0)return slot.Texture;
   // Missing, partial or rejected PNGs retry later; a pending portrait never delays Push.
   slot.NextCheck=now.AddMilliseconds(250);
   try{
    var info=new FileInfo(Path.Combine(AntGame.ControlRoot,"portraits",key+".png"));
    if(!info.Exists||info.Length<33||info.Length>NativeImages.MaxFileBytes)return slot.Texture;
    var stamp=info.LastWriteTimeUtc;long length=info.Length;int side=PortraitSide(info.FullName);
    slot.NextCheck=now.AddMilliseconds(250);
    if(side==0||slot.Texture!=IntPtr.Zero&&(side<slot.ShortSide||slot.Stamp==stamp&&slot.Bytes==length&&slot.ShortSide==side))return slot.Texture;
    imageBudget--;
    // Decode a replacement before releasing the visible thumbnail. A failed
    // decode or late low-resolution response must not blank/downgrade it.
    IntPtr candidate=IntPtr.Zero;
    try{
     candidate=NativeImages.Load(info.FullName,IntPtr.Zero);
     int actualSide=Math.Min(N.Int(N.Call(candidate,"get_width")),N.Int(N.Call(candidate,"get_height")));
     if(actualSide<slot.ShortSide)return slot.Texture;
     NativeImages.Release(slot.Texture);slot.Texture=candidate;candidate=IntPtr.Zero;
     slot.Stamp=stamp;slot.Bytes=length;slot.ShortSide=actualSide;
    }finally{if(candidate!=IntPtr.Zero)NativeImages.Release(candidate);}
   }catch{ /* Keep the existing thumbnail/HD and retry after the bounded delay. */ }
   return slot.Texture;
  }
  static void Image(float x,float y,float s,string key){var tex=Portrait(key);if(tex!=IntPtr.Zero){N.Invoke(N.Exact(Gui,"DrawTexture","UnityEngine.Rect","UnityEngine.Texture"),IntPtr.Zero,Rect(x,y,s,s),A.Ref(tex));if(repaint)PortraitDraws++;}else{Fill(x,y,s,s,.38f,.16f,.25f,1);Label(x+s*.35f,y,s*.65f,s,"?",helperStyle);}}
  static void HelperPortrait(float x,float y,float s,string key){
   if(!repaint)return;
   var tex=Portrait(key);
   // Retained Unity 6000.6 IMGUI overload: native rounded alpha, one draw per helper.
   if(roundTextureMethod==IntPtr.Zero)roundTextureMethod=N.Exact(Gui,"DrawTexture","UnityEngine.Rect","UnityEngine.Texture","UnityEngine.ScaleMode","System.Boolean","System.Single","UnityEngine.Color","System.Single","System.Single");
   N.Invoke(roundTextureMethod,IntPtr.Zero,Rect(x,y,s,s),A.Ref(tex==IntPtr.Zero?white:tex),A.I(1),A.B(true),A.F(0),tex==IntPtr.Zero?Color(.38f,.16f,.25f,1):Color(1,1,1,1),A.F(0),A.F(s*.5f));
   if(tex!=IntPtr.Zero)PortraitDraws++;
  }
  static void Rounded(float x,float y,float w,float h,float radius,float r,float g,float b,float a){if(roundTextureMethod==IntPtr.Zero)roundTextureMethod=N.Exact(Gui,"DrawTexture","UnityEngine.Rect","UnityEngine.Texture","UnityEngine.ScaleMode","System.Boolean","System.Single","UnityEngine.Color","System.Single","System.Single");N.Invoke(roundTextureMethod,IntPtr.Zero,Rect(x,y,w,h),A.Ref(white),A.I(0),A.B(true),A.F(0),Color(r,g,b,a),A.F(0),A.F(radius));}
  static string SingleLine(string text,int max){text=(text??"").Replace('\r',' ').Replace('\n',' ').Replace('\t',' ').Trim();return text.Length>max?text.Substring(0,max-1)+"…":text;}
  public static void Push(string sender,string action,int amount,string avatar,string source="",string giftName="",int triggerCount=0){
   string label,unit="";switch(action){case "plant":label="Meyve +";break;case "collect":label="Meyve −";break;case "upgrade_tool":label="Büyü +";unit=" kademe";break;case "downgrade_tool":label="Küçül −";unit=" kademe";break;case "viewer_join":label="Böcek oldun · ";unit=" sn";break;case "helper_timed":label="Yardımcı · ";unit=" sn";break;case "helper_big_timed":label="Büyük yardımcı · ";unit=" sn";break;case "add_win":label="WIN +";break;case "remove_win":label="WIN −";break;case "prison":label="Kafes · ";unit=" sn";break;default:label="Kurtarma · ";unit=" sn";break;}
   string origin;switch((source??"").Trim().ToLowerInvariant()){case "chat":origin="Katılım";break;case "like":case "likes":case "beğeni":origin="Beğeni";break;case "follow":case "takip":origin="Takip";break;case "gift":case "hediye":origin=string.IsNullOrWhiteSpace(giftName)?"Hediye":giftName;break;case "test":origin="Deneme";break;default:origin=!string.IsNullOrWhiteSpace(giftName)?giftName:string.IsNullOrWhiteSpace(source)?"Eylem":source;break;}
   origin=SingleLine(origin,20);if(triggerCount>1)origin+=" ×"+triggerCount;
   notices.Add(new Notice{Sender=SingleLine(string.IsNullOrWhiteSpace(sender)?"Yayıncı":sender,40),Text=origin+" · "+label+amount+unit,Avatar=avatar,Ends=U.Time+2});while(notices.Count>5)notices.RemoveAt(0);
  }
  public static void Draw(){if(AntMenu.IsOpen||AntShell.BlocksGameplay)return;int width=N.Int(N.Static(U.Core("Screen"),"get_width")),height=N.Int(N.Static(U.Core("Screen"),"get_height"));float now=U.Time;
   repaint=N.Int(N.Call(N.Static(N.Class("UnityEngine.IMGUIModule.dll","UnityEngine","Event"),"get_current"),"get_type"))==7;if(!repaint)return;
   notices.RemoveAll(n=>n.Ends<=now);Init();imageBudget=1;
   var savedColor=N.CopyUnboxed(N.Static(Gui,"get_color"),16);var savedContentColor=N.CopyUnboxed(N.Static(Gui,"get_contentColor"),16);
   try{N.Static(Gui,"set_color",Color(1,1,1,1));N.Static(Gui,"set_contentColor",Color(1,1,1,1));
   if(AntGame.PrisonSeconds>0){
    if(prisonStyle==IntPtr.Zero){prisonStyle=Style(46,1,.88f,.58f);N.Call(prisonStyle,"set_alignment",A.I(4));prisonTitleStyle=Style(17,1,1,1);N.Call(prisonTitleStyle,"set_alignment",A.I(4));}
    float w=Math.Min(230,width-24),x=(width-w)*.5f,y=height*.45f-48;
    Rounded(x,y,w,112,18,.075f,.09f,.12f,.9f);Label(x+14,y+8,w-28,24,"HAPİS",prisonTitleStyle);
    Label(x+14,y+31,w-28,59,Math.Ceiling(AntGame.PrisonSeconds).ToString()+" sn",prisonStyle);
    Rounded(x+18,y+96,w-36,5,2,.25f,.29f,.34f,1);
    Rounded(x+18,y+96,(w-36)*Math.Min(1,AntGame.PrisonSeconds/Math.Max(1,AntCageVisual.Duration)),5,2,.94f,.64f,.24f,1);
   }
   if(AntNativeFood.ExcessWaiting>0){
    float top=Math.Max(48,Math.Min(96,height*.10f))+164;float w=Math.Min(380,width-16),x=(width-w)*.5f;
    Rounded(x+2,top+3,w,116,17,0,0,0,.18f);Rounded(x,top,w,116,17,.28f,.27f,.34f,.9f);Rounded(x+1,top+1,w-2,114,16,.12f,.10f,.15f,.97f);
    string count=AntNativeFood.ExcessWaiting.ToString("N0",CultureInfo.GetCultureInfo("tr-TR"));
    N.Call(waitingCountStyle,"set_fontSize",A.I(Math.Max(14,Math.Min(25,(int)((w-126)/Math.Max(1,count.Length)*1.6f)))));
    Label(x+112,top+10,w-126,23,"BEKLEYEN MEYVE",detailStyle);Label(x+112,top+36,w-126,34,count,waitingCountStyle);
    long reserved=AntNativeFood.PendingAdd;
    foreach(var batch in AntWaitingFruit.Views){
     if(reserved>=batch.Count){reserved-=batch.Count;continue;}
     HelperPortrait(x+14,top+16,84,batch.Avatar);Label(x+112,top+77,w-126,26,SingleLine(batch.Sender,24),waitingNameStyle);break;
    }
   }
   for(int i=notices.Count-1;i>=0;i--){float w=Math.Min(390,Math.Max(100,width-16)),x=(width-w)*.5f,y=height-258-(notices.Count-1-i)*72;Fill(x+3,y+4,w,64,0,0,0,.2f);Fill(x,y,w,64,.94f,.38f,.59f,.95f);Fill(x+1,y+1,w-2,62,.12f,.055f,.09f,.95f);Fill(x+1,y+1,4,62,.98f,.49f,.63f,1);Image(x+12,y+9,46,notices[i].Avatar);Label(x+68,y+7,w-78,25,notices[i].Sender,nameStyle);Label(x+68,y+33,w-78,25,notices[i].Text,noticeDetailStyle);}
   if(!repaint)return;var cam=N.Static(U.Core("Camera"),"get_main");if(cam==IntPtr.Zero)return;foreach(var h in AntGame.HelperViews()){
    var point=N.Call(cam,"WorldToScreenPoint",A.Bytes((h.Position+new V3(0,h.Height,0)).Bytes()));var bytes=N.CopyUnboxed(point,12);float sx=BitConverter.ToSingle(bytes,0),sy=height-BitConverter.ToSingle(bytes,4),sz=BitConverter.ToSingle(bytes,8);
    if(sz<=0||sx<0||sx>width||sy<0||sy>height)continue;
    float size=AntHelperRules.PortraitSize(sz);HelperPortrait(sx-size*.5f,sy-size-4,size,h.Avatar);
   }
   }finally{N.Static(Gui,"set_color",A.Bytes(savedColor));N.Static(Gui,"set_contentColor",A.Bytes(savedContentColor));}
  }
 }
}
