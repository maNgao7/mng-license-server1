using System;
namespace TikMnG.Ant {
 public static class AntRainRules {
  public const float CenterRadius=32f,ShowerRadius=8f,ForwardDistance=16f;
  public const int MaxFlying=8192;
  public static V3 Ahead(V3 player,V3 forward,float ground){
   float length=(float)Math.Sqrt(forward.X*forward.X+forward.Z*forward.Z);
   if(float.IsNaN(length)||float.IsInfinity(length)||length<.001f){forward=new V3(0,0,1);length=1;}
   V3 focus=new V3(player.X+forward.X/length*ForwardDistance,ground,player.Z+forward.Z/length*ForwardDistance);
   float x=focus.X,z=focus.Z-AntFruitVolume.CenterZ,r=(float)Math.Sqrt(x*x+z*z),limit=AntFruitVolume.OuterRadius-ShowerRadius-2;
   if(r>limit){focus.X=x*limit/r;focus.Z=AntFruitVolume.CenterZ+z*limit/r;}
   return focus;
  }
  static uint Mix(uint n){n^=n>>16;n=unchecked(n*0x7feb352du);n^=n>>15;n=unchecked(n*0x846ca68bu);return n^(n>>16);}
  public static V3 Select(V3 player,V3 forward,uint wave,float ground){
   float length=(float)Math.Sqrt(forward.X*forward.X+forward.Z*forward.Z);
   if(float.IsNaN(length)||float.IsInfinity(length)||length<.001f){forward=new V3(0,0,1);length=1;}
   float fx=forward.X/length,fz=forward.Z/length;uint h=Mix(wave);
   float side=(wave&1)==0?1:-1,across=10f+(h&65535)/65535f*8f,ahead=7f+(h>>16)/65535f*8f;
   V3 focus=new V3(player.X+fz*side*across+fx*ahead,ground,player.Z-fx*side*across+fz*ahead);
   float x=focus.X,z=focus.Z-AntFruitVolume.CenterZ,r=(float)Math.Sqrt(x*x+z*z),limit=AntFruitVolume.OuterRadius-2f;
   if(r>limit){focus.X=x*limit/r;focus.Z=AntFruitVolume.CenterZ+z*limit/r;}
   return focus;
  }
  public static float LandingRadius(long amount){return Math.Max(24f,Math.Min(112f,20f+(float)Math.Sqrt(Math.Max(0,amount))*.032f));}
  public static V3 Focus(uint wave,float ground){
   uint h=Mix(wave);double angle=(h&65535)*(2*Math.PI/65536d);
   float radius=CenterRadius*(float)Math.Sqrt((h>>16)/65535d);
   return new V3((float)Math.Cos(angle)*radius,ground,AntFruitVolume.CenterZ+(float)Math.Sin(angle)*radius);
  }
  public static V3 Start(V3 focus,V3 end,float surface,int slot){
   uint h=Mix(unchecked((uint)slot));double angle=(h&65535)*(2*Math.PI/65536d);
   float radius=ShowerRadius*(float)Math.Sqrt((h>>16)/65535d);
   return new V3(focus.X+(float)Math.Cos(angle)*radius,Math.Max(surface,end.Y)+6f,focus.Z+(float)Math.Sin(angle)*radius);
  }
  public static float FallProgress(V3 start,V3 end,float elapsed){return Math.Max(0,Math.Min(1,4.905f*Math.Max(0,elapsed)*Math.Max(0,elapsed)/Math.Max(.001f,start.Y-end.Y)));}
  public static V3 FallPosition(V3 start,V3 end,float elapsed){
   float vertical=FallProgress(start,end,elapsed),t=(float)Math.Sqrt(vertical),spread=t*t*(3-2*t);
   V3 p=start+(end-start)*spread;p.Y=start.Y+(end.Y-start.Y)*vertical;return p;
  }
 }
}
