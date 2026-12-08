using System;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;
using System.Collections.Generic;
using TikMnG.Carrot;
namespace Doorstop {
 public static class Entrypoint {
  [DllImport("kernel32",CharSet=CharSet.Unicode)]static extern IntPtr LoadLibrary(string path);
  [DllImport("dobby",CallingConvention=CallingConvention.Cdecl)]static extern int DobbyHook(IntPtr target,IntPtr replacement,out IntPtr original);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]delegate void UpdateFn(IntPtr self,IntPtr method);
  static UpdateFn callback,original;static int announced;static IntPtr uiType;
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]delegate int CapacityFn(IntPtr method);
  static CapacityFn capacity;
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]delegate byte ToolFn(byte tool,IntPtr method);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]delegate byte BoolFn(IntPtr method);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]delegate float FloatFn(IntPtr method);
  static ToolFn toolUnlocked;static BoolFn planting;
  static VoidFn quitHook,oldQuit;static BoolFn gameplayGate,oldGameplay;
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]delegate void VoidFn(IntPtr method);
  static VoidFn noPlantToggle;
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]delegate byte UiFlagFn(IntPtr self,IntPtr method);
  static UiFlagFn cursorFlag,modalFlag,oldCursor,oldModal;
  static readonly List<Delegate> statHooks=new List<Delegate>();static readonly HashSet<IntPtr> statTargets=new HashSet<IntPtr>();
  static int errors;
  public static bool SaveIsolationReady {get;private set;}
  public static void Hook(IntPtr method,Delegate replacement,out IntPtr originalPointer){int result=DobbyHook(method,Marshal.GetFunctionPointerForDelegate(replacement),out originalPointer);if(result!=0)throw new Exception("Native hook failed: "+result);}
  public static void Start() {
   string root=Path.GetDirectoryName(typeof(Entrypoint).Assembly.Location);NativeRuntime.LogPath=Path.Combine(root,"carrot-runtime.log");NativeRuntime.Log("TikMnG Carrot bootstrap starting; stable IL2CPP API route.");
   var thread=new Thread(delegate(){try{for(int i=0;i<600;i++){try{NativeRuntime.Initialize();uiType=NativeRuntime.Class("CarrotPlanet.dll","CarrotPlanet.UI","UiRoot");break;}catch{Thread.Sleep(200);}}if(uiType==IntPtr.Zero)throw new Exception("Game runtime did not initialize within 120 seconds");
    if(LoadLibrary(Path.Combine(root,"BepInEx","core","dobby.dll"))==IntPtr.Zero)throw new Exception("Native hook dependency unavailable");
    WorldSetup.Install();NativeSceneryCompatibility.Install();NativeEconomy.Install();NativeMovement.Install();NativeCreatures.Install();NativeHelpers.Install();NativeFieldCleanup.Install();NativeExit.Install();NativeRoundMode.Install();NativeSpecialHarvest.Install();NativeHandHarvest.Install();NativeHarvestAim.Install();
    capacity=UnlimitedCapacity;IntPtr unused;Hook(NativeRuntime.MethodPointer(NativeRuntime.Class("CarrotPlanet.dll","CarrotPlanet","Stats"),"get_BasketCapacity",0),capacity,out unused);Hook(NativeRuntime.MethodPointer(NativeRuntime.Class("CarrotPlanet.dll","CarrotPlanet","Stats"),"get_Capacity",0),capacity,out unused);
    toolUnlocked=delegate(byte tool,IntPtr method){return Array.IndexOf(ModRules.HarvestTools,(int)tool)>=0?(byte)1:(byte)0;};Hook(NativeRuntime.MethodPointer(NativeRuntime.Class("CarrotPlanet.dll","CarrotPlanet","Team"),"ToolUnlocked",1),toolUnlocked,out unused);
    planting=delegate(IntPtr method){return 0;};Hook(NativeRuntime.MethodPointer(NativeRuntime.Class("CarrotPlanet.dll","CarrotPlanet","Planting"),"get_Available",0),planting,out unused);Hook(NativeRuntime.MethodPointer(NativeRuntime.Class("CarrotPlanet.dll","CarrotPlanet","Planting"),"get_Unlocked",0),planting,out unused);noPlantToggle=delegate(IntPtr method){};Hook(NativeRuntime.MethodPointer(NativeRuntime.Class("CarrotPlanet.dll","CarrotPlanet","Planting"),"Toggle",0),noPlantToggle,out unused);
    // Hide only the informational welcome notice; edition/content checks stay native.
    Hook(NativeRuntime.MethodPointer(NativeRuntime.Class("CarrotPlanet.dll","CarrotPlanet.UI","DemoScreen"),"get_Due",0),planting,out unused);
    var uiScreen=NativeRuntime.Class("CarrotPlanet.dll","CarrotPlanet.UI","UiScreen");cursorFlag=delegate(IntPtr self,IntPtr method){return NativeUi.OwnScreenOpen(self)?(byte)1:oldCursor(self,method);};modalFlag=delegate(IntPtr self,IntPtr method){return NativeUi.OwnScreenOpen(self)?(byte)1:oldModal(self,method);};IntPtr cursorPtr,modalPtr;var cursorTarget=NativeRuntime.MethodPointer(uiScreen,"get_WantsCursor",0);var modalTarget=NativeRuntime.MethodPointer(uiScreen,"get_Modal",0);Hook(cursorTarget,cursorFlag,out cursorPtr);oldCursor=(UiFlagFn)Marshal.GetDelegateForFunctionPointer(cursorPtr,typeof(UiFlagFn));if(modalTarget!=cursorTarget){Hook(modalTarget,modalFlag,out modalPtr);oldModal=(UiFlagFn)Marshal.GetDelegateForFunctionPointer(modalPtr,typeof(UiFlagFn));}else oldModal=oldCursor;
    Stat("PawDamage",100000f);Stat("PawCooldown",.055f);Stat("PawReach",7f);Stat("ForkDamage",180f);Stat("ForkWidth",10f);Stat("ForkCooldown",.13f);Stat("VacDps",700f);Stat("VacRadius",8f);Stat("VacRange",24f);Stat("LauncherDamage",3000f);Stat("LauncherRadius",12f);Stat("LauncherCooldown",.45f);IntStat("VacIntake",256);IntStat("LauncherSalvo",3);Stat("StrikeCooldown",0f);Stat("StrikeLength",HarvestArea.StrikeLength);Stat("SlamRadius",30f);
    NativeMovement.AfterPhysics=NativePrison.Constrain;
    TikMnG.Carrot.GameControl.Initialize(root);
    quitHook=delegate(IntPtr method){GameCheckpoint.Closing closing=null;try{var world=NativeRuntime.Static(NativeRuntime.Class("CarrotPlanet.dll","CarrotPlanet.Net","NetWorld"),"get_Instance");if(world!=IntPtr.Zero&&!GameCheckpoint.CloseCommitted){NativeViewerRabbits.Reset();NativeHelpers.CleanupBeforeQuit(world);closing=GameCheckpoint.BeforeQuit();}}catch(Exception e){NativeRuntime.Log("Work checkpoint capture: "+e.Message);return;}oldQuit(method);try{GameCheckpoint.AfterQuit(closing);}catch(Exception e){NativeRuntime.Log("Work checkpoint save: "+e.Message);}};Hook(NativeRuntime.MethodPointer(NativeRuntime.Class("CarrotPlanet.dll","CarrotPlanet","Session"),"Shutdown",0),quitHook,out unused);oldQuit=(VoidFn)Marshal.GetDelegateForFunctionPointer(unused,typeof(VoidFn));
    gameplayGate=delegate(IntPtr method){return GameCheckpoint.PendingClose?(byte)0:oldGameplay(method);};Hook(NativeRuntime.MethodPointer(NativeRuntime.Class("CarrotPlanet.dll","CarrotPlanet","InputGate"),"get_Gameplay",0),gameplayGate,out unused);oldGameplay=(BoolFn)Marshal.GetDelegateForFunctionPointer(unused,typeof(BoolFn));
    callback=OnUpdate;IntPtr trampoline;Hook(NativeRuntime.MethodPointer(uiType,"Update",0),callback,out trampoline);original=(UpdateFn)Marshal.GetDelegateForFunctionPointer(trampoline,typeof(UpdateFn));NativeRuntime.Log("Main-thread hook installed.");
   }catch(Exception e){NativeRuntime.Log("BOOTSTRAP FAILED: "+e.ToString());}});thread.IsBackground=true;thread.Start();
  }
  static void OnUpdate(IntPtr self,IntPtr method) {
   if(original!=null)original(self,method);
   try {if(Volatile.Read(ref announced)==0){NativeRuntime.Static(NativeRuntime.Class("UnityEngine.CoreModule.dll","UnityEngine","Application"),"set_runInBackground",NativeRuntime.Arg.B(true));string data=Environment.GetEnvironmentVariable("CARROT_USER_DATA");if(string.IsNullOrWhiteSpace(data))data=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData),"TikMnG","CarrotPlanet",WorldSetup.StorageSchema);Directory.CreateDirectory(data);NativeRuntime.SetStaticRef(NativeRuntime.Class("CarrotPlanet.dll","CarrotPlanet","UserData"),"_root",NativeRuntime.Text(Path.GetFullPath(data)));SaveIsolationReady=true;Volatile.Write(ref announced,1);NativeRuntime.Log("TIKMNG_CARROT_MAIN_THREAD_READY; private save root ready.");}TikMnG.Carrot.GameControl.Tick();TikMnG.Carrot.NativeUi.Tick(self);}
   catch(Exception e){if(errors++<12)NativeRuntime.Log("Native tick error: "+e.ToString());}
  }
  static int UnlimitedCapacity(IntPtr method){return 2000000000;}
  static void Stat(string name,float value){var type=NativeRuntime.Class("CarrotPlanet.dll","CarrotPlanet","Stats");var p=NativeRuntime.MethodPointer(type,"get_"+name,0);if(!statTargets.Add(p))return;FloatFn fn=delegate(IntPtr method){return NativeToolProgression.StatValue(name,value);};statHooks.Add(fn);IntPtr old;Hook(p,fn,out old);}
  static void IntStat(string name,int value){var p=NativeRuntime.MethodPointer(NativeRuntime.Class("CarrotPlanet.dll","CarrotPlanet","Stats"),"get_"+name,0);if(!statTargets.Add(p))return;CapacityFn fn=delegate(IntPtr method){return value;};statHooks.Add(fn);IntPtr old;Hook(p,fn,out old);}
 }
}
