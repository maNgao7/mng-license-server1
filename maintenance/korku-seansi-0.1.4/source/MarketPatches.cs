using System;
using System.Reflection;
using System.Linq;
using System.Collections.Generic;
using HarmonyLib;
using Fusion;
using UnityEngine;
using UnityEngine.UI;
using LastCall.Player;
using LastCall.Shift;
using LastCall.Core;
using LastCall.UI;
namespace TikMnG.Market {
 internal static class MarketPatches {
  [HarmonyPatch(typeof(LastCall.Store.LocalizedSign),"Refresh"),HarmonyPostfix]
  static void BrandAisleSign(LastCall.Store.LocalizedSign __instance){MarketStoreBranding.Apply(__instance);}
  static readonly PropertyInfo phaseTimer=AccessTools.Property(typeof(ShiftDirector),"PhaseTimer");
  internal static int StaminaSteps,TaskListsCleared,HudGraphicsHidden,SilentStrideQueries,RearWhistlesSuppressed;
  static readonly HashSet<Graphic> menuGraphics=new HashSet<Graphic>();
  static readonly HashSet<Graphic> hiddenByMod=new HashSet<Graphic>();
  static float nextMenuScan;
  internal static int EscapeConsumedFrame=-1;
  static readonly FieldInfo pauseRoot=AccessTools.Field(typeof(PauseMenu),"menuRoot");
  static readonly FieldInfo pauseSettings=AccessTools.Field(typeof(PauseMenu),"settingsPanel");
  static readonly FieldInfo noiseSegments=AccessTools.Field(typeof(PlayerHud),"noiseSegments");
  static readonly FieldInfo noiseLabel=AccessTools.Field(typeof(PlayerHud),"noiseLabel");
  static MethodInfo qaSetInput;
  [HarmonyPatch(typeof(StaminaRules),"Step"),HarmonyPrefix]
  static bool FullStamina(StaminaSettings settings,ref StaminaState __result){
   __result=new StaminaState(settings.Max,false,0);StaminaSteps++;return false;
  }
  [HarmonyPatch(typeof(StaminaRules),"CanSprint"),HarmonyPrefix]
  static bool CanSprint(ref bool __result){__result=true;return false;}
  [HarmonyPatch(typeof(PlayerMotor),"NoiseFor"),HarmonyPrefix]
  static bool SilentMovement(ref float __result){
   // Keep real movement and audible footstep cues. Only AI stride loudness
   // is zero; microphone and actual actions use their own native noise paths.
   __result=0;SilentStrideQueries++;return false;
  }
  [HarmonyPatch(typeof(PlayerMotor),"Move"),HarmonyPrefix]
  static bool JumpBeforeMove(PlayerMotor __instance){var plugin=MarketPlugin.Instance;if(MarketPlugin.EntranceActive||plugin!=null&&plugin.Health!=null&&plugin.Health.Blocks(__instance)){if(plugin!=null&&plugin.Jump!=null)plugin.Jump.ResetRound();return false;}if(plugin!=null&&plugin.Jump!=null)plugin.Jump.BeforeMove(__instance);return true;}
  [HarmonyPatch(typeof(PlayerMotor),"Move"),HarmonyPostfix]
  static void JumpAfterMove(PlayerMotor __instance){var plugin=MarketPlugin.Instance;if(plugin!=null&&plugin.Jump!=null)plugin.Jump.AfterMove(__instance);}
  [HarmonyPatch(typeof(PlayerMotor),"Move"),HarmonyFinalizer]
  static void LeaveJumpContext(){var plugin=MarketPlugin.Instance;if(plugin!=null&&plugin.Jump!=null)plugin.Jump.EndMove();}
  [HarmonyPatch(typeof(RiseRules),"Clamp"),HarmonyPrefix]
  static void IntentionalJumpRise(ref float maxRise){var plugin=MarketPlugin.Instance;if(plugin!=null&&plugin.Jump!=null&&plugin.Jump.AdjustingMove&&plugin.Jump.InFlight)maxRise=Mathf.Max(maxRise,MarketJump.Impulse+1);}
  [HarmonyPatch(typeof(ShiftDirector),"FixedUpdateNetwork"),HarmonyPrefix]
  static void FreezeShift(ShiftDirector __instance){
   if(!ShiftDirector.Ready(__instance)||!__instance.HasStateAuthority)return;
   if(__instance.Phase==MatchPhase.Lobby){phaseTimer.SetValue(__instance,TickTimer.CreateFromSeconds(__instance.Runner,120),null);return;}
   if(__instance.Phase!=MatchPhase.ShiftActive)return;
   // Keep the original duration at its start, not simulation time. Monsters,
   // movement, hearing and loss-of-target clocks continue normally.
   phaseTimer.SetValue(__instance,TickTimer.CreateFromSeconds(__instance.Runner,Mathf.Max(1,__instance.CurrentShift.DurationSeconds)),null);
  }
  [HarmonyPatch(typeof(ShiftDirector),"UpdateClockOut"),HarmonyPrefix]
  static bool NoClockOut(ref bool __result){__result=false;return false;}
  [HarmonyPatch(typeof(ShiftDirector),"EndShift"),HarmonyPrefix]
  static bool NoShoppingTimeout(){return false;}
  [HarmonyPatch(typeof(ShiftDirector),"SpawnCarts"),HarmonyPrefix]
  static bool NoShoppingCarts(){return false;}
  [HarmonyPatch(typeof(PlayerHealth),"Kill"),HarmonyPrefix]
  static bool ThreeCatches(PlayerHealth __instance,NetworkObject catcher){var plugin=MarketPlugin.Instance;return !MarketPlugin.EntranceActive&&(plugin==null||plugin.Health==null||plugin.Health.AllowNativeKill(__instance,catcher));}
  [HarmonyPatch(typeof(PlayerHealth),"KillShot"),HarmonyPrefix]
  static bool ThreeShotCatches(PlayerHealth __instance){return ThreeCatches(__instance,null);}
  [HarmonyPatch(typeof(PlayerView),"Render"),HarmonyPostfix]
  static void NativeCatchFrame(PlayerView __instance){var plugin=MarketPlugin.Instance;if(plugin!=null&&plugin.Health!=null)plugin.Health.NoteNativeFrame(__instance);MarketCameraZoom.AfterRender(__instance);MarketRearView.AfterRender(__instance);}
  [HarmonyPatch(typeof(PlayerView),"Render"),HarmonyPrefix]
  static void RestoreForwardBeforeNativeRender(PlayerView __instance){MarketRearView.BeforeRender(__instance);}
  [HarmonyPatch(typeof(PlayerInteractor),"TryWhistle"),HarmonyPrefix]
  static bool RearViewReservesQ(PlayerInteractor __instance){if(MarketPlugin.Instance==null||__instance==null||!__instance.HasInputAuthority)return true;RearWhistlesSuppressed++;return false;}
  [HarmonyPatch(typeof(PlayerInteractor),"Interact"),HarmonyPrefix]
  static bool CameraReservesE(PlayerInteractor __instance){return MarketPlugin.Instance==null||__instance==null||!__instance.HasInputAuthority||!MarketCameraZoom.Active;}
  [HarmonyPatch(typeof(LastCall.Audio.SoundCue),"get_Volume"),HarmonyPostfix]
  static void LouderGameEffects(LastCall.Audio.SoundCue __instance,ref float __result){__result=MarketFootstepAudio.Volume(__instance.Id,__result);}
  [HarmonyPatch(typeof(GameSettings),"get_PushToTalk"),HarmonyPrefix]
  static bool ModMicrophoneMode(ref bool __result){var plugin=MarketPlugin.Instance;if(plugin==null||plugin.MicrophoneSettings==null)return true;__result=plugin.MicrophoneSettings.PushToTalk;return false;}
  [HarmonyPatch(typeof(GameSettings),"set_PushToTalk"),HarmonyPrefix]
  static bool SaveModMicrophoneMode(bool value){var plugin=MarketPlugin.Instance;if(plugin==null||plugin.MicrophoneSettings==null)return true;plugin.MicrophoneSettings.SetPushToTalk(value);return false;}
  [HarmonyPatch(typeof(ShiftDirector),"get_ShowsDemoThanks"),HarmonyPrefix]
  static bool NoStoryDemoThanks(ref bool __result){__result=false;return false;}
  [HarmonyPatch(typeof(LastCall.Store.MarketDoor),"SetState"),HarmonyPrefix]
  static void SurvivalExitState(LastCall.Store.MarketDoor __instance,ref byte state){
   var plugin=MarketPlugin.Instance;if(plugin!=null&&plugin.Survival!=null)state=plugin.Survival.DoorState(__instance,state);
  }
  [HarmonyPatch(typeof(ShiftDirector),"BeginShift"),HarmonyPostfix]
  static void RemoveShoppingGoal(ShiftDirector __instance){
   AccessTools.Property(typeof(ShiftDirector),"ListCount").SetValue(__instance,0,null);
   AccessTools.Property(typeof(ShiftDirector),"ListValue").SetValue(__instance,0,null);
   TaskListsCleared++;
  }
  [HarmonyPatch(typeof(PlayerHud),"Update"),HarmonyPostfix]
  static void HidePlayerHud(PlayerHud __instance){
   HideGraphics(__instance);
   var label=noiseLabel.GetValue(__instance) as Text;
   if(label!=null){
    label.text="YARATIKLAR SESE GELİR";
    label.alignment=TextAnchor.MiddleCenter;
    // The stock HUD refreshes its text formatting after our one-time reparent.
    // Reassert alignment so the caption shares the meter/health centre line.
    label.alignByGeometry=false;
   }
  }
  [HarmonyPatch(typeof(GameMenuState),"get_IsOpen"),HarmonyPostfix]
  static void OwnMenu(ref bool __result){var plugin=MarketPlugin.Instance;__result=__result||MarketPlugin.EntranceActive||MarketPlugin.CampaignFinished||MarketPlugin.PanelOpen||(plugin!=null&&((plugin.Health!=null&&plugin.Health.Catching)||(plugin.Survival!=null&&plugin.Survival.DeathActive)));}
  [HarmonyPatch(typeof(PlayerInputReader),"Update"),HarmonyPrefix]
  static bool MenuInput(){var plugin=MarketPlugin.Instance;return !MarketPlugin.EntranceActive&&!MarketPlugin.CampaignFinished&&!MarketPlugin.PanelOpen&&(plugin==null||plugin.Health==null||!plugin.Health.Catching);}
  [HarmonyPatch(typeof(PlayerInputReader),"Update"),HarmonyTranspiler]
  static IEnumerable<CodeInstruction> ReverseMouseLook(IEnumerable<CodeInstruction> instructions){return ReverseMouseInput.Patch(instructions);}
  [HarmonyPatch(typeof(PlayerInputReader),"OnInput"),HarmonyPostfix]
  static void QaWalkInput(NetworkInput input){
   var plugin=MarketPlugin.Instance;
   if(plugin!=null&&plugin.QaWalking&&Environment.GetEnvironmentVariable("MARKET_QA")=="1"){
    // Fusion's modern 'in T' signature is not directly expressible by the
    // pinned C#5 compiler. Reflection is confined to this opt-in QA input seam.
    if(qaSetInput==null)qaSetInput=typeof(NetworkInput).GetMethods(BindingFlags.Public|BindingFlags.Instance).Single(x=>x.Name=="Set"&&x.IsGenericMethodDefinition&&x.GetParameters().Length==1).MakeGenericMethod(typeof(PlayerInputData));
    var data=new PlayerInputData{Move=Vector2.up,Yaw=plugin.QaWalkYaw,Pitch=0};
    if(plugin.QaSprinting)data.Buttons.Set((int)PlayerButton.Sprint,true);
    qaSetInput.Invoke(input,new object[]{data});
   }
  }
  [HarmonyPatch(typeof(PauseMenu),"Update"),HarmonyPrefix]
  static bool NativePauseInput(){return (MarketPlugin.EntranceSettings||MenuInput())&&EscapeConsumedFrame!=Time.frameCount;}
  [HarmonyPatch(typeof(PauseMenu),"SetOpen"),HarmonyPostfix]
  static void RestorePauseGraphics(){RefreshMenuGraphics(true);}
  [HarmonyPatch(typeof(PauseMenu),"ShowSettings"),HarmonyPostfix]
  static void RestoreSettingsGraphics(){RefreshMenuGraphics(true);}
  static void Protect(Component root){
   if(root==null)return;
   foreach(var graphic in root.GetComponentsInChildren<Graphic>(true)){
    menuGraphics.Add(graphic);
    // Restore only graphics this mod hid, never native intentionally hidden UI.
    if(hiddenByMod.Remove(graphic))graphic.enabled=true;
   }
  }
  static void ProtectGraphic(Graphic graphic){if(graphic==null)return;menuGraphics.Add(graphic);if(hiddenByMod.Remove(graphic))graphic.enabled=true;}
  internal static int VisibleNoiseGraphics(){
   int total=0;foreach(var hud in UnityEngine.Object.FindObjectsByType<PlayerHud>()){
    var label=noiseLabel.GetValue(hud) as Graphic;if(label!=null&&label.enabled&&label.gameObject.activeInHierarchy)total++;
    var segments=noiseSegments.GetValue(hud) as Image[];if(segments!=null)total+=segments.Count(x=>x!=null&&x.enabled&&x.gameObject.activeInHierarchy);
   }return total;
  }
  static void RefreshMenuGraphics(bool force){
   if(!force&&Time.unscaledTime<nextMenuScan)return;
   nextMenuScan=Time.unscaledTime+.5f;menuGraphics.Clear();hiddenByMod.RemoveWhere(x=>x==null);
   foreach(var pause in UnityEngine.Object.FindObjectsByType<PauseMenu>(FindObjectsInactive.Include)){
    var root=pauseRoot.GetValue(pause) as GameObject;if(root!=null)Protect(root.transform);
    Protect(pauseSettings.GetValue(pause) as Component);
   }
   foreach(var settings in UnityEngine.Object.FindObjectsByType<SettingsPanel>(FindObjectsInactive.Include))Protect(settings);
   // Keep the native voice/footstep noise meter connected to real game audio.
   // Only these fields are protected; shopping tasks and inventory stay hidden.
   foreach(var hud in UnityEngine.Object.FindObjectsByType<PlayerHud>(FindObjectsInactive.Include)){
    ProtectGraphic(noiseLabel.GetValue(hud) as Graphic);
    var segments=noiseSegments.GetValue(hud) as Image[];if(segments!=null)foreach(var segment in segments)ProtectGraphic(segment);
   }
  }
  internal static void HideGraphics(Component component){
   RefreshMenuGraphics(false);
   foreach(var graphic in component.GetComponentsInChildren<Graphic>(true))if(graphic.enabled&&!menuGraphics.Contains(graphic)){hiddenByMod.Add(graphic);graphic.enabled=false;HudGraphicsHidden++;}
  }
 }
}
