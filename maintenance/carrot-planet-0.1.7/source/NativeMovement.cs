using System;
using System.Runtime.InteropServices;
using N=TikMnG.Carrot.NativeRuntime;
using A=TikMnG.Carrot.NativeRuntime.Arg;

namespace TikMnG.Carrot {
 // Unity 6000.6.8f1 / IL2CPP 108. Signatures and native calculations checked
 // against metadata.json + disassemble.py, GameAssembly SHA256:
 // 8f480fe62e45712b9a35190bf54e88cd1012d5b5bb7c9553bae677df48a4c758.
 // Install after NativeRuntime/Dobby initialization; Tick(local NetPlayer) on
 // the main thread, including Tick(IntPtr.Zero) after leaving a world.
 public static class NativeMovement {
  public const float SprintMultiplier=1.55f;
  public const float JumpMultiplier=1.16f;
  public const float MaximumFov=100f; // GameSettings.set_Fov native clamp: 50..100.
  public const float StrikeDistance=10f; // Native PlayerCamera.Drive zoom clamp: 2.2..10.

  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
  delegate void InstanceFn(IntPtr self,IntPtr method);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
  delegate float StatFn(IntPtr method);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
  delegate byte DriveFn(IntPtr self,IntPtr transform,float dt,IntPtr method);

  static readonly object installLock=new object();
  static bool installed,installAttempted;
  static InstanceFn fixedHook,oldFixed,cameraHook,oldCamera;
  static DriveFn driveHook,oldDrive;
  static StatFn speedHook,oldSpeed,jumpHook,oldJump,indoorHook,oldIndoor;
  static IntPtr controlsType,settingsType,inputGateType,uiType,keyboardType,timeType;
  static IntPtr camera,localMotor;
  static int lastFrame=-1,errors;
  static int lastWheelFrame=-1,lastCameraQaFrame=-1;
  static readonly bool cameraQa=Environment.GetEnvironmentVariable("CARROT_QA")=="1";
  static float lastWheel;
  static string wheelGate="not sampled";
  static bool qHeld,qPulse;
  static bool strikeDistanceActive;
  internal static Action<IntPtr> AfterPhysics;
  static float previousDistance;
  static readonly byte[] CaptureRunDirection=CaptureDirection();
  static long captureRunUntil,captureJumpAt;
  [ThreadStatic] static bool localStep;
  [ThreadStatic] static bool sprintStep;

  static IntPtr Cl(string name){return N.Class("CarrotPlanet.dll","CarrotPlanet",name);}
  static bool Flag(IntPtr obj,string name){return N.ReadField(obj,name,1)[0]!=0;}
  static void Error(Exception e){if(errors++<8)N.Log("Native movement: "+e);}

  static byte[] CaptureDirection(){
   var direction=new byte[12];
   Buffer.BlockCopy(BitConverter.GetBytes(1f),0,direction,0,4);
   return direction;
  }
  public static void QaCaptureRun(IntPtr player){
   if(Environment.GetEnvironmentVariable("CARROT_QA")!="1"||player==IntPtr.Zero)return;
   var qaCamera=N.Call(player,"get_Camera");
   N.Call(qaCamera,"Face",A.Bytes(CaptureRunDirection));
   N.SetField(qaCamera,"_pitch",BitConverter.GetBytes(12f));
   N.SetField(qaCamera,"_distance",BitConverter.GetBytes(5.8f));
   captureJumpAt=DateTime.UtcNow.Ticks+TimeSpan.FromMilliseconds(950).Ticks;
   captureRunUntil=captureJumpAt+TimeSpan.FromMilliseconds(1800).Ticks;
  }
  static void CapturePhysics(IntPtr self){
   if(captureRunUntil==0)return;
   long now=DateTime.UtcNow.Ticks;
   if(now>=captureRunUntil){captureRunUntil=0;captureJumpAt=0;return;}
   N.SetField(self,"_wishDir",CaptureRunDirection);
   N.SetField(self,"_sprint",new byte[]{1});
   if(captureJumpAt>0&&now>=captureJumpAt){
    N.SetField(self,"_jumpQueued",new byte[]{1});
    captureJumpAt=0;
   }
  }

