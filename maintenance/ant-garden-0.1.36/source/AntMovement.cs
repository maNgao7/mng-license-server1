using System;
using System.Runtime.InteropServices;
using N=TikMnG.Ant.NativeRuntime;
using A=TikMnG.Ant.NativeRuntime.Arg;

namespace TikMnG.Ant {
 public static class AntMovement {
  public const float MaxCameraScale=AntProgression.MaxBodyScale,SprintMultiplier=3.5f;
  public const float FixedFov=100f;
  static IntPtr current,input,storage,hotbar,stats,camera,lens,configuredCamera;
  static bool installed;
  static float cameraRetry,baseStep;
  static float baseFar,baseRadius,baseGround,appliedScale;
  static V3 basePivot;
  static V3 framingPivot;static float framingBody,framingDistance;
  static float baseCollisionExitSpeed;
  static float cameraBody,cameraClock,frustumFar;static int cameraFrame=-1;
  static int errors;
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
  delegate void SpeedFn(IntPtr self,float multiplier,IntPtr method);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
  delegate float FloatFn(IntPtr self,IntPtr method);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
  delegate void UpdateFn(IntPtr self,IntPtr method);
  static SpeedFn speedHook,speedOriginal;
  static FloatFn sprintHook,sprintOriginal;
  static UpdateFn cameraHook,cameraOriginal;
  static UpdateFn animatorHook,animatorOriginal;
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
  delegate void SensorsFn(IntPtr self,float dt,IntPtr method);
  static SensorsFn sensorsHook,sensorsOriginal;
  [DllImport("kernel32",CharSet=CharSet.Ansi)]static extern IntPtr GetProcAddress(IntPtr module,string name);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
  delegate IntPtr ResolveIcallFn([MarshalAs(UnmanagedType.LPStr)]string name);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
  delegate void CapsuleSetter(IntPtr nativeSelf,float value);
  static CapsuleSetter setRadius,setHeight,setSkin;
  static CapsuleSetter stepOffsetHook,stepOffsetOriginal;
  static IntPtr ownedControllerNative;
  static float ownedLocalStepLimit,groundReferenceScale,baseWorldStep,baseGroundTilt,baseVisualLag;
  static CapsuleSetter fovHook,fovOriginal;
  static IntPtr ownedMotor,ownedCharacterController;
  static float capsuleRadius,capsuleHeight,capsuleSkin,capsuleStep;
  static V3 capsuleCenter;
  static int speedHash;
  public static bool CapsuleReady {get{return ownedCharacterController!=IntPtr.Zero&&setRadius!=null;}}
  public static float WorldCapsuleRadius {get{if(!CapsuleReady)return 0;var s=(V3)Marshal.PtrToStructure(N.Unbox(N.Call(U.Transform(ownedCharacterController),"get_lossyScale")),typeof(V3));return N.Float(N.Call(ownedCharacterController,"get_radius"))*Math.Max(Math.Abs(s.X),Math.Abs(s.Z));}}
  public static float WorldStepHeight {get;private set;}
  public static float GroundTiltSeconds {get;private set;}
  public static float WorldVisualStepLagLimit {get;private set;}
  public static float MinimumZoom {get{return camera==IntPtr.Zero?0:Read(camera,"minDistance");}}
  public static float CameraFov {get{return lens==IntPtr.Zero?0:N.Float(N.Call(lens,"get_fieldOfView"));}}
  public static void RefreshBodyScale(){if(current==IntPtr.Zero)return;MaintainCapsule();if(camera!=IntPtr.Zero)UpdateCamera();}

