using System;
namespace TikMnG.Market {
 static class NotificationModelTests {
  static int checks;
  static void Check(bool ok,string message){if(!ok)throw new Exception(message);checks++;}
  static int Main(){
   var model=new MarketActionNotificationModel();
   var one=model.Show("sound",0,.4,false,true);model.End("sound",.4);model.Tick(1.999);
   Check(one.Active,"short sound keeps two-second notice");model.Tick(2);Check(!one.Active,"short notice expires");
   one=model.Show("long",2,10,false,true);model.Tick(5);Check(one.Active,"long sound stays visible");
   model.Show("long",5,8,false,true);Check(model.Count==1&&model.Upserts==1,"next sound unit upserts its own card");
   model.End("long",7);Check(!one.Active,"stop ends sound notice after minimum duration");
   var reverse=model.Show("reverse",8,20,true,false);
   for(int i=0;i<20;i++)model.Show("instant"+i,8+i*.01,2,false,false);
   Check(model.Count==5&&reverse.Active,"reverse stays pinned within five-card total");
   var latest=model.Show("newreverse",9,30,true,false);Check(Object.ReferenceEquals(reverse,latest)&&reverse.Id=="newreverse","new sender replaces reverse card");
   model.SyncReverse(29,10);Check(Math.Abs(model.Remaining(reverse,10)-29)<.001,"authoritative countdown does not double seconds");
   model.SyncReverse(0,39);Check(!reverse.Active,"zero effect clears profile");
   model.SyncReverse(10,40);Check(!reverse.Active,"getter cannot resurrect old sender");
   model.ClearRound();Check(model.Count==0,"round reset clears every card");
   var text=MarketNotificationText.Clean("\n@Çağrı\u202e\t","");Check(text=="@Çağrı","sender controls sanitized");
   string unicode="👨‍👩‍👧‍👦 Çağrı uzunisim";
   var cut=MarketNotificationText.Fit(unicode,12,s=>s.Length);Check(cut.EndsWith("…")&&!cut.Contains("\uFFFD"),"unicode truncates with ellipsis");
   Check(MarketNotificationText.Initials("  Ahmet Can ")=="AC","initials fallback");
   Console.WriteLine("Notification lifetimes, newest cards, reverse countdown and text checks passed: "+checks);return 0;
  }
 }
}
