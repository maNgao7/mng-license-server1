using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using N=TikMnG.Carrot.NativeRuntime;
using A=TikMnG.Carrot.NativeRuntime.Arg;
using U=TikMnG.Carrot.NativeUi;
namespace TikMnG.Carrot {
 // Bounded screen-space halos track real nonempty native sectors. Back-side
 // sectors are occluded; rotating the native Tab view reveals their halos.
 public static class CarrotMapGlow {
  const int Limit=512;static IntPtr root,field;static byte[][] points;static int at;
  static readonly List<IntPtr> dots=new List<IntPtr>();static readonly Stopwatch time=Stopwatch.StartNew();
  public static int VisibleCount {get;private set;}
  public static void Build(IntPtr r){root=r;}
  public static void Reattach(IntPtr r){root=r;foreach(var d in dots)N.Call(root,"Add",A.Ref(d));}
  static IntPtr Dot(int index){while(dots.Count<=index){var d=U.Box(root,0,0,14,14,0);U.Fill(d,1f,.74f,.12f,.35f);var core=U.Box(d,5,5,4,4,1);U.Fill(core,1f,1f,.48f,1);dots.Add(d);}return dots[index];}
  public static void Tick(bool open,float width,float height){
   VisibleCount=0;
   if(open){
    var f=N.Static(N.Class("CarrotPlanet.dll","CarrotPlanet","CarrotField"),"get_Instance");
    if(f!=IntPtr.Zero){
     if(field!=f){field=f;int n=N.Int(N.Call(f,"get_SectorCount"));if(n<1||n>4096)throw new Exception("Harita sektör sınırı geçersiz.");points=new byte[n][];at=0;}
     var watch=Stopwatch.StartNew();int steps=0;while(at<points.Length&&steps++<32&&watch.Elapsed.TotalMilliseconds<1.5){points[at]=N.CopyUnboxed(N.Call(field,"SectorCenter",A.I(at)),12);at++;}
     var camera=N.Static(N.Class("UnityEngine.CoreModule.dll","UnityEngine","Camera"),"get_main");
     if(camera!=IntPtr.Zero){var cam=N.CopyUnboxed(N.Call(N.Call(camera,"get_transform"),"get_position"),12);var grown=N.RefField(field,"_grown");float sw=N.Int(N.Static(N.Class("UnityEngine.CoreModule.dll","UnityEngine","Screen"),"get_width")),sh=N.Int(N.Static(N.Class("UnityEngine.CoreModule.dll","UnityEngine","Screen"),"get_height"));
      for(int i=0;i<at&&VisibleCount<Limit;i++){
       if(Marshal.ReadInt32(grown,32+i*4)<=0)continue;var p=points[i];double facing=0;for(int k=0;k<3;k++){float v=BitConverter.ToSingle(p,k*4);facing+=v*(BitConverter.ToSingle(cam,k*4)-v);}if(facing<=0)continue;
       var screen=N.CopyUnboxed(N.Call(camera,"WorldToScreenPoint",A.Bytes(p)),12);float x=BitConverter.ToSingle(screen,0)/sw*width,y=height-BitConverter.ToSingle(screen,4)/sh*height;if(BitConverter.ToSingle(screen,8)<=0||x<0||x>width||y<0||y>height)continue;
       float size=12+(float)Math.Sin(time.Elapsed.TotalSeconds*3+i*.4)*3;var dot=Dot(VisibleCount++);U.Rect(dot,x-size/2,y-size/2,size,size);U.Display(dot,true);
      }
     }
    }
   }
   for(int i=VisibleCount;i<dots.Count;i++)U.Display(dots[i],false);
  }
 }
}
