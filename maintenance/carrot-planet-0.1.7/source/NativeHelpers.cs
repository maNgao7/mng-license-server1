using System;
using System.Collections.Generic;
using System.Threading;
using N=TikMnG.Carrot.NativeRuntime;
using A=TikMnG.Carrot.NativeRuntime.Arg;

namespace TikMnG.Carrot {
 // Main-thread, one active queued helper at a time. Call Tick until Success;
 // decrement the queue ONLY on Success. Pending/Blocked/Capacity consume none.
 // Reset cancels the search, not a committed native station. No AI, currency,
 // unlock, bot list, checkpoint, receipt or GameControl state is written here.
 public static class NativeHelpers {
  public class Lease {public int Id;public byte[] Position;public string Avatar;public string Sender;public float Scale;}
  public sealed class ActiveHelper:Lease {}
  public static Lease[] ActiveSnapshots {get{return TimedHelpers.Snapshots();}}
  public static IList<HelperPortraits.Anchor> GetActive(){var result=new List<HelperPortraits.Anchor>();foreach(var s in TimedHelpers.Snapshots())result.Add(new HelperPortraits.Anchor{Id=s.Id,Position=s.Position,Avatar=s.Avatar,Sender=s.Sender,Scale=s.Scale});return result;}
  public static void Install(){TimedHelpers.Install();}
  public static Result SpawnTimed(IntPtr world,IntPtr player,byte[] position,int seconds,string avatar,string sender,bool large=false){return TimedHelpers.Spawn(world,player,position,seconds,avatar,sender,large);}
  // Main routes giant_helper_timed/giant_helper_series with GiantTier. One call
  // leases one native bot; command receipts and series expansion stay in main.
  public const int NormalTier=0,BigTier=1,GiantTier=2;
  public static Result SpawnTimed(IntPtr world,IntPtr player,byte[] position,int seconds,string avatar,string sender,int sizeTier){return TimedHelpers.Spawn(world,player,position,seconds,avatar,sender,sizeTier);}
  public static void TickLifetimes(IntPtr world){TimedHelpers.Tick(world);}
  public static void CleanupTimed(IntPtr world){TimedHelpers.Cleanup(world);}
  public static void CleanupBeforeQuit(IntPtr world){CleanupTimed(world);}
  // Legacy queue entry retains its Result contract and now summons ONE timed robot.
  public static Result Tick(IntPtr world,IntPtr player,byte[] position){return SpawnTimed(world,player,position,60,"","");}

  public enum SpawnStatus { Pending,Blocked,Capacity,Success }
  public sealed class Result {
   public SpawnStatus Status {get;internal set;}
   public string Message {get;internal set;}
   public int Attempts {get;internal set;}
   public int Burrows {get;internal set;}
   // Actual Automation.Count(dockId), NOT Stats.BotsPerBurrow or an estimate.
   // -1 means the count could not be inspected. Zero can precede native SyncBots.
   public int NativeBots {get;internal set;}
   public int NativeBotsTotal {get;internal set;}
   public float Distance {get;internal set;}
   public bool Success {get{return Status==SpawnStatus.Success;}}
   public bool BotsPending {get{return Success&&NativeBots==0;}}
  }
  public const float SearchRadius=20f;
  public const int CandidateCount=161; // center, then 10 rings x 16 directions
  const int NativeCapacity=10,Angles=16;
  static int thread;
  static IntPtr searchWorld,searchPlayer;
  static IntPtr planetType,worldType,teamType,timeType;

