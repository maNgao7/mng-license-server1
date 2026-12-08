using System;
using System.Numerics;
using N=TikMnG.Carrot.NativeRuntime;
using A=TikMnG.Carrot.NativeRuntime.Arg;
using U=TikMnG.Carrot.NativeUi;

namespace TikMnG.Carrot {
 public static class HandHarvestIndicator {
  const int Segments=20;
  static readonly IntPtr[] dots=new IntPtr[Segments];
  static readonly byte[][] points=new byte[Segments][];
  static IntPtr panel,cameraType,screenType;
  static long sequence;
  static bool shown;

  public static void Build(IntPtr root){
   panel=U.Box(root,0,0,0,0,0);
   N.Call(panel,"set_pickingMode",A.I(1));
   for(int i=0;i<Segments;i++){
    var dot=U.Box(panel,0,0,4,4,1);
    U.Fill(dot,1f,.83f,.33f,.82f);
    HelperPortraits.Round(dot,2,false);
    N.Call(dot,"set_pickingMode",A.I(1));
    dots[i]=dot;
   }
   U.Display(panel,false);
   cameraType=N.Class("UnityEngine.CoreModule.dll","UnityEngine","Camera");
   screenType=N.Class("UnityEngine.CoreModule.dll","UnityEngine","Screen");
  }

  public static void Reattach(IntPtr root){N.Call(root,"Add",A.Ref(panel));}

  static void Rebuild(byte[] center){
   var origin=new Vector3(BitConverter.ToSingle(center,0),BitConverter.ToSingle(center,4),BitConverter.ToSingle(center,8));
   if(!(origin.LengthSquared()>1))return;
   var normal=Vector3.Normalize(origin);
   var tangent=Vector3.Normalize(Vector3.Cross(normal,Math.Abs(normal.Y)<.9f?Vector3.UnitY:Vector3.UnitX));
   var bitangent=Vector3.Cross(normal,tangent);
   origin+=normal*.28f;
   for(int i=0;i<Segments;i++){
    double angle=2*Math.PI*i/Segments;
    var direction=tangent*(float)Math.Cos(angle)+bitangent*(float)Math.Sin(angle);
    var point=origin+direction*NativeHandHarvest.Radius;
    if(points[i]==null)points[i]=new byte[12];
    Buffer.BlockCopy(new[]{point.X,point.Y,point.Z},0,points[i],0,12);
   }
  }

  public static void Tick(bool visible,float width,float height,int frame){
   var center=NativeHandHarvest.LastCenter;
   if(!visible||center==null||DateTime.UtcNow>=NativeHandHarvest.VisibleUntil){
    if(shown){U.Display(panel,false);shown=false;}
    return;
   }
   if(sequence!=NativeHandHarvest.Sequence){
    sequence=NativeHandHarvest.Sequence;
    Rebuild(center);
   }else if(frame%3!=0)return;
   var camera=N.Static(cameraType,"get_main");
   if(camera==IntPtr.Zero||points[0]==null)return;
   float screenWidth=N.Int(N.Static(screenType,"get_width"));
   float screenHeight=N.Int(N.Static(screenType,"get_height"));
   if(screenWidth<=0||screenHeight<=0)return;
   if(!shown){U.Display(panel,true);shown=true;}
   for(int i=0;i<Segments;i++){
    var screen=N.CopyUnboxed(N.Call(camera,"WorldToScreenPoint",A.Bytes(points[i])),12);
    float x=BitConverter.ToSingle(screen,0)/screenWidth*width;
    float y=height-BitConverter.ToSingle(screen,4)/screenHeight*height;
    bool onScreen=BitConverter.ToSingle(screen,8)>0&&x>=0&&x<=width&&y>=0&&y<=height;
    U.Display(dots[i],onScreen);
    if(onScreen)U.Rect(dots[i],x-2,y-2,4,4);
   }
  }
 }
}
