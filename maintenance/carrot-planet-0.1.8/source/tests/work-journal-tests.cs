using System;
using System.Collections.Generic;
using System.IO;
using System.Threading.Tasks;
using TikMnG.Carrot;

// Standalone: compile with the real WorkJournal.cs and existing .NET 6 references.
// No GameControl, native runtime, game files, UI or network dependencies.
internal static class WorkJournalRegression
{
    static int checks;
    static void Check(bool condition, string name)
    {
        checks++;
        if (!condition) throw new Exception("FAIL " + name);
    }

    static NativeWorkCommand Command(string id, string action, int amount)
    {
        return new NativeWorkCommand { Id = id, Action = action, Amount = amount, Text = "Havuç 🌍\nİstanbul" };
    }

    static void Empty(NativeWorkState state, bool error, string name)
    {
        Check(String.IsNullOrEmpty(state.Error) != error && state.Schema == WorkJournal.Version &&
            state.Queue.Count + state.PlantQueue.Count + state.CollectQueue.Count +
            state.HelperQueue.Count + state.Receipts.Count == 0 &&
            state.PendingPlant == 0 && state.PendingCollect == 0 &&
            state.CurrentPlantRequested == 0 && state.CurrentCollectRequested == 0 && state.HelperLeft == 0 &&
            state.ActivePlant == null && state.ActiveCollect == null && state.ActiveHelper == null,
            name);
    }

    static void RejectedSave(string path, byte[] committed, Action<NativeWorkState> change, string name)
    {
        var bad = new NativeWorkState();
        change(bad);
        bool rejected = false;
        try { WorkJournal.Save(path, bad); }
        catch (InvalidDataException) { rejected = true; }
        Check(rejected && Convert.ToBase64String(committed) == Convert.ToBase64String(File.ReadAllBytes(path)), name);
    }

