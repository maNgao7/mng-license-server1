using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using N = TikMnG.Carrot.NativeRuntime;
using A = TikMnG.Carrot.NativeRuntime.Arg;
using U = TikMnG.Carrot.NativeUi;

namespace TikMnG.Carrot {
 public static class NativePrison {
  const float Size = 3.6f, Height = 3.4f;
  static readonly PrisonClock clock = new PrisonClock();
  static readonly Stopwatch time = Stopwatch.StartNew();
  static PrisonBounds bounds;
  static IntPtr cage, visual, mesh, motor, body, plate, title, counter;
  static UIntPtr cageRoot, meshRoot;
  static IntPtr latchClip;
  static UIntPtr latchHandle;
  static bool latchPending;
  public static long LockSounds { get; private set; }
  static double lastTime, droppedAt;
  static int errors;
  public static long Seconds { get { return clock.DisplaySeconds; } }
  public static double Remaining { get { return clock.Remaining; } }
  public static float[] Origin { get { return bounds == null ? null : (float[])bounds.Origin.Clone(); } }
  public static bool Visible { get { return cage != IntPtr.Zero; } }
  public static long WallStops { get; private set; }

  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate IntPtr PointerFn(IntPtr p);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate IntPtr IteratorFn(IntPtr p, ref IntPtr it);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate uint CountFn(IntPtr p);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate IntPtr ParameterFn(IntPtr p, uint index);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate void FreeFn(IntPtr p);
  [DllImport("kernel32", CharSet=CharSet.Ansi)] static extern IntPtr GetProcAddress(IntPtr module, string name);
  static PointerFn allocate, classType, typeObject, typeName, methodName;
  static IteratorFn methods;
  static CountFn parameterCount;
  static ParameterFn parameterType;
  static FreeFn free;
  static IntPtr gameObjectType, objectType, addComponent;

