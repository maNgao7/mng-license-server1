using System;
using System.IO;
using System.Text;
using System.Text.RegularExpressions;
using System.Collections.Generic;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;
using UnityEngine;
using LastCall.Player;

namespace TikMnG.Market {
 // Optional presentation channel using the user's explicitly selected local voice.
 // Main calls Initialize(DataRoot), Tick(roundId,phase,remaining,limit,alive),
 // NoteGift() only for newly applied real gifts, and exposes Diagnostics.
 internal sealed class MarketStoryVoice : MonoBehaviour {
  readonly MarketStoryVoicePolicy policy=new MarketStoryVoicePolicy();
  MarketStorySelection selection;
  string dataRoot="",status="waiting-choice",error="",current="";
  AudioSource source;AudioClip clip;IDisposable presentation;
  double until;
  int starts,finished,interrupted,firstCatchStarts,giftHelpStarts;
  internal void Initialize(string root){
   dataRoot=root;
   ReloadSelection();
  }
  internal void ReloadSelection(){
   StopPlayback(false);policy.DiscardPending();selection=null;error="";status="waiting-choice";
   try{selection=MarketStorySelection.Read(dataRoot);if(selection!=null)status=selection.Volume==0?"ready-muted":"ready";}
   catch{Fail();}
  }
  internal void NoteGift(){
   try{policy.NoteGift(Time.unscaledTimeAsDouble);}catch{Fail();}
  }
  internal void NoteRecovery(){try{policy.NoteRecovery(Time.unscaledTimeAsDouble);}catch{Fail();}}
  internal void NoteCatch(){try{if(policy.NoteCatch(Time.unscaledTimeAsDouble))StopPlayback(true);}catch{Fail();}}
  internal void Tick(string roundId,string phase,double remaining,double limit,bool alive){
   try{
    double now=Time.unscaledTimeAsDouble;
    string previousRound=policy.RoundId;
    policy.Tick(roundId,phase,remaining,limit,alive,now);
    if(previousRound!=policy.RoundId)StopPlayback(true);
    if(selection==null||selection.Volume==0){policy.DiscardPending();return;}
    if(current.Length>0){
     if(Blocked(current)||(!alive||policy.Dead)&&current!="death"||phase=="won"||phase=="idle")StopPlayback(true);
     else if(source==null||!source.isPlaying||now>=until){StopPlayback(false);finished++;}
    }
    if(current.Length>0)return;
    string cue;
    // Death remains queued during its native caught sequence, then may speak
    // over the death title only. Other narration yields to all death UI.
    if(!policy.TryTake(now,Blocked,out cue))return;
    string file;
    if(!selection.Clips.TryGetValue(cue,out file))return;
    var pcm=MarketStoryWave.Read(file); // Local PCM decode, never a URL loader.
    if(source==null){
     var child=new GameObject("TikMnG Story Voice");child.transform.SetParent(transform,false);
    source=child.AddComponent<AudioSource>();source.playOnAwake=false;source.spatialBlend=0;source.loop=false;child.AddComponent<MarketSoundGain>().Multiplier=1.25f;
    }
    clip=AudioClip.Create("Story · "+cue,pcm.Samples.Length/pcm.Channels,pcm.Channels,pcm.Frequency,false);
    if(!clip.SetData(pcm.Samples,0))throw new InvalidDataException("Story PCM decode failed.");
    source.clip=clip;source.volume=selection.Volume/100f;
    presentation=MarketPresentationAudio.Begin();
    current=cue;until=now+pcm.Seconds+.5;
    source.Play();starts++;if(cue=="first_catch")firstCatchStarts++;if(cue=="gift_help")giftHelpStarts++;
   }catch{Fail();}
  }
  static bool Blocked(string cue){
   if(MarketJumpscare.Active||MarketAnnouncerVoice.Playing)return true;
   var owner=MarketPlugin.Instance;
   if(cue!="first_catch"&&owner!=null&&owner.Health!=null&&owner.Health.Catching)return true;
   var player=MarketPlugin.LocalPlayer();
   var view=player==null?null:player.GetComponent<PlayerView>();
   if(cue!="first_catch"&&view!=null&&view.InCaughtSequence)return true;
   return cue!="death"&&MarketDeathPresentation.Current!=null&&MarketDeathPresentation.Current.Active;
  }
  void StopPlayback(bool interrupt){
   if(interrupt&&current.Length>0)interrupted++;
   current="";
   try{if(source!=null){source.Stop();source.clip=null;}}
   finally{
    if(presentation!=null){presentation.Dispose();presentation=null;}
    if(clip!=null)UnityEngine.Object.Destroy(clip);clip=null;
   }
  }
  void Fail(){
   status="disabled-error";error="Anlatım seçimi veya yerel WAV geçersiz; oyun devam ediyor.";
   selection=null;policy.DiscardPending();
   try{StopPlayback(true);}catch{}
  }
  internal object Diagnostics {get{return new{status=status,error=error,voiceId=selection==null?"":selection.VoiceId,
   roundId=policy.RoundId,pending=policy.Pending,currentCue=current,starts=starts,finished=finished,interrupted=interrupted,
   playing=source!=null&&source.clip!=null&&source.isPlaying,waitingChoice=status=="waiting-choice",gainMultiplier=1.25,firstCatchStarts=firstCatchStarts,giftHelpStarts=giftHelpStarts,
   timeSeconds=source==null||source.clip==null?0:source.time,aiNoise=false};}}
  void OnDisable(){try{StopPlayback(true);policy.DiscardPending();}catch{Fail();}}
  void OnDestroy(){try{StopPlayback(false);}catch{}}
 }

