using System;
using System.Diagnostics;
using System.IO;
using System.Security.Cryptography;
using N = TikMnG.Carrot.NativeRuntime;
using A = TikMnG.Carrot.NativeRuntime.Arg;

namespace TikMnG.Carrot
{
    public static class GameCheckpoint
    {
        public sealed class Closing
        {
            public NativeWorkState State;
            public string Planet, Journal;
            internal IntPtr PreviousTask;
            internal UIntPtr PreviousTaskHandle;
            internal IntPtr SaveTask;
            internal UIntPtr SaveTaskHandle;
            internal Stopwatch Clock;
            internal bool QuitReturned, Failed;
        }

        static string planet, journal, preparedPlanet, preparedHash, preparedLegacyHash, preparedV2Hash;
        static string[] preparedBackupHashes=new string[0];
        static IntPtr field;
        static DateTime lastWrite;
        static bool blocked, boundWorld, closeCommitted;
        static Closing closing;
        static string closeError = "";
        public static bool Blocked { get { return blocked; } }
        // Tick on the game thread even in the menu. Defer application exit while
        // pending; forced exit leaves an inflight journal, never a clean receipt.
        public static bool PendingClose { get { return closing != null; } }
        public static string CloseError { get { return closeError; } }
        public static bool CloseCommitted { get { return closeCommitted; } }
        public static bool CanCaptureClose { get { return !blocked && !PendingClose && field != IntPtr.Zero && !string.IsNullOrEmpty(journal); } }
        static IntPtr SaveType() { return N.Class("CarrotPlanet.dll", "CarrotPlanet.Net", "SaveSystem"); }

