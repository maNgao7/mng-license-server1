using System.Reflection;
using HarmonyLib;
using UnityEngine;
using UnityEngine.InputSystem;
using LastCall.Player;
using LastCall.Shift;
namespace TikMnG.Market {
 // Parent: call AfterRender from the existing PlayerView.Render postfix.
 // Native Render supplies the user's FOV (and native sprint feel) first. Never
 // write GameSettings/PlayerPrefs or patch the native settings getter.
 internal static class MarketCameraZoom {
  static readonly FieldInfo CameraField=AccessTools.Field(typeof(PlayerView),"firstPersonCamera");
  static readonly MarketZoomState state=new MarketZoomState();
  static PlayerView owner;static PlayerMotor motor;static PlayerHealth health;static Camera camera;
  static double qaUntil;static bool qaHeld;static float qaWheel;static int zoomFrames;
  static float lastRawWheel,lastWheel;static int wheelSamples;
  internal static void QaInput(bool held,float wheel,float seconds=1.2f){if(System.Environment.GetEnvironmentVariable("MARKET_QA")!="1")throw new System.InvalidOperationException();qaHeld=held;qaWheel=wheel;qaUntil=Time.unscaledTimeAsDouble+Mathf.Clamp(seconds>0?seconds:1.2f,.05f,10f);}
  // Read-only integration API for main-owned camera HUD/night vision/foley.
  internal static Camera CurrentCamera {get{return ValidView(owner)?camera:null;}}
  internal static bool Active {get{return state.Active&&CurrentCamera!=null;}}
  internal static float Fov {get{return CurrentCamera==null?0:camera.fieldOfView;}}
  internal static float OriginalFov {get{return state.Original;}}
  internal static float ZoomFactor {get{return Active?state.ZoomFactor:1f;}}
  static bool ValidView(PlayerView view){return view!=null&&view.isActiveAndEnabled&&view.Object!=null&&view.Object.IsValid&&view.HasInputAuthority&&view.HasStateAuthority&&view.Runner!=null&&view.Runner.IsRunning;}
  static void ReleaseFov(){float nativeFov;bool restore=state.ReleaseFov(camera==null?float.NaN:camera.fieldOfView,out nativeFov);if(restore&&camera!=null)camera.fieldOfView=nativeFov;}
  internal static void AfterRender(PlayerView view){
   // Remote callbacks cannot clear the local owner's zoom.
   if(!ValidView(view)){if(view==owner)ResetRound();return;}
   var next=CameraField==null?null:CameraField.GetValue(view) as Camera;
   if(owner!=view||camera!=next){
    ResetRound();owner=view;motor=view.GetComponent<PlayerMotor>();health=view.GetComponent<PlayerHealth>();camera=next;
   }
   if(camera==null){ResetRound();return;}
   var director=MarketPlugin.Director();var mouse=Mouse.current;var keyboard=Keyboard.current;
   bool allowed=MarketJump.ValidLocal(motor)&&!MarketJump.InputBlocked()&&health!=null&&!health.IsDead&&!motor.IsStunned&&
    !view.InCaughtSequence&&!view.InShotSequence&&!MarketPlugin.CampaignFinished&&!MarketJumpscare.Active&&!MarketRearView.Active&&
    (keyboard==null||!keyboard.qKey.isPressed)&&director!=null&&(director.Phase==MatchPhase.Lobby||director.Phase==MatchPhase.ShiftActive)&&camera.enabled&&camera.gameObject.activeInHierarchy;
   float raw=mouse==null?0:mouse.scroll.ReadValue().y;
   float wheel=MarketZoomState.NormalizeWheel(raw);
   if(raw!=0){lastRawWheel=raw;lastWheel=wheel;wheelSamples++;}
   bool held=mouse!=null&&mouse.rightButton.isPressed;
   if(System.Environment.GetEnvironmentVariable("MARKET_QA")=="1"&&Time.unscaledTimeAsDouble<qaUntil){held=qaHeld;wheel=qaWheel;qaWheel=0;}
   state.Observe(allowed,held,wheel,camera.fieldOfView,Time.frameCount,Time.unscaledDeltaTime);
   if(!state.Active){ReleaseFov();return;}
   camera.fieldOfView=state.Fov;state.RecordApplied();zoomFrames++;
  }
  internal static object Diagnostics {get{return new{active=Active,fov=Fov,zoomFov=state.Fov,targetFov=state.TargetFov,originalFov=OriginalFov,zoomFactor=ZoomFactor,minFov=MarketZoomState.MinFov,maxFov=MarketZoomState.MaxFov,wheelFactor=MarketZoomState.WheelFactor,smoothSeconds=MarketZoomState.SmoothSeconds,lastRawWheel=lastRawWheel,lastWheel=lastWheel,wheelSamples=wheelSamples,zoomFrames=zoomFrames};}}
  internal static void ResetRound(){
   // Catch resets run before its camera is captured. Restore only our own FOV;
   // a native caught/settings write that already happened remains authoritative.
   ReleaseFov();state.Reset();
  }
 }
}
