using System;
namespace TikMnG.Market {
 internal static class SoundOptionsTests {
  static int checks;
  static void Check(bool value,string message){checks++;if(!value)throw new Exception(message);}
  static void Equal(double value,double expected){Check(Math.Abs(value-expected)<.00001,"Expected "+expected+", got "+value);}
  static void Reject(Action action){try{action();}catch(ArgumentException){checks++;return;}throw new Exception("Invalid sound option accepted");}
  static void Main(){
   Equal(MarketSoundOptions.DefaultVolumePercent,180);
   Equal(MarketSoundOptions.Duration(3.25f,0),3.25);
   Equal(MarketSoundOptions.Duration(3.25f,.75f),.75);
   Equal(MarketSoundOptions.Duration(3.25f,9),9);
   foreach(float value in new[]{-1f,121f,float.NaN,float.PositiveInfinity})Reject(()=>MarketSoundOptions.Validate(value,180));
   foreach(float value in new[]{-1f,301f,float.NaN,float.NegativeInfinity})Reject(()=>MarketSoundOptions.Validate(0,value));
   foreach(float value in new[]{0f,-1f,121f,float.NaN,float.PositiveInfinity})Reject(()=>MarketSoundOptions.Duration(value,0));
   Equal(MarketSoundOptions.SegmentStart(3.25f,0,0),0);
   Equal(MarketSoundOptions.SegmentEnd(3.25f,0,0),3.25);
   Equal(MarketSoundOptions.RangeDuration(3.25f,0,0,0),3.25);
   Equal(MarketSoundOptions.SegmentStart(3.25f,.5f,1.25f),.5);
   Equal(MarketSoundOptions.SegmentEnd(3.25f,.5f,1.25f),1.25);
   Equal(MarketSoundOptions.RangeDuration(3.25f,0,.5f,1.25f),.75);
   Equal(MarketSoundOptions.RangeDuration(3.25f,.25f,.5f,1.25f),.25);
   Equal(MarketSoundOptions.RangeDuration(3.25f,9,.5f,1.25f),9);
   Equal(MarketSoundOptions.RangeDuration(3.25f,120,.5f,1.25f),120);
   Equal(MarketSoundOptions.SegmentEnd(3.25f,2,0),3.25);
   Equal(MarketSoundOptions.RangeDuration(3.25f,0,2,0),1.25);
   Equal(MarketSoundOptions.SegmentEnd(3.25f,2,120),3.25);
   Equal(MarketSoundOptions.RangeDuration(3.25f,0,2,120),1.25);
   // Re-evaluate a saved selection against the loaded clip after replacement.
   Equal(MarketSoundOptions.RangeDuration(8,0,2,6),4);
   Equal(MarketSoundOptions.RangeDuration(4,0,2,6),2);
   Equal(MarketSoundOptions.SegmentEnd(4,2,6),4);
   Reject(()=>MarketSoundOptions.SegmentStart(2,2,6));
   Reject(()=>MarketSoundOptions.SegmentEnd(1,2,6));
   Reject(()=>MarketSoundOptions.RangeDuration(2,10,2,6));
   foreach(float clip in new[]{.5f,3.25f,120f})foreach(float desired in new[]{0f,.1f,9f,120f})
    Equal(MarketSoundOptions.RangeDuration(clip,desired,0,0),MarketSoundOptions.Duration(clip,desired));
   foreach(float invalid in new[]{-1f,121f,float.NaN,float.PositiveInfinity,float.NegativeInfinity}){
    Reject(()=>MarketSoundOptions.ValidateRange(invalid,0));
    Reject(()=>MarketSoundOptions.ValidateRange(0,invalid));
    Reject(()=>MarketSoundOptions.SegmentStart(5,invalid,0));
    Reject(()=>MarketSoundOptions.SegmentEnd(5,0,invalid));
    Reject(()=>MarketSoundOptions.RangeDuration(5,1,invalid,0));
    Reject(()=>MarketSoundOptions.RangeDuration(5,1,0,invalid));
    Reject(()=>MarketSoundOptions.RangeDuration(5,invalid,1,2));
   }
   foreach(float clip in new[]{0f,-1f,121f,float.NaN,float.PositiveInfinity,float.NegativeInfinity}){
    Reject(()=>MarketSoundOptions.SegmentStart(clip,0,0));
    Reject(()=>MarketSoundOptions.SegmentEnd(clip,0,0));
    Reject(()=>MarketSoundOptions.RangeDuration(clip,1,0,0));
   }
   foreach(float end in new[]{1f,2f}){
    Reject(()=>MarketSoundOptions.ValidateRange(2,end));
    Reject(()=>MarketSoundOptions.SegmentStart(5,2,end));
    Reject(()=>MarketSoundOptions.SegmentEnd(5,2,end));
    Reject(()=>MarketSoundOptions.RangeDuration(5,1,2,end));
   }
   MarketSoundOptions.ValidateRange(120,0);checks++;
   Reject(()=>MarketSoundOptions.SegmentStart(120,120,0));
   Reject(()=>MarketSoundOptions.RangeDuration(120,120,120,0));
   Equal(MarketSoundOptions.RangeDuration(1,0,.999f,0),.001);
   var original=new[]{-.4f,-.1f,0f,.1f,.4f};var raised=(float[])original.Clone();
   MarketSoundOptions.Gain(raised,1.8f);for(int i=0;i<raised.Length;i++)Equal(raised[i],original[i]*1.8f);
   var baseSamples=new[]{-.2f,-.1f,0f,.1f,.2f};var triple=(float[])baseSamples.Clone();
   MarketSoundOptions.Gain(triple,3f);for(int i=0;i<triple.Length;i++)Equal(triple[i],baseSamples[i]*3f);
   var muted=(float[])original.Clone();MarketSoundOptions.Gain(muted,0);foreach(var value in muted)Equal(value,0);
   var peaks=new[]{-1f,-.9f,-.5f,0f,.5f,.9f,1f,float.NaN,float.PositiveInfinity};MarketSoundOptions.Gain(peaks,3);
   foreach(var value in peaks)Check(!float.IsNaN(value)&&!float.IsInfinity(value)&&Math.Abs(value)<1,"Peak ceiling failed");
   for(int i=0;i<7;i++)Equal(peaks[i],-peaks[6-i]);
   for(int i=1;i<7;i++)Check(peaks[i]>peaks[i-1],"Gain must preserve peak ordering");
   Console.WriteLine("Sound trim range, duration, gain, mute and peak checks passed: "+checks);
  }
 }
}
