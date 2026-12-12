using System;
using System.IO;
using System.Diagnostics;
using System.Security.Cryptography;
using System.Runtime.InteropServices;
using N=TikMnG.Carrot.NativeRuntime;
using A=TikMnG.Carrot.NativeRuntime.Arg;
namespace TikMnG.Carrot {
 // Install once from GameControl.Initialize, after Bootstrap's existing Stat hooks.
 // Bootstrap.Stat must route its value through StatValue; never hook Stats twice.
 // No journal, receipts, LIVE ownership or native upgrade-array writes here.
 public static class NativeToolProgression {
  public const string Build27311335AssemblyHash="bbeb670f305217eeb348c99f81d57c8b7dcd924eba82c14560e21eaa79834460";
  public const string Build27311335MetadataHash="2eafce6173cb67fc3dbaaefc5df978bfc2e8f33ae4e240c771892fc42b0771dd";
  public const string Build27292742AssemblyHash="2892201179289d07d881cdf82023bd8c5a1dfde42952daa7256963f65f6c0a0e";
  public const string Build27292742MetadataHash="f6abc6f273b9f10a19e76b025af9a9b5660e731aedf88c40483ccdbf17606701";
  public const string Build27230861AssemblyHash="5085eece498fd96cbefa640e5f9dc11c193f98c8f454643262ac659d8a10717e";
  public const string Build27230861MetadataHash="7561533609c0a5ae32bf045b2ee52a7069ff1c0dc524f5f3a30e315fe397a003";
  public const string NewestAssemblyHash="20b7008163d4d067c9872ea07461081438ba9c3deaa97ce56076574cc3e32921";
  public const string NewestMetadataHash="73829bc04401d5fbc69d402f939d53c359d630b0f4a30f8a743bbe43dd0fbdc9";
  public const string AssemblyHash="af2e69b606b010724106c1b19f5b53c2f3e195ef781b1821bfab61a3a0c35050";
  public const string MetadataHash="a0ce0fdbba3bbcf7b9cacafc02142f7f3f915a8fb2f9d06dc008f37cdf6ce7a4";
  public const string PreviousAssemblyHash="4b762c1a1ba34e1537142e44c34709bdba8ef06ad9d6dfe405d03c2fe1dc4ef2";
  public const string PreviousMetadataHash="65f6b63747054c5a76aa95772d0c904d4048b3cb29043d7f7b3e7c91f874a593";
  public const string LegacyAssemblyHash="222060590ba62060f3f0f396b02cc887072727809bbfd2bd8523c5f1a83b6fa7";
  public const string LegacyMetadataHash="d1b4423d3349b826ea9c9501bd5204417e239ad3f29b9869bb16259478b82879";
  public static int CurrentTier {get;private set;}
  public static bool HasSelection {get;private set;}
  public static bool Installed {get;private set;}
  public static ToolProgression.StrikeAreaPolicy Policy {get;private set;}
  public static string Name {get{return ToolProgression.Name(CurrentTier);}}
  public static float Radius {get{return ToolProgression.Radius(CurrentTier,Policy);}}
  static IntPtr playerType,localPlayer,localTools,localHold;
  static bool attempted;
  static int errors;
  [ThreadStatic] static bool ownScope;
  [ThreadStatic] static int scopeTool;
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate void TickFn(IntPtr self,IntPtr method);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate void RakeFn(IntPtr self,IntPtr from,IntPtr fromRight,IntPtr to,IntPtr toRight,byte on,IntPtr method);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate void VacuumFn(IntPtr self,IntPtr point,float dt,byte on,IntPtr method);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate void LauncherFn(IntPtr self,IntPtr point,IntPtr owner,byte bomblet,byte single,IntPtr method);
  static TickFn updateHook,oldUpdate,viewHook,oldView,holdHook,oldHold;
  static RakeFn rakeHook,oldRake;
  static VacuumFn vacuumHook,oldVacuum;
  static LauncherFn launcherHook,oldLauncher;
  struct Scope:IDisposable {
   readonly bool previous;readonly int tool;
   public Scope(bool mine,int family){previous=ownScope;tool=scopeTool;ownScope=mine;scopeTool=family;}
   public void Dispose(){ownScope=previous;scopeTool=tool;}
  }
  static bool Ready {get{return Installed&&HasSelection&&WorldSetup.Ready&&Doorstop.Entrypoint.SaveIsolationReady&&!GameCheckpoint.Blocked&&!GameCheckpoint.PendingClose&&!GameCheckpoint.CloseCommitted;}}
  static bool Mine(IntPtr player){return Ready&&player!=IntPtr.Zero&&player==localPlayer;}
  static T Bind<T>(IntPtr pointer) where T:class{return Marshal.GetDelegateForFunctionPointer(pointer,typeof(T)) as T;}
  static string Hash(string path){using(var sha=SHA256.Create())using(var input=File.OpenRead(path))return BitConverter.ToString(sha.ComputeHash(input)).Replace("-","").ToLowerInvariant();}
  public static bool SupportedHashes(string assembly,string metadata){return Build27311335Hashes(assembly,metadata)||Build27292742Hashes(assembly,metadata)||Build27230861Hashes(assembly,metadata)||NewestHashes(assembly,metadata)||CurrentHashes(assembly,metadata)||PreviousHashes(assembly,metadata)||(string.Equals(assembly,LegacyAssemblyHash,StringComparison.OrdinalIgnoreCase)&&string.Equals(metadata,LegacyMetadataHash,StringComparison.OrdinalIgnoreCase));}
  static bool Build27311335Hashes(string assembly,string metadata){return string.Equals(assembly,Build27311335AssemblyHash,StringComparison.OrdinalIgnoreCase)&&string.Equals(metadata,Build27311335MetadataHash,StringComparison.OrdinalIgnoreCase);}
  public static bool IsBuild27311335(){string root=Path.GetDirectoryName(Process.GetCurrentProcess().MainModule.FileName);return Build27311335Hashes(Hash(Path.Combine(root,"GameAssembly.dll")),Hash(Path.Combine(root,"Game_Data/il2cpp_data/Metadata/global-metadata.dat")));}
  static bool Build27292742Hashes(string assembly,string metadata){return string.Equals(assembly,Build27292742AssemblyHash,StringComparison.OrdinalIgnoreCase)&&string.Equals(metadata,Build27292742MetadataHash,StringComparison.OrdinalIgnoreCase);}
  public static bool IsBuild27292742(){string root=Path.GetDirectoryName(Process.GetCurrentProcess().MainModule.FileName);return Build27292742Hashes(Hash(Path.Combine(root,"GameAssembly.dll")),Hash(Path.Combine(root,"Game_Data/il2cpp_data/Metadata/global-metadata.dat")));}
  static bool Build27230861Hashes(string assembly,string metadata){return string.Equals(assembly,Build27230861AssemblyHash,StringComparison.OrdinalIgnoreCase)&&string.Equals(metadata,Build27230861MetadataHash,StringComparison.OrdinalIgnoreCase);}
  public static bool IsBuild27230861(){string root=Path.GetDirectoryName(Process.GetCurrentProcess().MainModule.FileName);return Build27230861Hashes(Hash(Path.Combine(root,"GameAssembly.dll")),Hash(Path.Combine(root,"Game_Data/il2cpp_data/Metadata/global-metadata.dat")));}
  static bool NewestHashes(string assembly,string metadata){return string.Equals(assembly,NewestAssemblyHash,StringComparison.OrdinalIgnoreCase)&&string.Equals(metadata,NewestMetadataHash,StringComparison.OrdinalIgnoreCase);}
  public static bool NewestBuild(){string root=Path.GetDirectoryName(Process.GetCurrentProcess().MainModule.FileName);return NewestHashes(Hash(Path.Combine(root,"GameAssembly.dll")),Hash(Path.Combine(root,"Game_Data/il2cpp_data/Metadata/global-metadata.dat")));}
  static bool PreviousHashes(string assembly,string metadata){return string.Equals(assembly,PreviousAssemblyHash,StringComparison.OrdinalIgnoreCase)&&string.Equals(metadata,PreviousMetadataHash,StringComparison.OrdinalIgnoreCase);}
  static bool CurrentHashes(string assembly,string metadata){return string.Equals(assembly,AssemblyHash,StringComparison.OrdinalIgnoreCase)&&string.Equals(metadata,MetadataHash,StringComparison.OrdinalIgnoreCase);}
  public static bool CurrentBuild(){string root=Path.GetDirectoryName(Process.GetCurrentProcess().MainModule.FileName);return CurrentHashes(Hash(Path.Combine(root,"GameAssembly.dll")),Hash(Path.Combine(root,"Game_Data/il2cpp_data/Metadata/global-metadata.dat")));}
  public static bool PreviousBuild(){string root=Path.GetDirectoryName(Process.GetCurrentProcess().MainModule.FileName);return PreviousHashes(Hash(Path.Combine(root,"GameAssembly.dll")),Hash(Path.Combine(root,"Game_Data/il2cpp_data/Metadata/global-metadata.dat")));}
  static IntPtr Target(IntPtr type,string method,int count,int rva){var pointer=N.MethodPointer(type,method,count);if(pointer.ToInt64()-N.GetModuleHandle("GameAssembly.dll").ToInt64()!=rva)throw new InvalidOperationException("Unverified tool method: "+method);return pointer;}
  public static void Install(ToolProgression.StrikeAreaPolicy policy){
   ToolProgression.ValidatePolicy(policy);
   if(Installed){if(Policy!=policy)throw new InvalidOperationException("Tool policy already installed.");return;}
   if(attempted)throw new InvalidOperationException("Tool progression installation previously failed.");
   attempted=true;
   string root=Path.GetDirectoryName(Process.GetCurrentProcess().MainModule.FileName);
   string assembly=Hash(Path.Combine(root,"GameAssembly.dll")),metadata=Hash(Path.Combine(root,"Game_Data/il2cpp_data/Metadata/global-metadata.dat"));
   if(!SupportedHashes(assembly,metadata))throw new InvalidOperationException("Unsupported native tool build.");
   bool build27311335=Build27311335Hashes(assembly,metadata);
   bool build27292742=Build27292742Hashes(assembly,metadata);
   bool build27230861=Build27230861Hashes(assembly,metadata);
   bool newestBuild=NewestHashes(assembly,metadata);
   bool currentBuild=CurrentHashes(assembly,metadata);
   bool previousBuild=PreviousHashes(assembly,metadata);
   playerType=N.Class("CarrotPlanet.dll","CarrotPlanet.Net","NetPlayer");
   var tools=N.Class("CarrotPlanet.dll","CarrotPlanet","PlayerTools");
   var view=N.Class("CarrotPlanet.dll","CarrotPlanet","ViewModel");
   var hold=N.Class("CarrotPlanet.dll","CarrotPlanet","ToolHold");
   var content=N.Class("CarrotPlanet.dll","CarrotPlanet.Net","NetContent");
   // Resolve every target against its independently verified build table before hooking.
   var update=Target(tools,"Update",0,build27311335?0x4165d0:build27292742?0x416a60:build27230861?0x3e1b30:newestBuild?0x3e1b10:currentBuild?0x3e1af0:previousBuild?0x3b1ae0:0x387790);
   var viewLate=Target(view,"LateUpdate",0,build27311335?0x43e310:build27292742?0x44fdd0:build27230861?0x419e90:newestBuild?0x419610:currentBuild?0x4195f0:previousBuild?0x3cf6e0:0x3a4440);
   var holdLate=Target(hold,"LateUpdate",0,build27311335?0x4323c0:build27292742?0x42c110:build27230861?0x3f7260:newestBuild?0x3f7200:currentBuild?0x3f71e0:previousBuild?0x3c53a0:0x39a310);
   var rake=Target(playerType,"RpcLogic___CmdRake___2644746512",5,build27311335?0x8fecd0:build27292742?0x8f9890:build27230861?0x88ca60:newestBuild?0x88a230:currentBuild?0x887d40:previousBuild?0x7e7e00:0x79bba0);
   var vacuum=Target(playerType,"RpcLogic___CmdVacuum___828333146",3,build27311335?0x900bb0:build27292742?0x8fb710:build27230861?0x88e8e0:newestBuild?0x88c0b0:currentBuild?0x889bc0:previousBuild?0x7e9c60:0x79d9d0);
   var launcher=Target(content,"LauncherBlast",4,build27311335?0x88f320:build27292742?0x88b9b0:build27230861?0x8039d0:newestBuild?0x8018e0:currentBuild?0x7ff6f0:previousBuild?0x7a0850:0x7548a0);
   Policy=policy;IntPtr previous;
   updateHook=Update;Doorstop.Entrypoint.Hook(update,updateHook,out previous);oldUpdate=Bind<TickFn>(previous);
   viewHook=ViewLate;Doorstop.Entrypoint.Hook(viewLate,viewHook,out previous);oldView=Bind<TickFn>(previous);
   holdHook=HoldLate;Doorstop.Entrypoint.Hook(holdLate,holdHook,out previous);oldHold=Bind<TickFn>(previous);
   rakeHook=Rake;Doorstop.Entrypoint.Hook(rake,rakeHook,out previous);oldRake=Bind<RakeFn>(previous);
   vacuumHook=Vacuum;Doorstop.Entrypoint.Hook(vacuum,vacuumHook,out previous);oldVacuum=Bind<VacuumFn>(previous);
   launcherHook=Launcher;Doorstop.Entrypoint.Hook(launcher,launcherHook,out previous);oldLauncher=Bind<LauncherFn>(previous);
   Installed=true;
  }
  // Call only after checkpoint validation/restoration. Observe does not persist.
  public static void Observe(IntPtr player){
   if(!Installed)return;
   if(player==IntPtr.Zero||!WorldSetup.Ready||!Doorstop.Entrypoint.SaveIsolationReady||!N.Bool(N.Call(player,"get_IsHost"))||player!=N.Static(playerType,"get_Local")){Reset();return;}
   var tools=N.Call(player,"get_Tools");int tool=N.Byte(N.Call(tools,"get_Tool"));
   if(tool<0||tool>4){Reset();return;}
   bool keep=HasSelection&&player==localPlayer&&tools==localTools&&ToolProgression.Tool(CurrentTier)==tool;
   localPlayer=player;localTools=tools;localHold=N.RefField(tools,"_hold");
   if(!keep)CurrentTier=ToolProgression.FirstTier(tool);
   HasSelection=true;
  }
  static void RequirePlayer(IntPtr player){Observe(player);if(!Ready||player!=localPlayer)throw new InvalidOperationException("Tool progression requires the ready local private host.");}
  public static int SetTier(IntPtr player,int tier){
   if(!ToolProgression.Valid(tier))throw new ArgumentOutOfRangeException("tier");
   RequirePlayer(player);int family=ToolProgression.Tool(tier);
   if(N.Byte(N.Call(localTools,"get_Tool"))!=family)N.Call(localTools,"Select",A.I(family));
   if(N.Byte(N.Call(localTools,"get_Tool"))!=family)throw new InvalidOperationException("Native tool selection did not commit.");
   CurrentTier=tier;return tier;
  }
  public static int Shift(IntPtr player,int direction,int steps){RequirePlayer(player);return SetTier(player,ToolProgression.Next(CurrentTier,direction,steps));}
  public static int SelectFamily(IntPtr player,int tool){if(tool<0||tool>4)throw new ArgumentOutOfRangeException("tool");return SetTier(player,ToolProgression.FirstTier(tool));}
  public static float RadiusForTool(int tool){return Ready&&ToolProgression.Tool(CurrentTier)==tool?Radius:ToolProgression.BaseRadius(tool);}
  // Called by Bootstrap's existing float delegate. Never changes paws, bot reach,
  // viewer hands, damage, timers, salvo count, native levels or unrelated owners.
  public static float StatValue(string name,float approved){
   if(!Ready||!ownScope||ToolProgression.Tool(CurrentTier)!=scopeTool)return approved;
   switch(name){case "ForkWidth":return scopeTool==1?2*Radius:approved;case "VacRadius":return scopeTool==2?Radius:approved;case "LauncherRadius":return scopeTool==3?Radius:approved;default:return approved;}
  }
  static void Update(IntPtr self,IntPtr method){
   // Native hotkeys may switch families between mod ticks. Observe once before
   // normal input consumes stats; a native family switch migrates to rank I.
   try{if(Installed)Observe(N.Static(playerType,"get_Local"));}catch(Exception e){Reset();Error(e);}
   using(new Scope(Ready&&self==localTools,ToolProgression.Tool(CurrentTier)))oldUpdate(self,method);
  }
  static void Rake(IntPtr self,IntPtr from,IntPtr right,IntPtr to,IntPtr toRight,byte on,IntPtr method){using(new Scope(Mine(self),1))oldRake(self,from,right,to,toRight,on,method);}
  static void Vacuum(IntPtr self,IntPtr point,float dt,byte on,IntPtr method){using(new Scope(Mine(self),2))oldVacuum(self,point,dt,on,method);}
  static void Launcher(IntPtr self,IntPtr point,IntPtr owner,byte bomblet,byte single,IntPtr method){using(new Scope(Mine(owner),3))oldLauncher(self,point,owner,bomblet,single,method);}
  sealed class Model {
   public IntPtr Transform;public byte[] Original;
   public void Restore(){if(Transform!=IntPtr.Zero&&Alive(Transform))N.Call(Transform,"set_localScale",A.Bytes(Original));Transform=IntPtr.Zero;Original=null;}
   public void Scale(IntPtr transform,float factor,bool nativeWidth){
    if(!Alive(transform))return;
    Transform=transform;Original=N.CopyUnboxed(N.Call(transform,"get_localScale"),12);
    var scaled=(byte[])Original.Clone();
    for(int i=0;i<3;i++){float value=BitConverter.ToSingle(scaled,i*4);if(!(nativeWidth&&i==0))value*=factor;Buffer.BlockCopy(BitConverter.GetBytes(value),0,scaled,i*4,4);}
    N.Call(transform,"set_localScale",A.Bytes(scaled));
   }
  }
  static readonly Model viewModel=new Model(),heldModel=new Model();
  static bool Alive(IntPtr obj){return obj!=IntPtr.Zero&&N.Bool(N.Static(N.Class("UnityEngine.CoreModule.dll","UnityEngine","Object"),"op_Implicit",A.Ref(obj)));}
  static void ScaleModel(IntPtr owner,Model state,bool view){
   if(!Ready)return;int tool=ToolProgression.Tool(CurrentTier);if(tool==0)return;
   // Rake head X already comes from ForkWidth in the native LateUpdate. Scaling
   // it a second time would make the visible width disagree with real harvest.
   string field=tool==1?"_rakeHead":tool==2?"_vacuum":tool==3?"_launcher":view?"_beacon":null;
   if(field!=null)state.Scale(N.RefField(owner,field),ToolProgression.ModelScale(CurrentTier),tool==1);
  }
  static void ViewLate(IntPtr self,IntPtr method){
   bool mine=Ready&&N.RefField(self,"_tools")==localTools;
   if(mine)try{viewModel.Restore();}catch(Exception e){Error(e);}
   using(new Scope(mine,ToolProgression.Tool(CurrentTier)))oldView(self,method);
   if(mine)try{ScaleModel(self,viewModel,true);}catch(Exception e){Error(e);}
  }
  static void HoldLate(IntPtr self,IntPtr method){
   bool mine=Ready&&self==localHold;
   if(mine)try{heldModel.Restore();}catch(Exception e){Error(e);}
   using(new Scope(mine,ToolProgression.Tool(CurrentTier)))oldHold(self,method);
   if(mine)try{ScaleModel(self,heldModel,false);}catch(Exception e){Error(e);}
  }
  public static void Reset(){
   try{viewModel.Restore();heldModel.Restore();}catch(Exception e){Error(e);}
   HasSelection=false;CurrentTier=0;localPlayer=localTools=localHold=IntPtr.Zero;
  }
  static void Error(Exception error){if(errors++<5)N.Log("Tool progression: "+error);}
 }
}
