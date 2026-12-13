using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using N=TikMnG.Carrot.NativeRuntime;
using A=TikMnG.Carrot.NativeRuntime.Arg;
namespace TikMnG.Carrot {
 // Near empty slots have priority. A bounded distance-ordered planet scanner
 // supplies overflow without requiring the player to walk to another empty area.
 public static class NearbyPlanting {
  struct Target {public int Index;public float Distance;}
  static IntPtr list,owner;static readonly List<Target> targets=new List<Target>();
  static readonly float[] xyz=new float[3];static readonly float[] center=new float[3];
  static int readAt,size,at,per;static bool building;static long refreshed;static readonly Stopwatch clock=Stopwatch.StartNew();
  public static int Available {get{return building?0:targets.Count-at;}}
  public static bool Building {get{return building;}}
  public static void Reset(){owner=IntPtr.Zero;targets.Clear();building=false;refreshed=0;at=readAt=size=0;PlanetPlanting.Reset();}
  public static List<int> QaGrown(IntPtr field,byte[] position,int limit){
   if(Environment.GetEnvironmentVariable("CARROT_QA")!="1")throw new Exception("Test komutu etkin değil.");
   Reset();if(list==IntPtr.Zero)list=N.New(N.TypeOf(N.RefField(field,"_patch")));N.Call(list,"Clear");N.Call(field,"QueryRadius",A.Bytes(position),A.F(PlantingOrder.Radius),A.Ref(list),A.B(true),A.B(false),A.B(false));
   int size=N.Int(N.Call(list,"get_Count"));if(size>65536)throw new Exception("Test sorgu sınırı aşıldı.");var items=N.RefField(list,"_items");var result=new List<int>();int per=N.Int(N.Call(field,"get_PerSector"));
   for(int i=0;i<size&&result.Count<limit;i++){int index=Marshal.ReadInt32(items,32+i*4),k=index%per;var plot=N.Call(field,"Materialize",A.I(index/per));Marshal.Copy(IntPtr.Add(N.RefField(plot,"Pos"),32+k*12),xyz,0,3);float d=PlantingOrder.DistanceSquared(xyz[0],xyz[1],xyz[2],BitConverter.ToSingle(position,0),BitConverter.ToSingle(position,4),BitConverter.ToSingle(position,8));if(d<=PlantingOrder.Radius*PlantingOrder.Radius)result.Add(index);}
   return result;
  }
  static float Distance(byte[] position){return PlantingOrder.DistanceSquared(BitConverter.ToSingle(position,0),BitConverter.ToSingle(position,4),BitConverter.ToSingle(position,8),center[0],center[1],center[2]);}
  public static void Update(IntPtr field,byte[] position){
   PlanetPlanting.Warm(field,position);
   bool moved=owner!=IntPtr.Zero&&Distance(position)>9f;
   if(owner!=field||moved||(!building&&at>=targets.Count&&clock.ElapsedMilliseconds-refreshed>=700)){
    owner=field;targets.Clear();at=readAt=0;per=N.Int(N.Call(field,"get_PerSector"));
    if(list==IntPtr.Zero)list=N.New(N.TypeOf(N.RefField(field,"_patch")));
    N.Call(list,"Clear");N.Call(field,"QueryRadius",A.Bytes(position),A.F(PlantingOrder.Radius),A.Ref(list),A.B(false),A.B(false),A.B(false));
    size=N.Int(N.Call(list,"get_Count"));if(size>65536)throw new Exception("Yakın ekim sorgusu güvenli sınırı aştı.");
    for(int i=0;i<3;i++)center[i]=BitConverter.ToSingle(position,i*4);building=true;refreshed=clock.ElapsedMilliseconds;
   }
   if(!building)return;
   var watch=Stopwatch.StartNew();var items=N.RefField(list,"_items");int walked=0,plotId=-1;IntPtr hp=IntPtr.Zero,invalid=IntPtr.Zero,pos=IntPtr.Zero;
   while(readAt<size&&walked++<512&&watch.Elapsed.TotalMilliseconds<1.5){int index=Marshal.ReadInt32(items,32+(readAt++)*4);int id=index/per,k=index%per;
    if(id!=plotId){var plot=N.Call(field,"Materialize",A.I(id));hp=N.RefField(plot,"Hp");invalid=N.RefField(plot,"Void");pos=N.RefField(plot,"Pos");plotId=id;}
    if(Marshal.ReadByte(hp,32+k)!=0||Marshal.ReadByte(invalid,32+k)!=0)continue;
    Marshal.Copy(IntPtr.Add(pos,32+k*12),xyz,0,3);float d=PlantingOrder.DistanceSquared(xyz[0],xyz[1],xyz[2],center[0],center[1],center[2]);
    if(PlantingOrder.Eligible(0,false,d))targets.Add(new Target{Index=index,Distance=d});
   }
   if(readAt>=size){targets.Sort(delegate(Target a,Target b){int d=a.Distance.CompareTo(b.Distance);return d==0?a.Index.CompareTo(b.Index):d;});building=false;}
  }
  public static bool Next(IntPtr field,byte[] position,out int index){
   index=-1;if(building||owner!=field)return false;
   int checkedSlots=0;var watch=Stopwatch.StartNew();
   while(at<targets.Count&&checkedSlots++<256&&watch.Elapsed.TotalMilliseconds<1){int value=targets[at++].Index,k=value%per;var plot=N.Call(field,"Materialize",A.I(value/per));
    byte hp=Marshal.ReadByte(N.RefField(plot,"Hp"),32+k);bool blocked=Marshal.ReadByte(N.RefField(plot,"Void"),32+k)!=0;
    Marshal.Copy(IntPtr.Add(N.RefField(plot,"Pos"),32+k*12),xyz,0,3);float d=PlantingOrder.DistanceSquared(xyz[0],xyz[1],xyz[2],BitConverter.ToSingle(position,0),BitConverter.ToSingle(position,4),BitConverter.ToSingle(position,8));
    if(PlantingOrder.Eligible(hp,blocked,d)){index=value;return true;}
   }return at>=targets.Count&&PlanetPlanting.Next(out index);
  }
 }
}
