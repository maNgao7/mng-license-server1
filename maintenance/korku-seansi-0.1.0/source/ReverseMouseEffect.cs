using System;
using System.Collections.Generic;

namespace TikMnG.Market {
 // Unity-independent deadline; the host supplies real monotonic seconds.
 internal sealed class ReverseMouseEffect {
  readonly HashSet<string> applied=new HashSet<string>(StringComparer.Ordinal);
  double deadline,lastClock;
  internal int Count {get;private set;}
  internal int Resets {get;private set;}
  double Clock(double now){if(double.IsNaN(now)||double.IsInfinity(now)||now<0)throw new ArgumentOutOfRangeException("now");lastClock=Math.Max(lastClock,now);return lastClock;}
  internal double Remaining(double now){return Math.Max(0,deadline-Clock(now));}
  internal bool Extend(string id,int seconds,double now){
   if(string.IsNullOrEmpty(id))throw new ArgumentException("Olay kimliği gerekli.");
   if(seconds<1||seconds>1000000)throw new ArgumentOutOfRangeException("seconds","Ters fare süresi 1–1.000.000 saniye olmalı (toplam olay miktarı).");
   now=Clock(now);
   if(applied.Contains(id))return false;
   if(applied.Count>=50000)throw new InvalidOperationException("Ters fare olay kaydı dolu; eski olaylar korunuyor.");
   applied.Add(id);deadline=Math.Max(now,deadline)+seconds;Count++;return true;
  }
  internal void Reset(){deadline=0;Resets++;} // Keep IDs: a round reset never replays a gift.
 }
}