  public static void Install(){
   lock(installLock){
    if(installed)return;
    // Never re-hook a partially installed trampoline after an initialization
    // failure. Bootstrap must report that failure instead of stacking hooks.
    if(installAttempted)throw new InvalidOperationException("NativeMovement installation previously failed.");
    installAttempted=true;
    controlsType=Cl("Controls");settingsType=Cl("GameSettings");inputGateType=Cl("InputGate");
    uiType=N.Class("CarrotPlanet.dll","CarrotPlanet.UI","UiRoot");
    keyboardType=N.Class("Unity.InputSystem.dll","UnityEngine.InputSystem","Keyboard");
    timeType=N.Class("UnityEngine.CoreModule.dll","UnityEngine","Time");
    var stats=Cl("Stats");
    // Resolve every target before changing executable code. Static float
    // getters take MethodInfo only; instance Update/FixedUpdate take self + it.
    var speed=N.MethodPointer(stats,"get_MoveSpeed",0);
    var jump=N.MethodPointer(stats,"get_Jump",0);
    var indoor=N.MethodPointer(stats,"get_IndoorJump",0);
    var fixedUpdate=N.MethodPointer(Cl("PlayerMotor"),"FixedUpdate",0);
    var cameraUpdate=N.MethodPointer(Cl("PlayerCamera"),"Update",0);
    var cameraDrive=N.MethodPointer(Cl("PlayerCamera"),"Drive",2);
    IntPtr original;
    speedHook=Speed;Doorstop.Entrypoint.Hook(speed,speedHook,out original);
    oldSpeed=(StatFn)Marshal.GetDelegateForFunctionPointer(original,typeof(StatFn));
    jumpHook=Jump;Doorstop.Entrypoint.Hook(jump,jumpHook,out original);
    oldJump=(StatFn)Marshal.GetDelegateForFunctionPointer(original,typeof(StatFn));
    indoorHook=IndoorJump;Doorstop.Entrypoint.Hook(indoor,indoorHook,out original);
    oldIndoor=(StatFn)Marshal.GetDelegateForFunctionPointer(original,typeof(StatFn));
    fixedHook=FixedUpdate;Doorstop.Entrypoint.Hook(fixedUpdate,fixedHook,out original);
    oldFixed=(InstanceFn)Marshal.GetDelegateForFunctionPointer(original,typeof(InstanceFn));
    cameraHook=CameraUpdate;Doorstop.Entrypoint.Hook(cameraUpdate,cameraHook,out original);
    oldCamera=(InstanceFn)Marshal.GetDelegateForFunctionPointer(original,typeof(InstanceFn));
    driveHook=CameraDrive;Doorstop.Entrypoint.Hook(cameraDrive,driveHook,out original);
    oldDrive=(DriveFn)Marshal.GetDelegateForFunctionPointer(original,typeof(DriveFn));
    installed=true;
    N.Log("NativeMovement installed: local sprint x1.55, jump impulse x1.16, Q view, native FOV 100.");
   }
  }

  static float Speed(IntPtr method){return oldSpeed(method)*(sprintStep?SprintMultiplier:1f);}
  // Native gravity, radial up, collision, coyote time, indoor restrictions and
  // double-jump eligibility stay in the original motor. A 16% impulse increase
  // gives modest extra height/airtime without flying or changing world gravity.
  static float Jump(IntPtr method){return oldJump(method)*(localStep?JumpMultiplier:1f);}
  static float IndoorJump(IntPtr method){return oldIndoor(method)*(localStep?JumpMultiplier:1f);}

  static void FixedUpdate(IntPtr self,IntPtr method){
   bool previousLocal=localStep,previousSprint=sprintStep;
   localStep=self!=IntPtr.Zero&&self==localMotor;sprintStep=false;
   try{
    if(localStep){
     try{CapturePhysics(self);sprintStep=Flag(self,"_sprint")&&!Flag(self,"<Crouching>k__BackingField");}
     catch(Exception e){Error(e);}
    }
    // Native FixedUpdate still performs every force, integration and collision.
    // It applies its existing 1.35 sprint bonus AFTER get_MoveSpeed; multiplying
    // that getter by 1.55 here means 55% above native sprint, not above walking.
    oldFixed(self,method);
    if(localStep){NativeFart.Physics(self);if(AfterPhysics!=null)AfterPhysics(self);}
   }finally{localStep=previousLocal;sprintStep=previousSprint;}
  }

  static void Disable(string name){
   var action=N.StaticRef(controlsType,name);
   if(action!=IntPtr.Zero&&N.Bool(N.Call(action,"get_enabled")))N.Call(action,"Disable");
  }
  static void SuppressActions(){Disable("View");Disable("PlantMode");Disable("Capsule");}
  static void CameraUpdate(IntPtr self,IntPtr method){
   // Suppress the native F4 action before its actual consumer, independently
   // of UiRoot/GameControl script order. Keep native body visibility updates.
   try{SuppressActions();}catch(Exception e){Error(e);}
   oldCamera(self,method);
  }

