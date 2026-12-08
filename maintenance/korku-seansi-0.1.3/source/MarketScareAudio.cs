using System;
using UnityEngine;
using LastCall.Audio;
namespace TikMnG.Market {
 // Close native attack cry at natural pitch, presentation-only.
 internal static class MarketScareAudio {
  static readonly System.Random Pick=new System.Random(61126);
  internal static string LastCue="";
  internal static int Starts;
  internal static float LastSeconds;
  internal static void Play(GameObject root,AudioConfig config,float volume){
   if(config==null)throw new InvalidOperationException("Yaratık sesleri hazır değil.");
   var scream=Clip(config,SoundId.MonsterTag);
   if(scream==null)throw new InvalidOperationException("Yaratığın yakın saldırı sesi bulunamadı.");
   LastCue="MonsterTag/"+scream.name;LastSeconds=scream.length;Starts++;
   Source(root,scream,volume,1f);
  }
  static AudioClip Clip(AudioConfig config,SoundId id){var cue=config.Get(id);return cue==null?null:cue.PickClip(Pick);}
  static void Source(GameObject root,AudioClip clip,float volume,float balance){
   var source=root.AddComponent<AudioSource>();source.playOnAwake=false;source.spatialBlend=0;source.volume=Mathf.Clamp01(volume)*balance;source.clip=clip;source.loop=false;source.priority=0;
   // A native scream at natural pitch; no looping, robot pitch or delayed tag.
   source.Play();
  }
 }
}
