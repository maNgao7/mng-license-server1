using System;
using System.Collections.Generic;
using System.IO;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using Newtonsoft.Json;
#if !MARKET_USER_SOUND_PURE
using System.Collections;
using System.Threading;
using UnityEngine;
using UnityEngine.Networking;
#endif

namespace TikMnG.Market
{
    public sealed class MarketSoundImportResult
    {
        public MarketSound Sound { get; internal set; }
        public string Error { get; internal set; }
        public bool Cancelled { get; internal set; }
        public bool Success { get { return Sound != null && string.IsNullOrEmpty(Error); } }
    }

    // No action/settings/receipt paths are accepted by this store.
    public sealed class MarketUserSoundStore
    {
        public const int MaximumBytes = 20 * 1024 * 1024, MaximumEntries = 64;
        public const float MaximumSeconds = 120;
        sealed class Catalog
        {
            public int schema;
            public List<MarketSound> sounds;
        }
        readonly string folder;
        List<MarketSound> entries = new List<MarketSound>();
        public string Folder { get { return folder; } }
        string CatalogPath { get { return Path.Combine(folder, "catalog-v1.json"); } }
        public IList<MarketSound> Entries
        {
            get { return entries.ConvertAll(Copy).AsReadOnly(); }
        }
        public MarketUserSoundStore(string dataRoot)
        {
            if (string.IsNullOrWhiteSpace(dataRoot) || !Path.IsPathRooted(dataRoot))
                throw new ArgumentException("Ses veri kökü mutlak bir yerel yol olmalı.");
            folder = Path.Combine(Path.GetFullPath(dataRoot), "user-sounds");
            CheckLocal(folder);
        }
        internal static void CheckLocal(string path)
        {
            if (!Path.IsPathRooted(path) || path.StartsWith(@"\\", StringComparison.Ordinal) ||
                path.IndexOf(':', 2) >= 0 || path.IndexOfAny(new[] { '"', '<', '>', '|', '\0' }) >= 0)
                throw new InvalidDataException("Yalnız yerel dosya yolu kullanılabilir.");
            for (string part = path; !string.IsNullOrEmpty(part); part = Path.GetDirectoryName(part))
                if ((File.Exists(part) || Directory.Exists(part)) &&
                    (File.GetAttributes(part) & FileAttributes.ReparsePoint) != 0)
                    throw new InvalidDataException("Bağlantılı ses yolları kullanılamaz.");
        }
        public IList<MarketSound> Load()
        {
            CheckLocal(folder);
            CheckLocal(CatalogPath);
            var next = new List<MarketSound>();
            if (File.Exists(CatalogPath))
            {
                if (new FileInfo(CatalogPath).Length > 128 * 1024)
                    throw new InvalidDataException("Özel ses kataloğu çok büyük; mevcut dosya korunuyor.");
                Catalog catalog;
                try { catalog = JsonConvert.DeserializeObject<Catalog>(File.ReadAllText(CatalogPath)); }
                catch (JsonException) { throw new InvalidDataException("Özel ses kataloğu bozuk; mevcut dosya korunuyor."); }
                if (catalog == null || catalog.schema != 1 || catalog.sounds == null || catalog.sounds.Count > MaximumEntries)
                    throw new InvalidDataException("Özel ses kataloğunun sürümü veya içeriği geçersiz.");
                var ids = new HashSet<string>(StringComparer.Ordinal);
                foreach (var sound in catalog.sounds)
                {
                    ValidateEntry(sound);
                    if (!ids.Add(sound.id)) throw new InvalidDataException("Tekrarlanan özel ses kimliği.");
                    next.Add(Copy(sound));
                }
            }
            entries = next;
            return Entries;
        }
        public static bool IsCustomId(string id)
        {
            // 7 + 56 = 63 characters, within the existing host's 64-character limit.
            return Regex.IsMatch(id ?? "", "^custom_[a-f0-9]{56}$");
        }
        public string ResolvePath(string id)
        {
            if (!IsCustomId(id)) throw new InvalidDataException("Özel ses kimliği geçersiz.");
            var sound = entries.Find(x => x.id == id);
            if (sound == null) throw new FileNotFoundException("Seçilen özel ses katalogda yok.");
            CheckLocal(folder);
            string path = Path.Combine(folder, sound.file);
            CheckLocal(path);
            if (!File.Exists(path)) throw new FileNotFoundException("Seçilen ses dosyası yok: " + sound.title);
            if (new FileInfo(path).Length > MaximumBytes || Hash(File.ReadAllBytes(path)) != sound.assetSha256)
                throw new InvalidDataException("Seçilen özel ses dosyası doğrulanamadı: " + sound.title);
            return path;
        }
        public static byte[] ReadInput(string path)
        {
            if (string.IsNullOrWhiteSpace(path)) throw new ArgumentException("Ses dosyası seçilmedi.");
            CheckLocal(path);
            string extension = Path.GetExtension(path).ToLowerInvariant();
            if (extension != ".wav" && extension != ".mp3" && extension != ".ogg")
                throw new InvalidDataException("Yalnız WAV, MP3 veya OGG seçilebilir.");
            if (!File.Exists(path)) throw new FileNotFoundException("Seçilen ses dosyası yok.");
            byte[] bytes;
            using (var stream = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read))
            {
                if (stream.Length < 12 || stream.Length > MaximumBytes)
                    throw new InvalidDataException("Ses dosyası boş, geçersiz veya 20 MB sınırını aşıyor.");
                bytes = new byte[(int)stream.Length];
                int offset = 0, count;
                while (offset < bytes.Length && (count = stream.Read(bytes, offset, bytes.Length - offset)) > 0) offset += count;
                if (offset != bytes.Length) throw new IOException("Ses dosyası okunurken değişti.");
            }
            bool wav = Tag(bytes, 0, "RIFF") && Tag(bytes, 8, "WAVE");
            bool ogg = Tag(bytes, 0, "OggS");
            bool mp3 = Tag(bytes, 0, "ID3") || (bytes[0] == 255 && (bytes[1] & 224) == 224 &&
                (bytes[1] & 6) != 0 && (bytes[2] & 240) != 240 && (bytes[2] & 12) != 12);
            if (!(extension == ".wav" ? wav : extension == ".ogg" ? ogg : mp3))
                throw new InvalidDataException("Ses içeriği seçilen WAV/MP3/OGG biçimiyle eşleşmiyor.");
            return bytes;
        }
        static bool Tag(byte[] bytes, int offset, string tag)
        {
            if (offset + tag.Length > bytes.Length) return false;
            for (int i = 0; i < tag.Length; i++) if (bytes[offset + i] != tag[i]) return false;
            return true;
        }
        public static void ValidatePcm(int frames, int channels, int frequency)
        {
            if (frames <= 0 || channels < 1 || channels > 2 || frequency < 8000 || frequency > 192000 ||
                (double)frames / frequency > MaximumSeconds)
                throw new InvalidDataException("Ses 0–120 saniye, mono/stereo ve 8–192 kHz olmalı.");
        }
        public static byte[] EncodePcm(float[] samples, int channels, int frequency)
        {
            if (samples == null || channels < 1 || channels > 2 || samples.Length % channels != 0)
                throw new InvalidDataException("Çözülen ses örnekleri geçersiz.");
            int frames = samples.Length / channels;
            ValidatePcm(frames, channels, frequency);
            // Preserve channels; choose a bounded rate so even a full 120s clip fits.
            int rate = Math.Min(frequency, channels == 1 ? 44100 : 32000);
            int outputFrames = Math.Max(1, (int)((long)frames * rate / frequency));
            int dataBytes = checked(outputFrames * channels * 2);
            if (dataBytes + 44 > MaximumBytes) throw new InvalidDataException("Çözülen ses 20 MB sınırını aşıyor.");
            using (var stream = new MemoryStream(dataBytes + 44))
            using (var writer = new BinaryWriter(stream))
            {
                writer.Write(Encoding.ASCII.GetBytes("RIFF")); writer.Write(dataBytes + 36);
                writer.Write(Encoding.ASCII.GetBytes("WAVEfmt ")); writer.Write(16); writer.Write((short)1);
                writer.Write((short)channels); writer.Write(rate); writer.Write(rate * channels * 2);
                writer.Write((short)(channels * 2)); writer.Write((short)16);
                writer.Write(Encoding.ASCII.GetBytes("data")); writer.Write(dataBytes);
                for (int frame = 0; frame < outputFrames; frame++)
                {
                    double at = (double)frame * frequency / rate;
                    int first = Math.Min(frames - 1, (int)at), second = Math.Min(frames - 1, first + 1);
                    for (int channel = 0; channel < channels; channel++)
                    {
                        float a = samples[first * channels + channel], b = samples[second * channels + channel];
                        if (float.IsNaN(a) || float.IsInfinity(a) || float.IsNaN(b) || float.IsInfinity(b))
                            throw new InvalidDataException("Çözülen ses geçersiz örnek içeriyor.");
                        double value = a + (b - a) * (at - first);
                        writer.Write((short)Math.Round(Math.Max(-1, Math.Min(1, value)) * 32767));
                    }
                }
                return stream.ToArray();
            }
        }
        public MarketSound Commit(byte[] pcmWav, string title)
        {
            // Only this class's canonical PCM WAV is accepted, never arbitrary payloads.
            if (pcmWav == null || pcmWav.Length < 46 || pcmWav.Length > MaximumBytes ||
                !Tag(pcmWav, 0, "RIFF") || !Tag(pcmWav, 8, "WAVEfmt ") || !Tag(pcmWav, 36, "data") ||
                BitConverter.ToInt32(pcmWav, 4) != pcmWav.Length - 8 || BitConverter.ToInt32(pcmWav, 16) != 16 ||
                BitConverter.ToInt16(pcmWav, 20) != 1 || BitConverter.ToInt16(pcmWav, 34) != 16 ||
                BitConverter.ToInt32(pcmWav, 40) != pcmWav.Length - 44)
                throw new InvalidDataException("İçe aktarılacak PCM WAV geçersiz.");
            int channels = BitConverter.ToInt16(pcmWav, 22), rate = BitConverter.ToInt32(pcmWav, 24);
            if (channels < 1 || channels > 2 || (pcmWav.Length - 44) % (channels * 2) != 0 ||
                BitConverter.ToInt16(pcmWav, 32) != channels * 2 || BitConverter.ToInt32(pcmWav, 28) != rate * channels * 2)
                throw new InvalidDataException("PCM WAV başlığı geçersiz.");
            int frames = (pcmWav.Length - 44) / (channels * 2);
            ValidatePcm(frames, channels, rate);
            title = ValidateTitle(title);
            Load(); // Never replace a corrupt/unknown catalog or stale in-memory entries.
            string hash = Hash(pcmWav), id = "custom_" + hash.Substring(0, 56);
            var existing = entries.Find(x => x.id == id);
            if (existing != null) { ResolvePath(id); return Copy(existing); }
            if (entries.Count >= MaximumEntries) throw new InvalidDataException("En fazla 64 özel ses eklenebilir.");
            var sound = new MarketSound { id = id, file = id + ".wav", title = title,
                seconds = (float)frames / rate, assetSha256 = hash };
            CheckLocal(folder);
            Directory.CreateDirectory(folder);
            string path = Path.Combine(folder, sound.file);
            CheckLocal(path);
            bool created = false;
            try
            {
                if (File.Exists(path))
                {
                    if (new FileInfo(path).Length > MaximumBytes || Hash(File.ReadAllBytes(path)) != hash)
                        throw new InvalidDataException("Aynı kimlikte farklı ses dosyası var; üzerine yazılmadı.");
                }
                else { MarketAtomicFile.Write(path, pcmWav); created = true; }
                var next = new List<MarketSound>(entries); next.Add(sound);
                var catalog = new Catalog { schema = 1, sounds = next };
                MarketAtomicFile.Write(CatalogPath, Encoding.UTF8.GetBytes(JsonConvert.SerializeObject(catalog, Formatting.Indented)));
                entries = next;
                return Copy(sound);
            }
            catch { if (created) { try { File.Delete(path); } catch (IOException) { } } throw; }
        }
        public static string ValidateTitle(string title)
        {
            title = (title ?? "").Trim();
            if (title.Length == 0 || title.Length > 160) throw new InvalidDataException("Ses adı 1–160 karakter olmalı.");
            foreach (char value in title) if (char.IsControl(value)) throw new InvalidDataException("Ses adı kontrol karakteri içeremez.");
            return title;
        }
        static void ValidateEntry(MarketSound sound)
        {
            if (sound == null || !IsCustomId(sound.id) || sound.file != sound.id + ".wav" ||
                !Regex.IsMatch(sound.assetSha256 ?? "", "^[a-f0-9]{64}$") ||
                sound.id != "custom_" + sound.assetSha256.Substring(0, 56))
                throw new InvalidDataException("Özel ses katalog kaydı geçersiz.");
            ValidateTitle(sound.title); MarketSoundOptions.Duration(sound.seconds, 0);
        }
        static MarketSound Copy(MarketSound sound)
        {
            return new MarketSound { id = sound.id, title = sound.title, file = sound.file,
                assetSha256 = sound.assetSha256, seconds = sound.seconds };
        }
        static string Hash(byte[] bytes)
        {
            using (var sha = SHA256.Create()) return BitConverter.ToString(sha.ComputeHash(bytes)).Replace("-", "").ToLowerInvariant();
        }
    }

