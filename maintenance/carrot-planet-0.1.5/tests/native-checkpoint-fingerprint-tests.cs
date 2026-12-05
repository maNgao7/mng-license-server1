using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using TikMnG.Carrot;

// CoreCLR only: compile alongside the REAL CheckpointFingerprint.cs.
// Real v9 snapshots are read-only; every mutation is a full copy under QA.
internal static class NativeCheckpointFingerprintRegression
{
    static int checks;
    static string fixtures, probe;
    static readonly List<object> evidence = new List<object>();

    static void Check(bool ok, string label)
    {
        checks++;
        if (!ok) throw new Exception(label);
    }

    static string Raw(string file)
    {
        using (var sha = SHA256.Create())
            return BitConverter.ToString(sha.ComputeHash(File.ReadAllBytes(file))).Replace("-", "").ToLowerInvariant();
    }

    static JsonObject Read(string file) { return JsonNode.Parse(File.ReadAllText(file)).AsObject(); }
    static JsonNode Copy(JsonNode value) { return value == null ? null : JsonNode.Parse(value.ToJsonString()); }
    static JsonNode Child(JsonNode node, string key)
    {
        return node is JsonArray ? node[Int32.Parse(key)] : node[key];
    }

    static JsonNode Different(JsonNode value)
    {
        if (value == null) return JsonValue.Create("new-protected-value");
        if (value is JsonObject)
        {
            var result = Copy(value).AsObject();
            result["_fingerprintProbe"] = 1;
            return result;
        }
        if (value is JsonArray)
        {
            var result = Copy(value).AsArray();
            if (result.Count == 0) result.Add(1);
            else result[0] = Different(result[0]);
            return result;
        }
        var scalar = value.AsValue();
        string text;
        bool flag;
        if (scalar.TryGetValue<string>(out text)) return JsonValue.Create(text + "_changed");
        if (scalar.TryGetValue<bool>(out flag)) return JsonValue.Create(!flag);
        return JsonValue.Create(scalar.GetValue<double>() + 1);
    }

    static void Mutation(JsonObject baseline, string baselineHash, bool ignored, params string[] path)
    {
        var changed = Copy(baseline).AsObject();
        JsonNode parent = changed;
        for (int i = 0; i < path.Length - 1; i++) parent = Child(parent, path[i]);
        string leaf = path[path.Length - 1];
        JsonNode replacement = Different(parent[leaf]);
        if (ignored && parent[leaf] is JsonObject && parent[leaf].AsObject().Count > 0)
        {
            replacement = Copy(parent[leaf]);
            string component = parent[leaf].AsObject().First().Key;
            replacement[component] = Different(replacement[component]);
        }
        parent[leaf] = replacement;
        File.WriteAllText(probe, changed.ToJsonString());
        string after = CheckpointFingerprint.ForFile(probe), label = String.Join(".", path);
        Check((after == baselineHash) == ignored, (ignored ? "volatile field changed hash: " : "protected field lost: ") + label);
        evidence.Add(new { path = label, ignored = ignored, before = baselineHash, after = after });
    }

    static JsonNode ReverseObjectOrder(JsonNode node)
    {
        if (node is JsonObject)
        {
            var result = new JsonObject();
            foreach (var property in node.AsObject().Reverse()) result[property.Key] = ReverseObjectOrder(property.Value);
            return result;
        }
        if (node is JsonArray)
        {
            var result = new JsonArray();
            foreach (var value in node.AsArray()) result.Add(ReverseObjectOrder(value));
            return result;
        }
        return Copy(node);
    }

    static void Differences(JsonNode before, JsonNode after, string path, List<string> output)
    {
        if (before is JsonObject && after is JsonObject)
        {
            foreach (var key in before.AsObject().Select(p => p.Key).Union(after.AsObject().Select(p => p.Key)))
                Differences(before[key], after[key], path == "" ? key : path + "." + key, output);
        }
        else if (before is JsonArray && after is JsonArray && before.AsArray().Count == after.AsArray().Count)
        {
            for (int i = 0; i < before.AsArray().Count; i++) Differences(before[i], after[i], path + "[" + i + "]", output);
        }
        else if ((before == null ? "null" : before.ToJsonString()) != (after == null ? "null" : after.ToJsonString())) output.Add(path);
    }

    static void Reject(string label, string json)
    {
        File.WriteAllText(probe, json);
        bool rejected = false;
        try { CheckpointFingerprint.ForFile(probe); }
        catch (JsonException) { rejected = true; }
        catch (InvalidDataException) { rejected = true; }
        Check(rejected, "invalid native JSON accepted: " + label);
    }