  struct V {
   public double X,Y,Z;
   public V(double x,double y,double z){X=x;Y=y;Z=z;}
   public double Length {get{return Math.Sqrt(X*X+Y*Y+Z*Z);}}
   public V Scale(double n){return new V(X*n,Y*n,Z*n);}
   public V Add(V b){return new V(X+b.X,Y+b.Y,Z+b.Z);}
   public double Dot(V b){return X*b.X+Y*b.Y+Z*b.Z;}
   public V Cross(V b){return new V(Y*b.Z-Z*b.Y,Z*b.X-X*b.Z,X*b.Y-Y*b.X);}
   public V Unit(){double n=Length;if(!Finite(n)||n<0.000001)throw new ArgumentException("Oyuncunun gezegen konumu geçersiz.");return Scale(1/n);}
   public byte[] Bytes(){var b=new byte[12];Buffer.BlockCopy(new[]{(float)X,(float)Y,(float)Z},0,b,0,12);return b;}
  }
  static bool Finite(double n){return !double.IsNaN(n)&&!double.IsInfinity(n);}
  static V Vector(byte[] bytes) {
   if(bytes==null||bytes.Length!=12)throw new ArgumentException("Konum tam 12 baytlık Unity Vector3 olmalı.");
   var v=new V(BitConverter.ToSingle(bytes,0),BitConverter.ToSingle(bytes,4),BitConverter.ToSingle(bytes,8));
   if(!Finite(v.X)||!Finite(v.Y)||!Finite(v.Z))throw new ArgumentException("Oyuncu konumu sonlu değil.");
   return v;
  }
  static float Float(IntPtr value){return BitConverter.ToSingle(N.CopyUnboxed(value,4),0);}
  static void MainThread() {
   int current=Thread.CurrentThread.ManagedThreadId;
   Interlocked.CompareExchange(ref thread,current,0);
   if(thread!=current)throw new InvalidOperationException("NativeHelpers yalnız Unity ana iş parçacığında çağrılabilir.");
  }
  static void Types() {
   if(planetType!=IntPtr.Zero)return;
   var p=N.Class("CarrotPlanet.dll","CarrotPlanet","Planet");
   var w=N.Class("CarrotPlanet.dll","CarrotPlanet.Net","NetWorld");
   var t=N.Class("CarrotPlanet.dll","CarrotPlanet","Team");
   var clock=N.Class("UnityEngine.CoreModule.dll","UnityEngine","Time");
   // Metadata 108, Unity 6000.6.8f1: static placement predicate, instance build.
   N.Method(p,"SurfaceUnder",1);N.Method(p,"SurfaceDistance",2);N.Method(p,"get_Radius",0);
   N.Method(w,"CanPlaceBurrow",2);N.Method(w,"ServerBuildBurrow",2);
   N.Method(w,"get_BurrowPoints",0);N.Method(w,"get_Automation",0);
   N.Method(t,"get_BurrowUnlocked",0);N.Method(clock,"get_frameCount",0);
   planetType=p;worldType=w;teamType=t;timeType=clock;
  }
  static Result Reply(SpawnStatus status,string text,int count,int bots=-1,int total=-1,float distance=0) {
   return new Result{Status=status,Message=text,Attempts=0,Burrows=count,
    NativeBots=bots,NativeBotsTotal=total,Distance=distance};
  }
  public static void Reset(){MainThread();searchWorld=searchPlayer=IntPtr.Zero;}
  static V Surface(V position){return Vector(N.CopyUnboxed(N.Static(planetType,"SurfaceUnder",A.Bytes(position.Bytes())),12));}
  static float Distance(V a,V b){return Float(N.Static(planetType,"SurfaceDistance",A.Bytes(a.Bytes()),A.Bytes(b.Bytes())));}
  internal static byte[] NearPoint(byte[] position) {Types();return Surface(Vector(position)).Bytes();}
  internal static byte[] ValidatePoint(byte[] position) {MainThread();Types();return Surface(Vector(position)).Bytes();}
  internal static byte[] GiantSiblingPoint(byte[] position,int remaining){
   MainThread();Types();
   double radius=Float(N.Static(planetType,"get_Radius"));
   // Eight metres of separation keeps the two large models and their portrait
   // anchors apart at launch. Native spawning still finds the actual surface.
   int sector=(remaining-1)%Angles;
   return Candidate(Vector(position),radius,1+3*Angles+sector).Bytes();
  }
  // Closest sampled point first: 0, 2, 4, ... 20 surface metres. No randomized
  // retries, global-nearest search, teleport, manual Bot allocation or AI patch.
  static V Candidate(V center,double planetRadius,int index) {
   if(index<0||index>=CandidateCount)throw new ArgumentOutOfRangeException("index");
   V up=center.Unit();
   if(index==0)return up.Scale(planetRadius);
   V reference=Math.Abs(up.Y)<0.9?new V(0,1,0):new V(1,0,0);
   V x=up.Cross(reference).Unit(),y=up.Cross(x).Unit();
   int ring=(index-1)/Angles+1,sector=(index-1)%Angles;
   double angle=(ring*2.0)/planetRadius,azimuth=sector*(Math.PI*2/Angles);
   V tangent=x.Scale(Math.Cos(azimuth)).Add(y.Scale(Math.Sin(azimuth)));
   return up.Scale(Math.Cos(angle)).Add(tangent.Scale(Math.Sin(angle))).Scale(planetRadius);
  }
  static int Count(IntPtr list,int maximum) {
   if(list==IntPtr.Zero)throw new InvalidOperationException("Yerel liste henüz hazır değil.");
   int n=N.Int(N.Call(list,"get_Count"));
   if(n<0||n>maximum)throw new InvalidOperationException("Yerel liste sınırı doğrulanamadı: "+n);
   return n;
  }
  static int BotsAt(IntPtr automation,V point) {
   IntPtr docks=N.RefField(automation,"_dockList");
   int count=Count(docks,2048),dockId=0;bool found=false;float best=1f;
   for(int i=0;i<count;i++) {
    IntPtr dock=N.Call(docks,"get_Item",A.I(i));
    if(dock==IntPtr.Zero)throw new InvalidOperationException("Yerel yardımcı yuvası boş.");
    V direction=Vector(N.ReadField(dock,"Dir",12));
    float d=Distance(point,direction);
    if(Finite(d)&&d<best){best=d;dockId=BitConverter.ToInt32(N.ReadField(dock,"PieceId",4),0);found=true;}
   }
   if(!found)return 0; // Native SyncDocks has not exposed this station yet.
   int actual=N.Int(N.Call(automation,"Count",A.I(dockId)));
   if(actual<0||actual>2048)throw new InvalidOperationException("Yerel robot sayısı doğrulanamadı.");
   return actual;
  }
 }
}
