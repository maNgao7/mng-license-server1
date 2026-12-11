using System;
using System.Collections.Generic;
using System.Reflection;
using System.Reflection.Emit;
using HarmonyLib;
using UnityEngine;
using UnityEngine.InputSystem;
using LastCall.Core;
using LastCall.Player;

namespace TikMnG.Market {
 internal sealed class ReverseMouseInput {
  internal readonly ReverseMouseEffect Effect=new ReverseMouseEffect();
  internal static int PatchSites;
  internal int Samples,ReversedSamples;
  internal Vector2 LastRaw,LastOutput;
  internal double Remaining {get{return Effect.Remaining(Time.realtimeSinceStartupAsDouble);}}
  internal void ResetRound(){Effect.Reset();}
  internal object Diagnostics {get{return new{active=Remaining>0,remainingSeconds=Remaining,count=Effect.Count,resets=Effect.Resets,patchSites=PatchSites,samples=Samples,reversedSamples=ReversedSamples,raw=new[]{LastRaw.x,LastRaw.y},output=new[]{LastOutput.x,LastOutput.y},sensitivity=GameSettings.Sensitivity,invertY=GameSettings.InvertY};}}
  internal static Vector2 Filter(Vector2 mouse,PlayerInputReader reader){
   var plugin=MarketPlugin.Instance;
   if(plugin==null||plugin.ReverseMouse==null)return mouse;
   var effect=plugin.ReverseMouse;
   bool reverse=reader!=null&&reader.Object!=null&&reader.Object.IsValid&&reader.HasInputAuthority&&Cursor.lockState==CursorLockMode.Locked&&!GameMenuState.IsOpen&&effect.Remaining>0;
   var output=reverse?-mouse:mouse;
   effect.Samples++;if(reverse)effect.ReversedSamples++;
   effect.LastRaw=mouse;effect.LastOutput=output;
   return output;
  }
  // Exact private-build seam: Update reads only `look` (<Mouse>/delta),
  // then applies native sensitivity, PadLook, InvertY and pitch clamp.
  // Insert before that math; do not rewrite absolute yaw/pitch or pad/move input.
  internal static IEnumerable<CodeInstruction> Patch(IEnumerable<CodeInstruction> instructions){
   var code=new List<CodeInstruction>(instructions);
   var look=AccessTools.Field(typeof(PlayerInputReader),"look");int sites=0;
   for(int i=0;i<code.Count-1;i++){
    if(code[i].opcode!=OpCodes.Ldfld||!Equals(code[i].operand,look))continue;
    var read=code[i+1].operand as MethodInfo;
    if(read==null||read.DeclaringType!=typeof(InputAction)||read.Name!="ReadValue"||!read.IsGenericMethod||read.GetGenericArguments()[0]!=typeof(Vector2))continue;
    code.InsertRange(i+2,new[]{new CodeInstruction(OpCodes.Ldarg_0),new CodeInstruction(OpCodes.Call,AccessTools.Method(typeof(ReverseMouseInput),"Filter"))});sites++;i+=3;
   }
   if(sites!=1)throw new InvalidOperationException("Native fare bakış API'si değişmiş; beklenen tek Look.ReadValue<Vector2> bulunamadı: "+sites);
   PatchSites=sites;return code;
  }
 }
}
