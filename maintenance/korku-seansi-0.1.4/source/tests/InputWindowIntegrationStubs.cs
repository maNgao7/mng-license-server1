// Compile-contract stubs only. No game object is created and nothing is patched.
// Main owns these implementations; compile only the changed input/window/hearing
// slice against the actual private preview's Unity/Fusion/Photon/Harmony APIs.
using UnityEngine;
using LastCall.Player;
using LastCall.Shift;
namespace TikMnG.Market {
 internal sealed class MarketPlugin {
  internal static MarketPlugin Instance {get{return null;}}
  internal static bool PanelOpen {get{return false;}}
  internal MarketMicrophoneSettings MicrophoneSettings {get{return null;}}
  internal MarketPlayerHealth Health {get{return null;}}
  internal MarketSurvival Survival {get{return null;}}
  internal static PlayerMotor LocalPlayer(){return null;}
  internal static ShiftDirector Director(){return null;}
 }
 internal sealed class MarketPlayerHealth {internal bool Catching {get{return false;}}}
 internal sealed class MarketSurvival {internal bool DeathActive {get{return false;}}}
 internal sealed class MarketMonsterDirector {
  internal static MarketMonsterDirector Instance {get{return null;}}
  internal int HearActionSound(Vector3 position,GameObject source,float loudness){return 0;}
 }
}
