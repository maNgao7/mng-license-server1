using System;
namespace TikMnG.Ant {
 public static class AntProgression {
  public const int MaxFruitAmount=3000000,MaxActionAmount=1000000000,MaxLevel=500,DefaultLevel=0,LevelStep=20;
  public const int BaseCapacity=50000,CapacityPerLevel=2500,MaxBellyCapacity=BaseCapacity+MaxLevel*CapacityPerLevel;
  public const float BaseBodyScale=2.6f,MaxBodyScale=BaseBodyScale*(1f+MaxLevel*.10f);
  public const int DefaultHelperSeconds=60;
  public const int MaxBitePerTick=768,MaxConcurrentIntake=1024;
  public const float MaxVacuumRadius=72f;
  public static float HelperScale(int level){return BodyScale(level)*1.5f;}
  public static float HelperScaleFor(int level,bool big){return BodyScale(level)*(big?1.75f:1f);}
  public static float HelperRateFor(int level,bool big){return HelperRate(level)*(big?2.5f:1f);}
  public static float HelperReachFor(int level,bool big){return Math.Min(36f,HelperReach(level)*(big?1.8f:1f));}
  public static int HelperLevel(int? level,bool big){return Clamp(level??(big?20:0));}
  // Helpers keep ten times the initial player's stream, independent of growth.
  public static float HelperRate(int level){return 10f*BiteAmount(DefaultLevel)/BiteInterval(DefaultLevel)*(float)Math.Sqrt(CollectionMultiplier(level));}
  public static float HelperBiteInterval(int level){return .008f;}
  public static int HelperBiteAmount(int level){return Math.Min(MaxBitePerTick,(int)Math.Ceiling(HelperRate(level)*HelperBiteInterval(level)));}
  public static float HelperReach(int level){return Reach(level)*1.5f;}
  static int Clamp(int level){return Math.Max(0,Math.Min(MaxLevel,level));}
  // Each level adds ten percent of the starting size. Do not compound 1.1^500:
  // that overflows native movement/camera geometry long before the level cap.
  public static float BodyScale(int level){return BaseBodyScale*(1f+.10f*Clamp(level));}
  public static int BellyCapacity(int level){return BaseCapacity+CapacityPerLevel*Clamp(level);}
  public const long FatStepFruit=50000;
  public static double FatGrowth(long eaten){return 1+.05*(Math.Max(0,eaten)/FatStepFruit);}
  public static int FattenedCapacity(int level,long eaten){return BellyCapacity(level);}
  // Twenty percent of the baseline stream is added per level; bounded
  // body growth. Every accepted fruit still has its own model and arrival.
  public static float CollectionMultiplier(int level){return 1+.20f*Clamp(level);}
  public static int BiteAmount(int level){
   int n=Clamp(level);
   return Math.Min(MaxBitePerTick,(int)Math.Ceiling(6*CollectionMultiplier(n)*(1+.008f*n)+1.35f*n/(1+.011f*n)));
  }
  public static int PlayerBiteAmount(int level,long eaten){return Math.Min(MaxBitePerTick,(int)Math.Ceiling(BiteAmount(level)*FatGrowth(eaten)));}
  public static float BiteInterval(int level){return .026f/(1+.002f*Clamp(level)+.26f*Math.Min(1f,Clamp(level)/20f));}
  public static float IntakeSeconds(int level,float distance){
   float floor=.04f-.016f*Clamp(level)/MaxLevel;
   return Math.Max(floor,Math.Min(.22f,.12f+Math.Max(0,distance)*.02f)/(float)Math.Sqrt(CollectionMultiplier(level)));
  }
  public static int CollapseLimit(int level){return Math.Min(2048,160+10*Clamp(level));}
  public static int NativeStatLevel(int level){return Math.Min(24,Clamp(level)/10);}
  public static float Reach(int level){return .75f*BodyScale(level);}
  public static float VacuumRadius(int level){
   int n=Clamp(level);
   return Math.Min(MaxVacuumRadius,3f+n*(.138f+.09f*(1f-(float)n/MaxLevel)));
  }
  public static float PlayerVacuumRadius(int level,long eaten){return Math.Min(MaxVacuumRadius,VacuumRadius(level)*(float)Math.Sqrt(FatGrowth(eaten)));}
 }
}

