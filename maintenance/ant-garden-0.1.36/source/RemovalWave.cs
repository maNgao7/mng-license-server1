using System;
namespace TikMnG.Ant {
 public static class RemovalWave {
  // One upward-facing surface. Reversed triangles sharing the same vertices
  // cancel RecalculateNormals and produce invalid lighting in postprocessing.
  public static void Build(out float[] vertices,out int[] triangles){
   vertices=new float[24*4*3];triangles=new int[24*6];
   for(int i=0;i<24;i++){
    float a=i*(float)Math.PI/12,b=(i+1)*(float)Math.PI/12;int v=i*12,t=i*6,n=i*4;
    float ax=(float)Math.Cos(a),az=(float)Math.Sin(a),bx=(float)Math.Cos(b),bz=(float)Math.Sin(b);
    float[] p={ax,0,az,bx,0,bz,.8f*ax,0,.8f*az,.8f*bx,0,.8f*bz};Array.Copy(p,0,vertices,v,12);
    int[] indices={n,n+2,n+1,n+1,n+2,n+3};Array.Copy(indices,0,triangles,t,6);
   }
  }
 }
}