 internal sealed class MarketStorySelection {
  internal string VoiceId;
  internal float Volume;
  internal readonly Dictionary<string,string> Clips=new Dictionary<string,string>(StringComparer.Ordinal);
  static readonly Regex Filename=new Regex("^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}\\.wav$",RegexOptions.CultureInvariant);
  internal static void LocalOnly(string path){
   var full=Path.GetFullPath(path);
   if(full.StartsWith("\\\\",StringComparison.Ordinal)||full.StartsWith("//",StringComparison.Ordinal))throw new InvalidDataException("Local drive required.");
   // Reject directory and file reparse points, including a junction in any
   // parent of DataRoot. A simple WAV filename cannot escape through a link.
   string current=full;
   while(!String.IsNullOrEmpty(current)){
    if((File.Exists(current)||Directory.Exists(current))&&(File.GetAttributes(current)&FileAttributes.ReparsePoint)!=0)
     throw new InvalidDataException("Linked story paths are not allowed.");
    current=Path.GetDirectoryName(current);
   }
  }
  internal static MarketStorySelection Read(string dataRoot){
   return Read(dataRoot,"story-voice",MarketStoryVoicePolicy.Known);
  }
  internal static MarketStorySelection Read(string dataRoot,string folder,Func<string,bool> known){
   if(String.IsNullOrWhiteSpace(dataRoot))throw new InvalidDataException("DataRoot required.");
   if(folder!="story-voice"&&folder!="announcer-voice")throw new InvalidDataException("Invalid voice channel.");
   string root=Path.Combine(Path.GetFullPath(dataRoot),folder);LocalOnly(root);
   string manifest=Path.Combine(root,"selected.json");
   if(!File.Exists(manifest))return null;
   LocalOnly(manifest);
   if(new FileInfo(manifest).Length>65536)throw new InvalidDataException("Story selection too large.");
   string text=File.ReadAllText(manifest);
   // Reject duplicate JSON names explicitly; JObject's default replacement
   // would silently select a different voice or clip than the visible record.
   using(var reader=new JsonTextReader(new StringReader(text))){
    reader.MaxDepth=8;var objects=new Stack<HashSet<string>>();
    while(reader.Read()){
     if(reader.TokenType==JsonToken.StartObject)objects.Push(new HashSet<string>(StringComparer.Ordinal));
     else if(reader.TokenType==JsonToken.EndObject)objects.Pop();
     else if(reader.TokenType==JsonToken.PropertyName&&!objects.Peek().Add((string)reader.Value))throw new InvalidDataException("Duplicate story key.");
    }
   }
   var json=JObject.Parse(text);int fields=0;
   foreach(var property in json.Properties()){
    fields++;if(property.Name!="schemaVersion"&&property.Name!="voiceId"&&property.Name!="volumePercent"&&property.Name!="clips")throw new InvalidDataException("Unknown story key.");
   }
   if(fields!=4||json["schemaVersion"].Type!=JTokenType.Integer||(int)json["schemaVersion"]!=1
     ||json["voiceId"].Type!=JTokenType.String||!Regex.IsMatch((string)json["voiceId"],"^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$")
     ||json["clips"].Type!=JTokenType.Object)throw new InvalidDataException("Invalid story manifest.");
   var volume=json["volumePercent"];
   if(volume.Type!=JTokenType.Integer&&volume.Type!=JTokenType.Float)throw new InvalidDataException("Numeric volume required.");
   double percent=(double)volume;
   if(Double.IsNaN(percent)||Double.IsInfinity(percent)||percent<0||percent>100)throw new InvalidDataException("Story volume out of range.");
   var result=new MarketStorySelection{VoiceId=(string)json["voiceId"],Volume=(float)percent};
   foreach(var property in ((JObject)json["clips"]).Properties()){
    if(!known(property.Name)||property.Value.Type!=JTokenType.String||!Filename.IsMatch((string)property.Value))
     throw new InvalidDataException("Invalid local story clip.");
    string file=Path.Combine(root,(string)property.Value);MarketStoryWave.Validate(file);result.Clips.Add(property.Name,file);
   }
   if(result.Clips.Count==0)throw new InvalidDataException("Selected voice needs a local clip.");
   return result;
  }
 }

