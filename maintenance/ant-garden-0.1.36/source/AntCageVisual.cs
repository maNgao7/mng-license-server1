using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using N=TikMnG.Ant.NativeRuntime;
using A=TikMnG.Ant.NativeRuntime.Arg;
namespace TikMnG.Ant {
 // One opaque native mesh/material/renderer, zero colliders/rigid bodies.
 // Fixed topology: <=4096 vertices / <=4096 triangles, independent of growth.
 public static class AntCageVisual {
  public const int MaxVertices=4096,MaxTriangles=4096;
  static IntPtr root,mesh,material,owner;static int level=-1;static long fat=-1;static bool visible;
  public static V3 Center{get;private set;}public static V3 Size{get;private set;}public static float Duration{get;private set;}
  public static V3 RootOrigin{get;private set;}public static V3 BodyBounds{get;private set;}public static V3 BodyCenterOffset{get;private set;}
  public static V3 MinPosition{get;private set;}public static V3 MaxPosition{get;private set;}
  public static int VertexCount{get;private set;}public static int TriangleCount{get;private set;}
  public static bool Active{get{return visible&&root!=IntPtr.Zero;}}
  // Main calls AFTER the native motor step and writes only when this differs.
  // Y is bounded too: no snap to origin, no forced flight or motor freezing.
  public static V3 ClampPosition(V3 current){return Active?AntCageRules.ClampToLimits(current,MinPosition,MaxPosition):current;}
  public static void Clear(){
   if(root!=IntPtr.Zero){U.Active(root,false);U.Destroy(root);}U.Destroy(mesh);U.Destroy(material);
   root=mesh=material=owner=IntPtr.Zero;visible=false;level=-1;fat=-1;Duration=0;VertexCount=TriangleCount=0;
   RootOrigin=Center=Size=BodyBounds=BodyCenterOffset=MinPosition=MaxPosition=new V3();
  }
  public static void Tick(IntPtr player,V3 origin,float seconds){
   if(player==IntPtr.Zero||seconds<=0||float.IsNaN(seconds)||float.IsInfinity(seconds))return;
   if(owner!=IntPtr.Zero&&owner!=player)Clear();Duration=Math.Max(Duration,seconds);
   long nextFat=AntDigestion.TotalEaten/AntProgression.FatStepFruit;
   if(Active&&level==AntGame.Level&&fat==nextFat)return;
   if(owner==IntPtr.Zero){RootOrigin=origin;owner=player;}
   Build(player);level=AntGame.Level;fat=nextFat;
  }
  static bool Finite(V3 p){return !float.IsNaN(p.X)&&!float.IsNaN(p.Y)&&!float.IsNaN(p.Z)&&!float.IsInfinity(p.X)&&!float.IsInfinity(p.Y)&&!float.IsInfinity(p.Z);}
  static void MeasureBody(IntPtr player,out V3 dimensions,out V3 offset){
   var transform=U.Transform(player);V3 position=U.Position(transform),scale=U.Scale(transform);
   dimensions=AntCageRules.BodySize(new V3(scale.X*.45f,scale.Y*.35f,scale.Z*.75f));offset=new V3(0,dimensions.Y*.5f,0);
   try{
    var renderer=N.TypeObject(U.Core("Renderer"));
    var all=N.Invoke(N.Exact(U.Core("GameObject"),"GetComponentsInternal","System.Type","System.Boolean","System.Boolean","System.Boolean","System.Boolean","System.Object"),U.GameObject(player),A.Ref(renderer),A.B(false),A.B(true),A.B(false),A.B(false),A.Ref(IntPtr.Zero));
    int count=all==IntPtr.Zero?0:(int)Marshal.ReadInt64(all,24);bool found=false;V3 minimum=new V3(),maximum=new V3();
    for(int i=0;i<count&&i<64;i++){
     var item=Marshal.ReadIntPtr(all,32+i*IntPtr.Size);if(item==IntPtr.Zero)continue;
     string type=N.ObjectName(item);if(type!="MeshRenderer"&&type!="SkinnedMeshRenderer")continue;
     if(!N.Bool(N.Call(item,"get_enabled"))||!N.Bool(N.Call(U.GameObject(item),"get_activeInHierarchy")))continue;
     var b=N.CopyUnboxed(N.Call(item,"get_bounds"),24);
     V3 c=new V3(BitConverter.ToSingle(b,0),BitConverter.ToSingle(b,4),BitConverter.ToSingle(b,8)),e=new V3(BitConverter.ToSingle(b,12),BitConverter.ToSingle(b,16),BitConverter.ToSingle(b,20));
     if(!Finite(c)||!Finite(e)||e.X<0||e.Y<0||e.Z<0||e.Length<.001f||e.Length>10000)continue;
     var low=c-e;var high=c+e;if(!found){minimum=low;maximum=high;found=true;}else{minimum=new V3(Math.Min(minimum.X,low.X),Math.Min(minimum.Y,low.Y),Math.Min(minimum.Z,low.Z));maximum=new V3(Math.Max(maximum.X,high.X),Math.Max(maximum.Y,high.Y),Math.Max(maximum.Z,high.Z));}
    }
    if(found){dimensions=AntCageRules.BodySize(maximum-minimum);offset=(maximum+minimum)*.5f-position;}
   }catch(Exception e){N.Log("Cage bounds fallback: "+e.Message);}
  }
  static void Build(IntPtr player){
   V3 dimensions,offset;MeasureBody(player,out dimensions,out offset);
   V3 size=AntCageRules.FitSize(dimensions,offset),center=AntCageRules.CageCenter(RootOrigin,size,dimensions,offset);
   AntCageRules.Limits limits=AntCageRules.CalculateLimits(RootOrigin,size,dimensions,offset);
   float[] vertices;int[] ids;BuildGeometry(size,out vertices,out ids);
   try{
    if(root==IntPtr.Zero){
     root=U.Create("TikMnG · Demir hapis kafesi");U.Active(root,false);mesh=N.New(U.Core("Mesh"));
     N.Call(U.Add(root,U.Core("MeshFilter")),"set_sharedMesh",A.Ref(mesh));
     material=U.Material(.32f,.38f,.43f);var set=N.Exact(U.Core("Material"),"SetFloat","System.String","System.Single");
     N.Invoke(set,material,A.String("_Metallic"),A.F(.75f));N.Invoke(set,material,A.String("_Smoothness"),A.F(.42f));
     N.Invoke(set,material,A.String("_SpecularHighlights"),A.F(1));N.Invoke(set,material,A.String("_EnvironmentReflections"),A.F(1));
     N.Call(U.Add(root,U.Core("MeshRenderer")),"set_sharedMaterial",A.Ref(material));
    }
    // Reuse the same native objects on growth; never recreate per-bar objects.
    byte[] vb=new byte[vertices.Length*4],ib=new byte[ids.Length*4];Buffer.BlockCopy(vertices,0,vb,0,vb.Length);Buffer.BlockCopy(ids,0,ib,0,ib.Length);
    N.Call(mesh,"set_vertices",A.Ref(N.StructArray(U.Core("Vector3"),vb,12)));N.Call(mesh,"set_triangles",A.Ref(N.StructArray(N.Class("mscorlib.dll","System","Int32"),ib,4)));
    N.Call(mesh,"RecalculateNormals");N.Call(mesh,"RecalculateBounds");U.Position(U.Transform(root),center);U.Active(root,true);visible=true;
    Size=size;Center=center;BodyBounds=dimensions;BodyCenterOffset=offset;MinPosition=limits.Minimum;MaxPosition=limits.Maximum;VertexCount=vertices.Length/3;TriangleCount=ids.Length/3;
   }catch{Clear();throw;}
  }
  // Pure geometry entry for the narrow cage regression; it invokes no native API.
  static void BuildGeometry(V3 size,out float[] vertices,out int[] ids){
   var v=new List<float>(MaxVertices*3);var t=new List<int>(MaxTriangles*3);
   float x=size.X*.5f,z=size.Z*.5f,h=size.Y,f=AntCageRules.FrameThickness(size),bar=f*.28f,top=h*.5f,bottom=-top;
   // Octagonal corner posts, collars and foot plates give a strong outer silhouette.
   for(int sx=-1;sx<=1;sx+=2)for(int sz=-1;sz<=1;sz+=2){
    Rod(v,t,new V3(sx*x,bottom,sz*z),new V3(sx*x,top,sz*z),f*.5f);
    Box(v,t,new V3(sx*x,bottom,sz*z),new V3(f*2,f*.5f,f*2));
    foreach(float y in new[]{bottom+f,top-f})Box(v,t,new V3(sx*x,y,sz*z),new V3(f*1.35f,f*.6f,f*1.35f));
   }
   for(int side=-1;side<=1;side+=2)foreach(float y in new[]{bottom,top}){
    Box(v,t,new V3(0,y,side*z),new V3(size.X,f,f));Box(v,t,new V3(side*x,y,0),new V3(f,f,size.Z));
   }
   // Seven evenly spaced bars per wall; leave an actual opening for the closed door.
   float door=x*.44f,front=-z-f*.45f;
   for(int n=1;n<8;n++){
    float a=n/4f-1;
    for(int side=-1;side<=1;side+=2)Rod(v,t,new V3(side*x,bottom,a*z),new V3(side*x,top,a*z),bar);
    Rod(v,t,new V3(a*x,bottom,z),new V3(a*x,top,z),bar);
    if(Math.Abs(a*x)>door+f)Rod(v,t,new V3(a*x,bottom,-z),new V3(a*x,top,-z),bar);
   }
   // Single sparse roof grid; no duplicate ribs and no opaque lid over the ant.
   for(int n=1;n<=5;n++){float a=n/3f-1;Rod(v,t,new V3(a*x,top,-z),new V3(a*x,top,z),bar);}
   Rod(v,t,new V3(-x,top,0),new V3(x,top,0),bar);
   // Inset four-sided door with three bars, a waist rail and two visible hinges.
   float doorBottom=bottom+f,doorTop=top-f,doorHeight=doorTop-doorBottom;
   foreach(int side in new[]{-1,1})Box(v,t,new V3(side*door,0,front),new V3(f*.85f,doorHeight,f*.85f));
   foreach(float y in new[]{doorBottom,doorTop,-h*.18f})Box(v,t,new V3(0,y,front),new V3(door*2,f*.8f,f*.85f));
   for(int n=-1;n<=1;n++)Rod(v,t,new V3(n*door*.5f,doorBottom,front),new V3(n*door*.5f,doorTop,front),bar);
   foreach(float y in new[]{-h*.27f,h*.27f}){
    Box(v,t,new V3(-door,y,front-f*.45f),new V3(f*2.3f,f*1.5f,f*.45f));
    Rod(v,t,new V3(-door,y-f*1.3f,front-f),new V3(-door,y+f*1.3f,front-f),f*.65f);
   }
   // Latch, hanging padlock and open U-shaped shackle are all in this same mesh.
   float u=Math.Min(size.X*.055f,f*2.1f),lockX=door-f*.7f,lockY=-h*.06f,lockZ=front-f*1.7f;
   Box(v,t,new V3(door,lockY+u,front-f*.6f),new V3(u*2.4f,f*.65f,f*.5f));
   Box(v,t,new V3(lockX,lockY-u*.3f,lockZ),new V3(u*2.2f,u*1.9f,u*.8f));
   Box(v,t,new V3(lockX,lockY-u*.3f,lockZ-u*.15f),new V3(u*1.8f,u*2.1f,u*.7f));
   foreach(int side in new[]{-1,1})Rod(v,t,new V3(lockX+side*u*.65f,lockY+u*.65f,lockZ),new V3(lockX+side*u*.65f,lockY+u*1.8f,lockZ),u*.18f);
   Rod(v,t,new V3(lockX-u*.65f,lockY+u*1.8f,lockZ),new V3(lockX+u*.65f,lockY+u*1.8f,lockZ),u*.18f);
   if(v.Count/3>MaxVertices||t.Count/3>MaxTriangles)throw new InvalidOperationException("Cage mesh budget exceeded");
   vertices=v.ToArray();ids=t.ToArray();
  }
  static void Vertex(List<float> v,V3 p){v.Add(p.X);v.Add(p.Y);v.Add(p.Z);}
  static readonly int[] BoxFaces={0,2,3,1,4,5,7,6,0,1,5,4,2,6,7,3,0,4,6,2,1,3,7,5};
  static void Box(List<float> v,List<int> t,V3 c,V3 size){
   // Split face vertices keep metal rails flat-shaded rather than melted/smooth.
   for(int face=0;face<6;face++){
    int start=v.Count/3;
    for(int j=0;j<4;j++){int n=BoxFaces[face*4+j];Vertex(v,new V3(c.X+((n&1)==0?-.5f:.5f)*size.X,c.Y+((n&2)==0?-.5f:.5f)*size.Y,c.Z+((n&4)==0?-.5f:.5f)*size.Z));}
    t.Add(start);t.Add(start+1);t.Add(start+2);t.Add(start);t.Add(start+2);t.Add(start+3);
   }
  }
  static V3 Cross(V3 a,V3 b){return new V3(a.Y*b.Z-a.Z*b.Y,a.Z*b.X-a.X*b.Z,a.X*b.Y-a.Y*b.X);}
  static void Rod(List<float> v,List<int> t,V3 a,V3 b,float radius){
   const int sides=8;V3 d=b-a;d=d*(1/d.Length);V3 u=Cross(d,Math.Abs(d.Y)<.9f?new V3(0,1,0):new V3(1,0,0));u=u*(1/u.Length);V3 w=Cross(d,u);int start=v.Count/3;
   // Separate cap rings preserve a clean metal end without hardening side normals.
   for(int ring=0;ring<4;ring++)for(int n=0;n<sides;n++){double angle=n*Math.PI*2/sides;Vertex(v,((ring&1)==0?a:b)+(u*(float)Math.Cos(angle)+w*(float)Math.Sin(angle))*radius);}
   Vertex(v,a);Vertex(v,b);
   for(int n=0;n<sides;n++){
    int next=(n+1)%sides;t.Add(start+n);t.Add(start+next);t.Add(start+sides+n);t.Add(start+next);t.Add(start+sides+next);t.Add(start+sides+n);
    t.Add(start+sides*4);t.Add(start+sides*2+next);t.Add(start+sides*2+n);t.Add(start+sides*4+1);t.Add(start+sides*3+n);t.Add(start+sides*3+next);
   }
  }
 }
}
