using System;
using System.Diagnostics;
using N=TikMnG.Carrot.NativeRuntime;
using A=TikMnG.Carrot.NativeRuntime.Arg;
using U=TikMnG.Carrot.NativeUi;
namespace TikMnG.Carrot {
 public static class RoundFinish {
  static readonly RoundCountdown round=new RoundCountdown();static readonly Stopwatch clock=Stopwatch.StartNew();
  static long currentWorld;static int observedRefills;static double winUntil;
  static RoundFinish(){Countdown=-1;State="waiting";}
  public static int Countdown {get;private set;}
  public static long Wins {get{return RoundProgress.Wins;}}
  public static bool WinVisible {get{return clock.Elapsed.TotalSeconds<winUntil;}}
  public static string State {get;private set;}
  // Called after inbox/commands/work, even when the HUD is hidden. Drawing never
  // advances the simulation or replays a completed round.
  public static void Advance(IntPtr field,bool ready,int remaining,bool pendingPlant,double now){
   long current=field.ToInt64();
   if(current!=currentWorld){
    currentWorld=current;round.Reset();Countdown=-1;winUntil=0;observedRefills=WorldSetup.CompletedRefills;
    if(current!=0){
     var save=N.Class("CarrotPlanet.dll","CarrotPlanet.Net","SaveSystem");
     int slot=N.Int(N.Static(save,"get_Active"));
     RoundProgress.Bind(N.ReadText(N.Static(save,"SlotFolder",A.I(slot))));
    }
   }
   if(current==0){State="waiting";Countdown=-1;return;}
   if(WorldSetup.Refilling){Countdown=-1;State=string.IsNullOrEmpty(WorldSetup.Failure)?"refilling":"failed";return;}
   if(observedRefills!=WorldSetup.CompletedRefills){observedRefills=WorldSetup.CompletedRefills;RoundProgress.CompleteRefill();round.Reset();}
   if(!string.IsNullOrEmpty(WorldSetup.Failure)){Countdown=-1;State="failed";return;}
   if(!string.IsNullOrEmpty(RoundProgress.Error)){Countdown=-1;State="failed";return;}
   if(RoundProgress.RefillPending&&ready){
    if(remaining==WorldSetup.StartingCarrots){RoundProgress.CompleteRefill();round.Reset();}
    else if(remaining==0){StartRefill(field,now);return;}
    else {Countdown=-1;State="blocked";return;}
   }
   Countdown=round.Read(current,ready,remaining,now,pendingPlant);
   State=Countdown>=0?"countdown":"waiting";
   if(Countdown!=0)return;
   // Persist accepted work/receipts before changing the field. A failed journal
   // publication vetoes reset; no gift queue or receipt set is detached.
   GameCheckpoint.Changed(true);
   if(GameCheckpoint.Blocked||GameCheckpoint.PendingClose||GameCheckpoint.CloseCommitted){State="blocked";return;}
   RoundProgress.BeginWin();
   StartRefill(field,now);
  }
  static void StartRefill(IntPtr field,double now){
   NativeFart.Reset();NativePrison.Reset();
   NativeRoundReset.Apply();
   NativeToolProgression.Reset();
   if(WorldSetup.BeginRoundRefill(field)){winUntil=now+2.5;State="refilling";Countdown=-1;round.Reset();}
  }
  public static void Build(IntPtr root){RoundPresentation.Build(root);}
  public static void Reattach(IntPtr root){RoundPresentation.Reattach(root);}
  public static void Tick(bool visible,float width,float height){RoundPresentation.Tick(visible,width,height,Countdown,WinVisible?"win":State,Wins,RoundSettings.TargetWins,WorldSetup.Refilling);}
  public static void Advance(IntPtr field,bool ready,int remaining,bool pendingPlant){Advance(field,ready,remaining,pendingPlant,clock.Elapsed.TotalSeconds);}
 }
}
