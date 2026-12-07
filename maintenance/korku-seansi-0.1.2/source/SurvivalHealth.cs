using System;
namespace TikMnG.Market {
 public sealed class SurvivalHealth {
  public const double RecoverySeconds=3.5;
  const int MaximumLives=1000000;
  public int Lives {get;private set;}
  public int Capacity {get;private set;}
  public double LastHit {get;private set;}
  public double InvulnerableUntil {get;private set;}
  public SurvivalHealth(){Reset();}
  public void Reset(){Lives=3;Capacity=3;LastHit=double.NegativeInfinity;InvulnerableUntil=0;}
  static void ValidateAmount(int amount){
   if(amount<1||amount>MaximumLives)throw new ArgumentOutOfRangeException("amount");
  }
  static void ValidateTime(double now){
   if(double.IsNaN(now)||double.IsInfinity(now)||now<0)throw new ArgumentOutOfRangeException("now");
  }
  public void Add(int amount){
   ValidateAmount(amount);
   if(Lives==0)throw new InvalidOperationException("A new round is required before adding health to a dead player.");
   // Check before mutation: an aggregated action either fits in full or fails.
   if(amount>MaximumLives-Lives)throw new OverflowException("Health exceeds the maximum of 1000000 lives.");
   Lives+=amount;
   Capacity=Math.Max(Capacity,Lives);
  }
  public bool Remove(int amount,double now){
   ValidateAmount(amount);ValidateTime(now);
   // Gifts may reduce a living player only to one life. At one (or already
   // dead), ignore the action without replaying damage presentation or healing.
   if(Lives<=1)return false;
   Lives=Math.Max(1,Lives-amount);LastHit=now;
   // Preserve the independent native contact window. Only Hit can kill;
   // false also keeps the host's native Kill branch unreachable for gifts.
   return false;
  }
  // Several monsters touching on the same frame are one catch, not three.
  public bool Hit(double now){
   ValidateTime(now);
   if(Lives==0)return true;
   if(now<InvulnerableUntil)return false;
   Lives--;LastHit=now;InvulnerableUntil=now+RecoverySeconds;
   return Lives==0;
  }
 }
}
