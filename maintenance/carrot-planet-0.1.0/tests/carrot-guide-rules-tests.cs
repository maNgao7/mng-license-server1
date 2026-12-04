using System;
using TikMnG.Carrot;

class CarrotGuideRulesTests {
 static int checks;
 static readonly float[] Origin={0,100,0},Forward={0,0,1};

 static void Check(bool ok,string name){checks++;if(!ok)throw new Exception(name);}
 static void Near(double actual,double expected,double tolerance,string name){
  Check(!double.IsNaN(actual)&&!double.IsInfinity(actual)&&Math.Abs(actual-expected)<=tolerance,
   name+": expected "+expected+", got "+actual);
 }
 static void Direction(CarrotGuideDirection d,double x,double y,double metres,string name){
  Near(d.X,x,.00002,name+" X");Near(d.Y,y,.00002,name+" Y");
  Near(d.X*d.X+d.Y*d.Y,1,.00002,name+" unit HUD arrow");
  Near(d.Metres,metres,.002,name+" surface metres");
 }
 static void Invalid(float[] origin,float[] target,float[] heading,float radius,string parameter,string name){
  try{CarrotGuideRules.Bearing(origin,target,heading,radius);}
  catch(ArgumentException e){Check(e.ParamName==parameter,name+" parameter");return;}
  throw new Exception(name+" must throw ArgumentException");
 }
 static float[] Scale(float[] v,float scale){return new[]{v[0]*scale,v[1]*scale,v[2]*scale};}
 // Apply rigid rotations about X and then Y; no production vector helpers are reused.
 static float[] Rotate(float[] v,double tilt,double turn){
  double y=v[1]*Math.Cos(tilt)-v[2]*Math.Sin(tilt),z=v[1]*Math.Sin(tilt)+v[2]*Math.Cos(tilt);
  return new[]{(float)(v[0]*Math.Cos(turn)+z*Math.Sin(turn)),(float)y,(float)(-v[0]*Math.Sin(turn)+z*Math.Cos(turn))};
 }

 static void Visibility(){
  Check(CarrotGuideRules.Threshold==25000,"threshold contract");
  int[] remaining={int.MinValue,-1,0,1,25000,25001,int.MaxValue};
  bool[] expected={false,false,false,true,true,false,false};
  for(int i=0;i<remaining.Length;i++){
   Check(CarrotGuideRules.ShouldShow(remaining[i],true,true)==expected[i],"clear ready "+remaining[i]);
   Check(!CarrotGuideRules.ShouldShow(remaining[i],false,true),"menu hides "+remaining[i]);
   Check(!CarrotGuideRules.ShouldShow(remaining[i],true,false),"unready world hides "+remaining[i]);
   Check(!CarrotGuideRules.ShouldShow(remaining[i],false,false),"menu and unready hide "+remaining[i]);
  }
 }

 static void Compass(){
  Direction(CarrotGuideRules.Bearing(Origin,new[]{0f,0f,100f},Forward,100),0,-1,Math.PI*50,"front");
  Direction(CarrotGuideRules.Bearing(Origin,new[]{100f,0f,0f},Forward,100),1,0,Math.PI*50,"right");
  Direction(CarrotGuideRules.Bearing(Origin,new[]{-100f,0f,0f},Forward,100),-1,0,Math.PI*50,"left");
  Direction(CarrotGuideRules.Bearing(Origin,new[]{0f,0f,-100f},Forward,100),0,1,Math.PI*50,"behind points down");
  Direction(CarrotGuideRules.Bearing(Origin,new[]{100f,0f,100f},Forward,100),Math.Sqrt(.5),-Math.Sqrt(.5),Math.PI*50,"front right");
  Direction(CarrotGuideRules.Bearing(Origin,new[]{0f,0f,100f},new[]{0f,0f,-1f},100),0,1,Math.PI*50,"turned around");
  Direction(CarrotGuideRules.Bearing(Origin,new[]{0f,0f,100f},new[]{1f,0f,0f},100),-1,0,Math.PI*50,"turned right");
  Direction(CarrotGuideRules.Bearing(Origin,new[]{100f,0f,0f},new[]{0f,200f,5f},100),1,0,Math.PI*50,"heading radial component removed");
 }

