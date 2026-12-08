using System;
using System.IO;
using System.Text;
using System.Reflection;
using System.Collections.Generic;
using Newtonsoft.Json.Linq;

// Inert Unity/native stand-ins: no real AudioSource, game or audio device.
namespace UnityEngine {
 public class Object {public static void Destroy(Object value){}}
 public class Transform {public void SetParent(Transform parent,bool world){}}
 public class MonoBehaviour:Object {public Transform transform=new Transform();}
 public class GameObject:Object {
  public Transform transform=new Transform();public GameObject(string name){}
  public T AddComponent<T>(){return (T)Activator.CreateInstance(typeof(T),true);}
 }
 public static class Time {public static double unscaledTimeAsDouble,realtimeSinceStartupAsDouble;}
 public class AudioClip:Object {
  public static AudioClip Create(string name,int count,int channels,int rate,bool stream){return new AudioClip();}
  public bool SetData(float[] data,int offset){return true;}
 }
 public class AudioSource:Object {
  public static int Plays;public AudioClip clip;public bool playOnAwake,loop,isPlaying;public float spatialBlend,volume;
  public float time {get{if(clip==null)throw new Exception("Native time read without clip");return .1f;}}
  public void Play(){Plays++;isPlaying=true;}public void Stop(){isPlaying=false;}
 }
}
namespace LastCall.Player {
 public class PlayerView {public bool InCaughtSequence;}
 public class PlayerMotor {
  public PlayerView View=new PlayerView();
  public T GetComponent<T>() where T:class{return View as T;}
 }
}
namespace TikMnG.Market {
 internal sealed class MarketSoundGain {internal float Multiplier;}
 internal static class MarketJumpscare {internal static bool Active;}
 internal class MarketPlayerHealth {internal bool Catching;}
 internal class MarketPlugin {
  internal static MarketPlugin Instance;internal MarketPlayerHealth Health;
  internal static LastCall.Player.PlayerMotor Player;
  internal static LastCall.Player.PlayerMotor LocalPlayer(){return Player;}
 }
 internal class MarketDeathPresentation {internal static MarketDeathPresentation Current;internal bool Active;}
 public static class StoryVoiceTests {
  static int checks;static string root;
  static void Check(bool value,string message){if(!value)throw new Exception(message);checks++;}
  static void Reject(Action operation){bool failed=false;try{operation();}catch{failed=true;}Check(failed,"Invalid story input accepted");}
  static List<string> Drain(MarketStoryVoicePolicy policy,double now){
   var values=new List<string>();string id;while(policy.TryTake(now,false,out id))values.Add(id);return values;
  }
  static void Clock(double value){UnityEngine.Time.unscaledTimeAsDouble=value;UnityEngine.Time.realtimeSinceStartupAsDouble=value;}
  static object Field(object value,string name){return value.GetType().GetProperty(name).GetValue(value,null);}
  static int Leases(){return (int)typeof(MarketPresentationAudio).GetField("leases",BindingFlags.Static|BindingFlags.NonPublic).GetValue(null);}
  static void Manifest(string text){File.WriteAllText(Path.Combine(root,"story-voice/selected.json"),text);}
  static string Valid(){return "{\"schemaVersion\":1,\"voiceId\":\"fixture-choice\",\"volumePercent\":25,\"clips\":{\"entry\":\"silent.wav\",\"death\":\"silent.wav\"}}";}
  static void Wav(string file){
   using(var stream=File.Create(file))using(var writer=new BinaryWriter(stream)){
    writer.Write(Encoding.ASCII.GetBytes("RIFF"));writer.Write(4036);writer.Write(Encoding.ASCII.GetBytes("WAVEfmt "));
    writer.Write(16);writer.Write((short)1);writer.Write((short)1);writer.Write(8000);writer.Write(16000);writer.Write((short)2);writer.Write((short)16);
    writer.Write(Encoding.ASCII.GetBytes("data"));writer.Write(4000);writer.Write(new byte[4000]);
   }
  }
  static void Policy(){
   var p=new MarketStoryVoicePolicy();p.Tick("round","idle",600,600,true,0);Check(p.Pending==0,"Lobby cannot narrate");
   p.Tick(null,"surviving",600,600,true,0);p.Tick("round","surviving",600,600,true,Double.NaN);
   Check(p.Pending==0,"Invalid round/time queued narration");
   p.Tick("round","surviving",600,600,true,0);Check(String.Join(",",Drain(p,0).ToArray())=="entry","Entry cue missing");
   p.Tick("round","surviving",600,600,true,15);Check(Drain(p,15).Contains("monster"),"Early cue missing");
   p.Tick("round","surviving",301,600,true,45);Check(Drain(p,45).Contains("discovery"),"Discovery missing");
   p.Tick("round","surviving",300,600,true,46);Check(Drain(p,46).Contains("five_minutes"),"300 crossing missing");
   p.Tick("round","surviving",400,600,true,47);Drain(p,47);
   p.Tick("round","surviving",299,600,true,48);Check(!Drain(p,48).Contains("five_minutes"),"300 repeated");
   p.Tick("round","surviving",30,600,true,49);Check(Drain(p,49).Contains("thirty_seconds"),"30 crossing missing");
   p.Tick("round","surviving",29,600,true,50);Check(!Drain(p,50).Contains("thirty_seconds"),"30 repeated");
   p.Tick("new","surviving",120,120,true,51);Check(Drain(p,51).Count==0,"New round replayed the session intro");
   p.Tick("new","surviving",0,120,true,52);Check(!Drain(p,52).Contains("five_minutes"),"Short round said five minutes");
   p.Tick("new","surviving",299,600,true,53);Check(!Drain(p,53).Contains("five_minutes"),"Duration edit invented crossing");
   p.Tick("new","surviving",299,600,true,54);Check(!Drain(p,54).Contains("five_minutes"),"Duration edit invented crossing");
   p.Tick("new","failed",299,600,false,55);string cue;
   Check(!p.TryTake(60.49,false,out cue),"Death line overlapped native 5.5s catch");
   Check(!p.TryTake(61,true,out cue),"Blocked death was spoken");
   Check(p.TryTake(61,false,out cue)&&cue=="death","Death line missing after catch");
   p.Tick("new","failed",299,600,false,62);Check(!p.TryTake(62,false,out cue),"Death repeated");
   p.Tick("won","surviving",20,20,true,63);Drain(p,63);p.Tick("won","won",0,20,false,64);
   Check(!p.TryTake(70,false,out cue),"Won/transition narrated death");
   p.Tick("transient","surviving",600,600,true,71);Drain(p,71);
   p.Tick("transient","surviving",600,600,false,72);
   Check(!p.Dead&&p.Pending==0,"Unavailable local player invented a death");
   var g=new MarketStoryVoicePolicy();g.Tick("gift","surviving",600,600,true,0);Drain(g,0);
   for(int i=0;i<2;i++)g.NoteGift(1);Check(g.Pending==0,"Every gift spammed narration");
   g.NoteGift(1);Check(Drain(g,1).Contains("gift_stop"),"Third gift missing");
   for(int i=0;i<3;i++)g.NoteGift(2);Check(g.Pending==0,"Gift cooldown ignored");
   for(int i=0;i<3;i++)g.NoteGift(46);Check(Drain(g,46).Contains("gift_why"),"Gift cues did not alternate");
   for(int i=0;i<3;i++)g.NoteGift(91);Check(Drain(g,91).Contains("gift_leave"),"New audience plea missing");
   for(int i=0;i<3;i++)g.NoteGift(136);Check(Drain(g,136).Contains("gift_help"),"New shouted audience plea missing from sparse rotation");
   var more=new MarketStoryVoicePolicy();more.Tick("more","surviving",600,600,true,0);Drain(more,0);
   for(int i=0;i<3;i++)more.NoteGift(1);Drain(more,1);
   for(int i=0;i<3;i++)more.NoteGift(39);Check(more.Pending==0,"Shortened gift cooldown fired before 39 seconds");
   for(int i=0;i<3;i++)more.NoteGift(40);Check(Drain(more,40).Contains("gift_why"),"Character did not react ~15 percent more frequently");
   more.Tick("more","surviving",600,600,true,144);Check(Drain(more,144).Contains("idle"),"Reduced idle speech interval missing");
   for(int i=0;i<600;i++)g.NoteGift(100+i*46);Check(g.Pending<=8,"Narration queue unbounded");
   Check(Drain(g,100000).Count==0,"Old queued narration replayed late");
   var idle=new MarketStoryVoicePolicy();idle.Tick("idle","surviving",600,600,true,0);Drain(idle,0);
   idle.Tick("idle","surviving",600,600,true,120);Check(Drain(idle,120).Contains("idle"),"Idle cue missing");
   idle.Tick("idle","surviving",600,600,true,121);Check(!Drain(idle,121).Contains("idle"),"Idle spammed each frame");
   idle.Tick("idle","surviving",600,600,true,240);Check(Drain(idle,240).Contains("quiet"),"Quiet warning must alternate after long silence");
   idle.NoteRecovery(241);Check(!Drain(idle,241).Contains("close_call"),"Recovery line must wait for catch release");
   Check(Drain(idle,242).Contains("close_call"),"Close call missing after recovery");
   idle.NoteRecovery(243);Check(idle.Pending==0,"Rapid recoveries spammed narration");
   var caught=new MarketStoryVoicePolicy();Check(!caught.NoteCatch(0),"Lobby invented a real catch");
   caught.Tick("catch","surviving",600,600,true,0);Check(caught.NoteCatch(1),"First real catch missing");
   Check(caught.TryTake(1,id=>id!="first_catch",out cue)&&cue=="first_catch","Catch shout must outrank queued entry during native animation");
   Check(!caught.NoteCatch(1)&&!caught.NoteCatch(8),"First catch shout repeated on another callback/catch");
   Check(!caught.TryTake(8,id=>true,out cue),"Ordinary queued narration escaped catch guard");Drain(caught,8);
   caught.NoteRecovery(9);Check(caught.Pending==0,"First catch was immediately followed by another reaction");
   caught.Tick("next-catch","surviving",600,600,true,10);Check(caught.NoteCatch(11),"New round must rearm one first catch");
   Check(!caught.TryTake(17,id=>id!="first_catch",out cue),"Expired shout replayed after its catch ended or unblocked ordinary entry");
   caught.Tick("next-catch","failed",600,600,false,18);Check(!caught.NoteCatch(19),"Failed round accepted a catch reaction");
  }
  static void SessionIntro(){
   var p=new MarketStoryVoicePolicy();
   p.Tick("lobby","idle",600,600,true,0);p.Tick("failed","failed",600,600,false,1);
   p.Tick("unavailable","surviving",600,600,false,2);p.Tick("invalid","surviving",600,600,true,Double.NaN);
   p.Tick("first","surviving",600,600,true,10);Check(String.Join(",",Drain(p,10).ToArray())=="entry","Only the first valid live round may begin the intro");
   p.Tick("first","surviving",587,600,true,23);Check(String.Join(",",Drain(p,23).ToArray())=="monster","First round lost the 13-second intro line");
   p.Tick("first","surviving",561,600,true,49);Check(String.Join(",",Drain(p,49).ToArray())=="discovery","First round lost the 39-second intro line");
   p.Tick("first","won",0,600,false,50);
   p.Tick("after-win","surviving",600,600,true,51);Check(Drain(p,51).Count==0,"Win restart replayed entry");
   p.Tick("after-win","surviving",587,600,true,64);Check(Drain(p,64).Count==0,"Win restart replayed monster");
   p.Tick("after-win","surviving",561,600,true,90);Check(Drain(p,90).Count==0,"Win restart replayed discovery");
   p.Tick("after-win","surviving",300,600,true,91);Check(Drain(p,91).Contains("five_minutes"),"Later round lost its five-minute crossing");
   p.Tick("after-win","surviving",30,600,true,92);Check(Drain(p,92).Contains("thirty_seconds"),"Later round lost its thirty-second crossing");
   Check(p.NoteCatch(93)&&Drain(p,93).Contains("first_catch"),"Later round lost its first-catch reaction");
   for(int i=0;i<3;i++)p.NoteGift(94);Check(Drain(p,94).Contains("gift_stop"),"Later round lost its sparse gift reaction");
   p.NoteRecovery(132);Check(Drain(p,133).Contains("close_call"),"Later round lost its recovery reaction");
   p.Tick("after-win","failed",30,600,false,134);Check(Drain(p,139.5).Contains("death"),"Later round lost its delayed death reaction");
   p.Tick("after-death","surviving",600,600,true,140);Check(Drain(p,140).Count==0,"Death restart replayed entry");
   p.Tick("after-death","surviving",587,600,true,153);Check(Drain(p,153).Count==0,"Death restart replayed monster");
   p.Tick("after-death","surviving",561,600,true,179);Check(Drain(p,179).Count==0,"Death restart replayed discovery");
   p.DiscardPending();p.Tick("campaign-restart","surviving",600,600,true,180);Check(Drain(p,180).Count==0,"Campaign restart rearmed the session intro");
   Check(p.NoteCatch(181)&&Drain(p,181).Contains("first_catch"),"Session intro suppression disabled per-round catch reset");
   var early=new MarketStoryVoicePolicy();early.Tick("early","surviving",600,600,true,0);
   early.Tick("early","failed",599,600,false,1);early.Tick("retry","surviving",600,600,true,2);
   Check(Drain(early,2).Count==0,"An interrupted first intro leaked entry/death into the next round");
   early.Tick("retry","surviving",587,600,true,15);Check(Drain(early,15).Count==0,"An unheard monster intro was deferred to the next round");
   early.Tick("retry","surviving",561,600,true,41);Check(Drain(early,41).Count==0,"An unheard discovery intro was deferred to the next round");
   var fresh=new MarketStoryVoicePolicy();fresh.Tick("new-session","surviving",600,600,true,0);
   Check(Drain(fresh,0).Contains("entry"),"A fresh session must retain its first intro");
  }
  static void Selection(string linked){
   Check(MarketStorySelection.Read(root)==null,"Absent manifest is a choice, not an error");
   Directory.CreateDirectory(Path.Combine(root,"story-voice"));Wav(Path.Combine(root,"story-voice/silent.wav"));
   Manifest(Valid());var selected=MarketStorySelection.Read(root);Check(selected.VoiceId=="fixture-choice"&&selected.Volume==25,"Explicit choice lost");
   var pcm=MarketStoryWave.Read(selected.Clips["entry"]);Check(pcm.Samples.Length==2000&&pcm.Frequency==8000&&pcm.Channels==1,"PCM16 decode wrong");
   foreach(string bad in new[]{"../outside.wav","sub/voice.wav","https://example.invalid/voice.wav","file:///C:/voice.wav","C:\\voice.wav","voice.mp3","missing.wav"}){
    var manifest=JObject.Parse(Valid());manifest["clips"]["entry"]=bad;Manifest(manifest.ToString());Reject(()=>MarketStorySelection.Read(root));
   }
   foreach(string text in new[]{"{broken",Valid().Replace("schemaVersion\":1","schemaVersion\":2"),
     Valid().Replace("volumePercent\":25","volumePercent\":101"),Valid().Replace("volumePercent\":25","volumePercent\":\"25\""),
     Valid().Replace("\"entry\":","\"unknown\":"),Valid().Replace("\"schemaVersion\":1","\"schemaVersion\":1,\"schemaVersion\":1"),
     Valid().Replace("\"clips\":","\"extra\":true,\"clips\":")}){Manifest(text);Reject(()=>MarketStorySelection.Read(root));}
   File.WriteAllText(Path.Combine(root,"story-voice/broken.wav"),"not PCM audio");
   Manifest(Valid().Replace("silent.wav","broken.wav"));Reject(()=>MarketStorySelection.Read(root));
   Manifest(new string(' ',65537));Reject(()=>MarketStorySelection.Read(root));
   var original=File.ReadAllBytes(Path.Combine(root,"story-voice/silent.wav"));
   var invalid=(byte[])original.Clone();invalid[34]=8;File.WriteAllBytes(Path.Combine(root,"story-voice/broken.wav"),invalid);
   Reject(()=>MarketStoryWave.Read(Path.Combine(root,"story-voice/broken.wav")));
   invalid=(byte[])original.Clone();invalid[4]=0;File.WriteAllBytes(Path.Combine(root,"story-voice/broken.wav"),invalid);
   Reject(()=>MarketStoryWave.Read(Path.Combine(root,"story-voice/broken.wav")));
   Reject(()=>MarketStorySelection.LocalOnly("\\\\example.invalid\\share\\voice.wav"));
   if(!String.IsNullOrEmpty(linked))Reject(()=>MarketStorySelection.LocalOnly(linked));
   Manifest(Valid());
  }
  static void Playback(){
   string absent=Path.Combine(root,"absent");Clock(0);var waiting=new MarketStoryVoice();waiting.Initialize(absent);
   for(int i=0;i<10;i++){Clock(i);waiting.Tick("silent","surviving",600,600,true);waiting.NoteGift();}
   Check((string)Field(waiting.Diagnostics,"status")=="waiting-choice"&&UnityEngine.AudioSource.Plays==0,"Absent choice played audio");
   Check((string)Field(waiting.Diagnostics,"error")==""&&(int)Field(waiting.Diagnostics,"pending")==0,"Absent choice generated an error/backlog");
   Clock(20);var story=new MarketStoryVoice();story.Initialize(root);MarketJumpscare.Active=true;
   story.Tick("play","surviving",600,600,true);Check(UnityEngine.AudioSource.Plays==0,"Narration overlapped jumpscare");
   MarketJumpscare.Active=false;MarketPlugin.Instance=new MarketPlugin{Health=new MarketPlayerHealth{Catching=true}};
   story.Tick("play","surviving",600,600,true);Check(UnityEngine.AudioSource.Plays==0,"Narration overlapped catch");
   MarketPlugin.Instance.Health.Catching=false;MarketAnnouncerVoice.Playing=true;story.Tick("play","surviving",600,600,true);
   Check(UnityEngine.AudioSource.Plays==0,"Character narration overlapped announcer");
   MarketAnnouncerVoice.Playing=false;story.Tick("play","surviving",600,600,true);
   Check(UnityEngine.AudioSource.Plays==1&&Leases()==1&&MarketPresentationAudio.SuppressMicrophone,"Playback missing echo-suppression lease");
   Clock(21);MarketJumpscare.Active=true;story.Tick("play","surviving",600,600,true);
   Check(Leases()==0&&!(bool)Field(story.Diagnostics,"playing"),"Interrupted speech leaked lease or playback");
   MarketJumpscare.Active=false;story.Tick("play","failed",600,600,false);
   Clock(26.49);story.Tick("play","failed",600,600,false);Check(UnityEngine.AudioSource.Plays==1,"Death line too early");
   MarketPlugin.Player=new LastCall.Player.PlayerMotor();MarketPlugin.Player.View.InCaughtSequence=true;
   Clock(27);story.Tick("play","failed",600,600,false);Check(UnityEngine.AudioSource.Plays==1,"Death spoke during actual native caught view");
   MarketPlugin.Player.View.InCaughtSequence=false;MarketDeathPresentation.Current=new MarketDeathPresentation{Active=true};
   story.Tick("play","failed",600,600,false);Check(UnityEngine.AudioSource.Plays==2&&Leases()==1,"Death line did not play after catch over death title");
   Clock(28);story.Tick("play","failed",600,600,false);Check(Leases()==0,"Completed narration leaked suppression lease");
   File.WriteAllText(Path.Combine(root,"story-voice/selected.json"),"{bad");story.ReloadSelection();
   for(int i=0;i<20;i++){Clock(30+i);story.Tick("bad","surviving",600,600,true);}
   Check((string)Field(story.Diagnostics,"status")=="disabled-error"&&Leases()==0,"Selection failure escaped narration isolation");
   MarketDeathPresentation.Current=null;MarketPlugin.Player=null;MarketPlugin.Instance=null;
  }
  static void Announcer(){
   var minute=new MarketAnnouncerPolicy();Check(!minute.Tick("round","idle",600,600),"Lobby announced minute");
   Check(!minute.Tick("round","surviving",600,600)&&!minute.Tick("round","surviving",61,600),"Minute warning too early");
   Check(minute.Tick("round","surviving",60,600),"60-second crossing needs female announcement");
   for(int i=0;i<100;i++)Check(!minute.Tick("round","surviving",59,600),"Minute announcement repeated");
   Check(!minute.Tick("short","surviving",30,30)&&!minute.Tick("short","surviving",0,30),"Short round invented one minute");
   Check(!minute.Tick("changed","surviving",600,600)&&!minute.Tick("changed","surviving",50,50),"Setting change invented minute crossing");
   Check(!minute.Tick("next","surviving",80,80)&&minute.Tick("next","surviving",60,80),"New round did not rearm female minute warning");
   var missing=new MarketAnnouncerVoice();missing.Initialize(Path.Combine(root,"no-announcer"));missing.Say("welcome");Check(!MarketAnnouncerVoice.Playing&&Leases()==0,"Missing announcer blocked gameplay");
   string dir=Path.Combine(root,"announcer-voice");Directory.CreateDirectory(dir);Wav(Path.Combine(dir,"silent.wav"));
   string manifest="{\"schemaVersion\":1,\"voiceId\":\"02-tok-otoriter\",\"volumePercent\":100,\"clips\":{\"welcome\":\"silent.wav\",\"good_luck\":\"silent.wav\"}}";
   File.WriteAllText(Path.Combine(dir,"selected.json"),manifest);
   var choice=MarketStorySelection.Read(root,"announcer-voice",x=>x=="welcome"||x=="good_luck");
   Check(choice.Clips.Count==2&&choice.VoiceId=="02-tok-otoriter","Announcer selection must be independent of male character");
   Reject(()=>MarketStorySelection.Read(root,"../announcer-voice",x=>true));
   Reject(()=>MarketStorySelection.Read(root,"announcer-voice",MarketStoryVoicePolicy.Known));
   var all=JObject.Parse(manifest);
   foreach(string id in new[]{"one_minute","escape_win","stage_next","stage_final","stage_retry","campaign_win"})all["clips"][id]="silent.wav";
   File.WriteAllText(Path.Combine(dir,"selected.json"),all.ToString());
   var announcer=new MarketAnnouncerVoice();announcer.Initialize(root);File.Delete(Path.Combine(dir,"silent.wav"));announcer.Say("welcome");
   Check((int)Field(announcer.Diagnostics,"preparedClips")==8,"Announcer must preload selected clips before Start, without disk I/O on click");
   Check(MarketAnnouncerVoice.Playing&&Leases()==1&&MarketPresentationAudio.SuppressMicrophone,"Announcer needs its own echo gate");
   Check((string)Field(announcer.Diagnostics,"cue")=="welcome"&&(bool)Field(announcer.Diagnostics,"aiNoise")==false,"Welcome channel wrong");
   announcer.Say("good_luck");Check(Leases()==1&&(int)Field(announcer.Diagnostics,"starts")==2,"Play must replace welcome, never overlap or leak");
   for(int round=0;round<2;round++){
    string id="announcer-round-"+round;int before=(int)Field(announcer.Diagnostics,"minuteStarts");
    announcer.Tick(id,"surviving",61,600);announcer.Tick(id,"surviving",60,600);announcer.Tick(id,"surviving",59,600);
    Check((int)Field(announcer.Diagnostics,"minuteStarts")==before+1&&Leases()==1,"Each round needs one minute announcement with an independent echo gate");
    foreach(string stage in new[]{"stage_next","stage_final","stage_retry","campaign_win","escape_win"}){
     before=(int)Field(announcer.Diagnostics,"starts");announcer.Say(stage);
     Check((string)Field(announcer.Diagnostics,"cue")==stage&&(int)Field(announcer.Diagnostics,"starts")==before+1&&Leases()==1,"Stage/result announcement was suppressed or leaked its gate: "+stage);
    }
   }
   typeof(MarketAnnouncerVoice).GetMethod("OnDisable",BindingFlags.Instance|BindingFlags.NonPublic).Invoke(announcer,null);
   Check(!MarketAnnouncerVoice.Playing&&Leases()==0,"Disabled announcer leaked audio gate");
   File.WriteAllText(Path.Combine(dir,"selected.json"),"{broken");var broken=new MarketAnnouncerVoice();broken.Initialize(root);broken.Say("welcome");
   Check((string)Field(broken.Diagnostics,"status")=="disabled-error"&&Leases()==0,"Invalid announcer must fail separately from game");
  }
  static void FirstCatchPlayback(){
   Manifest(Valid().Replace("\"death\":\"silent.wav\"","\"death\":\"silent.wav\",\"first_catch\":\"silent.wav\""));
   Clock(100);var story=new MarketStoryVoice();story.Initialize(root);story.Tick("catch-play","surviving",600,600,true);
   MarketPlugin.Instance=new MarketPlugin{Health=new MarketPlayerHealth{Catching=true}};MarketPlugin.Player=new LastCall.Player.PlayerMotor();MarketPlugin.Player.View.InCaughtSequence=true;
   Clock(101);story.NoteCatch();story.Tick("catch-play","surviving",599,600,true);
   Check((string)Field(story.Diagnostics,"currentCue")=="first_catch"&&(int)Field(story.Diagnostics,"firstCatchStarts")==1&&Leases()==1,"First catch shout must play over real native catch with an echo guard");
   Clock(102);story.Tick("catch-play","surviving",598,600,true);story.NoteCatch();story.Tick("catch-play","surviving",598,600,true);
   Check((int)Field(story.Diagnostics,"firstCatchStarts")==1,"Second catch restarted the shout");
   typeof(MarketStoryVoice).GetMethod("OnDisable",BindingFlags.Instance|BindingFlags.NonPublic).Invoke(story,null);
   Check(Leases()==0,"Catch shout leaked microphone gate");MarketPlugin.Instance=null;MarketPlugin.Player=null;
  }
  public static void Main(string[] args){root=args[0];Policy();SessionIntro();Selection(args.Length>1?args[1]:null);Playback();FirstCatchPlayback();Announcer();Console.WriteLine("Story and announcer policy/local PCM/manifest/presentation isolation: "+checks+" checks passed. No real audio, game or network.");}
 }
}
