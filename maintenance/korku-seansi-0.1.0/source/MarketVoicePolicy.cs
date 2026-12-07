using System;

namespace TikMnG.Market {
 // Calculation gain only: microphone/audio samples are never amplified.
 internal static class MarketVoicePolicy {
  internal const float Gain = 4f, QuietDb = -52f;
  internal const double PulseInterval = .15;
  internal static float Amplify(float amplitude) {
   if (Single.IsNaN(amplitude) || Single.IsInfinity(amplitude) || amplitude <= 0f) return 0f;
   return Math.Min(1f, amplitude * Gain);
  }
  internal static float EffectiveQuiet(float nativeQuiet) { return Math.Min(nativeQuiet, QuietDb); }
  internal static float RawThreshold(float nativeQuiet) {
   return (float)Math.Pow(10, EffectiveQuiet(nativeQuiet) / 20.0) / Gain;
  }
  internal static bool Due(double now, double previous, float noise) {
   return !Double.IsNaN(now) && !Double.IsInfinity(now) && !Single.IsNaN(noise) && !Single.IsInfinity(noise) && noise > 0f && now >= previous && now - previous >= PulseInterval;
  }
  internal static bool CanHear(bool open,bool presentationSuppressed,bool talking,bool live,bool recorderActive,float rawPeak,float currentNoise){
   return open&&!presentationSuppressed&&talking&&live&&recorderActive&&Amplify(rawPeak)>0f&&
    !Single.IsNaN(currentNoise)&&!Single.IsInfinity(currentNoise)&&currentNoise>0f;
  }
 }
}
