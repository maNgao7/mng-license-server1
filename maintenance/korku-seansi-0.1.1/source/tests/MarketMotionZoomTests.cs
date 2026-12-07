using System;
namespace TikMnG.Market {
 internal static class MarketMotionZoomTests {
  static int checks,zoomFrame;
  static void Check(bool ok,string label){checks++;if(!ok)throw new Exception(label);}
  static void Near(float actual,float expected,string label){Check(Math.Abs(actual-expected)<.0001f,label+": "+actual+" != "+expected);}
  static MarketMotionState Jump(double now){
   var state=new MarketMotionState();
   Check(state.Press(now,true),"First Space queues jump");
   Check(state.TakeJump(now+.01,true),"First Space retains native jump");
   Check(!state.ObserveGround(false),"Leaving ground is not a landing");return state;
  }
  static void Tick(MarketZoomState zoom,bool allowed,bool held,float wheel,float nativeFov){zoom.Observe(allowed,held,wheel,nativeFov,++zoomFrame);}
  static void Settle(MarketZoomState zoom){for(int i=0;i<100;i++)Tick(zoom,true,true,0,zoom.Original);}
  static float Optical(float native,float fov){return (float)(Math.Tan(native*Math.PI/360)/Math.Tan(fov*Math.PI/360));}
  static void ZoomTests(){
   Near(MarketZoomState.NormalizeWheel(1),1,"Normalized notch");
   Near(MarketZoomState.NormalizeWheel(-1),-1,"Normalized reverse notch");
   Near(MarketZoomState.NormalizeWheel(120),1,"Native Windows notch");
   Near(MarketZoomState.NormalizeWheel(240),2,"Two native Windows notches");
   Near(MarketZoomState.NormalizeWheel(.5f),.5f,"Fractional wheel");
   Near(MarketZoomState.NormalizeWheel(float.NaN),0,"Invalid wheel ignored");
   var zoom=new MarketZoomState();Tick(zoom,true,false,4,83);
   Check(!zoom.Active,"Wheel without RMB cannot open camera");Near(zoom.ZoomFactor,1,"Inactive factor");
   Tick(zoom,true,true,0,83);
   Check(zoom.Active&&zoom.Fov<83&&zoom.Fov>zoom.TargetFov,"Camera entry glides toward target");
   Near(zoom.Original,83,"Native FOV captured");Near(zoom.TargetFov,53.95f,"Initial lens target unchanged");Settle(zoom);
   float start=zoom.Fov,startFactor=zoom.ZoomFactor;Near(start,53.95f,"Entry settles");
   Tick(zoom,true,true,1,83);float target=zoom.TargetFov;
   Near(Optical(83,target)/startFactor,1.55f,"One notch targets moderate 1.55x optical change");
   Check(target>35&&target<40&&zoom.Fov>target&&zoom.Fov<start,"First frame travels only part way");
   float previous=zoom.Fov;
   for(int i=0;i<50;i++){
    Tick(zoom,true,true,0,100);
    Check(zoom.Fov<=previous&&zoom.Fov>=target,"Smooth zoom approaches without overshoot");previous=zoom.Fov;
   }
   Settle(zoom);Near(zoom.Fov,target,"Zoom settles precisely");Near(zoom.Original,83,"Native render sample cannot change hold baseline");
   Tick(zoom,true,true,-1,83);Settle(zoom);Near(zoom.Fov,start,"Opposite wheel reverses target");
   Tick(zoom,true,true,.5f,83);Tick(zoom,true,true,.5f,83);
   Near(zoom.TargetFov,target,"Two fractional notches match one notch");
   Tick(zoom,true,true,-1,83);Settle(zoom);Near(zoom.Fov,start,"Fractional input reversible");
   Tick(zoom,true,true,1,83);float midway=zoom.Fov;Tick(zoom,true,true,-1,83);
   Check(zoom.Fov>midway&&zoom.Fov<start,"Reversal glides immediately without overshoot");Settle(zoom);
   for(int i=0;i<12;i++)Tick(zoom,true,true,1,83);
   Near(zoom.TargetFov,6,"Telephoto target stays at controlled six-degree stop");Settle(zoom);Near(zoom.Fov,6,"Telephoto settles");
   Tick(zoom,true,true,-1,83);Check(zoom.Fov>6&&zoom.Fov<zoom.TargetFov&&zoom.TargetFov<10,"Zoom out leaves limit gently");
   for(int i=0;i<20;i++)Tick(zoom,true,true,-1,83);
   Near(zoom.TargetFov,95,"Wide limit");Settle(zoom);Near(zoom.Fov,95,"Wide limit settles");
   Check(zoom.ZoomFactor<1,"Intentional wide angle retained");

   Tick(zoom,true,false,0,83);Tick(zoom,true,true,0,83);Settle(zoom);
   int frame=++zoomFrame;zoom.Observe(true,true,1,83,frame);float once=zoom.Fov,onceTarget=zoom.TargetFov;
   zoom.Observe(true,true,1,83,frame);Near(zoom.Fov,once,"Duplicate Render cannot advance smoothing twice");Near(zoom.TargetFov,onceTarget,"Duplicate wheel applied once");
   Tick(zoom,true,true,1,83);Check(zoom.TargetFov<onceTarget,"Genuinely new wheel still applies");
   frame=++zoomFrame;zoom.Observe(true,false,1,83,frame);zoom.Observe(true,true,1,83,frame);
   Near(zoom.TargetFov,start,"Released delta cannot leak into same-frame reactivation");
   frame=++zoomFrame;zoom.Observe(true,true,1,83,frame);zoom.Reset();
   zoom.Observe(true,false,1,83,frame);zoom.Observe(true,true,1,83,frame);Near(zoom.TargetFov,start,"Round reset cannot replay wheel");

   // Identical elapsed time yields equal lens movement at different frame rates.
   float reference=0;
   foreach(int rate in new[]{30,60,120,240}){
    var timed=new MarketZoomState();timed.Observe(true,true,0,83,++zoomFrame,0);
    timed.Observe(true,true,1,83,++zoomFrame,0);
    for(int i=0;i<rate/2;i++)timed.Observe(true,true,0,83,++zoomFrame,1f/rate);
    if(reference==0)reference=timed.Fov;else Near(timed.Fov,reference,"Smoothing independent of frame rate");
    Check(timed.Fov>timed.TargetFov&&timed.Fov-timed.TargetFov<.2,"Half second settles smoothly");
   }
   var dt=new MarketZoomState();dt.Observe(true,true,0,83,++zoomFrame,0);float dtBefore=dt.Fov;
   foreach(float invalid in new[]{0f,-1,float.NaN,float.PositiveInfinity}){dt.Observe(true,true,0,83,++zoomFrame,invalid);Near(dt.Fov,dtBefore,"Invalid elapsed time cannot move lens");}
   dt.Observe(true,true,1,83,++zoomFrame,10);Check(dt.Fov>dt.TargetFov,"Frame stall is bounded and cannot snap lens");
   float spikeTarget;var spike=new MarketZoomState();Tick(spike,true,true,float.MaxValue,83);spikeTarget=spike.TargetFov;
   var four=new MarketZoomState();Tick(four,true,true,4,83);Near(spikeTarget,four.TargetFov,"Wheel spike bounded to four notches");
   foreach(string guard in new[]{"rear view","catch","death","menu","focus loss","campaign end","jumpscare"}){
    Tick(zoom,true,false,0,83);Tick(zoom,true,true,1,83);Tick(zoom,false,true,4,83);Check(!zoom.Active,guard+" releases immediately");
    Tick(zoom,true,true,4,83);Check(!zoom.Active,guard+" requires release");
    Tick(zoom,false,false,0,83);Tick(zoom,true,true,0,91);Check(zoom.Active,guard+" rearmed");Near(zoom.Original,91,guard+" fresh FOV");
   }
   zoom.Reset();Tick(zoom,true,true,4,91);Check(!zoom.Active,"Reset requires release");
   Tick(zoom,true,false,0,91);Tick(zoom,true,true,0,91);Check(zoom.Active,"Released reset rearms");
   foreach(float bad in new[]{float.NaN,float.PositiveInfinity,float.NegativeInfinity}){
    float old=zoom.TargetFov;Tick(zoom,true,true,bad,91);Near(zoom.TargetFov,old,"Bad wheel cannot change target");
   }
   foreach(float bad in new[]{float.NaN,float.PositiveInfinity,float.NegativeInfinity,-1,0,180,200}){
    var invalid=new MarketZoomState();Tick(invalid,true,true,1,bad);Check(!invalid.Active,"Invalid native FOV rejected");
    Tick(invalid,true,true,1,83);Check(!invalid.Active,"Invalid FOV requires release");
    Tick(invalid,true,false,0,83);Tick(invalid,true,true,0,83);Check(invalid.Active,"Valid FOV rearms");
   }
   foreach(float native in new[]{5,10,60,83,95,100,179}){
    var bounded=new MarketZoomState();Tick(bounded,true,true,0,native);Check(bounded.Fov<=native&&bounded.Fov<=95,"Entry never widens");
    for(int i=0;i<12;i++)Tick(bounded,true,true,4,native);Settle(bounded);
    Near(bounded.Fov,Math.Min(6,native),"Narrow native limit respected");
    for(int i=0;i<12;i++)Tick(bounded,true,true,-4,native);Settle(bounded);Near(bounded.Fov,95,"Wide bound stable");Near(bounded.Original,native,"Native baseline untouched");
   }
   var lease=new MarketZoomState();float restore;Tick(lease,true,true,0,83);
   Check(!lease.ReleaseFov(lease.Fov,out restore),"Unapplied target owns no native camera");
   lease.RecordApplied();float applied=lease.Fov;Tick(lease,true,false,0,applied);
   Check(lease.ReleaseFov(applied,out restore),"Release restores exactly our rendered FOV");Near(restore,83,"Native FOV restored");Check(!lease.ReleaseFov(applied,out restore),"Lease consumed once");
   Tick(lease,true,true,1,91);lease.RecordApplied();Tick(lease,false,true,0,38);Check(!lease.ReleaseFov(38,out restore),"Native catch FOV wins");
   Tick(lease,true,false,0,91);Tick(lease,true,true,0,91);lease.RecordApplied();Check(!lease.ReleaseFov(104,out restore),"Native settings FOV wins");
   lease.Reset();Near(lease.ZoomFactor,1,"Reset factor cleared");
   foreach(float bad in new[]{float.NaN,float.PositiveInfinity,float.NegativeInfinity}){
    Tick(lease,true,false,0,83);Tick(lease,true,true,0,83);lease.RecordApplied();Check(!lease.ReleaseFov(bad,out restore),"Invalid native camera never overwritten");
   }
   var random=new Random(1707);var stress=new MarketZoomState();
   for(int i=0;i<2048;i++){
    bool allowed=random.Next(9)!=0,held=random.Next(7)!=0;
    Tick(stress,allowed,held,(float)(random.NextDouble()*12-6),60+random.Next(51));
    if(!allowed||!held)Check(!stress.Active,"Mixed input guard releases");
    if(!stress.Active)continue;
    Check(stress.Fov>=6&&stress.Fov<=95&&stress.TargetFov>=6&&stress.TargetFov<=95,"Mixed stream stays bounded");
    Check(stress.ZoomFactor>0&&!float.IsInfinity(stress.ZoomFactor)&&!float.IsNaN(stress.ZoomFactor),"Finite optical factor");
    float before=stress.Fov;stress.Observe(true,true,4,83,zoomFrame);Near(stress.Fov,before,"Duplicate frame stays stable");
   }
  }
  static void Main(){
   Near(MarketMotionState.Speed(3.5f,false),3.5f,"Walking unchanged");
   Near(MarketMotionState.Speed(1.5f,false),1.5f,"Sneak unchanged");
   Near(MarketMotionState.Speed(5.5f,true),7.392f,"Sprint increases previous 6.16 by twenty percent");
   Near(MarketMotionState.Speed(7,true),9.408f,"Native modifiers retained with twenty percent faster sprint");
   float x,y,z;
   Check(MarketMotionState.LookDirection(0,0,out x,out y,out z),"Horizontal look valid");Near(x,0,"Forward X");Near(y,0,"Forward Y");Near(z,1,"Forward Z");
   MarketMotionState.LookDirection(0,90,out x,out y,out z);Near(x,1,"Yaw follows look");Near(z,0,"Yaw rotates forward");
   MarketMotionState.LookDirection(-60,0,out x,out y,out z);Check(y>.86f&&z>.49f,"Looking up bursts upward");Near(x*x+y*y+z*z,1,"Look vector is unit length");
   MarketMotionState.LookDirection(60,0,out x,out y,out z);Check(y<-.86f,"Looking down bursts downward");
   MarketMotionState.LookDirection(-90,0,out x,out y,out z);Near(y,1,"Straight upward");Near(z,0,"No unwanted horizontal upward drift");
   Check(!MarketMotionState.LookDirection(float.NaN,0,out x,out y,out z),"Bad look falls back safely");
   var state=Jump(10);
   Check(!state.Press(10.01,false),"Same-edge duplicate cannot burst");
   Check(state.Press(10.15,false),"Second Space queues burst");
   Check(state.TakeBurst(10.16),"Second Space starts airborne burst");
   Check(!state.Press(10.2,false)&&!state.TakeBurst(10.2),"Once per jump");
   float distance=0;for(int i=0;i<30;i++)distance+=state.Step(.016f,10.16+i*.016);
   Near(distance,2,"Burst budget is exactly two metres");
   Near(state.Remaining,0,"No residual burst");
   Check(!state.Press(11,false),"Cannot chain in same flight");
   Check(state.ObserveGround(true),"Native grounded landing resets flight");
   Check(state.Press(11.1,true),"Fresh jump after landing");
   state.Reset();Check(!state.TakeJump(11.11,true)&&!state.TakeBurst(11.11),"Round/catch reset clears requests");
   Check(!state.Press(12,false),"No first jump off an airborne ledge");
   Check(!state.Press(double.NaN,true)&&!state.Press(double.PositiveInfinity,true),"Bad input times rejected");
   state=new MarketMotionState();state.Press(20,true);
   Check(state.Press(20.12,true),"Two presses between simulation ticks supported");
   Check(state.TakeJump(20.13,true),"Queued double press still jumps first");
   Check(!state.TakeBurst(20.13),"Burst waits for ground departure");
   state.ObserveGround(false);Check(state.TakeBurst(20.14),"Queued burst on first airborne tick");
   Check(state.Step(8,20.15)<=2f/MarketMotionState.BurstSeconds*.05f+.0001f,"Stall cannot cause a two-metre teleport");
   Near(state.Step(.02f,21),0,"Wall-clock expiry discards backlog");
   state=Jump(30);Check(!state.Press(30.5,false),"Late second press cannot dash");
   state=Jump(40);state.Press(40.15,false);Check(!state.TakeBurst(40.34),"Expired second press discarded");
   state=new MarketMotionState();state.Press(50,true);Check(!state.TakeJump(50.2,true),"Expired jump discarded");
   state=Jump(60);state.Press(60.1,false);state.TakeBurst(60.11);state.Step(.02f,60.12);state.StopBurst();
   Near(state.Step(.02f,60.14),0,"Collision immediately ends burst");
   Check(!state.Press(60.2,false),"Collision does not grant another burst");
   state=Jump(70);state.Press(70.1,false);state.TakeBurst(70.11);Near(state.Step(float.NaN,70.12),0,"Invalid delta cancels budget");
   // Vary tick rate: no valid sequence may apply more than the distance cap.
   for(int rate=20;rate<=240;rate++){
    state=Jump(80);state.Press(80.1,false);state.TakeBurst(80.11);distance=0;
    for(int tick=0;tick<rate;tick++)distance+=state.Step(1f/rate,80.11+(double)tick/rate);
    Near(distance,2,"Distance independent of tick rate "+rate);
   }
   ZoomTests();
   Console.WriteLine("Market motion/zoom: "+checks+" checks passed. Pure model only; native collisions, physical inputs and rendering require parent verification.");
  }
 }
}
