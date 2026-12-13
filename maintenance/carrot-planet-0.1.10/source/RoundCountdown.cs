using System;
namespace TikMnG.Carrot {
 // Pure controller: only a ready world observed with carrots can finish.
 public sealed class RoundCountdown {
  long world;bool armed;double started=-1;
  public void Reset(){world=0;armed=false;started=-1;}
  public int Read(long current,bool ready,int remaining,double now,bool pendingPlant=false){
   if(world!=current){world=current;armed=false;started=-1;}
   if(current==0||!ready){started=-1;return -1;}
   if(remaining>0){armed=true;started=-1;return -1;}
   if(pendingPlant){started=-1;return -1;}
   if(!armed)return -1;
   if(started<0)started=now;
   return Math.Max(0,10-(int)Math.Max(0,now-started));
  }
 }
}
