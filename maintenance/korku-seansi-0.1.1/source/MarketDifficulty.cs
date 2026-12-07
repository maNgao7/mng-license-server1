using System;
namespace TikMnG.Market {
 internal static class MarketDifficulty {
  internal const int Stages=10;
  internal static int Clamp(int stage){return Math.Max(1,Math.Min(Stages,stage));}
  internal static int Seconds(int stage){return (Clamp(stage)+4)*60;}
  internal static int Creatures(int stage){return Clamp(stage)+2;}
 }
}