    static void Run(string planet, string backup)
    {
        var current = Read(planet);
        var previous = Read(backup);
        Check(current["Players"].AsArray().Count > 0 && current["Capsules"].AsArray().Count > 0, "v9 must contain real player and capsule records");
        string currentRaw = Raw(planet), previousRaw = Raw(backup);
        string fingerprint = CheckpointFingerprint.ForFile(planet), backupFingerprint = CheckpointFingerprint.ForFile(backup);
        Check(currentRaw != previousRaw, "v9 snapshots must demonstrate the raw SHA mismatch");
        Check(CheckpointFingerprint.RawHash(planet) == currentRaw && CheckpointFingerprint.RawHash(backup) == previousRaw, "RawHash must remain exact file SHA-256");
        Check(Regex.IsMatch(fingerprint, "^native-v3:[0-9a-f]{64}$"), "versioned native-v3 fingerprint required");
        Check(fingerprint == backupFingerprint, "full v9 final-shutdown snapshot must match its backup domain hash");
        foreach (string key in new[] { "Field", "Bank", "Harvested", "Upgrades" })
            Check(current[key].ToJsonString() == previous[key].ToJsonString(), "real v9 protected snapshot differs: " + key);

        var differences = new List<string>();
        Differences(previous, current, "", differences);
        Check(differences.Count > 0, "real late-autosave differences must be observed");
        foreach (string difference in differences)
            Check(Regex.IsMatch(difference, @"^(DayTime|PlaySeconds|PlayersSeconds|Players\[\d+\]\.(LastSeen|Position|Heading|PlaySeconds)(\..*)?|Capsules\[\d+\]\.(Pos|Facing)(\..*)?)$"), "unexpected real v9 difference: " + difference);
        evidence.Add(new { realSnapshots = true, planet = planet, backup = backup, rawPlanet = currentRaw, rawBackup = previousRaw,
            fingerprint = fingerprint, backupFingerprint = backupFingerprint, differences = differences });

        // Each allowed volatile path is changed on a full native snapshot, not a projected DTO.
        foreach (string name in new[] { "DayTime", "PlaySeconds", "PlayersSeconds" }) Mutation(current, fingerprint, true, name);
        foreach (string name in new[] { "LastSeen", "Position", "Heading", "PlaySeconds" }) Mutation(current, fingerprint, true, "Players", "0", name);
        foreach (string name in new[] { "Pos", "Facing" }) Mutation(current, fingerprint, true, "Capsules", "0", name);

        // Cover every observed protected root/player/capsule field, including IDs and ownership.
        foreach (var property in current)
            if (property.Key != "DayTime" && property.Key != "PlaySeconds" && property.Key != "PlayersSeconds") Mutation(current, fingerprint, false, property.Key);
        foreach (var property in current["Players"][0].AsObject())
            if (!new[] { "LastSeen", "Position", "Heading", "PlaySeconds" }.Contains(property.Key)) Mutation(current, fingerprint, false, "Players", "0", property.Key);
        foreach (var property in current["Capsules"][0].AsObject())
            if (property.Key != "Pos" && property.Key != "Facing") Mutation(current, fingerprint, false, "Capsules", "0", property.Key);

        // Exclusion is path-specific, never a global name filter.
        foreach (string name in new[] { "LastSeen", "Position", "Heading", "Pos", "Facing", "demoEditionContent", "FutureGiftState" })
            Mutation(current, fingerprint, false, name);
        foreach (string name in new[] { "DayTime", "PlayersSeconds", "Pos", "Facing", "FutureGiftState" })
            Mutation(current, fingerprint, false, "Players", "0", name);
        foreach (string name in new[] { "DayTime", "PlaySeconds", "LastSeen", "Position", "Heading", "FutureGiftState" })
            Mutation(current, fingerprint, false, "Capsules", "0", name);

        // The whitelist must apply to every array element; identities and cargo
        // in later elements must remain protected just like element zero.
        File.WriteAllText(probe, current.ToJsonString());
        string legacy = CheckpointFingerprint.LegacyForFile(probe);
        var newClock = Copy(current).AsObject();
        newClock["PlayersSeconds"] = 12345.678;
        newClock["Players"][0]["PlaySeconds"] = 23456.789;
        File.WriteAllText(probe, newClock.ToJsonString());
        Check(CheckpointFingerprint.ForFile(probe) == fingerprint, "new native player-seconds clock cannot block reopen");
        Check(CheckpointFingerprint.LegacyForFile(probe) != legacy, "legacy v2 hash remains byte-policy compatible");
        Check(legacy.StartsWith("native-v2:"), "legacy v2 reader remains versioned");
        File.WriteAllText(probe+".bak", current.ToJsonString());
        var compatible=CheckpointFingerprint.CompatibleBackupHashes(probe);
        Check(compatible.Contains(legacy), "exact old completed checkpoint survives clock-only shutdown changes");
        Check(!compatible.Contains("inflight:"+legacy), "inflight checkpoint cannot become a compatible old checkpoint");
        newClock["Bank"]=Different(newClock["Bank"]);
        File.WriteAllText(probe,newClock.ToJsonString());
        Check(CheckpointFingerprint.CompatibleBackupHashes(probe).Length==0, "bank changes prevent old backup restoration");
        var multiple = Copy(current).AsObject();
        multiple["Players"].AsArray().Add(Copy(current["Players"][0]));
        multiple["Players"][1]["Id"] = "fingerprint-second-player";
        multiple["Capsules"].AsArray().Add(Copy(current["Capsules"][0]));
        multiple["Capsules"][1]["Id"] = -999;
        File.WriteAllText(probe, multiple.ToJsonString());
        string multipleHash = CheckpointFingerprint.ForFile(probe);
        Check(multipleHash != fingerprint, "player/capsule membership must remain protected");
        foreach (string name in new[] { "LastSeen", "Position", "Heading", "PlaySeconds" }) Mutation(multiple, multipleHash, true, "Players", "1", name);
        foreach (string name in new[] { "Pos", "Facing" }) Mutation(multiple, multipleHash, true, "Capsules", "1", name);
        foreach (string name in new[] { "Id", "Basket", "BasketValue" }) Mutation(multiple, multipleHash, false, "Players", "1", name);
        foreach (string name in new[] { "Id", "Count", "Value", "Shelf", "Slot" }) Mutation(multiple, multipleHash, false, "Capsules", "1", name);

        var nested = Copy(current).AsObject();
        nested["FutureState"] = JsonNode.Parse(@"{""DayTime"":1,""PlaySeconds"":2,""Players"":[{""LastSeen"":3,""Position"":4,""Heading"":5}],""Capsules"":[{""Pos"":6,""Facing"":7}]}");
        File.WriteAllText(probe, nested.ToJsonString());
        string nestedHash = CheckpointFingerprint.ForFile(probe);
        Check(nestedHash != fingerprint, "unknown root object must be protected");
        foreach (string name in new[] { "DayTime", "PlaySeconds" }) Mutation(nested, nestedHash, false, "FutureState", name);
        foreach (string name in new[] { "LastSeen", "Position", "Heading" }) Mutation(nested, nestedHash, false, "FutureState", "Players", "0", name);
        foreach (string name in new[] { "Pos", "Facing" }) Mutation(nested, nestedHash, false, "FutureState", "Capsules", "0", name);

        File.WriteAllText(probe, ReverseObjectOrder(current).ToJsonString(new JsonSerializerOptions { WriteIndented = true }));
        Check(CheckpointFingerprint.ForFile(probe) == fingerprint, "object order/whitespace must be canonical");
        Check(CheckpointFingerprint.RawHash(probe) != currentRaw, "canonical formatting fixture must change raw bytes");
        var ordered = Copy(current).AsObject();
        ordered["FutureOrder"] = JsonNode.Parse("[1,2]");
        File.WriteAllText(probe, ordered.ToJsonString());
        string forward = CheckpointFingerprint.ForFile(probe);
        ordered["FutureOrder"] = JsonNode.Parse("[2,1]");
        File.WriteAllText(probe, ordered.ToJsonString());
        Check(CheckpointFingerprint.ForFile(probe) != forward, "array order must remain protected");

        Reject("malformed", "{");
        Reject("non-object", "[]");
        foreach (string required in new[] { "Field", "Bank", "Harvested" })
        {
            var invalid = Copy(current).AsObject();
            invalid.Remove(required);
            Reject("missing " + required, invalid.ToJsonString());
            invalid = Copy(current).AsObject();
            invalid[required] = required == "Field" ? (JsonNode)JsonValue.Create(1) : JsonValue.Create("invalid");
            Reject("wrong type " + required, invalid.ToJsonString());
        }
        string missing = Path.Combine(fixtures, "missing.json");
        Check(CheckpointFingerprint.ForFile(missing) == "new" && CheckpointFingerprint.RawHash(missing) == "new", "missing file sentinel");
        File.WriteAllText(probe, current.ToJsonString());
        using (var busy = new FileStream(probe, FileMode.Open, FileAccess.Read, FileShare.None))
        {
            bool denied = false;
            try { CheckpointFingerprint.ForFile(probe); } catch (IOException) { denied = true; }
            Check(denied, "exclusive native file lock must fail closed");
        }
        Check(Raw(planet) == currentRaw && Raw(backup) == previousRaw, "original native snapshots must stay byte-identical");
    }

    public static int Main(string[] args)
    {
        try
        {
            if (args.Length != 3) throw new ArgumentException("planet backup QA-fixture-directory required");
            fixtures = Path.GetFullPath(args[2]);
            probe = Path.Combine(fixtures, "probe.json");
            Directory.CreateDirectory(fixtures);
            Run(Path.GetFullPath(args[0]), Path.GetFullPath(args[1]));
            Console.WriteLine("FINGERPRINT_RESULT " + JsonSerializer.Serialize(new { checks = checks, failures = 0, evidence = evidence,
                jsonAssembly = typeof(JsonDocument).Assembly.Location, runtime = System.Runtime.InteropServices.RuntimeInformation.FrameworkDescription }));
            Console.WriteLine("CARROT_CHECKPOINT_FINGERPRINT checks={0} failures=0", checks);
            return 0;
        }
        catch (Exception error) { Console.Error.WriteLine(error); return 1; }
    }
}
