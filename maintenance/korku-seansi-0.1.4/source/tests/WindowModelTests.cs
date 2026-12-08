using System;
using System.IO;
namespace TikMnG.Market {
 internal static class WindowModelTests {
  static int checks;
  static void Check(bool value,string message){checks++;if(!value)throw new Exception(message);}
  static void Main(string[] args){
   var state=new MarketWindowState(null);
   Check(state.Value.width==1280&&state.Value.height==800&&state.Value.mode=="windowed","Compact default");
   Check(!state.Dirty&&!state.Due(500),"Unchanged frames do not write");
   state.ObserveNormal(1100,700,false,false,false,10);
   Check(state.Dirty&&!state.Due(10.499)&&state.Due(10.5),"500ms debounce");
   state.ObserveNormal(1101,701,false,false,false,10.4);
   Check(!state.Due(10.89)&&state.Due(10.91),"Drag restarts debounce");
   state.Saved();state.ObserveNormal(1101,701,false,false,false,11);
   Check(!state.Dirty,"Same dimensions never dirty");
   state.ObserveNormal(0,0,true,false,false,12);
   state.ObserveNormal(1920,1080,false,true,false,13);
   state.ObserveNormal(1280,800,false,false,true,14);
   state.ObserveNormal(1,1,false,false,false,15);
   Check(!state.Dirty&&state.Value.width==1101&&state.Value.height==701,"Minimize/maximize/transition/invalid cannot overwrite normal size");
   for(int i=0;i<20;i++)state.ObserveNormal(1920,1040,false,true,false,16+i*.1);
   Check(state.Value.mode=="windowed"&&!state.Dirty&&state.Value.width==1101,"Sustained framed maximize never requests borderless or saves desktop size");
   state.ObserveNormal(1101,701,false,false,false,19);
   Check(state.Value.mode=="windowed"&&!state.Dirty,"Native restore retains frame and original normal dimensions");
   state.SetMode(true,20);state.ObserveNormal(3840,2160,false,false,false,21);
   Check(state.Value.mode=="borderless"&&state.Value.width==1101,"Fullscreen preserves normal size");
   state.SetMode(false,22);Check(state.Value.width==1101&&state.Value.height==701,"AltEnter round trip restores normal dimensions");
   state.Saved();state.SetMode(false,23);Check(!state.Dirty,"Same mode no save");
   Check(!new MarketWindowPreferences{mode="exclusive"}.Valid,"Exclusive mode rejected");
   Check(!new MarketWindowPreferences{schema=2}.Valid,"Unknown schema rejected");
   Check(!new MarketWindowPreferences{width=int.MaxValue}.Valid,"Unbounded dimensions rejected");
   var frames=new MarketFrameWindow();Check(frames.Read().samples==0,"Empty diagnostics");
   frames.Add(double.NaN);frames.Add(double.PositiveInfinity);frames.Add(-1);frames.Add(0);
   Check(frames.Read().samples==0,"Invalid durations ignored");
   for(int i=1;i<=100;i++)frames.Add(i/1000d);
   var summary=frames.Read();Check(summary.samples==100&&Math.Abs(summary.averageMs-50.5)<.000001&&Math.Abs(summary.p95Ms-95)<.000001&&Math.Abs(summary.maxMs-100)<.000001&&summary.spikes50ms==51,"Known average, nearest-rank p95, max and spikes");
   for(int i=0;i<300;i++)frames.Add(.01);
   summary=frames.Read();Check(summary.samples==300&&Math.Abs(summary.averageMs-10)<.000001&&summary.p95Ms==10&&summary.maxMs==10&&summary.spikes50ms==0,"Ring evicts all old spikes and stays bounded");
   for(int i=0;i<10000;i++)frames.Add(.02);
   Check(frames.Read().samples==300&&frames.Read().p95Ms==20,"Long run remains bounded");
   string root=Path.GetFullPath(args[0]);Directory.CreateDirectory(root);string path=Path.Combine(root,"window-v1.json");
   try{
    var store=new MarketWindowStore(root);var value=store.Load();Check(value.Valid&&value.width==1280&&store.Error==null,"Missing file fallback");
    store.Save(new MarketWindowPreferences{mode="borderless",width=1152,height=720});
    value=new MarketWindowStore(root).Load();Check(value.mode=="borderless"&&value.width==1152&&value.height==720,"Atomic first save round trip");
    store.Save(new MarketWindowPreferences{width=1000,height=600});value=store.Load();Check(value.width==1000&&value.mode=="windowed","Atomic replacement round trip");
    string old=File.ReadAllText(path);bool failed=false;
    try{store.Save(new MarketWindowPreferences{mode="exclusive"});}catch(InvalidDataException){failed=true;}
    Check(failed&&File.ReadAllText(path)==old,"Invalid save preserves prior good file");
    using(var locked=new FileStream(path,FileMode.Open,FileAccess.ReadWrite,FileShare.None)){
     failed=false;try{store.Save(new MarketWindowPreferences{width=900});}catch(IOException){failed=true;}
     Check(failed,"Locked destination reports write failure");
    }
    Check(File.ReadAllText(path)==old&&Directory.GetFiles(root,"*.tmp").Length==0,"Failed atomic replacement preserves previous file and cleans temp");
    foreach(string corrupt in new[]{"{","null","{}","{\"schema\":9,\"width\":1280,\"height\":800,\"mode\":\"windowed\"}","{\"schema\":1,\"width\":-1,\"height\":800,\"mode\":\"windowed\"}","{\"schema\":1,\"width\":1280,\"height\":800,\"mode\":\"exclusive\"}",new string('x',4097)}){
     File.WriteAllText(path,corrupt);store=new MarketWindowStore(root);value=store.Load();
     Check(value.Valid&&value.width==1280&&value.height==800&&value.mode=="windowed"&&store.Error!=null,"Corrupt file falls back safely");
     Check(File.ReadAllText(path)==corrupt,"Load preserves corruption evidence");
    }
    store.Save(new MarketWindowPreferences{width=960,height=540});Check(store.Error==null&&store.Load().width==960,"Explicit valid change recovers corrupt settings");
   }finally{foreach(var file in Directory.GetFiles(root))File.Delete(file);Directory.Delete(root);}
   Console.WriteLine("Window model/storage/frame ring: "+checks+" checks passed.");
  }
 }
}
