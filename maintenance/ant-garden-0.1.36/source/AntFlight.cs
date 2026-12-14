using System;
using System.Runtime.InteropServices;
using N=TikMnG.Ant.NativeRuntime;
using A=TikMnG.Ant.NativeRuntime.Arg;

namespace TikMnG.Ant {
 // Native AntStateMachine owns Fly entry/exit, AntWings owns visuals and ceiling,
 // and AntMotor.Step owns collision, height limit, void recovery and movement.
 // Cpp2IL recovered AntController.Update: Tick -> MotionTick -> Step.
 public static class AntFlight {
  const int WingsAbility=16, FlyState=5;
  public const float FlyHeight=480f;
  const float DoubleTapSeconds=.35f, TakeoffSeconds=.4f, BoostMultiplier=AntMovement.SprintMultiplier;
  const float VerticalSpeed=8f,VerticalAcceleration=12f;
  static IntPtr player,input,machine,motor,wings,stamina,energy,stats,keyboardType;
  static bool installed,latched,spaceWasDown,shiftWasDown,ascend,descend,boost,waitForRelease,nativeFlying,boostMotion;
  static float lastSpaceTap=-1,lastShiftTap=-1,takeoffUntil=-1;
  static int errors;
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
  delegate void TickFn(IntPtr self,float dt,IntPtr method);
  static TickFn stateHook,stateOriginal,motionHook,motionOriginal;
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
  delegate void MoveFn(IntPtr self,V3 direction,float speed,float acceleration,float deltaTime,IntPtr method);
  static MoveFn moveHook,moveOriginal;
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]delegate void ControlFn(IntPtr self,byte enabled,IntPtr method);
  static ControlFn controlHook,controlOriginal;
  public static bool Boosting {get{return nativeFlying&&boost;}}
  public static bool Active {get{return nativeFlying;}}
  static IntPtr Class(string area,string name){return N.Class("Assembly-CSharp.dll","SfANT.Gameplay."+area,name);}
  static void Error(Exception e){if(errors++<8)N.Log("Ant flight: "+e.Message);}
  static bool Key(IntPtr keyboard,string name){
   if(keyboard==IntPtr.Zero)return false;
   var key=N.Call(keyboard,name);
   return key!=IntPtr.Zero&&N.Bool(N.Call(key,"get_isPressed"));
  }
  static bool Control(){
   return AntGame.Enabled&&!AntMenu.IsOpen&&AntGame.PrisonSeconds<=0&&
    N.Bool(N.Static(U.Core("Application"),"get_isFocused"))&&
    N.Bool(N.Call(player,"get_ControlEnabled"))&&!N.Bool(N.Call(input,"get_Blocked"))&&
    !N.Bool(N.Call(motor,"get_Frozen"));
  }
  static void ResetGesture(){
   latched=ascend=descend=boost=nativeFlying=boostMotion=false;
   lastSpaceTap=lastShiftTap=takeoffUntil=-1;spaceWasDown=shiftWasDown=false;waitForRelease=true;
  }
  static void SetFlyHeld(bool value){
   // Native TakeOffRequested/GetNextState read the backing field directly.
   N.Call(input,"set_FlyHeld",A.B(value));
  }
  static void SuspendInput(){
   nativeFlying=N.Int(N.Call(machine,"get_CurrentId"))==FlyState;
   if(!AntFlightRules.KeepHover(latched,nativeFlying,AntGame.Enabled,AntShell.HasStarted,AntGame.PrisonSeconds)){ResetGesture();SetFlyHeld(false);return;}
   ascend=descend=boost=boostMotion=false;spaceWasDown=shiftWasDown=false;waitForRelease=true;
   lastSpaceTap=lastShiftTap=takeoffUntil=-1;SetFlyHeld(true);
  }
  static void Refill(){
   if(stamina!=IntPtr.Zero)N.Call(stamina,"Refill");
   if(energy!=IntPtr.Zero)N.Call(energy,"Refill");
  }
  static void BeforeState(){
   Refill(); // Before native CanStart/HasEnergy, not only after the frame.
   if(!Control()){SuspendInput();return;}
   var keyboard=N.Static(keyboardType,"get_current");
   bool space=Key(keyboard,"get_spaceKey");
   bool shift=Key(keyboard,"get_leftShiftKey")||Key(keyboard,"get_rightShiftKey");
   bool ctrl=Key(keyboard,"get_leftCtrlKey")||Key(keyboard,"get_rightCtrlKey");
   float now=U.Time;
   if(waitForRelease){if(!space&&!shift)waitForRelease=false;}
   else{
    bool doubleSpace=DoubleTap(space,spaceWasDown,now,ref lastSpaceTap);
    bool doubleShift=DoubleTap(shift,shiftWasDown,now,ref lastShiftTap);
    if(doubleSpace||doubleShift){
     latched=!latched;lastSpaceTap=lastShiftTap=-1;
     // Immediate native takeoff even when Shift, not Space, toggled flight.
     takeoffUntil=latched?now+TakeoffSeconds:-1;
     N.Log(latched?"ANT_FLIGHT_ON":"ANT_FLIGHT_OFF");
    }
   }
   spaceWasDown=space;shiftWasDown=shift;
   ascend=latched&&!ctrl&&(space||now<takeoffUntil);descend=latched&&ctrl;boost=latched&&shift;
   nativeFlying=N.Int(N.Call(machine,"get_CurrentId"))==FlyState;
   // After landing, a single Shift is ordinary sprint; Space can lift again.
   SetFlyHeld(latched&&(nativeFlying||ascend));
  }
  static bool DoubleTap(bool down,bool previous,float now,ref float last){
   if(!down||previous)return false;
   bool twice=last>=0&&now>=last&&now-last<=DoubleTapSeconds;
   last=twice?-1:now;
   return twice;
  }
  public static void Install(){
   if(installed)return;
   var state=Class("Player.States","AntStateMachine");
   var fly=Class("Player.States","AntFlyState");
   var reader=Class("Player","AntInputReader");
   var nativeMotor=Class("Player","AntMotor");
   var stateAddress=Marshal.ReadIntPtr(N.Exact(state,"Tick","System.Single"));
   var motionAddress=Marshal.ReadIntPtr(N.Exact(fly,"MotionTick","System.Single"));
   N.Exact(reader,"set_FlyHeld","System.Boolean");
   N.Exact(nativeMotor,"Lift","System.Single","System.Single","System.Single");
   keyboardType=N.Class("Unity.InputSystem.dll","UnityEngine.InputSystem","Keyboard");
   N.Exact(keyboardType,"get_spaceKey");N.Exact(keyboardType,"get_leftShiftKey");
   N.Exact(keyboardType,"get_rightShiftKey");N.Exact(keyboardType,"get_leftCtrlKey");N.Exact(keyboardType,"get_rightCtrlKey");
   var moveAddress=Marshal.ReadIntPtr(N.Exact(nativeMotor,"Move","UnityEngine.Vector3","System.Single","System.Single","System.Single"));
   var controlAddress=Marshal.ReadIntPtr(N.Exact(Class("Player","AntController"),"SetControlEnabled","System.Boolean"));
   controlHook=delegate(IntPtr self,byte enabled,IntPtr method){
    bool resume=false;
    try{resume=self==player&&machine!=IntPtr.Zero&&AntFlightRules.KeepHover(latched,N.Int(N.Call(machine,"get_CurrentId"))==FlyState,AntGame.Enabled,AntShell.HasStarted,AntGame.PrisonSeconds);}catch(Exception e){Error(e);}
    controlOriginal(self,enabled,method);
    // Native SetControlEnabled(true) unconditionally switches to Idle. Restore
    // an existing latched flight after that transition, without teleporting.
    if(enabled!=0&&resume)try{SetFlyHeld(true);if(N.Int(N.Call(machine,"get_CurrentId"))!=FlyState)N.Call(machine,"ChangeState",A.I(FlyState));nativeFlying=true;}catch(Exception e){Error(e);}
   };
   stateHook=delegate(IntPtr self,float dt,IntPtr method){
    if(installed&&self==machine&&player!=IntPtr.Zero&&input!=IntPtr.Zero&&motor!=IntPtr.Zero){
     try{BeforeState();}catch(Exception e){
      Error(e);ResetGesture();try{SetFlyHeld(false);}catch(Exception){}
     }
    }
    stateOriginal(self,dt,method);
    if(installed&&self==machine)try{nativeFlying=N.Int(N.Call(machine,"get_CurrentId"))==FlyState;}catch(Exception e){Error(e);}
   };
   motionHook=delegate(IntPtr self,float dt,IntPtr method){
    bool ownedBoost=false;
    try{ownedBoost=installed&&boost&&player!=IntPtr.Zero&&N.Call(machine,"get_Current")==self&&Control();}catch(Exception e){Error(e);}
    // Boost the final planar command, after native vacuum modifiers.
    boostMotion=ownedBoost;try{motionOriginal(self,dt,method);}finally{boostMotion=false;}
    // Native ascent/LiftAt applies the configured, raised ceiling.
    // For hover/descent, counter the stock upward lift through its motor API
    // BEFORE native Step. No Transform writes or replacement movement.
    if(!installed||!latched||ascend||player==IntPtr.Zero||dt<=0||float.IsNaN(dt)||float.IsInfinity(dt))return;
    try{
     if(N.Call(machine,"get_Current")!=self||wings==IntPtr.Zero||AntGame.PrisonSeconds>0||N.Bool(N.Call(motor,"get_Frozen")))return;
     float speed=BitConverter.ToSingle(N.ReadField(wings,"liftSpeed",4),0);
     float acceleration=N.Float(N.Call(wings,"get_LiftAcceleration"));
     if(speed<=0||acceleration<=0||float.IsNaN(speed)||float.IsInfinity(speed)||
        float.IsNaN(acceleration)||float.IsInfinity(acceleration))return;
     // Counter the native upward contribution, then ease toward hover/descent.
     // Keep the correction at 2x rather than the previous abrupt 4x braking.
     N.Call(motor,"Lift",A.F(descend?-speed:0f),A.F(acceleration*2f),A.F(dt));
    }catch(Exception e){Error(e);}
   };
   moveHook=delegate(IntPtr self,V3 direction,float speed,float acceleration,float dt,IntPtr method){
    if(boostMotion&&self==motor&&speed>0&&speed<float.MaxValue/BoostMultiplier){
     speed*=BoostMultiplier;acceleration*=BoostMultiplier;
    }
    moveOriginal(self,direction,speed,acceleration,dt,method);
   };
   IntPtr original;
   Doorstop.Entrypoint.Hook(controlAddress,controlHook,out original);
   controlOriginal=(ControlFn)Marshal.GetDelegateForFunctionPointer(original,typeof(ControlFn));
   Doorstop.Entrypoint.Hook(moveAddress,moveHook,out original);
   moveOriginal=(MoveFn)Marshal.GetDelegateForFunctionPointer(original,typeof(MoveFn));
   Doorstop.Entrypoint.Hook(stateAddress,stateHook,out original);
   stateOriginal=(TickFn)Marshal.GetDelegateForFunctionPointer(original,typeof(TickFn));
   Doorstop.Entrypoint.Hook(motionAddress,motionHook,out original);
   motionOriginal=(TickFn)Marshal.GetDelegateForFunctionPointer(original,typeof(TickFn));
   installed=true;
   N.Log("ANT_FLIGHT_READY: native Wings/Fly, double Space/Shift toggle, Space up, Ctrl down, Shift boost");
  }
  public static void Tick(IntPtr ant){
   if(!installed||ant==IntPtr.Zero)return;
   try{
    if(ant!=player||machine==IntPtr.Zero||input==IntPtr.Zero||motor==IntPtr.Zero||wings==IntPtr.Zero)Apply(ant);
    if(input!=IntPtr.Zero&&motor!=IntPtr.Zero&&!Control())SuspendInput();
   }catch(Exception e){Error(e);}
  }
  public static void Apply(IntPtr ant){
   if(!installed||ant==IntPtr.Zero)return;
   if(ant!=player){ResetGesture();player=ant;}
   input=N.Call(ant,"get_Input");machine=N.Call(ant,"get_StateMachine");
   motor=N.Call(ant,"get_Motor");wings=N.Call(ant,"get_Wings");
   stamina=N.Call(ant,"get_Stamina");energy=N.Call(ant,"get_FlightEnergy");stats=N.Call(ant,"get_Stats");
   // Evolution unlock drives the game's real wing model and ability events.
   if(!N.Bool(N.Call(ant,"IsAbilityUnlocked",A.I(WingsAbility))))
    N.Call(ant,"UnlockAbility",A.I(WingsAbility));
   Refill();
   // These serialized native drain rates are per owned instance, not global.
   // Prevent depletion even inside native MotionTick before the next refill.
   if(stamina!=IntPtr.Zero)N.SetField(stamina,"sprintDrainPerSecond",BitConverter.GetBytes(0f));
   if(wings!=IntPtr.Zero)N.SetField(wings,"drainPerSecond",BitConverter.GetBytes(0f));
   // Exact fields from local Cpp2IL; native CeilingAt/LiftAt/Step stay in charge.
   if(motor!=IntPtr.Zero)N.SetField(motor,"maxHeight",BitConverter.GetBytes(FlyHeight));
   if(wings!=IntPtr.Zero){
    foreach(var field in new[]{"minCeilingY","riseWithoutConveyor","tubeClearance"})N.SetField(wings,field,BitConverter.GetBytes(FlyHeight));
    N.SetField(wings,"groundReach",BitConverter.GetBytes(FlyHeight+32f));
    N.SetField(wings,"liftSpeed",BitConverter.GetBytes(VerticalSpeed));
    N.SetField(wings,"liftAcceleration",BitConverter.GetBytes(VerticalAcceleration));
   }
  }
 }
}
