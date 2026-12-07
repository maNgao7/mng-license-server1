using System;
using UnityEngine;
namespace TikMnG.Market {
 // Screen-only audio never enters AI hearing. Briefly gate native mic samples
 // too, so a speaker playing the scare/voice cannot echo back as a player lure.
 internal static class MarketPresentationAudio {
  static int leases;
  static double quietUntil;
  internal static bool SuppressMicrophone {get{return leases>0||Time.realtimeSinceStartupAsDouble<quietUntil;}}
  internal static IDisposable Begin(){leases++;return new Lease();}
  sealed class Lease:IDisposable {
   bool disposed;
   public void Dispose(){if(disposed)return;disposed=true;leases=Math.Max(0,leases-1);quietUntil=Time.realtimeSinceStartupAsDouble+.25;}
  }
 }
}
