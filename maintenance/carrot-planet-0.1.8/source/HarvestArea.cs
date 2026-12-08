using System;
namespace TikMnG.Carrot {
 public static class HarvestArea {
  public const float StrikeLength=56f, StrikeRadius=6.4f;
  public const float FrontDistance=2.4f;
  internal static byte[] FrontPoint(byte[] origin,byte[] heading) {
   var p=new float[3];var direction=new float[3];
   Buffer.BlockCopy(origin,0,p,0,12);Buffer.BlockCopy(heading,0,direction,0,12);
   float square=p[0]*p[0]+p[1]*p[1]+p[2]*p[2];
   if(!(square>1))throw new ArgumentException("Ground marker requires a planet position");
   float radial=(p[0]*direction[0]+p[1]*direction[1]+p[2]*direction[2])/square;
   for(int i=0;i<3;i++)direction[i]-=p[i]*radial;
   float length=(float)Math.Sqrt(direction[0]*direction[0]+direction[1]*direction[1]+direction[2]*direction[2]);
   if(!(length>.001f))throw new ArgumentException("Ground marker requires a horizontal heading");
   for(int i=0;i<3;i++)p[i]+=direction[i]/length*FrontDistance;
   var bytes=new byte[12];Buffer.BlockCopy(p,0,bytes,0,12);return bytes;
  }
  public static float Radius(int tool) {
   // Approved family baselines, also used by fixed-level helpers. Player tier
   // queries/rings use NativeToolProgression; never multiply these globally.
   switch(tool) {
    case 0:return NativeHandHarvest.Radius;
    case 1:return 5f;
    case 2:return 8f;
    case 3:return 12f;
    case 4:return StrikeRadius;
    default:return 0;
   }
  }
 }
}
