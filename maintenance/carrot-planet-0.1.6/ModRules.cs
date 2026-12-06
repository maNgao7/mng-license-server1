using System;
namespace TikMnG.Carrot {
 public static class ModRules {
  // Flamer/9 is retired. Strike remains the final, fifth harvesting tool.
  public static readonly int[] HarvestTools={0,1,2,3,4};
  // Legacy native-family navigation. Tier actions use ToolProgression.Next;
  // native ToolIds must never be replaced by the journal's 0..11 tier index.
  public static int NextTool(int tool,int direction,int steps){int at=Array.IndexOf(HarvestTools,tool);if(at<0)at=tool==9?3:0;steps=Math.Max(1,Math.Min(4,steps));return HarvestTools[Math.Max(0,Math.Min(HarvestTools.Length-1,at+(direction<0?-steps:steps)))];}
  public static bool CanAutoSell(bool inWorld,bool host,bool inHall,int carried){return inWorld&&host&&carried>0;}
  // Count, not carrot kind/value, sale multiplier or helper bonus, owns proceeds.
  // Countless earned payouts are bonuses. Native purchases/refunds stay native.
  public static double NormalizeCredit(double value,int count,bool earned){if(count>0)return (double)count;if(earned&&(value>0||double.IsNaN(value)||double.IsInfinity(value)))return 0;return value;}
 }
}
