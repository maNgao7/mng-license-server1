using System;
using System.Runtime.InteropServices;
using N=TikMnG.Ant.NativeRuntime;
using A=TikMnG.Ant.NativeRuntime.Arg;
namespace TikMnG.Ant {
 [StructLayout(LayoutKind.Sequential)] public struct V3 {
  public float X,Y,Z;public V3(float x,float y,float z){X=x;Y=y;Z=z;}
  public float Length {get{return (float)Math.Sqrt(X*X+Y*Y+Z*Z);}}
  public static V3 operator +(V3 a,V3 b){return new V3(a.X+b.X,a.Y+b.Y,a.Z+b.Z);}
  public static V3 operator -(V3 a,V3 b){return new V3(a.X-b.X,a.Y-b.Y,a.Z-b.Z);}
  public static V3 operator *(V3 a,float b){return new V3(a.X*b,a.Y*b,a.Z*b);}
  public byte[] Bytes(){var b=new byte[12];Buffer.BlockCopy(new float[]{X,Y,Z},0,b,0,12);return b;}
 }
 public static class U {
  public static IntPtr Core(string name){return N.Class("UnityEngine.CoreModule.dll","UnityEngine",name);}
  public static IntPtr Create(string name){return N.Construct(Core("GameObject"),A.String(name));}
  public static IntPtr Add(IntPtr go,IntPtr cls){return N.Invoke(N.Exact(Core("GameObject"),"AddComponent","System.Type"),go,A.Ref(N.TypeObject(cls)));}
  public static IntPtr Transform(IntPtr obj){return N.Call(obj,"get_transform");}
  public static IntPtr GameObject(IntPtr obj){return N.Call(obj,"get_gameObject");}
  public static V3 Position(IntPtr t){return (V3)Marshal.PtrToStructure(N.Unbox(N.Call(t,"get_position")),typeof(V3));}
  public static void Position(IntPtr t,V3 p){N.Call(t,"set_position",A.Bytes(p.Bytes()));}
  public static V3 Scale(IntPtr t){return (V3)Marshal.PtrToStructure(N.Unbox(N.Call(t,"get_localScale")),typeof(V3));}
  public static void Scale(IntPtr t,V3 s){N.Call(t,"set_localScale",A.Bytes(s.Bytes()));}
  public static IntPtr Find(IntPtr cls){return N.Invoke(N.Exact(Core("Object"),"FindFirstObjectByType","System.Type","UnityEngine.FindObjectsInactive"),IntPtr.Zero,A.Ref(N.TypeObject(cls)),A.I(0));}
  public static IntPtr FindAll(IntPtr cls){return N.Invoke(N.Exact(Core("Object"),"FindObjectsByType","System.Type","UnityEngine.FindObjectsInactive","UnityEngine.FindObjectsSortMode"),IntPtr.Zero,A.Ref(N.TypeObject(cls)),A.I(0),A.I(0));}
  public static void Destroy(IntPtr go){if(go!=IntPtr.Zero)N.Invoke(N.Exact(Core("Object"),"Destroy","UnityEngine.Object"),IntPtr.Zero,A.Ref(go));}
  public static void Active(IntPtr go,bool on){N.Call(go,"SetActive",A.B(on));}
  public static IntPtr Material(float r,float g,float b){
   var shader=N.Static(Core("Shader"),"Find",A.String("Universal Render Pipeline/Lit"));if(shader==IntPtr.Zero)shader=N.Static(Core("Shader"),"Find",A.String("Standard"));
   var mat=N.Allocate(Core("Material"));N.Invoke(N.Exact(Core("Material"),".ctor","UnityEngine.Shader"),mat,A.Ref(shader));var color=new byte[16];Buffer.BlockCopy(new float[]{r,g,b,1},0,color,0,16);N.Call(mat,"set_color",A.Bytes(color));
   var set=N.Exact(Core("Material"),"SetFloat","System.String","System.Single");
   N.Invoke(set,mat,A.String("_Metallic"),A.F(0));N.Invoke(set,mat,A.String("_Smoothness"),A.F(.12f));N.Invoke(set,mat,A.String("_SpecularHighlights"),A.F(0));N.Invoke(set,mat,A.String("_EnvironmentReflections"),A.F(0));return mat;
  }
  public static IntPtr Primitive(int shape,V3 p,V3 scale,float r,float g,float b){
   var go=Create("TikMnG shape");var t=Transform(go);Position(t,p);Scale(t,scale);float[] vertices;int[] triangles;
   if(shape==3){vertices=new float[]{-.5f,-.5f,-.5f,.5f,-.5f,-.5f,.5f,.5f,-.5f,-.5f,.5f,-.5f,-.5f,-.5f,.5f,.5f,-.5f,.5f,.5f,.5f,.5f,-.5f,.5f,.5f};triangles=new int[]{0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,3,7,6,3,6,2,0,4,7,0,7,3,1,2,6,1,6,5};}
   else{const int rings=6,sides=8;vertices=new float[(rings+1)*(sides+1)*3];triangles=new int[rings*sides*6];int v=0,k=0;for(int y=0;y<=rings;y++){double a=y*Math.PI/rings;for(int x=0;x<=sides;x++){double z=x*2*Math.PI/sides;vertices[v++]=(float)(Math.Sin(a)*Math.Cos(z)*.5);vertices[v++]=(float)Math.Cos(a)*.5f;vertices[v++]=(float)(Math.Sin(a)*Math.Sin(z)*.5);}}for(int y=0;y<rings;y++)for(int x=0;x<sides;x++){int i=y*(sides+1)+x;triangles[k++]=i;triangles[k++]=i+1;triangles[k++]=i+sides+1;triangles[k++]=i+1;triangles[k++]=i+sides+2;triangles[k++]=i+sides+1;}}
   byte[] vb=new byte[vertices.Length*4],ib=new byte[triangles.Length*4];Buffer.BlockCopy(vertices,0,vb,0,vb.Length);Buffer.BlockCopy(triangles,0,ib,0,ib.Length);var mesh=N.New(Core("Mesh"));N.Call(mesh,"set_vertices",A.Ref(N.StructArray(Core("Vector3"),vb,12)));N.Call(mesh,"set_triangles",A.Ref(N.StructArray(N.Class("mscorlib.dll","System","Int32"),ib,4)));N.Call(mesh,"RecalculateNormals");N.Call(mesh,"RecalculateBounds");N.Call(Add(go,Core("MeshFilter")),"set_sharedMesh",A.Ref(mesh));N.Call(Add(go,Core("MeshRenderer")),"set_sharedMaterial",A.Ref(Material(r,g,b)));return go;
  }
  public static IntPtr Clone(IntPtr go){return N.Invoke(N.Exact(Core("Object"),"Instantiate","UnityEngine.Object"),IntPtr.Zero,A.Ref(go));}
  public static void Enable(IntPtr component,bool on){N.Call(component,"set_enabled",A.B(on));}
  public static float Ground(float x,float z,float nearY){var hit=Marshal.AllocHGlobal(64);try{float from=nearY+2;for(int attempt=0;attempt<8;attempt++){var p=N.Static(N.Class("UnityEngine.PhysicsModule.dll","UnityEngine","Physics"),"Raycast",A.Bytes(new V3(x,from,z).Bytes()),A.Bytes(new V3(0,-1,0).Bytes()),A.Ref(hit),A.F(20),A.I(-1),A.I(1));if(!N.Bool(p))return nearY;float y=(float)Marshal.PtrToStructure(IntPtr.Add(hit,4),typeof(float));var col=N.Static(Core("Object"),"FindObjectFromInstanceID",A.I(Marshal.ReadInt32(hit,40)));if(col!=IntPtr.Zero){var go=GameObject(col);var food=N.Invoke(N.Exact(Core("GameObject"),"GetComponentInParent","System.Type","System.Boolean"),go,A.Ref(N.TypeObject(N.Class("Assembly-CSharp.dll","SfANT.Gameplay.Food","FoodItem"))),A.B(false));var ant=N.Invoke(N.Exact(Core("GameObject"),"GetComponentInParent","System.Type","System.Boolean"),go,A.Ref(N.TypeObject(N.Class("Assembly-CSharp.dll","SfANT.Gameplay.Player","AntController"))),A.B(false));if(food!=IntPtr.Zero||ant!=IntPtr.Zero){from=y-.03f;continue;}}return y;}return nearY;}finally{Marshal.FreeHGlobal(hit);}}
  public static int Frame {get{return N.Int(N.Static(Core("Time"),"get_frameCount"));}}
  public static float Time {get{return N.Float(N.Static(Core("Time"),"get_unscaledTime"));}}
 }
}
