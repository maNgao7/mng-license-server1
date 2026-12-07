using System;
using System.Collections.Generic;
using HarmonyLib;
using UnityEngine;
using UnityEngine.InputSystem;
using LastCall.Core;
using LastCall.Player;

namespace TikMnG.Market {
 // Opt-in native QA only. Real InputAction -> patched native Update -> Yaw/Pitch.
 // Never sets GameSettings or PlayerPrefs. All temporary input/camera state is restored.
 internal static class ReverseMouseProbe {
  internal static void Run(MarketPlugin plugin){
   if(Environment.GetEnvironmentVariable("MARKET_QA")!="1")throw new InvalidOperationException("QA gerekli.");
   var player=MarketPlugin.LocalPlayer();var reader=player==null?null:player.GetComponent<PlayerInputReader>();
   if(reader==null||MarketPlugin.PanelOpen||GameMenuState.IsOpen)throw new InvalidOperationException("Canlı turda B/ESC kapalı olmalı.");
   if(ReverseMouseInput.PatchSites!=1)throw new InvalidOperationException("Native look yaması yüklenmedi.");
   var look=AccessTools.Field(typeof(PlayerInputReader),"look");var pad=AccessTools.Field(typeof(PlayerInputReader),"padLook");
   var yaw=AccessTools.Property(typeof(PlayerInputReader),"Yaw");var pitch=AccessTools.Property(typeof(PlayerInputReader),"Pitch");
   var update=AccessTools.Method(typeof(PlayerInputReader),"Update");
   var balance=AccessTools.Field(typeof(PlayerInputReader),"balance").GetValue(reader);
   float nativeScale=(float)AccessTools.Property(balance.GetType(),"LookSensitivity").GetValue(balance,null);
   float limit=(float)AccessTools.Property(balance.GetType(),"PitchLimit").GetValue(balance,null);
   var savedLook=look.GetValue(reader);var savedPad=pad.GetValue(reader);
   var move=AccessTools.Field(typeof(PlayerInputReader),"move").GetValue(reader) as InputAction;
   var moveBefore=move.ReadValue<Vector2>();
   float savedYaw=reader.Yaw,savedPitch=reader.Pitch,sensitivity=GameSettings.Sensitivity;
   bool invert=GameSettings.InvertY,visible=Cursor.visible;var cursor=Cursor.lockState;
   var originalEffect=plugin.ReverseMouse;Mouse device=null;InputAction action=null;
   var results=new List<object>();var testEffect=new ReverseMouseInput();
   try{
    plugin.ReverseMouse=testEffect;
    device=InputSystem.AddDevice<Mouse>("TikMnGReverseQA");
    action=new InputAction("TikMnGReverseQA",InputActionType.Value,device.delta.path);action.Enable();
    look.SetValue(reader,action);pad.SetValue(reader,null);
    Cursor.lockState=CursorLockMode.Locked;Cursor.visible=false;
    foreach(bool active in new[]{false,true,false}){
     if(active)testEffect.Effect.Extend("native-probe",30,Time.realtimeSinceStartupAsDouble);else testEffect.ResetRound();
     foreach(var raw in new[]{new Vector2(12,7),new Vector2(-9,-5)}){
      yaw.SetValue(reader,180f,null);pitch.SetValue(reader,0f,null);
      InputSystem.QueueDeltaStateEvent(device.delta,raw);InputSystem.Update();
      var actualRaw=action.ReadValue<Vector2>();
      if((actualRaw-raw).sqrMagnitude>.001f)throw new InvalidOperationException("QA sanal fare örneği okunamadı.");
      int samples=testEffect.Samples;update.Invoke(reader,null);
      float sign=active?-1:1,expectedYaw=raw.x*nativeScale*sensitivity*sign;
      float expectedPitch=Mathf.Clamp(raw.y*nativeScale*sensitivity*sign*(invert?1:-1),-limit,limit);
      float actualYaw=Mathf.DeltaAngle(180,reader.Yaw),actualPitch=reader.Pitch;
      if(testEffect.Samples!=samples+1||Mathf.Abs(actualYaw-expectedYaw)>.002f||Mathf.Abs(actualPitch-expectedPitch)>.002f)
       throw new InvalidOperationException("Native iki eksen bakış sonucu yanlış (active="+active+"): "+actualYaw+", "+actualPitch);
      results.Add(new{active=active,raw=new[]{raw.x,raw.y},yaw=actualYaw,pitch=actualPitch,expectedYaw=expectedYaw,expectedPitch=expectedPitch});
     }
    }
    // Native pause and B both prevent look; no UI cursor delta is transformed.
    testEffect.Effect.Extend("native-probe-menu",30,Time.realtimeSinceStartupAsDouble);
    var menu=AccessTools.Field(typeof(MarketPlugin),"menu").GetValue(plugin) as MarketMenu;
    var pauses=UnityEngine.Object.FindObjectsByType<LastCall.UI.PauseMenu>();
    if(pauses.Length==0)throw new InvalidOperationException("Native pause menüsü bulunamadı.");
    foreach(bool nativePause in new[]{false,true}){
     try{
      if(nativePause)AccessTools.Method(typeof(LastCall.UI.PauseMenu),"SetOpen").Invoke(pauses[0],new object[]{true});else menu.SetOpen(true);
      float beforeYaw=reader.Yaw,beforePitch=reader.Pitch;int samples=testEffect.Samples;
      InputSystem.QueueDeltaStateEvent(device.delta,new Vector2(20,20));InputSystem.Update();update.Invoke(reader,null);
      if(reader.Yaw!=beforeYaw||reader.Pitch!=beforePitch||testEffect.Samples!=samples)throw new InvalidOperationException("Menü açıkken bakış değişti.");
     }finally{if(nativePause)AccessTools.Method(typeof(LastCall.UI.PauseMenu),"SetOpen").Invoke(pauses[0],new object[]{false});else menu.SetOpen(false);}
    }
    if(move.ReadValue<Vector2>()!=moveBefore||AccessTools.Field(typeof(PlayerInputReader),"move").GetValue(reader)!=move)throw new InvalidOperationException("Hareket girişi değişti.");
    if(GameSettings.Sensitivity!=sensitivity||GameSettings.InvertY!=invert)throw new InvalidOperationException("Fare tercihleri değişti.");
    MarketPlugin.WriteJson(System.IO.Path.Combine(plugin.Controls,"reverse-mouse-probe.json"),new{schema=1,at=DateTime.UtcNow.ToString("o"),kind="native-PlayerInputReader.Update",physicalMouseTested=false,settingsUnchanged=true,movementUnchanged=true,bAndEscBlocked=true,sensitivity=sensitivity,invertY=invert,results=results});
   }finally{
    look.SetValue(reader,savedLook);pad.SetValue(reader,savedPad);
    yaw.SetValue(reader,savedYaw,null);pitch.SetValue(reader,savedPitch,null);
    plugin.ReverseMouse=originalEffect;Cursor.lockState=cursor;Cursor.visible=visible;
    if(action!=null)action.Dispose();if(device!=null)InputSystem.RemoveDevice(device);
   }
  }
 }
}
