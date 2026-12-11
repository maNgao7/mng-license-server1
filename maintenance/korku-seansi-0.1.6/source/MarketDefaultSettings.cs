using System;
using System.IO;
namespace TikMnG.Market {
 internal static class MarketDefaultSettings {
  // A release default is seeded ONCE. Updates and concurrent user saves win;
  // never replace an existing file, including an invalid file needing recovery.
  internal static bool Ensure(string target,string bundled,Action<string> validate){
   if(File.Exists(target))return false;
   var source=new FileInfo(bundled);if(!source.Exists||source.Length>65536)throw new IOException("Standart eylem ayarları eksik.");
   var bytes=File.ReadAllBytes(bundled);validate(System.Text.Encoding.UTF8.GetString(bytes));
   Directory.CreateDirectory(Path.GetDirectoryName(target));
   string temporary=target+"."+Guid.NewGuid().ToString("N")+".tmp";
   try{
    using(var file=new FileStream(temporary,FileMode.CreateNew,FileAccess.Write,FileShare.None)){file.Write(bytes,0,bytes.Length);file.Flush(true);}
    try{File.Move(temporary,target);return true;}catch(IOException){if(File.Exists(target))return false;throw;}
   }finally{if(File.Exists(temporary))File.Delete(temporary);}
  }
 }
}
