using System;
namespace TikMnG.Ant {
 // Pure world-space cage math; no Unity calls, input changes or motor state.
 public static class AntCageRules {
  public const float Clearance=.08f,MinimumTravel=.75f;
  public struct Limits {public V3 Minimum,Maximum;public Limits(V3 min,V3 max){Minimum=min;Maximum=max;}}
  static bool Finite(float n){return !float.IsNaN(n)&&!float.IsInfinity(n);}
  static float Dimension(float n){return Finite(n)?Math.Max(.3f,Math.Min(10000,Math.Abs(n))):1;}
  static float Offset(float n){return Finite(n)?Math.Max(-10000,Math.Min(10000,n)):0;}
  public static V3 BodySize(V3 bounds){return new V3(Dimension(bounds.X),Dimension(bounds.Y),Dimension(bounds.Z));}
  public static float BodyRadius(V3 bounds,V3 bodyCenterOffset){
   V3 b=BodySize(bounds);float x=b.X*.5f+Math.Abs(Offset(bodyCenterOffset.X)),z=b.Z*.5f+Math.Abs(Offset(bodyCenterOffset.Z));
   // An envelope about the PLAYER ROOT also covers turning and an offset belly.
   return (float)Math.Sqrt(x*x+z*z)*1.06f;
  }
  public static float FrameThickness(V3 size){return Math.Max(.06f,Math.Min(.65f,Math.Min(Dimension(size.X),Dimension(size.Z))*.02f));}
  // Retain the 0.1.31 pure size API (one argument, no ambiguous overload).
  public static V3 Size(V3 bounds){return FitSize(bounds,new V3());}
  public static V3 FitSize(V3 bounds,V3 bodyCenterOffset){
   V3 b=BodySize(bounds);float radius=BodyRadius(b,bodyCenterOffset),travel=Math.Max(MinimumTravel,radius*.4f);
   float side=2*(radius+travel+Clearance),frame=FrameThickness(new V3(side,1,side));
   side+=2*frame;frame=FrameThickness(new V3(side,1,side));side=2*(radius+travel+Clearance+frame);
   return new V3(side,b.Y+Math.Max(.5f,b.Y*.25f)+2*(frame+Clearance),side);
  }
  public static V3 CageCenter(V3 rootOrigin,V3 size,V3 bodyBounds,V3 bodyCenterOffset){
   V3 b=BodySize(bodyBounds);float bottom=rootOrigin.Y+Offset(bodyCenterOffset.Y)-b.Y*.5f-Clearance-FrameThickness(size);
   return new V3(rootOrigin.X,bottom+size.Y*.5f,rootOrigin.Z);
  }
  public static Limits CalculateLimits(V3 rootOrigin,V3 size,V3 bodyBounds,V3 bodyCenterOffset){
   V3 b=BodySize(bodyBounds),c=CageCenter(rootOrigin,size,b,bodyCenterOffset);float frame=FrameThickness(size),radius=BodyRadius(b,bodyCenterOffset);
   float x=Math.Max(0,size.X*.5f-frame-radius-Clearance),z=Math.Max(0,size.Z*.5f-frame-radius-Clearance);
   float low=c.Y-size.Y*.5f+frame-Offset(bodyCenterOffset.Y)+b.Y*.5f;
   float high=Math.Max(low,c.Y+size.Y*.5f-frame-Offset(bodyCenterOffset.Y)-b.Y*.5f-Clearance);
   return new Limits(new V3(rootOrigin.X-x,low,rootOrigin.Z-z),new V3(rootOrigin.X+x,high,rootOrigin.Z+z));
  }
  static float Clamp(float n,float min,float max){return Math.Max(min,Math.Min(max,Finite(n)?n:(min+max)*.5f));}
  public static V3 ClampToLimits(V3 current,V3 minimum,V3 maximum){return new V3(Clamp(current.X,minimum.X,maximum.X),Clamp(current.Y,minimum.Y,maximum.Y),Clamp(current.Z,minimum.Z,maximum.Z));}
  // rootOrigin is the captured player root, NEVER the vertically offset cage Center.
  // Clamp all XYZ against the initial floor and roof. Native gravity/landing still
  // runs inside this volume; flight entry must remain blocked by AntFlight/main.
  public static V3 ClampPrisonPosition(V3 current,V3 rootOrigin,V3 size,V3 bodyBounds,V3 bodyCenterOffset){
   Limits limits=CalculateLimits(rootOrigin,size,bodyBounds,bodyCenterOffset);return ClampToLimits(current,limits.Minimum,limits.Maximum);
  }
 }
}
