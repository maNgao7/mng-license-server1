using System;
using System.Text;
using System.Runtime.InteropServices;
using N=TikMnG.Ant.NativeRuntime;
using A=TikMnG.Ant.NativeRuntime.Arg;
namespace TikMnG.Ant {
 // AntStorage.targetScale is the native belly ScaleConstraint source.
 // Its base scale, not current belly contents/vacuum pop, owns the visual.
 public static class AntBelly {
  const int MaxDepth=4,MaxNodes=64;
  static IntPtr inspectedPlayer;
  static bool inspected;
  static IntPtr storage,target,setScale;
  static UIntPtr storageHandle,targetHandle;
  static V3 baseScale;
  static bool bound,scaleHooked,vacuumHooked;
  static float appliedScale=1f;
  static long appliedStep=-1;
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]delegate void ScaleFn(IntPtr self,byte animate,byte pop,IntPtr method);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]delegate void SyncFn(IntPtr self,IntPtr method);
  static ScaleFn originalScale;
  static SyncFn originalSync;
  public static bool Bound{get{return bound;}}
  public static float AppliedScale{get{return appliedScale;}}

  public static void Bind(IntPtr player){
   if(player==IntPtr.Zero){Clear();inspectedPlayer=IntPtr.Zero;inspected=false;return;}
   if(inspected&&inspectedPlayer==player)return;
   Clear();
   inspectedPlayer=player;inspected=true;
   try {
    var root=U.Transform(player);
    var type=N.Class("Assembly-CSharp.dll","SfANT.Gameplay.Evolutions","AntStorage");
    storage=N.Invoke(N.Exact(U.Core("GameObject"),"GetComponent","System.Type"),U.GameObject(player),A.Ref(N.TypeObject(type)));
    if(storage==IntPtr.Zero)throw new Exception("Player AntStorage missing");
    // Verified field in the installed game's metadata; no guessed offsets.
    target=N.RefField(storage,"targetScale");
    var expected=N.Invoke(N.Exact(U.Core("Transform"),"Find","System.String"),root,A.String("TailTargetScale"));
    if(target==IntPtr.Zero||target!=expected||N.Call(target,"get_parent")!=root)
     throw new Exception("AntStorage.targetScale does not reference PLAYER/TailTargetScale");
    byte[] baseline=N.ReadField(storage,"targetBaseScale",12);
    baseScale=new V3(BitConverter.ToSingle(baseline,0),BitConverter.ToSingle(baseline,4),BitConverter.ToSingle(baseline,8));
    if(!Valid(baseScale.X)||!Valid(baseScale.Y)||!Valid(baseScale.Z))
     throw new Exception("AntStorage.targetBaseScale is not initialized");
    setScale=N.Exact(U.Core("Transform"),"set_localScale","UnityEngine.Vector3");
    var scaleMethod=N.Exact(type,"UpdateTargetScale","System.Boolean","System.Boolean");
    var syncMethod=N.Exact(type,"SyncVacuumModeScale");
    var kill=N.Exact(N.Class("DOTween.dll","DG.Tweening","ShortcutExtensions"),"DOKill","UnityEngine.Component","System.Boolean");
    // Stop only an existing tween on the belly source. Native storage keeps
    // its collection/aim/animation updates; other ants keep native scaling.
    N.Invoke(kill,IntPtr.Zero,A.Ref(target),A.B(false));
    if(!scaleHooked){
     IntPtr trampoline;
     ScaleFn hook=delegate(IntPtr self,byte animate,byte pop,IntPtr method){
      if(bound&&self==storage){Tick();return;}
      originalScale(self,animate,pop,method);
     };
     Doorstop.Entrypoint.Hook(Marshal.ReadIntPtr(scaleMethod),hook,out trampoline);
     originalScale=(ScaleFn)Marshal.GetDelegateForFunctionPointer(trampoline,typeof(ScaleFn));scaleHooked=true;
    }
    if(!vacuumHooked){
     IntPtr trampoline;
     SyncFn hook=delegate(IntPtr self,IntPtr method){
      if(bound&&self==storage){Tick();return;}
      originalSync(self,method);
     };
     Doorstop.Entrypoint.Hook(Marshal.ReadIntPtr(syncMethod),hook,out trampoline);
     originalSync=(SyncFn)Marshal.GetDelegateForFunctionPointer(trampoline,typeof(SyncFn));vacuumHooked=true;
    }
    storageHandle=N.Keep(storage);targetHandle=N.Keep(target);
    bound=true;Tick();
    if(!bound)throw new Exception("Initial belly scale application failed");
    N.Log("ANT_BELLY_BOUND: AntStorage.targetScale=PLAYER/TailTargetScale; cubeRoot(FatGrowth(TotalEaten)); native belly/vacuum scale writers intercepted for owned storage only");
    return; // Successful binding never scans the hierarchy.
   }catch(Exception e){Clear();N.Log("ANT_BELLY_BIND_ERROR: "+e.Message+"; no whole-player scaling fallback");}
   try {
    int count=0;bool truncated=false;
    var getChild=N.Exact(U.Core("Transform"),"GetChild","System.Int32");
    var getComponents=N.Exact(U.Core("GameObject"),"GetComponentsInternal",
     "System.Type","System.Boolean","System.Boolean","System.Boolean","System.Boolean","System.Object");
    var componentType=N.TypeObject(U.Core("Component"));
    N.Log("ANT_BELLY_BEGIN: depth=4 nodes<=64; include Rig/root/body children; ScaleConstraint component identifies visual owner");
    Inspect(U.Transform(player),"",0,ref count,ref truncated,getChild,getComponents,componentType);
    N.Log("ANT_BELLY_END: nodes="+count+" truncated="+truncated+" Bound="+Bound+" AppliedScale="+AppliedScale);
   }catch(Exception e){N.Log("ANT_BELLY_INSPECT_ERROR: "+e.Message);}
  }

  static bool Valid(float value){return value>0&&!float.IsNaN(value)&&!float.IsInfinity(value);}
  static void Clear(){
   bound=false;storage=target=IntPtr.Zero;appliedStep=-1;appliedScale=1f;
   if(storageHandle!=UIntPtr.Zero){N.Release(storageHandle);storageHandle=UIntPtr.Zero;}
   if(targetHandle!=UIntPtr.Zero){N.Release(targetHandle);targetHandle=UIntPtr.Zero;}
  }
  public static void Tick(){
   if(!bound)return;
   long eaten=AntDigestion.TotalEaten,step=Math.Max(0,eaten)/AntProgression.FatStepFruit;
   if(step==appliedStep)return; // No find, native call, buffer or allocation per frame.
   try {
    float factor=(float)Math.Pow(AntProgression.FatGrowth(eaten),1.0/3.0);
    N.Invoke(setScale,target,A.Bytes((baseScale*factor).Bytes()));
    appliedScale=factor;appliedStep=step;
    N.Log("ANT_BELLY_APPLIED: playerEaten="+eaten+" step="+step+" linearScale="+factor);
   }catch(Exception e){bound=false;N.Log("ANT_BELLY_APPLY_ERROR: "+e.Message);}
  }

  static void Inspect(IntPtr transform,string parent,int depth,ref int count,ref bool truncated,
   IntPtr getChild,IntPtr getComponents,IntPtr componentType){
   if(transform==IntPtr.Zero)return;
   if(count>=MaxNodes){truncated=true;return;}
   count++;
   string path=parent+"/"+N.ReadText(N.Call(transform,"get_name"));
   int children=N.Int(N.Call(transform,"get_childCount"));
   var scale=U.Scale(transform);
   var position=(V3)Marshal.PtrToStructure(N.Unbox(N.Call(transform,"get_localPosition")),typeof(V3));
   var line=new StringBuilder("ANT_BELLY_NODE: depth=").Append(depth).Append(" path=").Append(path)
    .Append(" transform=0x").Append(transform.ToInt64().ToString("x"))
    .Append(" children=").Append(children)
    .Append(" localPosition=").Append(position.X).Append(',').Append(position.Y).Append(',').Append(position.Z)
    .Append(" localScale=").Append(scale.X).Append(',').Append(scale.Y).Append(',').Append(scale.Z)
    .Append(" components=[");
   try {
    // Same verified native signature/array layout as AntHelperVisual. Local
    // components only: this does not perform a second recursive scene search.
    var components=N.Invoke(getComponents,U.GameObject(transform),A.Ref(componentType),
     A.B(false),A.B(false),A.B(true),A.B(false),A.Ref(IntPtr.Zero));
    int length=components==IntPtr.Zero?0:checked((int)Marshal.ReadInt64(components,24));
    if(length<0||length>256)throw new Exception("Invalid local component count "+length);
    for(int i=0;i<length;i++){
     var component=Marshal.ReadIntPtr(components,32+i*IntPtr.Size);
     if(component==IntPtr.Zero)continue;
     if(i>0)line.Append(',');
     string type=N.ObjectName(component);line.Append(type);
     if(type=="MeshFilter"||type=="SkinnedMeshRenderer"){
      var mesh=N.Call(component,"get_sharedMesh");
      if(mesh!=IntPtr.Zero)line.Append("{mesh=").Append(N.ReadText(N.Call(mesh,"get_name")))
       .Append(" vertices=").Append(N.Int(N.Call(mesh,"get_vertexCount")))
       .Append(" readable=").Append(N.Bool(N.Call(mesh,"get_isReadable"))).Append('}');
     }
    }
   }catch(Exception e){line.Append("inspect-error: ").Append(e.Message);}
   N.Log(line.Append(']').ToString());
   if(depth>=MaxDepth){if(children>0)truncated=true;return;}
   for(int i=0;i<children;i++){
    if(count>=MaxNodes){truncated=true;break;}
    Inspect(N.Invoke(getChild,transform,A.I(i)),path,depth+1,ref count,ref truncated,getChild,getComponents,componentType);
   }
  }
 }
}
