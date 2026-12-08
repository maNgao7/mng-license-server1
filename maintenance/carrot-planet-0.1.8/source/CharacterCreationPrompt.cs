using System;
using System.Diagnostics;
using N=TikMnG.Carrot.NativeRuntime;
using A=TikMnG.Carrot.NativeRuntime.Arg;
using U=TikMnG.Carrot.NativeUi;
namespace TikMnG.Carrot {
 // A native geometric arrow, with no bitmap, input handler or preview stage.
 public static class CharacterCreationPrompt {
  static IntPtr arrow,shaft,halo,text;
  static readonly IntPtr[] head=new IntPtr[48],glow=new IntPtr[48],lights=new IntPtr[8];
  static readonly Stopwatch clock=Stopwatch.StartNew();
  static IntPtr Shape(IntPtr parent){var e=U.Box(parent,0,0,1,1,0);foreach(string key in new[]{"borderTopLeftRadius","borderTopRightRadius","borderBottomLeftRadius","borderBottomRightRadius"})U.Length(e,key,0);N.Call(e,"set_pickingMode",A.I(1));return e;}
  public static void Build(IntPtr root){
   if(arrow!=IntPtr.Zero){Reattach(root);return;}
   arrow=U.Box(root,0,0,420,164,0);N.Call(arrow,"set_pickingMode",A.I(1));
   halo=Shape(arrow);for(int i=0;i<head.Length;i++)glow[i]=Shape(arrow);
   shaft=Shape(arrow);for(int i=0;i<head.Length;i++)head[i]=Shape(arrow);
   for(int i=0;i<lights.Length;i++){lights[i]=U.Box(arrow,0,0,5,5,0);N.Call(lights[i],"set_pickingMode",A.I(1));}
   text=U.Label(arrow,"Her yayıncı kendi karakterini oluşturuyor",104,38,300,88,19);
   U.Ink(text,.19f,.07f,.28f);N.Call(U.Style(text),"set_whiteSpace",A.Bytes(U.Enum(0)));N.Call(text,"set_pickingMode",A.I(1));
   U.Display(arrow,false);
  }
  public static void Reattach(IntPtr root){if(arrow!=IntPtr.Zero)N.Call(root,"Add",A.Ref(arrow));}
  public static void Tick(bool visible,float w,float h,float buttonX,float buttonY,float buttonWidth,float buttonHeight){
   if(arrow==IntPtr.Zero)return;U.Display(arrow,visible);if(!visible)return;
   float wave=(float)(.5+.5*Math.Sin(clock.Elapsed.TotalSeconds*2.6));
   float x=buttonX+buttonWidth+12+3*wave,width=Math.Max(100,Math.Min(420,w-x-16));
   float y=buttonY+buttonHeight/2-82;
   U.Rect(arrow,x,Math.Max(6,Math.Min(h-170,y)),width,164);
   float nose=Math.Min(90,width*.3f),body=width-nose;
   U.Rect(halo,nose-8,20,body+8,124);U.Fill(halo,1f,.57f,.13f,.08f+.13f*wave);
   U.Rect(shaft,nose-1,28,body,108);U.Fill(shaft,1f,.65f+.08f*wave,.19f,1);
   for(int i=0;i<head.Length;i++){
    // Preserve the original 14..149 height envelope regardless of slice count.
    float slice=nose/head.Length,height=14+135f*i/(head.Length-1);
    U.Rect(glow[i],i*slice-4,82-height/2-7,slice+8,height+14);U.Fill(glow[i],1f,.52f,.13f,.07f+.1f*wave);
    U.Rect(head[i],i*slice,82-height/2,slice+1,height);U.Fill(head[i],1f,.65f+.08f*wave,.19f,1);
   }
   for(int i=0;i<lights.Length;i++){
    float light=(float)(.5+.5*Math.Sin(clock.Elapsed.TotalSeconds*2.6+i*.8)),size=3+2*light;
    float centerX=nose+body*((i%4)+1)/5,centerY=i<4?18:146;
    U.Rect(lights[i],centerX-size/2,centerY-size/2,size,size);U.Fill(lights[i],1f,.91f,.53f,.35f+.6f*light);
   }
   U.Rect(text,nose+12,35,Math.Max(30,body-25),94);U.Length(text,"fontSize",(width<300?14:19)*1.5f);
   N.Call(arrow,"BringToFront");
  }
 }
}
