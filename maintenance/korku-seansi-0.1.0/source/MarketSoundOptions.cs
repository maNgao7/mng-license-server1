using System;

namespace TikMnG.Market {
 public static class MarketSoundOptions {
  public const float DefaultVolumePercent=180;
  public static void Validate(float seconds,float percent){
   if(float.IsNaN(seconds)||float.IsInfinity(seconds)||seconds<0||seconds>120)
    throw new ArgumentException("Ses süresi 0–120 saniye olmalı; 0 sesin tamamıdır.");
   if(float.IsNaN(percent)||float.IsInfinity(percent)||percent<0||percent>300)
    throw new ArgumentException("Ses düzeyi %0–300 aralığında olmalı.");
  }
  public static float Duration(float clipSeconds,float requested){
   Validate(requested,DefaultVolumePercent);
   if(float.IsNaN(clipSeconds)||float.IsInfinity(clipSeconds)||clipSeconds<=0||clipSeconds>120)
    throw new ArgumentException("Ses dosyası 0–120 saniye olmalı.");
   return requested==0?clipSeconds:requested;
  }
  public static void ValidateRange(float startSeconds,float endSeconds){
   if(float.IsNaN(startSeconds)||float.IsInfinity(startSeconds)||startSeconds<0||startSeconds>120)
    throw new ArgumentException("Ses başlangıcı 0–120 saniye olmalı.");
   if(float.IsNaN(endSeconds)||float.IsInfinity(endSeconds)||endSeconds<0||endSeconds>120)
    throw new ArgumentException("Ses bitişi 0–120 saniye olmalı; 0 dosyanın sonudur.");
   if(endSeconds>0&&startSeconds>=endSeconds)
    throw new ArgumentException("Ses başlangıcı bitişinden önce olmalı.");
  }
  public static float SegmentStart(float clipSeconds,float startSeconds,float endSeconds){
   ValidateRange(startSeconds,endSeconds);
   Duration(clipSeconds,0); // Retain the existing finite clip length limits.
   if(startSeconds>=clipSeconds)throw new ArgumentException("Ses başlangıcı dosyanın süresinden kısa olmalı.");
   return startSeconds;
  }
  public static float SegmentEnd(float clipSeconds,float startSeconds,float endSeconds){
   SegmentStart(clipSeconds,startSeconds,endSeconds);
   return endSeconds==0?clipSeconds:Math.Min(clipSeconds,endSeconds);
  }
  // Explicit duration is the total playback window. The host loops only this
  // selected span when needed, never the unselected beginning or tail.
  public static float RangeDuration(float clipSeconds,float desiredSeconds,float startSeconds,float endSeconds){
   float start=SegmentStart(clipSeconds,startSeconds,endSeconds);
   float end=SegmentEnd(clipSeconds,startSeconds,endSeconds);
   Validate(desiredSeconds,DefaultVolumePercent);
   return desiredSeconds==0?end-start:desiredSeconds;
  }
  // Keep sample gain separate from AudioSource.volume, which is clamped at 1.
  // A small soft ceiling avoids a flat clipped waveform on the loudest peaks.
  public static void Gain(float[] samples,float multiplier){
   for(int i=0;i<samples.Length;i++){
    float x=samples[i]*multiplier;
    if(float.IsNaN(x)||float.IsInfinity(x)){samples[i]=0;continue;}
    float a=Math.Abs(x);
    if(a>.9f)x=(x<0?-1:1)*(.9f+.1f*(1f-1f/(1f+(a-.9f)*10f)));
    samples[i]=x;
   }
  }
 }
}
