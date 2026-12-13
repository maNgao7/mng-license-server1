using System;
using N=TikMnG.Carrot.NativeRuntime;
using A=TikMnG.Carrot.NativeRuntime.Arg;

namespace TikMnG.Carrot {
 public static class NativeRoundReset {
  public static void Apply(){
   var player=N.Static(N.Class("CarrotPlanet.dll","CarrotPlanet.Net","NetPlayer"),"get_Local");
   var world=N.Static(N.Class("CarrotPlanet.dll","CarrotPlanet.Net","NetWorld"),"get_Instance");
   if(player==IntPtr.Zero||world==IntPtr.Zero||!N.Bool(N.Call(player,"get_IsHost")))
    throw new InvalidOperationException("Yeni tur için yerel oyuncu hazır değil.");

   NativeHelpers.CleanupBeforeQuit(world);
   var levels=N.RefField(world,"_levels");
   int count=N.Int(N.Call(levels,"get_Count"));
   if(count<0||count>4096)throw new InvalidOperationException("Geliştirme listesi doğrulanamadı.");
   for(int i=0;i<count;i++)N.Call(levels,"set_Item",A.I(i),A.I(0));
   N.Call(world,"MirrorLevels");
   var tools=N.Call(player,"get_Tools");
   N.Call(tools,"Select",A.I(0));

   var stations=N.Class("CarrotPlanet.dll","CarrotPlanet","Stations");
   var spawn=N.CopyUnboxed(N.Static(stations,"SpawnPoint",A.I(0)),12);
   var body=N.Call(N.RefField(player,"_body"),"get_Body");
   N.Call(body,"set_position",A.Bytes(spawn));
   N.Call(body,"set_linearVelocity",A.Bytes(new byte[12]));
   N.Log("ROUND_PLAYER_RESET tool=0 upgrades=0 spawn=station0; wallet retained.");
  }
 }
}
