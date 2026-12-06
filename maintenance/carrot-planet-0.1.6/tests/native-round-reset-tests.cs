using System;
using System.Collections.Generic;
using TikMnG.Carrot;

// Actual NativeRoundReset; strict managed transport, no IL2CPP/game access.
internal static class NativeRoundResetRegression
{
    static int checks;
    static void Check(bool ok, string label) { checks++; if (!ok) throw new Exception(label); }
    static bool Same(byte[] a, byte[] b)
    {
        if (a == null || b == null || a.Length != b.Length) return false;
        for (int i = 0; i < a.Length; i++) if (a[i] != b[i]) return false;
        return true;
    }
    static void Rejected(string scenario)
    {
        bool caught = false; try { NativeRoundReset.Apply(); } catch (InvalidOperationException) { caught = true; }
        Check(caught, scenario + " surfaces failure");
        Check(NativeRuntime.Mirrors == 0 && NativeRuntime.Selections == 0 && NativeRuntime.PositionWrites == 0 && NativeRuntime.VelocityWrites == 0 && NativeRuntime.SuccessLogs == 0, scenario + " cannot publish player reset");
    }
    public static int Main()
    {
        try
        {
            NativeRuntime.Reset(); NativeRoundReset.Apply();
            Check(NativeRuntime.Sets == 6 && System.Array.TrueForAll(NativeRuntime.Levels, delegate(int n) { return n == 0; }), "native levels reset through every set_Item");
            Check(NativeRuntime.Mirrors == 1 && NativeRuntime.MirroredZeros, "MirrorLevels receives fully reset levels");
            Check(NativeRuntime.Selections == 1 && NativeRuntime.Tool == 0, "Select chooses native tool zero");
            Check(NativeRuntime.Cleanups == 1 && NativeRuntime.Helpers == 0 && NativeRuntime.Trace[0] == "cleanup", "helpers cleaned before resetting levels");
            Check(NativeRuntime.Bank == 9876.5, "native bank unchanged");
            Check(NativeRuntime.FiveTools.Length == 5 && System.Array.TrueForAll(NativeRuntime.FiveTools, delegate(bool b) { return b; }), "five available native tools stay true");
            Check(NativeRuntime.PositionWrites == 1 && Same(NativeRuntime.Position, NativeRuntime.Spawn), "body position receives exact station-zero Vector3");
            Check(NativeRuntime.VelocityWrites == 1 && Same(NativeRuntime.Velocity, new byte[12]), "body linear velocity is zeroed");
            Check(String.Join(",", NativeRuntime.Trace) == "cleanup,set0,set1,set2,set3,set4,set5,mirror,select,spawn0,position,velocity,success", "reset uses ordered native transport without wallet/unlock writes");
            NativeRoundReset.Apply();
            Check(NativeRuntime.Bank == 9876.5 && NativeRuntime.Tool == 0 && NativeRuntime.Helpers == 0 && NativeRuntime.Mirrors == 2, "repeated reset retains bank and settled player state");
            foreach (string unavailable in new[] { "player", "world", "host" })
            {
                NativeRuntime.Reset(); NativeRuntime.PlayerReady = unavailable != "player"; NativeRuntime.WorldReady = unavailable != "world"; NativeRuntime.Host = unavailable != "host";
                Rejected("missing " + unavailable); Check(NativeRuntime.Cleanups == 0 && NativeRuntime.Sets == 0, "readiness veto occurs before cleanup/mutation");
            }
            foreach (int count in new[] { -1, 4097 })
            {
                NativeRuntime.Reset(); NativeRuntime.Count = count; Rejected("invalid levels count " + count);
                Check(NativeRuntime.Sets == 0 && NativeRuntime.Bank == 9876.5, "bad count cannot mutate levels or bank");
            }
            NativeRuntime.Reset(); NativeRuntime.ThrowSet = true; Rejected("native setter error");
            Check(NativeRuntime.Bank == 9876.5 && NativeRuntime.Tool == 4, "setter error leaves bank/tool unchanged");
            Console.WriteLine("CARROT_NATIVE_ROUND_RESET checks={0} failures=0 (offline transport; native ABI unverified)", checks); return 0;
        }
        catch (Exception e) { Console.Error.WriteLine(e); return 1; }
    }
}

