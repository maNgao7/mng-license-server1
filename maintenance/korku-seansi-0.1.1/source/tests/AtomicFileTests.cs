using System;
using System.IO;
using System.Text;
using System.Threading;
using TikMnG.Market;
static class AtomicFileTests {
 static void Check(bool ok,string message){if(!ok)throw new Exception(message);}
 static int Main(){
  string folder=Path.Combine(Path.GetTempPath(),"TikMnG-Market-Atomic-"+Guid.NewGuid().ToString("N"));Directory.CreateDirectory(folder);string file=Path.Combine(folder,"receipt.json");
  try{
   MarketAtomicFile.Write(file,Encoding.UTF8.GetBytes("queued"));
   Check(File.ReadAllText(file)=="queued","New record");
   var held=new FileStream(file,FileMode.Open,FileAccess.Read,FileShare.Read);
   var release=new Thread(delegate(){Thread.Sleep(60);held.Dispose();});release.Start();
   MarketAtomicFile.Write(file,Encoding.UTF8.GetBytes("accepted"));release.Join();
   Check(File.ReadAllText(file)=="accepted","Brief reader lock must not lose effect receipt");
   bool failed=false;
   using(var locked=new FileStream(file,FileMode.Open,FileAccess.Read,FileShare.Read)){
    try{MarketAtomicFile.Write(file,Encoding.UTF8.GetBytes("bad"));}catch(IOException){failed=true;}
   }
   Check(failed&&File.ReadAllText(file)=="accepted","Persistent lock preserves old record and reports failure");
   Check(Directory.GetFiles(folder,"*.tmp").Length==0,"No abandoned temp files");
   Console.WriteLine("Atomic receipt/WIN persistence checks passed: 4");return 0;
  }finally{foreach(string path in Directory.GetFiles(folder))File.Delete(path);Directory.Delete(folder);}
 }
}
