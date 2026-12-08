using System;
using System.IO;
using System.Collections;
using UnityEngine;
namespace TikMnG.Market {
 internal sealed class MarketGiftGuide:MonoBehaviour {
  bool busy;
  internal void Export(Action<string> complete){if(busy)return;busy=true;StartCoroutine(Save(complete));}
  IEnumerator Save(Action<string> complete){
   string folder=Path.GetDirectoryName(typeof(MarketGiftGuide).Assembly.Location);
   string image=Path.Combine(folder,"TikMnGAssets","gift-guide.png"),helper=Path.Combine(folder,"TikMnG.SoundFilePicker.exe");
   int parentId;using(var process=System.Diagnostics.Process.GetCurrentProcess())parentId=process.Id;
   var work=System.Threading.Tasks.Task.Factory.StartNew(()=>{
    if(!File.Exists(image)||!File.Exists(helper))throw new IOException("Hazır hediye görseli pakette bulunamadı.");
    var info=new System.Diagnostics.ProcessStartInfo(helper,parentId+" --gift-guide \""+image+"\"");
    info.UseShellExecute=false;info.CreateNoWindow=true;info.RedirectStandardOutput=true;info.WorkingDirectory=folder;
    using(var child=System.Diagnostics.Process.Start(info)){
     string value=child.StandardOutput.ReadToEnd();child.WaitForExit();
     if(child.ExitCode==1)return "Görsel indirme iptal edildi.";
     if(child.ExitCode!=0||value.Length>180000)throw new IOException("Hediye görseli kaydedilemedi.");
     string selected=System.Text.Encoding.UTF8.GetString(Convert.FromBase64String(value));
     if(!File.Exists(selected))throw new IOException("Kaydedilen görsel bulunamadı.");
     return "Hediye görseli PNG olarak kaydedildi.";
    }
   });
   while(!work.IsCompleted)yield return null;busy=false;
   complete(work.IsFaulted?"Görsel kaydedilemedi: "+work.Exception.GetBaseException().Message:work.Result);
  }
 }
}
