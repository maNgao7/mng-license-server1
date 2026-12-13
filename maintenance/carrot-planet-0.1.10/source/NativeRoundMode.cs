using System;
using System.IO;
using System.Runtime.InteropServices;
using N=TikMnG.Carrot.NativeRuntime;

namespace TikMnG.Carrot {
 // Private host gameplay only. Native evidence: inspection-20261202/demo-end-check/*.asm.txt.
 // The demo ends at 5% mastered sectors, not at a harvested-carrot total.
 // RoundFinish remains the sole owner of countdown/WIN/refill and receipts.
 public static class NativeRoundMode {
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate void InstanceFn(IntPtr self,IntPtr method);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate void StaticFn(IntPtr method);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate byte BoolFn(IntPtr method);
  static InstanceFn storyHook,oldStory,demoHook,oldDemo;
  static StaticFn guideHook,oldGuide;
  static BoolFn hiddenHook,oldHidden;
  static IntPtr sessionType,userDataType,playerType,worldType,fieldType,saveType,contentType,guideType,uiType;
  static readonly object installLock=new object();
  static bool attempted,installed,verified;static int errors;
  public static bool Installed {get{return installed;}}
  public static bool CapabilitiesVerified {get{return verified;}}
  // Read Active and NativeDemoEndVisible on Unity's main thread (GameControl).
  // No cached host approval survives leaving, a client join or a root change.
  public static bool Active {get{return OwnHost(IntPtr.Zero);}}
  public static string Status {get;private set;}
  public static string LastError {get;private set;}
  static NativeRoundMode(){Status="not-installed";LastError="";}
  public static long SuppressedDemoEndCount {get;private set;}
  public static long SuppressedStoryCheckCount {get;private set;}
  public static long SuppressedGuideTickCount {get;private set;}
  public static bool? NativeDemoEndVisible {
   get {
    if(!installed)return null;
    try {var ui=N.Static(uiType,"get_Instance");if(ui==IntPtr.Zero)return null;var demo=N.Call(ui,"get_DemoEnd");return demo==IntPtr.Zero?(bool?)null:N.Bool(N.Call(demo,"get_Visible"));}
    catch(Exception e){Error(e);return null;}
   }
  }
  static IntPtr Cl(string ns,string name){return N.Class("CarrotPlanet.dll",ns,name);}
  static void Error(Exception e){LastError=e.Message;Status="scope-unverified";if(errors++<8)N.Log("NATIVE_ROUND_MODE_ERROR "+e.Message);}
  static IntPtr Target(IntPtr module,IntPtr type,string name,int args,int rva){
   var p=N.MethodPointer(type,name,args);
   if(p!=IntPtr.Add(module,rva))throw new InvalidOperationException("Round-mode native address mismatch: "+name+" expected RVA 0x"+rva.ToString("x"));
   return p;
  }
  static T Bind<T>(IntPtr p) where T:class {
   if(p==IntPtr.Zero)throw new InvalidOperationException("Round-mode trampoline unavailable.");
   return Marshal.GetDelegateForFunctionPointer(p,typeof(T)) as T;
  }
  public static void Install(){
   lock(installLock){
    if(installed)return;
    if(attempted)throw new InvalidOperationException("NativeRoundMode installation previously failed; restart the preview.");
    attempted=true;
    try {
     var module=N.GetModuleHandle("GameAssembly.dll");if(module==IntPtr.Zero)throw new Exception("Native module unavailable.");
     sessionType=Cl("CarrotPlanet","Session");userDataType=Cl("CarrotPlanet","UserData");
     playerType=Cl("CarrotPlanet.Net","NetPlayer");worldType=Cl("CarrotPlanet.Net","NetWorld");
     fieldType=Cl("CarrotPlanet","CarrotField");saveType=Cl("CarrotPlanet.Net","SaveSystem");
     contentType=Cl("CarrotPlanet.Net","NetContent");guideType=Cl("CarrotPlanet.UI","Guide");uiType=Cl("CarrotPlanet.UI","UiRoot");
     // Complete tables were resolved from the pinned metadata and checked
     // against disassembly. Never accept a mixture or an unknown Steam build.
     // Resolve and verify ALL capabilities before the first detour is installed.
     bool currentDemo=N.MethodPointer(contentType,"StoryCheck",0)==IntPtr.Add(module,0x714c40);
     // Steam build 27155743 / metadata108 / GameAssembly 222060590ba6…:
     // all four signatures and bodies re-inspected on 5 December 2026.
     bool updatedDemo=N.MethodPointer(contentType,"StoryCheck",0)==IntPtr.Add(module,0x768e40);
     bool build27311335=NativeToolProgression.IsBuild27311335();
   bool build27292742=NativeToolProgression.IsBuild27292742();
   bool build27230861=NativeToolProgression.IsBuild27230861();
     bool newestDemo=NativeToolProgression.NewestBuild(); // exact build27215856 hash pair
     bool latestDemo=NativeToolProgression.CurrentBuild(); // exact build27208859 hash pair
     bool previousDemo=NativeToolProgression.PreviousBuild(); // exact build27175814 hash pair
     var story=Target(module,contentType,"StoryCheck",0,build27311335?0x8a8530:build27292742?0x8a4a70:build27230861?0x81a8b0:newestDemo?0x818300:latestDemo?0x816080:previousDemo?0x7b5720:updatedDemo?0x768e40:currentDemo?0x714c40:0x68e760);
     var demo=Target(module,Cl("CarrotPlanet.UI","DemoEndScreen"),"Show",0,build27311335?0x694b80:build27292742?0x693d70:build27230861?0x6493d0:newestDemo?0x648ad0:latestDemo?0x647530:previousDemo?0x5fe9f0:updatedDemo?0x5c5c90:currentDemo?0x5743f0:0x529400);
     var guide=Target(module,guideType,"Tick",0,build27311335?0x725b30:build27292742?0x6e2890:build27230861?0x692530:newestDemo?0x691be0:latestDemo?0x6902a0:previousDemo?0x646e40:updatedDemo?0x60efe0:currentDemo?0x5d9c70:0x56e150);
     var hidden=Target(module,Cl("CarrotPlanet.UI","GuideHud"),"get_Hidden",0,build27311335?0x7207c0:build27292742?0x6dd520:build27230861?0x6a0910:newestDemo?0x69ffc0:latestDemo?0x69e680:previousDemo?0x654f20:updatedDemo?0x60bce0:currentDemo?0x5d6640:0x56ba40);
     N.Method(playerType,"get_Local",0);N.Method(playerType,"get_IsHost",0);
     N.Method(worldType,"get_Instance",0);N.Method(worldType,"get_IsServerInitialized",0);
     N.Method(fieldType,"get_Instance",0);N.Method(fieldType,"get_IsServer",0);N.Method(contentType,"get_Instance",0);
     N.Method(saveType,"get_Active",0);N.Method(saveType,"PlanetOf",1);N.Method(guideType,"ResetStatics",0);
     N.Method(uiType,"get_Instance",0);N.Method(uiType,"get_DemoEnd",0);N.Method(Cl("CarrotPlanet.UI","UiScreen"),"get_Visible",0);
     // Validate field access without changing the session or initializing a world.
     N.ReadStatic(sessionType,"Mode",4);N.ReadStatic(sessionType,"Leaving",1);N.StaticRef(userDataType,"_root");
     IntPtr p;
     storyHook=StoryCheck;Doorstop.Entrypoint.Hook(story,storyHook,out p);oldStory=Bind<InstanceFn>(p);
     demoHook=DemoEnd;Doorstop.Entrypoint.Hook(demo,demoHook,out p);oldDemo=Bind<InstanceFn>(p);
     guideHook=GuideTick;Doorstop.Entrypoint.Hook(guide,guideHook,out p);oldGuide=Bind<StaticFn>(p);
     hiddenHook=GuideHidden;Doorstop.Entrypoint.Hook(hidden,hiddenHook,out p);oldHidden=Bind<BoolFn>(p);
     verified=installed=true;Status="waiting-private-host";
     N.Log("NATIVE_ROUND_MODE_INSTALLED capabilities=StoryCheck,DemoEndScreen.Show,Guide.Tick,GuideHud.Hidden; private host only; original delegates retained.");
    }catch(Exception e){Status="install-failed";LastError=e.Message;N.Log("NATIVE_ROUND_MODE_INSTALL_FAILED "+e);throw;}
   }
  }
  static string Full(string path){return Path.GetFullPath(path).TrimEnd(Path.DirectorySeparatorChar,Path.AltDirectorySeparatorChar);}
  static bool Inactive(string reason){Status=reason;return false;}
  static bool OwnHost(IntPtr content){
   if(!installed)return false;
   try {
    if(!Doorstop.Entrypoint.SaveIsolationReady)return Inactive("waiting-private-root");
    if(BitConverter.ToInt32(N.ReadStatic(sessionType,"Mode",4),0)!=0||N.ReadStatic(sessionType,"Leaving",1)[0]!=0)return Inactive("outside-host-session");
    var world=N.Static(worldType,"get_Instance");
    if(world==IntPtr.Zero||!N.Bool(N.Call(world,"get_IsServerInitialized")))return Inactive("waiting-host-world");
    var player=N.Static(playerType,"get_Local");
    if(player==IntPtr.Zero||!N.Bool(N.Call(player,"get_IsHost")))return Inactive("outside-local-host");
    var field=N.Static(fieldType,"get_Instance");
    if(field==IntPtr.Zero||!N.Bool(N.Call(field,"get_IsServer")))return Inactive("waiting-server-field");
    if(content!=IntPtr.Zero&&content!=N.Static(contentType,"get_Instance"))return Inactive("outside-current-content");
    string expected=Environment.GetEnvironmentVariable("CARROT_USER_DATA");
    if(string.IsNullOrWhiteSpace(expected))expected=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData),"TikMnG","CarrotPlanet",WorldSetup.StorageSchema);
    string actual=N.ReadText(N.StaticRef(userDataType,"_root"));
    if(string.IsNullOrWhiteSpace(actual)||!string.Equals(Full(actual),Full(expected),StringComparison.OrdinalIgnoreCase))return Inactive("outside-private-root");
    int slot=N.Int(N.Static(saveType,"get_Active"));if(slot<0)return Inactive("waiting-private-slot");
    string planet=N.ReadText(N.Static(saveType,"PlanetOf",N.Arg.I(slot)));
    if(string.IsNullOrWhiteSpace(planet)||!Full(planet).StartsWith(Full(expected)+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase))return Inactive("outside-private-slot");
    Status="active-private-host";LastError="";return true;
   }catch(Exception e){Error(e);return false;}
  }
  static void StoryCheck(IntPtr self,IntPtr method){
   if(self!=IntPtr.Zero&&OwnHost(self)){SuppressedStoryCheckCount++;return;}
   oldStory(self,method);
  }
  static void DemoEnd(IntPtr self,IntPtr method){
   if(self!=IntPtr.Zero&&OwnHost(IntPtr.Zero)){SuppressedDemoEndCount++;N.Log("NATIVE_ROUND_MODE_DEMO_END_SUPPRESSED count="+SuppressedDemoEndCount);return;}
   oldDemo(self,method);
  }
  static void GuideTick(IntPtr method){
   if(!OwnHost(IntPtr.Zero)){oldGuide(method);return;}
   try {N.Static(guideType,"ResetStatics");SuppressedGuideTickCount++;}
   catch(Exception e){Error(e);oldGuide(method);}
  }
  static byte GuideHidden(IntPtr method){return OwnHost(IntPtr.Zero)?(byte)1:oldHidden(method);}
 }
}
