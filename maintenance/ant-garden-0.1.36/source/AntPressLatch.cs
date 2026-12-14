namespace TikMnG.Ant {
 // Win32, InputSystem and IMGUI can report the same physical press.
 // Explicit release is the only operation that re-arms it.
 public sealed class AntPressLatch {
  bool held;
  public bool IsHeld {get{return held;}}
  public bool Step(bool down){if(!down){held=false;return false;}if(held)return false;held=true;return true;}
 }
}
