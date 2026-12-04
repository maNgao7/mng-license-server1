using System;

namespace TikMnG.Carrot {
 public struct CarrotGuideDirection {
  public float X,Y,Metres;
 }

 public static class CarrotGuideRules {
  public const int Threshold=25000;

  public static bool ShouldShow(int remaining,bool clearPlay,bool ready){
   return ready&&clearPlay&&remaining>0&&remaining<=Threshold;
  }

  // Centre is zero; HUD +Y points down. Radius is the surface radius, not altitude.
  public static CarrotGuideDirection Bearing(float[] origin,float[] target,float[] heading,float radius){
   if(float.IsNaN(radius)||float.IsInfinity(radius)||radius<=0)
    throw new ArgumentException("Surface radius must be finite and positive.","radius");
   double[] up=Unit(origin,"origin"),to=Unit(target,"target"),forward=Unit(heading,"heading");
   double radial=Dot(forward,up);
   for(int i=0;i<3;i++)forward[i]-=radial*up[i];
   double length=Math.Sqrt(Dot(forward,forward));
   if(length<=1e-12)throw new ArgumentException("Heading must have a tangent component.","heading");
   for(int i=0;i<3;i++)forward[i]/=length;
   double[] right=Cross(up,forward);
   double cosine=Math.Max(-1,Math.Min(1,Dot(up,to)));
   double[] tangent=new double[3];
   for(int i=0;i<3;i++)tangent[i]=to[i]-cosine*up[i];
   double x=Dot(tangent,right),y=-Dot(tangent,forward);
   length=Math.Sqrt(x*x+y*y);
   if(length<=1e-12){
    // No unique great-circle direction: same point goes up, antipode goes down.
    x=0;y=cosine<0?1:-1;cosine=cosine<0?-1:1;
   }else{x/=length;y/=length;}
   double metres=Math.Acos(cosine)*radius;
   if(metres>float.MaxValue)throw new ArgumentException("Surface distance exceeds float range.","radius");
   return new CarrotGuideDirection{X=(float)x,Y=(float)y,Metres=(float)metres};
  }

  static double[] Unit(float[] value,string name){
   if(value==null||value.Length!=3)throw new ArgumentException("Expected three vector components.",name);
   double[] v=new double[3];
   for(int i=0;i<3;i++){
    if(float.IsNaN(value[i])||float.IsInfinity(value[i]))throw new ArgumentException("Vector must be finite.",name);
    v[i]=value[i];
   }
   double length=Math.Sqrt(Dot(v,v));
   if(length==0)throw new ArgumentException("Vector must be nonzero.",name);
   for(int i=0;i<3;i++)v[i]/=length;
   return v;
  }

  static double Dot(double[] a,double[] b){return a[0]*b[0]+a[1]*b[1]+a[2]*b[2];}
  static double[] Cross(double[] a,double[] b){
   return new[]{a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]};
  }
 }
}
