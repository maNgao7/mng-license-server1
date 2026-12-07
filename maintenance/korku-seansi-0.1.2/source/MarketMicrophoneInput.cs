#if !MARKET_MICROPHONE_MODEL
using System;
using System.Runtime.InteropServices;
using UnityEngine;
using UnityEngine.InputSystem;
using LastCall.Core;
using LastCall.Player;
using LastCall.Shift;
#endif
namespace TikMnG.Market {
 // Consume even blocked edges: menu/focus/catch changes cannot replay a V press.
 internal sealed class MarketMicrophoneToggle {
  readonly TimerKeyLatch key=new TimerKeyLatch();
  internal bool Press(bool inputPressed,bool nativePressed,bool down,bool allowed,double now){
   return key.Press(inputPressed,nativePressed,down,now)&&allowed;
  }
 }
#if !MARKET_MICROPHONE_MODEL
 public static class MarketMicrophoneInput {
  static readonly MarketMicrophoneToggle toggle=new MarketMicrophoneToggle();
  static readonly uint processId=(uint)System.Diagnostics.Process.GetCurrentProcess().Id;
  static int lastFrame=-1;
  public static int ToggleCount {get;private set;}
  public static bool IsOpen {get{var owner=MarketPlugin.Instance;return owner!=null&&owner.MicrophoneSettings!=null&&owner.MicrophoneSettings.IsOpen;}}
  public static bool CaptureEnabled {get{return IsOpen&&!MarketPresentationAudio.SuppressMicrophone;}}
  [DllImport("user32.dll")]static extern short GetAsyncKeyState(int key);
  [DllImport("user32.dll")]static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")]static extern uint GetWindowThreadProcessId(IntPtr window,out uint process);
  // Safe for main to call each Update. Hearing also calls it; frame guard makes
  // both callers one input owner. No game, LIVE or audio playback is created.
  public static void Tick(){
   if(lastFrame==Time.frameCount)return;lastFrame=Time.frameCount;
   var keyboard=Keyboard.current;short native=GetAsyncKeyState(0x56);
   uint foreground;GetWindowThreadProcessId(GetForegroundWindow(),out foreground);
   var owner=MarketPlugin.Instance;var player=MarketPlugin.LocalPlayer();var director=MarketPlugin.Director();
   var health=player==null?null:player.GetComponent<PlayerHealth>();
   bool allowed=owner!=null&&owner.MicrophoneSettings!=null&&Application.isFocused&&foreground==processId&&
    !MarketPlugin.PanelOpen&&!GameMenuState.IsOpen&&!GameMenuState.BreakMenu&&
    director!=null&&director.Phase==MatchPhase.ShiftActive&&health!=null&&!health.IsDead&&!health.Escaped&&!player.IsStunned&&
    (owner.Health==null||!owner.Health.Catching)&&(owner.Survival==null||!owner.Survival.DeathActive);
   if(!toggle.Press(keyboard!=null&&keyboard.vKey.wasPressedThisFrame,(native&1)!=0,
    (native&0x8000)!=0||(keyboard!=null&&keyboard.vKey.isPressed),allowed,Time.realtimeSinceStartupAsDouble))return;
   try{owner.MicrophoneSettings.SetOpen(!owner.MicrophoneSettings.IsOpen);}
   catch(Exception e){Debug.LogWarning("TikMnG mikrofon tercihi kaydedilemedi: "+e.GetBaseException().Message);}
   ToggleCount++;
   var voice=player.GetComponent<PlayerVoice>();
   if(!CaptureEnabled&&voice!=null)MarketVoiceHearing.Silence(voice);
  }
 }
#endif
}