        static string PrivatePlanet(int slot)
        {
            string path = Path.GetFullPath(N.ReadText(N.Static(SaveType(), "PlanetOf", A.I(slot))));
            string data = Environment.GetEnvironmentVariable("CARROT_USER_DATA");
            if (string.IsNullOrWhiteSpace(data)) data = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData),
                "TikMnG", "CarrotPlanet", WorldSetup.StorageSchema);
            string intended = Path.GetFullPath(data).TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar;
            if (!path.StartsWith(intended, StringComparison.OrdinalIgnoreCase)) throw new Exception("Özel kayıt yolu doğrulanamadı.");
            return path;
        }

        static string Hash(string file)
        {
            // Native publication is checked after its task completes; a sharing
            // violation must not be mistaken for a successful checkpoint.
            return CheckpointFingerprint.ForFile(file);
        }

        public static void Prepare(int slot)
        {
            if (PendingClose) Tick();
            if (PendingClose) throw new Exception(string.IsNullOrEmpty(closeError)
                ? "Önceki gezegenin yerel kaydı tamamlanıyor; bitmeden yeni gezegen açılmadı."
                : closeError);
            blocked = true;
            closeCommitted = false;
            preparedPlanet = preparedHash = preparedLegacyHash = null;
            string next = PrivatePlanet(slot);
            string hash = Hash(next); // BEFORE Host can write metadata.
            preparedLegacyHash = CheckpointFingerprint.RawHash(next);
            preparedV2Hash = CheckpointFingerprint.LegacyForFile(next);
            preparedBackupHashes = CheckpointFingerprint.CompatibleBackupHashes(next);
            preparedPlanet = next;
            preparedHash = hash;
            field = IntPtr.Zero; // A fresh bind cannot rely on pointer reuse.
        }

        public static void Enter(IntPtr current)
        {
            if (current == IntPtr.Zero || current == field || PendingClose) return;
            blocked = true;
            int slot = N.Int(N.Static(SaveType(), "get_Active"));
            string next = PrivatePlanet(slot);
            if (!string.Equals(preparedPlanet, next, StringComparison.OrdinalIgnoreCase) || preparedHash == null)
                throw new Exception("Gezegen açılmadan önce kayıt doğrulanmadı; bekleyen eylemler uygulanmadı.");
            string nextJournal = Path.Combine(Path.GetDirectoryName(next), "tikmng-work-v1.json");
            // First entry keeps unassigned commands received while in the menu;
            // rebinding an old world detaches its world-scoped runtime queue.
            GameControl.DetachWorldWork(boundWorld);
            boundWorld = true;
            var saved = WorkJournal.Load(nextJournal);
            field = current;
            planet = next;
            journal = nextJournal;
            if (!string.IsNullOrEmpty(saved.Error))
            {
                NativeUi.Message("Bekleyen eylem kaydı okunamadı; kayıt korunuyor.");
                return;
            }
            if (!File.Exists(journal)) { blocked = false; return; }
            if (saved.CheckpointId != preparedHash && saved.CheckpointId != preparedLegacyHash && saved.CheckpointId != preparedV2Hash && Array.IndexOf(preparedBackupHashes,saved.CheckpointId)<0)
            {
                GameControl.RestoreReceipts(saved);
                NativeUi.Message("Önceki kapanış tamamlanmamış. Bekleyen eylemler korunuyor; otomatik tekrar durduruldu.");
                return;
            }
            GameControl.RestoreWork(saved);
            blocked = false;
            N.Log("Saved gift work restored for slot " + slot + "; pre-Host native checkpoint matched.");
        }

        public static void Changed(bool immediate = false)
        {
            if (blocked || PendingClose || string.IsNullOrEmpty(journal) || (!immediate && (DateTime.UtcNow - lastWrite).TotalSeconds < 1)) return;
            try
            {
                var state = GameControl.CaptureWork();
                state.WorldKey = "carrot-private";
                // This is deliberately NOT a clean checkpoint. Hashing an
                // autosave being written can temporarily deny file access.
                state.CheckpointId = "inflight:" + preparedHash;
                WorkJournal.Save(journal, state);
                lastWrite = DateTime.UtcNow;
            }
            catch (Exception error) { blocked = true; Report("Eylem kaydı yazılamadı: " + error.Message); }
        }

        public static Closing BeforeQuit()
        {
            if (PendingClose) return closing;
            if (string.IsNullOrEmpty(journal) || field == IntPtr.Zero || blocked)
            {
                // A missing capture is not a completed close. In particular,
                // do not let NativeExit mistake a loading/blocked world for menu.
                if (N.Static(N.Class("CarrotPlanet.dll", "CarrotPlanet.Net", "NetPlayer"), "get_Local") != IntPtr.Zero ||
                    N.Static(N.Class("CarrotPlanet.dll", "CarrotPlanet.Net", "NetWorld"), "get_Instance") != IntPtr.Zero)
                {
                    closeCommitted = false;
                    closeError = "Etkin gezegenin eylem kaydı kapanışa hazır değil; kayıt korunuyor.";
                    throw new InvalidOperationException(closeError);
                }
                return null;
            }
            blocked = true;
            closeCommitted = false;
            var result = new Closing { Planet = planet, Journal = journal, Clock = Stopwatch.StartNew() };
            closing = result;
            closeError = "";
            try
            {
                var state = GameControl.CaptureWork();
                state.WorldKey = "carrot-private";
                state.CheckpointId = "inflight:" + preparedHash;
                result.State = state;
                // Publish the remainder first. A failed capture/request leaves
                // PendingClose + CloseError, never an apparent successful close.
                WorkJournal.Save(journal, state);
                var save = SaveType();
                result.PreviousTask = N.StaticRef(save, "_pending");
                if (result.PreviousTask != IntPtr.Zero) result.PreviousTaskHandle = N.Keep(result.PreviousTask);
                // Metadata108: SaveNow (0x721ec0) calls Save(false), then Flush.
                // Flush only waits; it never clears/replaces _pending. Save's
                // same-frame guard (0x72214d..0x722170) CAN reuse the old task.
                // Invalidate only that coalescing marker, so this explicit close
                // captures a NEW native snapshot even after a same-frame autosave.
                N.SetStatic(save, "_savedFrame", BitConverter.GetBytes(-1));
                N.Static(save, "SaveNow");
                var task = N.StaticRef(save, "_pending");
                if (task == IntPtr.Zero || task == result.PreviousTask)
                    throw new IOException("SaveNow yeni bir yerel kayıt görevi yayımlamadı; kapanış doğrulanmadı.");
                HoldTask(result, task);
                N.Log("WORK_CHECKPOINT_WAIT: explicit SaveNow requested a new native task.");
                return result;
            }
            catch (Exception error) { Fail(result, error); throw; }
        }

        public static void AfterQuit(Closing result)
        {
            if (result == null || !Object.ReferenceEquals(result, closing)) return;
            result.QuitReturned = true;
            // Our fresh SaveNow was requested BEFORE the original Quit. Quit
            // may leave world/player alive until Application actually exits.
            Tick();
        }

        public static void Tick()
        {
            var result = closing;
            if (result == null || result.Failed) return;
            try
            {
                if (result.Clock.Elapsed.TotalSeconds > 30)
                    throw new TimeoutException("Yerel gezegen kaydı 30 saniyede tamamlanmadı; bekleyen eylemler korundu, kapanış doğrulanmadı.");
                if (!result.QuitReturned) return;
                var task = N.StaticRef(SaveType(), "_pending");
                // PreviousTask stays rooted, preventing pointer recycling from
                // making an old completed autosave look like a new close save.
                if (task == IntPtr.Zero || task == result.PreviousTask || result.SaveTask == IntPtr.Zero)
                    throw new IOException("Yeni yerel kayıt görevi kayboldu; kapanış doğrulanmadı.");
                // The original Quit/Curtain may have published a later save.
                // Follow that task too; a completed earlier task is insufficient.
                HoldTask(result, task);
                if (!N.Bool(N.Call(task, "get_IsCompleted"))) return;
                if (N.Bool(N.Call(task, "get_IsCanceled")) || N.Bool(N.Call(task, "get_IsFaulted")))
                    throw new IOException("Yerel gezegen kayıt görevi başarısız; bekleyen eylemler korundu.");
                string hash = Hash(result.Planet);
                if (hash == "new") throw new IOException("Yerel gezegen kayıt dosyası oluşmadı; bekleyen eylemler korundu.");
                if (N.StaticRef(SaveType(), "_pending") != task) return;
                result.State.CheckpointId = hash;
                WorkJournal.Save(result.Journal, result.State);
                N.Log("WORK_CHECKPOINT_COMMITTED nativeTask=completed checkpointHash=" + hash + "; private world and pending gift work saved.");
                Release(result);
                closing = null;
                closeCommitted = true;
                field = IntPtr.Zero;
                planet = journal = preparedPlanet = preparedHash = preparedLegacyHash = null;
                GameControl.DetachWorldWork(true);
                boundWorld = false;
                // Blocked until the next explicitly prepared world binds.
            }
            catch (Exception error)
            {
                // Any failure keeps the on-disk inflight snapshot. No replay.
                Fail(result, error);
            }
        }

        static void HoldTask(Closing result, IntPtr task)
        {
            if (result.SaveTask == task) return;
            UIntPtr handle = N.Keep(task);
            if (result.SaveTaskHandle != UIntPtr.Zero) N.Release(result.SaveTaskHandle);
            result.SaveTask = task;
            result.SaveTaskHandle = handle;
        }

        static void Fail(Closing result, Exception error)
        {
            result.Failed = true;
            closeCommitted = false;
            closeError = error.Message;
            Release(result);
            Report("WORK_CHECKPOINT_FAILED: " + error.Message);
        }

        static void Release(Closing result)
        {
            if (result.SaveTaskHandle != UIntPtr.Zero)
            {
                N.Release(result.SaveTaskHandle);
                result.SaveTaskHandle = UIntPtr.Zero;
            }
            if (result.PreviousTaskHandle != UIntPtr.Zero)
            {
                N.Release(result.PreviousTaskHandle);
                result.PreviousTaskHandle = UIntPtr.Zero;
            }
        }

        static void Report(string message)
        {
            N.Log(message);
            try { NativeUi.Message(message); }
            catch (Exception error) { N.Log("Checkpoint notification unavailable: " + error.Message); }
        }
    }
}
