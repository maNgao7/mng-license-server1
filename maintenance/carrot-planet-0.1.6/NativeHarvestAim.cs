using System;
using System.Runtime.InteropServices;
using N=TikMnG.Carrot.NativeRuntime;
using A=TikMnG.Carrot.NativeRuntime.Arg;

namespace TikMnG.Carrot {
 // Pinned Unity6000/metadata108. Only the local host's strike blast changes
 // QueryRadius and its matching native blast presentation, on the same thread.
 public static class NativeHarvestAim {
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
  delegate void BlastFn(IntPtr self,IntPtr point,IntPtr owner,IntPtr method);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
  delegate void QueryFn(IntPtr self,IntPtr point,float radius,IntPtr results,byte grown,byte blocked,byte frozen,IntPtr method);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
  delegate void QuerySowableFn(IntPtr self,IntPtr point,float radius,IntPtr results,byte grown,byte blocked,byte frozen,byte sowable,IntPtr method);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
  delegate void BlastViewFn(IntPtr self,IntPtr point,float radius,byte style,IntPtr method);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
  delegate void ZoneFn(IntPtr self,IntPtr center,IntPtr direction,float length,float radius,byte ready,IntPtr method);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
  delegate void AimFn(IntPtr self,IntPtr field,IntPtr method);
  static BlastFn blastHook,oldBlast;
  static QueryFn queryHook,oldQuery;
  static QuerySowableFn querySowableHook,oldQuerySowable;
  static BlastViewFn blastViewHook,oldBlastView;
  static ZoneFn zoneHook,oldZone;
  static AimFn aimHook,oldAim;
  [ThreadStatic] static bool ownBlast;
  static IntPtr playerType,fieldType,zoneType,ring,localZone,localPlayer;
  static int errors;
  static readonly byte[] Blue=Bytes(.12f,.68f,1f,.85f);
  static readonly byte[] RingBlue=Bytes(.12f,.68f,1f,.65f);
  public static long ExpandedBlasts {get;private set;}
  public static float DisplayRadius {get;private set;}
  public static bool RingVisible {get;private set;}
  public static int Tool {get;private set;}
  static float StrikeRadius {get{return NativeToolProgression.RadiusForTool(4);}}

