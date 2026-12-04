using System;

namespace TikMnG.Carrot {
 internal static class PrisonLatch {
  internal const int SampleRate = 24000;

  // The short sliding bolt is followed by a lower metal strike as the latch seats.
  internal static float[] Samples() {
   var samples = new float[SampleRate * 26 / 100];
   var random = new Random(3182);
   double lastNoise = 0;
   for (int i = 0; i < samples.Length; i++) {
    double t = (double)i / SampleRate;
    double noise = random.NextDouble() * 2 - 1;
    double slide = .17 * (noise - lastNoise) * Math.Exp(-53*t);
    lastNoise = noise;
    double strike = 0, elapsed = t - .055;
    if (elapsed >= 0) {
     double phase = 2 * Math.PI * elapsed;
     strike = .31 * Math.Sin(phase * 530) * Math.Exp(-37*elapsed)
            + .23 * Math.Sin(phase * 1511) * Math.Exp(-49*elapsed)
            + .12 * Math.Sin(phase * 2827) * Math.Exp(-74*elapsed)
            + .26 * noise * Math.Exp(-142*elapsed);
    }
    double fade = Math.Min(1, Math.Min(i, samples.Length - 1 - i) / 24.0);
    samples[i] = (float)((slide + strike) * fade);
   }
   return samples;
  }
 }
}
