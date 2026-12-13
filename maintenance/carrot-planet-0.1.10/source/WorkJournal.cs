using System;
using System.Collections.Generic;
using System.IO;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace TikMnG.Carrot
{
    // Detached data only: never persist an inbox SourceFile path or a native pointer.
    public sealed class NativeWorkCommand
    {
        public string Id { get; set; }
        public string Action { get; set; }
        public int Amount { get; set; }
        public string Text { get; set; }
    }

    public sealed class NativeWorkState
    {
        public int Schema { get; set; }
        // Caller-owned correlation values, not proof that a native save committed.
        public string WorldKey { get; set; }
        public string CheckpointId { get; set; }
        public List<NativeWorkCommand> Queue { get; set; }
        public List<NativeWorkCommand> PlantQueue { get; set; }
        public List<NativeWorkCommand> CollectQueue { get; set; }
        public List<NativeWorkCommand> HelperQueue { get; set; }
        public List<string> Receipts { get; set; }
        public int PendingPlant { get; set; }
        public int PendingCollect { get; set; }
        public int CurrentPlantRequested { get; set; }
        public int CurrentCollectRequested { get; set; }
        public int HelperLeft { get; set; }
        public NativeWorkCommand ActivePlant { get; set; }
        public NativeWorkCommand ActiveCollect { get; set; }
        public NativeWorkCommand ActiveHelper { get; set; }
        public double PrisonSeconds { get; set; }
        public float[] PrisonPosition { get; set; }
        // Optional in existing v2 journals: -1 migrates from the saved native tool.
        public int ToolTier { get; set; }
        public NativeWorkCommand LastPlantGift { get; set; }
        [JsonIgnore]
        public string Error { get; internal set; }

        public NativeWorkState()
        {
            Schema = WorkJournal.Version;
            WorldKey = CheckpointId = Error = "";
            ToolTier = -1;
            Queue = new List<NativeWorkCommand>();
            PlantQueue = new List<NativeWorkCommand>();
            CollectQueue = new List<NativeWorkCommand>();
            HelperQueue = new List<NativeWorkCommand>();
            Receipts = new List<string>();
        }
    }

    // Save one detached snapshot on the caller's game/lifecycle thread. The lock
    // serializes journal IO in this process; it does not lock mutable caller DTOs
    // or coordinate independent processes. Use one writer and a per-world path.
    //
    // Atomic publication protects THIS file only. A crash between a native-world
    // save and this Save can still lose or replay a native mutation, whichever
    // order the caller chooses. SaveNow alone is not a cross-file transaction.
    // Integration must match WorldKey/checkpoints and reconcile an uncertain
    // native commit before replay; this store provides no exactly-once guarantee.
    public static class WorkJournal
    {
        // v2 requires active command identity/presentation for partial jobs.
        // v1 cannot reconstruct those identities and must fail closed on load.
        public const int Version = 2;
        public const int MaxReceipts = 50000;
        public const int MaxQueue = 128;
        public const int MaxJobs = 64;
        public const int MaxAmount = 1000000;
        public const int MaxText = 16384;
        public const int MaxFileBytes = 64 * 1024 * 1024;
        static readonly object Sync = new object();
        static readonly JsonSerializerOptions Json = new JsonSerializerOptions { MaxDepth = 16 };
        static readonly string[] Fields = {
            "Schema", "WorldKey", "CheckpointId", "Queue", "PlantQueue", "CollectQueue",
            "HelperQueue", "Receipts", "PendingPlant", "PendingCollect",
            "CurrentPlantRequested", "CurrentCollectRequested", "HelperLeft",
            "ActivePlant", "ActiveCollect", "ActiveHelper"
        };

        public static void Save(string path, NativeWorkState state)
        {
            lock (Sync)
            {
                Validate(state);
                byte[] data = JsonSerializer.SerializeToUtf8Bytes(state, Json);
                if (data.Length > MaxFileBytes) throw Invalid("Journal exceeds its file-size limit.");
                string target = Path.GetFullPath(path);
                string directory = Path.GetDirectoryName(target);
                Directory.CreateDirectory(directory);
                string temporary = Path.Combine(directory, Path.GetFileName(target) + "." + Guid.NewGuid().ToString("N") + ".tmp");
                try
                {
                    using (var stream = new FileStream(temporary, FileMode.CreateNew, FileAccess.Write,
                        FileShare.None, 4096, FileOptions.WriteThrough))
                    {
                        stream.Write(data, 0, data.Length);
                        stream.Flush(true);
                    }
                    // Never delete the last committed file as a replacement fallback.
                    if (File.Exists(target)) File.Replace(temporary, target, null);
                    else File.Move(temporary, target);
                }
                finally
                {
                    try { if (File.Exists(temporary)) File.Delete(temporary); }
                    catch (IOException) { }
                    catch (UnauthorizedAccessException) { }
                }
            }
        }

        // Missing file = first run. Invalid/inaccessible file = fresh empty state
        // with Error; the source is preserved. Surface Error before any replay.
        // An error state cannot overwrite that file; reset must be explicit by
        // constructing a new NativeWorkState after the caller handles the error.
        public static NativeWorkState Load(string path)
        {
            lock (Sync)
            {
                try
                {
                    using (var stream = new FileStream(Path.GetFullPath(path), FileMode.Open,
                        FileAccess.Read, FileShare.Read | FileShare.Delete))
                    {
                        if (stream.Length > MaxFileBytes) throw Invalid("Journal exceeds its file-size limit.");
                        using (var document = JsonDocument.Parse(stream, new JsonDocumentOptions { MaxDepth = 16 }))
                            ValidateDocument(document.RootElement);
                        stream.Position = 0;
                        var state = JsonSerializer.Deserialize<NativeWorkState>(stream, Json);
                        Validate(state);
                        return state;
                    }
                }
                catch (FileNotFoundException) { return new NativeWorkState(); }
                catch (DirectoryNotFoundException) { return new NativeWorkState(); }
                catch (Exception error)
                {
                    return new NativeWorkState { Error = "Work journal could not be loaded: " + error.Message };
                }
            }
        }

        static InvalidDataException Invalid(string message) { return new InvalidDataException(message); }

        static void ObjectFields(JsonElement value, string[] allowed, string[] required)
        {
            if (value.ValueKind != JsonValueKind.Object) throw Invalid("Expected a journal object.");
            var seen = new HashSet<string>(StringComparer.Ordinal);
            foreach (var property in value.EnumerateObject())
                if (!seen.Add(property.Name) || Array.IndexOf(allowed, property.Name) < 0)
                    throw Invalid("Unknown or duplicate journal property: " + property.Name);
            foreach (string field in required)
                if (!seen.Contains(field)) throw Invalid("Missing journal property: " + field);
        }

        static void ValidateDocument(JsonElement root)
        {
            // Require even zero-valued counters and empty queues: constructor
            // defaults must not silently turn an incomplete document into success.
            var allowed = new List<string>(Fields);
            allowed.Add("PrisonSeconds");
            allowed.Add("PrisonPosition");
            allowed.Add("ToolTier");
            allowed.Add("LastPlantGift");
            ObjectFields(root, allowed.ToArray(), Fields);
            JsonElement prisonSeconds, prisonPosition;
            if (root.TryGetProperty("PrisonSeconds", out prisonSeconds) != root.TryGetProperty("PrisonPosition", out prisonPosition))
                throw Invalid("Incomplete prison state.");
            if (root.GetProperty("Schema").GetInt32() != Version) throw Invalid("Unsupported work journal schema.");
            string[] commandFields = { "Id", "Action", "Amount", "Text" };
            JsonElement lastGift;
            if (root.TryGetProperty("LastPlantGift", out lastGift) && lastGift.ValueKind != JsonValueKind.Null)
                ObjectFields(lastGift, commandFields, commandFields);
            foreach (string name in new[] { "Queue", "PlantQueue", "CollectQueue", "HelperQueue", "Receipts" })
            {
                var list = root.GetProperty(name);
                int limit = name == "Queue" ? MaxQueue : name == "Receipts" ? MaxReceipts : MaxJobs;
                if (list.ValueKind != JsonValueKind.Array || list.GetArrayLength() > limit)
                    throw Invalid("Invalid or oversized journal list: " + name);
                if (name != "Receipts")
                    foreach (var command in list.EnumerateArray()) ObjectFields(command, commandFields, commandFields);
            }
            foreach (string name in new[] { "ActivePlant", "ActiveCollect", "ActiveHelper" })
                if (root.GetProperty(name).ValueKind != JsonValueKind.Null)
                    ObjectFields(root.GetProperty(name), commandFields, commandFields);
        }

        static void StringLimit(string value, int maximum, bool required, string name)
        {
            if ((required && String.IsNullOrWhiteSpace(value)) || (value != null && value.Length > maximum))
                throw Invalid("Invalid journal " + name + ".");
        }

        static void Amount(int value, int maximum, string name)
        {
            if (value < 0 || value > maximum) throw Invalid("Invalid journal " + name + ".");
        }

        static void Commands(List<NativeWorkCommand> commands, int maximum, string action,
            HashSet<string> jobs, HashSet<string> receipts)
        {
            if (commands == null || commands.Count > maximum) throw Invalid("Invalid journal command queue.");
            var ids = new HashSet<string>(StringComparer.Ordinal);
            foreach (var command in commands)
            {
                if (command == null) throw Invalid("Null journal command.");
                StringLimit(command.Id, 200, true, "command ID");
                StringLimit(command.Action, 64, true, "command action");
                // Presentation JSON is opaque; preserve it without interpreting
                // sender URLs or granting paths/network authority to this store.
                StringLimit(command.Text, MaxText, false, "command text");
                Amount(command.Amount, action == "helper" ? 3 : MaxAmount, "command amount");
                if (!ids.Add(command.Id)) throw Invalid("Duplicate command in journal queue.");
                if (action != null)
                {
                    if (command.Action != action || command.Amount == 0 || !jobs.Add(command.Id))
                        throw Invalid("Invalid or duplicated journal job.");
                }
                // A replay may be waiting in Queue while its already receipted
                // job is still pending. The caller must suppress it by receipt.
                else if (jobs.Contains(command.Id) && !receipts.Contains(command.Id))
                    throw Invalid("Unreceipted command duplicates a pending job.");
            }
        }

        static void Active(NativeWorkCommand command, string action, int pending, int requested,
            HashSet<string> jobs, HashSet<string> receipts)
        {
            if (command == null)
            {
                if (pending != 0 || requested != 0) throw Invalid("Active journal command identity is missing.");
                return;
            }
            Commands(new List<NativeWorkCommand> { command }, 1, action, jobs, receipts);
            if (command.Amount != requested || pending > command.Amount)
                throw Invalid("Active journal command does not match its requested/remainder amounts.");
        }

        static void Validate(NativeWorkState state)
        {
            if (state == null || state.Schema != Version) throw Invalid("Unsupported work journal schema.");
            if (!String.IsNullOrEmpty(state.Error)) throw Invalid("Handle the journal load error before saving a new state.");
            StringLimit(state.WorldKey, 256, false, "world key");
            StringLimit(state.CheckpointId, 256, false, "checkpoint ID");
            if (state.Receipts == null || state.Receipts.Count > MaxReceipts) throw Invalid("Invalid journal receipt list.");
            var receipts = new HashSet<string>(StringComparer.Ordinal);
            foreach (string id in state.Receipts)
            {
                StringLimit(id, 200, true, "receipt ID");
                if (!receipts.Add(id)) throw Invalid("Duplicate journal receipt.");
            }
            var jobs = new HashSet<string>(StringComparer.Ordinal);
            Commands(state.PlantQueue, MaxJobs, "plant", jobs, receipts);
            Commands(state.CollectQueue, MaxJobs, "collect", jobs, receipts);
            Commands(state.HelperQueue, MaxJobs, "helper", jobs, receipts);
            Amount(state.PendingPlant, MaxAmount, "pending plant amount");
            if (state.ToolTier < -1 || state.ToolTier > 11) throw Invalid("Invalid tool tier.");
            if (state.LastPlantGift != null) {
                StringLimit(state.LastPlantGift.Id, 200, true, "last planting gift ID");
                StringLimit(state.LastPlantGift.Text, MaxText, false, "last planting gift presentation");
                if (state.LastPlantGift.Amount < 1 || state.LastPlantGift.Amount > MaxAmount ||
                    (state.LastPlantGift.Action != "plant" && state.LastPlantGift.Action != "plant_creature"))
                    throw Invalid("Invalid last planting gift.");
            }
            Amount(state.PendingCollect, MaxAmount, "pending collect amount");
            Amount(state.CurrentPlantRequested, MaxAmount, "requested plant amount");
            Amount(state.CurrentCollectRequested, MaxAmount, "requested collect amount");
            Amount(state.HelperLeft, 3, "pending helper amount");
            if (state.PendingPlant > state.CurrentPlantRequested || state.PendingCollect > state.CurrentCollectRequested)
                throw Invalid("Pending journal work exceeds its requested amount.");
            Active(state.ActivePlant, "plant", state.PendingPlant, state.CurrentPlantRequested, jobs, receipts);
            Active(state.ActiveCollect, "collect", state.PendingCollect, state.CurrentCollectRequested, jobs, receipts);
            Active(state.ActiveHelper, "helper", state.HelperLeft,
                state.ActiveHelper == null ? 0 : state.ActiveHelper.Amount, jobs, receipts);
            Commands(state.Queue, MaxQueue, null, jobs, receipts);
            if (Double.IsNaN(state.PrisonSeconds) || Double.IsInfinity(state.PrisonSeconds) ||
                state.PrisonSeconds < 0 || state.PrisonSeconds > Int32.MaxValue)
                throw Invalid("Invalid prison duration.");
            if (state.PrisonSeconds == 0) {
                if (state.PrisonPosition != null) throw Invalid("Inactive prison retains a position.");
            } else {
                if (state.PrisonPosition == null || state.PrisonPosition.Length != 3) throw Invalid("Missing prison position.");
                double length = 0;
                foreach (float coordinate in state.PrisonPosition) {
                    if (Single.IsNaN(coordinate) || Single.IsInfinity(coordinate) || Math.Abs(coordinate) > 100000)
                        throw Invalid("Invalid prison position.");
                    length += coordinate * (double)coordinate;
                }
                if (length < 1) throw Invalid("Prison position is outside the planet.");
            }
        }
    }
}
