using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text.Json;
using N=TikMnG.Ant.NativeRuntime;
using A=TikMnG.Ant.NativeRuntime.Arg;
namespace TikMnG.Ant {
 public static class AntNativeFood {
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]delegate void ConsumeFn(IntPtr item,IntPtr method);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]delegate byte DespawnFn(IntPtr world,int id,IntPtr method);
  [StructLayout(LayoutKind.Sequential)]struct Q4 {public float X,Y,Z,W;public Q4(float x,float y,float z,float w){X=x;Y=y;Z=z;W=w;}}
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]delegate byte RelocateFn(IntPtr world,int id,V3 p,Q4 rotation,V3 scale,IntPtr method);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]delegate int SpawnFn(IntPtr world,IntPtr name,V3 p,Q4 rotation,V3 scale,IntPtr method);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]delegate byte ContainsFn(IntPtr world,int id,IntPtr method);
  static RelocateFn relocate;static IntPtr relocateMethod;
  static SpawnFn spawn;static IntPtr spawnMethod;static ContainsFn contains;static IntPtr containsMethod;
  static V3 currentRainFocus;static uint rainWave=unchecked((uint)Environment.TickCount);static int currentFrame;static float currentNow,rainAt=-1;
  public static V3 RainCenter {get{return currentRainFocus;}}
  static DespawnFn despawn;static IntPtr despawnMethod;
  static ConsumeFn consume,original;static int suppress;
  public const int StartFruit=1000000;
  public const int FieldCapacity=AntFruitVolume.Capacity;
  public const int LegacyFieldCapacity=5000000;
  static AntFruitVolume volume;
  static long total=StartFruit,eaten,pendingAdd,pendingRemove,waiting,seedWaiting;
  static int searchCursor;static V3 searchCenter;
  static readonly List<int> searchSlots=new List<int>(16384);
  static float nextError,nextRain;static int biteFrame=-1,frameBites,inFlight;
  static IEnumerator<int> removalColumns;static V3 lastCenter;
  static IntPtr boundWorld;
  static readonly Dictionary<int,int> shownAt=new Dictionary<int,int>(),modelSlots=new Dictionary<int,int>();
  sealed class Fall {public V3 Start,End;public float At;public double Yaw;public byte[] Rotation,Scale;public bool ReportedFailure,Rain;public V3 NativeScale;public Q4 NativeRotation;}
  static int rainFlying;
  static IEnumerator<AntFruitVolume.RefillShare> refillColumns;
  static bool refillFromOverflow;static float refillRadius;
  static long refillLeft,pendingForwardAdd;
  sealed class RainPatch {public int Column,Before,Amount,NextLayer=-1;public float At;}
  static readonly Queue<RainPatch> rainPatches=new Queue<RainPatch>();
  static readonly Dictionary<int,int> rainFloor=new Dictionary<int,int>();
  static long pendingRainUnits;
  static readonly Queue<int> settleColumns=new Queue<int>();static bool[] settleQueued;
  static readonly Dictionary<int,Fall> falling=new Dictionary<int,Fall>();
  static readonly Queue<int> fallUpdates=new Queue<int>();
  
  static readonly AntFoodCandidates candidates=new AntFoodCandidates(AntProgression.MaxBitePerTick*4);
  static IntPtr materialize,dematerialize,itemId,itemConsumed;
  static V3 lastEye;
  static IntPtr viewCamera;
  static int viewWidth,viewHeight;
  const float DetailRadius=22f,RetainDetailRadius=26f;
  static V3 detailCenter;
  static readonly HashSet<int> detailedColumns=new HashSet<int>();
  static readonly HashSet<int> nextDetailedColumns=new HashSet<int>();
  static bool initializing;static readonly Queue<int> dirty=new Queue<int>();static bool[] queued;
  static readonly Dictionary<int,int> slotIds=new Dictionary<int,int>(),idSlots=new Dictionary<int,int>();
  static readonly List<Template> templates=new List<Template>();
  sealed class Template {public string Id;public V3 Scale;public V3 Center,Extents;public IntPtr NativeName;public UIntPtr NameHandle;}
  static IntPtr World {get{return boundWorld!=IntPtr.Zero?boundWorld:N.Static(N.Class("Assembly-CSharp.dll","SfANT.Gameplay.Food.Ecs","FoodWorld"),"get_Instance");}}
  public static long LogicalRemaining {get{return total-PendingAdd;}}public static long Eaten {get{return eaten;}}
  public static long PendingAdd {get{return pendingAdd+pendingSeedAdd+pendingRainUnits;}}public static long Waiting {get{return waiting+seedWaiting+PendingAdd;}}
  public static long ExcessWaiting {get{return waiting+seedWaiting;}}
  public static long PositionedCount {get{return volume==null?0:volume.Count;}}
  public static bool IsPreparing {get{return initializing;}}
  public static int InFlight {get{return inFlight;}}
  public static int FallingCount {get{return falling.Count;}}
  public static int SurfacePending {get{return dirty.Count;}}
  public static float WalkHeight(float x,float z){if(volume==null)return 0;int c=volume.ColumnAt(x,z),h;if(c>=0&&rainFloor.TryGetValue(c,out h))return volume.Ground+Math.Max(0,h-2)*AntFruitVolume.Rise;return volume.SurfaceHeight(x,z);}
  public static int Remaining {get{return slotIds.Count;}}
  public static int ActualCount {get{var w=World;return w==IntPtr.Zero?0:N.Int(N.Call(w,"get_Count"));}}
  public static int DrawnCount {get{var w=World;return w==IntPtr.Zero?0:N.Int(N.Call(w,"get_DrawnCount"));}}
  public static int LiveCount {get{var w=World;return w==IntPtr.Zero?0:N.Int(N.Call(w,"get_LiveCount"));}}
  public static long RainUnits {get;private set;}public static int RainModels {get;private set;}public static V3 LastRainOrigin {get;private set;}
  static long pendingSeedAdd;
  public sealed class Snapshot {public int Version{get;set;}public long Remaining{get;set;}public long Eaten{get;set;}public long Add{get;set;}public long ForwardAdd{get;set;}public long Remove{get;set;}public long Waiting{get;set;}public long SeedWaiting{get;set;}public long SeedAdd{get;set;}public List<WaitingFruitBatch> WaitingBatches{get;set;}}
  static void CloseRefill(){if(refillColumns!=null){refillColumns.Dispose();refillColumns=null;}refillLeft=0;}
  public static void PrepareFreshSession(){AntWaitingFruit.Clear();rainPatches.Clear();rainFloor.Clear();pendingRainUnits=pendingForwardAdd=0;CloseRefill();if(removalColumns!=null){removalColumns.Dispose();removalColumns=null;}total=StartFruit;seedWaiting=0;eaten=pendingAdd=pendingSeedAdd=pendingRemove=waiting=RainUnits=0;RainModels=0;LastRainOrigin=new V3();biteFrame=-1;frameBites=inFlight=searchCursor=0;volume=new AntFruitVolume(total);}
  public static string Save(){return JsonSerializer.Serialize(new Snapshot{Version=7,Remaining=total,Eaten=eaten,Add=pendingAdd+pendingRainUnits,ForwardAdd=pendingForwardAdd+(refillFromOverflow?pendingRainUnits:0),Remove=pendingRemove,Waiting=waiting,SeedWaiting=seedWaiting,SeedAdd=pendingSeedAdd,WaitingBatches=AntWaitingFruit.Save()});}
  public static void RestoreWaitingForFreshSession(string json){
   if(string.IsNullOrWhiteSpace(json))return;
   var s=JsonSerializer.Deserialize<Snapshot>(json);
   if(s==null||s.Version<4||s.Version>7)return;
   if(s.Waiting<0||s.Add<0||s.Add>LegacyFieldCapacity||s.Waiting>long.MaxValue-LegacyFieldCapacity-s.Add)throw new Exception("Bekleyen meyve kaydı geçersiz");
   waiting=s.Waiting+s.Add;
   AntWaitingFruit.Restore(s.WaitingBatches,waiting);
   ReserveWaiting(false);
  }
  public static void Restore(string json){
   if(string.IsNullOrWhiteSpace(json))return;
   var s=JsonSerializer.Deserialize<Snapshot>(json);
   if(s==null||s.Version<2||s.Version>7||s.Remaining<0||s.Remaining>LegacyFieldCapacity||s.Add<0||s.Add>s.Remaining||s.Remove<0||s.Eaten<0||s.Waiting<0||s.Waiting>long.MaxValue-LegacyFieldCapacity)throw new Exception("Meyve kaydı geçersiz");
   if(s.SeedWaiting<0||s.SeedAdd<0||s.SeedAdd>s.Remaining-s.Add||s.SeedWaiting>LegacyFieldCapacity-s.Remaining)throw new Exception("Başlangıç meyvesi kaydı geçersiz");
   total=Math.Min(FieldCapacity,s.Remaining);eaten=s.Eaten;pendingSeedAdd=Math.Min(s.SeedAdd,total);pendingAdd=Math.Min(s.Add,total-pendingSeedAdd);pendingForwardAdd=Math.Max(0,Math.Min(s.ForwardAdd,pendingAdd));pendingRemove=s.Remove;waiting=s.Waiting+s.Remaining-total;seedWaiting=s.SeedWaiting;volume=new AntFruitVolume(total-PendingAdd);
   AntWaitingFruit.Restore(s.WaitingBatches,waiting+pendingAdd);
   ReserveWaiting(false);
  }
  public static void Install(){consume=delegate(IntPtr item,IntPtr method){int id=-1;try{id=N.Int(N.Call(item,"get_InstanceId"));}catch{}if(suppress==0&&idSlots.ContainsKey(id))return;original(item,method);};IntPtr p;Doorstop.Entrypoint.Hook(N.MethodPointer(N.Class("Assembly-CSharp.dll","SfANT.Gameplay.Food","FoodItem"),"Consume",0),consume,out p);original=(ConsumeFn)Marshal.GetDelegateForFunctionPointer(p,typeof(ConsumeFn));}
  static V3 Vec(IntPtr p){return (V3)Marshal.PtrToStructure(N.Unbox(p),typeof(V3));}
  static bool Exists(IntPtr w,int id){return contains!=null?contains(w,id,containsMethod)!=0:N.Bool(N.Call(w,"Contains",A.I(id)));}
  static int[] Ids(IntPtr w){var keys=N.Call(N.RefField(w,"records"),"get_Keys");int n=N.Int(N.Call(keys,"get_Count"));if(n<0||n>1000000)throw new Exception("Native meyve sayımı geçersiz");var arr=N.Array(N.Class("mscorlib.dll","System","Int32"),n);N.Call(keys,"CopyTo",A.Ref(arr),A.I(0));var ids=new int[n];Marshal.Copy(IntPtr.Add(arr,32),ids,0,n);return ids;}
  static void Mark(int c){if(queued==null||c<0||c>=queued.Length||queued[c])return;queued[c]=true;dirty.Enqueue(c);}
  static void MarkAround(int c){Mark(c);foreach(int n in volume.Neighbours(c))Mark(n);}
  static void QueueSlope(int c){if(settleQueued==null||c<0||c>=settleQueued.Length||settleQueued[c])return;settleQueued[c]=true;settleColumns.Enqueue(c);}
  static void RevealAfterDrop(IntPtr w,int c){
   int h=volume.Height(c);
   for(int l=Math.Max(0,h-2);l<h;l++)Present(w,volume.Key(c,l));
   foreach(int n in volume.Neighbours(c)){
    if(rainFloor.ContainsKey(n))continue;
    // The two layers uncovered by this removal exist before the frame renders.
    for(int l=Math.Max(0,h-1);l<=h&&l<volume.Height(n);l++)Present(w,volume.Key(n,l));
    QueueSlope(n);
   }
   QueueSlope(c);MarkAround(c);
  }
  static void MarkAll(){
   dirty.Clear();queued=new bool[volume.Columns];detailedColumns.Clear();nextDetailedColumns.Clear();
   settleColumns.Clear();settleQueued=new bool[volume.Columns];CloseRefill();
   rainPatches.Clear();rainFloor.Clear();pendingRainUnits=0;
   detailCenter=new V3(0,0,AntFruitVolume.StartZ);
   for(int c=0;c<volume.Columns;c++)if(volume.Height(c)>0)Mark(c);
   initializing=true;
  }
  static void UpdateDetails(V3 center,bool force=false){
   V3 step=center-detailCenter;if(!force&&step.X*step.X+step.Z*step.Z<16)return;
   detailCenter=center;nextDetailedColumns.Clear();
   foreach(int c in volume.ColumnsNear(center,RetainDetailRadius)){
    V3 offset=volume.ColumnCenter(c)-center;
    if(offset.X*offset.X+offset.Z*offset.Z>DetailRadius*DetailRadius&&!detailedColumns.Contains(c))continue;
    nextDetailedColumns.Add(c);if(!detailedColumns.Contains(c))Mark(c);
   }
   foreach(int c in detailedColumns)if(!nextDetailedColumns.Contains(c))Mark(c);
   detailedColumns.Clear();detailedColumns.UnionWith(nextDetailedColumns);
  }
  static void Forget(int id){int slot;if(idSlots.TryGetValue(id,out slot)){idSlots.Remove(id);slotIds.Remove(slot);}shownAt.Remove(id);modelSlots.Remove(id);Fall fall;if(falling.TryGetValue(id,out fall)&&fall.Rain)rainFlying--;falling.Remove(id);}
  static bool NativeDespawn(IntPtr w,int id){return despawn!=null?despawn(w,id,despawnMethod)!=0:N.Bool(N.Call(w,"Despawn",A.I(id)));}
  static void Despawn(IntPtr w,int id){suppress++;try{NativeDespawn(w,id);Forget(id);}finally{suppress--;}}
  public static void BindField(V3 origin){
   var w=World;if(w==IntPtr.Zero)throw new Exception("Meyve dünyası hazır değil");boundWorld=w;
   materialize=N.Exact(N.TypeOf(w),"Materialize","System.Int32");dematerialize=N.Exact(N.TypeOf(w),"Dematerialize","System.Int32");
   var foodType=N.Class("Assembly-CSharp.dll","SfANT.Gameplay.Food","FoodItem");itemId=N.Exact(foodType,"get_InstanceId");itemConsumed=N.Exact(foodType,"get_IsConsumed");
   despawnMethod=N.Method(N.TypeOf(w),"Despawn",1);despawn=(DespawnFn)Marshal.GetDelegateForFunctionPointer(Marshal.ReadIntPtr(despawnMethod),typeof(DespawnFn));
   relocateMethod=N.Exact(N.TypeOf(w),"Relocate","System.Int32","UnityEngine.Vector3","UnityEngine.Quaternion","UnityEngine.Vector3");relocate=(RelocateFn)Marshal.GetDelegateForFunctionPointer(Marshal.ReadIntPtr(relocateMethod),typeof(RelocateFn));
   spawnMethod=N.Exact(N.TypeOf(w),"Spawn","System.String","UnityEngine.Vector3","UnityEngine.Quaternion","UnityEngine.Vector3");spawn=(SpawnFn)Marshal.GetDelegateForFunctionPointer(Marshal.ReadIntPtr(spawnMethod),typeof(SpawnFn));
   containsMethod=N.Method(N.TypeOf(w),"Contains",1);contains=(ContainsFn)Marshal.GetDelegateForFunctionPointer(Marshal.ReadIntPtr(containsMethod),typeof(ContainsFn));
   foreach(var old in templates)N.Release(old.NameHandle);templates.Clear();var ids=Ids(w);var seen=new HashSet<string>();var library=N.Call(w,"get_Library");
   var indexOf=N.Exact(N.TypeOf(library),"IndexOf","System.String");
   for(int i=0;i<ids.Length&&templates.Count<48;i++){
    string name=N.ReadText(N.Call(w,"FoodIdOf",A.I(ids[i])));
    if(string.IsNullOrEmpty(name)||!seen.Add(name))continue;
    int index=N.Int(N.Invoke(indexOf,library,A.String(name)));
    if(index<0)continue;
    var entry=N.Call(library,"Get",A.I(index));if(entry==IntPtr.Zero)continue;
    byte[] bounds=N.CopyUnboxed(N.Call(entry,"get_LocalBounds"),24);
    var center=new V3(BitConverter.ToSingle(bounds,0),BitConverter.ToSingle(bounds,4),BitConverter.ToSingle(bounds,8));
    var extents=new V3(BitConverter.ToSingle(bounds,12),BitConverter.ToSingle(bounds,16),BitConverter.ToSingle(bounds,20));
    float width=Math.Max(extents.X,extents.Z);
    if(width<=.001f||extents.Y<=.001f)continue;
    float scale=AntFruitVolume.ModelExtent/width;
    float vertical=Math.Max(scale,AntFruitVolume.Rise*.53f/extents.Y);
    var nativeName=N.Text(name);templates.Add(new Template{Id=name,NativeName=nativeName,NameHandle=N.Keep(nativeName),Scale=new V3(scale,vertical,scale),Center=center,Extents=extents});
   }
   if(templates.Count==0)throw new Exception("Meyve modelleri bulunamadı");
   slotIds.Clear();idSlots.Clear();shownAt.Clear();modelSlots.Clear();falling.Clear();fallUpdates.Clear();rainFlying=0;inFlight=0;foreach(int id in ids)Despawn(w,id);
   if(volume==null)volume=new AntFruitVolume(total-PendingAdd);
   V3 ground;if(!AntGardenBounds.TryGetFruitGroundPoint(0,AntFruitVolume.CenterZ,out ground))throw new Exception("Meyve zemini bulunamadı");volume.Ground=ground.Y-AntGardenBounds.FruitAnchorClearance;
   N.Call(w,"set_IgnoreDrawDistance",A.B(true));N.SetField(w,"drawDistance",BitConverter.GetBytes(0f));N.SetField(w,"buryDistance",BitConverter.GetBytes(0f));N.SetField(w,"drawBudget",BitConverter.GetBytes(512));N.SetField(w,"drawCellsPerFrame",BitConverter.GetBytes(16));
   N.SetField(w,"lowDetailDistance",BitConverter.GetBytes(.05f));N.SetField(w,"maxLiveFood",BitConverter.GetBytes(128));N.SetField(w,"minWakeScale",BitConverter.GetBytes(.001f));N.SetField(w,"crowdedWakeRadius",BitConverter.GetBytes(.15f));N.SetField(w,"wakeScaleSpeed",BitConverter.GetBytes(12f));
   N.SetField(w,"wakeBudget",BitConverter.GetBytes(8));N.SetField(w,"sleepBudget",BitConverter.GetBytes(128));N.SetField(w,"sleepScanBudget",BitConverter.GetBytes(256));N.SetField(w,"fallBudget",BitConverter.GetBytes(8));N.SetField(w,"hangScanBudget",BitConverter.GetBytes(32));N.SetField(w,"dormantCastsShadows",new byte[]{0});
   // Dormant Entities render independently. The native automatic wake/scan
   // loop must not turn a static mountain into hundreds of thousands of jobs.
   U.Enable(w,false);
   AntMoundSurface.Bind(volume);MarkAll();N.Log("ANT_SINGLE_FRUIT_VOLUME slots="+volume.Count+" columns="+volume.Columns+" unit=1 extent="+AntFruitVolume.ModelExtent);
  }
  static Template ModelFor(int slot){
   // Mix both the column and layer bits. A linear modulo made rows dominated
   // by a single model when the model count shared a factor with the stride.
   uint key=unchecked((uint)slot);
   key=unchecked((key^(key>>16))*0x7feb352du);
   key=unchecked((key^(key>>15))*0x846ca68bu);
   return templates[(int)((key^(key>>16))%(uint)templates.Count)];
  }
  static double Yaw(int slot){return unchecked((uint)slot*2654435761u)*(2*Math.PI/4294967296d);}
  static V3 RootPosition(int targetSlot,Template model,double yaw){
   V3 anchor=volume.Position(targetSlot),center=model.Center*model.Scale.X;
   float sin=(float)Math.Sin(yaw),cos=(float)Math.Cos(yaw);
   // Use the native model's bottom and centre. Prefab origins differ, so
   // placing all pivots at the same height leaves some fruit in midair.
   return new V3(anchor.X-(cos*center.X+sin*center.Z),
    anchor.Y-AntFruitVolume.Rise*.5f+(model.Extents.Y-model.Center.Y)*model.Scale.Y,
    anchor.Z-(-sin*center.X+cos*center.Z));
  }
  static byte[] Floats(float[] a){var b=new byte[a.Length*4];Buffer.BlockCopy(a,0,b,0,b.Length);return b;}
  static V3 RainFocus(bool fromOverflow){
   var forward=viewCamera==IntPtr.Zero?new V3(0,0,1):Vec(N.Call(U.Transform(viewCamera),"get_forward"));
   return AntRainRules.Select(lastCenter,forward,++rainWave,volume.Ground);
  }
  static int Present(IntPtr w,int slot,bool rain=false,float waveAt=-1){
   int id;if(slotIds.TryGetValue(slot,out id))return id;
   var t=ModelFor(slot);double yaw=Yaw(slot);
   V3 end=RootPosition(slot,t,yaw),position=end,start=end;bool animate=false;
   byte[] rotation=Floats(new[]{0f,(float)Math.Sin(yaw*.5),0f,(float)Math.Cos(yaw*.5)}),scale=t.Scale.Bytes();
   if(rain){
    // Widen the emitter with its landing area; distant settled portions of
    // the wave never streak sideways from the focus across the garden.
    V3 ground=new V3(end.X,volume.Ground,end.Z);
    start=AntRainRules.Start(ground,end,end.Y,slot);
    // One timestamp for the whole accepted wave. A later render slice must
    // never start a new fall and turn one million fruit into a long drip.
    float age=Math.Max(0,currentNow-(waveAt<0?rainAt:waveAt));animate=rainFlying<AntRainRules.MaxFlying&&AntRainRules.FallProgress(start,end,age)<1;
    if(animate)position=AntRainRules.FallPosition(start,end,age);
   }
   id=spawn(w,t.NativeName,position,new Q4(0,(float)Math.Sin(yaw*.5),0,(float)Math.Cos(yaw*.5)),t.Scale,spawnMethod);
   if(!Exists(w,id)||idSlots.ContainsKey(id))throw new Exception("Tek meyve oluşturulamadı");
   slotIds[slot]=id;idSlots[id]=slot;shownAt[id]=currentFrame;modelSlots[id]=slot;
   if(rain){RainUnits++;RainModels++;LastRainOrigin=start;if(animate){rainFlying++;falling[id]=new Fall{Rain=true,Start=start,End=end,At=waveAt<0?rainAt:waveAt,Yaw=yaw,Rotation=rotation,Scale=scale,NativeScale=t.Scale,NativeRotation=new Q4(0,(float)Math.Sin(yaw*.5),0,(float)Math.Cos(yaw*.5))};fallUpdates.Enqueue(id);}}
   return id;
  }
  static void DisplayColumn(IntPtr w,int c){
   if(rainFloor.ContainsKey(c))return; // This column is visibly arriving, not a solid invisible wall.
   int h=volume.Height(c);
   int first=volume.VisibleStart(c);
   for(int l=0;l<first;l++){
    int id;if(slotIds.TryGetValue(volume.Key(c,l),out id)&&!falling.ContainsKey(id))Despawn(w,id);
   }
   // The complete visible skin, including cut sides, stays resident globally.
   // Only fully covered interiors are omitted; approach never reveals a shell.
   for(int l=first;l<h;l++)Present(w,volume.Key(c,l));
  }
  public static void SetView(IntPtr camera,V3 eye){viewCamera=camera;lastEye=eye;}
  static bool IsInView(int slot){
   if(viewCamera==IntPtr.Zero)return false;
   var point=AntFastInterop.Project(viewCamera,volume.Position(slot));
   return point.Z>0&&point.X>=0&&point.X<=viewWidth&&point.Y>=0&&point.Y<=viewHeight;
  }
  static void ReserveWaiting(bool forward){
   long n=Math.Min(waiting+seedWaiting,Math.Max(0,FieldCapacity-total));if(n<=0)return;
   long queued=Math.Min(waiting,n);waiting-=queued;seedWaiting-=n-queued;total+=n;pendingAdd+=queued;pendingSeedAdd+=n-queued;
   if(forward)pendingForwardAdd+=queued;
  }
  static void RefillFromWaiting(){if(pendingRemove==0)ReserveWaiting(true);}
  public static void Add(int n){
   if(n<0)throw new ArgumentOutOfRangeException("n");
   if(waiting>long.MaxValue-FieldCapacity-n)throw new Exception("Bekleyen meyve kapasitesi dolu; eylem sırada korundu");
   RefillFromWaiting();
   long room=Math.Min(n,FieldCapacity-total);
   total+=room;pendingAdd+=room;waiting+=n-room;
  }
  public static void Remove(int n){pendingRemove=checked(pendingRemove+Math.Max(0,n));if(removalColumns==null&&volume!=null)removalColumns=volume.ColumnsOutward(lastCenter).GetEnumerator();}
  // ONE independently positioned slot, ONE mouthful, ONE counter decrement.
  static int Take(int slot,int limit,bool own,bool countEaten){if(limit<=0||volume==null||!volume.TakeOne(slot))return 0;total--;if(countEaten)eaten++;if(own)AntDigestion.Store(1);RefillFromWaiting();return 1;}
  static void Collapse(int removed){
   int c=removed/AntFruitVolume.Stride,l=removed%AntFruitVolume.Stride,h=volume.Height(c);var w=World;
   float now=U.Time;
   for(int above=l+1;above<=h;above++){int oldSlot=volume.Key(c,above),id;if(!slotIds.TryGetValue(oldSlot,out id))continue;slotIds.Remove(oldSlot);int next=oldSlot-1;slotIds[next]=id;idSlots[id]=next;
    int originalSlot=modelSlots[id];var model=ModelFor(originalSlot);double yaw=Yaw(originalSlot);
    V3 end=RootPosition(next,model,yaw);Fall fall;
    if(falling.TryGetValue(id,out fall)){fall.End=end;continue;}
    falling[id]=new Fall{Start=RootPosition(oldSlot,model,yaw),End=end,At=now,Yaw=yaw,
     Rotation=Floats(new[]{0f,(float)Math.Sin(yaw*.5),0f,(float)Math.Cos(yaw*.5)}),Scale=model.Scale.Bytes(),NativeScale=model.Scale,NativeRotation=new Q4(0,(float)Math.Sin(yaw*.5),0,(float)Math.Cos(yaw*.5))};
    fallUpdates.Enqueue(id);
   }
   RevealAfterDrop(w,c);
   AntMoundSurface.MarkDirty();
  }
  static void SettleSlopes(IntPtr w,float now){
   if(initializing||settleColumns.Count==0)return;
   var clock=Stopwatch.StartNew();int work=Math.Min(settleColumns.Count,256);
   while(work-->0){
    int c=settleColumns.Dequeue();settleQueued[c]=false;
    if(rainFloor.ContainsKey(c)){QueueSlope(c);continue;}
    int low=c;foreach(int n in volume.Neighbours(c))if(volume.Height(n)<volume.Height(low))low=n;
    if(rainFloor.ContainsKey(low)){QueueSlope(c);continue;}
    int h=volume.Height(c),id,source=volume.Key(c,Math.Max(0,h-1));
    if(low==c||h<=volume.Height(low)+2)continue;
    if(!slotIds.TryGetValue(source,out id)){Mark(c);QueueSlope(c);continue;}
    if(falling.ContainsKey(id)){QueueSlope(c);continue;}
    int destination=volume.Key(low,volume.Height(low));
    if(!volume.SlideOne(c,low))continue;
    var model=ModelFor(modelSlots[id]);double yaw=Yaw(modelSlots[id]);
    V3 start=RootPosition(source,model,yaw),end=RootPosition(destination,model,yaw);
    slotIds.Remove(source);slotIds[destination]=id;idSlots[id]=destination;
    falling[id]=new Fall{Start=start,End=end,At=now,Yaw=yaw,NativeScale=model.Scale,NativeRotation=new Q4(0,(float)Math.Sin(yaw*.5),0,(float)Math.Cos(yaw*.5))};fallUpdates.Enqueue(id);
    RevealAfterDrop(w,c);MarkAround(low);QueueSlope(low);AntMoundSurface.MarkDirty();
    if(clock.ElapsedMilliseconds>=2)break;
   }
  }
  public static void Reset(bool clearWaiting=false){
   if(removalColumns!=null){removalColumns.Dispose();removalColumns=null;}
   eaten=0;total=StartFruit;seedWaiting=0;searchCursor=0;waiting+=pendingAdd+pendingRainUnits;pendingRainUnits=pendingForwardAdd=0;pendingAdd=pendingSeedAdd=pendingRemove=0;
   if(clearWaiting){waiting=0;AntWaitingFruit.Clear();}
   var w=World;foreach(int id in new List<int>(idSlots.Keys))Despawn(w,id);fallUpdates.Clear();rainFlying=0;
   float ground=volume==null?0:volume.Ground;volume=new AntFruitVolume(total);volume.Ground=ground;AntMoundSurface.Bind(volume);MarkAll();ReserveWaiting(false);
  }
  public static void Tick(V3 center){
   lastCenter=center;
   currentNow=U.Time;currentFrame=U.Frame;
   var w=World;if(w==IntPtr.Zero||volume==null)return;
   try{
    // No player-distance promotion: exposed sides remain visible everywhere.
    if(dirty.Count>0&&pendingRemove==0){
     var clock=Stopwatch.StartNew();int columns=0;
     while(dirty.Count>0&&columns++<8192){
      int c=dirty.Peek();DisplayColumn(w,c);dirty.Dequeue();queued[c]=false;
      if(clock.ElapsedMilliseconds>=(initializing?12:3))break;
     }
    }
    AntMoundSurface.Tick(center);
    if(initializing&&dirty.Count==0){
     AntVacuumEffects.Prewarm();
     if(DrawnCount<slotIds.Count)N.Call(w,"DrawAllDormant");
     initializing=false;N.Log("ANT_SINGLE_FRUIT_SURFACE_READY sameScaleModels="+slotIds.Count+" drawn="+DrawnCount+" positioned="+volume.Count);
    }
    if(pendingRemove>0&&pendingAdd+pendingSeedAdd>0){
     long n=Math.Min(pendingRemove,pendingAdd+pendingSeedAdd),seed=Math.Min(n,pendingSeedAdd);
     pendingRemove-=n;pendingSeedAdd-=seed;pendingAdd-=n-seed;
     pendingForwardAdd=Math.Min(pendingForwardAdd,pendingAdd);
     AntWaitingFruit.Consume(n-seed);total-=n;
     CloseRefill();
    }
    if(pendingRemove>0&&volume.Count>0){
     if(removalColumns==null)removalColumns=volume.ColumnsOutward(center).GetEnumerator();
     var removeClock=Stopwatch.StartNew();int checkedColumns=0;
     while(pendingRemove>0&&volume.Count>0){
      if(++checkedColumns%32==0&&removeClock.ElapsedMilliseconds>=6)break;
      if(!removalColumns.MoveNext()){removalColumns.Dispose();removalColumns=volume.ColumnsOutward(center).GetEnumerator();break;}
      int c=removalColumns.Current,h=volume.Height(c);
      if(rainFloor.ContainsKey(c))continue;
      if(h>0){int n=volume.RemoveTop(c,(int)Math.Min(h,pendingRemove));pendingRemove-=n;total-=n;
       for(int l=h-n;l<h;l++){int id;if(slotIds.TryGetValue(volume.Key(c,l),out id))Despawn(w,id);}
       // The bounded global dirty queue publishes the final cut after this
       // bulk job, independent of player approach. Do not rebuild temporary
       // interior walls while neighbouring columns are still being deleted.
       MarkAround(c);QueueSlope(c);foreach(int other in volume.Neighbours(c))QueueSlope(other);AntMoundSurface.MarkDirty();
      }
      // Bound frame work by elapsed time, rather than an arbitrarily slow
      // 64-column quota. Nearby fruit disappears first, without a whole-field scan.
     }
    }
    if(pendingRemove==0&&removalColumns!=null){removalColumns.Dispose();removalColumns=null;}
    if(total==0)pendingRemove=0;
    RefillFromWaiting();
    float now=U.Time;
    if(!initializing&&PendingAdd>0&&now>=nextRain){
     nextRain=now+.008f;var rainClock=Stopwatch.StartNew();
     if((rainPatches.Count==0||refillColumns!=null)&&pendingRemove==0){
      if(refillColumns==null){
       long direct=pendingAdd-pendingForwardAdd+pendingSeedAdd;
       refillFromOverflow=direct==0;refillLeft=refillFromOverflow?pendingForwardAdd:direct;
       if(refillLeft>0){
        currentRainFocus=RainFocus(refillFromOverflow);rainAt=now;refillRadius=18f;
        // Publish a nearby shower first, then grow this same soft mound only
        // as much as its accepted quantity requires. Direct gifts and overflow
        // use the same near-player path; neither silently jumps to the centre.
        refillColumns=volume.SpreadRefill(Math.Min(refillLeft,20000),currentRainFocus,refillRadius).GetEnumerator();
       }
      }
      int visited=0;
      while(refillColumns!=null&&refillLeft>0){
       if(!refillColumns.MoveNext()){
        refillColumns.Dispose();
        float limit=AntFruitVolume.OuterRadius*2+4;
        if(refillRadius>=limit){refillColumns=null;refillLeft=0;break;}
        refillRadius=Math.Min(limit,Math.Max(AntRainRules.LandingRadius(refillLeft),refillRadius*1.65f));
        refillColumns=volume.SpreadRefill(refillLeft,currentRainFocus,refillRadius).GetEnumerator();
        // Building the next landing plan is deferred to the next slice too.
        // This bounds a depleted/edge-of-garden search instead of chaining
        // multiple whole-area plans in one frame.
        if(rainClock.Elapsed.TotalMilliseconds>=2.5)break;
        continue;
       }
       var share=refillColumns.Current;int c=share.Column,old=volume.Height(c);
       // Publish the earlier layer before revisiting a column in the outer pass.
       if(share.Amount==0||rainFloor.ContainsKey(c)){
        if((c<0||++visited%64==0)&&rainClock.Elapsed.TotalMilliseconds>=2.5)break;
        continue;
       }
       int added=volume.RefillMoundColumn(c,(int)Math.Min(refillLeft,share.Amount),share.Extra);
       if(added>0){
        long seeds=refillFromOverflow?0:Math.Min(pendingSeedAdd,added);
        pendingSeedAdd-=seeds;pendingAdd-=added-seeds;if(refillFromOverflow)pendingForwardAdd-=added;
        refillLeft-=added;pendingRainUnits+=added;rainPatches.Enqueue(new RainPatch{Column=c,Before=old,Amount=added,At=rainAt});rainFloor[c]=old;
       }
       if(++visited%128==0&&rainClock.Elapsed.TotalMilliseconds>=2.5)break;
      }
      if(refillLeft==0)CloseRefill();
     }
     // Show interleaved slices as they are prepared, on one gravity clock.
     // Later slices are already landing; the same wave never restarts.
     if(rainPatches.Count>0){
      int columns=0,models=0;
      while(rainPatches.Count>0){
       var patch=rainPatches.Peek();int c=patch.Column;
       int first=Math.Max(patch.Before,volume.VisibleStart(c));
       if(patch.NextLayer<0)patch.NextLayer=volume.Height(c)-1;
       // Top-first publication makes the shower visible immediately. A large
       // cut-side column is resumable and cannot exceed one frame's model budget.
       while(patch.NextLayer>=first){
        Present(w,volume.Key(c,patch.NextLayer--),true,patch.At);models++;
        if(models>=1024||(models%16==0&&rainClock.Elapsed.TotalMilliseconds>=4.5))break;
       }
       if(patch.NextLayer>=first)break;
       int topId;if(first>=volume.Height(c)||slotIds.TryGetValue(volume.Key(c,volume.Height(c)-1),out topId)&&!falling.ContainsKey(topId))rainFloor.Remove(c);
       rainPatches.Dequeue();pendingRainUnits-=patch.Amount;AntWaitingFruit.Consume(patch.Amount);
       MarkAround(c);QueueSlope(c);AntMoundSurface.MarkDirty();
       if(models>=1024||(++columns%8==0&&rainClock.Elapsed.TotalMilliseconds>=4.5))break;
      }
     }
    }
    if(PendingAdd==0&&refillColumns!=null){refillColumns.Dispose();refillColumns=null;}
    if(pendingRemove==0)SettleSlopes(w,now);
    if(falling.Count==0)return;
    var fallClock=Stopwatch.StartNew();int work=Math.Min(fallUpdates.Count,4096);
    while(work-->0){
     int id=fallUpdates.Dequeue();Fall fall;if(!falling.TryGetValue(id,out fall))continue;
     float height=Math.Max(.001f,fall.Start.Y-fall.End.Y),elapsed=now-fall.At;
     float vertical=Math.Min(1,4.905f*elapsed*elapsed/height);
     float travel=(float)Math.Sqrt(vertical);
     V3 p=fall.Rain?AntRainRules.FallPosition(fall.Start,fall.End,elapsed):fall.Start+(fall.End-fall.Start)*travel;
     if(!fall.Rain)p.Y=fall.Start.Y+(fall.End.Y-fall.Start.Y)*vertical;
     Q4 rotation=fall.NativeRotation;
     if(vertical<1){
      float lean=(float)Math.Sin(Math.PI*travel)*Math.Min(.65f,height)*.5f;
      float roll=(float)Math.Sin(lean),face=(float)Math.Cos(lean);
      float yawSin=(float)Math.Sin(fall.Yaw*.5),yawCos=(float)Math.Cos(fall.Yaw*.5);
      rotation=new Q4(yawSin*roll,yawSin*face,yawCos*roll,yawCos*face);
     }
     bool moved=relocate(w,id,p,rotation,fall.NativeScale,relocateMethod)!=0;
     if(moved&&vertical>=1){if(fall.Rain)rainFlying--;falling.Remove(id);int slot;if(idSlots.TryGetValue(id,out slot)){int c=slot/AntFruitVolume.Stride;if(fall.Rain&&slot%AntFruitVolume.Stride==volume.Height(c)-1){rainFloor.Remove(c);AntMoundSurface.MarkDirty();}Mark(c);}}
     else{fallUpdates.Enqueue(id);if(!moved&&vertical>=1&&!fall.ReportedFailure){fall.ReportedFailure=true;N.Log("Meyve inişi yeniden deneniyor: "+id);}}
     if(fallClock.ElapsedMilliseconds>=3)break;
    }
    // No periodic whole-mountain scans or camera-dependent spawning. Every
    // visible surface record stays put until eaten or explicitly removed.
   }catch(Exception e){if(U.Time>=nextError){nextError=U.Time+2;N.Log("Single fruit queue: "+e.Message);}}
  }
  static bool EatItemCore(IntPtr item,bool own,bool vacuum,V3 helperMouth=new V3(),int checkedSlot=-1,int batchFrame=-1){
   // The synchronous player batch already sampled input and the frame in Eat.
   // Native single-item callbacks still check input independently.
   if(item==IntPtr.Zero||(own&&batchFrame<0&&!AntGame.IsCollecting))return false;int id=N.Int(AntFastInterop.Zero(itemId,item)),slot;
   int frame=batchFrame<0?U.Frame:batchFrame,visibleFrame;
   if(initializing||!idSlots.TryGetValue(id,out slot)||rainFloor.ContainsKey(slot/AntFruitVolume.Stride)||!volume.IsExposed(slot)||!shownAt.TryGetValue(id,out visibleFrame)||frame-visibleFrame<2||falling.ContainsKey(id)||N.Bool(AntFastInterop.Zero(itemConsumed,item))||(own&&AntDigestion.Free<=inFlight))return false;
   if(own){if(slot!=checkedSlot&&!volume.ClearSight(lastEye,slot))return false;if(biteFrame!=frame){biteFrame=frame;frameBites=0;}if(frameBites>=AntProgression.PlayerBiteAmount(AntGame.Level,AntDigestion.TotalEaten))return false;}
   bool reserved=false;
   if(own&&vacuum&&!AntVacuumEffects.TryStart(item,delegate(){if(!reserved)return;reserved=false;inFlight--;total--;eaten++;AntDigestion.StoreReserved();RefillFromWaiting();}))return false;
   if(!own&&vacuum&&!AntVacuumEffects.TryStartTo(item,helperMouth,null))return false;
   // Column collapse is owned here; waking thousands of native rigid bodies
   // through ReleaseFoodOnTop was the main CPU/physics spike.
   var w=World;suppress++;try{bool gone=NativeDespawn(w,id);if(!gone&&Exists(w,id))return false;Forget(id);
    if(own&&vacuum){if(!volume.TakeOne(slot))return false;reserved=true;inFlight++;}else if(Take(slot,1,own,true)==0)return false;
    if(own)frameBites++;Collapse(slot);return true;
   }finally{suppress--;}
  }
  public static bool EatItem(IntPtr item,bool vacuum=false){
   if(item==IntPtr.Zero||viewCamera==IntPtr.Zero)return false;
   int slot;if(!idSlots.TryGetValue(N.Int(N.Call(item,"get_InstanceId")),out slot))return false;
   ReadScreenSize();return IsInView(slot)&&EatItemCore(item,true,vacuum);
  }
  static void ReadScreenSize(){viewWidth=N.Int(N.Call(viewCamera,"get_pixelWidth"));viewHeight=N.Int(N.Call(viewCamera,"get_pixelHeight"));}
  // A helper keeps its search cursors across empty patches. Neither the local
  // spiral nor the global fallback can turn into a whole-garden frame scan.
  public sealed class HelperTargetSearch {
   public const int MaxColumnsPerSlice=2048;
   AntFruitVolume field;V3 origin;int localCursor,columnCursor;
   public int Visited {get;private set;}
   public HelperTargetSearch(int seed){columnCursor=Math.Max(0,seed);}
   public bool Find(AntFruitVolume garden,V3 center,float minTravel,int budget,Func<int,bool> valid,Stopwatch clock,out int target){
    target=-1;Visited=0;if(garden==null||garden.Count==0||budget<=0)return false;
    if(field!=garden){field=garden;origin=center;localCursor=0;columnCursor%=garden.Columns;}
    var moved=center-origin;if(moved.X*moved.X+moved.Z*moved.Z>4){origin=center;localCursor=0;}
    int limit=Math.Min(MaxColumnsPerSlice,budget);float best=float.MaxValue;bool roaming=false;
    for(int visit=0;visit<limit;visit++){
     if(clock!=null&&clock.Elapsed.TotalMilliseconds>=3)break;
     int column;
     if(visit<128){column=HelperColumn(garden,origin,localCursor);localCursor=(localCursor+1)%1089;}
     else{column=columnCursor;columnCursor=(columnCursor+1)%garden.Columns;}
     Visited++;int height=garden.Height(column);if(height<=0)continue;
     int slot=garden.Key(column,height-1);if(!garden.Contains(slot)||(valid!=null&&!valid(slot)))continue;
     var d=garden.Position(slot)-center;float square=d.X*d.X+d.Z*d.Z;bool onward=square>=minTravel*minTravel;
     // Prefer an occupied point beyond our feet; an underfoot fruit remains a
     // valid last resort when it is the only work left, never an empty column.
     if(target<0||onward&&!roaming||onward==roaming&&square<best){target=slot;best=square;roaming=onward;}
    }
    return target>=0;
   }
  }
  static int HelperColumn(AntFruitVolume garden,V3 center,int index){
   int x=0,z=0;
   if(index>0){int ring=(int)Math.Ceiling((Math.Sqrt(index+1)-1)/2),edge=2*ring,offset=(2*ring+1)*(2*ring+1)-1-index;
    if(offset<edge){x=ring-offset;z=-ring;}else if(offset<2*edge){x=-ring;z=-ring+offset-edge;}else if(offset<3*edge){x=-ring+offset-2*edge;z=ring;}else{x=ring;z=ring-offset+3*edge;}}
   int row=(int)Math.Round((center.Z-AntFruitVolume.CenterZ)/(AntFruitVolume.Spacing*.8660254f));
   int col=(int)Math.Round(center.X/AntFruitVolume.Spacing-((row&1)*.5f));row+=z;col+=x;
   return garden.ColumnAt((col+((row&1)*.5f))*AntFruitVolume.Spacing,row*AntFruitVolume.Spacing*.8660254f+AntFruitVolume.CenterZ);
  }
  static readonly Func<int,bool> helperTargetValid=IsHelperTargetValid;
  public static bool IsHelperTargetValid(int slot){
   if(volume==null||initializing||!volume.Contains(slot)||!volume.IsExposed(slot)||rainFloor.ContainsKey(slot/AntFruitVolume.Stride))return false;
   int id,at;return slotIds.TryGetValue(slot,out id)&&shownAt.TryGetValue(id,out at)&&currentFrame-at>=2&&!falling.ContainsKey(id);
  }
  public static bool TryHelperTarget(HelperTargetSearch search,V3 center,Stopwatch clock,out int slot){return search.Find(volume,center,.75f,HelperTargetSearch.MaxColumnsPerSlice,helperTargetValid,clock,out slot);}
  public static V3 HelperTargetPosition(int slot){return volume.Position(slot);}
  // This is a helper-only bounded intake. It shares the real reservation,
  // animation/despawn/collapse/count path, but never the player's camera test.
  public static int EatHelperTargets(V3 center,float radius,int budget,ref int cursor,Stopwatch clock,V3 mouth){
   if(volume==null||initializing||volume.Count==0||budget<=0||radius<=0||float.IsNaN(radius)||float.IsInfinity(radius))return 0;
   radius=Math.Min(36f,radius);int span=(int)Math.Ceiling(radius/(AntFruitVolume.Spacing*.8660254f))+2,side=span*2+1,cells=side*side;
   cursor=Math.Max(0,cursor)%cells;int done=0,limit=Math.Min(256,budget);float square=radius*radius;IntPtr world=IntPtr.Zero;
   for(int visit=0;visit<Math.Min(256,cells)&&done<limit;visit++){
    if(clock!=null&&clock.Elapsed.TotalMilliseconds>=3)break;
    int column=HelperColumn(volume,center,cursor);cursor=(cursor+1)%cells;int height=volume.Height(column);if(height<=0)continue;
    int first=Math.Max(volume.ExposedStart(column),(int)Math.Floor((center.Y-radius-volume.Ground)/AntFruitVolume.Rise-.5f));
    for(int layer=Math.Max(0,first);layer<height;layer++){
     if(clock!=null&&clock.Elapsed.TotalMilliseconds>=3)return done;
     int slot=volume.Key(column,layer);if(!IsHelperTargetValid(slot))continue;
     var d=volume.Position(slot)-center;if(d.X*d.X+d.Y*d.Y+d.Z*d.Z>square)continue;
     if(world==IntPtr.Zero){world=World;if(world==IntPtr.Zero)return done;}
     int id;if(!slotIds.TryGetValue(slot,out id))continue;
     var item=AntFastInterop.Integer(materialize,world,id);
     if(EatItemCore(item,false,true,mouth,slot)){done++;break;}
     AntFastInterop.Integer(dematerialize,world,id);
    }
   }
   return done;
  }
  public static int Eat(V3 center,float radius,int budget,bool own=true,bool vacuum=false,V3 helperMouth=new V3()){
   if(volume==null||initializing||budget<=0||(own&&!AntGame.IsCollecting))return 0;var w=World;if(w==IntPtr.Zero)return 0;int done=0;
   float r=Math.Min(own?AntProgression.MaxVacuumRadius:36f,radius);var intakeClock=own?Stopwatch.StartNew():null;
   int limit=Math.Min(AntProgression.MaxBitePerTick,budget);
   if(own){
    limit=Math.Min(limit,AntDigestion.Free-inFlight);
    if(vacuum)limit=Math.Min(limit,AntVacuumEffects.Available);
    if(limit<=0)return 0;
   }
   int checkLimit=Math.Max(192,limit*4);
   candidates.Reset(checkLimit);int frame=U.Frame;AntVacuumView visible=new AntVacuumView();
   if(own){if(viewCamera==IntPtr.Zero)return 0;var cameraTransform=U.Transform(viewCamera);ReadScreenSize();visible=new AntVacuumView{Eye=lastEye,Forward=Vec(N.Call(cameraTransform,"get_forward")),Right=Vec(N.Call(cameraTransform,"get_right")),Up=Vec(N.Call(cameraTransform,"get_up")),TanY=(float)Math.Tan(AntMovement.FixedFov*Math.PI/360)};visible.TanX=visible.TanY*Math.Max(1,viewWidth)/(float)Math.Max(1,viewHeight);}
   IEnumerable<int> nearby;
   if(own&&r>12f){
    searchSlots.Clear();foreach(int slot in volume.ExposedNear(center,10f))searchSlots.Add(slot);
    V3 moved=center-searchCenter;if(moved.X*moved.X+moved.Z*moved.Z>64f){searchCursor=0;searchCenter=center;}
    volume.AppendExposedSlice(center,r,4096,ref searchCursor,searchSlots,10f);nearby=searchSlots;
   }else nearby=volume.ExposedNear(center,r);
   foreach(int slot in nearby){
    int id,at;if(!slotIds.TryGetValue(slot,out id)||!shownAt.TryGetValue(id,out at)||frame-at<2||falling.ContainsKey(id))continue;
    V3 position=volume.Position(slot);if(own&&!visible.Contains(position))continue;
    V3 d=position-center;candidates.Offer(id,d.X*d.X+d.Y*d.Y+d.Z*d.Z);
   }
   candidates.Sort();
   for(int index=0;index<candidates.Count;index++){var candidate=candidates[index];if(done>=limit||(own&&AntDigestion.Free<=inFlight)||(done>0&&own&&intakeClock.ElapsedMilliseconds>=3))break;int slot;if(!idSlots.TryGetValue(candidate.Id,out slot)||!volume.IsExposed(slot)||falling.ContainsKey(candidate.Id))continue;
    if(own&&(!volume.ClearSight(lastEye,slot)||!IsInView(slot)))continue;
    // Never call Present here: an invisible slot cannot become an instant meal.
    var item=AntFastInterop.Integer(materialize,w,candidate.Id);if(EatItemCore(item,own,vacuum,helperMouth,slot,frame))done++;else AntFastInterop.Integer(dematerialize,w,candidate.Id);
   }return done;
  }
 }
}

