using System;
namespace TikMnG.Market {
 internal static class ReverseMouseTests {
  static int checks;
  static void Equal(double actual,double expected){checks++;if(Math.Abs(actual-expected)>.000001)throw new Exception("Expected "+expected+", got "+actual);}
  static void MustThrow(Action action){checks++;try{action();}catch(ArgumentException){return;}throw new Exception("Invalid input accepted");}
  static void Main(){
   var effect=new ReverseMouseEffect();Equal(effect.Remaining(10),0);
   effect.Extend("gift-a",10,10);Equal(effect.Remaining(13),7);
   effect.Extend("gift-a",10,13);Equal(effect.Remaining(13),7);Equal(effect.Count,1);
   effect.Extend("gift-b",5,13);Equal(effect.Remaining(13),12);Equal(effect.Count,2);
   Equal(effect.Remaining(24.999),.001);Equal(effect.Remaining(25),0);
   effect.Extend("gift-a",10,30);Equal(effect.Remaining(30),0); // Replay after expiry.
   effect.Extend("like-new-threshold",3,30);Equal(effect.Remaining(30),3);
   effect.Reset();Equal(effect.Remaining(30),0);
   effect.Extend("like-new-threshold",3,30);Equal(effect.Remaining(30),0); // IDs survive round reset.
   effect.Extend("follow",2,31);Equal(effect.Remaining(31),2);
   Equal(effect.Remaining(30),2);Equal(effect.Remaining(33),0); // Backward clocks cannot add time.
   effect.Extend("paused-timescale",4,100);Equal(effect.Remaining(104),0); // No deltaTime/timeScale dependency.
   MustThrow(()=>effect.Extend("bad",0,104));MustThrow(()=>effect.Extend("bad",1000001,104));
   MustThrow(()=>effect.Remaining(double.NaN));MustThrow(()=>effect.Remaining(double.PositiveInfinity));
   var random=new Random(5603940);double end=0,clock=0;effect=new ReverseMouseEffect();
   for(int i=0;i<5000;i++){
    clock+=random.NextDouble()*5;int seconds=random.Next(1,3601);string id="gift-"+i;
    effect.Extend(id,seconds,clock);end=Math.Max(clock,end)+seconds;Equal(effect.Remaining(clock),end-clock);
    effect.Extend(id,seconds,clock);Equal(effect.Remaining(clock),end-clock);
    if(i%17==0){effect.Reset();end=clock;Equal(effect.Remaining(clock),0);effect.Extend(id,seconds,clock);Equal(effect.Remaining(clock),0);}
   }
   Console.WriteLine("Reverse mouse monotonic/dedupe/reset checks passed: "+checks);
  }
 }
}
