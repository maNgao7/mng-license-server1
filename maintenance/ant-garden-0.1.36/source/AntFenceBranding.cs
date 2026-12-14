using System;
using System.Collections.Generic;
using N=TikMnG.Ant.NativeRuntime;
using A=TikMnG.Ant.NativeRuntime.Arg;

namespace TikMnG.Ant {
 // Main thread, after AntGardenBounds has expanded and verified the real fence.
 // At most 36 plaques / 72 renderers; two shared meshes and two materials.
 // Native TMP generates the lettering once. No Canvas, billboard, collider,
 // per-frame text layout, scene search loop, or mutation of the native fence.
 public static class AntFenceBranding {
  public const int MaxSigns=36;
  static IntPtr root,owner,panelMesh,panelMaterial,textMesh,textMaterial;
  static V3 textCenter,textExtents;
  public static int SignCount {get;private set;}
  struct Rail {public V3 Center,Extents;}
  static bool Finite(float v){return !float.IsNaN(v)&&!float.IsInfinity(v);}
  static bool Alive(IntPtr obj){return obj!=IntPtr.Zero&&N.Bool(N.Static(U.Core("Object"),"op_Implicit",A.Ref(obj)));}
  static void Require(bool ok,string reason){if(!ok)throw new InvalidOperationException(reason);}
  static IntPtr Component(IntPtr go,string name){return N.Invoke(N.Exact(U.Core("GameObject"),"GetComponent","System.Type"),go,A.Ref(N.TypeObject(U.Core(name))));}
  static void Bounds(IntPtr obj,out V3 center,out V3 extents){
   var b=N.CopyUnboxed(N.Call(obj,"get_bounds"),24);
   center=new V3(BitConverter.ToSingle(b,0),BitConverter.ToSingle(b,4),BitConverter.ToSingle(b,8));
   extents=new V3(BitConverter.ToSingle(b,12),BitConverter.ToSingle(b,16),BitConverter.ToSingle(b,20));
   Require(Finite(center.X)&&Finite(center.Y)&&Finite(center.Z)&&Finite(extents.X)&&Finite(extents.Y)&&Finite(extents.Z),"Non-finite branding bounds");
  }
  static void Local(IntPtr t,V3 p){N.Call(t,"set_localPosition",A.Bytes(p.Bytes()));}
  static void Yaw(IntPtr t,float radians){
   var q=new byte[16];Buffer.BlockCopy(new float[]{0,(float)Math.Sin(radians*.5f),0,(float)Math.Cos(radians*.5f)},0,q,0,16);
   N.Call(t,"set_localRotation",A.Bytes(q));
  }
  static void Dispose(ref IntPtr value){
   var old=value;value=IntPtr.Zero;
   try{if(Alive(old))U.Destroy(old);}catch(Exception e){N.Log("AntFenceBranding cleanup: "+e.Message);}
  }
  // Call before a different scene/fence is prepared, and on bounds rollback.
  public static void Clear(){
   try{if(Alive(root))U.Active(root,false);}catch(Exception e){N.Log("AntFenceBranding deactivate: "+e.Message);}
   Dispose(ref root);Dispose(ref panelMesh);Dispose(ref panelMaterial);Dispose(ref textMesh);Dispose(ref textMaterial);
   owner=IntPtr.Zero;SignCount=0;
  }
  static void PrepareMeshes(){
   IntPtr panel=IntPtr.Zero,baker=IntPtr.Zero;
   try{
    panel=U.Primitive(3,new V3(),new V3(1,1,1),.025f,.095f,.075f);
    U.Active(panel,false);
    panelMesh=N.Call(Component(panel,"MeshFilter"),"get_sharedMesh");
    panelMaterial=N.Call(Component(panel,"MeshRenderer"),"get_sharedMaterial");
    baker=U.Create("TikMnG fence lettering bake");
    U.Add(baker,U.Core("RectTransform"));
    var text=U.Add(baker,N.Class("Unity.TextMeshPro.dll","TMPro","TextMeshPro"));
    var font=N.Static(N.Class("Unity.TextMeshPro.dll","TMPro","TMP_Settings"),"get_defaultFontAsset");
    Require(font!=IntPtr.Zero,"Native TMP default font unavailable");
    N.Call(text,"set_font",A.Ref(font));N.Call(text,"set_text",A.String("TikMnG"));
    N.Call(text,"set_fontSize",A.F(64));N.Call(text,"set_enableAutoSizing",A.B(false));
    N.Call(text,"set_enableWordWrapping",A.B(false));N.Call(text,"set_overflowMode",A.I(0));
    N.Call(text,"set_alignment",A.I(514));N.Call(text,"set_fontStyle",A.I(0));
    var color=new byte[16];Buffer.BlockCopy(new float[]{1f,.96f,.80f,1f},0,color,0,16);
    N.Call(text,"set_color",A.Bytes(color));
    N.Invoke(N.Exact(N.TypeOf(text),"ForceMeshUpdate","System.Boolean","System.Boolean"),text,A.B(true),A.B(true));
    var generated=N.Call(text,"get_mesh");
    Require(Alive(generated)&&N.Int(N.Call(generated,"get_vertexCount"))>0&&N.Int(N.Call(generated,"get_vertexCount"))<=256,"Native lettering mesh unavailable or over budget");
    Require(N.Int(N.Call(generated,"get_subMeshCount"))==1,"Brand lettering must use one font atlas");
    textMesh=U.Clone(generated);textMaterial=U.Clone(N.Call(text,"get_fontSharedMaterial"));
    // Explicit world shader: retain the font atlas, but never use UI overlay
    // depth semantics. Fences, fruit and ants can occlude the actual lettering.
    var shader=N.Static(U.Core("Shader"),"Find",A.String("TextMeshPro/Distance Field"));
    if(shader==IntPtr.Zero)shader=N.Static(U.Core("Shader"),"Find",A.String("TextMeshPro/Mobile/Distance Field"));
    Require(shader!=IntPtr.Zero,"Native world-space TMP shader unavailable");
    N.Call(textMaterial,"set_shader",A.Ref(shader));
    Bounds(textMesh,out textCenter,out textExtents);
    Require(textExtents.X>.001f&&textExtents.Y>.001f,"Empty native brand lettering");
   }finally{
    if(baker!=IntPtr.Zero){U.Active(baker,false);U.Destroy(baker);}
    if(panel!=IntPtr.Zero)U.Destroy(panel);
   }
  }
  static void MeshPart(IntPtr parent,string name,IntPtr mesh,IntPtr material,V3 position,V3 scale){
   var go=U.Create(name);var t=U.Transform(go);
   N.Call(t,"SetParent",A.Ref(parent),A.B(false));Local(t,position);U.Scale(t,scale);
   N.Call(U.Add(go,U.Core("MeshFilter")),"set_sharedMesh",A.Ref(mesh));
   var renderer=U.Add(go,U.Core("MeshRenderer"));N.Call(renderer,"set_sharedMaterial",A.Ref(material));
   N.Call(renderer,"set_shadowCastingMode",A.I(0));N.Call(renderer,"set_receiveShadows",A.B(false));
   N.Call(renderer,"set_lightProbeUsage",A.I(0));N.Call(renderer,"set_reflectionProbeUsage",A.I(0));
  }
  static void Place(Rail rail,V3 gardenCenter,int index){
   bool alongX=rail.Extents.X>=rail.Extents.Z;
   float span=2*(alongX?rail.Extents.X:rail.Extents.Z),height=2*rail.Extents.Y;
   Require(span>4&&height>1,"Fence interval too small for branding");
   var inward=alongX?new V3(0,0,gardenCenter.Z>=rail.Center.Z?1:-1):new V3(gardenCenter.X>=rail.Center.X?1:-1,0,0);
   float depth=alongX?rail.Extents.Z:rail.Extents.X;
   float width=Math.Min(12,span*.36f),boardHeight=Math.Min(3.2f,height*.38f);
   var position=rail.Center+inward*(depth+.20f);
   var sign=U.Create("TikMnG fence interval "+index);var t=U.Transform(sign);
   N.Call(t,"SetParent",A.Ref(U.Transform(root)),A.B(false));U.Position(t,position);
   // TMP glyphs face local -Z. Turn that face into the playable garden.
   Yaw(t,(float)Math.Atan2(-inward.X,-inward.Z));
   MeshPart(t,"Forest plaque",panelMesh,panelMaterial,new V3(),new V3(width,boardHeight,.12f));
   float textScale=Math.Min(width*.82f/(2*textExtents.X),boardHeight*.68f/(2*textExtents.Y));
   MeshPart(t,"TikMnG",textMesh,textMaterial,textCenter*(-textScale)+new V3(0,0,-.095f),new V3(textScale,textScale,textScale));
  }
  // fence is the existing Map/Fence TRANSFORM, not a GameObject. Call only
  // after its enlarged transforms and renderer bounds have been verified.
  // Cosmetic failure is reported and cleaned up; it never rolls back gameplay.
  public static bool Initialize(IntPtr fence,V3 gardenCenter){
   try{
    if(fence==owner&&Alive(root)&&SignCount>0)return true;
    Clear();Require(Alive(fence),"Fence transform unavailable");
    Require(Finite(gardenCenter.X)&&Finite(gardenCenter.Y)&&Finite(gardenCenter.Z),"Invalid garden center");
    int children=N.Int(N.Call(fence,"get_childCount"));Require(children>0&&children<=128,"Unexpected fence hierarchy");
    var rails=new List<Rail>();
    for(int i=0;i<children;i++){
     var child=N.Call(fence,"GetChild",A.I(i));var go=U.GameObject(child);
     if(N.ReadText(N.Call(go,"get_name"))!="Fence_Wood_Straight")continue;
     Require(rails.Count<MaxSigns,"Fence branding budget exceeded");
     var renderer=Component(go,"MeshRenderer");Require(Alive(renderer),"Fence rail renderer unavailable");
     var rail=new Rail();Bounds(renderer,out rail.Center,out rail.Extents);rails.Add(rail);
    }
    Require(rails.Count>0,"No native fence intervals found");
    root=U.Create("TikMnG fence branding");U.Active(root,false);
    // A sibling under Map: native Fence child count and rail hierarchy stay intact.
    N.Call(U.Transform(root),"SetParent",A.Ref(N.Call(fence,"get_parent")),A.B(true));
    PrepareMeshes();
    for(int i=0;i<rails.Count;i++)Place(rails[i],gardenCenter,i);
    owner=fence;SignCount=rails.Count;U.Active(root,true);
    N.Log("ANT_FENCE_BRANDING: "+SignCount+" native fence intervals; shared world meshes, no colliders or UI");return true;
   }catch(Exception e){Clear();N.Log("AntFenceBranding unavailable: "+e.Message);return false;}
  }
 }
}
