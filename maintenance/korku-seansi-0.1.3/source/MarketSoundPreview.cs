using System;
using System.Collections;
using System.IO;
using UnityEngine;
using UnityEngine.Networking;

namespace TikMnG.Market {
 // Menu audition has no access to LIVE, the durable action queue or NoiseSystem.
 internal sealed class MarketSoundPreview:MonoBehaviour {
  Func<string,string> resolve;
  AudioSource source;MarketSoundGain gain;AudioClip clip,original;
  float rangeStart,rangeEnd;
  int generation,starts,stops;string selected="",error="";float percent=180;bool loading;
  internal bool Active {get{return loading||clip!=null||selected.Length>0;}}
  internal void Initialize(Func<string,string> resolver){
   resolve=resolver;
   var child=new GameObject("TikMnG Menu Sound Preview");child.transform.SetParent(transform,false);
   source=child.AddComponent<AudioSource>();source.playOnAwake=false;source.spatialBlend=0;source.volume=1;source.loop=false;
   gain=child.AddComponent<MarketSoundGain>();
  }
  internal void Play(string id,float volumePercent,float startSeconds=0,float endSeconds=0){
   MarketSoundOptions.Validate(0,volumePercent);
   MarketSoundOptions.ValidateRange(startSeconds,endSeconds);
   if(string.IsNullOrEmpty(id)){Stop();return;}
   percent=volumePercent;gain.Multiplier=percent/100f;
   // Dragging the active slider changes gain without restarting the clip.
   if(id==selected&&(loading||clip!=null)&&rangeStart==startSeconds&&rangeEnd==endSeconds)return;
   Stop();var file=resolve(id);
   selected=id;percent=volumePercent;rangeStart=startSeconds;rangeEnd=endSeconds;gain.Multiplier=percent/100f;gain.Blocks=0;error="";loading=true;
   StartCoroutine(Load(file,generation));
  }
  IEnumerator Load(string file,int token){
   using(var request=UnityWebRequestMultimedia.GetAudioClip(new Uri(file).AbsoluteUri,AudioType.WAV)){
    var pending=request.SendWebRequest();
    while(!pending.isDone){if(token!=generation)yield break;yield return null;}
    if(token!=generation)yield break;
    loading=false;
    if(request.result!=UnityWebRequest.Result.Success){error="Ses önizlemesi yüklenemedi: "+request.error;Debug.LogWarning(error);yield break;}
    var loaded=DownloadHandlerAudioClip.GetContent(request);
    if(loaded==null||loaded.length<=0||loaded.length>120){if(loaded!=null)UnityEngine.Object.Destroy(loaded);error="Ses önizleme dosyası geçersiz.";yield break;}
    original=loaded;
    try{clip=MarketSoundSlice.Cut(original,rangeStart,rangeEnd);source.clip=clip;gain.Multiplier=percent/100f;source.Play();starts++;}
    catch(Exception e){error=e.Message;UnityEngine.Object.Destroy(original);original=null;Debug.LogWarning(error);}
   }
  }
  internal void Stop(){
   generation++;if(loading||clip!=null)stops++;loading=false;selected="";
   if(source!=null){source.Stop();source.clip=null;}
   if(clip!=null&&clip!=original)UnityEngine.Object.Destroy(clip);clip=null;
   if(original!=null){UnityEngine.Object.Destroy(original);original=null;}
  }
  internal object Diagnostics {get{return new{soundId=selected,loading=loading,playing=source!=null&&source.isPlaying,starts=starts,stops=stops,volumePercent=percent,gainMultiplier=gain==null?0:gain.Multiplier,filterBlocks=gain==null?0:gain.Blocks,timeSeconds=source==null||source.clip==null?0:source.time,clipSeconds=clip==null?0:clip.length,startSeconds=rangeStart,endSeconds=rangeEnd,error=error};}}
  void OnDisable(){Stop();}
  void OnDestroy(){Stop();}
 }
}
