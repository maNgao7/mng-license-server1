using System;
namespace TikMnG.Market {
 // Presentation timing only: never owns or changes health, catches or gifts.
 public sealed class MarketHealthEffectState {
  int previous=-1;double healedAt=Double.NegativeInfinity;
  public const double HealSeconds=.65;
  public float Blood {get;private set;}
  public float Healing {get;private set;}
  public int HealStarts {get;private set;}
  public void Reset(){previous=-1;healedAt=Double.NegativeInfinity;Blood=Healing=0;}
  public void Observe(int lives,int capacity,bool visible,double now){
   if(capacity<1||lives<0||lives>capacity||Double.IsNaN(now)||Double.IsInfinity(now)||now<0)throw new ArgumentOutOfRangeException();
   if(previous>=0&&lives>previous&&previous>0&&visible){healedAt=now;HealStarts++;}
   previous=lives;
   if(!visible||lives==0){Blood=Healing=0;healedAt=Double.NegativeInfinity;return;}
   Blood=(float)(1.0-(double)lives/capacity);
   Healing=(float)Math.Max(0,Math.Min(1,1-(now-healedAt)/HealSeconds));
  }
 }
}