 static void Hemispheres(){
  double[] arcs={Math.PI/9,Math.PI/2,Math.PI*8/9};
  for(int rotation=0;rotation<12;rotation++){
   double tilt=rotation*Math.PI/6,turn=rotation*Math.PI/5;
   float[] origin=Rotate(Origin,tilt,turn),heading=Rotate(Forward,tilt,turn);
   for(int bearing=0;bearing<8;bearing++)foreach(double arc in arcs){
    double azimuth=bearing*Math.PI/4;
    float[] target={(float)(100*Math.Sin(arc)*Math.Sin(azimuth)),(float)(100*Math.Cos(arc)),(float)(100*Math.Sin(arc)*Math.Cos(azimuth))};
    Direction(CarrotGuideRules.Bearing(origin,Rotate(target,tilt,turn),heading,100),
     Math.Sin(azimuth),-Math.Cos(azimuth),arc*100,"hemisphere "+rotation+" bearing "+bearing+" arc "+arc);
   }
  }
 }

 static void DegenerateAndAltitude(){
  float[][] points={Origin,new[]{1f,2f,3f},new[]{-3f,-2f,-1f}};
  foreach(float[] point in points){
   CarrotGuideDirection same=CarrotGuideRules.Bearing(point,Scale(point,7),Forward,100);
   CarrotGuideDirection antipode=CarrotGuideRules.Bearing(point,Scale(point,-7),Forward,100);
   Direction(same,0,-1,0,"same point deterministic up");
   Direction(antipode,0,1,Math.PI*100,"antipodal deterministic down");
   for(int repeat=0;repeat<5;repeat++){
    CarrotGuideDirection again=CarrotGuideRules.Bearing(point,Scale(point,-7),Forward,100);
    Check(again.X==antipode.X&&again.Y==antipode.Y&&again.Metres==antipode.Metres,"antipodal repeat stable");
   }
  }
  float[] groundTarget={0,50,(float)(50*Math.Sqrt(3))};
  foreach(float originHeight in new[]{1f,2f,1000f})foreach(float targetHeight in new[]{1f,3f,900f}){
   Direction(CarrotGuideRules.Bearing(Scale(Origin,originHeight),Scale(groundTarget,targetHeight),Forward,100),
    0,-1,100*Math.PI/3,"altitude does not change surface arc");
  }
  Direction(CarrotGuideRules.Bearing(Origin,groundTarget,Forward,200),0,-1,200*Math.PI/3,"surface radius scales distance");
  Direction(CarrotGuideRules.Bearing(new[]{0f,float.Epsilon,0f},new[]{float.Epsilon,0f,0f},new[]{0f,0f,float.Epsilon},100),1,0,Math.PI*50,"tiny nonzero vectors");
  Direction(CarrotGuideRules.Bearing(new[]{0f,float.MaxValue,0f},new[]{float.MaxValue,0f,0f},new[]{0f,0f,float.MaxValue},100),1,0,Math.PI*50,"large finite vectors");
  float[] originCopy=(float[])Origin.Clone(),targetCopy=(float[])groundTarget.Clone(),headingCopy=(float[])Forward.Clone();
  CarrotGuideRules.Bearing(Origin,groundTarget,Forward,100);
  for(int i=0;i<3;i++)Check(Origin[i]==originCopy[i]&&groundTarget[i]==targetCopy[i]&&Forward[i]==headingCopy[i],"inputs unchanged "+i);
 }

 static void InvalidInputs(){
  float[][] invalid={null,new float[0],new float[2],new float[4],new float[3],
   new[]{float.NaN,1f,0f},new[]{0f,float.NaN,1f},new[]{1f,0f,float.NaN},
   new[]{float.PositiveInfinity,1f,0f},new[]{0f,float.NegativeInfinity,1f},new[]{1f,0f,float.PositiveInfinity}};
  for(int i=0;i<invalid.Length;i++){
   Invalid(invalid[i],Forward,Forward,100,"origin","invalid origin "+i);
   Invalid(Origin,invalid[i],Forward,100,"target","invalid target "+i);
   Invalid(Origin,Forward,invalid[i],100,"heading","invalid heading "+i);
  }
  foreach(float radius in new[]{0f,-1f,float.NaN,float.PositiveInfinity,float.NegativeInfinity})
   Invalid(Origin,Forward,Forward,radius,"radius","invalid radius "+radius);
  Invalid(Origin,Forward,Origin,100,"heading","outward radial heading");
  Invalid(Origin,Forward,Scale(Origin,-1),100,"heading","inward radial heading");
  Invalid(new[]{1f,2f,3f},Forward,new[]{2f,4f,6f},100,"heading","oblique radial heading");
  Invalid(Origin,Scale(Origin,-1),Forward,float.MaxValue,"radius","unrepresentable surface distance");
 }

 static int Main(){
  try{
   Visibility();Compass();Hemispheres();DegenerateAndAltitude();InvalidInputs();
   Console.WriteLine("Carrot guide checks="+checks+" failures=0");return 0;
  }catch(Exception e){Console.Error.WriteLine("Carrot guide checks="+checks+" failure: "+e);return 1;}
 }
}
