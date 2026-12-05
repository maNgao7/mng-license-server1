using System;
using System.Diagnostics;
using N=TikMnG.Carrot.NativeRuntime;
using A=TikMnG.Carrot.NativeRuntime.Arg;
using U=TikMnG.Carrot.NativeUi;

namespace TikMnG.Carrot {
 public static class TitleBrand {
  const float ArtworkWidth=440,ArtworkHeight=216;
  static readonly Stopwatch motion=Stopwatch.StartNew();
  static IntPtr artwork,brand,brandShadow,title,titleShadow,accent;
  static float lastScale=-1;
  static bool displayed;

  static void IgnorePointer(IntPtr element){N.Call(element,"set_pickingMode",A.I(1));}
  static IntPtr Type(string text,float r,float g,float b){
   var label=U.Label(artwork,text,0,0,0,0,1);
   var style=U.Style(label);
   N.Call(style,"set_unityTextAlign",A.Bytes(U.Enum(3))); // MiddleLeft
   N.Call(style,"set_unityFontStyleAndWeight",A.Bytes(U.Enum(1))); // Bold
   U.Ink(label,r,g,b);
   IgnorePointer(label);
   return label;
  }
  public static void Build(IntPtr root){
   if(artwork!=IntPtr.Zero)return;
   artwork=U.Box(root,0,0,0,0,0);
   IgnorePointer(artwork);
   brandShadow=Type("TikMnG",.22f,.10f,.32f);
   brand=Type("TikMnG",1f,.65f,.24f);
   titleShadow=Type("Havuç Gezegeni",.22f,.10f,.32f);
   title=Type("Havuç Gezegeni",1f,.97f,.87f);
   accent=U.Box(artwork,0,0,0,0,1);
   U.Fill(accent,.96f,.53f,.20f,1);
   IgnorePointer(accent);
   U.Display(artwork,false);
  }
  public static void Reattach(IntPtr root){
   if(artwork!=IntPtr.Zero)N.Call(root,"Add",A.Ref(artwork));
  }
  static void HideOriginal(IntPtr nativeTitle,string field){
   var logo=N.RefField(nativeTitle,field);
   if(logo!=IntPtr.Zero)N.Call(U.Style(logo),"set_visibility",A.Bytes(U.Enum(1)));
  }
  public static void Tick(IntPtr nativeTitle,bool show,float width,float height,float menuTop){
   Tick(nativeTitle,show,width,height,menuTop,motion.Elapsed.TotalSeconds);
  }
  internal static void Tick(IntPtr nativeTitle,bool show,float width,float height,float menuTop,double seconds){
   if(artwork==IntPtr.Zero)return;
   if(nativeTitle!=IntPtr.Zero){
    // Build selects one of these two pinned TitleScreen logotype fields.
    HideOriginal(nativeTitle,"_logo");
    HideOriginal(nativeTitle,"_turbo");
   }
   float y=Math.Max(4,height*.125f);
   float scale=Math.Min(1.04f,Math.Min(width*.35f/ArtworkWidth,(menuTop-y-14)/ArtworkHeight));
   bool visible=show&&scale>=.22f;
   if(displayed!=visible){U.Display(artwork,visible);displayed=visible;}
   if(!visible)return;
   float x=Math.Max(12,width*.052f);
   if(scale!=lastScale){
    U.Rect(artwork,x,y,ArtworkWidth*scale,ArtworkHeight*scale);
    U.Rect(brandShadow,4*scale,0,432*scale,106*scale);
    U.Rect(brand,0,0,432*scale,106*scale);
    U.Rect(titleShadow,4*scale,115*scale,432*scale,82*scale);
    U.Rect(title,0,111*scale,432*scale,82*scale);
    U.Rect(accent,2*scale,201*scale,82*scale,5*scale);
    U.Length(brandShadow,"fontSize",78*scale*1.5f);
    U.Length(brand,"fontSize",78*scale*1.5f);
    U.Length(titleShadow,"fontSize",53*scale*1.5f);
    U.Length(title,"fontSize",53*scale*1.5f);
    lastScale=scale;
   }
   U.Length(artwork,"left",x*1.5f);
   U.Length(artwork,"top",y*1.5f);
   float drift=(float)Math.Sin(seconds*2*Math.PI/3.8);
   U.Length(brand,"top",(9+7*drift)*scale*1.5f);
   U.Length(brandShadow,"top",(13+7*drift)*scale*1.5f);
  }
 }
}
