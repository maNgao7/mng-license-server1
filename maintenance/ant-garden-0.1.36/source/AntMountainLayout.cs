using System;
using System.Collections.Generic;
namespace TikMnG.Ant {
 // One solid, irregular mound of native food poses; no meshes or physics objects.
 public static class AntMountainLayout {
  public const int Count=1;
  // Leave the player's south-side start clear while staying on native grass.
  const float CenterZ=8f;
  static float Hash(int a,int b,int c){
   uint h=unchecked((uint)(a*73856093^b*19349663^c*83492791));h^=h>>13;h=unchecked(h*1274126177u);return (h&65535)/65535f;
  }
  // AntNativeFood applies the native grass centre offset Z=-3.66 itself.
  public static V3 Center(int mountain){
   if(mountain!=0)throw new ArgumentOutOfRangeException("mountain");
   return new V3(0,0,CenterZ);
  }
  static List<V3> Make(float scale){
   var points=new List<V3>();float radius=21f*scale, height=14.5f*scale;
   // Rounded paraboloid: y/H=1-(r/R)^2, with zero slope at the crown.
   // V=PI*R^2*H/2; triangular packing uses ~0.202 cubic units per pose.
   const float step=.67f, rise=.52f;
   for(int layer=0;layer*rise<height;layer++){
    float y=layer*rise,progress=y/height;float r=radius*(float)Math.Sqrt(Math.Max(0,1-progress));
    // Offset each layer by a fraction of a cell; irregular shoulders and off-centre summit.
    float leanX=(float)Math.Sin(progress*1.8f)*progress*scale*.7f,leanZ=(float)Math.Cos(progress*1.4f)*progress*scale*.65f;
    int k=(int)Math.Ceiling((r*1.13f)/step)+1;
    for(int row=-k;row<=k;row++)for(int col=-k;col<=k;col++){
     float dx=(col+((row+layer)&1)*.5f)*step+(layer%3-1)*.09f;
     float dz=row*step*.866f+(layer%2)*.11f;
     double a=Math.Atan2(dz,dx);
     // Fixed angular shoulders keep cross-sections nested and the body joined.
     float rim=1f+.075f*(float)Math.Sin(3*a)+.045f*(float)Math.Cos(5*a);
     if(dx*dx+dz*dz>r*r*rim*rim)continue;
     dx+=(Hash(col,row,layer)-.5f)*.12f;
     dz+=(Hash(row,col,layer)-.5f)*.12f;
     float jitter=(Hash(col+layer,row,layer)-.5f)*.12f;
     points.Add(new V3(dx+leanX,Math.Max(0,y+jitter),CenterZ+dz+leanZ));
    }
   }
   return points;
  }
  public static V3[][] Build(int total){
   if(total<0||total>50000)throw new ArgumentOutOfRangeException("total");
   if(total==0)return new V3[][]{new V3[0]};
   if(total==1)return new V3[][]{new V3[]{Center(0)}};
   // Bounded coordinate work only. Native spawning remains the caller's job.
   float low=0,high=1f;List<V3> chosen=Make(high);
   if(chosen.Count<total)throw new InvalidOperationException("Mountain capacity");
   for(int n=0;n<12;n++){
    float mid=(low+high)*.5f;var p=Make(mid);
    if(p.Count>=total){high=mid;chosen=p;}else low=mid;
   }
   // Preserve both the base and final summit point when thinning excess cells.
   var output=new V3[total];
   for(int j=0;j<total;j++)output[j]=chosen[(int)((long)j*(chosen.Count-1)/(total-1))];
   return new V3[][]{output};
  }
 }
}
