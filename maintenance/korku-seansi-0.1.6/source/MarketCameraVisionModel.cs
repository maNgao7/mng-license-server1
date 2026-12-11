using System;
namespace TikMnG.Market {
 // Session-only preference. Consume blocked edges so opening a menu while E is
 // held cannot turn night vision on when the camera is opened again.
 internal sealed class MarketCameraVisionModel {
  internal bool NightVision {get;private set;}
  bool eHeld;
  internal void Observe(bool cameraActive,bool held){
   bool pressed=held&&!eHeld;eHeld=held;
   if(cameraActive&&pressed)NightVision=!NightVision;
  }
  internal void Set(bool value){NightVision=value;}
  internal void Reset(){NightVision=false;eHeld=true;}
 }
}
