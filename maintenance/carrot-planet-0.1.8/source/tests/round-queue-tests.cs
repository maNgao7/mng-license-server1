using System;
using System.Collections.Generic;
using System.Reflection;
using System.Text.Json;
using TikMnG.Carrot;

// Real compiled production GameControl, only pure queue/capture/cache paths.
// Does not Initialize/Tick/install Bootstrap or invoke any native methods.
internal static class RoundQueueRegression
{
    static int checks;
    static readonly BindingFlags Fields = BindingFlags.NonPublic | BindingFlags.Static;
    static void Check(bool ok, string label) { checks++; if (!ok) throw new Exception(label); }
    static T Get<T>(string name) { return (T)typeof(GameControl).GetField(name, Fields).GetValue(null); }
    static void Set(string name, object value) { typeof(GameControl).GetField(name, Fields).SetValue(null, value); }
    static GameControl.Command Command(string id, string action) { return new GameControl.Command { Id = id, Action = action, Amount = 17, Text = "sender/gift presentation" }; }
    public static int Main()
    {
        try
        {
            var queued = Get<Queue<GameControl.Command>>("queue");
            var receipts = Get<HashSet<string>>("receipts");
            Check(!GameControl.HasPendingPlant, "empty session does not block countdown");
            Check(GameControl.PendingPlantTotal == 0, "empty queue leaves the original HUD unchanged");
            queued.Enqueue(Command("plant-live", "plant"));
            Check(GameControl.HasPendingPlant, "accepted LIVE plant blocks countdown before execution");
            Check(GameControl.PendingPlantTotal == 17, "first queued gift is visible before native planting starts");
            queued.Clear(); queued.Enqueue(Command("combo-live", "plant_creature"));
            Check(GameControl.HasPendingPlant, "combined planting blocks countdown before spawn");
            receipts.Add("combo-live");
            Check(!GameControl.HasPendingPlant, "already processed retransmission cannot block round forever");
            Check(GameControl.PendingPlantTotal == 0, "receipted replay does not reappear in pending HUD");
            queued.Clear(); queued.Enqueue(Command("collect-live", "collect"));
            Check(!GameControl.HasPendingPlant, "collection is not mistaken for pending planting");
            Get<Queue<GameControl.Command>>("plantQueue").Enqueue(Command("planted-accepted", "plant"));
            receipts.Add("planted-accepted");
            Check(GameControl.HasPendingPlant, "receipted accepted planting job still blocks while awaiting execution");
            Get<Queue<GameControl.Command>>("plantQueue").Clear(); Set("pendingPlant", 9);
            Check(GameControl.HasPendingPlant, "active plant remainder blocks countdown");
            Get<Queue<GameControl.Command>>("plantQueue").Enqueue(Command("job-p", "plant"));
            Check(GameControl.PendingPlantTotal == 26, "HUD sums active remainder and the next accepted job without counting collect");
            Get<Queue<GameControl.Command>>("collectQueue").Enqueue(Command("job-c", "collect"));
            Get<Queue<GameControl.Command>>("helperQueue").Enqueue(Command("job-h", "helper_timed"));
            Set("activePlant", Command("active-p", "plant")); Set("currentPlantRequested", 17);
            Set("activeCollect", Command("active-c", "collect")); Set("currentCollectRequested", 17); Set("pendingCollect", 0);
            Get<HashSet<string>>("queuedIds").Add("collect-live"); receipts.Add("old-receipt");
            string before = JsonSerializer.Serialize(GameControl.CaptureWork());
            int roundBefore = Get<int>("round");
            typeof(WorldSetup).GetField("completedRefills", Fields).SetValue(null, 1);
            typeof(GameControl).GetMethod("FinishRoundTick", Fields).Invoke(null, null);
            string after = JsonSerializer.Serialize(GameControl.CaptureWork());
            Check(before == after, "in-place fresh round preserves complete FIFO jobs/remainders/presentation and receipt snapshot");
            Check(Get<HashSet<string>>("queuedIds").Contains("collect-live") && receipts.Contains("old-receipt"), "queued event IDs and idempotency receipts retained");
            Check(Get<int>("round") == roundBefore + 1, "audited refill increments round once");
            typeof(GameControl).GetMethod("FinishRoundTick", Fields).Invoke(null, null);
            Check(Get<int>("round") == roundBefore + 1 && before == JsonSerializer.Serialize(GameControl.CaptureWork()), "repeat completion cannot increment or mutate work twice");
            Console.WriteLine("CARROT_ROUND_QUEUE checks={0} failures=0", checks); return 0;
        }
        catch (Exception e) { Console.Error.WriteLine(e); return 1; }
    }
}
