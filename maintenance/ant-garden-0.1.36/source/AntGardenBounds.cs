using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using N=TikMnG.Ant.NativeRuntime;
using A=TikMnG.Ant.NativeRuntime.Arg;

namespace TikMnG.Ant {
 // Main-thread only. Geometry contract verified against the actual Unity 6000.3.13f1
 // serialized level3 (Pile): Map/{Fence,Bounds,Pile,Ground,OuterGround,Scenery}.
 // Only Ground and the fence/boundaries expand; Map, scenery and actors stay native.
 public static class AntGardenBounds {
  public const int ClusterCount=49;
  public const int PointsPerCluster=256;
  const int ClusterSide=7, PointSide=16;
  const float WidthFactor=AntFruitVolume.GardenWidthFactor, HeightFactor=1.65f, Inset=2.2f, ClusterRadius=3.1f;
  public const float CeilingHeight=512f;
  public const float FruitAnchorClearance=.08f;
  const float OriginalHalf=32.940002f, CenterZ=-3.660000f;
  static readonly V3 Center=new V3(0,0,CenterZ);
  static IntPtr region,ground,outerGround,raycast;
  static V3 min,max,fruitMin,fruitMax;
  static bool ready;
  static int groundLayer=6;
  internal static int GroundLayer {get{return groundLayer;}}
  static IntPtr texturedRenderer,originalGroundMaterial,groundMaterial;
  static IntPtr nestCover,coveredHole;static bool nestWasLocked,nestWasEnabled;
  static readonly V3[] points=new V3[ClusterCount*PointsPerCluster];
  static readonly byte[] pointState=new byte[ClusterCount*PointsPerCluster];

