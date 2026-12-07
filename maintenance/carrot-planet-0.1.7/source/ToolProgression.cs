using System;
namespace TikMnG.Carrot {
 // Journal tier is a global index, NOT the native ToolId. Keep this order stable.
 public static class ToolProgression {
  public const int Schema=1,Count=12,MaxTier=Count-1;
  public enum StrikeAreaPolicy { ApprovedBase=0, MonotonicFloor=1 }
  static readonly int[] tools={0,1,1,2,2,2,3,3,3,4,4,4};
  static readonly int[] ranks={1,1,2,1,2,3,1,2,3,1,2,3};
  static readonly string[] names={"Patiler","Yaba I","Yaba II","Süpürge I","Süpürge II","Süpürge III","Roketatar I","Roketatar II","Roketatar III","Güç Çekici / Strike I","Güç Çekici / Strike II","Güç Çekici / Strike III"};
  public static bool Valid(int tier){return tier>=0&&tier<Count;}
  static void Require(int tier){if(!Valid(tier))throw new ArgumentOutOfRangeException("tier");}
  public static int Tool(int tier){Require(tier);return tools[tier];}
  public static int Rank(int tier){Require(tier);return ranks[tier];}
  public static string Name(int tier){Require(tier);return names[tier];}
  // Migration from a native-only save. Retired Flamer keeps its old Launcher fallback.
  public static int FirstTier(int tool){switch(tool){case 1:return 1;case 2:return 3;case 3:case 9:return 6;case 4:return 9;default:return 0;}}
  public static int Next(int tier,int direction,int steps){Require(tier);long delta=Math.Max(1,steps);return (int)Math.Max(0L,Math.Min(MaxTier,(long)tier+(direction<0?-delta:delta)));}
  public static float BaseRadius(int tool){switch(tool){case 0:return 1.6f;case 1:return 5f;case 2:return 8f;case 3:return 12f;case 4:return 6.4f;default:return 0;}}
  public static float Radius(int tier,StrikeAreaPolicy policy){
   Require(tier);ValidatePolicy(policy);
   float radius=BaseRadius(tools[tier]);
   // Explicit opt-in proposal: strike I meets launcher III, then grows normally.
   // The approved 6.4m baseline remains available and is never silently rewritten.
   if(tools[tier]==4&&policy==StrikeAreaPolicy.MonotonicFloor)radius=12f*1.3f;
   return radius*ModelScale(tier);
  }
  public static float ModelScale(int tier){Require(tier);return (float)Math.Pow(1.3,(ranks[tier]-1)*.5);}
  public static void ValidatePolicy(StrikeAreaPolicy policy){if(policy!=StrikeAreaPolicy.ApprovedBase&&policy!=StrikeAreaPolicy.MonotonicFloor)throw new ArgumentOutOfRangeException("policy");}
 }
}
