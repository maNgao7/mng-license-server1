using System;
using N=TikMnG.Ant.NativeRuntime;
using A=TikMnG.Ant.NativeRuntime.Arg;
namespace TikMnG.Ant {
 public static class AntLocalization {
  static bool applied;
  public static void Apply(){
   if(applied)return;
   var type=N.Class("Assembly-CSharp.dll","SfANT.Gameplay.Localization","Localizer");
   foreach(string code in new[]{"tr","tr-TR","turkish"})if(N.Int(N.Static(type,"IndexOf",A.String(code)))>=0){
    N.Static(type,"SetLanguage",A.String(code));N.Static(type,"Refresh");applied=true;N.Log("Native language="+N.ReadText(N.Static(type,"get_Language")));return;
   }
   N.Log("Native Turkish locale unavailable; translation fallback needed");applied=true;
  }
 }
}
