using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using N=TikMnG.Carrot.NativeRuntime;
using A=TikMnG.Carrot.NativeRuntime.Arg;

namespace TikMnG.Carrot {
 // A sector is completed through real native harvesting. The initial world and
 // newly planted small patches are never mistaken for nearly harvested sectors.
 public static class NativeSectorCleanup {
  static IntPtr trackedField;
  static int[] previous;
  static int scan,active=-1,index,per;
  public static long TotalCollected {get;private set;}
  public static int SectorsCompleted {get;private set;}
  public static void Planted(IntPtr field,int sector){
   if(field!=trackedField||previous==null||sector<0||sector>=previous.Length)return;
   previous[sector]=Marshal.ReadInt32(N.RefField(field,"_grown"),32+sector*4);
   if(active==sector)active=-1;
  }
  public static void Tick(IntPtr player,IntPtr field){
   if(!WorldSetup.Ready){trackedField=IntPtr.Zero;active=-1;return;}
   if(player==IntPtr.Zero||field==IntPtr.Zero||GameCheckpoint.Blocked||GameCheckpoint.PendingClose||GameCheckpoint.CloseCommitted)return;
   if(!N.Bool(N.Call(player,"get_IsHost")))return;
   var grown=N.RefField(field,"_grown");
   int sectors=checked((int)Marshal.ReadInt64(grown,24));
   if(sectors<1||sectors>4096)throw new InvalidOperationException("Bölge sayacı doğrulanamadı.");
   if(trackedField!=field){
    trackedField=field;previous=new int[sectors];Marshal.Copy(IntPtr.Add(grown,32),previous,0,sectors);
    per=N.Int(N.Call(field,"get_PerSector"));scan=0;active=-1;
    if(per<1||per>20000)throw new InvalidOperationException("Bölge havuç sınırı doğrulanamadı.");
   }
   if(active<0){
    for(int i=0;i<32;i++){
     int sector=scan;scan=(scan+1)%sectors;
     int left=Marshal.ReadInt32(grown,32+sector*4),before=previous[sector];previous[sector]=left;
     if(left>0&&left<=15&&left<before){active=sector;index=0;break;}
    }
   }
   if(active<0)return;
   int remaining=Marshal.ReadInt32(grown,32+active*4);
   if(remaining==0||remaining>15){previous[active]=remaining;active=-1;return;}
   var plot=N.Call(field,"Materialize",A.I(active));var hp=N.RefField(plot,"Hp");
   var budget=Stopwatch.StartNew();int harvested=0;
   while(index<per&&harvested<15&&budget.Elapsed.TotalMilliseconds<1){
    int local=index++;byte value=Marshal.ReadByte(hp,32+local);
    if(value==0||value==255)continue;
    int before=N.Int(N.Call(field,"get_GrownCount"));
    N.Call(player,"ServerHarvest",A.I(active*per+local),A.F(1000000f),A.I(0));
    int removed=before-N.Int(N.Call(field,"get_GrownCount"));
    if(removed>0){TotalCollected+=removed;harvested+=removed;}
   }
   remaining=Marshal.ReadInt32(grown,32+active*4);
   if(remaining==0){SectorsCompleted++;previous[active]=0;active=-1;}
   else if(index>=per){previous[active]=remaining;active=-1;}
   if(harvested>0)GameCheckpoint.Changed();
  }
 }
}
