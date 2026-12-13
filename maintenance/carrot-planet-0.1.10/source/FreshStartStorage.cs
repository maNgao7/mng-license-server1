using System;
using System.IO;

namespace TikMnG.Carrot {
 // Preserve the complete old planet atomically on the same volume. Only the
 // primary private slot is eligible; global outfits/settings/actions stay put.
 public static class FreshStartStorage {
  static string Full(string value){
   if(string.IsNullOrWhiteSpace(value))throw new ArgumentException("Kayıt yolu boş olamaz.");
   return Path.GetFullPath(value).TrimEnd(Path.DirectorySeparatorChar,Path.AltDirectorySeparatorChar);
  }
  static void PlainAncestors(string path){
   for(var d=new DirectoryInfo(path);d!=null;d=d.Parent)
    if(d.Exists&&(d.Attributes&FileAttributes.ReparsePoint)!=0)throw new IOException("Bağlantılı kayıt klasörü taşınamaz.");
  }
  public static string Archive(string dataRoot,string slotFolder){
   string root=Full(dataRoot),source=Full(slotFolder);
   if(!string.Equals(source,Path.Combine(root,"slot1"),StringComparison.OrdinalIgnoreCase))
    throw new IOException("Yalnız özel oyunun birinci kayıt yuvası yenilenebilir.");
   PlainAncestors(root);PlainAncestors(source);
   if(File.Exists(source))throw new IOException("Kayıt yuvası klasör olarak doğrulanamadı.");
   if(!Directory.Exists(source))return string.Empty;
   string backups=Path.Combine(root,"tikmng-start-backups");PlainAncestors(backups);
   string unique=Path.Combine(backups,DateTime.UtcNow.ToString("yyyyMMddTHHmmssfffZ")+"-"+Guid.NewGuid().ToString("N"));
   Directory.CreateDirectory(unique);PlainAncestors(unique);PlainAncestors(source);
   string target=Path.Combine(unique,"slot1");
   Directory.Move(source,target);
   if(Directory.Exists(source)||!Directory.Exists(target))throw new IOException("Eski gezegen yedeği doğrulanamadı.");
   return target;
  }
 }
}
