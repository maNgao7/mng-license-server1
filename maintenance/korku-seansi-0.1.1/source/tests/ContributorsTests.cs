using System;
namespace TikMnG.Market {
 internal sealed class MarketCommand {public string id,source,sender,avatar;public int amount;}
 internal static class ContributorsTests {
  static void Check(bool value,string message){if(!value)throw new Exception(message);}
  static MarketCommand Gift(string id,string sender,string avatar=""){return new MarketCommand{id=id,source="gift",sender=sender,avatar=avatar,amount=2};}
  static void Main(){
   var model=new MarketContributors();var gift=Gift("one","@Viewer","https://p16.tiktokcdn.com/a.png");
   model.Record(gift);Check(model.SenderCount==0,"No active round cannot collect");
   model.ResetRound("r1");var local=Gift("test","local");local.source="test";model.Record(local);
   Check(model.SenderCount==0,"Test actions excluded");model.Record(gift);model.Record(gift);
   Check(model.SenderCount==1&&model.EventCount==1&&model.Snapshot()[0].Count==2,"Duplicate gift never repeats");
   model.Record(Gift("two","VIEWER"));Check(model.SenderCount==1&&model.Snapshot()[0].Count==4,"Same sender stable identity");
   Check(model.Snapshot()[0].Avatar==gift.avatar,"Missing portrait cannot erase known photo");
   var snapshot=model.Snapshot();snapshot[0].Name="mutated";
   Check(model.Snapshot()[0].Name=="viewer","Presentation cannot mutate participant identity");
   model.Record(Gift("three","second","https://evil.invalid/a.png"));
   Check(model.Snapshot()[1].Avatar=="","Untrusted portrait rejected");
   model.ResetRound("");model.ResetRound("r1");Check(model.SenderCount==2,"Transient/same round preserves death snapshot");
   model.ResetRound("r2");Check(model.SenderCount==0&&model.EventCount==0,"Fresh round clean");
   model.Record(gift);Check(model.SenderCount==1,"New-round collection independent");
   Console.WriteLine("Round gift participants, source filtering, replay, portrait preservation and snapshot checks passed.");
  }
 }
}