  static IntPtr Class(string area,string name){return N.Class("Assembly-CSharp.dll","SfANT.Gameplay."+area,name);}
  static void Error(Exception e){if(errors++<6)N.Log("Ant movement: "+e.Message);}
  static float Read(IntPtr obj,string field){return BitConverter.ToSingle(N.ReadField(obj,field,4),0);}
  static void Write(IntPtr obj,string field,float value){N.SetField(obj,field,BitConverter.GetBytes(value));}
  static bool Finite(float n){return !float.IsNaN(n)&&!float.IsInfinity(n);}
  static float Clamp(float n,float min,float max){return Math.Max(min,Math.Min(max,n));}
  static V3 Vector(IntPtr obj,string field){var b=N.ReadField(obj,field,12);return new V3(BitConverter.ToSingle(b,0),BitConverter.ToSingle(b,4),BitConverter.ToSingle(b,8));}
  static IntPtr Component(IntPtr player,string area,string name){
   return N.Invoke(N.Exact(U.Core("GameObject"),"GetComponent","System.Type"),U.GameObject(player),A.Ref(N.TypeObject(Class(area,name))));
  }
  static void ResolveCapsuleSetters(){
   // Managed setters are stripped. Exact injected names exist in this build's
   // UnityPlayer.dll; nint self ABI matches its CharacterController getters and
   // CapsuleCollider float setters. Resolve symbols, never hard-code offsets.
   var address=GetProcAddress(N.GetModuleHandle("GameAssembly.dll"),"il2cpp_resolve_icall");
   if(address==IntPtr.Zero){N.Log("ANT_CAPSULE_UNAVAILABLE: icall resolver missing");return;}
   var resolve=(ResolveIcallFn)Marshal.GetDelegateForFunctionPointer(address,typeof(ResolveIcallFn));
   var r=resolve("UnityEngine.CharacterController::set_radius_Injected");
   var h=resolve("UnityEngine.CharacterController::set_height_Injected");
   var skin=resolve("UnityEngine.CharacterController::set_skinWidth_Injected");
   if(r==IntPtr.Zero||h==IntPtr.Zero||skin==IntPtr.Zero){N.Log("ANT_CAPSULE_UNAVAILABLE: native dimension binding missing; original capsule retained");return;}
   setRadius=(CapsuleSetter)Marshal.GetDelegateForFunctionPointer(r,typeof(CapsuleSetter));
   setHeight=(CapsuleSetter)Marshal.GetDelegateForFunctionPointer(h,typeof(CapsuleSetter));
   setSkin=(CapsuleSetter)Marshal.GetDelegateForFunctionPointer(skin,typeof(CapsuleSetter));
   var step=resolve("UnityEngine.CharacterController::set_stepOffset_Injected");
   if(step==IntPtr.Zero)throw new InvalidOperationException("Owned stepOffset binding unavailable");
   stepOffsetHook=delegate(IntPtr nativeSelf,float value){
    // Native Step/ApplyStep pass LOCAL values. Guard only our controller;
    // converting again here would apply inverse scale twice.
    if(nativeSelf==ownedControllerNative)value=Finite(value)?Clamp(value,0,ownedLocalStepLimit):0;
    stepOffsetOriginal(nativeSelf,value);
   };
   IntPtr original;Doorstop.Entrypoint.Hook(step,stepOffsetHook,out original);
   stepOffsetOriginal=(CapsuleSetter)Marshal.GetDelegateForFunctionPointer(original,typeof(CapsuleSetter));
  }
  // Keep native Shift input, ability/stamina checks, state transitions and motor.
  // Flight has its own native state and motor; ground sprint retains native input.
  static bool SprintCollect(int slot){
   if(AntFlight.Active||current==IntPtr.Zero||input==IntPtr.Zero||hotbar==IntPtr.Zero||!AntGame.Enabled||AntMenu.IsOpen||AntGame.PrisonSeconds>0)return false;
   if(!N.Bool(N.Call(current,"get_ControlEnabled"))||N.Bool(N.Call(input,"get_Blocked")))return false;
   int mode=N.Int(N.Call(hotbar,"get_Current"));
   return mode>=0&&mode<=1&&(slot<0||mode==slot)&&N.Bool(N.Call(input,"get_SprintHeld"));
  }
  // Call once after NativeRuntime/Dobby initialization; Apply/Tick run on main thread.
  public static void Install(){
   if(installed)return;
   var moveSpeed=Marshal.ReadIntPtr(N.Exact(Class("Evolutions","AntStorage"),"SetMoveSpeed","System.Single"));
   var sprintSpeed=Marshal.ReadIntPtr(N.Exact(Class("Stats","AntStats"),"get_SprintSpeed"));
   var lateUpdate=Marshal.ReadIntPtr(N.Exact(Class("CameraRig","AntTpsCamera"),"LateUpdate"));
   // Clamp at the actual engine binding, including inlined native tween writes.
   // Exact injected ABI is (nint nativeSelf,float value), verified by Cpp2IL.
   var resolveAddress=GetProcAddress(N.GetModuleHandle("GameAssembly.dll"),"il2cpp_resolve_icall");
   if(resolveAddress==IntPtr.Zero)throw new InvalidOperationException("Camera icall resolver unavailable");
   var resolveFov=(ResolveIcallFn)Marshal.GetDelegateForFunctionPointer(resolveAddress,typeof(ResolveIcallFn));
   var setFov=resolveFov("UnityEngine.Camera::set_fieldOfView_Injected");
   if(setFov==IntPtr.Zero)throw new InvalidOperationException("Native Camera FOV binding unavailable");
   fovHook=delegate(IntPtr nativeSelf,float value){
    var owned=lens;if(owned==IntPtr.Zero)owned=N.Static(U.Core("Camera"),"get_main");
    if(owned!=IntPtr.Zero&&nativeSelf==N.RefField(owned,"m_CachedPtr"))value=FixedFov;
    fovOriginal(nativeSelf,value);
   };
   IntPtr fovAddress;Doorstop.Entrypoint.Hook(setFov,fovHook,out fovAddress);
   fovOriginal=(CapsuleSetter)Marshal.GetDelegateForFunctionPointer(fovAddress,typeof(CapsuleSetter));
   // Native SyncMoveLock gates dropping/throwing/spitting, not ordinary pickup.
   // Carry collection needs Sprint unlocked; preserve all of those action locks.
   speedHook=delegate(IntPtr self,float multiplier,IntPtr method){
    try{
     if(multiplier>0f&&multiplier<1f&&self==storage&&(AntFlight.Boosting||SprintCollect(1))&&
        N.Bool(N.Call(self,"get_IsVacuuming"))&&!N.Bool(N.Call(self,"get_IsPushing")))
      multiplier=1f; // Remove vacuum penalty; native SprintSpeed remains authoritative.
    }catch(Exception e){Error(e);}
    speedOriginal(self,multiplier,method);
   };
   IntPtr original;
   Doorstop.Entrypoint.Hook(moveSpeed,speedHook,out original);
   speedOriginal=(SpeedFn)Marshal.GetDelegateForFunctionPointer(original,typeof(SpeedFn));
   sprintHook=delegate(IntPtr self,IntPtr method){
    float value=sprintOriginal(self,method);
    try{if(self==stats&&SprintCollect(-1)&&Finite(value)&&value>0&&value<float.MaxValue/SprintMultiplier)return value*SprintMultiplier;}catch(Exception e){Error(e);}
    return value; // Always derive from the native getter, never compound a write.
   };
   Doorstop.Entrypoint.Hook(sprintSpeed,sprintHook,out original);
   sprintOriginal=(FloatFn)Marshal.GetDelegateForFunctionPointer(original,typeof(FloatFn));
   cameraHook=delegate(IntPtr self,IntPtr method){
    try{if(self==camera&&current!=IntPtr.Zero)UpdateCamera();}catch(Exception e){Error(e);}
    cameraOriginal(self,method); // Native orbit/zoom runs once with the owned camera mask.
    try{if(self==camera)LockCameraFov();}catch(Exception e){Error(e);}
   };
   Doorstop.Entrypoint.Hook(lateUpdate,cameraHook,out original);
   cameraOriginal=(UpdateFn)Marshal.GetDelegateForFunctionPointer(original,typeof(UpdateFn));
   var controllerClass=Class("Player","AntController");
   speedHash=BitConverter.ToInt32(N.ReadStatic(controllerClass,"SpeedHash",4),0);
   ResolveCapsuleSetters();
   sensorsHook=delegate(IntPtr self,float dt,IntPtr method){
    if(current!=IntPtr.Zero)try{if(self==N.Call(current,"get_Motor"))MaintainCapsule();}catch(Exception e){Error(e);}
    sensorsOriginal(self,dt,method);
   };
   // Bootstrap already hooks AntController.Update; do not hook it twice.
   Doorstop.Entrypoint.Hook(Marshal.ReadIntPtr(N.Exact(Class("Player","AntMotor"),"EvaluateSensors","System.Single")),sensorsHook,out original);
   sensorsOriginal=(SensorsFn)Marshal.GetDelegateForFunctionPointer(original,typeof(SensorsFn));
   animatorHook=delegate(IntPtr self,IntPtr method){
    animatorOriginal(self,method);
    if(self!=current)return;
    try{
     var animationMotor=N.Call(self,"get_Motor");if(animationMotor==IntPtr.Zero)return;
     var v=(V3)Marshal.PtrToStructure(N.Unbox(N.Call(animationMotor,"get_MovedVelocity")),typeof(V3));
     // Native controller displacement, not requested input: blocked/idle feet stop.
     if(Finite(v.X)&&Finite(v.Z)&&v.X*v.X+v.Z*v.Z<.0004f){
      var animator=N.RefField(self,"animator");
      if(animator!=IntPtr.Zero)N.Invoke(N.Exact(N.TypeOf(animator),"SetFloat","System.Int32","System.Single"),animator,A.I(speedHash),A.F(0));
     }
    }catch(Exception e){Error(e);}
   };
   Doorstop.Entrypoint.Hook(Marshal.ReadIntPtr(N.Exact(controllerClass,"UpdateAnimator")),animatorHook,out original);
   animatorOriginal=(UpdateFn)Marshal.GetDelegateForFunctionPointer(original,typeof(UpdateFn));
   try{AntFlight.Install();}catch(Exception e){Error(e);}
   installed=true;
   N.Log("ANT_MOVEMENT_READY: owned native sprint x3.5; scale-aware TPS camera (500 bounded levels)");
  }
  public static void Apply(IntPtr player){
   if(player==IntPtr.Zero)return;
   if(current!=player){current=player;input=storage=hotbar=stats=camera=lens=ownedMotor=ownedCharacterController=ownedControllerNative=IntPtr.Zero;cameraRetry=appliedScale=cameraBody=0;cameraFrame=-1;WorldStepHeight=GroundTiltSeconds=WorldVisualStepLagLimit=0;}
   input=N.Call(player,"get_Input");
   stats=N.Call(player,"get_Stats");
   if(storage==IntPtr.Zero)storage=Component(player,"Evolutions","AntStorage");
   if(hotbar==IntPtr.Zero)hotbar=Component(player,"Player","AntHotbar");
   var abilities=N.Call(player,"get_Abilities");
   if(abilities!=IntPtr.Zero&&(N.Int(N.Call(abilities,"get_Unlocked"))&1)==0)
    N.Call(player,"UnlockAbility",A.I(1)); // AntAbility.Sprint, through native public API.
   AntFlight.Apply(player);
   MaintainCapsule();
   ConfigureCamera();
  }
  static void MaintainCapsule(){
   if(setRadius==null||setHeight==null||setSkin==null)return;
   var motor=N.Call(current,"get_Motor");if(motor==IntPtr.Zero)return;
   var cc=N.RefField(motor,"controller");if(cc==IntPtr.Zero)return;
   var nativeSelf=N.RefField(cc,"m_CachedPtr");if(nativeSelf==IntPtr.Zero)return;
   // Only the owned motor's required CharacterController; never other colliders.
   var s=(V3)Marshal.PtrToStructure(N.Unbox(N.Call(U.Transform(cc),"get_lossyScale")),typeof(V3));
   float sx=Math.Abs(s.X),sy=Math.Abs(s.Y),sz=Math.Abs(s.Z),radial=Math.Max(sx,sz);
   if(!Finite(sx)||!Finite(sy)||!Finite(sz)||sx<.0001f||sy<.0001f||sz<.0001f)return;
   if(ownedCharacterController!=cc||ownedMotor!=motor){
    float r=N.Float(N.Call(cc,"get_radius")),h=N.Float(N.Call(cc,"get_height"));
    var c=(V3)Marshal.PtrToStructure(N.Unbox(N.Call(cc,"get_center")),typeof(V3));
    float skin=N.Float(N.Call(cc,"get_skinWidth")),step=N.Float(N.Call(cc,"get_stepOffset"));
    if(!Finite(r)||!Finite(h)||r<=0||h<2*r||!Finite(c.X)||!Finite(c.Y)||!Finite(c.Z)||!Finite(skin)||!Finite(step))return;
    capsuleRadius=r*radial;capsuleHeight=h*sy;capsuleCenter=new V3(c.X*sx,c.Y*sy,c.Z*sz);
    capsuleSkin=skin*Math.Max(radial,sy);capsuleStep=step*sy;
    baseStep=Read(motor,"stepHeight");
    groundReferenceScale=sy;
    baseWorldStep=Finite(baseStep)&&baseStep>0?Math.Min(capsuleHeight*.45f,Math.Min(baseStep*1.35f,baseStep+.04f)*sy):0;
    baseGroundTilt=Read(motor,"groundTiltSmoothTime");baseVisualLag=Read(current,"maxStepLag");
    ownedMotor=motor;ownedCharacterController=cc;
    N.Log("ANT_CAPSULE_READY: owned world radius="+capsuleRadius+" height="+capsuleHeight+"; native motor/input retained");
   }
   float radius=capsuleRadius/radial,height=Math.Max(capsuleHeight/sy,2*radius);
   var center=new V3(capsuleCenter.X/sx,capsuleCenter.Y/sy,capsuleCenter.Z/sz);
   // Apply before native Update/Step. Keep native upright-center cache consistent.
   if(Math.Abs(N.Float(N.Call(cc,"get_radius"))-radius)>.00001f)setRadius(nativeSelf,radius);
   if(Math.Abs(N.Float(N.Call(cc,"get_height"))-height)>.00001f)setHeight(nativeSelf,height);
   var old=(V3)Marshal.PtrToStructure(N.Unbox(N.Call(cc,"get_center")),typeof(V3));
   if((old-center).Length>.00001f)N.Call(cc,"set_center",A.Bytes(center.Bytes()));
   N.SetField(motor,"uprightCenter",center.Bytes());
   var grounding=AntGroundingPolicy.Calculate(baseWorldStep,capsuleHeight,sy,groundReferenceScale,baseGroundTilt,baseVisualLag);
   ownedLocalStepLimit=grounding.LocalLimit;ownedControllerNative=nativeSelf;
   float skinWidth=Math.Max(.00001f,capsuleSkin/Math.Max(radial,sy)),stepOffset=grounding.LocalStep;
   if(Math.Abs(N.Float(N.Call(cc,"get_skinWidth"))-skinWidth)>.00001f)setSkin(nativeSelf,skinWidth);
   if(Math.Abs(N.Float(N.Call(cc,"get_stepOffset"))-stepOffset)>.00001f)N.Call(cc,"set_stepOffset",A.F(stepOffset));
   // Verified recovered IL: StepFor probes with stepHeight*abs(scaleY), but
   // returns LOCAL stepHeight to Step -> CharacterController.stepOffset.
   Write(motor,"stepHeight",grounding.LocalStep);
   Write(motor,"groundTiltSmoothTime",grounding.TiltSeconds);
   // Native ShiftBody uses InverseTransformVector: this limit stays in WORLD
   // meters; dividing by root scale here would incorrectly apply it twice.
   Write(current,"maxStepLag",grounding.VisualLag);
   WorldStepHeight=grounding.WorldStep;GroundTiltSeconds=grounding.TiltSeconds;WorldVisualStepLagLimit=grounding.VisualLag;
  }
  static void ConfigureCamera(){
   if(camera!=IntPtr.Zero||U.Time<cameraRetry)return;
   cameraRetry=U.Time+1;
   var rigs=U.FindAll(Class("CameraRig","AntTpsCamera"));
   if(rigs==IntPtr.Zero)return;
   var target=U.Transform(current);
   // Bounded inspection of the current build's IL2CPP reference array.
   long length=Marshal.ReadInt64(rigs,24);if(length<0)return;int count=(int)Math.Min(32,length);
   for(int i=0;i<count;i++){
    var rig=Marshal.ReadIntPtr(rigs,32+i*IntPtr.Size);
    if(rig==IntPtr.Zero||N.Call(rig,"get_Target")!=target)continue;
    // Rebinding the same rig must not capture our already scaled settings.
    if(rig==configuredCamera){camera=rig;lens=IntPtr.Zero;appliedScale=cameraBody=0;cameraFrame=-1;UpdateCamera();break;}
    float distance=Read(rig,"distance"),near=Read(rig,"zoomInLimit"),far=Read(rig,"zoomOutLimit");
    if(!Finite(distance)||!Finite(near)||!Finite(far)||distance<=0||near<=0||far<near)continue;
    // Fields verified against this game's AntTpsCamera metadata, no native offsets.
    baseFar=Clamp(far,1,32);
    baseRadius=Read(rig,"collisionRadius");baseGround=Read(rig,"groundClearance");basePivot=Vector(rig,"pivotOffset");
    baseCollisionExitSpeed=Read(rig,"collisionExitSpeed");
    if(!Finite(baseCollisionExitSpeed)||baseCollisionExitSpeed<=0)baseCollisionExitSpeed=8f;
    if(!Finite(baseRadius)||!Finite(baseGround)||
       !Finite(basePivot.X)||!Finite(basePivot.Y)||!Finite(basePivot.Z))continue;
    camera=configuredCamera=rig;appliedScale=cameraBody=0;cameraFrame=-1;lens=IntPtr.Zero;
    // Use the canonical starting body even when a rig binds at a high level.
    // A renderer/minDistance-derived baseline can otherwise consume the entire
    // automatic cap before growth starts. Native ground/near-plane guards below
    // and the native LateUpdate still own lens positioning and wheel/orbit input.
    framingBody=AntProgression.BaseBodyScale;framingPivot=basePivot*framingBody;
    framingDistance=AntCameraFraming.StartDistance;
    float farMultiplier=Clamp(Math.Max(8,baseFar*4),8,128);
    float maximumDistance=AntCameraFraming.Calculate(MaxCameraScale,framingBody,framingDistance).Distance;
    frustumFar=Math.Max(512,maximumDistance*farMultiplier*2);
    UpdateCamera();
    N.Log("ANT_CAMERA_ZOOM: eased 14..24m rear framing; native free zoom/orbit; fixed clip range");
    break;
   }
  }
  static float BodyScale(){
   var s=U.Scale(U.Transform(current));float body=Math.Max(Math.Abs(s.X),Math.Max(Math.Abs(s.Y),Math.Abs(s.Z)));
   return Finite(body)?Clamp(body,.01f,MaxCameraScale):1;
  }
  static void UpdateCamera(){
   if(N.Call(camera,"get_Target")!=U.Transform(current))return;
   float targetBody=BodyScale(),now=U.Time;bool initial=appliedScale==0;
   if(initial){cameraBody=targetBody;cameraClock=now;cameraFrame=U.Frame;}
   else if(cameraFrame!=U.Frame){
    float dt=Clamp(now-cameraClock,0,.1f);cameraClock=now;cameraFrame=U.Frame;
    cameraBody+=(targetBody-cameraBody)*(1-(float)Math.Exp(-dt/.22f));
    if(Math.Abs(targetBody-cameraBody)<.0001f)cameraBody=targetBody;
   }
   float body=cameraBody;
   if(appliedScale==0||Math.Abs(body-appliedScale)>.001f){
    float previous=Read(camera,"distance");
    // Automatic framing and pivot share an eased 14..24m cap. Native mouse orbit and
    // manual zoom remain independent; growing the root cannot lift the pivot
    // all the way to the giant ant's head.
    var framing=AntCameraFraming.Calculate(body,framingBody,framingDistance);
    N.SetField(camera,"pivotOffset",(framingPivot*framing.Growth).Bytes());
    var pivot=(V3)Marshal.PtrToStructure(N.Unbox(N.Call(camera,"GetPivot")),typeof(V3));
    float distance=framing.Distance;
    float far=Clamp(Math.Max(8,baseFar*4),8,128),min=.06f,max=distance*far;
    float ratio=appliedScale>0&&Finite(previous)&&previous>0?distance/previous:1;
    Write(camera,"distance",distance);Write(camera,"minDistance",min);
    Write(camera,"zoomInLimit",min/distance);Write(camera,"zoomOutLimit",far);
    if(initial){
     Write(camera,"yaw",0);Write(camera,"pitch",AntCameraFraming.StartPitch);
     foreach(var field in new[]{"zoomTarget","zoomDistance","currentDistance"})Write(camera,field,distance);
     Write(camera,"zoomVelocity",0);Write(camera,"heightVelocity",0);
     N.SetField(camera,"pivotVelocity",new V3().Bytes());N.SetField(camera,"smoothedPivot",pivot.Bytes());
    }else{
     // Recovered native IL: all three fields are WORLD METERS. LateUpdate
     // SmoothDamps zoomDistance, then advances currentDistance by at most
     // collisionExitSpeed*dt. Scaling only the target leaves the lens behind.
     foreach(var field in new[]{"zoomTarget","zoomDistance","currentDistance"})
      Write(camera,field,AntCameraFraming.RescaleDistance(Read(camera,field),previous,distance,min,max));
     float velocity=Read(camera,"zoomVelocity");
     Write(camera,"zoomVelocity",Finite(velocity)?velocity*ratio:0);
    }
    Write(camera,"collisionExitSpeed",baseCollisionExitSpeed*framing.Growth);
    Write(camera,"zoomSmoothTime",.18f);
    Write(camera,"zoomFovStep",0);Write(camera,"rushFovKick",0);
    Write(camera,"baseFov",FixedFov);Write(camera,"restoreFov",FixedFov);Write(camera,"writtenFov",FixedFov);
    Write(camera,"rushFov",0);Write(camera,"rushFovVelocity",0);
    Write(camera,"hideCharacterBelow",0); // Head-close orbit must keep the ant visible.
    Write(camera,"minPitch",-89);Write(camera,"maxPitch",89);
    // Native PitchFloor also consults buildViewMinPitch; keep orbit free there.
    Write(camera,"buildViewMinPitch",-89);
    // Native FollowPivot separates vertical smoothing and clamps jump/fall lag.
    Write(camera,"followSmoothTime",.055f);Write(camera,"heightSmoothTime",.20f);
    Write(camera,"maxHeightLag",Math.Max(.35f,framingBody*framing.Growth*.10f));
    // Camera alone may cross the fence. Player collision masks remain native.
    N.SetField(camera,"collisionMask",BitConverter.GetBytes(0));
    N.SetField(camera,"keepAboveGround",new byte[]{1});N.SetField(camera,"pushOutOfGeometry",new byte[]{0});
    Write(camera,"collisionRadius",Math.Max(Clamp(baseRadius,0,10),.06f));
    Write(camera,"groundClearance",Math.Max(Clamp(baseGround,0,10),Math.Max(Clamp(baseRadius,0,10),.06f)+.01f));
    appliedScale=body;
   }
   if(lens==IntPtr.Zero)lens=N.Call(camera,"get_Lens");
   if(lens!=IntPtr.Zero){
    if(initial)LockCameraFov();
    float near=N.Float(N.Call(lens,"get_nearClipPlane"));
    if(!Finite(near)||near>.03f||near<.001f)N.Call(lens,"set_nearClipPlane",A.F(.03f));
    float far=N.Float(N.Call(lens,"get_farClipPlane"));
    if(!Finite(far)||Math.Abs(far-frustumFar)>.1f)N.Call(lens,"set_farClipPlane",A.F(frustumFar));
   }
  }
  static void LockCameraFov(){
   if(lens==IntPtr.Zero)return;
   float value=N.Float(N.Call(lens,"get_fieldOfView"));
   if(!Finite(value)||Math.Abs(value-FixedFov)>.001f)N.Call(lens,"set_fieldOfView",A.F(FixedFov));
  }
  public static void Tick(IntPtr player){
   if(player==IntPtr.Zero)return;
   try{
    if(current!=player||input==IntPtr.Zero||storage==IntPtr.Zero||hotbar==IntPtr.Zero)Apply(player);
    AntFlight.Tick(player);
    if(camera!=IntPtr.Zero){
     if(!N.Bool(N.Static(U.Core("Object"),"op_Implicit",A.Ref(camera)))){camera=lens=configuredCamera=IntPtr.Zero;appliedScale=0;}
     else if(N.Call(camera,"get_Target")!=U.Transform(player)){camera=lens=IntPtr.Zero;appliedScale=0;}
    }
    ConfigureCamera();try{MaintainCapsule();}catch(Exception e){Error(e);}try{var stamina=N.Call(player,"get_Stamina");if(stamina!=IntPtr.Zero)N.Call(stamina,"Refill");}catch{}
   }catch(Exception e){Error(e);}
  }
 }
}
