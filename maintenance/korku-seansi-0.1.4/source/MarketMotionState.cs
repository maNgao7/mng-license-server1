using System;
namespace TikMnG.Market {
 // Input and distance budgets only; the adapter retains native physics authority.
 internal sealed class MarketMotionState {
  internal const float SprintMultiplier=1.344f,BurstMetres=2f,BurstSeconds=.18f;
  internal const double DoubleTapSeconds=.32,InputBufferSeconds=.18;
  internal bool InFlight,LeftGround,BurstUsed;
  internal float Remaining {get;private set;}
  bool jumpPending,burstPending;double firstPress,jumpUntil,burstUntil,burstEnds;
  internal bool Press(double now,bool grounded){
   if(!Finite(now))return false;
   if((InFlight||jumpPending)&&!BurstUsed&&!burstPending&&now-firstPress>=.04&&now-firstPress<=DoubleTapSeconds){
    burstPending=true;burstUntil=now+InputBufferSeconds;return true;
   }
   if(InFlight||jumpPending||!grounded)return false;
   firstPress=now;jumpUntil=now+InputBufferSeconds;jumpPending=true;return true;
  }
  internal bool TakeJump(double now,bool grounded){
   if(jumpPending&&now>jumpUntil){jumpPending=false;burstPending=false;}
   if(!jumpPending||!grounded||InFlight)return false;
   jumpPending=false;InFlight=true;LeftGround=false;BurstUsed=false;return true;
  }
  internal bool ObserveGround(bool grounded){
   if(!InFlight)return false;
   if(!grounded)LeftGround=true;
   if(!LeftGround||!grounded)return false;
   Reset();return true;
  }
  internal bool TakeBurst(double now){
   if(burstPending&&now>burstUntil)burstPending=false;
   if(!burstPending||!InFlight||!LeftGround||BurstUsed)return false;
   burstPending=false;BurstUsed=true;Remaining=BurstMetres;burstEnds=now+.4;return true;
  }
  internal float Step(float deltaTime,double now){
   if(!Finite(now)||now>burstEnds||!Finite(deltaTime)||deltaTime<=0){StopBurst();return 0;}
   float step=Math.Min(Remaining,BurstMetres/BurstSeconds*Math.Min(deltaTime,.05f));
   Remaining=Math.Max(0,Remaining-step);return step;
  }
  internal void StopBurst(){Remaining=0;burstPending=false;}
  internal void Reset(){InFlight=LeftGround=BurstUsed=jumpPending=burstPending=false;Remaining=0;firstPress=jumpUntil=burstUntil=burstEnds=0;}
  internal static float Speed(float nativeSpeed,bool sprint){return sprint?nativeSpeed*SprintMultiplier:nativeSpeed;}
  // Same pitch sign/order as native PlayerMotor.Render's Euler(Pitch,Yaw,0).
  internal static bool LookDirection(float pitch,float yaw,out float x,out float y,out float z){
   x=y=z=0;if(!Finite(pitch)||!Finite(yaw))return false;
   double p=Math.Max(-90,Math.Min(90,pitch))*Math.PI/180,d=(yaw%360)*Math.PI/180;
   x=(float)(Math.Sin(d)*Math.Cos(p));y=(float)-Math.Sin(p);z=(float)(Math.Cos(d)*Math.Cos(p));return true;
  }
  static bool Finite(double value){return !double.IsNaN(value)&&!double.IsInfinity(value);}
 }
 internal sealed class MarketZoomState {
  // Balanced lens travel. Smooth in logarithmic focal space so each wheel
  // step feels equally strong at wide and close zoom, without abrupt jumps.
  internal const float MinFov=6f,MaxFov=95f,WheelFactor=1.55f,SmoothSeconds=.09f;
  internal bool Active {get;private set;}
  internal float Original {get;private set;}
  internal float Fov {get;private set;}
  internal float TargetFov {get;private set;}
  internal float ZoomFactor {get{return Active?(float)(Math.Tan(Original*Math.PI/360)/Math.Tan(Fov*Math.PI/360)):1f;}}
  bool releaseRequired,ownsFov;int inputFrame=-1;float appliedFov,restoreFov;
  internal void Observe(bool allowed,bool held,float wheel,float nativeFov,int frame,float deltaSeconds=1f/60f){
   // Consume blocked and released frames too. Reset must not replay a wheel
   // delta if another native Render callback occurs in the same Unity frame.
   bool advance=inputFrame!=frame;if(!advance)wheel=0;inputFrame=frame;
   if(!held)releaseRequired=false;
   if(!allowed){Active=false;releaseRequired=held;return;}
   if(!held||releaseRequired){Active=false;return;}
   if(!Finite(nativeFov)||nativeFov<=0||nativeFov>=180){Active=false;releaseRequired=true;return;}
   if(!Active){Original=nativeFov;Fov=Clamp(Original);TargetFov=Clamp(Original*.65f);Active=true;}
   if(Finite(wheel)&&wheel!=0){
    double halfAngle=Math.Tan(TargetFov*Math.PI/360)/Math.Pow(WheelFactor,Math.Max(-4,Math.Min(4,wheel)));
    TargetFov=Clamp((float)(Math.Atan(halfAngle)*360/Math.PI));
   }
   if(advance&&Finite(deltaSeconds)&&deltaSeconds>0){
    double current=Math.Log(Math.Tan(Fov*Math.PI/360)),target=Math.Log(Math.Tan(TargetFov*Math.PI/360));
    double blend=1-Math.Exp(-Math.Min(deltaSeconds,.1f)/SmoothSeconds);
    Fov=Clamp((float)(Math.Atan(Math.Exp(current+(target-current)*blend))*360/Math.PI));
    if(Math.Abs(Fov-TargetFov)<.0001f)Fov=TargetFov;
   }
  }
  float Clamp(float fov){return Math.Max(Math.Min(MinFov,Original),Math.Min(MaxFov,fov));}
  static bool Finite(float value){return !float.IsNaN(value)&&!float.IsInfinity(value);}
  internal static float NormalizeWheel(float raw){
   if(!Finite(raw))return 0;
   // Input System can deliver normalized notches (1) or Windows native units
   // (120). Keep fractional touchpad samples proportional in either regime.
   return Math.Abs(raw)<=4f?raw:raw/120f;
  }
  // The adapter records only actual camera writes. Native caught/settings
  // writes always take precedence when releasing this temporary FOV lease.
  internal void RecordApplied(){if(Active){ownsFov=true;appliedFov=Fov;restoreFov=Original;}}
  internal bool ReleaseFov(float currentFov,out float nativeFov){
   nativeFov=restoreFov;bool restore=ownsFov&&Finite(currentFov)&&Math.Abs(currentFov-appliedFov)<.0001f;
   ownsFov=false;return restore;
  }
  internal void Reset(){Active=false;releaseRequired=true;}
 }
}
