using System;
namespace TikMnG.Market {
 internal static class StartupTests {
  static void Check(bool value,string message){if(!value)throw new Exception(message);}
  static void Main(){
   var policy=new MarketStartPolicy();
   Check(!policy.ShouldStart(false,false),"No store yet");
   Check(!policy.ShouldStart(true,false),"Wait for actual player");
   for(int i=0;i<1000;i++)Check(!policy.ShouldStart(true,true),"Entrance menu must wait for Start even when ready");
   Check(policy.Requests==0,"No automatic start before the button");policy.Admit();
   Check(policy.ShouldStart(true,true),"Start admits the ready offline lobby");
   for(int i=0;i<1000;i++)Check(!policy.ShouldStart(true,true),"Repeated frames cannot restart");
   Check(policy.Requests==1,"One start request");
   Check(!policy.ShouldStart(false,true),"Live round cannot auto restart");
   Check(!policy.ShouldStart(false,false),"Death/results don't auto restart");
   Check(policy.ShouldStart(true,true)&&policy.Requests==2,"Explicit new lobby starts again");
   var clock=new SurvivalClock();clock.Begin();Check(clock.Running&&clock.Elapsed(10)==10,"Every admitted new round starts countdown");
   clock.Toggle();Check(!clock.Running&&clock.Elapsed(10)==0,"P can still pause the admitted round");
   var menuClock=new SurvivalClock();menuClock.Begin(true);Check(menuClock.Running&&menuClock.Elapsed(1)==1,"Start button immediately runs first countdown");
   clock.Toggle();Check(clock.Running&&clock.Elapsed(2.5)==2.5,"P starts only elapsed survival time");
   clock.Toggle();Check(!clock.Running&&clock.Elapsed(300)==0,"P stops without accumulating paused time");
   clock.Toggle();Check(clock.Elapsed(.5)==.5,"P resumes");clock.Begin();Check(clock.Running,"Following rounds continue automatically");
   clock.Toggle();clock.Begin();Check(clock.Running,"Death restart must clear previous paused state and run again");
   bool rejected=false;try{clock.Elapsed(double.NaN);}catch(ArgumentOutOfRangeException){rejected=true;}Check(rejected,"Invalid clock delta rejected");
   var latch=new TimerKeyLatch();
   Check(latch.Press(true,false,false,0),"Input System can lead native polling");
   Check(!latch.Press(false,true,true,.016),"Neighbor-frame native low/high bits cannot toggle again");
   Check(!latch.Press(true,false,true,.032),"Late Input System edge during hold ignored");
   for(int i=1;i<=20;i++)Check(!latch.Press(i%2==0,true,true,.032+i*.05),"Held native P never auto repeats beyond debounce");
   Check(!latch.Press(true,true,false,1.1),"Release-frame delayed pulses are not another press");
   Check(!latch.Press(false,false,false,1.12),"Neutral release only rearms");
   Check(latch.Press(false,true,true,1.3),"A second genuine P after release toggles");
   Check(!latch.Press(true,false,true,1.316),"Native-leading press deduplicates delayed Input System");
   latch=new TimerKeyLatch();
   Check(latch.Press(false,true,false,10),"Very short native low-bit tap is accepted without high bit");
   Check(!latch.Press(false,false,false,10.016),"Short tap release");
   Check(!latch.Press(true,false,false,10.032),"Short tap's neighboring input pulse deduplicated");
   Check(!latch.Press(false,false,false,10.05),"Both pulses clear");
   Check(latch.Press(true,false,false,10.25),"Two real short taps over 200 ms apart work");
   latch=new TimerKeyLatch();
   Check(latch.Press(true,true,true,20),"Combined sources generate one initial edge");
   Check(!latch.Press(false,false,false,20.05),"Release between presses");
   Check(!latch.Press(true,true,true,20.199),"Press inside 200 ms refractory suppressed");
   Check(!latch.Press(false,false,true,20.25),"Rejected held edge cannot fire later when refractory expires");
   Check(!latch.Press(false,false,false,20.26),"Rejected press releases");
   Check(latch.Press(true,true,true,20.5),"Next genuine P remains accepted");
   latch=new TimerKeyLatch();
   // Simulate main consuming every frame while its separate UI/focus guard
   // blocks the action. Becoming allowed must not replay the blocked edge.
   bool allowed=false;bool edge=latch.Press(true,true,true,30);
   Check(!(edge&&allowed),"Menu/focus blocked press cannot toggle");
   allowed=true;edge=latch.Press(false,false,true,31);
   Check(!(edge&&allowed),"Focus return/menu close while held does not replay P");
   Check(!latch.Press(false,false,false,31.02),"Focus return release");
   Check(latch.Press(true,true,true,31.25),"Fresh P after gated hold works");
   latch=new TimerKeyLatch();
   Check(latch.Press(true,false,false,40),"Pulse-only initial edge");
   Check(!latch.Press(true,false,false,41),"Sustained pulse signal cannot auto repeat");
   Check(!latch.Press(false,false,false,41.1),"Pulse-only source rearms on clear");
   Check(latch.Press(true,false,false,41.4),"Pulse-only second real edge");
   Console.WriteLine("Entrance waits for Start; one admitted start and immediate countdown checks passed.");
   Console.WriteLine("Timer P latch: neighboring sources, hold, refractory, genuine presses and gated frames passed.");
  }
 }
}
