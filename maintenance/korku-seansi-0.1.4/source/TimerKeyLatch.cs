using System;

namespace TikMnG.Market {
 // Call every frame, including while focus/menu/catch guards block toggling;
 // apply those guards to the returned edge. Signals are never queued/replayed.
 internal sealed class TimerKeyLatch {
  const double RefractorySeconds = .2;
  bool wasNativeDown, wasPulse;
  double lastPress = double.NegativeInfinity;

  internal bool Press(bool inputPressed, bool nativePressed, bool nativeDown, double now) {
   if (double.IsNaN(now) || double.IsInfinity(now)) throw new ArgumentOutOfRangeException("now");
   bool pulse = inputPressed || nativePressed;
   bool nativeEdge = nativeDown && !wasNativeDown;
   // A late Input System/Win32 low-bit pulse during a hold or its release
   // frame belongs to the existing physical press, even after 200 ms.
   bool pulseEdge = pulse && !wasPulse && !wasNativeDown;
   wasNativeDown = nativeDown;
   wasPulse = pulse;
   if (!(nativeEdge || pulseEdge) || now - lastPress < RefractorySeconds) return false;
   lastPress = now;
   return true;
  }
 }
}
