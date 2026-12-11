using System;
using System.IO;
using System.Threading;
namespace TikMnG.Market {
 internal static class MarketAtomicFile {
  internal static void Write(string path,byte[] bytes){
   string temporary=path+"."+Guid.NewGuid().ToString("N")+".tmp";
   try{
    using(var output=new FileStream(temporary,FileMode.CreateNew,FileAccess.Write,FileShare.None)){output.Write(bytes,0,bytes.Length);output.Flush(true);}
    // A Windows reader can hold the destination for a few milliseconds while
    // it checks a receipt. Retry the atomic replacement, never delete the
    // previous valid record and never execute an effect without its receipt.
    for(int attempt=0;;attempt++){
     try{if(File.Exists(path))File.Replace(temporary,path,null);else File.Move(temporary,path);return;}
     catch(IOException){if(attempt>=7)throw;Thread.Sleep(Math.Min(40,4<<attempt));}
    }
   }finally{if(File.Exists(temporary)){try{File.Delete(temporary);}catch(IOException){}}}
  }
 }
}
