using System;
using System.Collections.Generic;
using UnityEngine;
namespace TikMnG.Market {
 // Optional user-selected announcer; no default female voice is selected.
 internal sealed class MarketAnnouncerVoice:MonoBehaviour {
  MarketStorySelection selection;AudioSource source;AudioClip clip;IDisposable gate;
  readonly Dictionary<string,AudioClip> prepared=new Dictionary<string,AudioClip>(StringComparer.Ordinal);
  readonly MarketAnnouncerPolicy policy=new MarketAnnouncerPolicy();
  internal static bool Playing;
  string status="waiting-choice",cue="",error="";int starts,minuteStarts,escapeStarts;
  internal void Initialize(string root){
   try{
    selection=MarketStorySelection.Read(root,"announcer-voice",id=>id=="welcome"||id=="good_luck"||id=="one_minute"||id=="escape_win"||id=="stage_next"||id=="stage_final"||id=="stage_retry"||id=="campaign_win");
    if(selection!=null){
     foreach(var entry in selection.Clips){var pcm=MarketStoryWave.Read(entry.Value);var ready=AudioClip.Create("Announcer "+entry.Key,pcm.Samples.Length/pcm.Channels,pcm.Channels,pcm.Frequency,false);if(!ready.SetData(pcm.Samples,0)){Destroy(ready);throw new InvalidOperationException();}prepared.Add(entry.Key,ready);}
     var child=new GameObject("TikMnG Announcer");child.transform.SetParent(transform,false);source=child.AddComponent<AudioSource>();source.playOnAwake=false;source.loop=false;source.spatialBlend=0;child.AddComponent<MarketSoundGain>().Multiplier=1.15f;status="ready";
    }
   }
   catch(Exception){error="Spiker kaydı okunamadı; oyun devam ediyor.";status="disabled-error";}
  }
  internal void Say(string id){
   Stop();if(selection==null||selection.Volume==0)return;
   AudioClip ready;if(!prepared.TryGetValue(id,out ready))return;
   try{
    clip=ready;
    source.clip=clip;source.volume=selection.Volume/100f;gate=MarketPresentationAudio.Begin();cue=id;Playing=true;source.Play();starts++;if(id=="one_minute")minuteStarts++;if(id=="escape_win")escapeStarts++;
   }catch(Exception){Stop();status="disabled-error";error="Spiker sesi oynatılamadı; oyun devam ediyor.";}
  }
  internal void Tick(string id,string phase,double remaining,double limit){if(policy.Tick(id,phase,remaining,limit))Say("one_minute");}
  void Update(){if(Playing&&(source==null||!source.isPlaying))Stop();}
  void Stop(){if(source!=null){source.Stop();source.clip=null;}clip=null;if(gate!=null)gate.Dispose();gate=null;Playing=false;cue="";}
  internal object Diagnostics {get{return new{status=status,cue=cue,playing=Playing,starts=starts,minuteStarts=minuteStarts,escapeStarts=escapeStarts,gainMultiplier=1.15,preparedClips=prepared.Count,error=error,aiNoise=false};}}
  void OnDestroy(){Stop();foreach(var ready in prepared.Values)if(ready!=null)Destroy(ready);prepared.Clear();}
  void OnDisable(){Stop();}
 }
}
