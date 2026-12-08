using System;
using TikMnG.Market;

internal static class StageTransitionTests
{
    static int checks;

    static void Check(bool condition, string message)
    {
        checks++;
        if (!condition) throw new Exception(message);
    }

    static bool Near(double a, double b) { return Math.Abs(a - b) < .0001; }

    static MarketStageTransitionModel At(int from, int to, double seconds)
    {
        MarketStageTransitionModel model = new MarketStageTransitionModel();
        model.Show(from, to);
        model.Advance(seconds);
        return model;
    }

    static void CheckDirection(int from, int to)
    {
        float direction = to > from ? 1f : -1f;
        MarketStageTransitionModel model = At(from, to, 0);
        MarketStageTransitionFrame start = model.Sample(540);
        Check(start.OldY == 0 && start.OldAlpha == 1 && start.Alpha == 1,
            "The old actual level must be visible at centre first.");
        Check(start.NewY * direction > 800 && start.NewAlpha == 0,
            "The incoming digit must start offscreen on the correct side.");
        model.Advance(.50);
        MarketStageTransitionFrame incoming = model.Sample(540);
        Check(incoming.NewY * direction > 0 && Math.Abs(incoming.NewY) < Math.Abs(start.NewY),
            "Incoming digit must visibly travel toward the old digit.");
        Check(incoming.OldY == 0 && incoming.OldAlpha == 1,
            "Old difficulty moved before contact.");
        model.Advance(MarketStageTransitionModel.ImpactSeconds - model.Elapsed);
        Check(model.Impact, "Contact was not observable.");
        MarketStageTransitionFrame contact = model.Sample(540);
        Check(contact.NewY * direction > 100 && contact.NewY * direction < 250 && contact.OldY == 0,
            "Digits must meet at the edge before the old digit is thrown.");
        model.Advance(.12);
        MarketStageTransitionFrame impact = model.Sample(540);
        Check(impact.OldY * direction < 0 && impact.NewY * direction > 0,
            "Impact must knock the old digit out in the incoming direction.");
        Check(impact.OldAlpha < 1 && impact.OldAlpha > 0 && impact.PulseAlpha > 0,
            "Impact needs a local fading departure and discreet pulse.");
        model.Advance(MarketStageTransitionModel.SettleSeconds - model.Elapsed);
        MarketStageTransitionFrame settled = model.Sample(540);
        Check(Near(settled.NewY, 0) && Near(settled.Scale, 1) && settled.OldAlpha == 0,
            "The actual level must settle at centre with the previous level gone.");
        Check(settled.NewAlpha == 1 && settled.Alpha == 1 && settled.DeltaAlpha == 1,
            "The settled positive level and actual delta must be fully legible.");
        for (int i = 0; i < 20; i++)
        {
            model.Advance(.10);
            MarketStageTransitionFrame held = model.Sample(540);
            Check(model.Active && Near(held.NewY, 0) && Near(held.Scale, 1) &&
                held.Alpha == 1 && held.NewAlpha == 1 && held.OldAlpha == 0,
                "Destination must remain still and fully readable for two seconds.");
        }
        model.Advance(.25);
        MarketStageTransitionFrame fade = model.Sample(540);
        Check(model.Active && fade.Alpha > 0 && fade.Alpha < 1,
            "Exit must fade after the reading interval.");
        model.Advance(1);
        Check(!model.Active && model.Progress == 1 && model.Sample(540).Alpha == 0,
            "Completed overlay must disappear without an extra queued animation.");
        Check(model.From == from && model.To == to && model.Starts == 1,
            "Presentation changed the accepted positive levels or restarted itself.");
    }

    static void Interruptions()
    {
        MarketStageTransitionModel model = At(2, 3, .95);
        Check(model.Show(3, 2), "New lower level rejected.");
        Check(model.Starts == 2 && model.Interrupts == 1 && model.Progress == 0 &&
            !model.Impact && model.From == 3 && model.To == 2,
            "Latest call must discard the old timeline immediately.");
        Check(model.Sample(540).OldY == 0 && model.Sample(540).NewY < 0,
            "An interrupted impact leaked direction/positions into the new animation.");
        Check(model.Show(1, 4) && model.Difference == 3 && model.Starts == 3,
            "Gift jump 1 -> 4 must show actual +3, without intermediate animations.");
        Check(model.Show(4, 1) && model.Difference == -3 && model.To == 1,
            "A drop must retain positive actual difficulty and a separate signed delta.");
        model.Advance(.3);
        double elapsed = model.Elapsed;
        Check(!model.Show(4, 4) && !model.Show(0, 2) && !model.Show(2, -1) &&
            model.Elapsed == elapsed && model.From == 4 && model.To == 1 && model.Starts == 4,
            "Invalid/no-op requests must not interrupt a real accepted change.");
        Check(model.Show(4, 1) && model.Elapsed == 0 && model.Starts == 5,
            "Identical valid requests have deterministic restart semantics.");
        model.Clear();
        Check(!model.Active && model.Progress == 0 && !model.Impact && model.Sample(540).Alpha == 0,
            "Clear must cancel immediately.");
        model.Advance(20);
        Check(!model.Active && model.Starts == 5, "Clear must not resume or replay stale work.");
        model.Clear();
        Check(model.Show(1, 2) && model.Starts == 6 && model.Interrupts == 4,
            "Reuse after repeated Clear must be clean and must not count a false interrupt.");
        for (int i = 0; i < 10000; i++) model.Show(1 + i % 9, 2 + i % 9);
        Check(model.Starts == 10006 && model.From == 1 && model.To == 2 && model.Progress == 0,
            "Burst must retain only the final exact pair in bounded state.");
        model.Advance(MarketStageTransitionModel.DurationSeconds + 1);
        model.Advance(100);
        Check(!model.Active && model.Starts == 10006, "Superseded requests replayed after latest completed.");
    }