namespace TikMnG.Carrot
{
    public static class NativeHelpers
    {
        public static void CleanupBeforeQuit(IntPtr world)
        {
            if (world != NativeRuntime.World) throw new Exception("wrong cleanup world");
            NativeRuntime.Cleanups++; NativeRuntime.Helpers = 0; NativeRuntime.Trace.Add("cleanup");
        }
    }
    public static class NativeRuntime
    {
        public sealed class Arg
        {
            public object Value;
            public static Arg I(int value) { return new Arg { Value = value }; }
            public static Arg Bytes(byte[] value) { return new Arg { Value = (byte[])value.Clone() }; }
        }
        public static readonly IntPtr Player = (IntPtr)11, World = (IntPtr)12, LevelList = (IntPtr)13, Tools = (IntPtr)14, Wrapper = (IntPtr)15, Body = (IntPtr)16, SpawnBox = (IntPtr)17;
        static readonly Dictionary<IntPtr, string> Types = new Dictionary<IntPtr, string>();
        public static readonly List<string> Trace = new List<string>();
        public static bool PlayerReady, WorldReady, Host, ThrowSet, MirroredZeros;
        public static int[] Levels;
        public static bool[] FiveTools;
        public static double Bank;
        public static int Count, Sets, Mirrors, Tool, Selections, Cleanups, Helpers, PositionWrites, VelocityWrites, SuccessLogs;
        public static byte[] Spawn, Position, Velocity;
        public static void Reset()
        {
            Types.Clear(); Trace.Clear(); PlayerReady = WorldReady = Host = true; ThrowSet = MirroredZeros = false;
            Levels = new[] { 3, 1, 9, 8, 2, 7 }; FiveTools = new[] { true, true, true, true, true }; Bank = 9876.5;
            Count = Levels.Length; Tool = 4; Helpers = 3; Sets = Mirrors = Selections = Cleanups = PositionWrites = VelocityWrites = SuccessLogs = 0;
            Spawn = new byte[12]; Buffer.BlockCopy(new[] { 3.25f, -19f, 137.5f }, 0, Spawn, 0, 12); Position = Velocity = null;
        }
        public static IntPtr Class(string assembly, string ns, string name)
        {
            if (assembly != "CarrotPlanet.dll" || (ns != "CarrotPlanet" && ns != "CarrotPlanet.Net")) throw new Exception("unexpected native class");
            var p = (IntPtr)(100 + Types.Count); Types.Add(p, name); return p;
        }
        public static IntPtr Static(IntPtr type, string name, params Arg[] args)
        {
            if (Types[type] == "NetPlayer" && name == "get_Local") return PlayerReady ? Player : IntPtr.Zero;
            if (Types[type] == "NetWorld" && name == "get_Instance") return WorldReady ? World : IntPtr.Zero;
            if (Types[type] == "Stations" && name == "SpawnPoint" && args.Length == 1 && (int)args[0].Value == 0) { Trace.Add("spawn0"); return SpawnBox; }
            throw new Exception("Unexpected Static " + Types[type] + "." + name);
        }
        public static IntPtr RefField(IntPtr self, string name)
        {
            if (self == World && name == "_levels") return LevelList;
            if (self == Player && name == "_body") return Wrapper;
            throw new Exception("Unexpected RefField " + name);
        }
        public static IntPtr Call(IntPtr self, string name, params Arg[] args)
        {
            if (self == Player && name == "get_IsHost") return Host ? (IntPtr)1 : IntPtr.Zero;
            if (self == LevelList && name == "get_Count") return (IntPtr)Count;
            if (self == LevelList && name == "set_Item")
            {
                if (ThrowSet) throw new InvalidOperationException("injected native setter failure");
                int index = (int)args[0].Value, value = (int)args[1].Value;
                if (args.Length != 2 || index != Sets % Levels.Length || value != 0) throw new Exception("wrong native level write");
                Levels[index] = value; Sets++; Trace.Add("set" + index); return IntPtr.Zero;
            }
            if (self == World && name == "MirrorLevels") { Mirrors++; MirroredZeros = System.Array.TrueForAll(Levels, delegate(int n) { return n == 0; }); Trace.Add("mirror"); return IntPtr.Zero; }
            if (self == Player && name == "get_Tools") return Tools;
            if (self == Tools && name == "Select") { if (args.Length != 1 || (int)args[0].Value != 0) throw new Exception("wrong tool"); Tool = 0; Selections++; Trace.Add("select"); return IntPtr.Zero; }
            if (self == Wrapper && name == "get_Body") return Body;
            if (self == Body && (name == "set_position" || name == "set_linearVelocity"))
            {
                byte[] vector = (byte[])args[0].Value; if (args.Length != 1 || vector.Length != 12) throw new Exception("wrong Vector3 ABI bytes");
                if (name == "set_position") { Position = (byte[])vector.Clone(); PositionWrites++; Trace.Add("position"); }
                else { Velocity = (byte[])vector.Clone(); VelocityWrites++; Trace.Add("velocity"); }
                return IntPtr.Zero;
            }
            throw new Exception("Unexpected Call " + name + " (including any bank or tool-unlock mutation)");
        }
        public static byte[] CopyUnboxed(IntPtr p, int bytes) { if (p != SpawnBox || bytes != 12) throw new Exception("wrong spawn vector read"); return (byte[])Spawn.Clone(); }
        public static bool Bool(IntPtr p) { return p != IntPtr.Zero; }
        public static int Int(IntPtr p) { return p.ToInt32(); }
        public static void Log(string message) { if (!message.StartsWith("ROUND_PLAYER_RESET")) throw new Exception("unexpected success log"); SuccessLogs++; Trace.Add("success"); }
    }
}
