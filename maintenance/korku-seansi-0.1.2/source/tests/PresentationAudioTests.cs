using System;
namespace UnityEngine {public static class Time {public static double realtimeSinceStartupAsDouble;}}
namespace TikMnG.Market {
 static class PresentationAudioTests {
  static int checks;
  static void Check(bool value,string message){if(!value)throw new Exception(message);checks++;}
  static int Main(){
   Check(!MarketPresentationAudio.SuppressMicrophone,"normal microphone starts unblocked");
   var one=MarketPresentationAudio.Begin();Check(MarketPresentationAudio.SuppressMicrophone,"scare gates mic");
   var two=MarketPresentationAudio.Begin();one.Dispose();UnityEngine.Time.realtimeSinceStartupAsDouble=10;
   Check(MarketPresentationAudio.SuppressMicrophone,"narration retains its independent lease");
   one.Dispose();Check(MarketPresentationAudio.SuppressMicrophone,"double dispose cannot release another voice");
   two.Dispose();UnityEngine.Time.realtimeSinceStartupAsDouble=10.249;
   Check(MarketPresentationAudio.SuppressMicrophone,"short echo tail remains gated");
   UnityEngine.Time.realtimeSinceStartupAsDouble=10.25;
   Check(!MarketPresentationAudio.SuppressMicrophone,"real microphone resumes after echo tail");
   using(MarketPresentationAudio.Begin()){Check(MarketPresentationAudio.SuppressMicrophone,"another genuine presentation gates again");}
   UnityEngine.Time.realtimeSinceStartupAsDouble=11;
   Check(!MarketPresentationAudio.SuppressMicrophone,"teardown releases mic");
   Console.WriteLine("Presentation audio leases and echo guard passed: "+checks);return 0;
  }
 }
}
