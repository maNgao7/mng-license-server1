using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Runtime.InteropServices;
using System.Text.Json;
using N=TikMnG.Carrot.NativeRuntime;
using A=TikMnG.Carrot.NativeRuntime.Arg;
using U=TikMnG.Carrot.NativeUi;

namespace TikMnG.Carrot {
 // Read-only end-of-round navigation. Native grown counts and real HP/Pos own
 // the target; no fake carrots, counter overrides, harvest or save changes.
 public static class NativeCarrotGuide {
  struct Plot {public int Index;public float Distance;}
  sealed class PlotOrder:IComparer<Plot>{public int Compare(Plot a,Plot b){int d=a.Distance.CompareTo(b.Distance);return d==0?a.Index.CompareTo(b.Index):d;}}
  const int ArrowDots=17;
  static IntPtr plate,inside,title,distance,field;
  static readonly IntPtr[] outline=new IntPtr[ArrowDots],ink=new IntPtr[ArrowDots];
  static readonly Stopwatch clock=Stopwatch.StartNew();
  static readonly List<Plot> order=new List<Plot>();
  static readonly PlotOrder comparer=new PlotOrder();
  static byte[][] centers;
  static byte[] hp;
  static IntPtr plotPos;
  static UIntPtr plotRoot;
  static int centerAt,per,plotCount,groundCount,orderAt,plotAt,slotAt,target=-1,sweeps;
  static float[] targetPoint;
  static bool ordering,scanning,loaded,visible;
  static double maximumScanMilliseconds;
  static double nextSweep,nextValidation,nextReport,retryAt;
  static string error="";static int errors;
  public static bool Visible {get{return visible;}}
  public static int Target {get{return target;}}
  public static float Metres {get;private set;}
  public static string Error {get{return error;}}

