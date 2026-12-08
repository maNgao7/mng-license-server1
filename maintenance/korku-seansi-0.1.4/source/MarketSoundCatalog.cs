using System;
using System.Collections.Generic;
using System.IO;
using System.Security.Cryptography;
using System.Text.RegularExpressions;
using Newtonsoft.Json;

namespace TikMnG.Market {
 internal sealed class MarketSoundCatalog { public List<MarketSound> sounds=new List<MarketSound>(); }
 internal static class MarketSoundAssets {
  internal static string HashFile(string file){
   using(var sha=SHA256.Create())using(var stream=File.OpenRead(file))
    return BitConverter.ToString(sha.ComputeHash(stream)).Replace("-","").ToLowerInvariant();
  }
  internal static IList<MarketSound> Load(string directory){
   var file=Path.Combine(directory,"catalog.json");
   if(!File.Exists(file)||new FileInfo(file).Length>256*1024)throw new InvalidDataException("Ses kataloğu bulunamadı veya geçersiz.");
   var catalog=JsonConvert.DeserializeObject<MarketSoundCatalog>(File.ReadAllText(file));
   if(catalog==null||catalog.sounds==null||catalog.sounds.Count>128)throw new InvalidDataException("Ses kataloğu geçersiz.");
   var ids=new HashSet<string>(StringComparer.Ordinal);
   foreach(var sound in catalog.sounds){
    if(sound==null||!Regex.IsMatch(sound.id??"","^[a-zA-Z0-9_-]{1,64}$")||!ids.Add(sound.id)||sound.file!=sound.id+".wav"||string.IsNullOrWhiteSpace(sound.title)||sound.title.Length>160||!Regex.IsMatch(sound.assetSha256??"","^[a-f0-9]{64}$"))
     throw new InvalidDataException("Ses katalog kaydı geçersiz.");
    MarketSoundOptions.Duration(sound.seconds,0);
    var asset=Path.Combine(directory,sound.file);
    if(!File.Exists(asset)||new FileInfo(asset).Length>20*1024*1024||HashFile(asset)!=sound.assetSha256)throw new InvalidDataException("Ses dosyası doğrulanamadı: "+sound.title);
   }
   return catalog.sounds;
  }
 }
}
