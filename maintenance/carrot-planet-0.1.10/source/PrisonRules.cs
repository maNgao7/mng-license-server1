using System;

namespace TikMnG.Carrot {
 public sealed class PrisonClock {
  public const double MaximumSeconds = Int32.MaxValue;
  public double Remaining { get; private set; }
  public bool Active { get { return Remaining > 0; } }
  public long DisplaySeconds { get { return (long)Math.Ceiling(Remaining); } }

  public void Restore(double seconds) {
   if (Double.IsNaN(seconds) || Double.IsInfinity(seconds) || seconds < 0 || seconds > MaximumSeconds)
    throw new ArgumentOutOfRangeException("seconds");
   Remaining = seconds;
  }
  public void Add(int seconds) {
   if (seconds < 1 || Remaining > MaximumSeconds - seconds) throw new ArgumentOutOfRangeException("seconds");
   Remaining += seconds;
  }
  public double Release(int seconds) {
   if (seconds < 1) throw new ArgumentOutOfRangeException("seconds");
   double removed = Math.Min(Remaining, seconds);
   Remaining -= removed;
   return removed;
  }
  public void Advance(double seconds) {
   if (Double.IsNaN(seconds) || Double.IsInfinity(seconds) || seconds < 0) throw new ArgumentOutOfRangeException("seconds");
   Remaining = Math.Max(0, Remaining - seconds);
  }
 }

 // Bounds use the planet's radial up axis. Positions inside the cage and
 // tangential velocity at a wall remain native, including jump and gravity.
 public sealed class PrisonBounds {
  public const float HalfWidth = 1.35f, MinimumHeight = -.15f, MaximumHeight = 1.25f;
  public readonly float[] Origin, Right, Up, Forward;
  public PrisonBounds(float[] origin) {
   if (origin == null || origin.Length != 3) throw new ArgumentException("Prison origin requires three coordinates.");
   foreach (float value in origin)
    if (Single.IsNaN(value) || Single.IsInfinity(value) || Math.Abs(value) > 100000) throw new ArgumentException("Invalid prison coordinate.");
   Origin = (float[])origin.Clone();
   float length = (float)Math.Sqrt(Dot(origin, origin));
   if (length < 1) throw new ArgumentException("Prison requires a planet position.");
   Up = new[] { origin[0] / length, origin[1] / length, origin[2] / length };
   float[] hint = Math.Abs(Up[2]) < .95f ? new[] { 0f, 0f, 1f } : new[] { 1f, 0f, 0f };
   Right = Cross(Up, hint);
   length = (float)Math.Sqrt(Dot(Right, Right));
   for (int i = 0; i < 3; i++) Right[i] /= length;
   Forward = Cross(Right, Up);
  }
  static float Dot(float[] a, float[] b) { return a[0]*b[0] + a[1]*b[1] + a[2]*b[2]; }
  static float[] Cross(float[] a, float[] b) {
   return new[] { a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0] };
  }
  public bool Limit(float[] position, float[] velocity) {
   bool limited = LimitAxis(position, velocity, Right, -HalfWidth, HalfWidth);
   limited |= LimitAxis(position, velocity, Forward, -HalfWidth, HalfWidth);
   limited |= LimitAxis(position, velocity, Up, MinimumHeight, MaximumHeight);
   return limited;
  }
  bool LimitAxis(float[] position, float[] velocity, float[] axis, float minimum, float maximum) {
   float distance = 0;
   for (int i = 0; i < 3; i++) distance += (position[i] - Origin[i]) * axis[i];
   float clamped = Math.Max(minimum, Math.Min(maximum, distance));
   if (clamped == distance) return false;
   float speed = Dot(velocity, axis);
   bool outward = distance < minimum ? speed < 0 : speed > 0;
   for (int i = 0; i < 3; i++) {
    position[i] += (clamped - distance) * axis[i];
    if (outward) velocity[i] -= speed * axis[i];
   }
   return true;
  }
 }
}
