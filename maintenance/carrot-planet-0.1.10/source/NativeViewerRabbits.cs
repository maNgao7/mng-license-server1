using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.IO;
using N=TikMnG.Carrot.NativeRuntime;
using A=TikMnG.Carrot.NativeRuntime.Arg;
namespace TikMnG.Carrot {
 // Read-only character prefabs provide the native look/animation. These are
 // ephemeral helpers, never NetPlayers, colliders, network owners or save data.
 public static class NativeViewerRabbits {
  public sealed class CapacityWait:Exception {public CapacityWait(string text):base(text){}}
  public sealed class Snapshot {
   public int Id;public string Username,Sender,Avatar,Appearance;public float[] Position;public double Remaining,Moved;public float SpawnDistance;public long Harvested,Steps,IdleSteps;
  }
  sealed class Entry {
   public int Id;public string Username,Sender,Avatar,Appearance;public IntPtr Object,Transform,Graph,Rig;
   public UIntPtr Handle;public float[] Position,Target,Heading;public double Until,NextSeek,NextHarvest,Moved;public float SpawnDistance;public long Harvested,Steps,IdleSteps;
  }
  static readonly List<Entry> entries=new List<Entry>();
  static readonly ViewerRabbitLeaseWindows leaseWindows=new ViewerRabbitLeaseWindows();
  static readonly Stopwatch clock=Stopwatch.StartNew();
  static IntPtr activeWorld,activeField,query;static UIntPtr queryHandle;
  static float[][] centers;static int centerAt,nextId=1000000,cursor,errors;static double lastTick;
  static string error;
  public static string Error{get{return error;}}
  public static long TotalHarvested{get;private set;}
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]delegate IntPtr PtrFn(IntPtr p);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]delegate IntPtr IteratorFn(IntPtr p,ref IntPtr it);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]delegate uint CountFn(IntPtr p);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]delegate IntPtr ParameterFn(IntPtr p,uint i);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]delegate void FreeFn(IntPtr p);
  [DllImport("kernel32",CharSet=CharSet.Ansi)]static extern IntPtr GetProcAddress(IntPtr module,string name);
  static PtrFn allocate,classType,typeObject,typeName,methodName;static IteratorFn methods;
  static CountFn parameterCount;static ParameterFn parameterType;static FreeFn free;
  static IntPtr objectType,clone,component,addComponent;
  static T Export<T>(string name)where T:class{return Marshal.GetDelegateForFunctionPointer(GetProcAddress(N.GetModuleHandle("GameAssembly.dll"),name),typeof(T))as T;}
  static IntPtr Unity(string name){return N.Class("UnityEngine.CoreModule.dll","UnityEngine",name);}
  static IntPtr Characters(string name){return N.Class("CarrotPlanet.dll","CarrotPlanet.Characters",name);}
  static IntPtr Exact(IntPtr type,string name,params string[] args){
   IntPtr it=IntPtr.Zero,m;
   while((m=methods(type,ref it))!=IntPtr.Zero){
    if(parameterCount(m)!=args.Length||Marshal.PtrToStringAnsi(methodName(m))!=name)continue;
    bool match=true;for(uint i=0;i<args.Length;i++){IntPtr text=typeName(parameterType(m,i));try{if(Marshal.PtrToStringAnsi(text)!=args[i])match=false;}finally{free(text);}}
    if(match)return m;
   }
   throw new InvalidOperationException("Tavşan model API'si eksik: "+name);
  }
  static void Initialize(){
   if(objectType!=IntPtr.Zero)return;
   allocate=Export<PtrFn>("il2cpp_object_new");classType=Export<PtrFn>("il2cpp_class_get_type");
   typeObject=Export<PtrFn>("il2cpp_type_get_object");typeName=Export<PtrFn>("il2cpp_type_get_name");
   methodName=Export<PtrFn>("il2cpp_method_get_name");methods=Export<IteratorFn>("il2cpp_class_get_methods");
   parameterCount=Export<CountFn>("il2cpp_method_get_param_count");parameterType=Export<ParameterFn>("il2cpp_method_get_param");free=Export<FreeFn>("il2cpp_free");
   var ot=Unity("Object");clone=Exact(ot,"Instantiate","UnityEngine.Object");
   component=Exact(Unity("GameObject"),"GetComponentInChildren","System.Type","System.Boolean");
   addComponent=Exact(Unity("GameObject"),"AddComponent","System.Type");leaseWindows.Load(LeaseFile);objectType=ot;
  }
  static string LeaseFile{get{return Path.Combine(NativeUi.DataRoot,"viewer-rabbit-leases-v1.txt");}}
  static byte[] Bytes(float[] values){var b=new byte[values.Length*4];Buffer.BlockCopy(values,0,b,0,b.Length);return b;}
  static float[] Vec(byte[] b){return new[]{BitConverter.ToSingle(b,0),BitConverter.ToSingle(b,4),BitConverter.ToSingle(b,8)};}
  static float[] Surface(float[] p){return Vec(N.CopyUnboxed(N.Static(N.Class("CarrotPlanet.dll","CarrotPlanet","Planet"),"Surface",A.Bytes(Bytes(ViewerRabbitRules.Unit(p)))),12));}
  static bool Alive(IntPtr obj){return obj!=IntPtr.Zero&&N.Bool(N.Static(objectType,"op_Implicit",A.Ref(obj)));}
  static IntPtr Component(IntPtr obj,string name){return N.Invoke(component,obj,A.Ref(typeObject(classType(Characters(name)))),A.B(true));}
  static void Destroy(Entry e){
   if(objectType!=IntPtr.Zero&&Alive(e.Object)){N.Call(e.Object,"SetActive",A.B(false));N.Static(objectType,"Destroy",A.Ref(e.Object));}
   if(e.Handle!=UIntPtr.Zero)N.Release(e.Handle);
   entries.Remove(e);
  }
  public static void Reset(){
   foreach(var e in entries.ToArray())Destroy(e);
   if(queryHandle!=UIntPtr.Zero)N.Release(queryHandle);
   queryHandle=UIntPtr.Zero;query=IntPtr.Zero;activeWorld=activeField=IntPtr.Zero;centers=null;centerAt=0;cursor=0;lastTick=clock.Elapsed.TotalSeconds;
  }
  static void World(IntPtr world,IntPtr field){
   if(world==activeWorld&&field==activeField)return;
   Reset();activeWorld=world;activeField=field;
  }
  public static bool Join(IntPtr world,IntPtr player,IntPtr field,byte[] origin,int seconds,string username,string sender,string avatar,long issuedAtMs){
   Initialize();ViewerRabbitRules.Duration(seconds);username=ViewerRabbitRules.Handle(username);
   if(!TimedHelpers.ValidAvatar(avatar))throw new ArgumentException("Tavşan profil anahtarı geçersiz.");
   World(world,field);Expire();
   if(issuedAtMs==0&&Environment.GetEnvironmentVariable("CARROT_QA")=="1")issuedAtMs=DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
   if(!leaseWindows.CanJoin(username,issuedAtMs))return false;
   foreach(var existing in entries)if(existing.Username==username)return false;
   if(entries.Count>=ViewerRabbitRules.Capacity)throw new CapacityWait("Katılımcı tavşan sırası dolu; mevcut sürelerin bitmesi bekleniyor.");
   var e=new Entry{Id=nextId++,Username=username,Sender=string.IsNullOrEmpty(sender)?username:sender,Avatar=avatar??"",Position=SpawnPoint(Vec(origin),entries.Count)};
   e.SpawnDistance=ViewerRabbitRules.Distance(Vec(origin),e.Position);
   var up=ViewerRabbitRules.Unit(e.Position);e.Heading=ViewerRabbitRules.Unit(Math.Abs(up[1])<.9f?new[]{up[2],0f,-up[0]}:new[]{0f,up[2],-up[1]});
   e.Target=Cruise(e);
   UIntPtr randomizedHandle=UIntPtr.Zero,lookHandle=UIntPtr.Zero,rngHandle=UIntPtr.Zero;
   try{
    // Pinned metadata: Randomized is static (0x96), ForVillager instance (0x86).
    var rng=allocate(N.Class("mscorlib.dll","System","Random"));rngHandle=N.Keep(rng);
    int seed=17;foreach(char c in username)seed=unchecked(seed*31+c);N.Call(rng,".ctor",A.I(seed));
    var randomized=N.Static(Characters("CharacterAppearance"),"Randomized",A.Ref(rng),A.B(true),A.I(-1),A.B(false));randomizedHandle=N.Keep(randomized);
    var look=N.Call(randomized,"ForVillager");lookHandle=N.Keep(look);
    N.Call(look,"set_Robot",A.B(false));e.Appearance=N.ReadText(N.Call(look,"ToCode"));
    var prefab=N.Static(Characters("CharacterBodies"),"Prefab",A.Ref(look));
    if(prefab==IntPtr.Zero)throw new InvalidOperationException("Tavşan görünümü hazır değil.");
    e.Object=N.Invoke(clone,IntPtr.Zero,A.Ref(prefab));
    if(e.Object==IntPtr.Zero)throw new InvalidOperationException("Tavşan modeli oluşturulamadı.");
    e.Handle=N.Keep(e.Object);e.Transform=N.Call(e.Object,"get_transform");
    N.Call(e.Object,"set_name",A.String("TikMnG_ViewerRabbit_"+e.Id));
    N.Call(e.Transform,"SetParent",A.Ref(IntPtr.Zero),A.B(false));
    N.Static(Characters("CharacterPreviewStage"),"SetLayer",A.Ref(e.Transform),A.I(0));
    var body=N.RefField(player,"_body");var visual=N.Call(body,"get_Visual");
    N.Call(e.Transform,"set_localScale",A.Bytes(N.CopyUnboxed(N.Call(visual,"get_localScale"),12)));
    e.Rig=Component(e.Object,"RabbitRig");
    if(e.Rig==IntPtr.Zero)throw new InvalidOperationException("Native tavşan iskeleti eksik.");
    N.Call(e.Rig,"Wear",A.Ref(look));N.Call(e.Rig,"SetExpression",A.I(1));
    e.Graph=Component(e.Object,"AnimGraph");
    if(e.Graph==IntPtr.Zero){e.Graph=N.Invoke(addComponent,e.Object,A.Ref(typeObject(classType(Characters("AnimGraph")))));N.Call(e.Graph,"Init",A.Ref(N.Call(e.Rig,"get_Animator")));}
    N.Call(e.Graph,"set_Manual",A.B(false));
    var feed=Component(e.Object,"LocomotionFeed");if(feed!=IntPtr.Zero)N.Call(feed,"set_enabled",A.B(false));
    N.Call(e.Transform,"set_position",A.Bytes(Bytes(e.Position)));N.Call(e.Object,"SetActive",A.B(true));
    e.Until=clock.Elapsed.TotalSeconds+seconds;
    leaseWindows.Started(username,DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()+(long)seconds*1000);
    leaseWindows.Save(LeaseFile);
    entries.Add(e);error=null;return true;
   }catch{Destroy(e);throw;}finally{if(randomizedHandle!=UIntPtr.Zero)N.Release(randomizedHandle);if(lookHandle!=UIntPtr.Zero)N.Release(lookHandle);if(rngHandle!=UIntPtr.Zero)N.Release(rngHandle);}
  }
  static void Expire(){double now=clock.Elapsed.TotalSeconds;foreach(var e in entries.ToArray())if(now>=e.Until)Destroy(e);}
  static float[] Cruise(Entry e){return Surface(new[]{e.Position[0]+e.Heading[0]*7,e.Position[1]+e.Heading[1]*7,e.Position[2]+e.Heading[2]*7});}
  static float[] SpawnPoint(float[] origin,int slot){
   var point=Surface(ViewerRabbitRules.SpawnDirection(origin,slot));float distance=ViewerRabbitRules.Distance(origin,point);
   if(distance<ViewerRabbitRules.MinSpawnDistance||distance>ViewerRabbitRules.MaxSpawnDistance)throw new CapacityWait("Tavşan için yakındaki güvenli doğma yeri bekleniyor.");
   return point;
  }
  static bool Centers(){
   if(activeField==IntPtr.Zero)return false;
   if(centers==null){int n=N.Int(N.Call(activeField,"get_SectorCount"));if(n<1||n>4096)throw new InvalidOperationException("Tavşan sektör sayısı geçersiz.");centers=new float[n][];}
   for(int i=0;i<24&&centerAt<centers.Length;i++)centers[centerAt]=Vec(N.CopyUnboxed(N.Call(activeField,"SectorCenter",A.I(centerAt++)),12));
   return centerAt==centers.Length;
  }
  static int Query(Entry e,float radius){
   if(query==IntPtr.Zero){query=allocate(N.TypeOf(N.RefField(activeField,"_patch")));queryHandle=N.Keep(query);N.Call(query,".ctor");}
   N.Call(query,"Clear");N.Call(activeField,"QueryRadius",A.Bytes(Bytes(e.Position)),A.F(radius),A.Ref(query),A.B(true),A.B(false),A.B(false));
   int count=N.Int(N.Call(query,"get_Count"));if(count<0||count>65536)throw new InvalidOperationException("Tavşan hasat sorgusu geçersiz.");return count;
  }
  static void Work(Entry e,double now){
   int n=Query(e,16);float best=float.MaxValue;float[] target=null;int harvested=0;
   var watch=Stopwatch.StartNew();
   for(int i=0;i<Math.Min(n,512)&&watch.Elapsed.TotalMilliseconds<1.5;i++){
    int index=N.Int(N.Call(query,"get_Item",A.I(i)));
    if(!N.Bool(N.Call(activeField,"IsGrown",A.I(index)))||N.Byte(N.Call(activeField,"Kind",A.I(index)))!=0)continue;
    float[] ground=Vec(N.CopyUnboxed(N.Call(activeField,"Ground",A.I(index)),12));float distance=ViewerRabbitRules.Distance(e.Position,ground);
    // Aim several metres along a crop lane, rather than stopping on each carrot.
    // Harvest remains a separate first-level hand circle while the actor walks.
    if(distance>=3&&distance<=12){
     float dot=((ground[0]-e.Position[0])*e.Heading[0]+(ground[1]-e.Position[1])*e.Heading[1]+(ground[2]-e.Position[2])*e.Heading[2])/distance;
     float score=(1-dot)*12+Math.Abs(distance-7);
     if(dot>-.1f&&score<best){best=score;target=ground;}
    }
    if(now>=e.NextHarvest&&distance<=ViewerRabbitRules.Radius&&harvested<ViewerRabbitRules.MaxPerUse){
     N.Call(currentPlayer,"ServerHarvest",A.I(index),A.F(1000000),A.I(0));
     if(!N.Bool(N.Call(activeField,"IsGrown",A.I(index))))harvested++;
    }
   }
   if(harvested>0){e.Harvested+=harvested;TotalHarvested+=harvested;e.NextHarvest=now+.38;GameCheckpoint.Changed();}
   if(target==null&&Centers()){
    float nearest=float.MaxValue;
    var grown=N.RefField(activeField,"_grown");
    for(int i=0;i<centers.Length;i++)if(Marshal.ReadInt32(grown,32+i*4)>0){
     float distance=ViewerRabbitRules.Distance(e.Position,centers[i]);if(distance<nearest){nearest=distance;target=centers[i];}
    }
   }
   e.Target=target!=null&&ViewerRabbitRules.Distance(e.Position,target)>=2?target:Cruise(e);e.NextSeek=now+.5;
  }
  static IntPtr currentPlayer;
  public static void Tick(IntPtr world,IntPtr player,IntPtr field,bool ready){
   if(activeWorld!=IntPtr.Zero&&(world!=activeWorld||field!=activeField)){Reset();return;}
   if(entries.Count==0)return;
   try{
    Expire();double now=clock.Elapsed.TotalSeconds;float dt=(float)Math.Min(.1,now-lastTick);
    if(dt<.04)return;lastTick=now;
    if(!ready)return;currentPlayer=player;Centers();
    foreach(var e in entries){
     if(e.Target==null||ViewerRabbitRules.Distance(e.Position,e.Target)<2){e.Target=Cruise(e);e.NextSeek=0;}
     bool walking=true;
     if(walking){
      float[] desired=ViewerRabbitRules.Unit(new[]{e.Target[0]-e.Position[0],e.Target[1]-e.Position[1],e.Target[2]-e.Position[2]});
      e.Heading=ViewerRabbitRules.Unit(new[]{e.Heading[0]*.8f+desired[0]*.2f,e.Heading[1]*.8f+desired[1]*.2f,e.Heading[2]*.8f+desired[2]*.2f});
      float[] before=e.Position;e.Position=Surface(ViewerRabbitRules.Step(e.Position,Cruise(e),dt));
      float moved=ViewerRabbitRules.Distance(before,e.Position);e.Moved+=moved;e.Steps++;if(moved<.001f)e.IdleSteps++;
      float[] up=ViewerRabbitRules.Unit(e.Position),forward={e.Position[0]-before[0],e.Position[1]-before[1],e.Position[2]-before[2]};
      if(ViewerRabbitRules.Distance(forward,new float[3])>.001f)N.Call(e.Transform,"set_rotation",A.Bytes(N.CopyUnboxed(N.Static(Unity("Quaternion"),"LookRotation",A.Bytes(Bytes(forward)),A.Bytes(Bytes(up))),16)));
      N.Call(e.Transform,"set_position",A.Bytes(Bytes(e.Position)));
     }
     N.Call(e.Graph,"SetLocomotion",A.Bytes(Bytes(new[]{0f,0f,walking?ViewerRabbitRules.Speed:0f})),A.B(true));
    }
    var budget=Stopwatch.StartNew();int checkedCount=0;
    while(entries.Count>0&&checkedCount++<entries.Count&&budget.Elapsed.TotalMilliseconds<3){
     var e=entries[cursor++%entries.Count];if(now>=e.NextSeek)Work(e,now);
    }
   }catch(Exception ex){error=ex.Message;if(errors++<8)N.Log("Viewer rabbit: "+ex);}
  }
  public static Snapshot[] Snapshots(){
   var result=new List<Snapshot>();double now=clock.Elapsed.TotalSeconds;
   foreach(var e in entries)result.Add(new Snapshot{Id=e.Id,Username=e.Username,Sender=e.Sender,Avatar=e.Avatar,Appearance=e.Appearance,Position=(float[])e.Position.Clone(),Remaining=Math.Max(0,e.Until-now),Harvested=e.Harvested,Moved=e.Moved,Steps=e.Steps,IdleSteps=e.IdleSteps,SpawnDistance=e.SpawnDistance});
   return result.ToArray();
  }
  public static IList<HelperPortraits.Anchor> WithHelpers(IList<HelperPortraits.Anchor> result){
   foreach(var e in entries)result.Add(new HelperPortraits.Anchor{Id=e.Id,Position=Bytes(e.Position),Avatar=e.Avatar,Sender=e.Sender,Scale=1.5f});
   return result;
  }
 }
}
