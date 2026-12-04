using System;
namespace TikMnG.Carrot {
 public sealed class DoubleSpaceTap {
  bool held,pulsed,armed;double first;
  public bool Sample(double now,bool down,bool pulse,bool allowed){
   bool pressed=!held&&(down||(pulse&&!pulsed));held=down;pulsed=pulse;
   if(!allowed){armed=false;return false;}
   if(armed&&now-first>.34)armed=false;
   if(!pressed)return false;
   if(armed&&now>=first&&now-first>=.025){armed=false;return true;}
   armed=true;first=now;return false;
  }
  public void Reset(){armed=false;}
 }
 public static class FartRules {
  // Pinned native PlayerMotor.FixedUpdate subtracts 20 * fixedDeltaTime.
  public const float Gravity=20f,SmallHeight=25f,BigHeight=100f,DashDistance=15f,DashDuration=.6f;
  public const int MaxCount=1000000;
  public static float LaunchSpeed(bool big,float fixedStep){
   return (float)Math.Sqrt(2*Gravity*(big?BigHeight:SmallHeight))+Gravity*Math.Max(0,Math.Min(.1f,fixedStep))*.5f;
  }
  public static double AscentDuration(bool big,float fixedStep){return LaunchSpeed(big,fixedStep)/Gravity;}
  // Applied only while powered, after native gravity. Never move a transform or
  // disable collision; after expiry the native motor owns the entire fall.
  public static float SupportSpeed(float height,float target,float fixedStep){
   float gap=Math.Max(0,target-height),step=Math.Max(.001f,Math.Min(.1f,fixedStep));
   return Math.Min(LaunchSpeed(true,step),Math.Min(gap/step,(float)Math.Sqrt(2*Gravity*gap)+Gravity*step*.5f));
  }
  public static float[] Unit(float[] v){float n=(float)Math.Sqrt(Dot(v,v));return n>.0001f?Scale(v,1/n):new[]{0f,1f,0f};}
  public static float Dot(float[] a,float[] b){return a[0]*b[0]+a[1]*b[1]+a[2]*b[2];}
  public static float Length(float[] a){return (float)Math.Sqrt(Dot(a,a));}
  public static float[] Scale(float[] a,float n){return new[]{a[0]*n,a[1]*n,a[2]*n};}
  public static float[] Add(float[] a,float[] b){return new[]{a[0]+b[0],a[1]+b[1],a[2]+b[2]};}
  public static float[] Tangent(float[] direction,float[] up){return Add(direction,Scale(up,-Dot(direction,up)));}
  public static float[] Forward(float[] wish,float[] heading,float[] up){
   var v=Tangent(wish,up);if(Dot(v,v)<.01f)v=Tangent(heading,up);
   if(Dot(v,v)<.0001f)v=Tangent(Math.Abs(up[1])<.9f?new[]{0f,1f,0f}:new[]{0f,0f,1f},up);
   return Unit(v);
  }
  public static float[] Rear(float[] position,float[] forward){return Add(Add(position,Scale(Unit(position),.55f)),Scale(forward,-.48f));}
  public static bool Rising(double elapsed,float speed,float height,bool big){
   return elapsed>=0&&elapsed<LaunchSpeed(big,.02f)/Gravity+.65&&height<(big?BigHeight:SmallHeight)+1f&&(elapsed<.08||speed>.12f);
  }
 }
 // Constant-space energy rule: the first count pays for the ascent; each extra
 // count adds one ascent of hold. Gifts in the air add ALL their counts without
 // changing the radial origin. Big energy drains first, pausing small energy.
 // A small tail holds the apex already reached, never dives/relaunches at 25m.
 public sealed class FartFlight {
  double small,big,updated;bool timed;
  public double Remaining{get{return small+big;}}
  public bool Active{get{return Remaining>0;}}
  public bool Big{get{return big>0;}}
  public float TargetHeight{get;private set;}
  public void Advance(double now){
   if(double.IsNaN(now)||double.IsInfinity(now)||now<0)throw new ArgumentOutOfRangeException("now");
   if(!timed){updated=now;timed=true;return;}
   if(now<=updated)return;
   double elapsed=now-updated,used=Math.Min(big,elapsed);big-=used;
   small=Math.Max(0,small-(elapsed-used));updated=now;
  }
  public void Add(double now,bool large,int count,float fixedStep){
   if(count<1||count>FartRules.MaxCount)throw new ArgumentOutOfRangeException("count");
   if(float.IsNaN(fixedStep)||float.IsInfinity(fixedStep))throw new ArgumentOutOfRangeException("fixedStep");
   Advance(now);double seconds=count*FartRules.AscentDuration(large,fixedStep);
   if(large)big+=seconds;
   else small+=seconds;
   TargetHeight=Math.Max(TargetHeight,large?FartRules.BigHeight:FartRules.SmallHeight);
  }
  public void Clear(){small=big=updated=0;timed=false;TargetHeight=0;}
 }
}
