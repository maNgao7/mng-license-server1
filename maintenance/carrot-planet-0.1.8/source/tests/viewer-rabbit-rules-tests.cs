using System;
using System.IO;
using TikMnG.Carrot;
class ViewerRabbitRulesTests {
 static int checks;
 static void Check(bool value,string text){checks++;if(!value)throw new Exception(text);}
 static void Main(){
  Check(ViewerRabbitRules.Handle(" @Viewer_01 ")=="viewer_01","real sender normalization");
  foreach(string bad in new[]{"","display name","@bad/name","a b","a\nb"}){bool threw=false;try{ViewerRabbitRules.Handle(bad);}catch(ArgumentException){threw=true;}Check(threw,"invalid identity "+bad);}
  foreach(int seconds in new[]{1,60,3600}){ViewerRabbitRules.Duration(seconds);checks++;}
  foreach(int bad in new[]{-1,0,3601,int.MaxValue}){bool threw=false;try{ViewerRabbitRules.Duration(bad);}catch(ArgumentOutOfRangeException){threw=true;}Check(threw,"duration bounds");}
  float[] from={0,140,0},to={14,139,0};
  var step=ViewerRabbitRules.Step(from,to,.04f);Check(Math.Abs(ViewerRabbitRules.Distance(step,new float[3])-1)<.00001,"surface unit direction");
  var stopped=ViewerRabbitRules.Step(from,to,0);Check(ViewerRabbitRules.Distance(stopped,ViewerRabbitRules.Unit(from))<.00001,"zero dt preserves location");
  var bounded=ViewerRabbitRules.Step(from,to,100);var tenth=ViewerRabbitRules.Step(from,to,.1f);Check(ViewerRabbitRules.Distance(bounded,tenth)<.00001,"long frame cannot teleport");
  Check(ViewerRabbitRules.MaxPerUse==NativeHandReference&&ViewerRabbitRules.Radius==1.6f,"first-level hand area and batch");
  Check(ViewerRabbitRules.Capacity>=100,"one hundred viewers are concurrent actors");
  for(int slot=0;slot<256;slot++){
   var direction=ViewerRabbitRules.SpawnDirection(from,slot);
   var point=new[]{direction[0]*140,direction[1]*140,direction[2]*140};
   float distance=ViewerRabbitRules.Distance(from,point);
   Check(distance>=50&&distance<=100,"viewer spawn stays 50–100 metres from current player");
  }
  var windows=new ViewerRabbitLeaseWindows();
  Check(windows.CanJoin("viewer",1000),"initial fresh join");
  windows.Started("viewer",61000);
  Check(!windows.CanJoin("VIEWER",2000),"message issued during lease cannot create a second actor");
  Check(!windows.CanJoin("viewer",60000),"delayed active-time message cannot auto-rejoin after expiry");
  Check(windows.CanJoin("viewer",61000)&&windows.CanJoin("viewer",62000),"new message after expiry can rejoin");
  Check(windows.CanJoin("different",2000),"viewers have independent lease windows");
  bool invalid=false;try{windows.CanJoin("viewer",0);}catch(ArgumentOutOfRangeException){invalid=true;}Check(invalid,"missing message time fails closed");
  string dir=Path.Combine(Path.GetTempPath(),"tikmng-viewer-leases-"+Guid.NewGuid().ToString("N"));
  try{
   Directory.CreateDirectory(dir);string file=Path.Combine(dir,"leases.txt");windows.Save(file);
   var reopened=new ViewerRabbitLeaseWindows();reopened.Load(file);
   Check(!reopened.CanJoin("viewer",60000)&&reopened.CanJoin("viewer",62000),"expired active-time message remains rejected after process reopen");
   reopened.Started("second",121000);reopened.Save(file);Check(File.Exists(file+".bak"),"atomic update retains previous lease history backup");
   File.WriteAllText(file,"corrupt");bool blocked=false;try{new ViewerRabbitLeaseWindows().Load(file);}catch(IOException){blocked=true;}Check(blocked,"corrupt lease history fails closed rather than permitting a late automatic rejoin");
  }finally{
   if(Path.GetDirectoryName(Path.GetFullPath(dir))!=Path.GetFullPath(Path.GetTempPath()).TrimEnd(Path.DirectorySeparatorChar))throw new Exception("Unexpected test cleanup path");
   Directory.Delete(dir,true);
  }
  Console.WriteLine("VIEWER_RABBIT_RULES checks="+checks+" failures=0");
 }
 const int NativeHandReference=30;
}
