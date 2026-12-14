using System;
namespace TikMnG.Ant {
 public static class AntIntakeSchedule {
  // Unfinished intake carries into the next frame, without a delayed burst.
  public static double Accrue(double credit,float seconds,int bite,float interval){
   if(bite<=0||interval<=0||float.IsNaN(seconds)||float.IsInfinity(seconds))return 0;
   return Math.Min(bite*2d,Math.Max(0,credit)+Math.Max(0,Math.Min(.1f,seconds))*bite/interval);
  }
 }
}
