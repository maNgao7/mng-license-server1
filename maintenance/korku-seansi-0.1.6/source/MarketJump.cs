using UnityEngine;
using UnityEngine.InputSystem;
using Fusion;
using LastCall.Player;
using LastCall.Shift;
using LastCall.Core;
using LastCall.Noise;
using LastCall.Audio;
namespace TikMnG.Market {
 internal sealed class MarketJump : MonoBehaviour {
  internal const float Impulse=6.3f;
  internal int Count,Landings;
  internal float PeakRise;
  internal bool InFlight,AdjustingMove;
  readonly MarketMotionState motion=new MarketMotionState();
  PlayerMotor owner;PlayerHealth health;PlayerInputReader reader;PlayerView view;
  NetworkCharacterController controller;CharacterController capsule;
  NetworkCharacterController sprintController;float nativeMaxSpeed;
  Vector3 origin,burstDirection;
  internal int Bursts;internal float BurstTravelled;
  internal bool Request(){
   var player=MarketPlugin.LocalPlayer();
   if(!Bind(player)||!Allowed(player))return false;
   return motion.Press(Time.unscaledTimeAsDouble,controller.Grounded);
  }
  internal static bool ValidLocal(PlayerMotor player){
   if(player==null||player.Object==null||!player.Object.IsValid||!player.HasInputAuthority||!player.HasStateAuthority)return false;
   return player.Runner!=null&&player.Runner.IsRunning;
  }
  internal static bool InputBlocked(){
   var plugin=MarketPlugin.Instance;
   return !Application.isFocused||Time.timeScale<=0||Cursor.lockState!=CursorLockMode.Locked||MarketPlugin.EntranceActive||MarketPlugin.PanelOpen||GameMenuState.IsOpen||GameMenuState.BreakMenu||
    (plugin!=null&&((plugin.Health!=null&&plugin.Health.Catching)||(plugin.Survival!=null&&plugin.Survival.DeathActive)));
  }
  bool Allowed(PlayerMotor player){
   if(!ValidLocal(player)||InputBlocked()||health==null||health.IsDead||player.IsStunned||view!=null&&(view.InCaughtSequence||view.InShotSequence))return false;
   var director=MarketPlugin.Director();
   return director!=null&&(director.Phase==MatchPhase.Lobby||director.Phase==MatchPhase.ShiftActive);
  }
  bool Bind(PlayerMotor player){
   if(!ValidLocal(player))return false;
   if(owner!=player){
    ResetRound();owner=player;controller=player.GetComponent<NetworkCharacterController>();capsule=player.GetComponent<CharacterController>();
    health=player.GetComponent<PlayerHealth>();reader=player.GetComponent<PlayerInputReader>();view=player.GetComponent<PlayerView>();
   }
   return controller!=null&&capsule!=null&&capsule.enabled&&capsule.gameObject.activeInHierarchy;
  }
  void Update(){
   // Also recovers temporary speed if native Move threw before its postfix.
   if(!AdjustingMove)EndMove();
   if(InputBlocked()||owner!=null&&!Allowed(owner)){ResetRound();return;}
   if(Keyboard.current!=null&&Keyboard.current.spaceKey.wasPressedThisFrame)Request();
  }
  internal void BeforeMove(PlayerMotor player){
   if(!ValidLocal(player))return;
   EndMove();
   if(!Bind(player)||!Allowed(player)){ResetRound();return;}
   // This private mode is a state-authoritative forward simulation only.
   if(!player.Runner.IsForward)return;
   AdjustingMove=true;
   if(player.CurrentGait==Gait.Sprint){sprintController=controller;nativeMaxSpeed=controller.maxSpeed;controller.maxSpeed=MarketMotionState.Speed(nativeMaxSpeed,true);}
   if(motion.TakeJump(Time.unscaledTimeAsDouble,controller.Grounded)){
    origin=player.transform.position;PeakRise=0;BurstTravelled=0;InFlight=true;Count++;
    controller.Jump(false,(float?)Impulse);
   }
  }
  internal void AfterMove(PlayerMotor player){
   try{
    if(!AdjustingMove||player!=owner)return;
    if(!Allowed(player)){ResetRound();return;}
    if(!InFlight)return;
    if(motion.ObserveGround(controller.Grounded)){
     InFlight=false;Landings++;NoiseSystem.Emit(player.transform.position+Vector3.up*.2f,0,player.gameObject,SoundId.FootstepSprint);return;
    }
    if(motion.TakeBurst(Time.unscaledTimeAsDouble)){
     float x,y,z;
     burstDirection=reader!=null&&MarketMotionState.LookDirection(reader.Pitch,reader.Yaw,out x,out y,out z)?new Vector3(x,y,z):player.transform.forward;
     burstDirection.Normalize();Bursts++;BurstTravelled=0;
    }
    float distance=motion.Step(player.Runner.DeltaTime,Time.unscaledTimeAsDouble);
    if(distance>0){
     Vector3 before=player.transform.position;
     // Same native capsule as Fusion.Move: one additional bounded sweep per
     // tick, never a teleport/transform write, no injected persistent velocity.
     var flags=capsule.Move(burstDirection*distance);
     BurstTravelled+=Vector3.Distance(before,player.transform.position);
     controller.Grounded=capsule.isGrounded;
     if((flags&CollisionFlags.Above)!=0&&controller.Velocity.y>0){var velocity=controller.Velocity;velocity.y=0;controller.Velocity=velocity;}
     if(flags!=CollisionFlags.None)motion.StopBurst();
    }
    PeakRise=Mathf.Max(PeakRise,player.transform.position.y-origin.y);
   }finally{EndMove();}
  }
  // Parent's Move finalizer should call this, including exception paths.
  internal void EndMove(){
   // Do not overwrite another native/patch write after this scope ended.
   if(sprintController!=null&&Mathf.Approximately(sprintController.maxSpeed,MarketMotionState.Speed(nativeMaxSpeed,true)))sprintController.maxSpeed=nativeMaxSpeed;
   sprintController=null;AdjustingMove=false;
  }
  internal void ResetRound(){EndMove();motion.Reset();InFlight=false;MarketCameraZoom.ResetRound();}
  void OnDisable(){ResetRound();}
 }
}
