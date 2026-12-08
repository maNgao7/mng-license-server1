using System;
using TikMnG.Carrot;
class CameraZoomTests {
 static int checks;static void Check(bool ok,string name){checks++;if(!ok)throw new Exception(name);}
 static bool Near(float a,float b){return Math.Abs(a-b)<.001f;}
 static void Main(){
  Check(CameraZoomRules.Distance(6,-120)>6,"backward moves farther");Check(CameraZoomRules.Distance(6,120)<6,"forward moves closer");
  Check(Near(CameraZoomRules.Distance(6,120),CameraZoomRules.Distance(6,1)),"both wheel backends agree");
  Check(Near(CameraZoomRules.Distance(CameraZoomRules.Distance(6,-120),120),6),"wheel movement reverses");
  float d=6;for(int i=0;i<100;i++)d=CameraZoomRules.Distance(d,-120);Check(d==22,"far limit");
  for(int i=0;i<100;i++)d=CameraZoomRules.Distance(d,120);Check(d==2.2f,"near limit");
  Check(CameraZoomRules.Pitch(10,6,10)>10,"farther raises view");Check(Near(CameraZoomRules.Pitch(CameraZoomRules.Pitch(10,6,10),10,6),10),"height reverses");
  Check(CameraZoomRules.Pitch(65,6,22)==65,"pitch cap");Check(Near(CameraZoomRules.Distance(6,float.NaN),6),"invalid input ignored");
  Check(!float.IsNaN(CameraZoomRules.Distance(float.NaN,1)),"invalid distance recovers");
  Console.WriteLine("Camera zoom checks="+checks+" failures=0");
 }
}