  static byte[] Bytes(params float[] values) {var data=new byte[values.Length*4];Buffer.BlockCopy(values,0,data,0,data.Length);return data;}
  static T Bind<T>(IntPtr pointer) where T:class {return Marshal.GetDelegateForFunctionPointer(pointer,typeof(T)) as T;}
  public static void Install() {
   playerType=N.Class("CarrotPlanet.dll","CarrotPlanet.Net","NetPlayer");
   fieldType=N.Class("CarrotPlanet.dll","CarrotPlanet","CarrotField");
   zoneType=N.Class("CarrotPlanet.dll","CarrotPlanet","VacuumZone");
   var content=N.Class("CarrotPlanet.dll","CarrotPlanet.Net","NetContent");
   IntPtr previous;
   blastHook=StrikeBlast;Doorstop.Entrypoint.Hook(N.MethodPointer(content,"StrikeBlast",2),blastHook,out previous);oldBlast=Bind<BlastFn>(previous);
   IntPtr queryTarget=IntPtr.Zero;
   try{queryTarget=N.MethodPointer(fieldType,"QueryRadius",7);}catch(Exception){}
   if(queryTarget!=IntPtr.Zero){querySowableHook=QuerySowable;Doorstop.Entrypoint.Hook(queryTarget,querySowableHook,out previous);oldQuerySowable=Bind<QuerySowableFn>(previous);}
   else{queryHook=Query;Doorstop.Entrypoint.Hook(N.MethodPointer(fieldType,"QueryRadius",6),queryHook,out previous);oldQuery=Bind<QueryFn>(previous);}
   blastViewHook=BlastView;Doorstop.Entrypoint.Hook(N.MethodPointer(content,"RpcBlast",3),blastViewHook,out previous);oldBlastView=Bind<BlastViewFn>(previous);
   zoneHook=Zone;Doorstop.Entrypoint.Hook(N.MethodPointer(N.Class("CarrotPlanet.dll","CarrotPlanet","StrikeZone"),"Show",5),zoneHook,out previous);oldZone=Bind<ZoneFn>(previous);
   aimHook=Aim;Doorstop.Entrypoint.Hook(N.MethodPointer(N.Class("CarrotPlanet.dll","CarrotPlanet","PlayerTools"),"Aim",1),aimHook,out previous);oldAim=Bind<AimFn>(previous);
  }
  static void Aim(IntPtr self,IntPtr field,IntPtr method) {
   oldAim(self,field,method);
   try {
    if(!WorldSetup.Ready||!Doorstop.Entrypoint.SaveIsolationReady||N.Byte(N.Call(self,"get_Tool"))!=0)return;
    var player=N.Static(playerType,"get_Local");
    if(player==IntPtr.Zero||self!=N.Call(player,"get_Tools"))return;
    NativeHandHarvest.AimFront(player,self,field);
   }catch(Exception error){Error(error);}
  }
  internal static byte[] FrontPoint(IntPtr player) {
   byte[] origin=N.CopyUnboxed(N.Call(N.Call(N.RefField(player,"_body"),"get_Body"),"get_position"),12);
   byte[] heading=N.CopyUnboxed(N.Call(N.Call(player,"get_Camera"),"get_Heading"),12);
   var point=HarvestArea.FrontPoint(origin,heading);
   return N.CopyUnboxed(N.Static(N.Class("CarrotPlanet.dll","CarrotPlanet","Planet"),"SurfaceUnder",A.Bytes(point)),12);
  }
  static void StrikeBlast(IntPtr self,IntPtr point,IntPtr owner,IntPtr method) {
   bool before=ownBlast;
   ownBlast=Doorstop.Entrypoint.SaveIsolationReady&&WorldSetup.Ready&&owner!=IntPtr.Zero&&owner==localPlayer;
   try {oldBlast(self,point,owner,method);if(ownBlast)ExpandedBlasts++;}
   finally {ownBlast=before;}
  }
  static void Query(IntPtr self,IntPtr point,float radius,IntPtr results,byte grown,byte blocked,byte frozen,IntPtr method) {
   oldQuery(self,point,ownBlast?StrikeRadius:radius,results,grown,blocked,frozen,method);
  }
  static void QuerySowable(IntPtr self,IntPtr point,float radius,IntPtr results,byte grown,byte blocked,byte frozen,byte sowable,IntPtr method) {
   oldQuerySowable(self,point,ownBlast?StrikeRadius:radius,results,grown,blocked,frozen,sowable,method);
  }
  static void BlastView(IntPtr self,IntPtr point,float radius,byte style,IntPtr method) {
   oldBlastView(self,point,ownBlast?StrikeRadius:radius,style,method);
  }
  static void Zone(IntPtr self,IntPtr center,IntPtr direction,float length,float radius,byte ready,IntPtr method) {
   if(self==localZone&&localPlayer!=IntPtr.Zero&&WorldSetup.Ready) {
    try {N.SetField(self,"Ready",Blue);N.SetField(self,"Cooling",Blue);}
    catch(Exception error){Error(error);}
    radius=StrikeRadius;ready=1;
   }
   oldZone(self,center,direction,length,radius,ready,method);
  }
  static void Error(Exception error){if(errors++<5)N.Log("Harvest aim: "+error);}
  static bool Alive(IntPtr obj) {return obj!=IntPtr.Zero&&N.Bool(N.Static(N.Class("UnityEngine.CoreModule.dll","UnityEngine","Object"),"op_Implicit",A.Ref(obj)));}
  public static void Tick(bool visible) {
   try {
    localPlayer=WorldSetup.Ready?N.Static(playerType,"get_Local"):IntPtr.Zero;
    var tools=localPlayer==IntPtr.Zero?IntPtr.Zero:N.Call(localPlayer,"get_Tools");
    localZone=tools==IntPtr.Zero?IntPtr.Zero:N.RefField(tools,"_strikeZone");
    Tool=tools==IntPtr.Zero?-1:N.Byte(N.Call(tools,"get_Tool"));
    RingVisible=visible&&tools!=IntPtr.Zero&&Tool>=0&&Tool<=4;
    if(!RingVisible){if(Alive(ring))N.Call(ring,"Hide");return;}
    if(!Alive(ring))ring=N.Static(zoneType,"Create",A.String("TikMnG_HarvestAim"),A.B(false));
    byte[] point=N.CopyUnboxed(N.Call(tools,"get_AimPoint"),12);
    if(Tool==0)point=FrontPoint(localPlayer);
    point=N.CopyUnboxed(N.Static(N.Class("CarrotPlanet.dll","CarrotPlanet","Planet"),"SurfaceUnder",A.Bytes(point)),12);
    float x=BitConverter.ToSingle(point,0),y=BitConverter.ToSingle(point,4),z=BitConverter.ToSingle(point,8);
    float length=(float)Math.Sqrt(x*x+y*y+z*z);
    if(!(length>1)){RingVisible=false;N.Call(ring,"Hide");return;}
    DisplayRadius=NativeToolProgression.RadiusForTool(Tool);
    // Show with Color is the overload immediately following State in this build.
    var method=ColorShow();
    N.Invoke(method,ring,A.Bytes(point),A.F(DisplayRadius),A.Bytes(RingBlue));
    float lift=1+.85f/length;
    N.Call(N.Call(ring,"get_transform"),"set_position",A.Bytes(Bytes(x*lift,y*lift,z*lift)));
   }catch(Exception error){RingVisible=false;Error(error);}
  }
  static IntPtr colorShow;
  static IntPtr ColorShow() {
   if(colorShow!=IntPtr.Zero)return colorShow;
   // Resolve by native metadata parameter type instead of the overloaded name.
   var iterator=IntPtr.Zero;
   var module=N.GetModuleHandle("GameAssembly.dll");
   var next=Export<MethodsFn>(module,"il2cpp_class_get_methods");
   var name=Export<PointerFn>(module,"il2cpp_method_get_name");
   var count=Export<CountFn>(module,"il2cpp_method_get_param_count");
   var parameter=Export<ParameterFn>(module,"il2cpp_method_get_param");
   var typeName=Export<PointerFn>(module,"il2cpp_type_get_name");
   var free=Export<FreeFn>(module,"il2cpp_free");
   IntPtr method;
   while((method=next(zoneType,ref iterator))!=IntPtr.Zero) {
    if(Marshal.PtrToStringAnsi(name(method))!="Show"||count(method)!=3)continue;
    var text=typeName(parameter(method,2));
    try {if(Marshal.PtrToStringAnsi(text)=="UnityEngine.Color"){colorShow=method;return method;}}
    finally {free(text);}
   }
   throw new InvalidOperationException("Native harvest ring color method unavailable");
  }
  [DllImport("kernel32",CharSet=CharSet.Ansi)] static extern IntPtr GetProcAddress(IntPtr module,string name);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate IntPtr PointerFn(IntPtr value);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate IntPtr MethodsFn(IntPtr value,ref IntPtr iterator);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate uint CountFn(IntPtr value);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate IntPtr ParameterFn(IntPtr value,uint index);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate void FreeFn(IntPtr value);
  static T Export<T>(IntPtr module,string name) where T:class {return Marshal.GetDelegateForFunctionPointer(GetProcAddress(module,name),typeof(T)) as T;}
 }
}
