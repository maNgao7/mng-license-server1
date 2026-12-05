using System;
using System.Collections.Generic;
using System.Reflection;
using System.Runtime.InteropServices;
using TikMnG.Carrot;
internal static class PlanetPlantingRegression {
 static int checks;
 static void Check(bool ok,string name){checks++;if(!ok)throw new Exception(name);}
 static void Warm(){int m=NativeRuntime.Materializes,c=NativeRuntime.CenterReads;PlanetPlanting.Warm(NativeRuntime.Field,new byte[12]);Check(NativeRuntime.Materializes-m<=2,"deck materialization bound");Check(NativeRuntime.CenterReads-c<=32,"center read bound");}
 static int Next(){int value;for(int i=0;i<100;i++){Warm();if(PlanetPlanting.Next(out value))return value;}return -1;}
 static void NearestAndNativeEligibility(){
  NativeRuntime.Setup(3,2,4);NativeRuntime.X[0]=80;NativeRuntime.X[1]=50;NativeRuntime.X[2]=30;
  NativeRuntime.Empty(0);NativeRuntime.Empty(4);NativeRuntime.Empty(8);NativeRuntime.Occupied(1);NativeRuntime.Blocked(9);
  foreach(int expected in new[]{8,4,0}){int actual=Next();Check(actual==expected,"distance-ordered real empty ground/deck "+expected);NativeRuntime.Grow(actual);}
  Check(Next()==-1,"never return grown, Void or HP255 slots");Check(PlanetPlanting.Picks==3,"only actual empty candidates selected");
 }
 static void FullThenNewSpace(){
  NativeRuntime.Setup(4,4,8);for(int i=0;i<32;i++)NativeRuntime.Occupied(i);
  for(int i=0;i<30;i++){Warm();int index;Check(!PlanetPlanting.Next(out index),"full planet retains work without selecting occupied slots");}
  Check(NativeRuntime.Materializes==0,"full ground planet does not materialize plots just to scan HP");
  NativeRuntime.Remove(31);Check(Next()==31,"new distant space is found without moving the player");NativeRuntime.Grow(31);
  NativeRuntime.Remove(0);Check(Next()==0,"new space behind exhausted cursor is revisited");
 }
 static void BoundedInvalidNativeCounts(){
  NativeRuntime.Setup(1,1,10000);for(int i=0;i<10000;i++)NativeRuntime.Occupied(i);
  Marshal.WriteInt32(NativeRuntime.Grown,32,9999); // Phantom vacancy must never manufacture a carrot.
  Warm();var before=DateTime.UtcNow;int index;for(int i=0;i<100;i++)Check(!PlanetPlanting.Next(out index),"phantom count cannot bypass native HP");
  Check((DateTime.UtcNow-before).TotalSeconds<2,"no-progress scans remain bounded");
  NativeRuntime.Remove(9999);Check(Next()==9999,"later genuine native vacancy wakes the scanner");
 }
 static void Presentation(){
  var flow=new PendingPlantFlow();flow.Update(0,0);Check(!flow.Visible,"no empty pending panel");
  flow.Update(100000,1);Check(flow.Visible&&flow.Text=="100.000"&&flow.Offset(1)==-18,"new gift drops from join hint with exact amount");
  Check(flow.Offset(1.16)>-18&&flow.Offset(1.16)<0&&flow.Offset(1.4)==0,"bounded smooth downward animation settles");
  flow.Update(99999,1.5);Check(flow.Offset(1.5)==0,"actual planting drains amount without restarting animation");
  flow.Update(199999,2);Check(flow.Offset(2)==-18&&flow.Amount==199999,"second real gift adds and animates");
  flow.Update(0,3);Check(!flow.Visible,"panel clears when work is complete");
  flow.Update(193000000,4);Check(flow.Text=="193.000.000","sum of multiple jobs is not truncated to one gift maximum");
 }
 public static int Main(){try{NearestAndNativeEligibility();FullThenNewSpace();BoundedInvalidNativeCounts();Presentation();Console.WriteLine("CARROT_PLANET_PLANTING checks={0} failures=0",checks);return 0;}catch(Exception e){Console.Error.WriteLine(e);return 1;}finally{NativeRuntime.Clear();}}
}
namespace TikMnG.Carrot {
 // Native transport double only. The scanner/presentation above are production sources.
 public static class NativeRuntime {
  public static IntPtr Field=new IntPtr(1),Grown,Planted,Parents;
  static int per,plots,ground;static IntPtr[] hp,blocked,positions,centers;
  static readonly List<IntPtr> memory=new List<IntPtr>();
  public static float[] X;public static int Materializes,CenterReads;
  public struct Arg {public int Value;public static Arg I(int value){return new Arg{Value=value};}}
  static IntPtr Array(int length,int bytes){var p=Marshal.AllocHGlobal(32+length*bytes);memory.Add(p);Marshal.Copy(new byte[32+length*bytes],0,p,32+length*bytes);Marshal.WriteInt64(p,24,length);return p;}
  public static void Clear(){PlanetPlanting.Reset();foreach(var p in memory)Marshal.FreeHGlobal(p);memory.Clear();}
  public static void Setup(int count,int groundCount,int cells){Clear();plots=count;ground=groundCount;per=cells;Materializes=CenterReads=0;X=new float[count];hp=new IntPtr[count];blocked=new IntPtr[count];positions=new IntPtr[count];centers=new IntPtr[count];Grown=Array(count,4);Planted=Array(count,4);Parents=Array(count,4);for(int i=0;i<count;i++){X[i]=i*40;Marshal.WriteInt32(Parents,32+i*4,i%ground);hp[i]=Array(per,1);blocked[i]=Array(per,1);positions[i]=Array(per,12);centers[i]=Array(3,4);for(int k=0;k<per;k++)Marshal.WriteByte(hp[i],32+k,255);}}
  static void Counts(int index,int planted,int grown){int sector=index/per;Marshal.WriteInt32(Planted,32+sector*4,Marshal.ReadInt32(Planted,32+sector*4)+planted);Marshal.WriteInt32(Grown,32+sector*4,Marshal.ReadInt32(Grown,32+sector*4)+grown);}
  public static void Empty(int index){Marshal.WriteByte(hp[index/per],32+index%per,0);Counts(index,1,0);}
  public static void Occupied(int index){Empty(index);Grow(index);}
  public static void Blocked(int index){Marshal.WriteByte(blocked[index/per],32+index%per,1);}
  public static void Grow(int index){if(Marshal.ReadByte(hp[index/per],32+index%per)!=0)throw new Exception("Test tried to duplicate a native carrot");Marshal.WriteByte(hp[index/per],32+index%per,200);Counts(index,0,1);}
  public static void Remove(int index){Marshal.WriteByte(hp[index/per],32+index%per,0);Counts(index,0,-1);}
  static int Sum(IntPtr a){int total=0;for(int i=0;i<plots;i++)total+=Marshal.ReadInt32(a,32+i*4);return total;}
  public static IntPtr Call(IntPtr self,string method,params Arg[] args){switch(method){case "get_PerSector":return new IntPtr(per);case "get_Count":return new IntPtr(plots*per);case "get_SectorCount":return new IntPtr(ground);case "get_PlantedCount":return new IntPtr(Sum(Planted));case "get_GrownCount":return new IntPtr(Sum(Grown));case "SectorCenter":{int i=args[0].Value;CenterReads++;Marshal.Copy(new[]{X[i],0f,0f},0,centers[i],3);return centers[i];}case "Materialize":Materializes++;return new IntPtr(1000+args[0].Value);default:throw new Exception("Unexpected native call "+method);}}
  public static IntPtr RefField(IntPtr self,string name){if(self==Field){switch(name){case "_plotSector":return Parents;case "_grown":return Grown;case "_planted":return Planted;}}int i=(int)self.ToInt64()-1000;switch(name){case "Hp":return hp[i];case "Void":return blocked[i];case "Pos":for(int k=0;k<per;k++)Marshal.Copy(new[]{X[i],0f,0f},0,IntPtr.Add(positions[i],32+k*12),3);return positions[i];default:throw new Exception("Unexpected native field "+name);}}
  public static int Int(IntPtr value){return (int)value.ToInt64();}
  public static byte[] CopyUnboxed(IntPtr value,int length){var bytes=new byte[length];Marshal.Copy(value,bytes,0,length);return bytes;}
 }
}
