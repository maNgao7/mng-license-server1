using System;
using System.IO;
namespace TikMnG.Market {
 public static class CampaignTests {
  static int checks;
  static void Check(bool ok,string reason){if(!ok)throw new Exception(reason);checks++;}
  public static void Main(string[] args){
   Directory.CreateDirectory(args[0]);string file=Path.Combine(args[0],"campaign.json");var s=new MarketWinStore(file);
   for(int stage=1;stage<=10;stage++){Check(MarketDifficulty.Seconds(stage)==240+stage*60,"Stage time plan");Check(MarketDifficulty.Creatures(stage)==stage+2,"Population plan");}
   Check(s.Stage==1&&!s.CampaignComplete&&s.Wins==0&&s.CampaignWins==0,"Fresh stage must be one");
   s.Penalize("floor",true);Check(s.Stage==1&&s.Wins==-1,"Death has a floor and signed WIN");
   for(int i=1;i<9;i++)s.Award("exit"+i,true);
   Check(s.Stage==9,"Eight exits enter stage nine");
   s.Penalize("death9",true);Check(s.Stage==8,"Nine must drop to eight");
   s=new MarketWinStore(file);Check(s.Stage==8&&!s.Penalize("death9",true)&&s.Stage==8,"Reload does not drop twice");
   for(int i=0;i<2;i++)s.Award("late"+i,true);
   Check(s.Stage==10&&!s.CampaignComplete,"Entering last stage is not victory");
   long before=s.Wins;s.Award("final",true);Check(s.Stage==10&&s.CampaignComplete&&s.Wins==before+1,"Tenth exit settles terminal victory");
   Check(!s.Award("final",true)&&!s.Penalize("lateDeath",true)&&s.Wins==before+1,"Terminal state is immutable before manual restart");
   s=new MarketWinStore(file);Check(s.CampaignComplete&&s.Stage==10,"Completed run survives reopen");
   s.RestartCampaign();Check(s.Stage==1&&!s.CampaignComplete&&s.Wins==before+1&&s.CampaignWins==0,"Explicit restart preserves history and clears current run balance");
   Check(!s.Award("final",true)&&s.Stage==1,"Prior exit cannot leak into fresh campaign");
   var random=new Random(120610);int expected=1;long campaignBalance=0;
   for(int i=0;i<500;i++){
    if(s.CampaignComplete){s.RestartCampaign();expected=1;campaignBalance=0;}
    bool win=random.Next(2)==0;int old=s.Stage;string id="random"+i;
    if(win)s.Award(id,true);else s.Penalize(id,true);
    campaignBalance+=win?1:-1;
    bool finished=win&&old==10;expected=win?Math.Min(10,expected+1):Math.Max(1,expected-1);
    s=new MarketWinStore(file);Check(s.Stage==expected&&s.CampaignComplete==finished&&s.CampaignWins==campaignBalance,"Random atomic progression/reload and signed campaign balance");
    Check(!s.Award(id,true)&&!s.Penalize(id,true)&&s.Stage==expected,"Repeated/conflicting event settles once");
   }
   s.RestartCampaign();string snapshot=File.ReadAllText(file);bool failed=false;
   using(var locked=new FileStream(file,FileMode.Open,FileAccess.Read,FileShare.None)){try{s.Award("blocked",true);}catch(IOException){failed=true;}}
   Check(failed&&s.Stage==1&&File.ReadAllText(file)==snapshot,"Disk failure may not advance only half the result");
   s.Award("blocked",true);Check(s.Stage==2,"Retry commits both WIN and stage");
   File.WriteAllText(file,"{\"schema\":2,\"wins\":-4,\"lastAwardedRound\":\"old\",\"lastSettledRound\":\"dead\",\"lastOutcome\":-1}");
   s=new MarketWinStore(file);Check(s.Error==null&&s.Stage==1&&s.Wins==-4&&s.CampaignWins==0&&!s.CampaignComplete,"Schema two migration retains history and starts fresh stage balance zero");
   s.Award("custom",false);Check(s.Stage==1&&s.Wins==-3,"Custom mode cannot advance campaign");
   string valid=File.ReadAllText(file);
   foreach(string corrupt in new[]{valid.Replace("\"stage\":1","\"stage\":0"),valid.Replace("\"stage\":1","\"stage\":11"),valid.Replace("\"stage\":1","\"stage\":1.5"),valid.Replace("\"campaignComplete\":false","\"campaignComplete\":true")}){
    File.WriteAllText(file,corrupt);s=new MarketWinStore(file);Check(s.Error!=null&&s.Stage==1&&File.ReadAllText(file)==corrupt,"Corrupt campaign state is preserved with safe fallback");
   }
   File.WriteAllText(file,"{\"schema\":2,\"wins\":-15,\"lastAwardedRound\":\"\",\"lastSettledRound\":\"old-death\",\"lastOutcome\":-1}");s=new MarketWinStore(file);
   Check(s.CampaignWins==0&&s.Wins==-15&&s.Stage==1,"Reported old minus fifteen may not leak into new run");
   s.Award("new-escape",true);s=new MarketWinStore(file);Check(s.CampaignWins==1&&s.Wins==-14&&s.Stage==2,"New escape saves independent balance");
   s.Penalize("new-death",true);Check(s.CampaignWins==0&&s.Stage==1,"Death rolls back current run only once");
   s.Penalize("floor-death",true);Check(s.CampaignWins==-1&&s.Stage==1,"New deaths retain signed WIN rule with stage floor");
   File.WriteAllText(file,"{\"schema\":3,\"wins\":-7,\"lastAwardedRound\":\"e\",\"lastSettledRound\":\"d\",\"lastOutcome\":-1,\"stage\":8,\"campaignComplete\":false}");s=new MarketWinStore(file);
   Check(s.Stage==8&&s.CampaignWins==7&&s.Wins==-7,"Existing stage progress is not reset during balance migration");
   long historical=s.Wins,currentBalance=s.CampaignWins;
   Check(s.ChangeStage("gift-down",-2)&&s.Stage==6&&s.Wins==historical&&s.CampaignWins==currentBalance,"Stage action changes only difficulty, not WIN");
   s=new MarketWinStore(file);Check(s.Stage==6&&!s.ChangeStage("gift-down",-2)&&s.Stage==6,"Stage gift replay survives reload");
   Check(s.ChangeStage("gift-up-many",1000)&&s.Stage==10&&!s.CampaignComplete,"Gift clamps to last stage without free terminal victory");
   Check(!s.ChangeStage("gift-at-cap",1)&&s.Stage==10,"Capped stage action has no restart-worthy change");
   Check(s.ChangeStage("gift-down-many",-1000)&&s.Stage==1&&s.CampaignWins==currentBalance,"Lower limit remains one");
   string unchanged=File.ReadAllText(file);failed=false;
   using(var locked=new FileStream(file,FileMode.Open,FileAccess.Read,FileShare.None)){try{s.ChangeStage("locked-stage",1);}catch(IOException){failed=true;}}
   Check(failed&&s.Stage==1&&File.ReadAllText(file)==unchanged,"Stage gift disk fault cannot partially advance");
   Check(s.ChangeStage("locked-stage",1)&&s.Stage==2,"Failed stage gift remains retryable");
   for(int n=0;n<200;n++){
    int old=s.Stage;int shift=random.Next(2)==0?1:-1;string actionId="stage-replay"+n;
    bool moved=s.ChangeStage(actionId,shift);int target=MarketDifficulty.Clamp(old+shift);
    s=new MarketWinStore(file);Check(s.Stage==target&&moved==(old!=target)&&s.CampaignWins==currentBalance,"Random stage action preserves WIN and correct bound");
    Check(!s.ChangeStage(actionId,shift)&&s.Stage==target,"Native duplicate stage action cannot move twice");
   }
   Console.WriteLine("Campaign progression, rollback, replay, persistence, migration and atomic faults: "+checks+" checks passed.");
  }
 }
}