  static IntPtr Cl(string type){return N.Class("CarrotPlanet.dll","CarrotPlanet",type);}
  static float[] Vector(byte[] bytes){return new[]{BitConverter.ToSingle(bytes,0),BitConverter.ToSingle(bytes,4),BitConverter.ToSingle(bytes,8)};}
  static float[] Position(IntPtr value){return Vector(N.CopyUnboxed(N.Call(N.Call(value,"get_transform"),"get_position"),12));}
  static float Squared(float[] a,float[] b){float x=a[0]-b[0],y=a[1]-b[1],z=a[2]-b[2];return x*x+y*y+z*z;}
  static void Ignore(IntPtr e){N.Call(e,"set_pickingMode",A.I(1));}
  public static void Build(IntPtr root){
   if(plate!=IntPtr.Zero)return;
   plate=U.Box(root,0,0,184,52,1);U.Fill(plate,1f,.61f,.18f,1);HelperPortraits.Round(plate,15,true);Ignore(plate);
   inside=U.Box(plate,1.5f,1.5f,181,49,1);U.Fill(inside,.17f,.095f,.28f,.97f);HelperPortraits.Round(inside,14,true);Ignore(inside);
   title=U.Label(plate,"KALAN HAVUÇLARA",46,6,132,18,11);U.Ink(title,1f,.83f,.43f);Ignore(title);
   distance=U.Label(plate,"",46,25,132,20,13);Ignore(distance);
   for(int i=0;i<ArrowDots;i++){
    outline[i]=U.Box(plate,0,0,7,7,1);U.Fill(outline[i],.55f,.25f,.03f,1);Ignore(outline[i]);
    ink[i]=U.Box(plate,0,0,4,4,1);U.Fill(ink[i],1f,.79f,.25f,1);Ignore(ink[i]);
   }
   U.Display(plate,false);
  }
  public static void Reattach(IntPtr root){if(plate!=IntPtr.Zero)N.Call(root,"Add",A.Ref(plate));}
  static void ReleasePlot(){if(plotRoot!=UIntPtr.Zero){N.Release(plotRoot);plotRoot=UIntPtr.Zero;}plotPos=IntPtr.Zero;loaded=false;}
  static void Clear(){
   ReleasePlot();
   field=IntPtr.Zero;centers=null;hp=null;plotPos=IntPtr.Zero;order.Clear();
   centerAt=orderAt=plotAt=slotAt=0;target=-1;targetPoint=null;ordering=scanning=loaded=false;nextSweep=nextValidation=0;Metres=0;
  }
  static void Bind(IntPtr value){
   Clear();field=value;per=N.Int(N.Call(field,"get_PerSector"));int count=N.Int(N.Call(field,"get_Count"));groundCount=N.Int(N.Call(field,"get_SectorCount"));
   if(per<1||per>20000||count<1||count%per!=0)throw new InvalidOperationException("Havuç yönü için alan boyutu geçersiz.");
   plotCount=count/per;if(plotCount<1||plotCount>4096||groundCount<1||groundCount>plotCount)throw new InvalidOperationException("Havuç yönü için bölge sayısı geçersiz.");
   var grown=N.RefField(field,"_grown");var parents=N.RefField(field,"_plotSector");
   if(grown==IntPtr.Zero||parents==IntPtr.Zero||Marshal.ReadInt64(grown,24)!=plotCount||Marshal.ReadInt64(parents,24)!=plotCount)throw new InvalidOperationException("Havuç yönü dizileri doğrulanamadı.");
   centers=new byte[plotCount][];hp=new byte[per];error="";
  }
  static bool Warm(Stopwatch watch){
   var parents=N.RefField(field,"_plotSector");int steps=0;
   while(centerAt<plotCount&&steps++<32&&watch.Elapsed.TotalMilliseconds<1.2){
    int parent=Marshal.ReadInt32(parents,32+centerAt*4);
    if(parent<0||parent>=groundCount)throw new InvalidOperationException("Havuç yönü bölge eşlemesi geçersiz.");
    centers[centerAt++]=N.CopyUnboxed(N.Call(field,"SectorCenter",A.I(parent)),12);
   }
   return centerAt==plotCount;
  }
  static void Begin(float[] origin){
   ReleasePlot();
   order.Clear();orderAt=plotAt=slotAt=0;ordering=scanning=true;
  }
  static void Search(float[] origin,Stopwatch watch){
   if(!scanning){if(clock.Elapsed.TotalSeconds<nextSweep)return;Begin(origin);}
   var grown=N.RefField(field,"_grown");int steps=0,live=0,installed=0;
   // Rank at most 64 plots inside the same frame budget as warming/scanning;
   // incremental binary insertion avoids an unbounded full-list Sort call.
   if(ordering){
    while(orderAt<plotCount&&steps++<64&&watch.Elapsed.TotalMilliseconds<1.2){
     int id=orderAt++;
     if(Marshal.ReadInt32(grown,32+id*4)<=0)continue;
     var plot=new Plot{Index=id,Distance=Squared(origin,Vector(centers[id]))};
     int at=order.BinarySearch(plot,comparer);order.Insert(at<0?~at:at,plot);
    }
    ordering=orderAt<plotCount;if(ordering)return;steps=0;
   }
   // At most one native plot materialization and 128 live points per frame.
   // Compact/evicted plots are read through the game's normal transport.
   while(plotAt<order.Count&&steps++<32768&&live<128&&watch.Elapsed.TotalMilliseconds<1.2){
    int id=order[plotAt].Index;
    if(Marshal.ReadInt32(grown,32+id*4)<=0){plotAt++;slotAt=0;ReleasePlot();continue;}
    if(!loaded){
     if(installed++>0)break;
     var plot=N.Call(field,"Materialize",A.I(id));var nativeHp=N.RefField(plot,"Hp");plotPos=N.RefField(plot,"Pos");
     if(nativeHp==IntPtr.Zero||plotPos==IntPtr.Zero||Marshal.ReadInt64(nativeHp,24)!=per||Marshal.ReadInt64(plotPos,24)!=per)throw new InvalidOperationException("Havuç yönü konumları doğrulanamadı.");
     plotRoot=N.Keep(plotPos);
     Marshal.Copy(IntPtr.Add(nativeHp,32),hp,0,per);loaded=true;
    }
    int local=slotAt++;
    if(hp[local]!=0&&hp[local]!=255){
     live++;var point=new float[3];Marshal.Copy(IntPtr.Add(plotPos,32+local*12),point,0,3);
     if(target<0||targetPoint==null||Squared(point,origin)<Squared(targetPoint,origin)){
      int candidate=id*per+local;
      if(N.Bool(N.Call(field,"IsGrown",A.I(candidate)))){
       target=candidate;targetPoint=point;
      }
     }
    }
    if(slotAt==per){plotAt++;slotAt=0;ReleasePlot();}
   }
   if(plotAt>=order.Count){
    // Never overwrite a live, closer target with the winner for an old player
    // position. Every candidate above is compared at the current position.
    scanning=false;ReleasePlot();sweeps++;nextSweep=clock.Elapsed.TotalSeconds+.75;
   }
  }
  static void Draw(CarrotGuideDirection direction,float width,int frame){
   Metres=direction.Metres;U.Rect(plate,width/2-92,154,184,52);
   N.Call(distance,"set_text",A.String(Math.Max(1,(int)Math.Ceiling(Metres)).ToString("N0",CultureInfo.GetCultureInfo("tr-TR"))+" m"));
   float dx=direction.X,dy=direction.Y;
   for(int i=0;i<ArrowDots;i++){
    float forward,side;
    if(i<9){forward=-12+i*3;side=0;}
    else {int j=(i-9)/2;forward=9-j*3;side=((i-9)%2==0?-1:1)*(3+j*2.5f);}
    float x=25+dx*forward-dy*side,y=26+dy*forward+dx*side;
    U.Rect(outline[i],x-3.5f,y-3.5f,7,7);U.Rect(ink[i],x-2,y-2,4,4);
   }
  }
  static void Report(int remaining,CarrotGuideDirection direction){
   if(Environment.GetEnvironmentVariable("CARROT_QA")!="1"||clock.Elapsed.TotalSeconds<nextReport)return;nextReport=clock.Elapsed.TotalSeconds+.25;
   var path=Path.Combine(Path.GetDirectoryName(typeof(NativeCarrotGuide).Assembly.Location),"control","carrot-guide-qa.json");
   var value=JsonSerializer.Serialize(new{visible=visible,remaining=remaining,target=target,targetGrown=target>=0&&field!=IntPtr.Zero&&N.Bool(N.Call(field,"IsGrown",A.I(target))),targetPosition=targetPoint,metres=Metres,x=direction.X,y=direction.Y,sweeps=sweeps,maxScanMilliseconds=maximumScanMilliseconds,error=error,checkedAt=DateTime.UtcNow.ToString("o")});
   string temporary=path+".tmp";File.WriteAllText(temporary,value);if(File.Exists(path))File.Replace(temporary,path,null);else File.Move(temporary,path);
  }
  public static void Tick(bool clearPlay,float width,int frame){
   bool show=false;int remaining=0;var direction=new CarrotGuideDirection();
   try{
    if(!WorldSetup.Ready){Clear();return;}
    var current=N.Static(Cl("CarrotField"),"get_Instance");
    if(current==IntPtr.Zero){Clear();return;}
    remaining=N.Int(N.Call(current,"get_GrownCount"));
    if(!CarrotGuideRules.ShouldShow(remaining,clearPlay,!GameCheckpoint.Blocked&&!GameCheckpoint.PendingClose&&!WorldSetup.Refilling)){
     if(remaining==0||remaining>CarrotGuideRules.Threshold)Clear();return;
    }
    if(clock.Elapsed.TotalSeconds<retryAt)return;
    if(field!=current)Bind(current);
    var player=N.Static(N.Class("CarrotPlanet.dll","CarrotPlanet.Net","NetPlayer"),"get_Local");if(player==IntPtr.Zero)return;
    var origin=Position(player);
    if(target>=0&&clock.Elapsed.TotalSeconds>=nextValidation){
     nextValidation=clock.Elapsed.TotalSeconds+.1;
     if(!N.Bool(N.Call(field,"IsGrown",A.I(target)))){target=-1;targetPoint=null;scanning=false;ReleasePlot();nextSweep=0;}
    }
    var budget=Stopwatch.StartNew();if(Warm(budget))Search(origin,budget);maximumScanMilliseconds=Math.Max(maximumScanMilliseconds,budget.Elapsed.TotalMilliseconds);
    if(target<0||targetPoint==null)return;
    var heading=Vector(N.CopyUnboxed(N.Call(N.Call(player,"get_Camera"),"get_Heading"),12));
    direction=CarrotGuideRules.Bearing(origin,targetPoint,heading,WorldSetup.Radius);show=true;
    if(frame%3==0||!visible)Draw(direction,width,frame);
   }catch(Exception e){show=false;error=e.Message;retryAt=clock.Elapsed.TotalSeconds+1;Clear();if(errors++<5)N.Log("Carrot guide: "+e);}
   finally{visible=show;U.Display(plate,show);try{Report(remaining,direction);}catch(IOException){}}
  }
 }
}
