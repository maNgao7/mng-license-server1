using System;
namespace TikMnG.Carrot {
 public static class CameraZoomRules {
  public const float MinDistance=2.2f,MaxDistance=22f;
  public static float Distance(float current,float wheel){
   if(float.IsNaN(current)||float.IsInfinity(current))current=6f;
   if(float.IsNaN(wheel)||float.IsInfinity(wheel)||Math.Abs(wheel)<.01f)return Math.Max(MinDistance,Math.Min(MaxDistance,current));
   // Windows mouse wheels commonly report 120; newer input-system backends
   // report one. Normalize both without amplifying high-resolution deltas.
   float steps=Math.Abs(wheel)>=20f?wheel/120f:wheel;
   return Math.Max(MinDistance,Math.Min(MaxDistance,current-Math.Max(-4f,Math.Min(4f,steps))*1.2f));
  }
  public static float Pitch(float current,float previous,float next){
   if(float.IsNaN(current)||float.IsInfinity(current))current=15f;
   return Math.Max(-65f,Math.Min(65f,current+(next-previous)*1.4f));
  }
 }
}
