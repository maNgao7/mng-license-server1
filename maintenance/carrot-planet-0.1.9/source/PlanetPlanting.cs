using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using N=TikMnG.Carrot.NativeRuntime;
using A=TikMnG.Carrot.NativeRuntime.Arg;
namespace TikMnG.Carrot {
 // Fallback after the nearby empty-slot snapshot. Native HP0/Void and the
 // per-plot planted/grown counts own eligibility; HP255 is never reopened.
 public static class PlanetPlanting {
  struct Sector {public int Index;public float Distance;}
  static IntPtr owner,parents,grown,planted;
  static byte[] origin;static int per,plots,ground,centerAt,sectorAt,cellAt,missing;
  static bool ordered,exhausted;static long retryAt;static int passPicks;
  static readonly List<Sector> sectors=new List<Sector>();
  static readonly Stopwatch clock=Stopwatch.StartNew();
  public static long Picks {get;private set;}
  public static float MaxDistance {get;private set;}
  public static void Reset(){owner=parents=grown=planted=IntPtr.Zero;origin=null;sectors.Clear();ordered=exhausted=false;per=plots=ground=centerAt=sectorAt=cellAt=missing=passPicks=0;retryAt=0;Picks=0;MaxDistance=0;}
  static void Begin(IntPtr field,byte[] position){
   Reset();owner=field;origin=(byte[])position.Clone();
   per=N.Int(N.Call(field,"get_PerSector"));int total=N.Int(N.Call(field,"get_Count"));ground=N.Int(N.Call(field,"get_SectorCount"));
   if(per<1||per>20000||total<1||total%per!=0||total/per>5000||ground<1||ground>total/per)throw new Exception("Ekim alanı sınırları geçersiz.");
   plots=total/per;parents=N.RefField(field,"_plotSector");grown=N.RefField(field,"_grown");planted=N.RefField(field,"_planted");
   foreach(var array in new[]{parents,grown,planted})if(array==IntPtr.Zero||Marshal.ReadInt64(array,24)!=plots)throw new Exception("Ekim alanı dizileri uyuşmuyor.");
  }
  public static void Warm(IntPtr field,byte[] position){
   if(owner!=field)Begin(field,position);
   int available=Math.Max(0,N.Int(N.Call(field,"get_PlantedCount"))-N.Int(N.Call(field,"get_GrownCount")));
   if(exhausted&&(available!=missing||clock.ElapsedMilliseconds>=retryAt)){exhausted=false;sectorAt=cellAt=passPicks=0;}
   missing=available;if(ordered)return;
   var watch=Stopwatch.StartNew();int visited=0,materialized=0;
   while(centerAt<plots&&visited++<32&&watch.Elapsed.TotalMilliseconds<1){
    int parent=Marshal.ReadInt32(parents,32+centerAt*4);if(parent<0||parent>=ground)throw new Exception("Ekim sektör eşlemesi geçersiz.");
    byte[] positionAt;
    if(centerAt>=ground){
     if(materialized>=2)break;
     var plot=N.Call(field,"Materialize",A.I(centerAt));materialized++;
     var positions=N.RefField(plot,"Pos");if(positions==IntPtr.Zero||Marshal.ReadInt64(positions,24)<per)throw new Exception("Ekim konumları eksik.");
     positionAt=new byte[12];Marshal.Copy(IntPtr.Add(positions,32+(per/2)*12),positionAt,0,12);
    }else positionAt=N.CopyUnboxed(N.Call(field,"SectorCenter",A.I(parent)),12);
    float d=PlantingOrder.DistanceSquared(BitConverter.ToSingle(positionAt,0),BitConverter.ToSingle(positionAt,4),BitConverter.ToSingle(positionAt,8),BitConverter.ToSingle(origin,0),BitConverter.ToSingle(origin,4),BitConverter.ToSingle(origin,8));
    if(float.IsNaN(d)||float.IsInfinity(d))throw new Exception("Ekim merkezi geçersiz.");
    sectors.Add(new Sector{Index=centerAt++,Distance=d});
   }
   if(centerAt==plots){sectors.Sort(delegate(Sector a,Sector b){int d=a.Distance.CompareTo(b.Distance);return d==0?a.Index.CompareTo(b.Index):d;});ordered=true;}
  }
  public static bool Next(out int index){
   index=-1;if(!ordered||exhausted||missing<=0)return false;
   var watch=Stopwatch.StartNew();int scans=0,last=-1;IntPtr hp=IntPtr.Zero,blocked=IntPtr.Zero;
   while(sectorAt<sectors.Count&&scans++<256&&watch.Elapsed.TotalMilliseconds<1){
    int sector=sectors[sectorAt].Index;
    if(Marshal.ReadInt32(planted,32+sector*4)<=Marshal.ReadInt32(grown,32+sector*4)){sectorAt++;cellAt=0;continue;}
    if(last!=sector){var plot=N.Call(owner,"Materialize",A.I(sector));hp=N.RefField(plot,"Hp");blocked=N.RefField(plot,"Void");last=sector;}
    int k=cellAt++;if(cellAt>=per){sectorAt++;cellAt=0;}
    if(Marshal.ReadByte(hp,32+k)==0&&Marshal.ReadByte(blocked,32+k)==0){
     index=sector*per+k;passPicks++;Picks++;
     if(Environment.GetEnvironmentVariable("CARROT_QA")=="1"){
      var positions=N.RefField(N.Call(owner,"Materialize",A.I(sector)),"Pos");var xyz=new float[3];Marshal.Copy(IntPtr.Add(positions,32+k*12),xyz,0,3);
      MaxDistance=Math.Max(MaxDistance,(float)Math.Sqrt(PlantingOrder.DistanceSquared(xyz[0],xyz[1],xyz[2],BitConverter.ToSingle(origin,0),BitConverter.ToSingle(origin,4),BitConverter.ToSingle(origin,8))));
     }
     return true;
    }
   }
   if(sectorAt>=sectors.Count){exhausted=true;retryAt=clock.ElapsedMilliseconds+(passPicks>0?0:700);}
   return false;
  }
 }
}
