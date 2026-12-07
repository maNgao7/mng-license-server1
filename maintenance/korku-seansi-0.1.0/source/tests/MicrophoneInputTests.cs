using System;
using System.IO;
namespace TikMnG.Market {
 internal static class MicrophoneInputTests {
  static int checks;
  static void Check(bool ok,string message){checks++;if(!ok)throw new Exception(message);}
  static void Main(string[] args){
   var key=new MarketMicrophoneToggle();int toggles=0;bool open=true;
   Action<bool,bool,bool,bool,double> tick=(input,native,down,allowed,now)=>{if(key.Press(input,native,down,allowed,now)){toggles++;open=!open;}};
   tick(true,false,true,true,1);Check(!open&&toggles==1,"V first press closes");
   tick(false,true,true,true,1.016);tick(true,false,true,true,1.5);tick(false,false,true,true,2);
   Check(!open&&toggles==1,"Hold and adjacent-system signals never repeat");
   tick(false,false,false,true,2.01);tick(true,true,true,true,2.3);
   Check(open&&toggles==2,"Release and next V press opens without hold");
   tick(false,false,false,true,2.4);tick(true,true,true,false,3);
   tick(true,false,true,true,3.3);tick(false,false,false,true,3.4);
   Check(open&&toggles==2,"Menu/focus/catch blocked press is consumed");
   tick(true,true,true,true,3.7);Check(!open&&toggles==3,"Fresh post-guard press toggles once");
   tick(false,false,false,true,3.71);tick(true,true,true,true,3.8);
   Check(!open&&toggles==3,"Refractory interval suppresses duplicate edge");
   var inputOnly=new MarketMicrophoneToggle();
   Check(inputOnly.Press(true,false,true,true,1),"Input System without Win32 edge works");
   Check(!inputOnly.Press(true,false,true,true,1.5),"Long Input System hold never toggles repeatedly");
   Check(!inputOnly.Press(false,false,false,true,1.6)&&inputOnly.Press(true,false,true,true,2),"Input System release rearms");
   var nativeOnly=new MarketMicrophoneToggle();
   Check(nativeOnly.Press(false,false,true,true,1),"Win32 held edge without low bit works");
   Check(!nativeOnly.Press(false,true,true,true,2),"Late low bit during hold is consumed");
   Check(MarketVoicePolicy.CanHear(true,false,true,true,true,.001f,1f),"Open positive native speech is eligible");
   Check(!MarketVoicePolicy.CanHear(false,false,true,true,true,.001f,1f),"Closed microphone never hears even positive input");
   Check(!MarketVoicePolicy.CanHear(true,true,true,true,true,.001f,1f),"Presentation suppresses even real speech");
   Check(!MarketVoicePolicy.CanHear(true,false,false,true,true,.001f,1f),"Native not talking blocks");
   Check(!MarketVoicePolicy.CanHear(true,false,true,false,true,.001f,1f),"Stale capture blocks");
   Check(!MarketVoicePolicy.CanHear(true,false,true,true,false,.001f,1f),"Unavailable recorder blocks");
   foreach(float peak in new[]{0f,-1f,float.NaN,float.PositiveInfinity})
    Check(!MarketVoicePolicy.CanHear(true,false,true,true,true,peak,1f),"Invalid/nonpositive peak blocks");
   foreach(float noise in new[]{0f,-1f,float.NaN,float.PositiveInfinity})
    Check(!MarketVoicePolicy.CanHear(true,false,true,true,true,.001f,noise),"Detector hangover/invalid noise blocks");
   // Exercise all mute/suppression/capture states: a positive sample is the
   // only eligible state. This gate is used by both native and extension paths.
   for(int mask=0;mask<32;mask++){
    bool a=(mask&1)!=0,b=(mask&2)!=0,c=(mask&4)!=0,d=(mask&8)!=0,e=(mask&16)!=0;
    Check(MarketVoicePolicy.CanHear(a,b,c,d,e,.001f,1f)==(mask==29),"Independent capture guards");
   }
   string root=Path.GetFullPath(args[0]);Directory.CreateDirectory(root);string path=Path.Combine(root,"microphone-v1.json");
   try{
    var settings=new MarketMicrophoneSettings(root);Check(settings.IsOpen&&!settings.PushToTalk,"Missing defaults stay open");
    Check(!File.Exists(path),"Missing settings do not write during load");
    File.WriteAllText(path,"{\"schema\":1,\"pushToTalk\":true}");settings=new MarketMicrophoneSettings(root);
    Check(!settings.IsOpen&&settings.PushToTalk,"Legacy PTT preference migrates to closed, never held-open");
    File.WriteAllText(path,"{\"schema\":1,\"pushToTalk\":false}");settings=new MarketMicrophoneSettings(root);
    Check(settings.IsOpen,"Legacy open stays open");
    File.WriteAllText(path,"{\"schema\":1,\"open\":false,\"pushToTalk\":false}");settings=new MarketMicrophoneSettings(root);
    Check(!settings.IsOpen,"Explicit toggle state wins over legacy field");
    settings.SetOpen(true);settings=new MarketMicrophoneSettings(root);Check(settings.IsOpen&&!settings.PushToTalk,"Atomic open round trip");
    settings.SetOpen(false);settings=new MarketMicrophoneSettings(root);Check(!settings.IsOpen&&settings.PushToTalk,"Atomic closed round trip");
    settings.SetPushToTalk(false);Check(settings.IsOpen&&new MarketMicrophoneSettings(root).IsOpen,"Legacy setter false opens persistently");
    settings.SetPushToTalk(true);Check(!settings.IsOpen&&!new MarketMicrophoneSettings(root).IsOpen,"Legacy setter true closes persistently");
    settings.SetOpen(true);string old=File.ReadAllText(path);bool failed=false;
    using(var locked=new FileStream(path,FileMode.Open,FileAccess.ReadWrite,FileShare.None)){
     try{settings.SetOpen(false);}catch(IOException){failed=true;}
     Check(failed&&!settings.IsOpen&&settings.Error!=null,"Disk failure cannot leave the microphone open in memory");
    }
    Check(File.ReadAllText(path)==old&&Directory.GetFiles(root,"*.tmp").Length==0,"Failed write preserves saved file and cleans temp");
    settings.SetOpen(false);Check(!new MarketMicrophoneSettings(root).IsOpen&&settings.Error==null,"Next explicit toggle recovers persistence");
    foreach(string corrupt in new[]{"{","null","{}","{\"schema\":2}",new string('x',32769)}){
     File.WriteAllText(path,corrupt);settings=new MarketMicrophoneSettings(root);
     Check(!settings.IsOpen&&settings.Error!=null&&File.ReadAllText(path)==corrupt,"Corrupt settings fail closed without overwriting evidence");
    }
    settings.SetOpen(true);Check(new MarketMicrophoneSettings(root).IsOpen&&settings.Error==null,"Explicit preference repairs corruption");
   }finally{foreach(var file in Directory.GetFiles(root))File.Delete(file);Directory.Delete(root);}
   Console.WriteLine("Microphone toggle/storage/presentation policy: "+checks+" checks passed. No native capture or game session.");
  }
 }
}
