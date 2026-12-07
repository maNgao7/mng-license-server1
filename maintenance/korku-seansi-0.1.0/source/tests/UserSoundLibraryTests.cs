using System;
using System.IO;
using System.Linq;
using Newtonsoft.Json.Linq;
namespace TikMnG.Market
{
    internal static class UserSoundLibraryTests
    {
        static int checks;
        static void Check(bool value, string message) { checks++; if (!value) throw new Exception(message); }
        static void Reject(Action action)
        {
            try { action(); } catch (InvalidDataException) { checks++; return; } catch (IOException) { checks++; return; } catch (ArgumentException) { checks++; return; }
            throw new Exception("Invalid import accepted");
        }
        static byte[] Wave(float value)
        {
            return MarketUserSoundStore.EncodePcm(Enumerable.Repeat(value, 800).ToArray(), 1, 8000);
        }
        static void Main(string[] args)
        {
            string root = Path.GetFullPath(args[0]); Directory.CreateDirectory(root);
            // Isolated fixture only. The library never receives the real user's settings path.
            string settings = Path.Combine(root, "settings.json");
            File.WriteAllText(settings, "{\"rules\":[1,2,3,4,5,6,7,8,9,10,11]}");
            byte[] protectedBytes = File.ReadAllBytes(settings);
            var store = new MarketUserSoundStore(root);
            Check(store.Load().Count == 0 && !Directory.Exists(store.Folder), "Load must not write");
            byte[] wave = Wave(.25f);
            var sound = store.Commit(wave, "Özel çığlık");
            Check(sound.title == "Özel çığlık" && sound.seconds == .1f, "Name/duration lost");
            Check(sound.id.Length <= 64 && MarketUserSoundStore.IsCustomId(sound.id), "Host ID incompatible");
            Check(File.ReadAllBytes(store.ResolvePath(sound.id)).SequenceEqual(wave), "PCM changed");
            string catalog = Path.Combine(store.Folder, "catalog-v1.json");
            byte[] before = File.ReadAllBytes(catalog);
            Check((int)JObject.Parse(File.ReadAllText(catalog))["schema"] == 1, "Version missing");
            var duplicate = store.Commit(wave, "Replacement name");
            Check(duplicate.id == sound.id && duplicate.title == sound.title && store.Entries.Count == 1, "Duplicate changed library");
            Check(before.SequenceEqual(File.ReadAllBytes(catalog)), "Duplicate rewrote catalog");
            store.Entries[0].file = "../settings.json";
            Check(store.ResolvePath(sound.id).EndsWith(sound.id + ".wav"), "Mutable entries escaped store");
            var reload = new MarketUserSoundStore(root); reload.Load();
            Check(reload.Entries.Count == 1 && reload.ResolvePath(sound.id) == store.ResolvePath(sound.id), "Reload failed");
            foreach (string id in new[] { "", "../settings", "custom_../../bad", "http://remote", sound.id + ".wav" })
                Reject(() => store.ResolvePath(id));
            foreach (string title in new[] { "", " ", "bad\nname", new string('x', 161) }) Reject(() => store.Commit(wave, title));
            foreach (int channels in new[] { 0, 3, -1 }) Reject(() => MarketUserSoundStore.EncodePcm(new float[800], channels, 8000));
            foreach (float bad in new[] { float.NaN, float.PositiveInfinity }) Reject(() => MarketUserSoundStore.EncodePcm(new[] { bad }, 1, 8000));
            Reject(() => MarketUserSoundStore.ValidatePcm(960001, 1, 8000));
            MarketUserSoundStore.ValidatePcm(960000, 2, 8000); checks++;
            Reject(() => MarketUserSoundStore.ValidatePcm(0, 1, 8000));
            Reject(() => MarketUserSoundStore.ValidatePcm(1, 1, 192001));
            Reject(() => MarketUserSoundStore.ReadInput(Path.Combine(root, "missing.wav")));
            Reject(() => MarketUserSoundStore.ReadInput(@"\\host\share\sound.wav"));
            Reject(() => MarketUserSoundStore.ReadInput(settings));
            string input = Path.Combine(root, "input.wav"); File.WriteAllBytes(input, wave);
            Check(MarketUserSoundStore.ReadInput(input).SequenceEqual(wave), "WAV read failed");
            File.WriteAllText(input, "malformed audio payload"); Reject(() => MarketUserSoundStore.ReadInput(input));
            string mp3 = Path.Combine(root, "wrong.mp3"); File.WriteAllBytes(mp3, wave); Reject(() => MarketUserSoundStore.ReadInput(mp3));
            using (var oversized = File.Create(input)) oversized.SetLength(MarketUserSoundStore.MaximumBytes + 1L);
            Reject(() => MarketUserSoundStore.ReadInput(input));
            byte[] badWav = (byte[])wave.Clone(); badWav[34] = 32; Reject(() => store.Commit(badWav, "Bad PCM"));
            string resolved = store.ResolvePath(sound.id); File.Delete(resolved); Reject(() => store.ResolvePath(sound.id));
            File.WriteAllBytes(resolved, Wave(.5f)); Reject(() => store.ResolvePath(sound.id));
            File.WriteAllBytes(resolved, wave);
            // A corrupt/unknown catalog must block importing, never overwrite recovered entries.
            File.WriteAllText(catalog, "{ broken"); byte[] corrupt = File.ReadAllBytes(catalog);
            Reject(() => store.Commit(Wave(.5f), "No overwrite"));
            Check(corrupt.SequenceEqual(File.ReadAllBytes(catalog)), "Corrupt catalog overwritten");
            File.WriteAllText(catalog, "{\"schema\":2,\"sounds\":[]}"); Reject(() => store.Commit(wave, "Unknown"));
            foreach (string incomplete in new[] { "{}", "{\"schema\":1}", "{\"sounds\":[]}" })
            {
                File.WriteAllText(catalog, incomplete); Reject(() => store.Commit(wave, "Incomplete"));
                Check(File.ReadAllText(catalog) == incomplete, "Incomplete catalog overwritten");
            }
            var json = JObject.Parse(System.Text.Encoding.UTF8.GetString(before));
            json["sounds"][0]["file"] = "../settings.json"; File.WriteAllText(catalog, json.ToString()); Reject(() => store.Load());
            File.WriteAllBytes(catalog, before); store.Load();
            // A blocked atomic catalog replacement must preserve its previous valid bytes.
            using (var locked = new FileStream(catalog, FileMode.Open, FileAccess.Read, FileShare.Read))
                Reject(() => store.Commit(Wave(.5f), "Locked"));
            Check(before.SequenceEqual(File.ReadAllBytes(catalog)), "Locked catalog changed");
            Check(Directory.GetFiles(store.Folder, "*.wav").Length == 1, "Failed import left orphan");
            Check(Directory.GetFiles(store.Folder, "*.tmp").Length == 0, "Temporary files leaked");
            for (int i = 1; i < 64; i++) store.Commit(Wave(i / 256f), "Sound " + i);
            Check(store.Entries.Count == 64, "Capacity incorrect");
            Reject(() => store.Commit(Wave(-.5f), "Over limit"));
            Check(store.Entries.Count == 64 && store.Commit(wave, "Duplicate at cap").id == sound.id, "Cap broke duplicate");
            Check(protectedBytes.SequenceEqual(File.ReadAllBytes(settings)), "Eleven user rules changed");
            Console.WriteLine("User sound library pure checks passed: " + checks);
        }
    }
}
