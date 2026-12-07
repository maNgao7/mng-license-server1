using System;
using TikMnG.Carrot;

// Compile with the real PlantingOrder.cs only. No Unity, native calls, input,
// game launch, NearbyPlanting mocks or copies of production logic are involved.
// This verifies distance/eligibility, not native query delivery or snapshot sorting.
internal static class PlantingOrderRegression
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

    private static void Distance(string name, float expected,
        float x, float y, float z, float cx, float cy, float cz)
    {
        Equal(name, expected, PlantingOrder.DistanceSquared(x, y, z, cx, cy, cz));
    }

    private static float AdjacentPositiveFloat(float value, int direction)
    {
        int bits = BitConverter.ToInt32(BitConverter.GetBytes(value), 0);
        return BitConverter.ToSingle(BitConverter.GetBytes(bits + direction), 0);
    }

    private static void WorldCoordinates()
    {
        Equal("plant radius in world metres", 20f, PlantingOrder.Radius);
        Distance("same world point", 0f, 140, 0, 0, 140, 0, 0);
        Distance("3-4-5 beside radius140 planet", 25f, 140, 3, 4, 140, 0, 0);
        Distance("opposite planet sides", 78400f, -140, 0, 0, 140, 0, 0);
        Distance("quarter planet, unnormalized", 39200f, 0, 140, 0, 140, 0, 0);
        Distance("nonzero centre on three axes", 169f, 103, -46, 212, 100, -50, 200);
        Distance("negative coordinates", 25f, -140, -3, -4, -140, 0, 0);
        Distance("height is included in spherical query", 441f, 140, 21, 0, 140, 0, 0);
        Distance("exact diagonal20m", 400f, 152, 16, 0, 140, 0, 0);
        Distance("submetre spacing", .3125f, 140.5f, .25f, 0, 140, 0, 0);

        float quarter = PlantingOrder.DistanceSquared(0, 140, 0, 140, 0, 0);
        Equal("distant direction is not a local empty slot", false,
            PlantingOrder.Eligible(0, false, quarter));

        // Existing private worlds can be translated; subtract before squaring.
        Distance("translated3-4-5", 25f, 10140, -19997, 30004, 10140, -20000, 30000);
        float near = PlantingOrder.DistanceSquared(140, 1, 0, 140, 0, 0);
        float farther = PlantingOrder.DistanceSquared(140, 2, 0, 140, 0, 0);
        Equal("distance key increases toward farther slots", true, near < farther);
    }

    private static void RadiusBoundaries()
    {
        float insideSquared = AdjacentPositiveFloat(400f, -1);
        float outsideSquared = AdjacentPositiveFloat(400f, 1);
        Equal("just inside squared20m", true, PlantingOrder.Eligible(0, false, insideSquared));
        Equal("exact squared20m inclusive", true, PlantingOrder.Eligible(0, false, 400f));
        Equal("just outside squared20m", false, PlantingOrder.Eligible(0, false, outsideSquared));
        float insideMetres = AdjacentPositiveFloat(20f, -1);
        float outsideMetres = AdjacentPositiveFloat(20f, 1);
        Equal("just inside actual20m", true, PlantingOrder.Eligible(0, false,
            PlantingOrder.DistanceSquared(0, insideMetres, 0, 0, 0, 0)));
        Equal("just outside actual20m", false, PlantingOrder.Eligible(0, false,
            PlantingOrder.DistanceSquared(0, outsideMetres, 0, 0, 0, 0)));
        Equal("coincident empty slot", true, PlantingOrder.Eligible(0, false, 0f));
        Equal("negative zero distance", true, PlantingOrder.Eligible(0, false, -0f));
        Equal("negative squared distance", false, PlantingOrder.Eligible(0, false, -.001f));
    }

    private static void EveryNativeHpState()
    {
        // Only native HP0 is empty. HP1 is an uprooted carrot, HP200 standing,
        // HP255 reserved/unplantable, and all intermediate HP values are occupied.
        float[] distances = { 0f, .25f, 1f, 25f, 399f, 400f };
        for (int hp = 0; hp <= 255; hp++)
        {
            foreach (float squared in distances)
            {
                Equal("hp " + hp + " inside " + squared, hp == 0,
                    PlantingOrder.Eligible((byte)hp, false, squared));
                Equal("Void excluded hp " + hp + " at " + squared, false,
                    PlantingOrder.Eligible((byte)hp, true, squared));
            }
            Equal("outside radius hp " + hp, false,
                PlantingOrder.Eligible((byte)hp, false, 401f));
        }
    }

    private static void InvalidDistances()
    {
        float[] invalid = { float.NaN, float.PositiveInfinity, float.NegativeInfinity,
            float.MaxValue, -float.MaxValue, -1f, -float.Epsilon, 401f };
        foreach (float squared in invalid)
        {
            Equal("invalid empty distance " + squared, false,
                PlantingOrder.Eligible(0, false, squared));
            Equal("invalid Void distance " + squared, false,
                PlantingOrder.Eligible(0, true, squared));
        }
        float fromNaN = PlantingOrder.DistanceSquared(float.NaN, 0, 0, 140, 0, 0);
        Equal("NaN position distance", true, float.IsNaN(fromNaN));
        Equal("NaN position rejected", false, PlantingOrder.Eligible(0, false, fromNaN));
        float overflow = PlantingOrder.DistanceSquared(float.MaxValue, 0, 0, -float.MaxValue, 0, 0);
        Equal("overflow produces infinity", true, float.IsPositiveInfinity(overflow));
        Equal("overflow is outside radius", false, PlantingOrder.Eligible(0, false, overflow));
    }

    private static void SeededCoordinateExamples()
    {
        const int seed = 20261202;
        var random = new Random(seed);
        // Integer examples have exactly representable sums. Expected squared
        // lengths come from integer arithmetic, not another float implementation.
        for (int i = 0; i < 1000; i++)
        {
            int x = random.Next(-1000, 1001), y = random.Next(-1000, 1001), z = random.Next(-1000, 1001);
            int dx = random.Next(-25, 26), dy = random.Next(-25, 26), dz = random.Next(-25, 26);
            int squared = dx * dx + dy * dy + dz * dz;
            string name = "seed " + seed + " case " + i;
            float forward = PlantingOrder.DistanceSquared(x + dx, y + dy, z + dz, x, y, z);
            Equal(name + " length", (float)squared, forward);
            Equal(name + " symmetry", forward,
                PlantingOrder.DistanceSquared(x, y, z, x + dx, y + dy, z + dz));
            Equal(name + " translated", forward,
                PlantingOrder.DistanceSquared(x + dx + 2048, y + dy - 2048, z + dz + 4096,
                    x + 2048, y - 2048, z + 4096));
            Equal(name + " empty eligibility", squared <= 400,
                PlantingOrder.Eligible(0, false, forward));
            Equal(name + " Void exclusion", false, PlantingOrder.Eligible(0, true, forward));
            Equal(name + " occupied exclusion", false, PlantingOrder.Eligible(200, false, forward));
        }
    }

    private static int Main()
    {
        try
        {
            WorldCoordinates();
            RadiusBoundaries();
            EveryNativeHpState();
            InvalidDistances();
            SeededCoordinateExamples();
        }
        catch (Exception exception)
        {
            failures++;
            Console.Error.WriteLine(exception);
        }
        Console.WriteLine("PlantingOrder: {0} checks, {1} failures; pure logic only; native QA remains with main.", checks, failures);
        return failures == 0 ? 0 : 1;
    }
}