 internal sealed class MarketStoryWave {
  internal float[] Samples;
  internal int Channels,Frequency;
  internal double Seconds;
  internal static void Validate(string file){Read(file,false);}
  internal static MarketStoryWave Read(string file){return Read(file,true);}
  static MarketStoryWave Read(string file,bool decode){
   MarketStorySelection.LocalOnly(file);
   var info=new FileInfo(file);
   if(!info.Exists||info.Length<44||info.Length>20*1024*1024)throw new InvalidDataException("Story WAV size invalid.");
   using(var stream=File.OpenRead(file))using(var reader=new BinaryReader(stream,Encoding.ASCII)){
    if(new string(reader.ReadChars(4))!="RIFF"||reader.ReadUInt32()!=stream.Length-8||new string(reader.ReadChars(4))!="WAVE")throw new InvalidDataException("Story WAV header invalid.");
    int channels=0,frequency=0,align=0;long data=-1,size=0;bool format=false;
    while(stream.Position+8<=stream.Length){
     string id=new string(reader.ReadChars(4));uint length=reader.ReadUInt32();long next=stream.Position+length+(length%2);
     if(next>stream.Length)throw new InvalidDataException("Story WAV chunk invalid.");
     if(id=="fmt "){
      if(format||length<16||reader.ReadUInt16()!=1)throw new InvalidDataException("PCM16 story WAV required.");
      channels=reader.ReadUInt16();frequency=reader.ReadInt32();int rate=reader.ReadInt32();align=reader.ReadUInt16();int bits=reader.ReadUInt16();
      if(channels<1||channels>2||frequency<8000||frequency>96000||bits!=16||align!=channels*2||rate!=frequency*align)throw new InvalidDataException("Story WAV format invalid.");
      format=true;
     }else if(id=="data"){
      if(data>=0)throw new InvalidDataException("Duplicate story WAV data.");
      data=stream.Position;size=length;
     }
     stream.Position=next;
    }
    if(!format||data<0||size<=0||size%align!=0)throw new InvalidDataException("Story WAV audio missing.");
    double seconds=(double)size/align/frequency;
    if(seconds>120)throw new InvalidDataException("Story WAV too long.");
    var result=new MarketStoryWave{Channels=channels,Frequency=frequency,Seconds=seconds};
    if(decode){
     result.Samples=new float[(int)(size/2)];stream.Position=data;
     for(int i=0;i<result.Samples.Length;i++)result.Samples[i]=reader.ReadInt16()/32768f;
    }
    return result;
   }
  }
 }
}
