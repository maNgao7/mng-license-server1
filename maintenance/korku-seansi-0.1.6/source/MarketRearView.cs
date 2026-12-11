using System;
#if !MARKET_REAR_VIEW_MODEL
using System.Reflection;
using HarmonyLib;
using UnityEngine;
using UnityEngine.InputSystem;
using LastCall.Player;
using LastCall.Shift;
#endif

namespace TikMnG.Market {
 // Pure input/pose ownership policy. A blocked hold must be released before it
 // can take the camera again. QA is an expiring input override, never a toggle.
 internal sealed class MarketRearViewHold {
  internal bool Active {get;private set;}
  internal bool ReleaseRequired {get;private set;}
  internal double QaUntil {get;private set;}
  bool qaHeld;
  internal void QaInput(bool held,float seconds,double now){
   if(double.IsNaN(now)||double.IsInfinity(now)||float.IsNaN(seconds)||float.IsInfinity(seconds))throw new ArgumentOutOfRangeException("seconds");
   qaHeld=held;QaUntil=now+Math.Min(10,seconds>0?Math.Max(.05,seconds):1.2);
  }
  internal bool QaActive(bool enabled,double now){return enabled&&now<QaUntil;}
  internal bool Held(bool physical,bool enabled,double now){return QaActive(enabled,now)?qaHeld:physical;}
  internal void Observe(bool allowed,bool held){
   if(!held)ReleaseRequired=false;
   if(!allowed){Active=false;ReleaseRequired=held||ReleaseRequired;return;}
   Active=held&&!ReleaseRequired;
  }
  internal void Reset(){Active=false;ReleaseRequired=true;QaUntil=0;qaHeld=false;}
 }

