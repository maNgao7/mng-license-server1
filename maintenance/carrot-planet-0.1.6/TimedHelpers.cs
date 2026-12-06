using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Threading;
using N=TikMnG.Carrot.NativeRuntime;
using A=TikMnG.Carrot.NativeRuntime.Arg;

namespace TikMnG.Carrot {
 // Ephemeral native burrow docks, NOT physical BuildId.Dock pieces. Metadata108
 // SyncDocks only discovers pieces 7/8/9: ServerBuildBurrow alone creates NO
 // harvesting bot in this build. A native Dock(kind=Burrow/0) is the invisible
 // AI owner; SyncBots allocates the actual Bot and TickBot does all harvesting.
 // Nothing is inserted in NetWorld._burrows or NetLogistics._pieces, so neither
 // supports nor lifetimes enter native saves. Never manually allocate a Bot.
 public static class TimedHelpers {
  const int MaxLeases=10;
  sealed class Entry {
   public IntPtr World,Auto,Dock,Player;public UIntPtr Handle;
   public int DockId,BotId=-1,Seconds,SizeTier;public long Until,NextArea,NextZone;
   public string Avatar,Sender;public byte[] Point;
   public float Scale;public bool Removing,Started,PaymentBlocked;
   public IntPtr Transform,Query;public UIntPtr QueryHandle;public byte[] OriginalScale;
  }
  static readonly List<Entry> entries=new List<Entry>();
  static readonly Stopwatch clock=Stopwatch.StartNew();
  static Entry pending;
  static NativeHelpers.ActiveHelper[] snapshots=new NativeHelpers.ActiveHelper[0];
  static int thread,nextDock=-2000000000;
  static bool installed,ensuring,cleaning;
  static string installError;
  static IntPtr worldType,planetType,dockType;
  static IntPtr centersField;static float[][] centers;static int centerAt;
  static bool Centers(){
   var field=N.Static(N.Class("CarrotPlanet.dll","CarrotPlanet","CarrotField"),"get_Instance");if(field==IntPtr.Zero)return false;
   if(field!=centersField){centersField=field;int n=N.Int(N.Call(field,"get_SectorCount"));if(n<1||n>4096)throw new InvalidOperationException("Robot sektör sayısı geçersiz.");centers=new float[n][];centerAt=0;}
   var watch=Stopwatch.StartNew();int step=0;while(centerAt<centers.Length&&step++<32&&watch.Elapsed.TotalMilliseconds<1.5){var p=N.CopyUnboxed(N.Call(field,"SectorCenter",A.I(centerAt)),12);centers[centerAt++]=new[]{BitConverter.ToSingle(p,0),BitConverter.ToSingle(p,4),BitConverter.ToSingle(p,8)};}
   return centerAt==centers.Length;
  }
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate void VoidFn(IntPtr self,IntPtr method);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate int IntFn(IntPtr method);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate void BotFn(IntPtr self,IntPtr field,IntPtr bot,float speed,int bin,float dt,IntPtr method);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate IntPtr OnePtr(IntPtr value);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate IntPtr IteratorFn(IntPtr type,ref IntPtr iterator);
  [DllImport("kernel32",CharSet=CharSet.Ansi)]static extern IntPtr GetProcAddress(IntPtr module,string name);
  static VoidFn syncHook,oldSync;
  static IntFn botCount;
  static BotFn botHook,oldBot;
  static OnePtr objectNew,className;
  static IteratorFn nestedTypes;
  static void MainThread() {
   int current=Thread.CurrentThread.ManagedThreadId;Interlocked.CompareExchange(ref thread,current,0);
   if(thread!=current)throw new InvalidOperationException("Süreli robot yalnız Unity ana iş parçacığında çağrılabilir.");
  }
  static T Bind<T>(IntPtr pointer) where T:class {
   if(pointer==IntPtr.Zero)throw new InvalidOperationException("Süreli robot native API'si eksik.");
   return Marshal.GetDelegateForFunctionPointer(pointer,typeof(T)) as T;
  }
  static IntPtr Attach(IntPtr type,string name,int count,Delegate hook){IntPtr old;Doorstop.Entrypoint.Hook(N.MethodPointer(type,name,count),hook,out old);return old;}
  public static void Install() {
   if(installed)return;if(installError!=null)throw new InvalidOperationException(installError);
   try {
    worldType=N.Class("CarrotPlanet.dll","CarrotPlanet.Net","NetWorld");
    planetType=N.Class("CarrotPlanet.dll","CarrotPlanet","Planet");
    IntPtr automation=N.Class("CarrotPlanet.dll","CarrotPlanet","Automation");
    var module=N.GetModuleHandle("GameAssembly.dll");
    objectNew=Bind<OnePtr>(GetProcAddress(module,"il2cpp_object_new"));
    className=Bind<OnePtr>(GetProcAddress(module,"il2cpp_class_get_name"));
    nestedTypes=Bind<IteratorFn>(GetProcAddress(module,"il2cpp_class_get_nested_types"));
    IntPtr it=IntPtr.Zero,c;
    while((c=nestedTypes(automation,ref it))!=IntPtr.Zero)if(Marshal.PtrToStringAnsi(className(c))=="Dock"){dockType=c;break;}
    if(dockType==IntPtr.Zero)throw new InvalidOperationException("Automation.Dock native tipi bulunamadı.");
    N.Method(dockType,".ctor",0);N.Method(automation,"SyncBots",0);
    N.Method(automation,"ReleaseAll",2);N.Method(automation,"Count",1);
    var stats=N.Class("CarrotPlanet.dll","CarrotPlanet","Stats");
    botCount=delegate(IntPtr method){return 1;};Attach(stats,"get_BotsPerBurrow",0,botCount);
    // Only leased bots receive 3x the ORIGINAL native speed parameter and an
    // unlimited bin. Existing user bots retain their speed/bin/physics.
    botHook=OnBot;oldBot=Bind<BotFn>(Attach(automation,"TickBot",5,botHook));
    syncHook=OnSync;oldSync=Bind<VoidFn>(Attach(automation,"SyncBots",0,syncHook));
    installed=true;
   } catch(Exception e){installError="Süreli robot kurulamadı: "+e.Message;throw;}
  }
  internal static float Speed(float original){return original*3f;}
  internal static bool ValidTier(int sizeTier){return sizeTier>=NativeHelpers.NormalTier&&sizeTier<=NativeHelpers.GiantTier;}
  internal static float ModelScale(bool large){return ModelScale(large?NativeHelpers.BigTier:NativeHelpers.NormalTier);}
  internal static float ModelScale(int sizeTier){
   switch(sizeTier){case NativeHelpers.NormalTier:return 1.5f;case NativeHelpers.BigTier:return 4f;case NativeHelpers.GiantTier:return 10f;default:throw new ArgumentOutOfRangeException("sizeTier");}
  }
  internal static float AreaRadius(float scale){return 2f*scale;}
  // Preserve the old tiers' budgets; giant covers 6.25x big's actual area.
  // The independent 1.5ms time budget still bounds native work per bot/tick.
  internal static int AreaLimit(int sizeTier){return sizeTier==NativeHelpers.GiantTier?1600:sizeTier==NativeHelpers.BigTier?256:64;}
  internal static bool ValidSeconds(int seconds){return seconds>=1&&seconds<=3600;}
  internal static bool ValidAvatar(string avatar) {
   if(string.IsNullOrEmpty(avatar))return true;
   if(avatar.Length!=64)return false;
   foreach(char c in avatar)if(!((c>='0'&&c<='9')||(c>='a'&&c<='f')||(c>='A'&&c<='F')))return false;
   return true;
  }
  static int Count(IntPtr list,int max) {
   if(list==IntPtr.Zero)throw new InvalidOperationException("Native robot listesi hazır değil.");
   int n=N.Int(N.Call(list,"get_Count"));if(n<0||n>max)throw new InvalidOperationException("Native robot listesi sınırı geçersiz.");return n;
  }
  static int FieldInt(IntPtr obj,string name){return BitConverter.ToInt32(N.ReadField(obj,name,4),0);}
  static bool Current(IntPtr world){return world!=IntPtr.Zero&&world==N.Static(worldType,"get_Instance");}
  static void Ensure(Entry e) {
   if(e.Removing)return;
   var docks=N.RefField(e.Auto,"_docks");var list=N.RefField(e.Auto,"_dockList");
   if(!N.Bool(N.Call(docks,"ContainsKey",A.I(e.DockId))))N.Call(docks,"Add",A.I(e.DockId),A.Ref(e.Dock));
   if(!N.Bool(N.Call(list,"Contains",A.Ref(e.Dock))))N.Call(list,"Add",A.Ref(e.Dock));
  }
  static Entry Owner(IntPtr auto,IntPtr bot) {
   int dock=FieldInt(bot,"Dock");foreach(var e in entries)if(e.Auto==auto&&e.DockId==dock&&!e.Removing)return e;return null;
  }
  static void OnBot(IntPtr self,IntPtr field,IntPtr bot,float speed,int bin,float dt,IntPtr method) {
   Entry e=null;
   try{e=Owner(self,bot);}catch(Exception error){N.Log("Timed bot identity: "+error.Message);return;}
   if(e==null){oldBot(self,field,bot,speed,bin,dt,method);return;}
   if(e.PaymentBlocked||(e.Started&&clock.ElapsedMilliseconds>=e.Until))return;
   oldBot(self,field,bot,Speed(speed),int.MaxValue,dt,method);
   // Native TickBot owns all reservations/damage/movement. Its real load is
   // transferred through native Put -> NativeEconomy -> wallet exactly once.
   try{Drain(e,bot);}catch(Exception error){e.PaymentBlocked=true;N.Log("Timed robot payment stopped: "+error.Message);}
  }
  static void Drain(Entry e,IntPtr bot) {
   int load=FieldInt(bot,"Load");if(load<=0)return;
   if(!NativeEconomy.Installed)throw new InvalidOperationException("Native ekonomi hazır değil; robot yükü korundu.");
   double before=N.Double(N.Call(N.RefField(e.World,"_bank"),"get_Value"));long sold=NativeEconomy.TotalSold;
   // From here an uncertain payment must NEVER be repeated automatically.
   e.PaymentBlocked=true;
   N.Call(e.Player,"Put",A.I(load),A.D((double)load));
   double after=N.Double(N.Call(N.RefField(e.World,"_bank"),"get_Value"));
   if(after-before!=(double)load||NativeEconomy.TotalSold-sold!=load)throw new InvalidOperationException("Robot yükünün cüzdana aktarımı doğrulanamadı; yük sıfırlanmadı ve otomatik tekrar durdu.");
   N.SetField(bot,"Load",BitConverter.GetBytes(0));N.SetField(bot,"Value",BitConverter.GetBytes(0d));e.PaymentBlocked=false;
  }
  static void OnSync(IntPtr self,IntPtr method) {
   // Restore only our invisible owners after native SyncDocks rebuilt its view,
   // BEFORE SyncBots can drop their reservations/load or allocate replacements.
   try {
    if(!ensuring&&!cleaning){ensuring=true;try{foreach(var e in entries)if(e.Auto==self&&!e.Removing)Ensure(e);}finally{ensuring=false;}}
   } catch(Exception error){N.Log("Timed helper owner: "+error.Message);}
   oldSync(self,method);
  }
  static NativeHelpers.Result Result(NativeHelpers.SpawnStatus status,string message,int bots=-1,int id=-1) {
   return new NativeHelpers.Result{Status=status,Message=message,Burrows=-1,Attempts=0,NativeBots=bots,NativeBotsTotal=-1,Distance=0};
  }
  static NativeHelpers.Result Confirm(Entry e) {
   Ensure(e);N.Call(e.Auto,"SyncBots");
   IntPtr bots=N.RefField(e.Auto,"_bots");int n=Count(bots,2048),matches=0;
   for(int i=0;i<n;i++) {
    var bot=N.Call(bots,"get_Item",A.I(i));
    if(bot!=IntPtr.Zero&&FieldInt(bot,"Dock")==e.DockId){matches++;e.BotId=FieldInt(bot,"Id");}
   }
   if(matches!=1)return Result(NativeHelpers.SpawnStatus.Pending,"Tek native robotun oluşması bekleniyor.",matches);
   if(!e.Started){e.Started=true;e.Until=clock.ElapsedMilliseconds+(long)e.Seconds*1000;}
   pending=null;RefreshSnapshots(e.World);
   string label=e.SizeTier==NativeHelpers.GiantTier?"Dev Yardım Robotu":e.SizeTier==NativeHelpers.BigTier?"Büyük Yardım Robotu":"Yardım Robotu";
   var reply=Result(NativeHelpers.SpawnStatus.Success,label+" "+e.Seconds+" saniye için çağrıldı; hız 3 kat.",1,e.BotId);
   reply.NativeBotsTotal=n;return reply;
  }
  public static NativeHelpers.Result Spawn(IntPtr world,IntPtr player,byte[] position,int seconds,string avatar,string sender,bool large=false) {
   return Spawn(world,player,position,seconds,avatar,sender,large?NativeHelpers.BigTier:NativeHelpers.NormalTier);
  }
  public static NativeHelpers.Result Spawn(IntPtr world,IntPtr player,byte[] position,int seconds,string avatar,string sender,int sizeTier) {
   MainThread();
   if(!ValidTier(sizeTier))return Result(NativeHelpers.SpawnStatus.Blocked,"Robot boyut kademesi 0, 1 veya 2 olmalı.");
   if(!ValidSeconds(seconds))return Result(NativeHelpers.SpawnStatus.Blocked,"Robot süresi 1–3600 saniye olmalı.");
   if(!ValidAvatar(avatar))return Result(NativeHelpers.SpawnStatus.Blocked,"Robot portresi geçerli 64 karakter SHA anahtarı olmalı.");
   if(sender!=null&&sender.Length>200)return Result(NativeHelpers.SpawnStatus.Blocked,"Robot gönderen adı sınırı aşıldı.");
   if(!installed)return Result(NativeHelpers.SpawnStatus.Blocked,installError??"NativeHelpers.Install henüz çağrılmadı.");
   try {
    if(!Current(world)||player==IntPtr.Zero||!N.Bool(N.Call(player,"get_IsHost")))return Result(NativeHelpers.SpawnStatus.Blocked,"Robot için etkin yerel sunucu gerekli.");
    if(!Centers())return Result(NativeHelpers.SpawnStatus.Pending,"Robotun ekili alan rotası hazırlanıyor.");
    if(pending!=null) {
     if(pending.World!=world||pending.Player!=player||pending.Seconds!=seconds||pending.SizeTier!=sizeTier||pending.Avatar!=(avatar??"").ToLowerInvariant()||pending.Sender!=(sender??""))
      return Result(NativeHelpers.SpawnStatus.Pending,"Önceki tek robot çağrısı tamamlanıyor.");
     return Confirm(pending);
    }
    if(entries.Count>=MaxLeases)return Result(NativeHelpers.SpawnStatus.Capacity,"En fazla 10 süreli robot etkin olabilir; bekleyen eylem korundu.");
    var auto=N.Call(world,"get_Automation");if(auto==IntPtr.Zero)return Result(NativeHelpers.SpawnStatus.Pending,"Native robot otomasyonu hazırlanıyor.");
    byte[] point=NativeHelpers.ValidatePoint(position);
    IntPtr dock=objectNew(dockType);if(dock==IntPtr.Zero)throw new InvalidOperationException("Native robot yuvası ayrılamadı.");
    UIntPtr handle=N.Keep(dock);
    Entry entry=null;
    try {
     N.Call(dock,".ctor");
     var dict=N.RefField(auto,"_docks");
     while(N.Bool(N.Call(dict,"ContainsKey",A.I(nextDock))))nextDock++;
     entry=new Entry{World=world,Auto=auto,Player=player,Dock=dock,Handle=handle,DockId=nextDock++,Seconds=seconds,SizeTier=sizeTier,Avatar=(avatar??"").ToLowerInvariant(),Sender=sender??"",Point=point,Scale=ModelScale(sizeTier)};
     N.SetField(dock,"PieceId",BitConverter.GetBytes(entry.DockId));
     N.SetField(dock,"Kind",new byte[]{0}); // native BuildId.Burrow, never 7
     N.SetField(dock,"Dir",Unit(point));
     // Use the native sector query and native reservation/harvest AI; do not
     // synthesize damage, carrots, movement, scores or visual-only robots.
     SetZone(entry);
     entries.Add(entry);pending=entry;
     return Confirm(entry);
    } catch {
     if(entry==null||!entries.Contains(entry))N.Release(handle);
     throw;
    }
   } catch(Exception e) {
    // An owner already entered into native dictionaries stays pending; retry
    // confirms that SAME native action instead of allocating a second robot.
    return Result(pending!=null?NativeHelpers.SpawnStatus.Pending:NativeHelpers.SpawnStatus.Blocked,"Robot çağrısı: "+e.Message);
   }
  }
  static byte[] Unit(byte[] point) {
   float x=BitConverter.ToSingle(point,0),y=BitConverter.ToSingle(point,4),z=BitConverter.ToSingle(point,8);
   double length=Math.Sqrt((double)x*x+(double)y*y+(double)z*z);
   if(double.IsNaN(length)||double.IsInfinity(length)||length<.001)throw new ArgumentException("Robot konumu geçersiz.");
   var bytes=new byte[12];Buffer.BlockCopy(new[]{(float)(x/length),(float)(y/length),(float)(z/length)},0,bytes,0,12);return bytes;
  }
  static void Remove(Entry e) {
   if(e.PaymentBlocked)throw new InvalidOperationException("Robot ödemesi belirsiz; yükü silmeden cüzdan denetimi gerekli.");
   e.Removing=true;
   // These are real native dictionary/list Remove methods. SyncBots then calls
   // its native Drop/ReleaseAll path and removes only bots whose owner vanished.
   N.Call(N.RefField(e.Auto,"_docks"),"Remove",A.I(e.DockId));
   N.Call(N.RefField(e.Auto,"_dockList"),"Remove",A.Ref(e.Dock));
   N.Call(e.Auto,"SyncBots");
   if(N.Int(N.Call(e.Auto,"Count",A.I(e.DockId)))!=0)throw new InvalidOperationException("Süreli native robot kaldırılamadı.");
   entries.Remove(e);if(pending==e)pending=null;N.Release(e.Handle);if(e.Query!=IntPtr.Zero)N.Release(e.QueryHandle);
  }
  static void ForgetDeadWorld(Entry e) {
   // Never dereference an old destroyed world's native pointers.
   entries.Remove(e);if(pending==e)pending=null;N.Release(e.Handle);if(e.Query!=IntPtr.Zero)N.Release(e.QueryHandle);
  }
  public static void Tick(IntPtr world) {
   MainThread();if(!installed)return;
   if(!Current(world)){snapshots=new NativeHelpers.ActiveHelper[0];return;}
   foreach(var e in entries.ToArray()) {
    if(e.World!=world){ForgetDeadWorld(e);continue;}
    if(e.Removing||(e.Started&&clock.ElapsedMilliseconds>=e.Until)){Remove(e);continue;}
    if(e.Started&&!e.PaymentBlocked&&clock.ElapsedMilliseconds>=e.NextArea){e.NextArea=clock.ElapsedMilliseconds+200;if(clock.ElapsedMilliseconds>=e.NextZone){e.NextZone=clock.ElapsedMilliseconds+750;SetZone(e);}HarvestArea(e);}
   }
   RefreshSnapshots(world);
  }
  public static void Cleanup(IntPtr world) {
   MainThread();if(!installed)return;cleaning=true;
   try {
    bool current=Current(world);
    foreach(var e in entries.ToArray())if(current&&e.World==world)Remove(e);else ForgetDeadWorld(e);
    snapshots=new NativeHelpers.ActiveHelper[0];
   } finally{cleaning=false;}
  }
  static void RefreshSnapshots(IntPtr world) {
   var result=new List<NativeHelpers.ActiveHelper>();
   foreach(var e in entries) {
    if(e.World!=world||e.Removing||!e.Started)continue;
    var bots=N.RefField(e.Auto,"_bots");int count=Count(bots,2048);
    for(int i=0;i<count;i++) {
     var bot=N.Call(bots,"get_Item",A.I(i));
     if(bot==IntPtr.Zero||FieldInt(bot,"Dock")!=e.DockId)continue;
     e.BotId=FieldInt(bot,"Id");
     byte[] position=N.CopyUnboxed(N.Static(planetType,"Surface",A.Bytes(N.ReadField(bot,"Dir",12))),12);
     var view=N.Static(N.Class("CarrotPlanet.dll","CarrotPlanet","AutomationView"),"get_Instance");
     if(view!=IntPtr.Zero) {
      var transform=N.Call(view,"Bot",A.I(e.BotId));
      if(transform!=IntPtr.Zero) {
       if(e.Transform!=transform){e.Transform=transform;e.OriginalScale=N.CopyUnboxed(N.Call(transform,"get_localScale"),12);}
       var scale=new byte[12];for(int k=0;k<3;k++)Buffer.BlockCopy(BitConverter.GetBytes(BitConverter.ToSingle(e.OriginalScale,k*4)*e.Scale),0,scale,k*4,4);
       N.Call(transform,"set_localScale",A.Bytes(scale));
       position=N.CopyUnboxed(N.Call(transform,"get_position"),12);
      }
     }
     result.Add(new NativeHelpers.ActiveHelper{Id=e.BotId,Position=position,Avatar=e.Avatar,Sender=e.Sender,Scale=e.Scale});break;
    }
   }
   snapshots=result.ToArray();
  }
  public static NativeHelpers.ActiveHelper[] Snapshots() {
   // Detached arrays/records prevent UI code from moving or renaming an actor.
   var copy=new NativeHelpers.ActiveHelper[snapshots.Length];
   for(int i=0;i<copy.Length;i++){var s=snapshots[i];copy[i]=new NativeHelpers.ActiveHelper{Id=s.Id,Position=(byte[])s.Position.Clone(),Avatar=s.Avatar,Sender=s.Sender,Scale=s.Scale};}
   return copy;
  }
  static void SetZone(Entry e) {
   var zone=N.RefField(e.Dock,"Zone");N.Call(zone,"Clear");
   if(!Centers())return;
   byte[] origin=e.Point;var bots=N.RefField(e.Auto,"_bots");int n=Count(bots,2048);for(int i=0;i<n;i++){var bot=N.Call(bots,"get_Item",A.I(i));if(FieldInt(bot,"Dock")==e.DockId){origin=N.CopyUnboxed(N.Static(planetType,"Surface",A.Bytes(N.ReadField(bot,"Dir",12))),12);break;}}
   float x=BitConverter.ToSingle(origin,0),y=BitConverter.ToSingle(origin,4),z=BitConverter.ToSingle(origin,8);
   var grown=N.RefField(centersField,"_grown");var nearest=new List<KeyValuePair<float,int>>();
   for(int i=0;i<centers.Length;i++){if(Marshal.ReadInt32(grown,32+i*4)<=0)continue;var p=centers[i];float a=x-p[0],b=y-p[1],c=z-p[2];nearest.Add(new KeyValuePair<float,int>(a*a+b*b+c*c,i));}
   nearest.Sort(delegate(KeyValuePair<float,int> a,KeyValuePair<float,int> b){return a.Key.CompareTo(b.Key);});
   // Keep native nearest-free/reservations local and cheap. Once these sectors
   // empty, the next refresh selects the nearest remaining fields anywhere.
   for(int i=0;i<Math.Min(8,nearest.Count);i++)N.Call(zone,"Add",A.I(nearest[i].Value));
  }
  static void HarvestArea(Entry e) {
   var field=N.Static(N.Class("CarrotPlanet.dll","CarrotPlanet","CarrotField"),"get_Instance");
   if(field==IntPtr.Zero||!NativeEconomy.Installed)return;
   var bots=N.RefField(e.Auto,"_bots");int count=Count(bots,2048);IntPtr bot=IntPtr.Zero;
   for(int i=0;i<count;i++){var candidate=N.Call(bots,"get_Item",A.I(i));if(candidate!=IntPtr.Zero&&FieldInt(candidate,"Dock")==e.DockId){bot=candidate;break;}}
   if(bot==IntPtr.Zero)return;
   Drain(e,bot);
   byte[] center=N.CopyUnboxed(N.Static(planetType,"Surface",A.Bytes(N.ReadField(bot,"Dir",12))),12);
   if(e.Query==IntPtr.Zero){e.Query=objectNew(N.TypeOf(N.RefField(field,"_patch")));e.QueryHandle=N.Keep(e.Query);N.Call(e.Query,".ctor");}
   N.Call(e.Query,"Clear");
   N.Call(field,"QueryRadius",A.Bytes(center),A.F(AreaRadius(e.Scale)),A.Ref(e.Query),A.B(true),A.B(false),A.B(false));
   int hits=Count(e.Query,65536),limit=AreaLimit(e.SizeTier);var watch=Stopwatch.StartNew();
   for(int i=0;i<hits&&i<limit&&watch.Elapsed.TotalMilliseconds<1.5;i++) {
    int index=N.Int(N.Call(e.Query,"get_Item",A.I(i)));
    // ServerHarvest applies the real native damage and Put; NativeEconomy is
    // the single wallet owner. Repeated indices cannot reharvest empty HP.
    N.Call(e.Player,"ServerHarvest",A.I(index),A.F(1000000f),A.I(0));
   }
  }
 }
}
