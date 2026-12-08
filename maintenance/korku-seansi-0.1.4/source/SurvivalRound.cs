using System;
namespace TikMnG.Market {
 // Independent of Unity simulation clocks: stock shopping time cannot finish
 // this round, and opening a menu does not stop the survival deadline.
 public sealed class SurvivalRound {
  public const double Duration=600;
  public string Id {get;private set;}
  public string Phase {get;private set;}
  public double Limit {get;private set;}
  public double Remaining {get;private set;}
  public SurvivalRound(){Reset();}
  static void ValidateDuration(double duration){
   if(double.IsNaN(duration)||double.IsInfinity(duration)||duration<1||duration>86400)throw new ArgumentOutOfRangeException("duration");
  }
  public void Reset(double duration=600){ValidateDuration(duration);Id="";Phase="idle";Limit=duration;Remaining=duration;}
  public void Begin(string id,double duration=600){
   if(string.IsNullOrEmpty(id))throw new ArgumentException("Round id required");
   ValidateDuration(duration);Id=id;Phase="surviving";Limit=duration;Remaining=duration;
  }
  public void SetDuration(double duration){
   ValidateDuration(duration);Limit=duration;Remaining=duration;
   // Editing a live deadline closes the exit, but never revives a failed run
   // or reopens an already awarded round under the same identity.
   if(Phase=="exit_open")Phase="surviving";
  }
  public void Advance(double seconds,bool dead){
   if(double.IsNaN(seconds)||double.IsInfinity(seconds)||seconds<0)throw new ArgumentOutOfRangeException("seconds");
   if(Phase!="surviving"&&Phase!="exit_open")return;
   if(dead){Phase="failed";return;}
   if(Phase=="surviving"){Remaining=Math.Max(0,Remaining-seconds);if(Remaining==0)Phase="exit_open";}
  }
  public bool CompleteExit(bool alive,bool crossedDoor){
   if(Phase!="exit_open"||!alive||!crossedDoor)return false;
   Phase="won";return true;
  }
  // Door plane crossing requires the actual opening, correct direction and
  // floor. Merely being near the exit (or already outside at 00:00) cannot win.
  public static bool CrossedExit(double before,double after,double lateral,double height,double width,double doorHeight){
   return before<=0&&after>0&&Math.Abs(lateral)<=width*.5&&height>=-.35&&height<=doorHeight;
  }
 }
 // Monotonic, one-shot failure sequence. Native health owns death/revival;
 // this policy only decides when presentation may request the native new run.
 public sealed class SurvivalFailure {
  public const double CatchSeconds=5.5,FadeSeconds=.65,HoldSeconds=10,RevealSeconds=.8;
  public bool Active {get;private set;}
  public bool RestartRequested {get;private set;}
  public bool Revealing {get;private set;}
  public string RoundId {get;private set;}
  double began,revealAt;
  public bool Begin(string roundId,double now,bool caughtAlreadyPlayed=false){
   Validate(now);if(Active||string.IsNullOrEmpty(roundId)||RoundId==roundId)return false;
   RoundId=roundId;began=now-(caughtAlreadyPlayed?CatchSeconds:0);Active=true;RestartRequested=false;Revealing=false;return true;
  }
  static void Validate(double now){if(double.IsNaN(now)||double.IsInfinity(now)||now<0)throw new ArgumentOutOfRangeException("now");}
  public double BlackAlpha(double now){Validate(now);if(!Active)return 0;return Revealing?Math.Max(0,1-(now-revealAt)/RevealSeconds):Math.Max(0,Math.Min(1,(now-began-CatchSeconds)/FadeSeconds));}
  public bool ShowTitle(double now){return Active&&!Revealing&&BlackAlpha(now)>=1;}
  public int Countdown(double now){
   Validate(now);if(!ShowTitle(now))return 0;
   double left=HoldSeconds-Math.Max(0,now-began-CatchSeconds-FadeSeconds);
   return (int)Math.Max(0,Math.Min(HoldSeconds,Math.Ceiling(left-1e-9)));
  }
  public double HoldElapsed(double now){Validate(now);return Math.Max(0,Math.Min(HoldSeconds,now-began-CatchSeconds-FadeSeconds));}
  public bool TryRequestRestart(double now,bool nativeRunOver,bool inCaughtSequence){
   Validate(now);if(!Active||RestartRequested||!nativeRunOver||inCaughtSequence||now-began<CatchSeconds+FadeSeconds+HoldSeconds)return false;
   RestartRequested=true;return true;
  }
  public void Reveal(double now){Validate(now);if(Active&&!Revealing){Revealing=true;revealAt=now;}}
  public bool Finish(double now){Validate(now);if(!Revealing||now-revealAt<RevealSeconds)return false;Active=false;Revealing=false;return true;}
 }
}
