using System;
using TikMnG.Carrot;

// Compiled together with the real ModRules.cs by the installed Framework csc.
// Expected values are product examples, independent of HarvestTools at runtime.
internal static class RulesRegression
{
    private static int checks;
    private static int failures;

    private static void Equal<T>(string name, T expected, T actual)
    {
        checks++;
        if (!Object.Equals(expected, actual))
        {
            failures++;
            Console.Error.WriteLine("FAIL {0}: expected {1}, got {2}", name, expected, actual);
        }
    }

    private static void Next(string name, int tool, int direction, int steps, int expected)
    {
        Equal(name, expected, ModRules.NextTool(tool, direction, steps));
    }

    private static void KnownSequence()
    {
        Equal("exact five harvest tool IDs; Flamer retired", "0,1,2,3,4", String.Join(",", ModRules.HarvestTools));
        int current = 0;
        int[] upgrade = { 1, 2, 3, 4, 4 };
        for (int i = 0; i < upgrade.Length; i++)
        {
            current = ModRules.NextTool(current, 1, 1);
            Equal("upgrade sequence " + i, upgrade[i], current);
        }
        int[] downgrade = { 3, 2, 1, 0, 0 };
        for (int i = 0; i < downgrade.Length; i++)
        {
            current = ModRules.NextTool(current, -1, 1);
            Equal("downgrade sequence " + i, downgrade[i], current);
        }
    }

    private static void ClampsAndDirection()
    {
        // tool, direction, requested steps, expected tool.
        int[,] cases = {
            { 0, 1, Int32.MinValue, 1 },
            { 2, 1, 0, 3 },
            { 2, -1, -27, 1 },
            { 3, -1, 0, 2 },
            { 0, 1, 2, 2 },
            { 3, -1, 2, 1 },
            { 0, 1, 3, 3 },
            { 3, -1, 3, 0 },
            { 1, 1, 4, 4 },
            { 2, -1, 4, 0 },
            { 1, 1, 5, 4 },
            { 2, -1, 5, 0 },
            { 0, 1, Int32.MaxValue, 4 },
            { 4, -1, Int32.MaxValue, 0 },
            { 4, 1, Int32.MinValue, 4 },
            { 0, -1, Int32.MaxValue, 0 },
            { 1, 0, 1, 2 },
            { 1, Int32.MaxValue, 2, 3 },
            { 3, Int32.MinValue, 2, 1 }
        };
        for (int i = 0; i < cases.GetLength(0); i++)
            Next("clamp/direction " + i, cases[i, 0], cases[i, 1], cases[i, 2], cases[i, 3]);
    }

    private static void NonHarvestSelection()
    {
        // Unknown IDs start at paws. Retired Flamer/9 instead starts at Launcher/3.
        int[] tools = { 5, 6, 7, 8, -1, 10, Int32.MinValue, Int32.MaxValue };
        foreach (int tool in tools)
        {
            Next("nonharvest down " + tool, tool, -1, 1, 0);
            Next("nonharvest up " + tool, tool, 1, 1, 1);
            Next("nonharvest two steps " + tool, tool, 1, 2, 2);
            Next("nonharvest maximum steps " + tool, tool, 1, Int32.MaxValue, 4);
        }
        // direction, requested steps, expected tool; never select retired ID 9.
        int[,] retired = {
            { 1, 1, 4 }, { -1, 1, 2 }, { 0, 1, 4 },
            { -1, 2, 1 }, { -1, Int32.MaxValue, 0 }
        };
        for (int i = 0; i < retired.GetLength(0); i++)
            Next("retired Flamer fallback " + i, 9, retired[i, 0], retired[i, 1], retired[i, 2]);
    }

    private static void AutoSellGuards()
    {
        int[] carried = { Int32.MinValue, -1, 0, 1, Int32.MaxValue };
        // Every boolean combination, including each individual missing guard.
        for (int mask = 0; mask < 8; mask++)
            foreach (int count in carried)
                Equal("auto-sell mask=" + mask + " carried=" + count,
                    (mask & 3) == 3 && count > 0,
                    ModRules.CanAutoSell((mask & 1) != 0, (mask & 2) != 0, (mask & 4) != 0, count));
    }

    private static void ExactCredit()
    {
        // Every kind/multiplier/bonus value yields exactly the actual count.
        double[] values = { -1, 0, 1, 2.75, 1000000, Double.NaN, Double.PositiveInfinity };
        foreach (int count in new[] { 1, 7, Int32.MaxValue })
            foreach (double value in values)
                foreach (bool earned in new[] { false, true })
                    Equal("count owns credit", (double)count, ModRules.NormalizeCredit(value, count, earned));
        foreach (double value in values)
            Equal("countless earned bonus", value == -1 ? -1d : 0d, ModRules.NormalizeCredit(value, 0, true));
        foreach (double value in new[] { -50d, 0d, 75d })
            Equal("native cost/refund", value, ModRules.NormalizeCredit(value, 0, false));
    }

    private static void Run(string name, Action test)
    {
        int before = checks, failedBefore = failures;
        try { test(); }
        catch (Exception error)
        {
            failures++;
            Console.Error.WriteLine("FAIL {0}: {1}", name, error);
        }
        Console.WriteLine("{0}: checks={1}, failures={2}", name, checks - before, failures - failedBefore);
    }

    public static int Main()
    {
        Run("known harvest sequence and endpoint saturation", KnownSequence);
        Run("step clamps and direction extremes", ClampsAndDirection);
        Run("special/nonharvest selection", NonHarvestSelection);
        Run("all auto-sell guards", AutoSellGuards);
        Run("exact native credit and no earned bonuses", ExactCredit);
        Console.WriteLine("CARROT_RULES checks={0} failures={1}", checks, failures);
        return failures == 0 ? 0 : 1;
    }
}
