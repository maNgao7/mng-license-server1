using System;
namespace TikMnG.Carrot {
 public static class PlantingOrder {
  public const float Radius=20f;
  public static float DistanceSquared(float x,float y,float z,float cx,float cy,float cz){float a=x-cx,b=y-cy,c=z-cz;return a*a+b*b+c*c;}
  public static bool Eligible(byte hp,bool blocked,float squared){return hp==0&&!blocked&&!float.IsNaN(squared)&&squared>=0&&squared<=Radius*Radius;}
 }
}
