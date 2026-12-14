using System;
using N=TikMnG.Ant.NativeRuntime;
using A=TikMnG.Ant.NativeRuntime.Arg;

namespace TikMnG.Ant {
 // Main-thread only. One invisible local, non-convex walkable collider;
 // the fruit volume remains the sole owner of edible quantities/positions.
 public static class AntMoundSurface {
  // Keep 0.4 m sampling as the world expands. Native Ground is the floor;
  // this patch has no bottom or skirt that could trap a player below its edge.
  const int Divisions=80,Side=Divisions+1,TopCount=Side*Side,VertexCount=TopCount;
  const float HalfWidth=16f,Cell=2*HalfWidth/Divisions,RecenterDistance=6f;
  static readonly float[] vertices=new float[VertexCount*3];
  static readonly int[] indices=new int[Divisions*Divisions*6];
  static readonly byte[] vertexBytes=new byte[VertexCount*12],indexBytes=new byte[indices.Length*4];
  static AntFruitVolume volume;
  static V3 patchCenter;
  static IntPtr root,mesh,spareMesh,collider;static bool spareHasTriangles;
  static IntPtr setVertices,setTriangles,recalculateNormals,recalculateBounds,setColliderMesh;
  static bool dirty,uploadPending;static float nextUpdate;

  public static void Bind(AntFruitVolume next){
   Clear();if(next==null)return;volume=next;
   try{
    var meshType=U.Core("Mesh");
    var colliderType=N.Class("UnityEngine.PhysicsModule.dll","UnityEngine","MeshCollider");
    setVertices=N.Exact(meshType,"set_vertices","UnityEngine.Vector3[]");
    setTriangles=N.Exact(meshType,"set_triangles","System.Int32[]");
    recalculateNormals=N.Exact(meshType,"RecalculateNormals");
    recalculateBounds=N.Exact(meshType,"RecalculateBounds");
    setColliderMesh=N.Exact(colliderType,"set_sharedMesh","UnityEngine.Mesh");
    root=U.Create("TikMnG mound surface");U.Active(root,false);
    N.Call(root,"set_layer",A.I(AntGardenBounds.GroundLayer));
    mesh=N.New(meshType);spareMesh=N.New(meshType);spareHasTriangles=false;
    // This mesh is collision only. Never show a brown substitute for fruit.
    collider=U.Add(root,colliderType);
    N.Invoke(N.Exact(colliderType,"set_convex","System.Boolean"),collider,A.B(false));
    N.Invoke(N.Exact(colliderType,"set_isTrigger","System.Boolean"),collider,A.B(false));
    BuildLayout();Rebuild(Snap(new V3(0,0,AntFruitVolume.StartZ)),true);nextUpdate=U.Time+1;U.Active(root,true);
    N.Log("AntMoundSurface: invisible 32m local walking patch; same 0.4m cells; 6m recenter; no skirt or perimeter walls.");
   }catch{Clear();throw;}
  }

  public static void MarkDirty(){if(volume!=null)dirty=true;}
  // Compatibility while the caller switches to Tick(playerCenter).
  public static void Tick(){Tick(patchCenter);}
  public static void Tick(V3 center){
   if(volume==null||root==IntPtr.Zero||!Finite(center.X)||!Finite(center.Z))return;
   float dx=center.X-patchCenter.X,dz=center.Z-patchCenter.Z;
   bool recenter=dx*dx+dz*dz>=RecenterDistance*RecenterDistance;
   if(!recenter&&!dirty)return;
   float now=U.Time;if(!recenter&&now<nextUpdate)return;nextUpdate=now+.25f;
   // Recenter immediately, before an edge can approach the player. Height-only
   // dirty work is capped at 1 Hz and skips the native recook when unchanged.
   Rebuild(recenter?Snap(center):patchCenter,false);
  }
  static bool Finite(float n){return !float.IsNaN(n)&&!float.IsInfinity(n);}
  // Even-cell moves preserve alternating triangle diagonals in the overlap.
  static V3 Snap(V3 p){float step=2*Cell;return new V3((float)Math.Round(p.X/step)*step,0,AntFruitVolume.StartZ+(float)Math.Round((p.Z-AntFruitVolume.StartZ)/step)*step);}

