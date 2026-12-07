using System;
using TikMnG.Market;
static class SurvivalRoundTests {
 static int checks;
 static void Check(bool ok,string message){checks++;if(!ok)throw new Exception(message);}
 static void Reject<T>(Action action,string message) where T:Exception {
  checks++;try{action();}catch(T){return;}throw new Exception(message);
 }
 static int Main(){
  var r=new SurvivalRound();Check(r.Phase=="idle"&&r.Remaining==600&&r.Limit==600,"Idle start");
  r.Begin("a");Check(r.Remaining==600,"10:00 start");
  Check(!r.CompleteExit(true,true),"Early crossing cannot win");
  r.Advance(539.5,false);Check(r.Remaining==60.5&&r.Phase=="surviving","Before final minute");
  r.Advance(.5,false);Check(r.Remaining==60,"Exact final minute");
  r.Advance(60,false);Check(r.Remaining==0&&r.Phase=="exit_open","Deadline only unlocks");
  Check(!r.CompleteExit(true,false),"Waiting by door cannot win");
  Check(!r.CompleteExit(false,true),"Dead cannot win");
  Check(r.CompleteExit(true,true)&&r.Phase=="won","Living exit wins");
  Check(!r.CompleteExit(true,true),"Repeated crossing cannot win twice");
  r.Advance(300,true);Check(r.Phase=="won","Terminal victory stays terminal");
  r.Begin("b");Check(r.Id=="b"&&r.Remaining==600,"Clean next round");
  r.Advance(600,true);Check(r.Phase=="failed"&&!r.CompleteExit(true,true),"Catch at deadline wins race");
  r.Begin("c");r.Advance(600,false);r.Advance(0,true);Check(r.Phase=="failed","Catch after unlock before exit loses");
  Check(SurvivalRound.CrossedExit(-2,2,0,.2,2.26,2.47),"Cross through opening");
  Check(!SurvivalRound.CrossedExit(-2,2,2,.2,2.26,2.47),"Side wall is not exit");
  Check(!SurvivalRound.CrossedExit(2,-2,0,.2,2.26,2.47),"Reverse crossing is not exit");
  Check(!SurvivalRound.CrossedExit(1,2,0,.2,2.26,2.47),"Already outside is not exit");
  Check(!SurvivalRound.CrossedExit(-2,2,0,5,2.26,2.47),"Other floor is not exit");
  var random=new Random(20261205);
  for(int run=0;run<200;run++){
   r.Begin("random-"+run);double elapsed=0;
   while(elapsed<600){double step=Math.Min(random.NextDouble()*11,600-elapsed);r.Advance(step,false);elapsed+=step;Check(r.Remaining>=0&&r.Remaining<=600,"Bounded clock");}
   // Floating-point sums may differ by a few ulps; advance a tiny positive
   // margin rather than inventing an early unlock tolerance in production.
   r.Advance(.000001,false);Check(r.Phase=="exit_open","Partition independent deadline");
   Check(r.CompleteExit(true,true)&&!r.CompleteExit(true,true),"One win per random round");
  }
  r.Reset();Check(r.Phase=="idle"&&r.Remaining==600,"Reset is clean");
  bool rejected=false;try{r.Advance(double.NaN,false);}catch(ArgumentOutOfRangeException){rejected=true;}Check(rejected,"Bad elapsed rejected");
  foreach(double duration in new double[]{1,30,600,86400}){
   r.Reset(duration);Check(r.Id==""&&r.Phase=="idle"&&r.Limit==duration&&r.Remaining==duration,"Configured reset is idle at its full duration");
   r.Advance(duration*2,false);Check(r.Phase=="idle"&&r.Remaining==duration,"Idle configured round never starts itself");
   r.Begin("configured-"+duration,duration);
   Check(r.Phase=="surviving"&&r.Limit==duration&&r.Remaining==duration,"Configured begin sets both limit and remaining");
   r.Advance(duration-.25,false);
   Check(r.Remaining==.25&&r.Phase=="surviving"&&!r.CompleteExit(true,true),"Configured deadline never unlocks or wins early");
   r.Advance(.25,false);Check(r.Remaining==0&&r.Phase=="exit_open"&&r.Limit==duration,"Exact configured deadline only opens the exit");
   r.Advance(duration,false);Check(r.Phase=="exit_open"&&r.Remaining==0,"Waiting beyond configured deadline cannot auto-WIN");
   Check(!r.CompleteExit(true,false)&&!r.CompleteExit(false,true),"Configured round still requires a living crossing");
   Check(r.CompleteExit(true,true)&&!r.CompleteExit(true,true),"Configured round awards only one actual escape");
   r.Begin("configured-death",duration);r.Advance(duration,true);
   Check(r.Phase=="failed"&&!r.CompleteExit(true,true),"Death at configured deadline takes priority over escape");
  }
  r.Begin("fractional-duration",1.5);r.Advance(.5,false);
  Check(r.Limit==1.5&&r.Remaining==1,"Pure duration API accepts finite fractional seconds");
  r.Begin("invalid-duration-baseline",30);r.Advance(2,false);
  foreach(double duration in new[]{double.NaN,double.PositiveInfinity,double.NegativeInfinity,-1,0,.999,86400.01,double.MaxValue,double.MinValue}){
   Reject<ArgumentOutOfRangeException>(()=>r.Begin("invalid-replacement",duration),"Invalid begin duration rejected");
   Reject<ArgumentOutOfRangeException>(()=>r.Reset(duration),"Invalid reset duration rejected");
   Check(r.Id=="invalid-duration-baseline"&&r.Phase=="surviving"&&r.Limit==30&&r.Remaining==28,"Invalid duration leaves the active round unchanged");
  }
  Reject<ArgumentException>(()=>r.Begin(null,1),"Configured begin still requires a round identity");
  Check(r.Id=="invalid-duration-baseline"&&r.Limit==30&&r.Remaining==28,"Invalid identity leaves the configured round unchanged");
  r.Begin("default-after-custom");Check(r.Limit==600&&r.Remaining==600,"Omitted begin duration keeps the legacy 600-second default");
  r.Reset(86400);r.Reset();Check(r.Id==""&&r.Phase=="idle"&&r.Limit==600&&r.Remaining==600,"Omitted reset duration restores the legacy default");
  r.Begin("edit-live",600);r.Advance(125,false);r.SetDuration(90);
  Check(r.Id=="edit-live"&&r.Phase=="surviving"&&r.Limit==90&&r.Remaining==90,"Duration edit immediately resets current countdown without changing its identity");
  r.SetDuration(90);Check(r.Id=="edit-live"&&r.Remaining==90&&r.Limit==90,"Repeated settings delivery is idempotent without elapsed time");
  r.Advance(90,false);Check(r.Phase=="exit_open","Edited deadline opens the exit normally");
  r.SetDuration(15);Check(r.Id=="edit-live"&&r.Phase=="surviving"&&r.Remaining==15&&!r.CompleteExit(true,true),"Editing an open exit closes it without an award or new identity");
  r.Advance(15,true);r.SetDuration(300);
  Check(r.Phase=="failed"&&r.Id=="edit-live"&&r.Remaining==300&&!r.CompleteExit(true,true),"Duration setting cannot revive a failed player or award a WIN");
  r.Begin("edit-won",1);r.Advance(1,false);r.CompleteExit(true,true);r.SetDuration(60);
  Check(r.Phase=="won"&&r.Id=="edit-won"&&!r.CompleteExit(true,true),"Duration edit never reopens an awarded identity");
  r.Reset(25);r.SetDuration(50);Check(r.Id==""&&r.Phase=="idle"&&r.Remaining==50,"Idle duration edit does not start a round");
  foreach(double invalid in new[]{double.NaN,double.PositiveInfinity,-1,0,.5,86401}){
   Reject<ArgumentOutOfRangeException>(()=>r.SetDuration(invalid),"Invalid duration edit rejected");
   Check(r.Id==""&&r.Phase=="idle"&&r.Limit==50&&r.Remaining==50,"Rejected duration edit is atomic");
  }
  var clock=new SurvivalClock();clock.Begin();clock.Toggle();r.Begin("clock-paused");r.SetDuration(70);
  Check(!clock.Running&&clock.Elapsed(1)==0,"Initial timer remains P-paused through duration edit");
  clock.Toggle();r.SetDuration(20);Check(clock.Running&&clock.Elapsed(1)==1,"Running timer remains running through duration edit");
  clock.Begin();Check(clock.Running,"Successful WIN retains automatic subsequent clock startup");
  var finishedCatch=new SurvivalFailure();
  Check(finishedCatch.Begin("fatal-grab-played",100,true),"Completed last-life grab begins death fade once");
  Check(finishedCatch.BlackAlpha(100)==0&&finishedCatch.BlackAlpha(100.3)>0,"Completed grab must fade without repeating 5.5 seconds");
  Check(finishedCatch.ShowTitle(100.66)&&finishedCatch.Countdown(100.66)==10,"Ten-second death title starts only after completed grab and fade");
  Check(!finishedCatch.TryRequestRestart(109.9,true,false)&&finishedCatch.TryRequestRestart(110.66,true,false),"Completed grab preserves the full contributor hold");
  var failure=new SurvivalFailure();
  Check(!failure.Begin("",0)&&!failure.Active,"Missing round identity cannot trigger death presentation");
  for(int cycle=0;cycle<3;cycle++){
   double start=cycle*100;
   Check(failure.Begin("failure-"+cycle,start),"Distinct failed rounds each start a recovery");
   Check(!failure.Begin("duplicate-while-active",start+.1),"Active failure is never restarted by repeated packets or frames");
   Check(failure.BlackAlpha(start+5.49)==0&&!failure.ShowTitle(start+5.49),"Native caught sequence stays visible for the full 5.5 seconds");
   Check(failure.BlackAlpha(start+5.8)>0&&failure.BlackAlpha(start+5.8)<1,"Death fades gradually after native catch");
   Check(failure.BlackAlpha(start+6.2)==1&&failure.ShowTitle(start+6.2),"Fully black death screen shows the title");
   Check(!failure.TryRequestRestart(start+6.2,true,false),"Death title receives its hold before restart");
   double holdStart=start+SurvivalFailure.CatchSeconds+SurvivalFailure.FadeSeconds;
   Check(SurvivalFailure.HoldSeconds==10&&failure.Countdown(start+5.8)==0,"Contributor countdown stays hidden during native catch and fade");
   Check(failure.Countdown(holdStart+.00001)==10,"Fully visible contributor screen begins at ten");
   for(int second=0;second<10;second++){
    Check(failure.Countdown(holdStart+second+.05)==10-second,"Contributor screen counts down every second from ten to one");
    Check(!failure.TryRequestRestart(holdStart+second+.99,true,false),"Native restart cannot shorten any of the ten contributor seconds");
   }
   Check(failure.Countdown(holdStart+9.999)==1&&!failure.TryRequestRestart(holdStart+9.999,true,false),"Final countdown second lasts until the full ten-second hold ends");
   Check(failure.Countdown(holdStart+10.001)==0&&failure.HoldElapsed(holdStart+10.001)==10,"Countdown reaches zero and elapsed clamps at the hold boundary");
   Check(!failure.TryRequestRestart(start+17,false,false),"No restart before native RunOver");
   Check(!failure.TryRequestRestart(start+17,true,true),"Native caught sequence is never interrupted even when delayed");
   Check(failure.TryRequestRestart(start+17,true,false),"Ready native failure requests one new run after contributor hold");
   Check(!failure.TryRequestRestart(start+18,true,false)&&failure.BlackAlpha(start+18)==1,"Native reset is requested once and stays black while waiting");
   failure.Reveal(start+20);failure.Reveal(start+20.2);
   Check(failure.BlackAlpha(start+20.4)>.49&&failure.BlackAlpha(start+20.4)<.51&&!failure.ShowTitle(start+20.4)&&failure.Countdown(start+20.4)==0,"Reveal restores the scene smoothly and repeated reveal does not reset it");
   Check(!failure.Finish(start+20.5)&&failure.Active,"Input stays blocked during reveal");
   Check(failure.Finish(start+20.9)&&!failure.Active&&failure.BlackAlpha(start+21)==0&&failure.Countdown(start+21)==0,"Completed reveal clears the failure overlay");
   Check(!failure.Begin("failure-"+cycle,start+22),"The same failed round cannot replay its recovery");
   Check(!failure.Finish(start+23),"Repeated completed reveal is inert");
   r.Begin("failed-"+cycle,1);r.Advance(1,true);
   Check(!r.CompleteExit(true,true)&&r.Phase=="failed","Automatic failure recovery never awards the failed identity");
   r.Begin("recovered-"+cycle,60);clock.Begin();
   Check(r.Remaining==60&&clock.Running,"Death recovery starts a full configured countdown automatically");
   r.Advance(clock.Elapsed(30),false);Check(r.Remaining==30,"Recovered round advances without another P press");
   r.Advance(clock.Elapsed(30),false);Check(r.CompleteExit(true,true),"Recovered countdown can finish and win normally");
  }
  Reject<ArgumentOutOfRangeException>(()=>failure.Begin("invalid",double.NaN),"Invalid failure clock rejected");
  var health=new SurvivalHealth();Check(health.Lives==3&&health.Capacity==3,"Three lives and capacity start");
  Check(!health.Hit(10)&&health.Lives==2,"First catch damages only");
  Check(!health.Hit(10)&&health.Lives==2,"Simultaneous second monster is not a second catch");
  Check(!health.Hit(13.49)&&health.Lives==2,"Recovery immunity");
  Check(!health.Hit(13.5)&&health.Lives==1,"Second distinct catch damages only");
  Check(health.Hit(17)&&health.Lives==0,"Third distinct catch kills");
  Check(health.Hit(20)&&health.Lives==0,"Death does not underflow health");
  health.Reset();Check(health.Lives==3&&health.Capacity==3&&double.IsNegativeInfinity(health.LastHit)&&health.InvulnerableUntil==0,"Clean health reset");
  health.Add(1);Check(health.Lives==4&&health.Capacity==4,"One extra life grows capacity beyond three");
  for(int catchIndex=0;catchIndex<4;catchIndex++){
   bool dead=health.Hit(catchIndex*SurvivalHealth.RecoverySeconds);
   Check(dead==(catchIndex==3)&&health.Lives==3-catchIndex&&health.Capacity==4,"Four lives require four distinct catches");
  }
  Reject<InvalidOperationException>(()=>health.Add(1),"Dead player cannot be revived by a new gift");
  Check(health.Lives==0&&health.Capacity==4,"Rejected revival preserves dead state");
  double deadLastHit=health.LastHit,deadRecovery=health.InvulnerableUntil;
  Check(!health.Remove(1000000,30)&&health.Lives==0&&health.LastHit==deadLastHit&&health.InvulnerableUntil==deadRecovery,"Gift removal never revives or changes an already dead player's presentation");
  health.Reset();health.Remove(1,1);health.Add(1);
  Check(health.Lives==3&&health.Capacity==3,"Healing within capacity does not grow it");
  health.Add(2);health.Remove(2,2);
  Check(health.Lives==3&&health.Capacity==5,"Removing lives retains the round's grown capacity");
  health.Add(1);Check(health.Lives==4&&health.Capacity==5,"Refilling below capacity does not grow it again");
  health.Reset();health.Hit(10);double catchWindow=health.InvulnerableUntil;
  Check(!health.Remove(1,10.1)&&health.Lives==1&&health.LastHit==10.1,"Gift removal bypasses contact recovery immediately");
  Check(health.InvulnerableUntil==catchWindow,"Gift removal does not restart or clear the catch window");
  Check(!health.Remove(1,10.1)&&health.Lives==1&&health.LastHit==10.1&&health.InvulnerableUntil==catchWindow,"Second removal in the same frame is ignored at one life");
  Check(!health.Remove(1000000,11)&&health.Lives==1&&health.LastHit==10.1&&health.InvulnerableUntil==catchWindow,"Large removal at the floor neither kills nor restarts damage display");
  Check(!health.Hit(11)&&health.Lives==1,"Ignored gift preserves the native contact recovery window");
  Check(health.Hit(catchWindow)&&health.Lives==0,"Only a native contact at the recovery boundary removes the final life");
  health.Reset();Check(!health.Remove(1,20)&&health.Lives==2,"Removing one immediately changes three to two");
  Check(!health.Hit(20)&&health.Lives==1,"Removal alone creates no catch immunity");
  catchWindow=health.InvulnerableUntil;health.Add(5);
  Check(health.Lives==6&&health.Capacity==6&&health.LastHit==20&&health.InvulnerableUntil==catchWindow,"Adding lives preserves hit presentation and recovery");
  Check(!health.Hit(20.1)&&health.Lives==6,"Healing does not clear contact immunity");
  Check(!health.Hit(catchWindow)&&health.Lives==5,"Exact recovery boundary allows the next catch");
  foreach(int amount in new[]{0,-1,1000001,int.MaxValue,int.MinValue}){
   int lives=health.Lives,capacity=health.Capacity;double last=health.LastHit,until=health.InvulnerableUntil;
   Reject<ArgumentOutOfRangeException>(()=>health.Add(amount),"Invalid health addition rejected");
   Reject<ArgumentOutOfRangeException>(()=>health.Remove(amount,30),"Invalid health removal rejected");
   Check(health.Lives==lives&&health.Capacity==capacity&&health.LastHit==last&&health.InvulnerableUntil==until,"Invalid amounts leave every health field unchanged");
  }
  foreach(double now in new[]{double.NaN,double.PositiveInfinity,double.NegativeInfinity,-1}){
   Reject<ArgumentOutOfRangeException>(()=>health.Remove(1,now),"Invalid removal time rejected");
   Reject<ArgumentOutOfRangeException>(()=>health.Hit(now),"Invalid catch time rejected");
  }
  Check(health.Lives==5&&health.LastHit==catchWindow&&health.InvulnerableUntil==catchWindow+SurvivalHealth.RecoverySeconds,"Invalid times leave health and recovery unchanged");
  health.Reset();health.Add(999997);
  Check(health.Lives==1000000&&health.Capacity==1000000,"Native aggregate reaches the exact million-life ceiling");
  Reject<OverflowException>(()=>health.Add(1),"Excess health must fail instead of silently truncating");
  Check(health.Lives==1000000&&health.Capacity==1000000&&double.IsNegativeInfinity(health.LastHit)&&health.InvulnerableUntil==0,"Overflow preserves lives, capacity and timing");
  health.Remove(999999,40);health.Add(999999);
  Check(health.Lives==1000000&&health.Capacity==1000000,"Large aggregate removal and refill are exact");
  health.Reset();
  Reject<OverflowException>(()=>health.Add(1000000),"Valid single-action amount still rejects total overflow");
  Check(health.Lives==3&&health.Capacity==3,"Overflow never partially applies the action");
  health.Add(999996);health.Hit(50);health.Add(2);
  Check(health.Lives==1000000&&health.Capacity==1000000,"Catch then addition at the ceiling uses the actual remaining lives");
  Reject<OverflowException>(()=>health.Add(1),"A second addition cannot cross the ceiling");
  Check(!health.Remove(1000000,50.1)&&health.Lives==1&&health.LastHit==50.1,"Full aggregate gift removal floors at one despite active catch immunity");
  r.Begin("health-death-at-exit");r.Advance(600,health.Lives==0);
  Check(r.Phase=="exit_open"&&health.Lives==1,"Gift removal preserves a living open-exit round");
  Check(!health.Remove(1000,51)&&health.LastHit==50.1,"Last-life gift is ignored without extending the damage display");
  Check(health.Hit(health.InvulnerableUntil)&&health.Lives==0,"Native contact can still kill the final gift-protected life");
  Reject<InvalidOperationException>(()=>health.Add(1000000),"Actual native death still cannot be revived by a gift");
  r.Advance(0,health.Lives==0);
  Check(r.Phase=="failed"&&!r.CompleteExit(health.Lives>0,true),"Native final contact at an open exit loses without a WIN");
  health.Reset();health.Add(1);health.Remove(3,60);
  r.Begin("health-extra-life-at-exit");r.Advance(600,health.Lives==0);
  Check(health.Lives==1&&r.CompleteExit(health.Lives>0,true),"An extra life can keep the player alive through exit crossing");
  health.Reset();Check(!health.Remove(1000,70)&&health.Lives==1&&health.Capacity==3,"Requested 1000-life gift at three lives removes exactly two");
  foreach(int amount in new[]{1,2,3,1000,1000000}){
   Check(!health.Remove(amount,71)&&health.Lives==1&&health.LastHit==70&&health.InvulnerableUntil==0,"Every last-life gift is ignored without presentation or immunity mutation");
  }
  Check(health.Hit(72)&&health.Lives==0,"Native contact kills at one life after ignored gifts");
  Reject<InvalidOperationException>(()=>health.Add(1),"Dead add remains forbidden after the floor/native-hit sequence");
  var healthRandom=new Random(20261206);
  for(int trial=0;trial<1024;trial++){
   health.Reset();int initial=healthRandom.Next(1,1000001);
   if(initial>3)health.Add(initial-3);else if(initial<3)health.Remove(3-initial,0);
   double now=100+trial*10;
   if(initial>1&&trial%2==0)health.Hit(now);
   int before=health.Lives,capacity=health.Capacity,amount=healthRandom.Next(1,1000001);
   double oldLast=health.LastHit,until=health.InvulnerableUntil;
   Check(!health.Remove(amount,now+.1)&&health.Lives==Math.Max(1,before-amount),"Random aggregate gift is exact above the floor and never signals death");
   Check(health.Capacity==capacity&&health.InvulnerableUntil==until,"Random gift preserves capacity and native recovery");
   Check(health.LastHit==(before>1?now+.1:oldLast),"Damage display timestamp changes only when lives actually decrease");
   health.Remove(1000000,now+.2);double floorLast=health.LastHit;
   Check(health.Lives==1&&!health.Remove(amount,now+.3)&&health.LastHit==floorLast&&health.InvulnerableUntil==until,"Repeated random large gifts remain at one with no repeated damage display");
   Check(health.Hit(Math.Max(now+.4,until))&&health.Lives==0,"Native contact remains the final-life authority for every random amount");
   double lastDeath=health.LastHit;
   Check(!health.Remove(amount,now+5)&&health.Lives==0&&health.LastHit==lastDeath,"Random gift on an actual dead player is inert and cannot revive");
   Reject<InvalidOperationException>(()=>health.Add(1),"Random native final-life death cannot be reversed by add");
  }
  health.Reset();Check(health.Lives==3&&health.Capacity==3&&double.IsNegativeInfinity(health.LastHit)&&health.InvulnerableUntil==0,"Next round clears increased capacity and all hit timing");
  Console.WriteLine("Survival round checks passed: "+checks);return 0;
 }
}