    static void TimingAndResize()
    {
        Check(MarketStageTransitionModel.DurationSeconds >= 3.2 &&
            MarketStageTransitionModel.DurationSeconds <= 4 &&
            MarketStageTransitionModel.HoldSeconds >= 2,
            "Cinematic timing/reading budget violated.");
        MarketStageTransitionModel model = At(1, 4, .45);
        MarketStageTransitionFrame narrow = model.Sample(1800);
        MarketStageTransitionFrame wide = model.Sample(540);
        Check(narrow.NewY > wide.NewY && narrow.OldY == wide.OldY && model.Starts == 1,
            "Resize must adapt offscreen travel without restarting the transition.");
        foreach (float height in new float[] { 0, -1, 300, 540, 1800, Single.NaN, Single.PositiveInfinity })
        {
            MarketStageTransitionFrame f = model.Sample(height);
            Check(!Single.IsNaN(f.NewY) && !Single.IsInfinity(f.NewY), "Invalid viewport corrupted geometry.");
        }
        double elapsed = model.Elapsed;
        foreach (double invalid in new double[] { -1, 0, Double.NaN, Double.PositiveInfinity, Double.NegativeInfinity })
        {
            model.Advance(invalid);
            Check(model.Elapsed == elapsed && model.Active, "Invalid delta changed the timeline.");
        }
        model.Advance(Double.MaxValue);
        Check(!model.Active && model.Progress == 1, "A long stalled frame must finish, never loop/replay.");
        model.Show(1, Int32.MaxValue);
        Check(model.To == Int32.MaxValue && model.Difference == Int32.MaxValue - 1,
            "Positive level/delta were silently clamped or overflowed.");
        model.Show(Int32.MaxValue, 1);
        Check(model.Difference == 1 - Int32.MaxValue && model.To > 0,
            "Large decrease overflowed or rendered a signed actual level.");
        foreach (double rate in new double[] { 15, 30, 60, 144 })
        {
            model.Show(2, 3);
            double previousProgress = 0;
            int frames = 0;
            while (model.Active && frames++ < 1000)
            {
                model.Advance(1 / rate);
                MarketStageTransitionFrame f = model.Sample(540);
                Check(model.Progress >= previousProgress && model.Progress <= 1 &&
                    f.Alpha >= 0 && f.Alpha <= 1 && f.PulseAlpha >= 0 && f.PulseAlpha <= .25f &&
                    f.ParticleAlpha >= 0 && f.ParticleAlpha <= .45f,
                    "Variable frame rate caused time reversal, flashing or an unbounded opacity.");
                previousProgress = model.Progress;
            }
            Check(!model.Active && frames / rate >= 3.2 && frames / rate <= 4,
                "Duration changed with frame rate.");
        }
        model = At(2, 3, .95);
        MarketStageTransitionFrame direct = model.Sample(540);
        MarketStageTransitionModel stepped = At(2, 3, 0);
        for (int i = 0; i < 95; i++) stepped.Advance(.01);
        MarketStageTransitionFrame split = stepped.Sample(540);
        Check(Near(direct.OldY, split.OldY) && Near(direct.NewY, split.NewY) &&
            Near(direct.Pulse, split.Pulse), "Frame partition changed the deterministic choreography.");
    }

    static void Main()
    {
        MarketStageTransitionModel empty = new MarketStageTransitionModel();
        Check(!empty.Active && empty.Starts == 0 && empty.Sample(540).Alpha == 0,
            "Initialization must not invent an animation.");
        for (int from = 1; from <= 10; from++)
            for (int to = 1; to <= 10; to++)
                if (from != to) CheckDirection(from, to);
        Interruptions();
        TimingAndResize();
        Console.WriteLine("Stage transition timing, collision, +/- delta, latest-wins, clear and resize: " +
            checks + " checks passed (pure model; not native rendering).");
    }
}
