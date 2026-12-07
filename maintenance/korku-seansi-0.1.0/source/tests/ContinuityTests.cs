using System;
namespace TikMnG.Market {
 internal static class ContinuityTests {
  static int checks;
  static void Check(bool ok,string message){if(!ok)throw new Exception(message);checks++;}
  static void Main(){
   var p=new MarketActionContinuity(100);int initial=p.Epoch;
   Check(!p.Blocked&&!p.Reject(false,initial,false,false),"New actions can wait in entrance");p.Begin();
   Check(p.Epoch==initial&&!p.Blocked,"First start cannot discard new entrance gifts");
   for(int i=0;i<1000;i++){
    int old=p.Epoch;p.End();int stopped=p.Epoch;
    Check(stopped!=old&&p.Blocked,"Death changes generation");p.End();Check(p.Epoch==stopped,"Repeated death is idempotent");
    Check(p.Reject(false,old,false,false)&&!p.Reject(false,stopped,true,false),"Default cancels old; genuinely new death-screen gifts can wait for respawn");
    Check(!p.Reject(true,old,false,false)&&!p.Reject(true,stopped,true,false),"Enabled continuity retains pending gifts");
    Check(!p.Reject(false,old,false,true),"QA control remains callable in death screen");p.Begin();
    Check(p.Epoch==stopped&&!p.Blocked,"Respawn uses new generation once");
    Check(!p.Reject(false,p.Epoch,false,false)&&p.Reject(false,old,false,false),"New gift accepted; previous gift never replays");
    int beforeExit=p.Epoch;p.Begin();Check(p.Epoch!=beforeExit&&p.Reject(false,beforeExit,false,false),"Successful new stage also retires old work");
   }
   p=new MarketActionContinuity(int.MaxValue);p.End();Check(p.Epoch==1,"Epoch remains positive at wrap");
   Console.WriteLine("Action continuity default-off, enabled carry, repeated death and new events: "+checks+" checks passed.");
  }
 }
}
