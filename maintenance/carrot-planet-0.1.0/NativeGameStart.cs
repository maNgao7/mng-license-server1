using System;
using N=TikMnG.Carrot.NativeRuntime;
using A=TikMnG.Carrot.NativeRuntime.Arg;

namespace TikMnG.Carrot {
 public static class NativeGameStart {
  public static void Open(bool fresh){
   if(!Doorstop.Entrypoint.SaveIsolationReady)throw new InvalidOperationException("Özel oyun kaydı henüz hazır değil.");
   var player=N.Static(N.Class("CarrotPlanet.dll","CarrotPlanet.Net","NetPlayer"),"get_Local");
   var world=N.Static(N.Class("CarrotPlanet.dll","CarrotPlanet.Net","NetWorld"),"get_Instance");
   if(player!=IntPtr.Zero||world!=IntPtr.Zero)throw new InvalidOperationException("Yeni başlangıç için önce ana menüye dönün.");
   if(GameCheckpoint.PendingClose)GameCheckpoint.Tick();
   if(GameCheckpoint.PendingClose)throw new InvalidOperationException("Önceki gezegenin kaydı tamamlanıyor; lütfen bekleyin.");
   var save=N.Class("CarrotPlanet.dll","CarrotPlanet.Net","SaveSystem");
   if(N.Bool(N.Static(save,"get_Busy")))throw new InvalidOperationException("Oyun kaydı tamamlanıyor; lütfen yeniden deneyin.");
   // Clear the native loaded SaveData as well as its remembered slot. Forget
   // flushes an outstanding task; it does not reset subscriptions or user data.
   N.Static(save,"Forget");
   if(fresh){
    string root=N.ReadText(N.Static(save,"get_Root"));
    string folder=N.ReadText(N.Static(save,"SlotFolder",A.I(0)));
    string archived=FreshStartStorage.Archive(root,folder);
    N.Log("FRESH_START old planet preserved="+(!string.IsNullOrEmpty(archived))+"; primary slot reset, settings and appearance retained.");
   }
   GameCheckpoint.Prepare(0);
   var session=N.Class("CarrotPlanet.dll","CarrotPlanet","Session");
   N.SetStatic(session,"UseSteam",new byte[]{0});N.SetStatic(session,"Privacy",BitConverter.GetBytes(1));
   N.Static(session,"Host",A.I(0));
  }
 }
}