  static T Export<T>(string name) where T : class {
   return Marshal.GetDelegateForFunctionPointer(GetProcAddress(N.GetModuleHandle("GameAssembly.dll"), name), typeof(T)) as T;
  }
  static IntPtr Unity(string name) { return N.Class("UnityEngine.CoreModule.dll", "UnityEngine", name); }
  static byte[] Floats(params float[] values) {
   var data = new byte[values.Length * 4]; Buffer.BlockCopy(values, 0, data, 0, data.Length); return data;
  }
  static float[] Vector(IntPtr value) {
   byte[] data = N.CopyUnboxed(value, 12);
   return new[] { BitConverter.ToSingle(data, 0), BitConverter.ToSingle(data, 4), BitConverter.ToSingle(data, 8) };
  }
  static IntPtr Exact(IntPtr type, string name, params string[] arguments) {
   IntPtr it = IntPtr.Zero, method;
   while ((method = methods(type, ref it)) != IntPtr.Zero) {
    if (parameterCount(method) != arguments.Length || Marshal.PtrToStringAnsi(methodName(method)) != name) continue;
    bool match = true;
    for (uint i = 0; i < arguments.Length; i++) {
     IntPtr text = typeName(parameterType(method, i));
     try { if (Marshal.PtrToStringAnsi(text) != arguments[i]) match = false; }
     finally { free(text); }
    }
    if (match) return method;
   }
   throw new InvalidOperationException("Prison API unavailable: " + name);
  }
  static void Initialize() {
   if (gameObjectType != IntPtr.Zero) return;
   allocate=Export<PointerFn>("il2cpp_object_new"); classType=Export<PointerFn>("il2cpp_class_get_type");
   typeObject=Export<PointerFn>("il2cpp_type_get_object"); typeName=Export<PointerFn>("il2cpp_type_get_name");
   methodName=Export<PointerFn>("il2cpp_method_get_name"); methods=Export<IteratorFn>("il2cpp_class_get_methods");
   parameterCount=Export<CountFn>("il2cpp_method_get_param_count"); parameterType=Export<ParameterFn>("il2cpp_method_get_param");
   free=Export<FreeFn>("il2cpp_free");
   objectType=Unity("Object");
   var type = Unity("GameObject"); addComponent=Exact(type,"AddComponent","System.Type"); gameObjectType=type;
  }
  static IntPtr NewObject(string name, IntPtr parent) {
   var obj=allocate(gameObjectType); var handle=N.Keep(obj);
   try {
    N.Invoke(Exact(gameObjectType,".ctor","System.String"),obj,A.String(name));
    if(parent!=IntPtr.Zero) N.Call(N.Call(obj,"get_transform"),"SetParent",A.Ref(parent),A.B(false));
    return obj;
   } finally { N.Release(handle); }
  }
  static IntPtr Component(IntPtr obj, string name, string assembly) {
   var type=N.Class(assembly,"UnityEngine",name);
   return N.Invoke(addComponent,obj,A.Ref(typeObject(classType(type))));
  }
  static void Box(IntPtr builder,float x,float y,float z,float w,float h,float d,byte r,byte g,byte b) {
   N.Call(builder,"Box",A.Bytes(Floats(x,y,z)),A.Bytes(Floats(w,h,d)),A.Bytes(Floats(r/255f,g/255f,b/255f,1)));
  }
  static void Model(IntPtr parent) {
   visual=NewObject("TikMnG_PrisonBars",parent);
   var builder=allocate(N.Class("CarrotPlanet.dll","CarrotPlanet","MeshBuilder"));
   var handle=N.Keep(builder);
   try {
    N.Call(builder,".ctor");
    BuildBars(builder);
    mesh=N.Call(builder,"Build",A.String("TikMnG Prison"),A.B(true));
    meshRoot=N.Keep(mesh);
   } finally { N.Release(handle); }
   N.Call(Component(visual,"MeshFilter","UnityEngine.CoreModule.dll"),"set_sharedMesh",A.Ref(mesh));
   var material=N.Static(N.Class("CarrotPlanet.dll","CarrotPlanet","Mats"),"get_Prop");
   N.Call(Component(visual,"MeshRenderer","UnityEngine.CoreModule.dll"),"set_sharedMaterial",A.Ref(material));
  }
  static void BuildBars(IntPtr builder) {
   for(int edge=0;edge<2;edge++) {
    float y=edge==0?-.18f:Height;
    for(int side=-1;side<=1;side+=2) {
     Box(builder,0,y,side*Size/2,Size+.18f,.18f,.18f,230,153,57);
     Box(builder,side*Size/2,y,0,.18f,.18f,Size+.18f,230,153,57);
    }
   }
   for(int side=-1;side<=1;side+=2)for(int i=-4;i<=4;i++) {
    float at=i*.4f;
    Box(builder,at,Height/2,side*Size/2,.09f,Height,.09f,125,148,185);
    Box(builder,side*Size/2,Height/2,at,.09f,Height,.09f,125,148,185);
   }
   for(int x=-1;x<=1;x+=2)for(int z=-1;z<=1;z+=2)
    Box(builder,x*Size/2,Height/2,z*Size/2,.18f,Height,.18f,76,58,116);
   for(int i=-3;i<=3;i++)Box(builder,i*.5f,Height,0,.1f,.1f,Size,125,148,185);
   Box(builder,0,1.5f,Size/2+.08f,.42f,.48f,.15f,240,169,62);
   Box(builder,0,1.53f,Size/2+.17f,.07f,.17f,.02f,62,41,84);
  }
  static void Wall(IntPtr parent,float x,float y,float z,float w,float h,float d) {
   var wall=NewObject("PrisonBoundary",parent);
   // Physical walls still stop the player. Exclude them from camera obstruction casts.
   N.Call(wall,"set_layer",A.I(2));
   N.Call(N.Call(wall,"get_transform"),"set_localPosition",A.Bytes(Floats(x,y,z)));
   var collider=Component(wall,"BoxCollider","UnityEngine.PhysicsModule.dll");
   N.Call(collider,"set_size",A.Bytes(Floats(w,h,d)));
  }
  static void PlayLatch() {
   try {
    if(latchClip==IntPtr.Zero || !N.Bool(N.Static(objectType,"op_Implicit",A.Ref(latchClip)))) {
     if(latchHandle!=UIntPtr.Zero){N.Release(latchHandle);latchHandle=UIntPtr.Zero;}
     latchClip=IntPtr.Zero;
     var samples=PrisonLatch.Samples();
     var audio=N.Class("UnityEngine.AudioModule.dll","UnityEngine","AudioClip");
     var clip=N.Static(audio,"Create",A.String("TikMnG cage latch"),A.I(samples.Length),A.I(1),A.I(PrisonLatch.SampleRate),A.B(false));
     var handle=N.Keep(clip);
     try {
      var setData=Exact(audio,"SetData","System.Single[]","System.Int32");
      if(!N.Bool(N.Invoke(setData,clip,A.Ref(N.FloatArray(samples)),A.I(0))))throw new InvalidOperationException("Lock clip samples rejected");
      latchClip=clip;latchHandle=handle;
     } catch {N.Static(objectType,"Destroy",A.Ref(clip));N.Release(handle);throw;}
    }
    N.Static(N.Class("CarrotPlanet.dll","CarrotPlanet","Sfx"),"PlayClip",A.Ref(latchClip),A.Bytes(Floats(bounds.Origin)),A.F(35f),A.F(.8f),A.F(1f));
    LockSounds++;
   } catch(Exception error){if(errors++<4)N.Log("Prison latch: "+error.Message);}
  }
  static void Spawn(bool drop) {
   Initialize();
   try {
    cage=NewObject("TikMnG_Prison",IntPtr.Zero);cageRoot=N.Keep(cage);
    var transform=N.Call(cage,"get_transform");
    N.Call(transform,"set_position",A.Bytes(Floats(bounds.Origin)));
    var rotation=N.Static(Unity("Quaternion"),"LookRotation",A.Bytes(Floats(bounds.Forward)),A.Bytes(Floats(bounds.Up)));
    N.Call(transform,"set_rotation",A.Bytes(N.CopyUnboxed(rotation,16)));
    Model(transform);
    for(int sign=-1;sign<=1;sign+=2) {
     Wall(transform,sign*Size/2,Height/2,0,.12f,Height,Size);
     Wall(transform,0,Height/2,sign*Size/2,Size,Height,.12f);
    }
    Wall(transform,0,Height,0,Size,.12f,Size);
    Wall(transform,0,-.25f,0,Size,.12f,Size);
    droppedAt=drop?time.Elapsed.TotalSeconds:time.Elapsed.TotalSeconds-1;
    latchPending=drop;
   } catch { DestroyModel();throw; }
  }
  static void DestroyModel() {
   latchPending=false;
   if(cage!=IntPtr.Zero) {
    if(N.Bool(N.Static(objectType,"op_Implicit",A.Ref(cage)))) {
     N.Call(cage,"SetActive",A.B(false));N.Static(objectType,"Destroy",A.Ref(cage));
    }
    if(cageRoot!=UIntPtr.Zero)N.Release(cageRoot);
   }
   if(mesh!=IntPtr.Zero) {
    if(N.Bool(N.Static(objectType,"op_Implicit",A.Ref(mesh))))N.Static(objectType,"Destroy",A.Ref(mesh));
    if(meshRoot!=UIntPtr.Zero)N.Release(meshRoot);
   }
   cageRoot=meshRoot=UIntPtr.Zero;cage=visual=mesh=IntPtr.Zero;
  }
  public static void Reset() { DestroyModel();clock.Restore(0);bounds=null;motor=body=IntPtr.Zero;lastTime=time.Elapsed.TotalSeconds; }
  public static void Restore(double seconds,float[] origin) {
   Reset();
   if(seconds>0)bounds=new PrisonBounds(origin);
   clock.Restore(seconds);
  }
  public static void Add(IntPtr player,int seconds) {
   if(seconds<1||seconds>1000000||clock.Remaining>PrisonClock.MaximumSeconds-seconds)throw new ArgumentOutOfRangeException("seconds");
   double now=time.Elapsed.TotalSeconds;
   clock.Advance(Math.Max(0,now-lastTime));lastTime=now;
   if(!clock.Active) {
    DestroyModel();
    var rb=N.Call(N.RefField(player,"_body"),"get_Body");
    bounds=new PrisonBounds(Vector(N.Call(rb,"get_position")));
    try { Spawn(true); } catch { bounds=null;throw; }
   }
   else if(!latchPending && cage!=IntPtr.Zero)PlayLatch();
   clock.Add(seconds);
  }
  public static double Release(int seconds) {
   double now=time.Elapsed.TotalSeconds;
   clock.Advance(Math.Max(0,now-lastTime));lastTime=now;
   double removed=clock.Release(seconds);
   if(!clock.Active){DestroyModel();bounds=null;}
   return removed;
  }
  public static void Tick(IntPtr player,bool ready) {
   double now=time.Elapsed.TotalSeconds,delta=Math.Max(0,now-lastTime);lastTime=now;
   if(!ready||player==IntPtr.Zero){motor=body=IntPtr.Zero;return;}
   if(!clock.Active)return;
   clock.Advance(delta);
   if(!clock.Active){DestroyModel();bounds=null;GameCheckpoint.Changed(true);return;}
   if(cage==IntPtr.Zero)Spawn(false);
   var camera=N.Call(player,"get_Camera");motor=N.RefField(camera,"_motor");body=N.RefField(motor,"_rb");
   if(visual!=IntPtr.Zero) {
    double fraction=Math.Min(1,Math.Max(0,(now-droppedAt)/.6));
    float altitude=(float)(8*Math.Pow(1-fraction,3));
    N.Call(N.Call(visual,"get_transform"),"set_localPosition",A.Bytes(Floats(0,altitude,0)));
    if(latchPending&&fraction>=1){latchPending=false;PlayLatch();}
   }
  }
  public static void Constrain(IntPtr currentMotor) {
   if(!clock.Active||bounds==null||currentMotor!=motor||body==IntPtr.Zero)return;
   try {
    float[] position=Vector(N.Call(body,"get_position")),velocity=Vector(N.Call(body,"get_linearVelocity"));
    if(!bounds.Limit(position,velocity))return;
    N.Call(body,"set_position",A.Bytes(Floats(position)));
    N.Call(body,"set_linearVelocity",A.Bytes(Floats(velocity)));WallStops++;
   } catch(Exception error) {if(errors++<4)N.Log("Prison boundary: "+error);}
  }
  public static void Build(IntPtr root) {
   plate=U.Box(root,0,0,264,119,.94f);title=U.Label(plate,"HAPİSTESİN",10,8,244,28,20);
   U.Ink(title,1f,.72f,.3f);counter=U.Label(plate,"0 sn",10,35,244,68,45);
   var note=U.Label(plate,"Kurtarma hediyesi süreyi azaltır",10,99,244,17,10);
   foreach(var element in new[]{plate,title,counter,note})N.Call(element,"set_pickingMode",A.I(1));
   U.Display(plate,false);
  }
  public static void Reattach(IntPtr root) {if(plate!=IntPtr.Zero)N.Call(root,"Add",A.Ref(plate));}
  public static void Present(bool visible,float width,float height) {
   if(plate==IntPtr.Zero)return;
   U.Display(plate,visible&&clock.Active);
   if(!visible||!clock.Active)return;
   U.Rect(plate,width/2-132,height/2-69,264,119);
   N.Call(counter,"set_text",A.String(Seconds.ToString("N0",System.Globalization.CultureInfo.GetCultureInfo("tr-TR"))+" sn"));
   float pulse=.72f+.28f*(float)((Math.Sin(time.Elapsed.TotalSeconds*Math.PI*2)+1)/2);
   U.Fill(plate,.22f,.10f,.32f,.88f);U.Ink(counter,1f,.76f*pulse,.35f*pulse);
   U.Length(counter,"opacity",pulse);
   N.Call(plate,"BringToFront");
  }
 }
}
