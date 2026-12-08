using System;
namespace TikMnG.Market {
 public sealed class SurvivalClock {
  public bool Running {get;private set;}
  public void Begin(bool startImmediately=true){Running=startImmediately;}
  public void Toggle(){Running=!Running;}
  public double Elapsed(double elapsed){if(double.IsNaN(elapsed)||double.IsInfinity(elapsed)||elapsed<0)throw new ArgumentOutOfRangeException("elapsed");return Running?elapsed:0;}
 }
}
