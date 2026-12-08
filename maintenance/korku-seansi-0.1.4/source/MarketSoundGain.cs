using System.Threading;
using UnityEngine;

namespace TikMnG.Market {
 public sealed class MarketSoundGain:MonoBehaviour {
  public volatile float Multiplier=1.8f;
  public int Blocks;
  void OnAudioFilterRead(float[] data,int channels){
   MarketSoundOptions.Gain(data,Multiplier);
   Interlocked.Increment(ref Blocks);
  }
 }
}