  static void BuildLayout(){
   int k=0;
   for(int z=0;z<Divisions;z++)for(int x=0;x<Divisions;x++){
    int a=z*Side+x,b=a+1,c=a+Side,d=c+1;
    // Alternate diagonals for a natural triangulated shoulder, always facing up.
    if(((x+z)&1)==0){Triangle(ref k,a,c,b);Triangle(ref k,b,c,d);}
    else{Triangle(ref k,a,c,d);Triangle(ref k,a,d,b);}
   }
   Buffer.BlockCopy(indices,0,indexBytes,0,indexBytes.Length);
  }
  static void MoveSamples(V3 center){
   // World-aligned lattice: old/new overlap samples have identical coordinates.
   // The Transform never moves while its previous collision mesh is active.
   int cx=(int)Math.Round(center.X/Cell),cz=(int)Math.Round((center.Z-AntFruitVolume.StartZ)/Cell);
   for(int z=0;z<Side;z++)for(int x=0;x<Side;x++){
    int v=(z*Side+x)*3;vertices[v]=(cx+x-Divisions/2)*Cell;vertices[v+2]=AntFruitVolume.StartZ+(cz+z-Divisions/2)*Cell;
   }
  }
  static void Triangle(ref int k,int a,int b,int c){indices[k++]=a;indices[k++]=b;indices[k++]=c;}

  static bool SampleHeights(){
   bool changed=false;float ground=volume.Ground;
   if(float.IsNaN(ground)||float.IsInfinity(ground))throw new InvalidOperationException("Invalid mound ground");
   for(int i=0;i<TopCount;i++){
    int v=i*3;float height=AntNativeFood.WalkHeight(vertices[v],vertices[v+2]);
    if(float.IsNaN(height)||float.IsInfinity(height))throw new InvalidOperationException("Invalid mound height");
    // Empty cells stay just below native grass, never extend a nearest column.
    if(height<=ground)height=ground-.03f;
    if(vertices[v+1]!=height){changed=uploadPending=true;vertices[v+1]=height;}
   }
   return changed;
  }
  static void Rebuild(V3 center,bool first){
   if(first||center.X!=patchCenter.X||center.Z!=patchCenter.Z){MoveSamples(center);uploadPending=true;}
   bool changed=SampleHeights();
   if(!changed&&!first&&!uploadPending){dirty=false;return;}
   uploadPending=true;
   Buffer.BlockCopy(vertices,0,vertexBytes,0,vertexBytes.Length);
   // Build the unused mesh while the collider still owns its previous shape.
   // No null sharedMesh interval and no mutation of the active collision mesh.
   IntPtr target=first?mesh:spareMesh;
   N.Invoke(setVertices,target,A.Ref(N.StructArray(U.Core("Vector3"),vertexBytes,12)));
   if(first||!spareHasTriangles)N.Invoke(setTriangles,target,A.Ref(N.StructArray(N.Class("mscorlib.dll","System","Int32"),indexBytes,4)));
   N.Invoke(recalculateNormals,target);N.Invoke(recalculateBounds,target);
   N.Invoke(setColliderMesh,collider,A.Ref(target));
   if(!first){spareMesh=mesh;mesh=target;spareHasTriangles=true;}
   patchCenter=center;uploadPending=dirty=false;
  }

  static void Clear(){
   volume=null;patchCenter=new V3();uploadPending=dirty=false;nextUpdate=0;
   // Destroy is deferred by Unity; deactivate the old collider/rendering now.
   try{if(root!=IntPtr.Zero){U.Active(root,false);U.Destroy(root);}}
   finally{
    root=collider=IntPtr.Zero;
    try{U.Destroy(mesh);}finally{
     mesh=IntPtr.Zero;
     try{U.Destroy(spareMesh);}finally{spareMesh=IntPtr.Zero;spareHasTriangles=false;}
    }
   }
  }
 }
}
