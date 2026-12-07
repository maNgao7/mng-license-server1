using System;
using System.Collections.Generic;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using TikMnG.Carrot;

// REAL WorldSetup/RoundFinish/RoundCountdown, managed transport + unmanaged
// plot arrays. Never installs hooks, loads GameAssembly, or starts a game.
internal static class RoundRefillRegression
{
    static int checks;
    internal const int Plots = 102, Per = 10000;
    internal static readonly IntPtr Field = (IntPtr)101;
    internal static readonly List<IntPtr> Memory = new List<IntPtr>();
    internal static IntPtr[] NativePlots;
    internal static IntPtr Resident, Planted, Grown, Out;
    internal static int FillCalls, Saves, PendingClears, SoilClears;
    internal static bool BadHealth;
    static string qaRoot;
    static FieldInfo Member(string name) { return typeof(WorldSetup).GetField(name, BindingFlags.Static | BindingFlags.NonPublic); }
    static void Set(string name, object value) { Member(name).SetValue(null, value); }
    static T Get<T>(string name) { return (T)Member(name).GetValue(null); }
    static void Check(bool ok, string label) { checks++; if (!ok) throw new Exception(label); }
    static IntPtr Allocate(int size) { var p = Marshal.AllocHGlobal(size); Memory.Add(p); Marshal.Copy(new byte[size], 0, p, size); return p; }
    static IntPtr Array(int length, int elementSize) { var p = Allocate(32 + length * elementSize); Marshal.WriteInt64(p, 24, length); return p; }
    static void Bind(string field, string method)
    {
        var member = Member(field);
        member.SetValue(null, Delegate.CreateDelegate(member.FieldType, typeof(RoundRefillRegression).GetMethod(method, BindingFlags.Static | BindingFlags.NonPublic)));
    }
    static void Reset()
    {
        typeof(WorldSetup).GetMethod("Reset", BindingFlags.Static | BindingFlags.NonPublic).Invoke(null, null);
        foreach (var p in Memory) Marshal.FreeHGlobal(p);
        Memory.Clear();
        FillCalls = Saves = PendingClears = SoilClears = 0; BadHealth = false; GameCheckpoint.Blocked = false; GameCheckpoint.PendingClose = false; GameCheckpoint.CloseCommitted = false; GameCheckpoint.Writes = 0;
        RoundFinish.Advance(IntPtr.Zero, false, 0, false, 0); RoundProgress.Reset();
    }
    static void Setup(string name, bool badHealth = false, bool currentLayout = false)
    {
        Reset(); BadHealth = badHealth;
        Set("plotHealthOffset", currentLayout ? 176 : 168); Set("plotIceOffset", currentLayout ? 320 : 312);
        var mask = new byte[Plots][];
        NativePlots = new IntPtr[Plots]; Resident = Array(Plots, 8); Planted = Array(Plots, 4); Grown = Array(Plots, 4); Out = Array(Plots, 4);
        var fieldMemory = Allocate(600);
        // Field uses a real allocated object in the production array helpers.
        NativeRuntime.Current = fieldMemory;
        Marshal.WriteIntPtr(fieldMemory, 80, Resident); Marshal.WriteIntPtr(fieldMemory, 128, Planted); Marshal.WriteIntPtr(fieldMemory, 120, Grown); Marshal.WriteIntPtr(fieldMemory, 136, Out);
        for (int id = 0; id < Plots; id++)
        {
            mask[id] = new byte[Per];
            var plot = NativePlots[id] = Allocate(336); Marshal.WriteIntPtr(Resident, 32 + id * 8, plot);
            var hp = Array(Per, 1); var invalid = Array(Per, 1); var health = Array(Per, 4);
            Marshal.WriteIntPtr(plot, 120, hp); Marshal.WriteIntPtr(plot, 144, invalid); Marshal.WriteIntPtr(plot, Get<int>("plotHealthOffset"), health);
            if(currentLayout) Marshal.WriteByte(plot, 312, 77); // Moving is not Ice in 3.2.2.
            for (int k = 0; k < Per; k++) if (id < 101) mask[id][k] = 1; else Marshal.WriteByte(hp, 32 + k, 255);
            Marshal.WriteInt32(Planted, 32 + id * 4, id < 101 ? Per : 0);
        }
        Marshal.WriteInt32(fieldMemory, 580, 1010000); Marshal.WriteInt32(fieldMemory, 584, 1010000);
        Set("field", fieldMemory); Set("plots", Plots); Set("per", Per); Set("rows", 100); Set("cols", 100); Set("selected", mask); Set("selectionSlots", 1010000L);
        Set("stage", Enum.Parse(Member("stage").FieldType, "Ready")); Set("installed", true); Set("resumed", true);
        Set("manifestPath", Path.Combine(qaRoot, name + ".bin")); Set("geometryVersion", 0); Set("phaseVersion", 0);
        Bind("originalHp", "SetHp"); Bind("fillPlot", "Fill");
    }
    static bool IsGrown(byte hp) { return hp != 0 && hp != 255; }
    static void SetHp(IntPtr self, int index, byte hp, IntPtr method)
    {
        int id = index / Per, k = index % Per; var bytes = Marshal.ReadIntPtr(NativePlots[id], 120); byte before = Marshal.ReadByte(bytes, 32 + k);
        Marshal.WriteByte(bytes, 32 + k, hp);
        int plantedDelta = (hp == 255 ? 0 : 1) - (before == 255 ? 0 : 1), grownDelta = (IsGrown(hp) ? 1 : 0) - (IsGrown(before) ? 1 : 0);
        Marshal.WriteInt32(Planted, 32 + id * 4, Marshal.ReadInt32(Planted, 32 + id * 4) + plantedDelta);
        Marshal.WriteInt32(Grown, 32 + id * 4, Marshal.ReadInt32(Grown, 32 + id * 4) + grownDelta);
        Marshal.WriteInt32(self, 580, Marshal.ReadInt32(self, 580) + plantedDelta);
        Marshal.WriteInt32(self, 584, Marshal.ReadInt32(self, 584) + plantedDelta - grownDelta);
    }
    static void Fill(IntPtr self, int id, IntPtr method)
    {
        Check(!WorldSetup.Ready && WorldSetup.Refilling, "native FillPlot only while reset blocks gameplay"); FillCalls++;
        var plot = NativePlots[id]; var hp = Marshal.ReadIntPtr(plot, 120); var invalid = Marshal.ReadIntPtr(plot, 144); var health = Marshal.ReadIntPtr(plot, Get<int>("plotHealthOffset"));
        for (int k = 0; k < Per; k++) if (Marshal.ReadByte(hp, 32 + k) != 255 && Marshal.ReadByte(invalid, 32 + k) == 0)
        {
            Marshal.Copy(new[] { BadHealth && id == 0 && k == 0 ? 0f : 10f }, 0, IntPtr.Add(health, 32 + k * 4), 1);
            SetHp(self, id * Per + k, 200, IntPtr.Zero);
        }
    }
    static void Drain()
    {
        int ticks = 0;
        while (!WorldSetup.Ready && String.IsNullOrEmpty(WorldSetup.Failure) && ticks++ < 1000)
        {
            int before = FillCalls; WorldSetup.Tick(); Check(FillCalls - before <= 2, "refill budget is at most two native plots per Tick");
        }
        Check(ticks < 1000, "bounded reset eventually terminates");
    }
    static void Lifecycle(bool currentLayout = false)
    {
        Setup(currentLayout ? "success-current-steam" : "success", false, currentLayout); var field = NativeRuntime.Current;
        RoundFinish.Advance(field, true, 1000000, false, 0);
        RoundFinish.Advance(field, true, 0, false, 1); Check(RoundFinish.Countdown == 10, "actual zero starts at ten");
        RoundFinish.Advance(field, true, 0, true, 11); Check(!WorldSetup.Refilling && RoundFinish.Wins == 0, "pending planting cancels deadline");
        RoundFinish.Advance(field, true, 0, false, 12);
        RoundFinish.Advance(field, true, 0, false, 22);
        Check(WorldSetup.Refilling && !WorldSetup.Ready && RoundFinish.Wins == 1, "zero countdown wins and starts in-place reset");
        Check(GameCheckpoint.Writes == 1, "accepted work journal written before mutation");
        Check(!WorldSetup.BeginRoundRefill(field), "duplicate begin cannot restart refill");
        RoundFinish.Advance(field, false, 0, false, 23); Check(RoundFinish.Wins == 1, "repeated ticks cannot repeat win");
        Drain();
        Check(WorldSetup.Ready && !WorldSetup.Refilling && WorldSetup.CompletedRefills == 1, "only audited reset reopens gameplay");
        Check(NativeRuntime.Count("get_GrownCount") == 1000000 && NativeRuntime.Count("get_PlantedCount") == 1000000, "native counters contain exact million despite gift-expanded mask");
        Check(Get<long>("selectionSlots") == 1000000 && FillCalls == Plots, "selection trimmed and every plot filled natively once");
        Check(GameCheckpoint.Writes == 2 && Saves == 1, "journal brackets mutation and final native save occurs once");
        Check(PendingClears == 1 && SoilClears == 1, "million pending native deltas cleared before saving");
        Check(WorldSetup.LastRefillAudit != null && (bool)WorldSetup.LastRefillAudit.GetType().GetProperty("exactInitialMillion").GetValue(WorldSetup.LastRefillAudit, null), "published refill audit proves actual million");
        if(currentLayout) Check(Marshal.ReadByte(NativePlots[0], 312) == 77, "Current Steam Moving field is never mistaken for or cleared as Ice");
        RoundFinish.Advance(field, true, 1000000, false, 30); Check(RoundFinish.Countdown == -1 && RoundFinish.Wins == 1, "fresh positive round arms without a second win");
        RoundFinish.Advance(field, true, 0, false, 31); Check(RoundFinish.Countdown == 10, "next round gets a full countdown");
        RoundFinish.Advance(IntPtr.Zero, false, 0, false, 32);
    }
    static void FailClosed()
    {
        Setup("bad-health", true); Check(WorldSetup.BeginRoundRefill(NativeRuntime.Current), "bad health scenario starts reset"); Drain();
        Check(!WorldSetup.Ready && !String.IsNullOrEmpty(WorldSetup.Failure) && WorldSetup.CompletedRefills == 0 && Saves == 0, "bad native health cannot publish a fresh round");
        Setup("insufficient"); Set("selectionSlots", 990000L); var mask = Get<byte[][]>("selected"); for (int id = 99; id < Plots; id++) System.Array.Clear(mask[id], 0, Per);
        Check(WorldSetup.BeginRoundRefill(NativeRuntime.Current), "insufficient-mask scenario starts bounded inspection"); Drain();
        Check(!WorldSetup.Ready && !String.IsNullOrEmpty(WorldSetup.Failure) && FillCalls == 0 && Saves == 0, "insufficient safe selection fails before native mutation");
        Setup("closing"); GameCheckpoint.PendingClose = true; Check(!WorldSetup.BeginRoundRefill(NativeRuntime.Current), "close cannot race reset");
        GameCheckpoint.PendingClose = false; GameCheckpoint.Blocked = true; Check(!WorldSetup.BeginRoundRefill(NativeRuntime.Current), "blocked journal vetoes refill");
        var selected = WorldSetup.RefillEligibility(new byte[] { 1, 0 }, new byte[] { 0, 255 }, new byte[] { 0, 1 });
        Check(selected[0] == 1 && selected[1] == 0, "never authorize new cells outside existing selection");
        bool rejected = false; try { WorldSetup.RefillEligibility(new byte[] { 1 }, new byte[] { 0 }, new byte[] { 1 }); } catch (InvalidOperationException) { rejected = true; }
        Check(rejected, "native footprint in selected cells fails closed");
    }
    public static int Main(string[] args)
    {
        try { qaRoot = args[0]; Directory.CreateDirectory(qaRoot); Lifecycle(); Lifecycle(true); FailClosed(); Console.WriteLine("CARROT_ROUND_REFILL checks={0} failures=0", checks); return 0; }
        catch (Exception e) { Console.Error.WriteLine(e); return 1; }
        finally { Reset(); }
    }
}
namespace Doorstop { public static class Entrypoint { public static void Hook(IntPtr target, Delegate replacement, out IntPtr original) { throw new Exception("Native hooks must never install in offline tests"); } } }
namespace TikMnG.Carrot
{
    // Dependency seams only: real persistence/reset have separate CoreCLR tests.
    public static class RoundSettings { public static int TargetWins { get { return 10; } } }
    public static class RoundProgress
    {
        public static int Wins; public static bool RefillPending; public static string Error = "";
        public static void Reset() { Wins = 0; RefillPending = false; Error = ""; }
        public static void Bind(string folder) { if (String.IsNullOrEmpty(folder)) throw new Exception("SaveSystem slot folder missing"); }
        public static void BeginWin() { if (!RefillPending) { Wins++; RefillPending = true; } }
        public static void CompleteRefill() { RefillPending = false; }
    }
    public static class NativeRoundReset { public static void Apply() { } }
    public static class NativePrison { public static void Reset() { } }
    public static class NativeFart { public static void Reset() { } }
    public static class NativeToolProgression { public static void Reset() { } }
    public static class RoundPresentation
    {
        public static void Build(IntPtr root) { }
        public static void Reattach(IntPtr root) { }
        public static void Tick(bool visible, float width, float height, int countdown, string state, long wins, int target, bool refilling) { }
    }
    public static class NativeSectorCleanup { public static Action<IntPtr,int> Growth; public static void Planted(IntPtr field, int sector) { if (Growth != null) Growth(field, sector); } }
    public static class GameControl { public static void RememberEmpty(int index) { throw new Exception("Refill must not execute gameplay planting/removal"); } }
    public static class NativeCreatures {
        public static void ForgetProtectedPlot(int index) { throw new Exception("Refill must not alter gameplay blast shields"); }
        public static bool ProtectsFromCurrentBlast(int index) { return false; }
    }
    public static class GameCheckpoint { public static bool Blocked, PendingClose, CloseCommitted; public static int Writes; public static void Changed(bool immediate = false) { Writes++; } }
    public static class NativeUi
    {
        public static IntPtr Box(IntPtr root, float x, float y, float w, float h, float a) { return (IntPtr)1; }
        public static IntPtr Label(IntPtr root, string text, float x, float y, float w, float h, int size) { return (IntPtr)2; }
        public static void Display(IntPtr element, bool visible) { }
        public static void Rect(IntPtr element, float x, float y, float w, float h) { }
    }
    public static class NativeRuntime
    {
        public static IntPtr Current;
        public sealed class Arg { public object Value; public static Arg I(int x) { return new Arg { Value = x }; } public static Arg Ref(IntPtr x) { return new Arg { Value = x }; } public static Arg String(string x) { return new Arg { Value = x }; } }
        public static int Count(string name) { return name == "get_PlantedCount" ? Marshal.ReadInt32(Current, 580) : Marshal.ReadInt32(Current, 580) - Marshal.ReadInt32(Current, 584); }
        public static IntPtr GetModuleHandle(string name) { throw new Exception("no native module access"); }
        public static IntPtr Class(string assembly, string ns, string name) { return (IntPtr)1; }
        public static IntPtr Method(IntPtr type, string name, int arity) { throw new Exception("no native metadata access"); }
        public static IntPtr MethodPointer(IntPtr type, string name, int arity) { throw new Exception("no native pointers"); }
        public static IntPtr StaticRef(IntPtr type, string field) { throw new Exception("Unexpected StaticRef " + field); }
        public static IntPtr Static(IntPtr type, string name, params Arg[] args) { if (name == "get_Instance") return Current; if (name == "get_Active") return (IntPtr)1; if (name == "SlotFolder" && args.Length == 1 && (int)args[0].Value == 1) return (IntPtr)77; if (name == "SaveNow") { if (RoundRefillRegression.PendingClears != 1 || RoundRefillRegression.SoilClears != 1) throw new Exception("Save published before native delta cleanup"); RoundRefillRegression.Saves++; return IntPtr.Zero; } throw new Exception("Unexpected Static " + name); }
        public static void SetStatic(IntPtr type, string name, byte[] bytes) { if (name != "_savedFrame") throw new Exception(name); }
        public static IntPtr Invoke(IntPtr method, IntPtr self, params Arg[] args) { return RoundRefillRegression.NativePlots[(int)args[0].Value]; }
        public static IntPtr Call(IntPtr self, string name, params Arg[] args) { if (name == "get_PlantedCount" || name == "get_GrownCount") return (IntPtr)Count(name); if (name == "ClearPending") { RoundRefillRegression.PendingClears++; return IntPtr.Zero; } if (name == "ClearPendingSoil") { RoundRefillRegression.SoilClears++; return IntPtr.Zero; } throw new Exception("Unexpected Call " + name); }
        public static int Int(IntPtr p) { return p.ToInt32(); }
        public static bool Bool(IntPtr p) { return p != IntPtr.Zero; }
        public static string ReadText(IntPtr p) { if (p == (IntPtr)77) return "offline-slot-1"; throw new Exception("Unexpected save path lookup"); }
        public static void Log(string text) { if (text.StartsWith("ROUND_") || text.StartsWith("WORLD_SETUP_FAILED")) Console.WriteLine(text); }
    }
}
