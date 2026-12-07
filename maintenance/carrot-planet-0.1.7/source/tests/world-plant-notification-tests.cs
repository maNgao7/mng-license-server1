using System;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using TikMnG.Carrot;

// Real WorldSetup.OnHp with existing offline plot/transport doubles. The fake
// cleanup records the post-native sector count, exactly what Planted consumes.
internal static class WorldPlantNotificationRegression
{
    static int checks;
    static readonly BindingFlags Private = BindingFlags.Static | BindingFlags.NonPublic;
    static void Check(bool ok, string label) { checks++; if (!ok) throw new Exception(label); }
    static void Hp(int index, byte hp)
    {
        typeof(WorldSetup).GetMethod("OnHp", Private).Invoke(null, new object[] { NativeRuntime.Current, index, hp, IntPtr.Zero });
    }
    public static int Main(string[] args)
    {
        try
        {
            typeof(RoundRefillRegression).GetField("qaRoot", Private).SetValue(null, args[0]);
            typeof(RoundRefillRegression).GetMethod("Setup", Private).Invoke(null, new object[] { "plant-notification", false });
            int calls = 0, observed = 1300, active = 2;
            NativeSectorCleanup.Growth = delegate(IntPtr field, int sector)
            {
                calls++;
                Check(field == NativeRuntime.Current && sector == 2, "notification targets the actual grown sector");
                observed = Marshal.ReadInt32(RoundRefillRegression.Grown, 32 + sector * 4);
                Check(observed == 1, "cleanup observes post-originalHp growth, not stale zero/1300");
                if (active == sector) active = -1;
            };
            Hp(2 * RoundRefillRegression.Per + 5, 200);
            Check(calls == 1 && observed == 1 && active == -1, "new gift resets stale cleanup observation and cancels active sector cleanup");
            Hp(2 * RoundRefillRegression.Per + 5, 100);
            Hp(2 * RoundRefillRegression.Per + 5, 100);
            Check(calls == 1, "damage and repeated HP do not notify planting");
            Hp(2 * RoundRefillRegression.Per + 6, 255);
            Check(calls == 1, "native void/footprint transition is not planting");
            typeof(WorldSetup).GetField("stage", Private).SetValue(null, Enum.Parse(typeof(WorldSetup).GetField("stage", Private).FieldType, "Applying"));
            Hp(2 * RoundRefillRegression.Per + 7, 200);
            Check(calls == 1, "initialization/refill does not notify cleanup");
            Console.WriteLine("CARROT_WORLD_PLANT_NOTIFICATION checks={0} failures=0", checks);
            return 0;
        }
        catch (Exception error) { Console.Error.WriteLine(error); return 1; }
        finally
        {
            NativeSectorCleanup.Growth = null;
            typeof(RoundRefillRegression).GetMethod("Reset", Private).Invoke(null, null);
        }
    }
}
