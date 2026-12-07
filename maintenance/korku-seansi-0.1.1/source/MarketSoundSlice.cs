using System;
using UnityEngine;
namespace TikMnG.Market {
 internal static class MarketSoundSlice {
  // Own the returned clip only when it differs from the source. Cutting once
  // keeps repeat playback sample-accurate at both handles without frame seeks.
  internal static AudioClip Cut(AudioClip source,float start,float end){
   float from=MarketSoundOptions.SegmentStart(source.length,start,end);
   float to=MarketSoundOptions.SegmentEnd(source.length,start,end);
   if(from==0&&to>=source.length)return source;
   int first=Mathf.Clamp(Mathf.RoundToInt(from*source.frequency),0,source.samples-1);
   int last=Mathf.Clamp(Mathf.RoundToInt(to*source.frequency),first+1,source.samples);
   var samples=new float[(last-first)*source.channels];
   if(!source.GetData(samples,first))throw new InvalidOperationException("Seçilen ses aralığı okunamadı.");
   var result=AudioClip.Create(source.name+" · seçilen aralık",last-first,source.channels,source.frequency,false);
   if(!result.SetData(samples,0)){UnityEngine.Object.Destroy(result);throw new InvalidOperationException("Ses aralığı hazırlanamadı.");}
   return result;
  }
 }
}
