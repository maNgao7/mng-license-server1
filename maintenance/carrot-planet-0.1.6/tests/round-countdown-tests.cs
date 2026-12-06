using System;
using TikMnG.Carrot;

// Compile with the real RoundCountdown.cs using absolute Framework csc paths.
// Deterministic supplied times only: no sleeping, game, native hooks or LIVE.
internal static class RoundCountdownRegression
{
    private static int checks, failures;

    private struct Step
    {
        internal long World;
        internal bool Ready;
        internal int Remaining, Expected;
        internal double Now;

        internal Step(long world, bool ready, int remaining, double now, int expected)
        {
            World = world; Ready = ready; Remaining = remaining; Now = now; Expected = expected;
        }
    }

    private static void Equal(string name, int expected, int actual)
    {
        checks++;
        if (expected == actual) return;
        failures++;
        Console.Error.WriteLine("FAIL {0}: expected {1}, got {2}", name, expected, actual);
    }

    private static void Sequence(string name, params Step[] steps)
    {
        var countdown = new RoundCountdown();
        for (int i = 0; i < steps.Length; i++)
        {
            Step step = steps[i];
            Equal(name + " step " + i, step.Expected,
                countdown.Read(step.World, step.Ready, step.Remaining, step.Now));
        }
    }

    private static void Prerequisites()
    {
        Sequence("ready world must first observe positive stock",
            new Step(0, true, 5, 0, -1),       // No world cannot arm.
            new Step(0, true, 0, 1, -1),
            new Step(7, false, 5, 2, -1),      // Loading stock cannot arm.
            new Step(7, true, 0, 3, -1),
            new Step(7, true, 0, 30, -1),      // Waiting empty never starts.
            new Step(7, true, 1, 31, -1),
            new Step(7, false, 0, 32, -1),     // Unready zero cannot start.
            new Step(7, true, 0, 33, 10),
            new Step(7, false, 0, 34, -1));    // Unready world cannot present a countdown.
    }

    private static void Timing()
    {
        var countdown = new RoundCountdown();
        Equal("positive stock arms without starting", -1, countdown.Read(1, true, 100, 0));
        // Empty at t=100 starts at 10; every second boundary is checked on both sides.
        for (int second = 0; second <= 10; second++)
        {
            Equal("whole elapsed second " + second, 10 - second,
                countdown.Read(1, true, 0, 100 + second));
            if (second < 10)
                Equal("before next second " + second, 10 - second,
                    countdown.Read(1, true, 0, 100 + second + .999));
        }
        Equal("repeated completion does not restart", 0, countdown.Read(1, true, 0, 110));
        Equal("completed countdown saturates at zero", 0, countdown.Read(1, true, 0, 1000));
    }

    private static void PlantingCancels()
    {
        Sequence("positive planted stock cancels and resets the full ten seconds",
            new Step(7, true, 1, 0, -1),
            new Step(7, true, 0, 1, 10),
            new Step(7, true, 0, 5, 6),
            new Step(7, true, 3, 6, -1),
            new Step(7, true, 2, 50, -1),
            new Step(7, true, 0, 51, 10),
            new Step(7, true, 0, 56, 5),
            new Step(7, true, 1, 57, -1),
            new Step(7, true, 0, 58, 10),
            new Step(7, true, 0, 68, 0),
            new Step(7, true, 5, 69, -1),      // A finished round can arm again after planting.
            new Step(7, true, 0, 70, 10));
    }

    private static void WorldChangesReset()
    {
        Sequence("world identity resets both arming and active countdown",
            new Step(11, true, 1, 0, -1),
            new Step(22, true, 0, 1, -1),      // Another world's positive stock cannot arm this one.
            new Step(22, true, 2, 2, -1),
            new Step(22, true, 0, 3, 10),
            new Step(22, true, 0, 7, 6),
            new Step(33, true, 0, 8, -1),
            new Step(22, true, 0, 9, -1),      // Returning does not resume the previous countdown.
            new Step(22, true, 3, 10, -1),
            new Step(22, true, 0, 11, 10),
            new Step(0, true, 100, 12, -1),    // Leaving resets even if stale stock is supplied.
            new Step(22, true, 0, 13, -1),
            new Step(22, true, 1, 14, -1),
            new Step(22, true, 0, 15, 10),
            new Step(33, false, 1, 16, -1),    // World changes reset even while loading.
            new Step(33, true, 0, 17, -1),
            new Step(33, true, 1, 18, -1),
            new Step(33, true, 0, 19, 10),
            new Step(44, true, 3, 20, -1),     // A new ready world may arm on its first positive sample.
            new Step(44, true, 0, 21, 10));
    }

    private static void PendingPlantCancels()
    {
        var countdown = new RoundCountdown();
        Equal("pending without positive stock cannot arm", -1, countdown.Read(1, true, 0, 0, true));
        Equal("empty after unarmed pending cannot start", -1, countdown.Read(1, true, 0, 1));
        Equal("million actual stock arms", -1, countdown.Read(1, true, 1000000, 2));
        Equal("empty starts ten", 10, countdown.Read(1, true, 0, 3));
        Equal("countdown progresses", 1, countdown.Read(1, true, 0, 12));
        Equal("pending planting at deadline cancels before win", -1, countdown.Read(1, true, 0, 13, true));
        Equal("pending held for long time cannot win", -1, countdown.Read(1, true, 0, 1000, true));
        Equal("pending cleared restarts full duration", 10, countdown.Read(1, true, 0, 1001));
        Equal("loading cancels elapsed time", -1, countdown.Read(1, false, 0, 1009));
        Equal("ready again restarts full duration", 10, countdown.Read(1, true, 0, 1010));
        countdown.Reset();
        Equal("explicit fresh round cannot reuse old arming", -1, countdown.Read(1, true, 0, 2000));
    }

    public static int Main()
    {
        try { Prerequisites(); Timing(); PlantingCancels(); WorldChangesReset(); PendingPlantCancels(); }
        catch (Exception error) { failures++; Console.Error.WriteLine(error); }
        Console.WriteLine("CARROT_ROUND_COUNTDOWN checks={0} failures={1}", checks, failures);
        return failures == 0 ? 0 : 1;
    }
}