  static byte CameraDrive(IntPtr self,IntPtr transform,float dt,IntPtr method){
   bool local=self!=IntPtr.Zero&&self==camera;
   float before=0;
   if(local){
    try{
     // Sample at the actual native camera consumer, independent of UiRoot
     // Update order. Native Drive must see this frame's target before its
     // obstruction probes, interpolation and transform placement run.
     int frame=N.Int(N.Static(timeType,"get_frameCount"));
     if(frame!=lastWheelFrame){lastWheelFrame=frame;Wheel();}
     // UiRoot may re-enable actions after Tick. Suppress native modifier zoom
     // here too, so it cannot apply another step/clamp our 22m target to 10m.
     if(!N.Bool(N.Call(self,"get_FirstPerson")))Disable("Scroll");
     if(cameraQa)before=BitConverter.ToSingle(N.ReadField(self,"_distance",4),0);
    }catch(Exception e){wheelGate="error: "+e.Message;Error(e);}
   }
   byte result=oldDrive(self,transform,dt,method);
   if(local&&cameraQa){
    try{
     int frame=N.Int(N.Static(timeType,"get_frameCount"));
     if(lastWheel!=0||frame-lastCameraQaFrame>=120){
      lastCameraQaFrame=frame;
      N.Log("CAMERA_ZOOM_NATIVE frame="+frame+" wheel="+lastWheel+" gate="+wheelGate+" beforeDrive="+before+" "+QaCameraState());
     }
    }catch(Exception e){Error(e);}
   }
   return result;
  }

  // Read-only evidence for Main's native QA; no injected wheel or success count.
  // Also emitted to carrot-runtime.log with CARROT_QA=1 from the real Drive.
  public static string QaCameraState(){
   if(camera==IntPtr.Zero)return "camera=none";
   var scroll=N.StaticRef(controlsType,"Scroll");
   return "target="+BitConverter.ToSingle(N.ReadField(camera,"_distance",4),0)+
    " current="+BitConverter.ToSingle(N.ReadField(camera,"_currentDistance",4),0)+
    " pitch="+BitConverter.ToSingle(N.ReadField(camera,"_pitch",4),0)+
    " first="+N.Bool(N.Call(camera,"get_FirstPerson"))+" forced="+Flag(camera,"_forcedThird")+
    " down="+Flag(camera,"_downView")+" leaving="+Flag(camera,"_leavingDown")+
    " gameplay="+N.Bool(N.Static(inputGateType,"get_Gameplay"))+" panel="+NativeUi.PanelOpen()+
    " scrollEnabled="+(scroll!=IntPtr.Zero&&N.Bool(N.Call(scroll,"get_enabled")));
  }

  static void SetFirstPerson(IntPtr target,bool first){
   N.Call(target,"set_FirstPerson",A.B(first));
   N.SetField(target,"_hasPivot",new byte[]{0});
   N.Call(target,"SetBodyHidden",A.B(N.Bool(N.Call(target,"get_FirstPerson"))));
  }

  static void ToolDistance(IntPtr tools){
   bool strike=tools!=IntPtr.Zero&&N.Byte(N.Call(tools,"get_Tool"))==4;
   bool third=!N.Bool(N.Call(camera,"get_FirstPerson"))&&!Flag(camera,"_forcedThird")&&
    !Flag(camera,"_downView")&&!Flag(camera,"_leavingDown");
   if(strike&&third){
    if(!strikeDistanceActive){
     previousDistance=BitConverter.ToSingle(N.ReadField(camera,"_distance",4),0);
     if(float.IsNaN(previousDistance)||float.IsInfinity(previousDistance))return;
     strikeDistanceActive=true;
    }
    if(!strikeDistanceApplied){N.SetField(camera,"_distance",BitConverter.GetBytes(StrikeDistance));strikeDistanceApplied=true;}
   }else if(strikeDistanceActive){
    N.SetField(camera,"_distance",BitConverter.GetBytes(previousDistance));
    strikeDistanceActive=false;strikeDistanceApplied=false;
   }
   // _currentDistance stays native: Drive retains camera obstruction probes,
   // collision retraction and smoothing. No transform or FOV change here.
  }