 // Retain complete quaternions, not Euler yaw. Only undo a pose still owned by
 // us. Native caught/shot/spectator writes always win. The generic lease keeps
 // these decisions testable without Unity, Steam, a window, or user data.
 internal sealed class MarketRearViewPose<T> {
  readonly Func<T,T,bool> same;
  internal bool Owned {get;private set;}
  internal T OriginalWorld,OriginalLocal;
  T appliedWorld,appliedLocal;
  internal MarketRearViewPose(Func<T,T,bool> equivalent){same=equivalent;}
  internal void Record(T world,T local,T appliedWorldRotation,T appliedLocalRotation){
   OriginalWorld=world;OriginalLocal=local;appliedWorld=appliedWorldRotation;appliedLocal=appliedLocalRotation;Owned=true;
  }
  internal bool Release(T world,T local,bool sameParent,out T restore,out bool worldSpace){
   restore=default(T);worldSpace=false;if(!Owned)return false;Owned=false;
   // Local restoration follows the current parent look, even if it moved since
   // our render. Also handles SetParent(..., false) without leaving a half turn.
   if(same(local,appliedLocal)){restore=OriginalLocal;return true;}
   // SetParent(..., true) preserves world instead of local rotation.
   if(!sameParent&&same(world,appliedWorld)){restore=OriginalWorld;worldSpace=true;return true;}
   return false;
  }
  internal void Forget(){Owned=false;}
 }

#if !MARKET_REAR_VIEW_MODEL
 // Integration (owned by main):
 // 1. PlayerView.Render prefix: BeforeRender(view). Existing Render postfix:
 //    AFTER MarketCameraZoom.AfterRender(view) call AfterRender(view). The prefix
 //    prevents native OnDeathChanged inside Render from sampling a rear pose.
 //    AfterRender also recovers residue if a caller omitted/repeated the prefix.
 // 2. Call ResetRound on round/disable and BEFORE StartPresentation's rig snapshot
 //    and PlayerView.OnDeathChanged(true), e.g. alongside Jump.ResetRound.
 // 3. Prefix local PlayerInteractor.TryWhistle to return false while Q is reserved
 //    for rear view. It is the native noise/cooldown hook, not PlayerMotor/OnInput.
 // 4. MARKET_QA-only qa_rearview calls QaInput(held, seconds); diagnostics can
 //    include MarketRearView.Diagnostics. No settings/install writes are needed.
 internal static class MarketRearView {
  static readonly FieldInfo CameraField=AccessTools.Field(typeof(PlayerView),"firstPersonCamera");
  static readonly FieldInfo RigField=AccessTools.Field(typeof(PlayerView),"firstPersonRig");
  static readonly FieldInfo PivotField=AccessTools.Field(typeof(PlayerMotor),"cameraPivot");
  static readonly Quaternion HalfTurn=Quaternion.AngleAxis(180f,Vector3.up);
  static readonly MarketRearViewHold hold=new MarketRearViewHold();
  static readonly MarketRearViewPose<Quaternion> pose=new MarketRearViewPose<Quaternion>(SameRotation);
  static PlayerView owner;static PlayerMotor motor;static PlayerHealth health;static PlayerInputReader reader;
  static Camera camera;static Transform parent;
  static int width,height,lastFrame=-1,frames,callbacks,restores,residuals,nativeReplacements,resets;
  static bool held;static Quaternion originalWorld=Quaternion.identity;
  static string reason="idle";
  static bool QA {get{return Environment.GetEnvironmentVariable("MARKET_QA")=="1";}}
  internal static bool Active {get{return hold.Active&&pose.Owned&&camera!=null;}}
  internal static void QaInput(bool held,float seconds){
   if(!QA)throw new InvalidOperationException("MARKET_QA=1 is required.");
   hold.QaInput(held,seconds,Time.unscaledTimeAsDouble);
  }
  static bool SameRotation(Quaternion a,Quaternion b){
   // q and -q describe the same rotation. Component precision is intentionally
   // much tighter than a visible camera angle; never reclaim a near native pose.
   const float e=.000001f;
   return Mathf.Abs(a.x-b.x)<=e&&Mathf.Abs(a.y-b.y)<=e&&Mathf.Abs(a.z-b.z)<=e&&Mathf.Abs(a.w-b.w)<=e||
    Mathf.Abs(a.x+b.x)<=e&&Mathf.Abs(a.y+b.y)<=e&&Mathf.Abs(a.z+b.z)<=e&&Mathf.Abs(a.w+b.w)<=e;
  }
  static bool RestoreOwnedPose(){
   if(camera==null){pose.Forget();return false;}
   var t=camera.transform;Quaternion rotation;bool world;
   bool owned=pose.Owned;
   if(!pose.Release(t.rotation,t.localRotation,t.parent==parent,out rotation,out world)){
    if(owned)nativeReplacements++;return false;
   }
   if(world)t.rotation=rotation;else t.localRotation=rotation;
   restores++;return true;
  }
  static bool ValidView(PlayerView view){
   return view!=null&&view.isActiveAndEnabled&&view.Object!=null&&view.Object.IsValid&&view.HasInputAuthority&&view.HasStateAuthority&&view.Runner!=null&&view.Runner.IsRunning;
  }
  static Camera NativeCamera(PlayerView view){return CameraField==null?null:CameraField.GetValue(view) as Camera;}
  static bool SafeCamera(){
   if(camera==null||motor==null||RigField==null||PivotField==null)return false;
   var rig=RigField.GetValue(owner) as GameObject;var pivot=PivotField.GetValue(motor) as Transform;var t=camera.transform;
   // This build's actual camera is on firstPersonRig, strictly below the look
   // pivot. Fail closed on a changed hierarchy: never rotate the look/motor root.
   return rig!=null&&t==rig.transform&&pivot!=null&&t!=pivot&&t.IsChildOf(pivot)&&t!=owner.transform&&!owner.transform.IsChildOf(t);
  }
  static bool Allowed(){
   if(!ValidView(owner)||!MarketJump.ValidLocal(motor)||health==null||health.IsDead||motor.IsStunned||MarketJump.InputBlocked()||MarketPlugin.CampaignFinished||MarketJumpscare.Active||owner.InCaughtSequence||owner.InShotSequence)return false;
   var director=MarketPlugin.Director();
   return director!=null&&(director.Phase==MatchPhase.Lobby||director.Phase==MatchPhase.ShiftActive)&&camera!=null&&camera.isActiveAndEnabled&&camera.gameObject.activeInHierarchy;
  }
  static bool ReadHeld(){var keyboard=Keyboard.current;return hold.Held(keyboard!=null&&keyboard.qKey.isPressed,QA,Time.unscaledTimeAsDouble);}
  static void Suspend(string why){RestoreOwnedPose();hold.Reset();held=false;reason=why;}
  static void Bind(PlayerView view,Camera next){
   if(!object.ReferenceEquals(owner,null)||pose.Owned)Suspend("camera-owner-change");
   owner=view;camera=next;motor=view.GetComponent<PlayerMotor>();health=view.GetComponent<PlayerHealth>();reader=view.GetComponent<PlayerInputReader>();
   parent=camera==null?null:camera.transform.parent;width=Screen.width;height=Screen.height;
   var lifetime=view.GetComponent<MarketRearViewLifetime>();if(lifetime==null)lifetime=view.gameObject.AddComponent<MarketRearViewLifetime>();lifetime.View=view;
  }
  internal static void BeforeRender(PlayerView view){if(owner==view)RestoreOwnedPose();}
  internal static void AfterRender(PlayerView view){
   // Remote render callbacks must not cancel the real local owner's camera.
   if(!ValidView(view)){if(view==owner)OwnerGone(view);return;}
   callbacks++;
   var next=NativeCamera(view);
   if(owner!=view||camera!=next)Bind(view,next);
   if(camera==null){Suspend("camera-unavailable");return;}
   if(camera.transform.parent!=parent){Suspend("camera-reparented");parent=camera.transform.parent;return;}
   // Native ApplyFeel normally rewrites rig.localRotation every Render. If it
   // did not (early return/duplicate postfix), remove OUR previous local pose
   // before sampling the next base. Never multiply a residual half turn again.
   if(RestoreOwnedPose())residuals++;
   if(Screen.width!=width||Screen.height!=height){width=Screen.width;height=Screen.height;Suspend("resize");return;}
   held=ReadHeld();bool allowed=Allowed()&&SafeCamera();hold.Observe(allowed,held);
   if(!hold.Active){reason=allowed?(held?"release-required":"released"):"input-blocked";return;}
   var t=camera.transform;originalWorld=t.rotation;var originalLocal=t.localRotation;
   // PRE-multiply in world space. Preserve native pitch, roll, bob, position,
   // FOV (including RMB zoom) and the entire input/movement/network pipeline.
   t.rotation=HalfTurn*originalWorld;
   pose.Record(originalWorld,originalLocal,t.rotation,t.localRotation);parent=t.parent;
   if(lastFrame!=Time.frameCount){frames++;lastFrame=Time.frameCount;}reason="held";
  }
  // Lifetime guard also restores if native Render stops (focus loss, inactive
  // owner/camera, despawn). It never applies rear view or drives player input.
  internal static void CheckOwner(PlayerView view){
   if(owner!=view)return;
   if(!ValidView(view)){OwnerGone(view);return;}
   if(camera==null||NativeCamera(view)!=camera){Suspend("camera-owner-change");return;}
   if(camera.transform.parent!=parent){Suspend("camera-reparented");parent=camera.transform.parent;return;}
   if(Screen.width!=width||Screen.height!=height){width=Screen.width;height=Screen.height;Suspend("resize");return;}
   held=ReadHeld();bool allowed=Allowed();hold.Observe(allowed,held);
   if(!hold.Active){RestoreOwnedPose();reason=allowed?(held?"release-required":"released"):"input-blocked";}
  }
  internal static void OwnerGone(PlayerView view){
   if(owner!=view)return;Suspend("owner-disabled");owner=null;camera=null;motor=null;health=null;reader=null;parent=null;
  }
  internal static void LostFocus(PlayerView view){if(owner==view)Suspend("focus-lost");}
  internal static void ResetRound(){Suspend("round-reset");resets++;}
  static string CameraPath(){
   if(camera==null)return "";string path=camera.name;var t=camera.transform.parent;int depth=0;
   while(t!=null&&depth++<32){path=t.name+"/"+path;t=t.parent;}return path;
  }
  internal static object Diagnostics {get{return new{
   active=Active,frames=frames,callbacks=callbacks,originalYaw=originalWorld.eulerAngles.y,currentYaw=camera==null?0:camera.transform.eulerAngles.y,
   originalRotation=new[]{originalWorld.x,originalWorld.y,originalWorld.z,originalWorld.w},
   currentRotation=camera==null?null:new[]{camera.transform.rotation.x,camera.transform.rotation.y,camera.transform.rotation.z,camera.transform.rotation.w},
   playerYaw=motor==null?0:motor.transform.eulerAngles.y,readerYaw=reader==null?0:reader.Yaw,
   cameraId=camera==null?"":camera.GetEntityId().ToString(),viewId=owner==null?"":owner.GetEntityId().ToString(),
   held=held,releaseRequired=hold.ReleaseRequired,qaActive=hold.QaActive(QA,Time.unscaledTimeAsDouble),
   restores=restores,residualRecoveries=residuals,nativeReplacements=nativeReplacements,resets=resets,width=width,height=height,reason=reason,
   cameraPath=CameraPath(),transformPath="PlayerMotor.cameraPivot / PlayerView.firstPersonRig / firstPersonCamera (camera on rig)"
  };}}
 }
 internal sealed class MarketRearViewLifetime:MonoBehaviour {
  internal PlayerView View;
  void Update(){MarketRearView.CheckOwner(View);}
  void OnApplicationFocus(bool focused){if(!focused)MarketRearView.LostFocus(View);}
  void OnDisable(){MarketRearView.OwnerGone(View);}
  void OnDestroy(){MarketRearView.OwnerGone(View);}
 }
#endif
}
