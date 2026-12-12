using System;
using System.IO;
using System.Text.Json;

namespace TikMnG.Carrot {
 public static class RoundSettings {
  sealed class Settings {
   public Settings(){}
   public int Schema {get;set;}
   public int TargetWins {get;set;}
  }
  static string path;
  public static int TargetWins {get;private set;}
  public static string Error {get;private set;}
  static RoundSettings(){TargetWins=10;Error="";}

  public static void Initialize(string dataRoot){
   path=Path.Combine(dataRoot,"tikmng-round-settings-v1.json");
   TargetWins=10;Error="";
   if(!File.Exists(path))return;
   try {
    if(new FileInfo(path).Length>4096)throw new InvalidDataException("WIN ayarı dosyası çok büyük.");
    var saved=JsonSerializer.Deserialize<Settings>(File.ReadAllText(path));
    if(saved==null||saved.Schema!=1||saved.TargetWins<1)throw new InvalidDataException("WIN ayarı geçersiz.");
    TargetWins=saved.TargetWins;
   }catch(Exception e){Error=e.Message;}
  }

  public static void SetTarget(int target){
   if(target<1)throw new ArgumentOutOfRangeException("target","WIN hedefi en az 1 olmalı.");
   if(string.IsNullOrEmpty(path))throw new InvalidOperationException("WIN ayar kaydı hazır değil.");
   Write(path,new Settings{Schema=1,TargetWins=target});
   TargetWins=target;Error="";
  }

  internal static void Write<T>(string destination,T value){
   Directory.CreateDirectory(Path.GetDirectoryName(destination));
   string temporary=destination+"."+Guid.NewGuid().ToString("N")+".tmp";
   try {
    byte[] bytes=JsonSerializer.SerializeToUtf8Bytes(value);
    using(var file=new FileStream(temporary,FileMode.CreateNew,FileAccess.Write,FileShare.None)){
     file.Write(bytes,0,bytes.Length);file.Flush(true);
    }
    if(File.Exists(destination))File.Replace(temporary,destination,null);
    else File.Move(temporary,destination);
   }finally{if(File.Exists(temporary))File.Delete(temporary);}
  }
 }
}
