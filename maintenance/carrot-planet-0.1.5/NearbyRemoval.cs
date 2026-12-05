using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using N=TikMnG.Carrot.NativeRuntime;
using A=TikMnG.Carrot.NativeRuntime.Arg;
namespace TikMnG.Carrot {
 // Start at the sender-triggered player's location, then expand to nearest
 // remaining sectors. A native HP check precedes every actual removal.
 public static class NearbyRemoval {
  struct Target {public int Index;public float Distance;}
  static IntPtr field,list,plotSector;static byte[] origin;static byte[][] centers;
  static readonly List<Target> local=new List<Target>();static readonly List<Target> sectors=new List<Target>();
  static readonly List<Target> activeSectors=new List<Target>();static readonly Stopwatch clock=Stopwatch.StartNew();
  static int centerAt,localAt,sectorAt,indexAt,per,groundSectors;static bool ordered;
  static int refreshAt,noProgressPasses,passStartRemaining;static bool refreshing,rescanning;static long retryAt;
  public static int RescanPasses {get;private set;}
  public static bool NeedsBegin(IntPtr current){return current!=field||centers==null;}
  public static int NearCount {get{return local.Count;}}public static int LocalPicks {get;private set;}public static float MaxLocalDistance {get;private set;}
  public static void Reset(){field=plotSector=IntPtr.Zero;local.Clear();sectors.Clear();activeSectors.Clear();centers=null;origin=null;centerAt=localAt=sectorAt=indexAt=refreshAt=noProgressPasses=0;ordered=refreshing=rescanning=false;retryAt=0;passStartRemaining=0;RescanPasses=0;LocalPicks=0;MaxLocalDistance=0;}
  public static void Begin(IntPtr current,byte[] position){
   Reset();field=current;origin=(byte[])position.Clone();per=N.Int(N.Call(field,"get_PerSector"));int total=N.Int(N.Call(field,"get_Count"));groundSectors=N.Int(N.Call(field,"get_SectorCount"));
   if(per<1||per>20000||total<1||total%per!=0||total/per>5000||groundSectors<1||groundSectors>total/per)throw new Exception("Silme alanı sınırları geçersiz.");
   int count=total/per;plotSector=N.RefField(field,"_plotSector");var grown=N.RefField(field,"_grown");
   if(plotSector==IntPtr.Zero||grown==IntPtr.Zero||Marshal.ReadInt64(plotSector,24)!=count||Marshal.ReadInt64(grown,24)!=count)throw new Exception("Silme plot dizileri uyuşmuyor.");
   centers=new byte[count][];passStartRemaining=N.Int(N.Call(field,"get_GrownCount"));
   if(list==IntPtr.Zero)list=N.New(N.TypeOf(N.RefField(field,"_patch")));N.Call(list,"Clear");N.Call(field,"QueryRadius",A.Bytes(origin),A.F(20f),A.Ref(list),A.B(true),A.B(false),A.B(false));
   int n=N.Int(N.Call(list,"get_Count"));if(n<0||n>65536)throw new Exception("Yakın silme sorgusu güvenli sınırı aştı.");var items=N.RefField(list,"_items");IntPtr pos=IntPtr.Zero;int prior=-1;var xyz=new float[3];
   for(int i=0;i<n;i++){int index=Marshal.ReadInt32(items,32+i*4),sector=index/per;if(sector!=prior){pos=N.RefField(N.Call(field,"Materialize",A.I(sector)),"Pos");prior=sector;}Marshal.Copy(IntPtr.Add(pos,32+(index%per)*12),xyz,0,3);float distance=0;for(int k=0;k<3;k++){float d=xyz[k]-BitConverter.ToSingle(origin,k*4);distance+=d*d;}local.Add(new Target{Index=index,Distance=distance});}
   local.Sort((a,b)=>a.Distance.CompareTo(b.Distance));
  }
  public static void Warm(){
   if(field==IntPtr.Zero)return;var watch=Stopwatch.StartNew();int count=0;
   if(!ordered){
    int installed=0;
    while(centerAt<centers.Length&&count++<32&&watch.Elapsed.TotalMilliseconds<1.5){
     int parent=Marshal.ReadInt32(plotSector,32+centerAt*4);if(parent<0||parent>=groundSectors)throw new Exception("Silme plot sektör eşlemesi geçersiz.");
     byte[] p;
     if(centerAt>=groundSectors){
      if(installed>=2)break;
      // Use the same verified native transport as the local query. PlotGrid's
      // value-type return is not supported by this runtime invocation bridge.
      var plot=N.Call(field,"Materialize",A.I(centerAt));installed++;
      var pos=N.RefField(plot,"Pos");if(pos==IntPtr.Zero||Marshal.ReadInt64(pos,24)<per)throw new Exception("Deck havuç konumları eksik.");
      p=new byte[12];Marshal.Copy(IntPtr.Add(pos,32+(per/2)*12),p,0,12);
     }else p=N.CopyUnboxed(N.Call(field,"SectorCenter",A.I(parent)),12);
     float d=0;for(int k=0;k<3;k++){float a=BitConverter.ToSingle(p,k*4)-BitConverter.ToSingle(origin,k*4);d+=a*a;}centers[centerAt]=p;sectors.Add(new Target{Index=centerAt++,Distance=d});
    }
    if(centerAt==centers.Length){sectors.Sort(delegate(Target a,Target b){int d=a.Distance.CompareTo(b.Distance);return d==0?a.Index.CompareTo(b.Index):d;});ordered=true;}
    return;
   }
   if(!refreshing||clock.ElapsedMilliseconds<retryAt)return;
   // Refresh cheap native counts in distance order. Materialize only live
   // sectors, at most two per Warm, so late compact/restored HP becomes visible.
   var grown=N.RefField(field,"_grown");int warmed=0;
   while(refreshAt<sectors.Count&&count++<32&&watch.Elapsed.TotalMilliseconds<1.5){
    var target=sectors[refreshAt];
    if(Marshal.ReadInt32(grown,32+target.Index*4)>0){
     if(warmed>=2)break;
     N.Call(field,"Materialize",A.I(target.Index));warmed++;
     if(Marshal.ReadInt32(grown,32+target.Index*4)>0)activeSectors.Add(target);
    }
    refreshAt++;
   }
   if(refreshAt==sectors.Count){refreshing=false;rescanning=true;sectorAt=indexAt=0;RescanPasses++;passStartRemaining=N.Int(N.Call(field,"get_GrownCount"));}
  }
  static void Rescan(){
   int remaining=N.Int(N.Call(field,"get_GrownCount"));if(remaining<=0)return;
   // A no-progress native state must not cause an expensive perpetual HP scan.
   // Keep trying without losing the accepted job, with 100ms..1.6s backoff.
   noProgressPasses=remaining<passStartRemaining?0:Math.Min(5,noProgressPasses+1);
   retryAt=clock.ElapsedMilliseconds+(noProgressPasses==0?0:100L<<(noProgressPasses-1));
   activeSectors.Clear();refreshAt=0;refreshing=true;
  }
  public static bool Next(out int index){
   index=-1;if(field==IntPtr.Zero)return false;int scanned=0;var watch=Stopwatch.StartNew();
   while(localAt<local.Count&&scanned++<256&&watch.Elapsed.TotalMilliseconds<1.5){int candidate=local[localAt++].Index;if(N.Bool(N.Call(field,"IsGrown",A.I(candidate)))){index=candidate;LocalPicks++;MaxLocalDistance=Math.Max(MaxLocalDistance,(float)Math.Sqrt(local[localAt-1].Distance));return true;}}
   if(localAt<local.Count||!ordered||refreshing)return false;
   var grown=N.RefField(field,"_grown");
   var targets=rescanning?activeSectors:sectors;
   while(sectorAt<targets.Count&&scanned++<512&&watch.Elapsed.TotalMilliseconds<1.5){int sector=targets[sectorAt].Index;if(Marshal.ReadInt32(grown,32+sector*4)<=0){sectorAt++;indexAt=0;continue;}int candidate=sector*per+indexAt++;if(indexAt>=per){sectorAt++;indexAt=0;}if(N.Bool(N.Call(field,"IsGrown",A.I(candidate)))){index=candidate;return true;}}
   if(sectorAt==targets.Count)Rescan();
   return false;
  }
 }
}
