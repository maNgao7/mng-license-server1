using System;
namespace TikMnG.Market {
 internal static class MarketRearViewTests {
  static int checks;
  static void Check(bool ok,string label){checks++;if(!ok)throw new Exception(label);}
  static bool Same(double a,double b){return Math.Abs(a-b)<.0000001;}
  static void Near(double a,double b,string label){Check(Same(a,b),label);}
  static void Main(){
   var hold=new MarketRearViewHold();
   hold.Observe(true,true);Check(hold.Active,"Q hold activates without changing forward input");
   hold.Observe(true,false);Check(!hold.Active,"Release ends rear view");
   string[] gates={"B menu","ESC menu","focus","catch","death","scare","stun","campaign end"};
   foreach(var gate in gates){
    hold.Observe(true,true);Check(hold.Active,gate+" precondition");
    hold.Observe(false,true);Check(!hold.Active&&hold.ReleaseRequired,gate+" blocks hold");
    hold.Observe(true,true);Check(!hold.Active,gate+" closing cannot reactivate held Q");
    hold.Observe(true,false);hold.Observe(true,true);Check(hold.Active,gate+" new press works");
    hold.Observe(true,false);
   }
   foreach(var boundary in new[]{"round reset","resize","camera replacement","owner replacement","disable"}){
    hold.Observe(true,true);hold.QaInput(true,5,100);hold.Reset();
    Check(!hold.Active&&!hold.QaActive(true,100),boundary+" clears active and QA");
    hold.Observe(true,true);Check(!hold.Active,boundary+" requires release");
    hold.Observe(true,false);hold.Observe(true,true);Check(hold.Active,boundary+" rearms");
   }
   hold=new MarketRearViewHold();hold.QaInput(true,2,10);
   Check(!hold.Held(false,false,10.5),"QA input cannot work without opt-in");
   Check(hold.Held(false,true,11.999),"QA shares normal held input during requested interval");
   Check(!hold.Held(false,true,12),"QA expires exactly at deadline");
   Check(hold.Held(true,true,12),"Expired QA returns actual Q state");
   hold.QaInput(false,1,20);Check(!hold.Held(true,true,20.5),"QA release follows same path");
   hold.QaInput(true,1000,30);Near(hold.QaUntil,40,"QA is bounded at ten seconds");
   hold.QaInput(true,0,40);Near(hold.QaUntil,41.2,"Missing duration uses existing QA convention");
   hold.QaInput(true,.001f,50);Near(hold.QaUntil,50.05,"QA minimum is bounded");
   foreach(float bad in new[]{float.NaN,float.PositiveInfinity,float.NegativeInfinity}){
    bool rejected=false;try{hold.QaInput(true,bad,60);}catch(ArgumentOutOfRangeException){rejected=true;}Check(rejected,"Invalid QA duration rejected");
   }
   bool badTime=false;try{hold.QaInput(true,1,double.NaN);}catch(ArgumentOutOfRangeException){badTime=true;}Check(badTime,"Invalid QA clock rejected");

   // Scalar rotations here model the yaw slice of a transform hierarchy. The
   // production lease is generic over full Unity quaternions: tests exercise
   // exactly the same restore/ownership decisions, without fake Unity classes.
   var pose=new MarketRearViewPose<double>(Same);double restore;bool world;
   pose.Record(35,5,215,185);
   Check(pose.Release(215,185,true,out restore,out world)&&!world,"Release restores owned LOCAL pose");Near(restore,5,"Exact original local restored");
   Check(!pose.Release(215,185,true,out restore,out world),"Reset/release cannot restore a second time");
   pose.Record(35,5,215,185);
   Check(pose.Release(245,185,true,out restore,out world)&&!world,"Parent turned after postfix; restoration follows new parent");Near(restore,5,"Moving parent never gets stale world yaw");
   pose.Record(35,5,215,185);
   Check(!pose.Release(44,14,true,out restore,out world),"Native Render owns newly written camera feel");
   pose.Record(35,5,215,185);
   Check(!pose.Release(115,85,true,out restore,out world),"Native caught/shot camera must not be overwritten");
   pose.Record(35,5,215,185);
   Check(pose.Release(300,185,false,out restore,out world)&&!world,"Reparent keeping local removes rear rotation");Near(restore,5,"Reparent local exact restoration");
   pose.Record(35,5,215,185);
   Check(pose.Release(215,68,false,out restore,out world)&&world,"Reparent keeping world restores original world pose");Near(restore,35,"Reparent world exact restoration");
   pose.Record(35,5,215,185);
   Check(!pose.Release(300,68,false,out restore,out world),"Reparent with native pose retains new native pose");
   pose.Record(35,5,215,185);pose.Forget();Check(!pose.Owned&&!pose.Release(215,185,true,out restore,out world),"Destroyed camera forgets its lease");

   // Thousands of native frames, duplicate callbacks, changing forward yaw and
   // bob. No native frame may inherit the previously applied 180-degree offset.
   for(int frame=0;frame<2000;frame++){
    double parentYaw=frame*.13,local=Math.Sin(frame*.1)*2;
    double native=parentYaw+local,current=native;
    for(int duplicate=0;duplicate<4;duplicate++){
     if(pose.Release(current,local,true,out restore,out world)){Check(!world,"Duplicate restore is local");local=restore;current=parentYaw+local;}
     Near(current,native,"Native base never accumulates half turns");
     double originalLocal=local;current+=180;local=current-parentYaw;pose.Record(native,originalLocal,current,local);
     Near(current-native,180,"Hold always shows rear");
    }
    // Release with the parent already moving another degree.
    parentYaw+=1;current=parentYaw+local;
    Check(pose.Release(current,local,true,out restore,out world),"Release still owns camera after parent motion");
    local=restore;Near(parentYaw+local,native+1,"Release preserves latest forward direction and native bob");
   }
   Console.WriteLine("Rear view: "+checks+" pure policy checks passed. Native rendering, keyboard, whistle suppression and movement need integrated game QA.");
  }
 }
}
