using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.Json;
using TikMnG.Carrot;

// Compile the actual storage classes. No storage double, native runtime or game.
internal static class RoundPersistenceRegression
{
    const string SettingsFile = "tikmng-round-settings-v1.json";
    const string ProgressFile = "tikmng-round-progress-v1.json";
    static string root;
    static int checks;
    static void Check(bool ok, string label) { checks++; if (!ok) throw new Exception(label); }
    static string Folder(string name) { string path = Path.Combine(root, name); Directory.CreateDirectory(path); return path; }
    static bool Same(byte[] a, byte[] b)
    {
        if (a.Length != b.Length) return false;
        for (int i = 0; i < a.Length; i++) if (a[i] != b[i]) return false;
        return true;
    }
    static void Throws<T>(Action action, string label) where T : Exception
    {
        bool caught = false; try { action(); } catch (T) { caught = true; }
        Check(caught, label);
    }
    static void IoFailure(Action action, string label)
    {
        bool caught = false;
        try { action(); } catch (IOException) { caught = true; } catch (UnauthorizedAccessException) { caught = true; }
        Check(caught, label);
    }
    static void State(int wins, long total, bool pending, string label)
    {
        Check(RoundProgress.Wins == wins && RoundProgress.TotalWins == total && RoundProgress.RefillPending == pending && String.IsNullOrEmpty(RoundProgress.Error), label);
    }
    static void Durable(string folder, int wins, long total, bool pending)
    {
        using (var json = JsonDocument.Parse(File.ReadAllBytes(Path.Combine(folder, ProgressFile))))
        {
            var value = json.RootElement;
            Check(value.GetProperty("Schema").GetInt32() == 1 && value.GetProperty("Wins").GetInt32() == wins &&
                value.GetProperty("TotalWins").GetInt64() == total && value.GetProperty("RefillPending").GetBoolean() == pending, "durable versioned progress matches committed state");
        }
    }
    static void NoTemporary(string folder) { Check(Directory.GetFiles(folder, "*.tmp").Length == 0, "atomic write leaves no temporary file"); }
    static void DefaultsAndTargets()
    {
        Throws<InvalidOperationException>(delegate { RoundSettings.SetTarget(2); }, "target requires initialization");
        Throws<InvalidOperationException>(RoundProgress.BeginWin, "win requires bound slot");
        Throws<InvalidOperationException>(RoundProgress.CompleteRefill, "completion requires bound slot");
        string settings = Folder("settings"); RoundSettings.Initialize(settings);
        Check(RoundSettings.TargetWins == 10 && String.IsNullOrEmpty(RoundSettings.Error), "fresh target defaults to ten");
        Check(!File.Exists(Path.Combine(settings, SettingsFile)), "reading defaults does not write settings");
        foreach (int target in new[] { 1, 37, Int32.MaxValue })
        {
            RoundSettings.SetTarget(target);
            RoundSettings.Initialize(Folder("other-settings"));
            Check(RoundSettings.TargetWins == 10, "new settings root cannot inherit another target");
            RoundSettings.Initialize(settings);
            Check(RoundSettings.TargetWins == target && String.IsNullOrEmpty(RoundSettings.Error), "positive integer target survives reload: " + target);
            using (var json = JsonDocument.Parse(File.ReadAllBytes(Path.Combine(settings, SettingsFile))))
                Check(json.RootElement.GetProperty("Schema").GetInt32() == 1 && json.RootElement.GetProperty("TargetWins").GetInt32() == target, "target uses versioned integer JSON");
        }
        byte[] before = File.ReadAllBytes(Path.Combine(settings, SettingsFile));
        foreach (int invalid in new[] { 0, -1, Int32.MinValue })
            Throws<ArgumentOutOfRangeException>(delegate { RoundSettings.SetTarget(invalid); }, "nonpositive target rejected: " + invalid);
        Check(RoundSettings.TargetWins == Int32.MaxValue && Same(before, File.ReadAllBytes(Path.Combine(settings, SettingsFile))), "rejected targets preserve last committed memory and file");
        NoTemporary(settings);
    }
    static void MalformedEvidence()
    {
        string[] settingsCases = { "{broken", "null", "{}", "{\"Schema\":2,\"TargetWins\":8}", "{\"Schema\":1,\"TargetWins\":0}", "{\"Schema\":1,\"TargetWins\":-1}", "{\"Schema\":1,\"TargetWins\":1.5}", "{\"Schema\":1,\"TargetWins\":2147483648}", "{\"Schema\":1,\"TargetWins\":\"9\"}", new string('x', 4097) };
        for (int i = 0; i < settingsCases.Length; i++)
        {
            string folder = Folder("malformed-settings-" + i), file = Path.Combine(folder, SettingsFile);
            byte[] bytes = Encoding.UTF8.GetBytes(settingsCases[i]); File.WriteAllBytes(file, bytes);
            RoundSettings.Initialize(folder);
            Check(RoundSettings.TargetWins == 10 && !String.IsNullOrEmpty(RoundSettings.Error), "invalid settings fall back with visible error: " + i);
            Check(Same(bytes, File.ReadAllBytes(file)), "invalid settings evidence stays byte-identical: " + i);
            NoTemporary(folder);
        }
        string[] progressCases = { "{broken", "null", "{}", "{\"Schema\":2,\"Wins\":1,\"TotalWins\":1}", "{\"Schema\":1,\"Wins\":-1,\"TotalWins\":0}", "{\"Schema\":1,\"Wins\":3,\"TotalWins\":2}", "{\"Schema\":1,\"Wins\":0,\"TotalWins\":-1}", "{\"Schema\":1,\"Wins\":1.5,\"TotalWins\":2}", "{\"Schema\":1,\"Wins\":1,\"TotalWins\":1,\"RefillPending\":\"true\"}", new string('x', 4097) };
        for (int i = 0; i < progressCases.Length; i++)
        {
            string folder = Folder("malformed-progress-" + i), file = Path.Combine(folder, ProgressFile);
            byte[] bytes = Encoding.UTF8.GetBytes(progressCases[i]); File.WriteAllBytes(file, bytes);
            RoundProgress.Bind(folder);
            Check(RoundProgress.Wins == 0 && RoundProgress.TotalWins == 0 && !RoundProgress.RefillPending && !String.IsNullOrEmpty(RoundProgress.Error), "invalid progress has safe empty blocked state: " + i);
            Throws<InvalidOperationException>(RoundProgress.BeginWin, "invalid progress cannot award a win: " + i);
            Throws<InvalidOperationException>(RoundProgress.CompleteRefill, "invalid progress cannot replace evidence on completion: " + i);
            Check(Same(bytes, File.ReadAllBytes(file)), "invalid progress evidence stays byte-identical: " + i);
            NoTemporary(folder);
        }
        RoundProgress.Bind(Folder("after-corruption")); State(0, 0, false, "corrupt slot does not poison another slot");
    }
    static void FailedWrites()
    {
        string settings = Folder("locked-settings"), file = Path.Combine(settings, SettingsFile);
        RoundSettings.Initialize(settings); RoundSettings.SetTarget(7); byte[] before = File.ReadAllBytes(file);
        using (var locked = new FileStream(file, FileMode.Open, FileAccess.ReadWrite, FileShare.None))
            IoFailure(delegate { RoundSettings.SetTarget(11); }, "exclusive target file rejects replacement");
        Check(RoundSettings.TargetWins == 7 && Same(before, File.ReadAllBytes(file)), "failed target replacement preserves committed state"); NoTemporary(settings);
        RoundSettings.SetTarget(11); RoundSettings.Initialize(settings); Check(RoundSettings.TargetWins == 11, "target write recovers after lock released");

        string slot = Folder("locked-slot"); file = Path.Combine(slot, ProgressFile);
        RoundProgress.Bind(slot); RoundProgress.BeginWin(); RoundProgress.CompleteRefill(); before = File.ReadAllBytes(file);
        using (var locked = new FileStream(file, FileMode.Open, FileAccess.ReadWrite, FileShare.None))
            IoFailure(RoundProgress.BeginWin, "exclusive progress file rejects win replacement");
        State(1, 1, false, "failed win does not advance memory"); Check(Same(before, File.ReadAllBytes(file)), "failed win preserves durable bytes"); NoTemporary(slot);
        RoundProgress.BeginWin(); before = File.ReadAllBytes(file);
        using (var locked = new FileStream(file, FileMode.Open, FileAccess.ReadWrite, FileShare.None))
        {
            RoundProgress.BeginWin(); State(2, 2, true, "duplicate pending win succeeds even when disk writes are denied");
            IoFailure(RoundProgress.CompleteRefill, "exclusive progress file rejects completion replacement");
        }
        State(2, 2, true, "failed completion retains pending marker"); Check(Same(before, File.ReadAllBytes(file)), "failed completion preserves durable bytes"); NoTemporary(slot);
        RoundProgress.BeginWin(); State(2, 2, true, "retry while pending never duplicates committed win");
        RoundProgress.CompleteRefill(); Durable(slot, 2, 2, false);
        using (var locked = new FileStream(file, FileMode.Open, FileAccess.ReadWrite, FileShare.None))
        {
            RoundProgress.CompleteRefill(); State(2, 2, false, "duplicate completion succeeds even when disk writes are denied");
        }

        string blocked = Path.Combine(root, "parent-is-file"); File.WriteAllText(blocked, "sentinel");
        RoundSettings.Initialize(blocked); IoFailure(delegate { RoundSettings.SetTarget(3); }, "first target write fails with blocked parent"); Check(RoundSettings.TargetWins == 10, "failed first target save keeps default");
        RoundProgress.Bind(blocked); IoFailure(RoundProgress.BeginWin, "first progress write fails with blocked parent"); State(0, 0, false, "failed first progress save cannot award win");
        Check(File.ReadAllText(blocked) == "sentinel", "blocked parent evidence unchanged");
    }
    static void GoalCycles()
    {
        RoundSettings.Initialize(Folder("cycle-settings"));
        string fresh=Folder("same-slot-fresh"),old=Folder("same-slot-archive");
        RoundProgress.Bind(fresh);RoundProgress.BeginWin();RoundProgress.CompleteRefill();
        State(1,1,false,"old world has a win before fresh start");
        Directory.Move(fresh,Path.Combine(old,"slot1"));Directory.CreateDirectory(fresh);
        RoundProgress.Bind(fresh);State(0,0,false,"same path fresh world cannot inherit cached wins");
        Check(File.Exists(Path.Combine(old,"slot1",ProgressFile)),"old win record preserved in backup");
        foreach (int target in new[] { 1, 2, 10 })
        {
            string slot = Folder("cycle-slot-" + target); RoundSettings.SetTarget(target); RoundProgress.Bind(slot);
            State(0, 0, false, "fresh slot is empty"); Check(!File.Exists(Path.Combine(slot, ProgressFile)), "slot bind never writes defaults");
            RoundProgress.CompleteRefill(); Check(!File.Exists(Path.Combine(slot, ProgressFile)), "idle completion does not create a save");
            for (int accepted = 1; accepted <= target + 1; accepted++)
            {
                int expected = accepted <= target ? accepted : 1;
                RoundProgress.BeginWin(); State(expected, accepted, true, "goal cycle counts accepted win " + accepted + " at target " + target);
                byte[] before = File.ReadAllBytes(Path.Combine(slot, ProgressFile));
                RoundProgress.BeginWin(); State(expected, accepted, true, "pending win is idempotent");
                Check(Same(before, File.ReadAllBytes(Path.Combine(slot, ProgressFile))), "duplicate pending win does not rewrite save");
                RoundProgress.CompleteRefill(); State(expected, accepted, false, "completion clears marker without erasing cycle/total");
                before = File.ReadAllBytes(Path.Combine(slot, ProgressFile)); RoundProgress.CompleteRefill();
                Check(Same(before, File.ReadAllBytes(Path.Combine(slot, ProgressFile))), "duplicate completion does not rewrite save");
            }
            Durable(slot, 1, target + 1, false); NoTemporary(slot);
        }
        string overflow = Folder("overflow-slot"), path = Path.Combine(overflow, ProgressFile);
        File.WriteAllText(path, "{\"Schema\":1,\"Wins\":1,\"TotalWins\":9223372036854775807,\"RefillPending\":false}");
        byte[] saved = File.ReadAllBytes(path); RoundProgress.Bind(overflow);
        Throws<OverflowException>(RoundProgress.BeginWin, "total win overflow fails before publication"); State(1, Int64.MaxValue, false, "overflow retains committed memory");
        Check(Same(saved, File.ReadAllBytes(path)), "overflow retains committed file"); NoTemporary(overflow);
    }
    static void SeedReopen()
    {
        RoundSettings.Initialize(Folder("reopen-settings")); RoundSettings.SetTarget(3);
        string a = Folder("reopen-a"), b = Folder("reopen-b");
        RoundProgress.Bind(a); RoundProgress.BeginWin(); RoundProgress.CompleteRefill(); RoundProgress.BeginWin(); Durable(a, 2, 2, true);
        RoundProgress.Bind(b); State(0, 0, false, "second slot starts independently"); RoundProgress.BeginWin(); Durable(b, 1, 1, true);
        RoundProgress.Bind(a); State(2, 2, true, "returning to slot restores its own pending cycle");
    }
    static void VerifyReopen()
    {
        RoundSettings.Initialize(Folder("reopen-settings")); Check(RoundSettings.TargetWins == 3, "target survives a separate CoreCLR process");
        string a = Folder("reopen-a"), b = Folder("reopen-b");
        RoundProgress.Bind(a); State(2, 2, true, "cycle/total/pending survive separate process");
        byte[] before = File.ReadAllBytes(Path.Combine(a, ProgressFile)); RoundProgress.BeginWin();
        State(2, 2, true, "reopened pending marker blocks duplicate win"); Check(Same(before, File.ReadAllBytes(Path.Combine(a, ProgressFile))), "reopen duplicate keeps save bytes");
        RoundProgress.CompleteRefill(); RoundProgress.BeginWin(); State(3, 3, true, "reopened cycle reaches configured goal");
        RoundProgress.CompleteRefill(); RoundProgress.BeginWin(); State(1, 4, true, "next cycle restarts at one while lifetime total continues"); Durable(a, 1, 4, true);
        RoundProgress.Bind(b); State(1, 1, true, "other slot is unchanged by first slot completion/cycle"); Durable(b, 1, 1, true);
    }
    public static int Main(string[] args)
    {
        try
        {
            root = Path.GetFullPath(args[1]); Directory.CreateDirectory(root);
            if (args[0] == "suite") { DefaultsAndTargets(); MalformedEvidence(); FailedWrites(); GoalCycles(); }
            else if (args[0] == "seed") SeedReopen();
            else if (args[0] == "reopen") VerifyReopen();
            else throw new ArgumentException("Unknown test mode");
            Console.WriteLine("CARROT_ROUND_PERSISTENCE mode={0} checks={1} failures=0 runtime={2}", args[0], checks, RuntimeInformation.FrameworkDescription); return 0;
        }
        catch (Exception e) { Console.Error.WriteLine(e); return 1; }
    }
}
