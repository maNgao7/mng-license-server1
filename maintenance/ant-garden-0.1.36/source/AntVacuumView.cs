using System;
namespace TikMnG.Ant {
 // Pure camera-space test before the bounded nearest-candidate heap. The
 // native projection remains the final authority for the fruit actually eaten.
 public struct AntVacuumView {
  public V3 Eye,Forward,Right,Up;public float TanY,TanX;
  public bool Contains(V3 position){
   V3 d=position-Eye;float z=Dot(d,Forward);
   return z>.01f&&Math.Abs(Dot(d,Right))<=z*TanX+.35f&&Math.Abs(Dot(d,Up))<=z*TanY+.35f;
  }
  static float Dot(V3 a,V3 b){return a.X*b.X+a.Y*b.Y+a.Z*b.Z;}
 }
}
