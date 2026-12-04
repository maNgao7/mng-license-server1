using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Reflection;
using System.Runtime.InteropServices;
using TikMnG.Carrot;

// Compile with REAL NearbyRemoval.cs. Offline arrays/native-call doubles only.
// Includes ground/deck coverage, delayed materialization and restored scanners.
internal static class NearbyRemovalRegression
{
    static int checks;
    static readonly BindingFlags Private = BindingFlags.NonPublic | BindingFlags.Static;
    static void Check(bool ok, string label) { checks++; if (!ok) throw new Exception(label); }
    static T State<T>(string name) { return (T)typeof(NearbyRemoval).GetField(name, Private).GetValue(null); }
    static void ForceRetry() { typeof(NearbyRemoval).GetField("retryAt", Private).SetValue(null, 0L); }
    static void Begin()
    {
        NearbyRemoval.Begin(NativeRuntime.Field, new byte[12]);
        for (int i = 0; i < 600 && !State<bool>("ordered"); i++) Warm();
        Check(State<bool>("ordered"), "all plot centers warm within bounded calls");
    }
    static void Warm()
    {
        int before = NativeRuntime.Materializes, centers = NativeRuntime.CenterReads;
        NearbyRemoval.Warm();
        Check(NativeRuntime.Materializes - before <= 2, "at most two live plot warm hints per call");
        Check(NativeRuntime.CenterReads - centers <= 32, "at most 32 plot centers per call");
    }
    static bool Next(out int index)
    {
        int before = NativeRuntime.HpQueries;
        bool found = NearbyRemoval.Next(out index);
        Check(NativeRuntime.HpQueries - before <= 512, "HP checks bounded per Next");
        return found;
    }
    static void Drain(int expected)
    {
        int removed = 0, iterations = 0, index;
        while (NativeRuntime.Total > 0 && iterations++ < 20000)
        {
            ForceRetry(); Warm();
            if (Next(out index)) { Check(NativeRuntime.Visible.Remove(index), "returned cell is actual visible HP200"); NativeRuntime.ChangeCount(index, -1); removed++; }
        }
        Check(NativeRuntime.Total == 0 && removed == expected, "accepted active collect reaches actual zero");
    }
    static void DeckCoverage()
    {
        NativeRuntime.Setup(735, 726, 128);
        // Exact native QA shape: 710 healthy HP200 carrots on nine deck plots,
        // and pending work may exceed actual stock because auto cleanup acted.
        for (int i = 0; i < 710; i++) NativeRuntime.Add(726 * 128 + i);
        Begin(); Drain(710);
        Check(NativeRuntime.DeckPositionReads == 9 && NativeRuntime.InvalidCenterReads == 0, "all nine decks use materialized native Pos, never SectorCenter(deck ID) or PlotGrid");
        Check(NearbyRemoval.RescanPasses == 0, "complete initial all-plot pass includes decks");
    }
    static void LateGrowthBehindCursor()
    {
        NativeRuntime.Setup(3, 3, 4); NativeRuntime.Add(7); Begin();
        int index = -1;
        for (int i = 0; i < 20 && !Next(out index); i++) { }
        Check(index == 7, "first ordered pass visits actual initial stock");
        NativeRuntime.Visible.Remove(index); NativeRuntime.ChangeCount(index, -1);
        NativeRuntime.Add(0); // Already-scanned near plot changes after cursor passed.
        Drain(1);
        Check(NearbyRemoval.RescanPasses > 0, "late growth triggers active-plot rescan instead of stalling");
    }
    static void NativeMaterialization()
    {
        NativeRuntime.Setup(2, 2, 8); NativeRuntime.Hidden.Add(1); NativeRuntime.ChangeCount(1, 1); Begin();
        Drain(1);
        Check(NativeRuntime.Materializes > 0 && NearbyRemoval.RescanPasses > 0, "live compact plot is warmed before retrying HP");
    }
    static void NearestFirst()
    {
        NativeRuntime.Setup(4, 2, 4);
        NativeRuntime.X[0] = 30; NativeRuntime.X[1] = 50; NativeRuntime.X[2] = 3; NativeRuntime.X[3] = 10;
        foreach (int index in new[] { 0, 4, 8, 12 }) NativeRuntime.Add(index);
        Begin();
        foreach (int expected in new[] { 8, 12, 0, 4 })
        {
            int index = -1; for (int i = 0; i < 30 && !Next(out index); i++) { }
            Check(index == expected, "ground/deck actual center determines nearest-first order");
            NativeRuntime.Visible.Remove(index); NativeRuntime.ChangeCount(index, -1);
        }
        NativeRuntime.Add(4); NativeRuntime.Add(12);
        int candidate = -1;
        for (int i = 0; i < 50; i++) { ForceRetry(); Warm(); if (Next(out candidate)) break; }
        Check(candidate == 12, "rescan preserves nearest-first order among live plots");
    }
    static void NoProgressBackoff()
    {
        NativeRuntime.Setup(1, 1, 20000); NativeRuntime.ChangeCount(0, 1); Begin();
        int index;
        for (int i = 0; i < 1000 && !State<bool>("refreshing"); i++) Next(out index);
        Check(State<bool>("refreshing") && State<long>("retryAt") > State<Stopwatch>("clock").ElapsedMilliseconds, "phantom live count backs off after bounded first pass");
        int queries = NativeRuntime.HpQueries, hints = NativeRuntime.Materializes;
        for (int i = 0; i < 200; i++) { NearbyRemoval.Warm(); NearbyRemoval.Next(out index); }
        Check(queries == NativeRuntime.HpQueries && hints == NativeRuntime.Materializes, "cooldown prevents expensive infinite HP scan/materialization");
        long initialDelay = State<long>("retryAt"); ForceRetry(); Warm();
        for (int i = 0; i < 1000 && !State<bool>("refreshing"); i++) Next(out index);
        Check(State<long>("retryAt") > initialDelay, "consecutive no-progress passes increase backoff");
        // A later native update is still recoverable; no hard retry cap loses work.
        NativeRuntime.Visible.Add(0); Drain(1);
    }
    static void RestoreAndLocalPriority()
    {
        NativeRuntime.Setup(2, 2, 4); NativeRuntime.Add(0); NativeRuntime.Add(4);
        NativeRuntime.Query = new[] { 4, 0 }; NativeRuntime.X[0] = 2; NativeRuntime.X[1] = 1;
        Check(NearbyRemoval.NeedsBegin(NativeRuntime.Field), "restored active work requires Begin after scanner Reset");
        Begin(); Check(!NearbyRemoval.NeedsBegin(NativeRuntime.Field), "already bound scanner does not restart every frame");
        Check(NearbyRemoval.NeedsBegin((IntPtr)999), "world switch needs a fresh scan");
        int index = -1; for (int i = 0; i < 20 && !Next(out index); i++) { }
        Check(index == 4 && NearbyRemoval.LocalPicks == 1, "native local query remains first and sorted by actual positions");
        NearbyRemoval.Reset(); Check(NearbyRemoval.NeedsBegin(NativeRuntime.Field), "restore reset cannot retain exhausted scan binding");
        Check(!NearbyRemoval.Next(out index), "unbound scanner safely returns false until Work rebinds");
    }
    public static int Main()
    {
        try
        {
            State<Stopwatch>("clock").Stop(); // deterministic retry scheduling without sleeps
            DeckCoverage(); LateGrowthBehindCursor(); NativeMaterialization(); NearestFirst(); NoProgressBackoff(); RestoreAndLocalPriority();
            Console.WriteLine("CARROT_NEARBY_REMOVAL checks={0} failures=0", checks); return 0;
        }
        catch (Exception e) { Console.Error.WriteLine(e); return 1; }
        finally { NearbyRemoval.Reset(); NativeRuntime.Free(); }
    }
}
namespace TikMnG.Carrot
{
    public static class NativeRuntime
    {
        public sealed class Arg
        {
            public object Value;
            public static Arg I(int v) { return new Arg { Value = v }; } public static Arg F(float v) { return new Arg { Value = v }; }
            public static Arg B(bool v) { return new Arg { Value = v }; } public static Arg Ref(IntPtr v) { return new Arg { Value = v }; }
            public static Arg Bytes(byte[] v) { return new Arg { Value = v }; }
        }
        public static readonly IntPtr Field = (IntPtr)100;
        public static HashSet<int> Visible = new HashSet<int>(), Hidden = new HashSet<int>();
        static readonly List<IntPtr> memory = new List<IntPtr>(); static readonly Dictionary<IntPtr, byte[]> boxes = new Dictionary<IntPtr, byte[]>();
        static IntPtr counts, mapping, items; static IntPtr[] positions; static int plots, ground, per, nextBox = 10000;
        public static int[] Query; public static float[] X;
        public static int Materializes, CenterReads, DeckPositionReads, InvalidCenterReads, HpQueries, Total;
        static IntPtr Array(int count, int size) { var p = Marshal.AllocHGlobal(32 + count * size); memory.Add(p); Marshal.Copy(new byte[32 + count * size], 0, p, 32 + count * size); Marshal.WriteInt64(p, 24, count); return p; }
        public static void Free() { foreach (var p in memory) Marshal.FreeHGlobal(p); memory.Clear(); boxes.Clear(); }
        public static void Setup(int plotCount, int groundCount, int slots)
        {
            NearbyRemoval.Reset(); Free(); plots = plotCount; ground = groundCount; per = slots;
            Visible.Clear(); Hidden.Clear(); Total = Materializes = CenterReads = DeckPositionReads = InvalidCenterReads = HpQueries = 0;
            counts = Array(plots, 4); mapping = Array(plots, 4); items = Array(65536, 4); positions = new IntPtr[plots]; X = new float[plots]; Query = new int[0];
            for (int i = 0; i < plots; i++) { Marshal.WriteInt32(mapping, 32 + i * 4, i < ground ? i : 0); X[i] = i + 1; }
        }
        public static void Add(int index) { if (Visible.Add(index)) ChangeCount(index, 1); }
        public static void ChangeCount(int index, int delta) { int plot = index / per; Marshal.WriteInt32(counts, 32 + plot * 4, Marshal.ReadInt32(counts, 32 + plot * 4) + delta); Total += delta; }
        static byte[] Point(float x) { var b = new byte[12]; Buffer.BlockCopy(BitConverter.GetBytes(x), 0, b, 0, 4); return b; }
        static IntPtr Box(byte[] value) { var p = (IntPtr)nextBox++; boxes[p] = value; return p; }
        public static int Int(IntPtr value) { return value.ToInt32(); }
        public static bool Bool(IntPtr value) { return value != IntPtr.Zero; }
        public static byte[] CopyUnboxed(IntPtr value, int size) { if (boxes[value].Length != size) throw new Exception("bad vector size"); return boxes[value]; }
        public static IntPtr TypeOf(IntPtr obj) { return (IntPtr)300; } public static IntPtr New(IntPtr type) { return (IntPtr)200; }
        public static IntPtr RefField(IntPtr owner, string name)
        {
            if (name == "_grown") return counts; if (name == "_plotSector") return mapping; if (name == "_patch") return (IntPtr)200; if (name == "_items") return items;
            if (name == "Pos") { int plot = owner.ToInt32() - 1000; if (plot >= ground) DeckPositionReads++; if (positions[plot] == IntPtr.Zero) { positions[plot] = Array(per, 12); for (int k = 0; k < per; k++) Marshal.Copy(Point(X[plot]), 0, IntPtr.Add(positions[plot], 32 + k * 12), 12); } return positions[plot]; }
            throw new Exception("Unexpected field " + name);
        }
        public static IntPtr Call(IntPtr owner, string name, params Arg[] args)
        {
            if (name == "get_PerSector") return (IntPtr)per; if (name == "get_SectorCount") return (IntPtr)ground; if (name == "get_Count" && owner == Field) return (IntPtr)(plots * per);
            if (name == "get_GrownCount") return (IntPtr)Total; if (name == "get_Count") return (IntPtr)Query.Length; if (name == "Clear") return IntPtr.Zero;
            if (name == "QueryRadius") { for (int i = 0; i < Query.Length; i++) Marshal.WriteInt32(items, 32 + i * 4, Query[i]); return IntPtr.Zero; }
            int id = args.Length > 0 && args[0].Value is int ? (int)args[0].Value : -1;
            if (name == "SectorCenter") { CenterReads++; if (id < 0 || id >= ground) { InvalidCenterReads++; throw new Exception("SectorCenter called with deck index"); } return Box(Point(X[id])); }
            if (name == "PlotGrid") throw new Exception("Unsupported native value-type invocation must not be used");
            if (name == "Materialize") { Materializes++; var expose = new List<int>(); foreach (int hidden in Hidden) if (hidden / per == id) expose.Add(hidden); foreach (int hidden in expose) { Hidden.Remove(hidden); Visible.Add(hidden); } return (IntPtr)(1000 + id); }
            if (name == "IsGrown") { HpQueries++; return Visible.Contains(id) ? (IntPtr)1 : IntPtr.Zero; }
            throw new Exception("Unexpected native call " + name);
        }
    }
}
