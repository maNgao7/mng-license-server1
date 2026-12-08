using System;

namespace TikMnG.Market
{
    // Presentation time only. The host commits the actual positive stages first.
    internal sealed class MarketStageTransitionModel
    {
        internal const double ImpactSeconds = .78;
        internal const double SettleSeconds = 1.14;
        internal const double HoldSeconds = 2.10;
        internal const double FadeSeconds = .36;
        internal const double DurationSeconds = SettleSeconds + HoldSeconds + FadeSeconds;
        internal const float ContactY = 188f;

        internal bool Active { get; private set; }
        internal int From { get; private set; }
        internal int To { get; private set; }
        internal long Starts { get; private set; }
        internal long Interrupts { get; private set; }
        internal double Elapsed { get; private set; }
        internal int Difference { get { return To - From; } }
        internal float Progress { get { return (float)(Elapsed / DurationSeconds); } }
        internal bool Impact { get { return Active && Elapsed >= ImpactSeconds; } }

        // Latest valid call replaces everything immediately, including identical
        // pairs. No queue, inferred intermediate levels, or stale completion.
        // No-op/invalid calls leave an already accepted presentation alone.
        internal bool Show(int from, int to)
        {
            if (from <= 0 || to <= 0 || from == to) return false;
            if (Active) Interrupts++;
            From = from;
            To = to;
            Starts++;
            Elapsed = 0;
            Active = true;
            return true;
        }

        internal void Advance(double unscaledSeconds)
        {
            if (!Active || Double.IsNaN(unscaledSeconds) ||
                Double.IsInfinity(unscaledSeconds) || unscaledSeconds <= 0) return;
            Elapsed = Math.Min(DurationSeconds, Elapsed + unscaledSeconds);
            if (Elapsed >= DurationSeconds) Active = false;
        }

        internal void Clear()
        {
            Active = false;
            Elapsed = 0;
            // Preserve last accepted levels/counters for diagnostics, never replay.
        }

        internal MarketStageTransitionFrame Sample(float viewportHalfHeight)
        {
            MarketStageTransitionFrame f = new MarketStageTransitionFrame();
            if (!Active) return f;
            float direction = To > From ? 1f : -1f;
            if (Single.IsNaN(viewportHalfHeight) || Single.IsInfinity(viewportHalfHeight))
                viewportHalfHeight = 540f;
            float outside = Math.Max(540f, viewportHalfHeight) + 360f;
            float approach = Range(Elapsed, .16, ImpactSeconds);
            float settle = Range(Elapsed, ImpactSeconds, SettleSeconds);
            float exit = Range(Elapsed, ImpactSeconds, ImpactSeconds + .46);
            float pulse = Range(Elapsed, ImpactSeconds, ImpactSeconds + .68);
            // Acceleration into contact, then a single cushioned landing. Motion
            // is in canvas pixels; resizing recomputes the offscreen endpoints.
            f.NewY = direction * (Elapsed < ImpactSeconds ?
                outside + (ContactY - outside) * approach * approach :
                ContactY * (1f - Smooth(settle)));
            f.OldY = -direction * outside * exit * (.55f + .45f * exit);
            f.OldAlpha = 1f - Range(Elapsed, ImpactSeconds, ImpactSeconds + .30);
            f.NewAlpha = Range(Elapsed, .10, .30);
            f.Alpha = 1f - Smooth(Range(Elapsed, SettleSeconds + HoldSeconds, DurationSeconds));
            f.Scale = 1f + .055f * (float)Math.Sin(Math.PI * settle);
            f.OldRotation = direction * 9f * exit;
            f.DeltaAlpha = Smooth(settle);
            f.Pulse = pulse;
            f.PulseAlpha = .24f * (float)Math.Sin(Math.PI * pulse);
            f.ParticleAlpha = .44f * Range(Elapsed, ImpactSeconds, ImpactSeconds + .05) *
                (1f - pulse) * (1f - pulse);
            f.ContactY = direction * 78f;
            return f;
        }

        static float Range(double value, double start, double end)
        {
            return (float)Math.Max(0, Math.Min(1, (value - start) / (end - start)));
        }

        static float Smooth(float t) { return t * t * (3f - 2f * t); }
    }

    // A value snapshot: sampling/updating does not allocate managed objects.
    internal struct MarketStageTransitionFrame
    {
        internal float OldY, NewY, OldAlpha, NewAlpha, Alpha, Scale;
        internal float OldRotation, DeltaAlpha, Pulse, PulseAlpha, ParticleAlpha, ContactY;
    }
}