#if !MARKET_USER_SOUND_PURE
    // Attach to the persistent host object. All public entry points/callbacks run on Unity's main thread.
    public sealed class MarketUserSoundLibrary : MonoBehaviour
    {
        MarketUserSoundStore store;
        bool busy;
        int unityThread;
        public string Status { get; private set; }
        public bool Busy { get { return busy; } }
        public IList<MarketSound> Entries { get { return store.Entries; } }
        public void Initialize(string dataRoot)
        {
            if (busy) throw new InvalidOperationException("Ses içe aktarma sürüyor.");
            unityThread = Thread.CurrentThread.ManagedThreadId;
            store = new MarketUserSoundStore(dataRoot);
            try { store.Load(); Status = store.Entries.Count + " özel ses hazır."; }
            catch (Exception error) { Status = error.Message; }
        }
        public IList<MarketSound> Load() { RequireReady(); return store.Load(); }
        public string ResolvePath(string id) { RequireReady(); return store.ResolvePath(id); }
        public void OpenUserSoundsFolder()
        {
            RequireReady(); MarketUserSoundStore.CheckLocal(store.Folder);
            Directory.CreateDirectory(store.Folder);
            // Fixed executable and one quoted, validated owned directory; no shell/command string.
            string explorer = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows), "explorer.exe");
            System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(explorer, "\"" + store.Folder + "\"") { UseShellExecute = false });
        }
        public void Import(Action<MarketSoundImportResult> callback, string title = null)
        {
            Begin(callback, null, title, true);
        }
        public void ImportFile(string path, Action<MarketSoundImportResult> callback, string title = null)
        {
            Begin(callback, path, title, false);
        }
        void RequireReady()
        {
            if (store == null || unityThread != Thread.CurrentThread.ManagedThreadId)
                throw new InvalidOperationException("Ses kütüphanesini Unity ana iş parçacığında başlatın/kullanın.");
        }
        void Begin(Action<MarketSoundImportResult> callback, string path, string title, bool picker)
        {
            RequireReady();
            if (busy) { Complete(callback, new MarketSoundImportResult { Error = "Ses içe aktarma zaten sürüyor." }); return; }
            if (!isActiveAndEnabled) { Complete(callback, new MarketSoundImportResult { Error = "Ses kütüphanesi etkin değil." }); return; }
            busy = true; Status = "Ses seçiliyor / yükleniyor…";
            StartCoroutine(ImportRoutine(path, title, picker, callback));
        }
        IEnumerator ImportRoutine(string path, string title, bool picker, Action<MarketSoundImportResult> callback)
        {
            // Yield before file access and native selection; no synchronous import in a UI click.
            yield return null;
            UnityWebRequest request = null; AudioClip clip = null;
            MarketSoundImportResult result = new MarketSoundImportResult();
            try
            {
                // Windows shell dialogs run in a small STA helper process.
                // Loading COM/shell extensions in Unity's Mono thread caused a
                // native ntdll access violation; no native picker runs in game.
                if(picker){
                    System.Threading.Tasks.Task<string> choice=null;
                    try{
                        int parentId;using(var process=System.Diagnostics.Process.GetCurrentProcess())parentId=process.Id;
                        choice=System.Threading.Tasks.Task.Factory.StartNew(()=>PickFile(parentId));
                    }catch(Exception error){result.Error=error.Message;}
                    if(choice!=null){
                        while(!choice.IsCompleted)yield return null;
                        if(choice.IsFaulted)result.Error=choice.Exception.GetBaseException().Message;
                        else path=choice.Result;
                    }
                }
                try
                {
                    if(!string.IsNullOrEmpty(result.Error)) { }
                    else if (picker && path == null) result.Cancelled = true;
                    else
                    {
                        byte[] bytes = MarketUserSoundStore.ReadInput(path);
                        if (string.IsNullOrWhiteSpace(title)) title = Path.GetFileNameWithoutExtension(path);
                        MarketUserSoundStore.ValidateTitle(title);
                        AudioType type = Path.GetExtension(path).Equals(".wav", StringComparison.OrdinalIgnoreCase) ? AudioType.WAV :
                            Path.GetExtension(path).Equals(".ogg", StringComparison.OrdinalIgnoreCase) ? AudioType.OGGVORBIS : AudioType.MPEG;
                        // The selected local file is the only URI this component can request.
                        request = UnityWebRequestMultimedia.GetAudioClip(new Uri(Path.GetFullPath(path)).AbsoluteUri, type);
                        request.timeout = 30; request.redirectLimit = 0;
                        ((DownloadHandlerAudioClip)request.downloadHandler).streamAudio = false;
                        request.SendWebRequest();
                        // Keep validation's bounded read alive only until the local request starts.
                        bytes = null;
                    }
                }
                catch (Exception error) { result.Error = error.Message; }
                if (request != null && string.IsNullOrEmpty(result.Error))
                {
                    while (!request.isDone) yield return null;
                    try
                    {
                        if (request.result != UnityWebRequest.Result.Success) throw new InvalidDataException("Ses çözülemedi: " + request.error);
                        clip = DownloadHandlerAudioClip.GetContent(request);
                        if (clip == null) throw new InvalidDataException("Ses çözülemedi.");
                        MarketUserSoundStore.ValidatePcm(clip.samples, clip.channels, clip.frequency);
                    }
                    catch (Exception error) { result.Error = error.Message; }
                    if (clip != null && string.IsNullOrEmpty(result.Error))
                    {
                        // Read PCM on Unity's thread; encode/hash/file commit off the frame loop.
                        float[] samples = null;
                        try
                        {
                            samples = new float[checked(clip.samples * clip.channels)];
                            if (!clip.GetData(samples, 0)) throw new InvalidDataException("Ses PCM verisi okunamadı.");
                        }
                        catch (Exception error) { result.Error = error.Message; }
                        if (samples != null && string.IsNullOrEmpty(result.Error))
                        {
                            int channels = clip.channels, rate = clip.frequency;
                            var work = System.Threading.Tasks.Task.Factory.StartNew(() =>
                                store.Commit(MarketUserSoundStore.EncodePcm(samples, channels, rate), title));
                            while (!work.IsCompleted) yield return null;
                            if (work.IsFaulted) result.Error = work.Exception.GetBaseException().Message;
                            else result.Sound = work.Result;
                        }
                    }
                }
            }
            finally
            {
                if (request != null) request.Dispose();
                if (clip != null) Destroy(clip);
                busy = false;
            }
            Complete(callback, result);
        }
        void Complete(Action<MarketSoundImportResult> callback, MarketSoundImportResult result)
        {
            Status = result.Success ? "Ses eklendi: " + result.Sound.title : result.Cancelled ? "Ses ekleme iptal edildi." : "Ses eklenemedi: " + result.Error;
            if (callback != null) callback(result);
        }
        static string PickFile(int parentId)
        {
            string folder=Path.GetDirectoryName(typeof(MarketUserSoundLibrary).Assembly.Location);
            string helper=Path.Combine(folder,"TikMnG.SoundFilePicker.exe");
            if(!File.Exists(helper))throw new IOException("Ses seçici eksik; oyun paketini yeniden hazırlayın.");
            var info=new System.Diagnostics.ProcessStartInfo(helper,parentId.ToString(System.Globalization.CultureInfo.InvariantCulture));
            info.WorkingDirectory=folder;info.UseShellExecute=false;info.CreateNoWindow=true;info.RedirectStandardOutput=true;
            using(var child=System.Diagnostics.Process.Start(info)){
                string encoded=child.StandardOutput.ReadToEnd();child.WaitForExit();
                if(child.ExitCode==1)return null;
                if(child.ExitCode!=0||encoded.Length>180000)throw new IOException("Ses seçici tamamlanamadı.");
                return Encoding.UTF8.GetString(Convert.FromBase64String(encoded));
            }
        }
    }
#endif
}
