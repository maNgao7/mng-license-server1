using System;
namespace TikMnG.Ant {
 // Native StepFor uses local stepHeight * abs(lossyScale.y) for world probes.
 // TrackStepLag/maxStepLag are already world meters (ShiftBody inverse-transforms).
 public static class AntGroundingPolicy {
  public const float MaxStepGrowth=1.5f,MaxStepHeightShare=.6f,MaxVisualLag=.12f;
  public struct Frame {
   public float WorldStep,LocalStep,LocalLimit,TiltSeconds,VisualLag;
  }
  static bool Finite(float n){return !float.IsNaN(n)&&!float.IsInfinity(n);}
  static float Clamp(float n,float min,float max){return Math.Max(min,Math.Min(max,n));}
  public static Frame Calculate(float baseWorldStep,float worldHeight,float scaleY,float referenceScaleY,float nativeTilt,float nativeVisualLag){
   if(!Finite(scaleY)||scaleY<=0)scaleY=1;
   if(!Finite(referenceScaleY)||referenceScaleY<=0)referenceScaleY=scaleY;
   if(!Finite(worldHeight)||worldHeight<=0)worldHeight=0;
   if(!Finite(baseWorldStep)||baseWorldStep<0)baseWorldStep=0;
   if(!Finite(nativeTilt))nativeTilt=0;
   if(!Finite(nativeVisualLag)||nativeVisualLag<0)nativeVisualLag=0;
   float growth=Clamp((scaleY/referenceScaleY-1)/20f,0,1);
   float limit=worldHeight*MaxStepHeightShare;
   float step=Math.Min(limit,baseWorldStep*(1+(MaxStepGrowth-1)*growth));
   return new Frame{WorldStep=step,LocalStep=step/scaleY,LocalLimit=limit/scaleY,
    TiltSeconds=Math.Max(Clamp(nativeTilt,0,.5f),.3f+.2f*growth),VisualLag=Math.Min(nativeVisualLag,MaxVisualLag)};
  }
 }
}
