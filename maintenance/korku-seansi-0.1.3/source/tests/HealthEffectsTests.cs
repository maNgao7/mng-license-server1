using System;
namespace TikMnG.Market {
 internal static class HealthEffectsTests {
  static int checks;
  static void Check(bool value,string message){checks++;if(!value)throw new Exception(message);}
  static void Main(){
   var health=new SurvivalHealth();var effect=new MarketHealthEffectState();
   effect.Observe(health.Lives,health.Capacity,true,0);Check(effect.Blood==0&&effect.Healing==0,"Entry invented damage or healing");
   health.Hit(1);effect.Observe(health.Lives,health.Capacity,true,1);float first=effect.Blood;
   Check(first>0&&effect.Healing==0,"Native first hit missing blood");
   health.Hit(5);effect.Observe(health.Lives,health.Capacity,true,5);Check(effect.Blood>first,"One life must show more blood than two");
   health.Remove(100,6);effect.Observe(health.Lives,health.Capacity,true,6);Check(health.Lives==1&&effect.HealStarts==0,"Ignored last-life gift invented an effect");
   health.Add(1);effect.Observe(health.Lives,health.Capacity,true,7);Check(effect.Healing==1&&effect.Blood==first&&effect.HealStarts==1,"Healing needs a brief glow and less blood");
   effect.Observe(health.Lives,health.Capacity,true,7.3);Check(effect.Healing>0&&effect.Healing<1&&effect.HealStarts==1,"Healing must fade without restarting each frame");
   effect.Observe(health.Lives,health.Capacity,true,7.66);Check(effect.Healing==0,"Green glow overstayed 650 milliseconds");
   effect.Reset();health.Reset();effect.Observe(3,3,true,8);Check(effect.Healing==0&&effect.Blood==0,"New round looked like a healing gift");
   health.Add(1);effect.Observe(health.Lives,health.Capacity,true,9);Check(effect.Healing==1&&effect.Blood==0,"Adding a life at full health must glow too");
   effect.Observe(4,4,false,9.1);Check(effect.Healing==0&&effect.Blood==0,"Menus/death must hide screen effects");
   effect.Observe(4,4,true,9.2);Check(effect.Healing==0,"Closing menu replayed old healing");
   effect.Observe(0,4,true,10);Check(effect.Blood==0&&effect.Healing==0,"Death title must remain clear");
   effect.Reset();effect.Observe(1000000,1000000,true,11);Check(effect.Blood==0&&effect.Healing==0,"Large valid life counts corrupted presentation");
   foreach(double invalid in new[]{Double.NaN,Double.PositiveInfinity,-1}){bool rejected=false;try{effect.Observe(1,3,true,invalid);}catch(ArgumentOutOfRangeException){rejected=true;}Check(rejected,"Invalid time accepted");}
   Console.WriteLine("Blood/healing timing, round, menu, gift floor and native-hit isolation: "+checks+" checks passed.");
  }
 }
}
