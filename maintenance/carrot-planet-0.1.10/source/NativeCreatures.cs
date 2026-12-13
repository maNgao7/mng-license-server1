using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Threading;
using N=TikMnG.Carrot.NativeRuntime;
using A=TikMnG.Carrot.NativeRuntime.Arg;

namespace TikMnG.Carrot {
 // Unity 6000.6.8f1 / metadata108. This binary calls the carrot bomber Boomer,
 // not Mimic. Main calls Install once from Bootstrap, Reset at world exit, and
 // Spawn only after accepting a NEW manual action. Receipts remain Main's job.
 // Combined planting and its boomers share a shield for their native crop slots.
 public static class NativeCreatures {
  public const byte NativeKind=0; // WildKind.Boomer; Wanderer=1, Clover=2
  public const int Capacity=3; // native Wildlife.Spawn(force:false) boomer cap
  public sealed class Result {
   public bool Success {get;internal set;}
   public string Message {get;internal set;}
   public int NativeId {get;internal set;}
  }
  public sealed class PlantingShield {
   readonly HashSet<int> planted=new HashSet<int>();
   readonly bool recoveredWithoutPositions;
   public PlantingShield(bool recoveredWithoutPositions=false){this.recoveredWithoutPositions=recoveredWithoutPositions;}
   public void Record(int index){if(!recoveredWithoutPositions)planted.Add(index);}
   internal void Forget(int index){planted.Remove(index);}
   internal bool Protects(int index){return recoveredWithoutPositions||planted.Contains(index);}
  }
  // Vector3 is passed by address in this Windows x64 IL2CPP ABI (12 bytes).
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
  delegate IntPtr SpawnFn(IntPtr self,byte kind,IntPtr dir,IntPtr target,byte force,IntPtr method);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
  delegate byte TickFn(IntPtr self,IntPtr creature,float dt,IntPtr method);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
  delegate void ExplodeFn(IntPtr self,IntPtr creature,IntPtr method);
  static SpawnFn spawnHook,originalSpawn;
  static TickFn tickHook,originalTick;
  static ExplodeFn explodeHook,originalExplode;
  static IntPtr contentType,worldType,ownerWorld,ownerWild;
  static readonly Dictionary<int,IntPtr> manual=new Dictionary<int,IntPtr>();
  static readonly Dictionary<IntPtr,PlantingShield> shields=new Dictionary<IntPtr,PlantingShield>();
  [ThreadStatic] static PlantingShield currentBlast;
  [ThreadStatic] static bool explicitSpawn;
  public static long AmbientSuppressed {get;private set;}
  static int thread,errors;
  public static bool Installed {get{return originalSpawn!=null&&originalTick!=null&&originalExplode!=null;}}
  public static long ProtectedHits {get;private set;}
  static void MainThread() {
   int current=Thread.CurrentThread.ManagedThreadId;
   Interlocked.CompareExchange(ref thread,current,0);
   if(thread!=current)throw new InvalidOperationException("Yaratık yalnız Unity ana iş parçacığında çağrılabilir.");
  }
  static T Bind<T>(IntPtr pointer) where T:class {
   if(pointer==IntPtr.Zero)throw new InvalidOperationException("Yaratık native köprüsü kurulamadı.");
   return Marshal.GetDelegateForFunctionPointer(pointer,typeof(T)) as T;
  }
  // Install may run on the existing bootstrap thread; no scene/native gameplay
  // calls occur here. Root the delegates for the whole lifetime of the detours.
  public static void Install() {
   if(Installed)return;
   var wild=N.Class("CarrotPlanet.dll","CarrotPlanet","Wildlife");
   contentType=N.Class("CarrotPlanet.dll","CarrotPlanet.Net","NetContent");
   worldType=N.Class("CarrotPlanet.dll","CarrotPlanet.Net","NetWorld");
   N.Method(wild,"Spawn",4);N.Method(wild,"TickBoomer",2);N.Method(contentType,"OnBoomerExploded",1);
   IntPtr old;
   // Explicit actions keep native Wake/Run/Fuse/Blast. Random harvest boomers
   // are suppressed at the spawn boundary; native movement/blasts stay intact.
   if(originalTick==null){tickHook=TickBoomer;Doorstop.Entrypoint.Hook(N.MethodPointer(wild,"TickBoomer",2),tickHook,out old);originalTick=Bind<TickFn>(old);}
   if(originalSpawn==null){spawnHook=OnSpawn;Doorstop.Entrypoint.Hook(N.MethodPointer(wild,"Spawn",4),spawnHook,out old);originalSpawn=Bind<SpawnFn>(old);}
   if(originalExplode==null){explodeHook=Explode;Doorstop.Entrypoint.Hook(N.MethodPointer(contentType,"OnBoomerExploded",1),explodeHook,out old);originalExplode=Bind<ExplodeFn>(old);}
  }
  public static void Reset() {
   MainThread();ownerWorld=ownerWild=IntPtr.Zero;manual.Clear();shields.Clear();currentBlast=null;
  }
  static void Explode(IntPtr self,IntPtr creature,IntPtr method){
   var previous=currentBlast;
   PlantingShield shield;
   currentBlast=shields.TryGetValue(creature,out shield)?shield:null;
   try{originalExplode(self,creature,method);}finally{currentBlast=previous;}
  }
  internal static bool ProtectsFromCurrentBlast(int index){
   if(currentBlast==null||!currentBlast.Protects(index))return false;
   ProtectedHits++;
   return true;
  }
  internal static void ForgetProtectedPlot(int index){
   foreach(var shield in shields.Values)shield.Forget(index);
  }
  static int Id(IntPtr creature){return BitConverter.ToInt32(N.ReadField(creature,"Id",4),0);}
  static bool IsManual(IntPtr wild,IntPtr creature) {
   IntPtr expected;
   return wild==ownerWild&&creature!=IntPtr.Zero&&manual.TryGetValue(Id(creature),out expected)&&expected==creature;
  }
  static IntPtr OnSpawn(IntPtr self,byte kind,IntPtr dir,IntPtr target,byte force,IntPtr method) {
   if(kind==NativeKind&&force==0&&!explicitSpawn){AmbientSuppressed++;return IntPtr.Zero;}
   return originalSpawn(self,kind,dir,target,force,method);
  }
  static byte TickBoomer(IntPtr self,IntPtr creature,float dt,IntPtr method) {
   try {
    bool tracked=IsManual(self,creature);
    byte done=originalTick(self,creature,dt,method);
    if(done!=0&&tracked){manual.Remove(Id(creature));shields.Remove(creature);}
    return done;
   } catch(Exception e) {
    // Do not unwind managed exceptions through native code or run a stray attack.
    if(errors++<8)N.Log("Native creature tick: "+e.Message);
    return 1;
   }
  }
  static Result Reply(bool success,string message,int id) {
   return new Result{Success=success,Message=message,NativeId=id};
  }
  static int Count(IntPtr list) {
   if(list==IntPtr.Zero)throw new InvalidOperationException("Yerel yaratık listesi hazır değil.");
   int count=N.Int(N.Call(list,"get_Count"));
   if(count<0||count>256)throw new InvalidOperationException("Yerel yaratık sınırı geçersiz.");
   return count;
  }
  static IntPtr Created(IntPtr list,int before,int expectedId,IntPtr player) {
   // Authoritative evidence after a synchronous native call, including when the
   // native scream/feed callback throws AFTER its list insertion. Never replay it.
   if(Count(list)!=before+1)return IntPtr.Zero;
   IntPtr c=N.Call(list,"get_Item",A.I(before));
   if(c==IntPtr.Zero||Id(c)!=expectedId||N.ReadField(c,"Kind",1)[0]!=NativeKind||N.RefField(c,"Target")!=player)return IntPtr.Zero;
   return c;
  }
  public static Result Spawn(IntPtr player,IntPtr world,PlantingShield protection=null) {
   MainThread();IntPtr list=IntPtr.Zero,wild=IntPtr.Zero;int before=-1,expected=-1;bool attempted=false;
   try {
    if(!Installed)return Reply(false,"Yerel yaratık köprüsü kurulmamış; Install çağrılmalı.",-1);
    if(player==IntPtr.Zero||world==IntPtr.Zero||world!=N.Static(worldType,"get_Instance")||!N.Bool(N.Call(player,"get_IsHost")))
     return Reply(false,"Yaratık yalnız etkin yerel sunucuda çağrılabilir.",-1);
    IntPtr content=N.Static(contentType,"get_Instance");
    if(content==IntPtr.Zero)return Reply(false,"Yerel yaratık sistemi hazırlanıyor.",-1);
    wild=N.RefField(content,"_wild");
    if(wild==IntPtr.Zero)return Reply(false,"Yerel yaratık otomasyonu hazırlanıyor.",-1);
    if(ownerWorld!=world||ownerWild!=wild){manual.Clear();shields.Clear();ownerWorld=world;ownerWild=wild;}
    list=N.Call(wild,"get_All");before=Count(list);
    // Prune records by native identity; pointers from an old world are never used.
    var gone=new List<int>();
    foreach(var entry in manual)if(N.Call(wild,"Find",A.I(entry.Key))!=entry.Value)gone.Add(entry.Key);
    foreach(int id in gone){shields.Remove(manual[id]);manual.Remove(id);}
    if(manual.Count>=Capacity)return Reply(false,"Üç yerel yaratık zaten etkin; patlamalarını bekleyin.",-1);
    byte[] position=N.CopyUnboxed(N.Call(N.Call(player,"get_transform"),"get_position"),12);
    byte[] point=NativeHelpers.NearPoint(position); // first ring: 2 surface metres
    expected=BitConverter.ToInt32(N.ReadField(wild,"_nextId",4),0);
    attempted=true;
    bool previous=explicitSpawn;explicitSpawn=true;
    try{N.Call(wild,"Spawn",A.I(NativeKind),A.Bytes(point),A.Ref(player),A.B(false));}
    finally{explicitSpawn=previous;}
    IntPtr created=Created(list,before,expected,player);
    if(created==IntPtr.Zero)return Reply(false,"Yerel oyun yaratığı oluşturmadı; miktar tüketilmedi.",-1);
    manual[expected]=created;
    if(protection!=null)shields[created]=protection;
    // Native Wake -> Run -> Fuse -> OnBoomerExploded handles harvest, player
    // knockback, visuals/audio and removal. No fake blast or extra body impulse.
    return Reply(true,"Patlayan havuç yaratığı yakında çağrıldı.",expected);
   } catch(Exception e) {
    if(attempted&&list!=IntPtr.Zero) {
     try{IntPtr created=Created(list,before,expected,player);if(created!=IntPtr.Zero){manual[expected]=created;if(protection!=null)shields[created]=protection;return Reply(true,"Yerel yaratık çağrıldı; bildirim ayrıntısı okunamadı: "+e.Message,expected);}}catch{}
    }
    return Reply(false,"Yaratık çağrılamadı: "+e.Message,-1);
   }
  }
 }
}
