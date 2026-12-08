using System;
namespace TikMnG.Market {
 public static class MarketCameraVisionTests {
  static int checks;
  static void Check(bool value,string label){checks++;if(!value)throw new Exception(label);}
  public static int Run(){
   checks=0;
   var state=new MarketCameraVisionModel();
   Check(!state.NightVision,"Fresh session uses normal vision");
   state.Observe(false,true);Check(!state.NightVision,"E outside RMB camera does nothing");
   state.Observe(true,true);Check(!state.NightVision,"Opening camera with E held does not toggle");
   state.Observe(true,false);state.Observe(true,true);Check(state.NightVision,"Fresh E in camera enables NV");
   for(int i=0;i<100;i++)state.Observe(true,true);
   Check(state.NightVision,"Held E toggles once");
   state.Observe(false,false);Check(state.NightVision,"RMB release retains session preference");
   state.Observe(false,true);state.Observe(true,true);Check(state.NightVision,"Outside E cannot disable retained preference");
   state.Observe(true,false);state.Observe(true,true);Check(!state.NightVision,"Next in-camera edge returns normal vision");
   state.Set(true);Check(state.NightVision,"QA preference can be enabled without synthetic input");
   state.Reset();Check(!state.NightVision,"Round reset clears NV");
   state.Observe(true,true);Check(!state.NightVision,"Held E cannot undo round reset");
   state.Observe(true,false);state.Observe(true,true);Check(state.NightVision,"Released E works after reset");
   state.Observe(false,true);state.Observe(true,true);Check(state.NightVision,"Menu/catch/focus blocked hold does not retrigger");
   state.Set(false);Check(!state.NightVision,"QA disable clears preference");
   return checks;
  }
  static void Main(){Console.WriteLine("Camera vision: "+Run()+" pure checks passed; native rendering requires integrated QA.");}
 }
}
