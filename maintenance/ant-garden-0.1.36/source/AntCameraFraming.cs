using System;
namespace TikMnG.Ant {
 // Pure framing math: automatic rear framing stays near the player root.
 // Native AntTpsCamera still owns yaw, pitch, zoom input and lens positioning.
 public static class AntCameraFraming {
  public const float StartDistance=14f,MaxAutoDistance=24f,StartPitch=22f;
  public const float GrowthDistanceGain=2f;
  public struct Frame {
   public float Growth,Distance;
   public Frame(float growth,float distance){Growth=growth;Distance=distance;}
  }
  static bool Positive(float value){return value>0&&!float.IsNaN(value)&&!float.IsInfinity(value);}
  public static Frame Calculate(float body,float referenceBody,float referenceDistance){
   if(!Positive(referenceBody))referenceBody=1;
   if(!Positive(body))body=referenceBody;
   if(!Positive(referenceDistance))referenceDistance=StartDistance;
   float baseline=Math.Max(StartDistance,Math.Min(MaxAutoDistance,referenceDistance));
   // A linear body ratio hit the old 35m ceiling at level 15. Ease outward
   // instead: level 100 is ~18.6m, 200 ~21.2m and 500 is capped at 24m.
   // Never fit the entire animated bounding sphere: limbs/belly must not
   // force the camera backwards or pump the zoom with the walk cycle.
   double relative=(double)body/referenceBody;
   float distance=(float)Math.Max(StartDistance,Math.Min(MaxAutoDistance,baseline+GrowthDistanceGain*(Math.Sqrt(relative)-1)));
   // Pivot growth is capped with distance, never with the giant visual root.
   return new Frame(distance/baseline,distance);
  }
  public static float RescaleDistance(float value,float previous,float next,float min,float max){
   if(!Positive(next))next=StartDistance;
   if(!Positive(min))min=.06f;
   if(!Positive(max)||max<min)max=Math.Max(min,next);
   if(!Positive(previous))previous=next;
   if(!Positive(value))value=previous;
   return (float)Math.Max(min,Math.Min(max,(double)value*next/previous));
  }
 }
}
