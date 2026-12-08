using System;
using System.IO;
using System.Reflection;
using System.Runtime.InteropServices;
using TikMnG.Carrot;

// Offline transport only: production layout selection and native-array writes.
// Actual Steam opening, planting and harvesting remain Main's native QA.
internal static class SteamCropCompatibilityRegression {
 static int checks;
 const BindingFlags Private=BindingFlags.Static|BindingFlags.NonPublic;
 static void Check(bool ok,string label){checks++;if(!ok)throw new Exception(label);}
#if WORLD_COMPAT
 static object Get(string name){return typeof(WorldSetup).GetField(name,Private).GetValue(null);}
 static void Layout(int queryArity,string regrow,int health,int ice){
  WorldSetup.ConfigurePlotLayout(delegate(string name,int count){
   if((name=="QueryRadius"&&count==queryArity)||(name==regrow&&count==1))return (IntPtr)1;
   throw new MissingMethodException(name);
  });
  Check((int)Get("plotHealthOffset")==health,"Health offset for "+regrow);
  Check((int)Get("plotIceOffset")==ice,"Ice offset for "+regrow);
 }
 static void Run(string root){
  Layout(6,"RegrowAt",168,312);Layout(7,"RegrowAt",176,320);Layout(7,"RegrowOf",176,312);
  Directory.CreateDirectory(root);
  typeof(RoundRefillRegression).GetField("qaRoot",Private).SetValue(null,root);
  try{
   typeof(RoundRefillRegression).GetMethod("Setup",Private).Invoke(null,new object[]{"steam-27155743",false,true});
   Layout(7,"RegrowOf",176,312);
   var sentinel=new IntPtr(0x123456789abc);
   for(int id=0;id<RoundRefillRegression.Plots;id++){
    var plot=RoundRefillRegression.NativePlots[id];Marshal.WriteByte(plot,312,1);
    Marshal.WriteIntPtr(plot,320,sentinel);Marshal.WriteIntPtr(plot,304,sentinel);
    typeof(WorldSetup).GetMethod("WarmPlot",Private).Invoke(null,new object[]{id});
    Check(Marshal.ReadByte(plot,312)==0,"WarmPlot clears actual new Ice");
    Check(Marshal.ReadIntPtr(plot,320)==sentinel&&Marshal.ReadIntPtr(plot,304)==sentinel,"IceMask and Moving pointers preserved");
   }
   Check(WorldSetup.BeginRoundRefill(NativeRuntime.Current),"new layout enters real production refill");
   typeof(RoundRefillRegression).GetMethod("Drain",Private).Invoke(null,null);
   Check(WorldSetup.Ready&&WorldSetup.CompletedRefills==1,"new layout audited refill completes");
   Check(NativeRuntime.Count("get_GrownCount")==1000000,"new layout installs a real million");
   Check((bool)WorldSetup.LastRefillAudit.GetType().GetProperty("exactInitialMillion").GetValue(WorldSetup.LastRefillAudit,null),"HP, Health, Void, ice and native totals agree");
   foreach(var plot in RoundRefillRegression.NativePlots)Check(Marshal.ReadIntPtr(plot,320)==sentinel&&Marshal.ReadIntPtr(plot,304)==sentinel,"refill retains adjacent pointers");
  }finally{typeof(RoundRefillRegression).GetMethod("Reset",Private).Invoke(null,null);}
 }
#else
 static void Run(string root){
  var timer=Marshal.AllocHGlobal(44);var clear=typeof(GameControl).GetMethod("ClearRegrowTimer",Private);
  var cached=typeof(GameControl).GetField("hasPlotRegrowAt",Private);int calls=0;
  try{
   Marshal.Copy(new[]{17f,23f,31f},0,IntPtr.Add(timer,32),3);cached.SetValue(null,null);
   NativeRuntime.ReferenceReader=delegate(IntPtr plot,string name){calls++;Check(name=="RegrowAt","only legacy timer field read");return timer;};
   clear.Invoke(null,new object[]{(IntPtr)1,1});var values=new float[3];Marshal.Copy(IntPtr.Add(timer,32),values,0,3);
   Check(values[0]==17&&values[1]==0&&values[2]==31,"legacy reset writes exactly one float32 timer slot");
   calls=0;cached.SetValue(null,null);
   NativeRuntime.ReferenceReader=delegate(IntPtr plot,string name){calls++;throw new Exception("Field unavailable: RegrowAt");};
   for(int i=0;i<1000;i++)clear.Invoke(null,new object[]{(IntPtr)1,1});
   Check(calls==1,"removed timer field probed once, never per-carrot exceptions");
   calls=0;cached.SetValue(null,null);
   NativeRuntime.ReferenceReader=delegate(IntPtr plot,string name){calls++;throw new Exception("transport failure");};
   bool failed=false;try{clear.Invoke(null,new object[]{(IntPtr)1,1});}catch(TargetInvocationException e){failed=e.InnerException.Message=="transport failure";}
   Check(failed&&cached.GetValue(null)==null,"other native failures propagate without disabling old timer reset");
  }finally{NativeRuntime.ReferenceReader=null;Marshal.FreeHGlobal(timer);}
 }
#endif
 public static int Main(string[] args){try{Run(args[0]);Console.WriteLine("CARROT_STEAM_CROP_COMPAT checks={0} failures=0",checks);return 0;}catch(Exception e){Console.Error.WriteLine(e);return 1;}}
}
