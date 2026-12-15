using System;
namespace TikMnG.Ant {
 // Logical quantities are independent of the bounded visual pile pool.
 public static class AntDigestion {
  public static long Stored{get;private set;}
  public static long DumpRemaining{get;private set;}
  public static long Pooped{get;private set;}
  public static long TotalEaten{get;private set;}
  public static int Capacity{get{return AntProgression.FattenedCapacity(AntGame.Level,TotalEaten);}}
  public static bool IsEmptying{get{return DumpRemaining>0;}}
  public static int Free{get{return (int)Math.Max(0,Capacity-Stored);}}
  public const float DumpSeconds=.12f;
  // One receipt for one RMB edge. Newly eaten food stays out of this batch.
  public static long DumpId{get;private set;}
  static double elapsed;
  public static int Store(int count){int n=Math.Max(0,Math.Min(Free,count));Stored+=n;TotalEaten=checked(TotalEaten+n);return n;}
  // One slot was reserved before the flight. A shrink may close intake but
  // cannot cancel a fruit that has already left the field.
  internal static void StoreReserved(){Stored++;TotalEaten=checked(TotalEaten+1);}
  public static bool BeginDump(){if(Stored==0||IsEmptying)return false;DumpRemaining=Stored;elapsed=0;DumpId=unchecked(DumpId+1);return true;}
  public static long Advance(float dt){
   if(!IsEmptying||dt<=0||float.IsNaN(dt)||float.IsInfinity(dt))return 0;
   elapsed+=dt;if(elapsed+1e-8<DumpSeconds)return 0;
   long n=Math.Min(Stored,DumpRemaining),total=checked(Pooped+n);
   Stored-=n;DumpRemaining=0;Pooped=total;return n;
  }
  public static void Restore(long stored,long pending,long pooped){Stored=Math.Max(0,Math.Min(AntProgression.MaxFruitAmount,stored));DumpRemaining=Math.Max(0,Math.Min(Stored,pending));elapsed=0;Pooped=Math.Max(0,pooped);TotalEaten=Math.Max(0,Stored+Pooped);DumpId=unchecked(DumpId+1);}
  public static void Reset(){Restore(0,0,0);}
 }
}