    static void Run(string root)
    {
        string file = Path.Combine(root, "world", "journal.json");
        Empty(WorkJournal.Load(file), false, "missing journal is first run");
        Empty(WorkJournal.Load(null), true, "invalid path has an error");

        var state = new NativeWorkState {
            WorldKey = "private-world:slot-2:radius-150",
            CheckpointId = "native-checkpoint-7",
            ToolTier = 8,
            PendingPlant = 17, CurrentPlantRequested = 101,
            PendingCollect = 9, CurrentCollectRequested = 50, HelperLeft = 2,
            ActivePlant = Command("active-plant", "plant", 101),
            ActiveCollect = Command("active-collect", "collect", 50),
            ActiveHelper = Command("active-helper", "helper", 3)
        };
        state.ActivePlant.Text = "{\"Sender\":{\"username\":\"Ayşe\",\"avatar\":\"https://example.invalid/" +
            new string('a', 2500) + "\"},\"GiftName\":\"Gül 🌹\",\"GiftId\":\"5655\",\"GiftCount\":3}";
        for (int i = 0; i < WorkJournal.MaxReceipts; i++) state.Receipts.Add("receipt-" + i);
        state.Queue.Add(Command("later-1", "equip", 0));
        state.Queue.Add(Command("later-2", "collect", 32));
        state.PlantQueue.Add(Command("plant-1", "plant", 1000000));
        state.CollectQueue.Add(Command("collect-1", "collect", 14));
        state.HelperQueue.Add(Command("helper-1", "helper", 3));
        WorkJournal.Save(file, state);
        var loaded = WorkJournal.Load(file);
        Check(loaded.ToolTier == 8, "expanded tool rank survives the same atomic native-work checkpoint");
        string withTier = File.ReadAllText(file);
        File.WriteAllText(file, withTier.Replace(",\"ToolTier\":8", ""));
        var legacy = WorkJournal.Load(file);
        Check(legacy.Error == "" && legacy.ToolTier == -1 && legacy.PendingPlant == 17 && legacy.PlantQueue[0].Amount == 1000000,
            "pre-update v2 journal migrates native tool without losing accepted planting");
        File.WriteAllText(file, withTier);
        Check(loaded.Error == "" && loaded.WorldKey == state.WorldKey && loaded.CheckpointId == state.CheckpointId &&
            loaded.Receipts.Count == 50000 && loaded.Receipts[49999] == "receipt-49999" &&
            loaded.Queue.Count == 2 && loaded.Queue[0].Id == "later-1" && loaded.Queue[1].Id == "later-2" &&
            loaded.Queue[0].Text == "Havuç 🌍\nİstanbul" && loaded.Queue[0].Amount == 0 &&
            loaded.PlantQueue[0].Amount == 1000000 && loaded.CollectQueue[0].Amount == 14 &&
            loaded.HelperQueue[0].Amount == 3 && loaded.PendingPlant == 17 && loaded.CurrentPlantRequested == 101 &&
            loaded.PendingCollect == 9 && loaded.CurrentCollectRequested == 50 && loaded.HelperLeft == 2 &&
            loaded.ActivePlant.Id == "active-plant" && loaded.ActivePlant.Text == state.ActivePlant.Text &&
            loaded.ActiveCollect.Id == "active-collect" && loaded.ActiveCollect.Amount == 50 &&
            loaded.ActiveHelper.Id == "active-helper" && loaded.ActiveHelper.Amount == 3,
            "round trip retains FIFO, Unicode, 50k receipts, active presentation, remainders and correlation");

        // Receipt/job overlap is intentional: receipt means accepted, not finished.
        state.Receipts.RemoveAt(0);
        state.Receipts.Add("plant-1");
        state.Queue.Add(Command("plant-1", "plant", 1000000));
        state.CheckpointId = "native-checkpoint-8";
        WorkJournal.Save(file, state);
        loaded = WorkJournal.Load(file);
        Check(loaded.Error == "" && loaded.CheckpointId == "native-checkpoint-8" && loaded.Queue[2].Id == "plant-1" &&
            loaded.Receipts.Contains("plant-1") && loaded.PlantQueue[0].Id == "plant-1", "replace retains accepted pending job and suppressed replay");
        byte[] committed = File.ReadAllBytes(file);

        var invalidStates = new Dictionary<string, Action<NativeWorkState>> {
            { "unknown schema", s => s.Schema = WorkJournal.Version + 1 },
            { "negative tool tier", s => s.ToolTier = -2 },
            { "tool tier beyond twelve levels", s => s.ToolTier = 12 },
            { "negative work", s => s.PendingPlant = -1 },
            { "remainder exceeds request", s => s.PendingCollect = 2 },
            { "null queue", s => s.Queue = null },
            { "duplicate receipts", s => s.Receipts.AddRange(new[] { "same", "same" }) },
            { "receipt overflow", s => { for (int i=0; i<=50000; i++) s.Receipts.Add("r"+i); } },
            { "inbox overflow", s => { for (int i=0; i<=128; i++) s.Queue.Add(Command("q"+i,"collect",1)); } },
            { "job overflow", s => { for (int i=0; i<=64; i++) s.PlantQueue.Add(Command("p"+i,"plant",1)); } },
            { "wrong job action", s => s.HelperQueue.Add(Command("h","collect",1)) },
            { "duplicate jobs", s => { s.PlantQueue.Add(Command("same","plant",1)); s.CollectQueue.Add(Command("same","collect",1)); } },
            { "unreceipted queue/job duplicate", s => { s.PlantQueue.Add(Command("same","plant",1)); s.Queue.Add(Command("same","plant",1)); } },
            { "duplicate inbox IDs", s => { s.Queue.Add(Command("same","sell",0)); s.Queue.Add(Command("same","sell",0)); } },
            { "empty ID", s => s.Queue.Add(Command("", "collect", 1)) },
            { "helper amount", s => s.HelperLeft = 4 },
            { "amount overflow", s => s.CollectQueue.Add(Command("c","collect",1000001)) },
            { "text overflow", s => { var c=Command("c","connect",0); c.Text=new string('x',WorkJournal.MaxText+1); s.Queue.Add(c); } },
            { "missing active identity", s => { s.PendingPlant=1; s.CurrentPlantRequested=3; } },
            { "active action mismatch", s => { s.PendingPlant=1; s.CurrentPlantRequested=3; s.ActivePlant=Command("a","collect",3); } },
            { "active requested mismatch", s => { s.CurrentCollectRequested=3; s.ActiveCollect=Command("a","collect",2); } },
            { "duplicate active/queued ID", s => { s.HelperLeft=1; s.ActiveHelper=Command("a","helper",2); s.HelperQueue.Add(Command("a","helper",2)); } }
        };
        foreach (var row in invalidStates) RejectedSave(file, committed, row.Value, "save preserves prior commit: " + row.Key);

        // Replacement failure must leave the old file usable and remove staging.
        bool failed = false;
        using (var locked = new FileStream(file, FileMode.Open, FileAccess.Read, FileShare.None))
        {
            try { WorkJournal.Save(file, new NativeWorkState()); }
            catch (IOException) { failed = true; }
        }
        Check(failed && Convert.ToBase64String(committed) == Convert.ToBase64String(File.ReadAllBytes(file)) &&
            Directory.GetFiles(Path.GetDirectoryName(file), "*.tmp").Length == 0, "failed replacement preserves commit and cleans its staging file");

        string json = System.Text.Encoding.UTF8.GetString(committed);
        string schema = "\"Schema\":" + WorkJournal.Version;
        var invalidDocuments = new Dictionary<string, string> {
            { "truncated JSON", "{\"Schema\":" },
            { "null root", "null" },
            { "missing queues/counters", "{" + schema + "}" },
            { "unsupported legacy schema", json.Replace(schema, "\"Schema\":1") },
            { "missing schema", json.Replace(schema + ",", "") },
            { "duplicate root key", json.Replace(schema, schema + "," + schema) },
            { "duplicate command key", json.Replace("\"Id\":\"later-1\"", "\"Id\":\"later-1\",\"Id\":\"overwritten\"") },
            { "forged SourceFile", json.Replace("\"Id\":\"later-1\"", "\"Id\":\"later-1\",\"SourceFile\":\"C:/outside.json\"") },
            { "unknown root key", json.Replace(schema, schema + ",\"Extra\":true") },
            { "invalid remainder on load", json.Replace("\"PendingPlant\":17", "\"PendingPlant\":102") },
            { "duplicate active command key", json.Replace("\"Id\":\"active-plant\"", "\"Id\":\"active-plant\",\"Id\":\"other\"") }
        };
        foreach (var row in invalidDocuments)
        {
            File.WriteAllText(file, row.Value);
            var bad = WorkJournal.Load(file);
            Empty(bad, true, "load fails safely: " + row.Key);
            bool blocked = false;
            try { WorkJournal.Save(file, bad); }
            catch (InvalidDataException) { blocked = true; }
            Check(blocked && File.ReadAllText(file) == row.Value, "bad journal is preserved: " + row.Key);
        }
        using (var stream = new FileStream(file, FileMode.Create, FileAccess.Write)) stream.SetLength(WorkJournal.MaxFileBytes + 1L);
        Empty(WorkJournal.Load(file), true, "oversized journal rejected before parsing");

        // IO calls can overlap within this process without exposing torn snapshots.
        WorkJournal.Save(file, new NativeWorkState());
        var tasks = new List<Task>();
        for (int i = 1; i <= 8; i++)
        {
            int n = i;
            tasks.Add(Task.Run(delegate {
                var snapshot = new NativeWorkState { PendingPlant = n, CurrentPlantRequested = n, CheckpointId = n.ToString(),
                    ActivePlant = Command("active-" + n, "plant", n) };
                WorkJournal.Save(file, snapshot);
                var read = WorkJournal.Load(file);
                if (read.Error != "" || read.PendingPlant != read.CurrentPlantRequested ||
                    read.CheckpointId != read.PendingPlant.ToString()) throw new Exception("Torn journal snapshot");
            }));
        }
        Task.WaitAll(tasks.ToArray());
        Check(Directory.GetFiles(Path.GetDirectoryName(file), "*.tmp").Length == 0, "concurrent IO publishes complete snapshots without leftover staging");
    }

    public static int Main()
    {
        string root = Path.GetFullPath(Path.Combine(Path.GetTempPath(), "tikmng-work-journal-" + Guid.NewGuid().ToString("N")));
        try
        {
            Run(root);
            Console.WriteLine("WorkJournal: {0} checks passed; actual store, no native/game/UI/network execution.", checks);
            return 0;
        }
        catch (Exception error) { Console.Error.WriteLine(error); return 1; }
        finally
        {
            string temp = Path.GetFullPath(Path.GetTempPath()).TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar;
            if (root.StartsWith(temp + "tikmng-work-journal-", StringComparison.OrdinalIgnoreCase) && Directory.Exists(root))
                Directory.Delete(root, true);
        }
    }
}