  static IntPtr Physics(string name){return N.Class("UnityEngine.PhysicsModule.dll","UnityEngine",name);}
  static V3 Vec(IntPtr boxed){return (V3)Marshal.PtrToStructure(N.Unbox(boxed),typeof(V3));}
  static V3 Get(IntPtr obj,string method){return Vec(N.Call(obj,method));}
  static void Set(IntPtr obj,string method,V3 v){N.Call(obj,method,A.Bytes(v.Bytes()));}
  static bool Near(float a,float b){return Math.Abs(a-b)<.025f;}
  static bool Near(V3 a,V3 b){return Near(a.X,b.X)&&Near(a.Y,b.Y)&&Near(a.Z,b.Z);}
  static bool Finite(float v){return !float.IsNaN(v)&&!float.IsInfinity(v);}
  static void Require(bool condition,string reason){if(!condition)throw new InvalidOperationException(reason);}
  static string Name(IntPtr t){return N.ReadText(N.Call(U.GameObject(t),"get_name"));}
  static IntPtr Child(IntPtr t,string name){
   int count=N.Int(N.Call(t,"get_childCount"));IntPtr found=IntPtr.Zero;
   for(int i=0;i<count;i++){var c=N.Call(t,"GetChild",A.I(i));if(Name(c)!=name)continue;Require(found==IntPtr.Zero,"Duplicate "+name);found=c;}
   Require(found!=IntPtr.Zero,"Missing Map/"+name);return found;
  }
  static IntPtr Component(IntPtr transform,IntPtr type){
   var component=N.Invoke(N.Exact(U.Core("GameObject"),"GetComponent","System.Type"),U.GameObject(transform),A.Ref(N.TypeObject(type)));
   Require(component!=IntPtr.Zero,"Missing component on "+Name(transform));return component;
  }
  static IntPtr Box(IntPtr t,bool trigger){
   var box=Component(t,Physics("BoxCollider"));
   Require(N.Bool(N.Call(box,"get_enabled"))&&N.Bool(N.Call(box,"get_isTrigger"))==trigger,"Wrong collider on "+Name(t));return box;
  }
  static void Identity(IntPtr t,V3 position,V3 scale){
   Require(Near(Get(t,"get_localPosition"),position)&&Near(U.Scale(t),scale)&&Near(Get(t,"get_up"),new V3(0,1,0))&&Near(Get(t,"get_forward"),new V3(0,0,1)),"Unexpected scene transform: "+Name(t));
  }
  sealed class Edit {
   public IntPtr Object;public string Setter;public V3 Before,After;
   public void Apply(){Set(Object,Setter,After);}
   public void Rollback(){Set(Object,Setter,Before);}
  }
  sealed class FenceShape {
   public IntPtr Object;public V3 Center,Extents;
   public FenceShape(IntPtr obj){Object=obj;ReadBounds(obj,out Center,out Extents);}
   public void Verify(){
    V3 c,e;ReadBounds(Object,out c,out e);
    var expectedCenter=new V3(Center.X*WidthFactor,Center.Y*HeightFactor,CenterZ+(Center.Z-CenterZ)*WidthFactor);
    var expectedExtents=new V3(Extents.X*WidthFactor,Extents.Y*HeightFactor,Extents.Z*WidthFactor);
    Require((c-expectedCenter).Length<.1f&&(e-expectedExtents).Length<.1f,"Fence renderer/collider did not follow its transform");
   }
  }
  static void ReadBounds(IntPtr obj,out V3 c,out V3 e,string getter="get_bounds"){
   byte[] b=N.CopyUnboxed(N.Call(obj,getter),24);
   c=new V3(BitConverter.ToSingle(b,0),BitConverter.ToSingle(b,4),BitConverter.ToSingle(b,8));
   e=new V3(BitConverter.ToSingle(b,12),BitConverter.ToSingle(b,16),BitConverter.ToSingle(b,20));
  }
  static void Plan(List<Edit> edits,IntPtr obj,string getter,string setter,V3 value){
   edits.Add(new Edit{Object=obj,Setter=setter,Before=Get(obj,getter),After=value});
  }
  static void Sync(){N.Static(Physics("Physics"),"SyncTransforms");}
  static bool GroundHit(IntPtr collider,float x,float z,IntPtr hit,out V3 point){
   point=new V3();
   // Collider.Raycast takes the exact 24-byte Ray value and RaycastHit&.
   // Do not use U.Ground's fallback height on a miss or hit arbitrary fruit.
   var data=new byte[24];Buffer.BlockCopy(new float[]{x,4,z,0,-1,0},0,data,0,24);
   if(!N.Bool(N.Invoke(raycast,collider,A.Bytes(data),A.Ref(hit),A.F(8))))return false;
   var p=(V3)Marshal.PtrToStructure(hit,typeof(V3));
   var normal=(V3)Marshal.PtrToStructure(IntPtr.Add(hit,12),typeof(V3));
   if(!Finite(p.Y)||Math.Abs(p.Y)>.15f||normal.Y<.95f||!Near(p.X,x)||!Near(p.Z,z))return false;
   point=p;return true;
  }
  static bool SampleGround(float x,float z,out V3 point){
   var hit=Marshal.AllocHGlobal(64);
   try{return GroundHit(ground,x,z,hit,out point)||GroundHit(outerGround,x,z,hit,out point);}
   finally{Marshal.FreeHGlobal(hit);}
  }
  static bool RegionContains(V3 p){return N.Bool(N.Call(region,"Contains",A.Bytes(p.Bytes())));}
  static V3 Expanded(V3 p){return new V3(p.X*WidthFactor,p.Y,CenterZ+(p.Z-CenterZ)*WidthFactor);}
  static void VerifyGround(float half){
   // All edge sections of the intended rectangle must have real existing flat
   // ground, including the part beyond the original 300 m OuterGround.
   for(int z=0;z<=8;z++)for(int x=0;x<=8;x++){
    float wx=(x/8f*2-1)*half,wz=CenterZ+(z/8f*2-1)*half;
    V3 p;Require(SampleGround(wx,wz,out p),"Missing ground inside intended yard");
    var hit=Marshal.AllocHGlobal(64);
    try{Require(GroundHit(ground,wx,wz,hit,out p),"Expanded grass Ground does not cover yard");}
    finally{Marshal.FreeHGlobal(hit);}
   }
  }
  static void VerifyFruitGrass(IntPtr groundTransform){
   // Actual level3 Ground owns a GrassField with useRendererBounds=true;
   // Rebuild this field after expanding its own renderer AND solid collider.
   // OuterGround has no GrassField and cannot provide fruit/grass anchors.
   var grass=Component(groundTransform,N.Class("Assembly-CSharp.dll","SfANT.Gameplay.Grass","GrassField"));
   Require(N.ReadField(grass,"useRendererBounds",1)[0]!=0,"Unexpected native grass area mode");
   V3 rc,re,cc,ce;
   ReadBounds(Component(groundTransform,U.Core("MeshRenderer")),out rc,out re);
   ReadBounds(ground,out cc,out ce);
   Require(Finite(rc.X)&&Finite(rc.Z)&&Finite(re.X)&&Finite(re.Z)&&Finite(cc.X)&&Finite(cc.Z)&&Finite(ce.X)&&Finite(ce.Z)&&Near(rc.X,cc.X)&&Near(rc.Z,cc.Z)&&Near(re.X,ce.X)&&Near(re.Z,ce.Z)&&re.X>Inset+ClusterRadius&&re.Z>Inset+ClusterRadius,"Native grass renderer/collider footprint mismatch");
   float half=OriginalHalf*WidthFactor;
   fruitMin=new V3(Math.Max(-half,Math.Max(rc.X-re.X,cc.X-ce.X))+Inset,0,Math.Max(CenterZ-half,Math.Max(rc.Z-re.Z,cc.Z-ce.Z))+Inset);
   fruitMax=new V3(Math.Min(half,Math.Min(rc.X+re.X,cc.X+ce.X))-Inset,CeilingHeight-1f,Math.Min(CenterZ+half,Math.Min(rc.Z+re.Z,cc.Z+ce.Z))-Inset);
   Require(fruitMin.X<fruitMax.X&&fruitMin.Z<fruitMax.Z&&AntFruitVolume.OuterRadius+AntFruitVolume.ModelExtent<half-Inset,"Fruit footprint exceeds expanded grass yard");
  }
  static void ClearGroundMaterial(){
   if(texturedRenderer!=IntPtr.Zero&&N.Bool(N.Static(U.Core("Object"),"op_Implicit",A.Ref(texturedRenderer))))
    N.Call(texturedRenderer,"set_sharedMaterial",A.Ref(originalGroundMaterial));
   texturedRenderer=originalGroundMaterial=IntPtr.Zero;
   U.Destroy(groundMaterial);groundMaterial=IntPtr.Zero;
  }
  static A Pair(float x,float y){var b=new byte[8];Buffer.BlockCopy(new float[]{x,y},0,b,0,8);return A.Bytes(b);}
  static void MatchGroundTexture(IntPtr transform,float xFactor,float zFactor){
   try{
    var renderer=Component(transform,U.Core("MeshRenderer"));var source=N.Call(renderer,"get_sharedMaterial");
    Require(source!=IntPtr.Zero,"Missing native ground material");
    var materialType=U.Core("Material");
    var has=N.Exact(materialType,"HasProperty","System.String");
    var getScale=N.Exact(materialType,"GetTextureScale","System.String");
    var getOffset=N.Exact(materialType,"GetTextureOffset","System.String");
    var setScale=N.Exact(materialType,"SetTextureScale","System.String","UnityEngine.Vector2");
    var setOffset=N.Exact(materialType,"SetTextureOffset","System.String","UnityEngine.Vector2");
    var copy=groundMaterial=N.Allocate(materialType);
    N.Invoke(N.Exact(materialType,".ctor","UnityEngine.Material"),copy,A.Ref(source));
    foreach(string property in new[]{"_BaseMap","_MainTex"}){
     if(!N.Bool(N.Invoke(has,copy,A.String(property))))continue;
     byte[] tile=N.CopyUnboxed(N.Invoke(getScale,source,A.String(property)),8);
     byte[] offset=N.CopyUnboxed(N.Invoke(getOffset,source,A.String(property)),8);
     float x=BitConverter.ToSingle(tile,0),z=BitConverter.ToSingle(tile,4);
     N.Invoke(setScale,copy,A.String(property),Pair(x*xFactor,z*zFactor));
     N.Invoke(setOffset,copy,A.String(property),Pair(BitConverter.ToSingle(offset,0)+(x-x*xFactor)*.5f,BitConverter.ToSingle(offset,4)+(z-z*zFactor)*.5f));
    }
    texturedRenderer=renderer;originalGroundMaterial=source;
    N.Call(renderer,"set_sharedMaterial",A.Ref(copy));
   }catch(Exception e){ClearGroundMaterial();N.Log("AntGardenBounds native ground texture retained: "+e.Message);}
  }
  static void PlanScenery(IntPtr map){
   // level3 contains exactly 44 tree roots under Map/Scenery, each with a
   // native *_Collision mesh (serialized disabled). A disabled collision mesh
   // is not an obstacle: preserve every tree's visual and active state.
   var scenery=Child(map,"Scenery");
   Identity(scenery,new V3(),new V3(1,1,1));
   int count=N.Int(N.Call(scenery,"get_childCount"));
   Require(count==44,"Unexpected Pile scenery layout");
   for(int i=0;i<count;i++){
    var t=N.Call(scenery,"GetChild",A.I(i));string name=Name(t);
    Require(name.StartsWith("SM_Env_Tree_",StringComparison.Ordinal),"Unexpected non-tree scenery object");
    var collider=Component(t,Physics("MeshCollider"));
    Require(!N.Bool(N.Call(collider,"get_enabled")),"Unexpected enabled tree collider: "+name);
    var mesh=N.Call(collider,"get_sharedMesh");
    Require(mesh!=IntPtr.Zero&&N.ReadText(N.Call(mesh,"get_name"))==name+"_Collision","Unexpected tree collision mesh: "+name);
    V3 c,e;ReadBounds(mesh,out c,out e);
    Require(Finite(c.X)&&Finite(c.Y)&&Finite(c.Z)&&Finite(e.X)&&Finite(e.Y)&&Finite(e.Z)&&e.X>0&&e.Y>0&&e.Z>0,"Invalid tree mesh bounds");
   }
  }
  static void ClearNestCover(){
   if(nestCover!=IntPtr.Zero){
    if(N.Bool(N.Static(U.Core("Object"),"op_Implicit",A.Ref(nestCover)))){U.Active(nestCover,false);U.Destroy(nestCover);}
    nestCover=IntPtr.Zero;
   }
   if(coveredHole!=IntPtr.Zero){
    if(N.Bool(N.Static(U.Core("Object"),"op_Implicit",A.Ref(coveredHole)))){
     N.Call(coveredHole,"SetLocked",A.B(nestWasLocked),A.B(false));U.Enable(coveredHole,nestWasEnabled);
    }
    coveredHole=IntPtr.Zero;
   }
  }
  static void SealNativeNest(IntPtr groundTransform){
   // Actual level3: root DropOffPoint (0,.02,-21.68), child NestHole is a
   // 0.26078 m Quad, not a hole cut into Ground's uninterrupted Plane mesh.
   // Its native SetLocked(bool,bool) closes the soil shader. A separate small
   // cap shares Ground's mesh/material and provides a solid, flush contact.
   var type=N.Class("Assembly-CSharp.dll","SfANT.Gameplay.Food","NestHole");
   var holes=U.FindAll(type);long count=holes==IntPtr.Zero?0:Marshal.ReadInt64(holes,24);
   Require(count>=0&&count<=32,"Unexpected nest hole array");
   IntPtr hole=IntPtr.Zero,holeTransform=IntPtr.Zero,drop=IntPtr.Zero;
   for(int i=0;i<count;i++){
    var candidate=Marshal.ReadIntPtr(holes,32+i*IntPtr.Size);if(candidate==IntPtr.Zero)continue;
    var t=U.Transform(candidate);var parent=N.Call(t,"get_parent");
    if(parent==IntPtr.Zero||Name(t)!="NestHole"||Name(parent)!="DropOffPoint")continue;
    Require(hole==IntPtr.Zero,"Duplicate Pile delivery hole");hole=candidate;holeTransform=t;drop=parent;
   }
   Require(hole!=IntPtr.Zero&&Near(U.Position(drop),new V3(0,.02f,-21.68f)),"Unexpected Pile delivery hole");
   var holeCollider=Component(holeTransform,Physics("MeshCollider"));
   var holeMesh=N.Call(holeCollider,"get_sharedMesh");
   Require(holeMesh!=IntPtr.Zero&&N.ReadText(N.Call(holeMesh,"get_name"))=="Quad","Unexpected nest hole geometry");
   V3 hc,he,nc,ne,gc,ge,mc,me;
   ReadBounds(Component(holeTransform,U.Core("MeshRenderer")),out hc,out he);
   ReadBounds(Component(Child(drop,"Nest"),Physics("BoxCollider")),out nc,out ne);
   ReadBounds(ground,out gc,out ge);
   var mesh=N.Call(Component(groundTransform,U.Core("MeshFilter")),"get_sharedMesh");
   ReadBounds(mesh,out mc,out me);
   Require(Near(mc,new V3())&&me.X>0&&me.Z>0&&Near(he.Y,0)&&he.X>0&&he.Z>0&&he.X<1&&he.Z<1,"Unexpected nest cap footprint");
   float x0=Math.Min(hc.X-he.X,nc.X-ne.X)-.04f,x1=Math.Max(hc.X+he.X,nc.X+ne.X)+.04f;
   float z0=Math.Min(hc.Z-he.Z,nc.Z-ne.Z)-.04f,z1=Math.Max(hc.Z+he.Z,nc.Z+ne.Z)+.04f;
   Require(x1-x0<2&&z1-z0<2&&Near(gc.Y,0),"Unexpected nest/ground relationship");
   var sourceRenderer=Component(groundTransform,U.Core("MeshRenderer"));
   nestCover=U.Create("TikMnG closed native nest");U.Active(nestCover,false);
   var coverTransform=U.Transform(nestCover);
   N.Call(coverTransform,"SetParent",A.Ref(N.Call(groundTransform,"get_parent")),A.B(false));
   U.Position(coverTransform,new V3((x0+x1)*.5f,Math.Max(gc.Y,hc.Y)+.01f,(z0+z1)*.5f));
   U.Scale(coverTransform,new V3((x1-x0)/(2*me.X),1,(z1-z0)/(2*me.Z)));
   N.Call(nestCover,"set_layer",A.I(N.Int(N.Call(U.GameObject(groundTransform),"get_layer"))));
   N.Call(U.Add(nestCover,U.Core("MeshFilter")),"set_sharedMesh",A.Ref(mesh));
   N.Call(U.Add(nestCover,U.Core("MeshRenderer")),"set_sharedMaterial",A.Ref(N.Call(sourceRenderer,"get_sharedMaterial")));
   var box=U.Add(nestCover,Physics("BoxCollider"));
   // Box dimensions are local: the cover transform has Ground-mesh scaling.
   Set(box,"set_size",new V3(2*me.X,.10f,2*me.Z));Set(box,"set_center",new V3(0,-.05f,0));
   N.Call(box,"set_isTrigger",A.B(false));
   nestWasLocked=N.Bool(N.Call(hole,"get_Locked"));nestWasEnabled=N.Bool(N.Call(hole,"get_enabled"));coveredHole=hole;
   N.Invoke(N.Exact(type,"SetLocked","System.Boolean","System.Boolean"),hole,A.B(true),A.B(false));
   U.Enable(hole,false);U.Active(nestCover,true);
   N.Log("ANT_NEST_SEALED: native delivery hole locked and covered by solid ground");
  }
  // Call after Pile Region.Awake / OpenEveryRegion, before binding or spawning fruit.
  // Returns false on an unexpected game build; callers must not invent coordinates.
  public static bool Initialize(V3 origin){
   var edits=new List<Edit>();var shapes=new List<FenceShape>();int applied=0;
   IntPtr grass=IntPtr.Zero;int priorGrassLimit=0;bool grassChanged=false;
   try{
    IntPtr current=N.Static(N.Class("Assembly-CSharp.dll","SfANT.Gameplay.Regions","Region"),"Find",A.I(8));
    if(ready&&current!=IntPtr.Zero&&current==region)return true;
    AntFenceBranding.Clear();ClearNestCover();ClearGroundMaterial();ready=false;Array.Clear(pointState,0,pointState.Length);region=current;
    Require(region!=IntPtr.Zero,"Pile region unavailable");
    var pile=U.Transform(region);var map=N.Call(pile,"get_parent");
    Require(map!=IntPtr.Zero&&Name(map)=="Map"&&Name(pile)=="Pile"&&N.Call(map,"get_parent")==IntPtr.Zero,"Unexpected Pile hierarchy");
    var one=new V3(1,1,1);var zero=new V3();Identity(map,zero,one);Identity(pile,zero,one);
    var fence=Child(map,"Fence");var bounds=Child(map,"Bounds");
    Identity(fence,zero,one);Identity(bounds,zero,one);
    var g=Child(map,"Ground");var og=Child(map,"OuterGround");
    // Validate the actual named surfaces, rather than requiring one serialized
    // scale. VerifyGround still checks the union across the entire new yard.
    Require(Near(Get(g,"get_up"),new V3(0,1,0))&&Near(Get(og,"get_up"),new V3(0,1,0)),"Ground surfaces must stay horizontal");
    ground=Component(g,Physics("MeshCollider"));outerGround=Component(og,Physics("MeshCollider"));
    Require(N.Bool(N.Call(ground,"get_enabled"))&&N.Bool(N.Call(outerGround,"get_enabled"))&&!N.Bool(N.Call(ground,"get_isTrigger"))&&!N.Bool(N.Call(outerGround,"get_isTrigger")),"Ground is not solid");
    raycast=N.Exact(Physics("Collider"),"Raycast","UnityEngine.Ray","UnityEngine.RaycastHit&","System.Single");
    groundLayer=N.Int(N.Call(U.GameObject(g),"get_layer"));
    float half=OriginalHalf*WidthFactor;V3 gc,ge;
    ReadBounds(Component(g,U.Core("MeshRenderer")),out gc,out ge);
    Require(Near(gc,new V3(0,0,CenterZ))&&Finite(ge.X)&&Finite(ge.Z)&&ge.X>0&&ge.Z>0,"Unexpected Ground footprint");
    float xFactor=(half+Inset)/ge.X,zFactor=(half+Inset)/ge.Z;var oldScale=U.Scale(g);
    grass=Component(g,N.Class("Assembly-CSharp.dll","SfANT.Gameplay.Grass","GrassField"));
    priorGrassLimit=BitConverter.ToInt32(N.ReadField(grass,"maxBlades",4),0);
    Require(priorGrassLimit>0,"Invalid native grass budget");
    int priorBlades=N.Int(N.Call(grass,"get_BladeCount"));
    int grassLimit=priorBlades>0?Math.Min(priorGrassLimit,priorBlades):priorGrassLimit;
    Plan(edits,g,"get_localScale","set_localScale",new V3(oldScale.X*xFactor,oldScale.Y,oldScale.Z*zFactor));
    // Apply Ground first; every following grass/raycast validation sees its
    // expanded physical surface. These early edits remain in the rollback list.
    for(;applied<edits.Count;){var edit=edits[applied++];edit.Apply();}Sync();
    VerifyFruitGrass(g);

    var pileBox=Box(pile,true);var size=Get(pileBox,"get_size");var pc=Get(pileBox,"get_center");
    Require(Near(size,new V3(2*OriginalHalf,46,2*OriginalHalf))&&Near(pc,new V3(0,22,CenterZ)),"Unexpected Pile volume");
    VerifyGround(half+1.15f);
    PlanScenery(map);
    var expandedCenter=new V3(pc.X,(CeilingHeight-1f)*.5f,pc.Z);
    Plan(edits,pileBox,"get_center","set_center",expandedCenter);
    Plan(edits,pileBox,"get_size","set_size",new V3(2*half,CeilingHeight+1f,2*half));

    int count=N.Int(N.Call(fence,"get_childCount")),posts=0,rails=0;
    Require(count==72,"Unexpected wooden fence segment count");
    for(int i=0;i<count;i++){
     var t=N.Call(fence,"GetChild",A.I(i));string name=Name(t);var p=Get(t,"get_localPosition");
     bool post=name=="Fence_Wood_Post",rail=name=="Fence_Wood_Straight";
     Require((post||rail)&&N.Int(N.Call(t,"get_childCount"))==0&&Near(U.Scale(t),new V3(3,3,3))&&Near(p.Y,0)&&Near(Get(t,"get_up"),new V3(0,1,0))&&(Near(Math.Abs(p.X),OriginalHalf)||Near(Math.Abs(p.Z-CenterZ),OriginalHalf)),"Unexpected fence piece");
     var box=Box(t,false);var boxSize=Get(box,"get_size");
     Require(Near(boxSize,post?new V3(.17f,2.32f,.17f):new V3(2.5f,2.12f,.14f)),"Unexpected fence collision size");
     shapes.Add(new FenceShape(box));shapes.Add(new FenceShape(Component(t,U.Core("MeshRenderer"))));
     if(post)posts++;else rails++;
     // Stretch each native piece in both horizontal axes; its position grows
     // about the Pile center, maintaining exactly the original overlap at joints.
     Plan(edits,t,"get_localPosition","set_localPosition",Expanded(p));
     Plan(edits,t,"get_localScale","set_localScale",new V3(3*WidthFactor,3*HeightFactor,3*WidthFactor));
    }
    Require(posts==36&&rails==36,"Incomplete fence ring");

    Require(N.Int(N.Call(bounds,"get_childCount"))==5,"Unexpected boundary layout");
    string[] names={"Wall0","Wall1","Wall2","Wall3"};
    V3[] directions={new V3(0,0,1),new V3(-1,0,0),new V3(0,0,-1),new V3(1,0,0)};
    for(int i=0;i<names.Length;i++){
     var t=Child(bounds,names[i]);var box=Box(t,false);
     var p=Get(t,"get_localPosition");var expected=Center+directions[i]*(OriginalHalf+.6f)+new V3(0,40,0);
     Require(Near(p,expected)&&Near(U.Scale(t),one)&&Near(Get(t,"get_forward"),directions[i])&&Near(Get(box,"get_size"),new V3(2*OriginalHalf+4,80,1))&&Near(Get(box,"get_center"),zero),"Unexpected boundary wall "+names[i]);
     var dest=Center+directions[i]*(half+.6f)+new V3(0,(CeilingHeight-.1f)*.5f,0);
     Plan(edits,t,"get_localPosition","set_localPosition",dest);
     // Keep thickness; raise the top and overlap the existing lower outer floor.
     Plan(edits,box,"get_size","set_size",new V3(2*half+4,CeilingHeight+.1f,1));
    }
    var lid=Child(bounds,"Ceiling");var lidBox=Box(lid,false);
    Identity(lid,new V3(0,80.5f,CenterZ),one);
    Plan(edits,lid,"get_localPosition","set_localPosition",new V3(0,CeilingHeight+.5f,CenterZ));
    Require(Near(Get(lidBox,"get_size"),new V3(2*OriginalHalf+4,1,2*OriginalHalf+4))&&Near(Get(lidBox,"get_center"),zero),"Unexpected ceiling");
    Plan(edits,lidBox,"get_size","set_size",new V3(2*half+4,1,2*half+4));

    for(;applied<edits.Count;){var edit=edits[applied++];edit.Apply();}
    Sync();
    foreach(var shape in shapes)shape.Verify();
    V3 bc,be;ReadBounds(region,out bc,out be,"get_Bounds");
    Require(Near(bc,expandedCenter)&&Near(be,new V3(half,(CeilingHeight+1f)*.5f,half)),"Native Region.Bounds did not grow");
    // Includes expanded strip, not just original playable area.
    for(int z=-1;z<=1;z++)for(int x=-1;x<=1;x++){
     V3 p;Require(SampleGround(x*(half-.5f),CenterZ+z*(half-.5f),out p)&&RegionContains(p+new V3(0,.05f,0)),"Expanded Pile rejected valid ground");
    }
    min=new V3(-half+Inset,-.02f,CenterZ-half+Inset);
    max=new V3(half-Inset,CeilingHeight-1f,CenterZ+half-Inset);
    MatchGroundTexture(g,xFactor,zFactor);
    SealNativeNest(g);Sync();
    // Keep both the configured cap and the previous live blade count bounded.
    // Larger terrain therefore never allocates an area-proportional grass budget.
    N.SetField(grass,"maxBlades",BitConverter.GetBytes(grassLimit));grassChanged=true;
    N.Call(grass,"Rebuild");
    Require(N.Int(N.Call(grass,"get_BladeCount"))<=grassLimit,"Expanded grass exceeded its existing budget");
    ready=true;N.Log("AntGardenBounds: width "+(2*half)+"; expanded solid grass Ground covers all 81 samples beyond old OuterGround; grass cap "+grassLimit+"; 72 fence pieces and all boundaries aligned; 44 native trees preserved.");
    AntFenceBranding.Initialize(fence,Center);
    return true;
   }catch(Exception e){
    ready=false;
    try{ClearNestCover();}catch(Exception rollback){N.Log("AntGardenBounds nest rollback: "+rollback.Message);}
    try{ClearGroundMaterial();}catch(Exception rollback){N.Log("AntGardenBounds material rollback: "+rollback.Message);}
    for(int i=applied-1;i>=0;i--)try{edits[i].Rollback();}catch(Exception rollback){N.Log("AntGardenBounds rollback: "+rollback.Message);}
    if(applied>0)try{Sync();}catch(Exception sync){N.Log("AntGardenBounds sync: "+sync.Message);}
    if(grassChanged)try{N.SetField(grass,"maxBlades",BitConverter.GetBytes(priorGrassLimit));N.Call(grass,"Rebuild");}catch(Exception rollback){N.Log("AntGardenBounds grass rollback: "+rollback.Message);}
    N.Log("AntGardenBounds unavailable: "+e.Message);return false;
   }
  }
  // X/Z are inset from the fence; Y is the native playable ground/region range.
  public static bool TryGetPlayBounds(out V3 lower,out V3 upper){lower=ready?min:new V3();upper=ready?max:new V3();return ready;}
  public static bool TryGetGroundPoint(float x,float z,out V3 point){
   point=new V3();if(!ready||!Finite(x)||!Finite(z)||x<min.X||x>max.X||z<min.Z||z>max.Z)return false;
   V3 p;if(!SampleGround(x,z,out p)||!RegionContains(p+new V3(0,.05f,0)))return false;
   point=p;return true;
  }
  // Fruit placement must hit the native grass-covered Ground, not the slightly
  // lower bare OuterGround. Return a small above-surface safety baseline;
  // callers still add their native model extent/stack height.
  public static bool TryGetFruitGroundPoint(float x,float z,out V3 point){
   point=new V3();if(!ready||!Finite(x)||!Finite(z)||x<fruitMin.X||x>fruitMax.X||z<fruitMin.Z||z>fruitMax.Z)return false;
   var hit=Marshal.AllocHGlobal(64);
   try{
    V3 p;if(!GroundHit(ground,x,z,hit,out p)||!RegionContains(p+new V3(0,.05f,0)))return false;
    point=new V3(p.X,Math.Max(0,p.Y)+FruitAnchorClearance,p.Z);return true;
   }finally{Marshal.FreeHGlobal(hit);}
  }
  // Fixed 7x7 clusters, 16x16 checked anchors per cluster. No player-following;
  // larger logical slot values cycle the anchors, not the garden coordinates.
  // The returned Y is a safe grass-covered surface baseline, plus 0.08 clearance.
  public static bool TryGetPilePoint(int cluster,int slot,out V3 point){
   point=new V3();if(!ready||cluster<0||cluster>=ClusterCount||slot<0)return false;
   int local=slot%PointsPerCluster,index=cluster*PointsPerCluster+local;
   if(pointState[index]==0){
    float cx=fruitMin.X+ClusterRadius+(fruitMax.X-fruitMin.X-2*ClusterRadius)*(cluster%ClusterSide)/(ClusterSide-1);
    float cz=fruitMin.Z+ClusterRadius+(fruitMax.Z-fruitMin.Z-2*ClusterRadius)*(cluster/ClusterSide)/(ClusterSide-1);
    float x=cx+ClusterRadius*(2*(local%PointSide+.5f)/PointSide-1);
    float z=cz+ClusterRadius*(2*(local/PointSide+.5f)/PointSide-1);
    V3 p;if(TryGetFruitGroundPoint(x,z,out p)){points[index]=p;pointState[index]=1;}else pointState[index]=2;
   }
   if(pointState[index]!=1)return false;point=points[index];return true;
  }
 }
}
