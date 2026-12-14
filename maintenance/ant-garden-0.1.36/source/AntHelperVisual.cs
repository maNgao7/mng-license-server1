using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using N=TikMnG.Ant.NativeRuntime;
using A=TikMnG.Ant.NativeRuntime.Arg;
namespace TikMnG.Ant {
 // Pure helper rules are also exercised without loading the native game.
 public static class AntHelperRules {
  public const float MaxSpawnDistance=10;
  public static V3 SpawnOffset(int slot){double angle=slot*2.399963229728653;float radius=2.5f+(slot%4);return new V3((float)Math.Cos(angle)*radius,0,(float)Math.Sin(angle)*radius);}
  public static V3 SpawnAt(V3 player,V3 offset,float ground){var p=player+offset;p.Y=ground;if((p-player).Length>MaxSpawnDistance)p.Y=player.Y;return p;}
  public static V3 Move(V3 position,V3 target,float dt,int level){var d=target-position;float length=d.Length;return length<.001f?position:position+d*(Math.Min(length,Math.Max(0,dt)*Math.Min(8,4+Math.Max(0,level)*.04f))/length);}
  public static void Accrue(ref double credit,float dt,int level){credit=Math.Min(AntProgression.MaxBitePerTick,credit+Math.Max(0,dt)*AntProgression.HelperRate(level));}
  // Spend requested work, not successful work: empty ground never banks a burst.
  public static int TakeBudget(ref double credit){int accrued=(int)credit;int count=Math.Min(64,accrued);credit-=accrued;return count;}
  public static float PortraitSize(float depth){return Math.Max(24,Math.Min(112,2240/Math.Max(1,depth)));}
 }
 // Clone only the visual hierarchy. No second controller, input or AI owner.
 public sealed class AntHelperVisual {
  public IntPtr Root,Animator;public bool NativeModel;int activateFrame;IntPtr mouth;
  static int errors;static IntPtr animationMethod;static int speedHash;
  readonly IntPtr[] legs=new IntPtr[6];
  static readonly Queue<AntHelperVisual> readyModels=new Queue<AntHelperVisual>();
  public static void Prewarm(IntPtr ant){for(int i=readyModels.Count;i<2;i++){var v=CreateFresh(ant,new V3());U.Active(v.Root,false);readyModels.Enqueue(v);}}
  public static void Release(AntHelperVisual v){if(v==null)return;if(readyModels.Count>=4){U.Destroy(v.Root);return;}U.Active(v.Root,false);readyModels.Enqueue(v);}
  static void LocalPosition(IntPtr t,V3 p){N.Call(t,"set_localPosition",A.Bytes(p.Bytes()));}
  static void Yaw(IntPtr t,float angle){var q=new byte[16];Buffer.BlockCopy(new float[]{0,(float)Math.Sin(angle*.5f),0,(float)Math.Cos(angle*.5f)},0,q,0,16);N.Call(t,"set_localRotation",A.Bytes(q));}
  public static AntHelperVisual Create(IntPtr ant,V3 position){
   if(readyModels.Count>0){var cached=readyModels.Dequeue();U.Position(U.Transform(cached.Root),position);cached.activateFrame=U.Frame+1;return cached;}
   return CreateFresh(ant,position);
  }
  static AntHelperVisual CreateFresh(IntPtr ant,V3 position){
   var v=new AntHelperVisual{Root=U.Create("Yardımcı karınca · 60 saniye")};var root=U.Transform(v.Root);U.Position(root,position);IntPtr cloned=IntPtr.Zero;
   try{
    // Instantiate under an inactive parent. Gameplay Awake/OnEnable never runs;
    // strip all nonvisual components, wait two frames for Destroy, then show.
    var instantiate=N.Exact(U.Core("Object"),"Instantiate","UnityEngine.Object","UnityEngine.Transform","System.Boolean");
    U.Active(v.Root,false);
    var model=cloned=N.Invoke(instantiate,IntPtr.Zero,A.Ref(U.GameObject(ant)),A.Ref(root),A.B(false));
    var components=N.Invoke(N.Exact(U.Core("GameObject"),"GetComponentsInternal","System.Type","System.Boolean","System.Boolean","System.Boolean","System.Boolean","System.Object"),model,A.Ref(N.TypeObject(U.Core("Component"))),A.B(false),A.B(true),A.B(true),A.B(false),A.Ref(IntPtr.Zero));
    int length=components==IntPtr.Zero?0:checked((int)Marshal.ReadInt64(components,24));if(length==0||length>2048)throw new Exception("Görsel bileşen listesi doğrulanamadı");
    for(int i=0;i<length;i++){var component=Marshal.ReadIntPtr(components,32+i*IntPtr.Size);if(component==IntPtr.Zero)continue;string type=N.ObjectName(component);if(type=="Animator"&&v.Animator==IntPtr.Zero)v.Animator=component;if(type=="AntStorage")v.mouth=N.Call(component,"get_Mouth");if(type!="Transform"&&type!="RectTransform"&&type!="Animator"&&type!="MeshFilter"&&type!="MeshRenderer"&&type!="SkinnedMeshRenderer")U.Destroy(component);}
    var t=U.Transform(model);LocalPosition(t,new V3(0,0,0));U.Scale(t,new V3(1,1,1));Yaw(t,0);
    if(v.Animator!=IntPtr.Zero){animationMethod=N.Exact(N.TypeOf(v.Animator),"SetFloat","System.Int32","System.Single");speedHash=N.Int(N.Static(N.TypeOf(v.Animator),"StringToHash",A.String("Speed")));}
    v.NativeModel=true;v.activateFrame=U.Frame+2;N.Log("ANT_HELPER_MODEL: stripped inactive visual clone, no gameplay components");return v;
   }catch(Exception e){if(cloned!=IntPtr.Zero)U.Destroy(cloned);v.Animator=v.mouth=IntPtr.Zero;U.Active(v.Root,true);if(errors++<3)N.Log("Ant helper visual fallback: "+e.Message);}
   // Detailed visual-only fallback has no collider, capacity or gameplay script.
   for(int i=0;i<3;i++)v.Part(root,new V3(0,.09f,(i-1)*.13f),new V3(i==0?.17f:.13f,.13f,i==0?.21f:.15f),.12f,.075f,.035f);
   for(int i=0;i<6;i++){int side=i%2==0?-1:1;var pivot=U.Create("Bacak");var t=U.Transform(pivot);N.Call(t,"SetParent",A.Ref(root),A.B(false));LocalPosition(t,new V3(side*.055f,.07f,(i/2-1)*.105f));v.legs[i]=t;v.Part(t,new V3(side*.07f,-.02f,.025f),new V3(.16f,.023f,.027f),.09f,.055f,.025f);v.Part(t,new V3(side*.14f,-.045f,.03f),new V3(.026f,.07f,.026f),.09f,.055f,.025f);}
   for(int side=-1;side<=1;side+=2){v.Part(root,new V3(side*.04f,.13f,.145f),new V3(.025f,.03f,.025f),.025f,.022f,.018f);v.Part(root,new V3(side*.055f,.15f,.20f),new V3(.015f,.015f,.14f),.13f,.07f,.025f);}
   return v;
  }
  void Part(IntPtr parent,V3 p,V3 scale,float r,float g,float b){var part=U.Primitive(0,p,scale,r,g,b);N.Call(U.Transform(part),"SetParent",A.Ref(parent),A.B(false));}
  public V3 MouthPosition(V3 position,V3 direction,float size){if(mouth!=IntPtr.Zero)return U.Position(mouth);var flat=new V3(direction.X,0,direction.Z);float length=flat.Length;return position+new V3(0,size*.13f,0)+(length>.001f?flat*(size*.24f/length):new V3(0,0,size*.24f));}
  public void Tick(float size,V3 direction,bool moving,float now){
   if(activateFrame>0&&U.Frame>=activateFrame){activateFrame=0;U.Active(Root,true);}
   var t=U.Transform(Root);U.Scale(t,new V3(size,size,size));if(direction.Length>.001f)Yaw(t,(float)Math.Atan2(direction.X,direction.Z));
   if(Animator!=IntPtr.Zero&&animationMethod!=IntPtr.Zero)N.Invoke(animationMethod,Animator,A.I(speedHash),A.F(moving?1:0));
   for(int i=0;i<legs.Length;i++)if(legs[i]!=IntPtr.Zero)Yaw(legs[i],moving?(float)Math.Sin(now*16+(i%2+i/2)*Math.PI)*.32f:0);
  }
 }
}