  static bool strikeDistanceApplied;
  static void Wheel(){
   lastWheel=0;wheelGate="camera";
   if(camera==IntPtr.Zero)return;
   wheelGate="panel";if(NativeUi.PanelOpen())return;
   wheelGate="first person";if(N.Bool(N.Call(camera,"get_FirstPerson")))return;
   wheelGate="forced camera";if(Flag(camera,"_forcedThird")||Flag(camera,"_downView")||Flag(camera,"_leavingDown"))return;
   var ui=N.Static(uiType,"get_Instance");wheelGate="UI unavailable";if(ui==IntPtr.Zero)return;
   wheelGate="modal";if(N.Bool(N.Call(ui,"TopModalOpen")))return;
   wheelGate="gameplay";if(!N.Bool(N.Static(inputGateType,"get_Gameplay")))return;
   var mouse=N.Static(N.Class("Unity.InputSystem.dll","UnityEngine.InputSystem","Mouse"),"get_current");wheelGate="mouse unavailable";if(mouse==IntPtr.Zero)return;
   var scroll=N.Call(mouse,"get_scroll");var delta=N.CopyUnboxed(N.Call(scroll,"ReadValue"),8);float amount=lastWheel=BitConverter.ToSingle(delta,4);wheelGate="raw";if(Math.Abs(amount)<.01f||float.IsNaN(amount)||float.IsInfinity(amount))return;
   float before=BitConverter.ToSingle(N.ReadField(camera,"_distance",4),0),after=CameraZoomRules.Distance(before,amount),pitch=BitConverter.ToSingle(N.ReadField(camera,"_pitch",4),0);
   N.SetField(camera,"_distance",BitConverter.GetBytes(after));N.SetField(camera,"_pitch",BitConverter.GetBytes(CameraZoomRules.Pitch(pitch,before,after)));
  }

  public static void Tick(IntPtr player){
   if(!installed)return;
   // An input pulse can be observed by several callers in the same Unity frame.
   // Clearing the player is immediate, even on a repeated call in that frame.
   if(player==IntPtr.Zero){camera=localMotor=IntPtr.Zero;strikeDistanceActive=strikeDistanceApplied=false;}
   int frame=N.Int(N.Static(timeType,"get_frameCount"));
   if(frame==lastFrame)return;
   lastFrame=frame;
   NativeFart.Tick(player);
   SuppressActions();
   var keyboard=N.Static(keyboardType,"get_current");
   bool down=false,pulse=false;
   if(keyboard!=IntPtr.Zero){
    var q=N.Call(keyboard,"get_qKey");
    down=N.Bool(N.Call(q,"get_isPressed"));pulse=N.Bool(N.Call(q,"get_wasPressedThisFrame"));
   }
   // Sample both edges: a short press/release may have a pulse with down=false.
   // A lingering pulse must not become another press after down clears, and a
   // late pulse while held must not duplicate the earlier down edge.
   bool press=!qHeld&&(down||(pulse&&!qPulse));
   qHeld=down;qPulse=pulse; // Track blocked typing too; never replay it on close.
   if(player==IntPtr.Zero)return;
   var nextCamera=N.Call(player,"get_Camera");
   if(nextCamera==IntPtr.Zero){camera=localMotor=IntPtr.Zero;strikeDistanceActive=false;return;}
   if(nextCamera!=camera){SetFirstPerson(nextCamera,false);camera=nextCamera;strikeDistanceActive=strikeDistanceApplied=false;}
   localMotor=N.RefField(camera,"_motor");
   ToolDistance(N.Call(player,"get_Tools"));
   // Native Scroll also cycles tools and only zooms behind a modifier. Raw
   // wheel now owns TPS distance; native Drive still owns obstruction/smoothing.
   if(!N.Bool(N.Call(camera,"get_FirstPerson")))Disable("Scroll");
   else {var scrollAction=N.StaticRef(controlsType,"Scroll");if(scrollAction!=IntPtr.Zero&&!N.Bool(N.Call(scrollAction,"get_enabled")))N.Call(scrollAction,"Enable");}
   float fov=BitConverter.ToSingle(N.CopyUnboxed(N.Static(settingsType,"get_Fov"),4),0);
   if(fov!=MaximumFov)N.Static(settingsType,"set_Fov",A.F(MaximumFov));
   if(!press||NativeUi.PanelOpen())return;
   var ui=N.Static(uiType,"get_Instance");
   // TopModalOpen is the same native query used by NativeUi's clearPlay path:
   // terminal/E upgrades and text entry cannot switch the camera underneath UI.
   if(ui==IntPtr.Zero||N.Bool(N.Call(ui,"TopModalOpen"))||
      !N.Bool(N.Static(inputGateType,"get_Gameplay")))return;
   if(Flag(camera,"_forcedThird")||Flag(camera,"_downView")||Flag(camera,"_leavingDown"))return;
   SetFirstPerson(camera,!N.Bool(N.Call(camera,"get_FirstPerson")));
   ToolDistance(N.Call(player,"get_Tools"));
  }
 }
}
