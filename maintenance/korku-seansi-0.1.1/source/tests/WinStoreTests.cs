using System;
using System.IO;
using Newtonsoft.Json;
namespace TikMnG.Market {
 public static class WinStoreTests {
  static int checks;
  static void Check(bool ok,string message){if(!ok)throw new Exception(message);checks++;}
  public static void Main(string[] args){
   string path=Path.Combine(args[0],"wins.json");Directory.CreateDirectory(args[0]);
   var s=new MarketWinStore(path);Check(s.Wins==0&&s.Error==null,"Fresh score must be zero");
   Check(s.Penalize("death1")&&s.Wins==-1,"Death at zero must become -1");
   Check(!s.Penalize("death1")&&!s.Award("death1")&&s.Wins==-1,"A settled death cannot replay or become a win");
   s=new MarketWinStore(path);Check(s.Wins==-1&&s.Error==null&&!s.Penalize("death1"),"Negative result and idempotency must survive reload");
   Check(s.Award("exit1")&&s.Wins==0,"Exit must recover -1 to zero");
   Check(s.Award("exit2")&&s.Wins==1,"New exit must add one");
   Check(s.Penalize("death2")&&s.Wins==0,"One win then one death must become zero");
   Check(s.Penalize("death3")&&s.Wins==-1,"Another death must subtract another one");
   var random=new Random(61206);long expected=s.Wins;
   for(int i=0;i<200;i++){
    string id="round"+i;bool win=random.Next(2)==0;expected+=win?1:-1;
    Check((win?s.Award(id):s.Penalize(id))&&s.Wins==expected,"Mixed outcomes did not match signed arithmetic");
    s=new MarketWinStore(path);
    Check(s.Wins==expected&&!s.Penalize(id)&&!s.Award(id),"Reload or conflicting duplicate changed settled round");
   }
   File.WriteAllText(path,"{\"schema\":1,\"wins\":7,\"lastAwardedRound\":\"oldwin\"}");s=new MarketWinStore(path);
   Check(s.Wins==7&&s.Error==null&&!s.Award("oldwin"),"Legacy score/id must be preserved");
   Check(s.Penalize("newdeath")&&s.Wins==6,"Legacy migration lost a win");
   var saved=JsonConvert.DeserializeObject<MarketWinProgress>(File.ReadAllText(path));
   Check(saved.schema==4&&saved.stage==1&&!saved.campaignComplete&&saved.lastOutcome==-1&&saved.lastSettledRound=="newdeath"&&saved.lastAwardedRound=="oldwin","Versioned signed result not committed");
   string before=File.ReadAllText(path);bool failed=false;
   using(var locked=new FileStream(path,FileMode.Open,FileAccess.Read,FileShare.None)){
    try{s.Penalize("locked");}catch(IOException){failed=true;}
   }
   Check(failed&&s.Wins==6&&File.ReadAllText(path)==before,"Failed save changed visible/durable score");
   Check(s.Penalize("locked")&&s.Wins==5,"Same result must be safely retryable after save failure");
   foreach(string invalid in new[]{"{","{}","{\"schema\":1,\"wins\":-1}","{\"schema\":9,\"wins\":1}"}){
    File.WriteAllText(path,invalid);s=new MarketWinStore(path);
    Check(s.Error!=null&&s.Wins==0&&File.ReadAllText(path)==invalid,"Corrupt record must be preserved with safe fallback");
    failed=false;try{s.Award("never");}catch(IOException){failed=true;}Check(failed,"Corruption cannot be silently overwritten");
   }
   Console.WriteLine("Signed WIN, migration, replay, mixed outcomes and atomic failure: "+checks+" checks passed.");
  }
 }
}
