using System;
using System.IO;
using System.Runtime.InteropServices;
using N=TikMnG.Ant.NativeRuntime;
using A=TikMnG.Ant.NativeRuntime.Arg;
namespace TikMnG.Ant {
 // Menu navigation never loads a save or leaves the current garden scene.
 public static class AntShell {
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]delegate void Fn(IntPtr self,IntPtr method);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]delegate void ButtonFn(IntPtr self,IntPtr button,IntPtr method);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]delegate void StaticFn(IntPtr method);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]delegate void SettingsFn(IntPtr data,IntPtr method);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]delegate IntPtr DefaultsFn(IntPtr method);
  static DefaultsFn defaultsHook,defaultsOriginal;
  static bool initialGraphicsApplied;
  static bool initialMusicApplied;
  static StaticFn applyHook,applyOriginal;
  static SettingsFn applyDataHook,applyDataOriginal;
  static Fn refreshHook,refreshOriginal;
  public static bool IsOpen {get;private set;}
  static AntShell(){IsOpen=true;}
  public static bool HasStarted {get;private set;}
  public static bool BlocksGameplay {get{return !HasStarted||SettingsOpen;}}
  public static bool Ready {get{return AntGame.IsReady&&!AntNativeFood.IsPreparing;}}
  static IntPtr settings;static float nextHide;static int errors;
  static IntPtr settingsOwner,settingsInput,settingsCamera;
  static bool settingsSession,settingsClosing,settingsRestoring,ownerWasPaused,inputWasBlocked,cameraWasSuspended;
  static int cursorBeforeSettings,settingsOpenedFrame=-1,lastEscapeFrame=-1;
  static float nextEscape,settingsTimeScale;
  static IntPtr Ui(string name){return N.Class("Assembly-CSharp.dll","SfANT.Gameplay.UI",name);}
  static bool Alive(IntPtr value){return value!=IntPtr.Zero&&N.Bool(N.Static(U.Core("Object"),"op_Implicit",A.Ref(value)));}
  static bool NativeSettingsOpen {get{return Alive(settings)&&N.Bool(N.Call(settings,"get_IsOpen"));}}
  public static bool SettingsOpen {get{return settingsClosing||settingsRestoring||NativeSettingsOpen;}}
  static void HideRoot(IntPtr owner){if(!Alive(owner))return;var root=N.RefField(owner,"menuRoot");if(Alive(root))U.Active(root,false);}
  static void HideAll(){HideRoot(U.Find(Ui("MainMenuUI")));HideRoot(U.Find(Ui("PauseMenuUI")));}
  static void InstallAction(IntPtr type,string name,Action action){Fn hook=delegate(IntPtr self,IntPtr mi){try{HideRoot(self);action();}catch(Exception e){Error(e);}};IntPtr old;Doorstop.Entrypoint.Hook(N.MethodPointer(type,name,0),hook,out old);}
  static void HideAfterAwake(IntPtr type){Fn old=null;Fn hook=delegate(IntPtr self,IntPtr mi){old(self,mi);try{HideRoot(self);}catch(Exception e){Error(e);}};IntPtr p;Doorstop.Entrypoint.Hook(N.MethodPointer(type,"Awake",0),hook,out p);old=(Fn)Marshal.GetDelegateForFunctionPointer(p,typeof(Fn));}
  static void ReplaceShowMenu(IntPtr type){InstallAction(type,"ShowMenu",ShowNativeMenu);ButtonFn hook=delegate(IntPtr self,IntPtr button,IntPtr mi){try{HideRoot(self);ShowNativeMenu();}catch(Exception e){Error(e);}};IntPtr p;Doorstop.Entrypoint.Hook(Marshal.ReadIntPtr(N.Exact(type,"ShowMenu","UnityEngine.UI.Button")),hook,out p);}
  public static void Install(){
   var main=Ui("MainMenuUI");var pause=Ui("PauseMenuUI");
   InstallSettingsPolicy();
   // Signatures come from this build's Cpp2IL metadata, not another Unity game.
   HideAfterAwake(main);HideAfterAwake(pause);ReplaceShowMenu(main);ReplaceShowMenu(pause);
   InstallAction(pause,"OnPausePressed",Escape);InstallAction(pause,"Toggle",Escape);
   InstallAction(pause,"Pause",ShowNativeMenu);
   InstallAction(pause,"SaveAndExit",delegate{AntGame.Save();OpenPanel();});
   Fn closeOriginal=null;Fn close=delegate(IntPtr self,IntPtr mi){
    bool owned=self==settings&&settingsSession;
    // Both the pause action and SettingsPanelUI.OnBack can receive one Escape.
    if(owned&&(settingsClosing||settingsRestoring||U.Frame==settingsOpenedFrame))return;
    if(owned){settingsClosing=true;DebounceEscape();}
    try{closeOriginal(self,mi);}
    finally{if(owned){try{if(!NativeSettingsOpen)RestoreSettings();}catch(Exception e){Error(e);}finally{settingsClosing=false;}}}
   };IntPtr oldClose;Doorstop.Entrypoint.Hook(N.MethodPointer(Ui("SettingsPanelUI"),"Close",0),close,out oldClose);closeOriginal=(Fn)Marshal.GetDelegateForFunctionPointer(oldClose,typeof(Fn));
   N.Log("ANT_SHELL_READY: Escape native audio/graphics settings; B broadcast/actions");
  }
  static void Error(Exception e){if(errors++<8)N.Log("Ant shell: "+e);}
  static void LockSettingsData(IntPtr data){
   if(data==IntPtr.Zero)return;
   // Native WindowMode.Windowed keeps the desktop title bar; AntWindow maximizes.
   N.SetField(data,"windowMode",BitConverter.GetBytes(2));
   N.SetField(data,"cameraFov",BitConverter.GetBytes(AntMovement.FixedFov));
  }
  static void LowGraphicsDefaults(IntPtr data){
   if(data==IntPtr.Zero)return;
   // Balanced quality: High=2, shadows Low=1, textures Full=1.
   // Native Apply owns the engine quality mapping.
   N.SetField(data,"quality",BitConverter.GetBytes(2));
   N.SetField(data,"shadows",BitConverter.GetBytes(1));
   N.SetField(data,"textures",BitConverter.GetBytes(1));
  }
  static bool HasSavedGraphic(string name){return N.Bool(N.Static(U.Core("PlayerPrefs"),"HasKey",A.String("SfANT.Settings."+name)));}
  static void ApplyMusicPreference(IntPtr data){
   if(initialMusicApplied||data==IntPtr.Zero)return;
   var prefs=U.Core("PlayerPrefs");
   const string marker="TikMnG.AntGarden.MusicHalf.v1", key="SfANT.Settings.MusicVolume";
   bool first=!N.Bool(N.Static(prefs,"HasKey",A.String(marker)));
   float previous=BitConverter.ToSingle(N.ReadField(data,"musicVolume",4),0);
   // Native Load rounds the slider to 5-point steps. Read the exact saved
   // gain so half of a setting such as 75% stays 37.5% after restart.
   float reduced=first?previous*.5f:N.Float(N.Static(prefs,"GetFloat",A.String(key),A.F(previous)));
   reduced=Math.Max(0,Math.Min(1,reduced));
   if(reduced!=previous){
    N.SetField(data,"musicVolume",BitConverter.GetBytes(reduced));
    N.Static(Ui("GameSettings"),"ApplyAudio",A.Ref(data));
   }
   if(first){
    N.Static(prefs,"SetFloat",A.String(key),A.F(reduced));
    N.Static(prefs,"SetInt",A.String(marker),A.I(1));
    N.Static(prefs,"Save");
    N.Log("ANT_MUSIC_HALF before="+previous+" after="+reduced);
   }
   initialMusicApplied=true;
  }
  public static void EnforceSettings(){
   var data=N.Static(Ui("GameSettings"),"get_Current");LockSettingsData(data);
   try{ApplyMusicPreference(data);}catch(Exception e){Error(e);}
   if(initialGraphicsApplied||data==IntPtr.Zero)return;
   // Native Bootstrap can load Current before our hooks are installed. Fill
   // only missing preferences in that case; explicit saved choices always win.
   bool quality=HasSavedGraphic("Quality"),shadows=HasSavedGraphic("Shadows"),textures=HasSavedGraphic("Textures");
   string marker=Path.Combine(AntGame.DataRoot,"graphics-balanced-026.marker");bool upgrade=!File.Exists(marker);
   if(upgrade||!quality)N.SetField(data,"quality",BitConverter.GetBytes(2));
   if(upgrade||!shadows)N.SetField(data,"shadows",BitConverter.GetBytes(1));
   if(upgrade||!textures)N.SetField(data,"textures",BitConverter.GetBytes(1));
   initialGraphicsApplied=true;
   if(upgrade||!quality||!shadows||!textures)N.Static(Ui("GameSettings"),"Apply");
   if(upgrade){foreach(string key in new[]{"Quality","Shadows","Textures"})N.Static(U.Core("PlayerPrefs"),"SetInt",A.String("SfANT.Settings."+key),A.I(key=="Quality"?2:1));N.Static(U.Core("PlayerPrefs"),"Save");File.WriteAllText(marker,"High/Low shadows/Full textures");}
   N.Log("ANT_GRAPHICS_DEFAULTS: balanced High/Low/Full; savedQuality="+quality+" quality="+BitConverter.ToInt32(N.ReadField(data,"quality",4),0)+" shadows="+BitConverter.ToInt32(N.ReadField(data,"shadows",4),0)+" textures="+BitConverter.ToInt32(N.ReadField(data,"textures",4),0));
  }
  static void LockSettingsControls(IntPtr panel){
   var slider=N.RefField(panel,"fovSlider");
   if(Alive(slider)){
    if(N.Float(N.Call(slider,"get_maxValue"))<AntMovement.FixedFov)N.Call(slider,"set_maxValue",A.F(AntMovement.FixedFov));
    N.Call(slider,"SetValueWithoutNotify",A.F(AntMovement.FixedFov));N.Call(slider,"set_interactable",A.B(false));
   }
   var display=N.RefField(panel,"displayModeDropdown");
   if(Alive(display)){N.Call(display,"SetValueWithoutNotify",A.I(2));N.Call(display,"set_interactable",A.B(false));}
  }
  static void InstallSettingsPolicy(){
   var type=Ui("GameSettings");IntPtr original;
   // Load reads saved per-field values over Defaults. Changing only the
   // fallback leaves the player's later native settings choices persistent.
   defaultsHook=delegate(IntPtr mi){var data=defaultsOriginal(mi);LowGraphicsDefaults(data);return data;};
   Doorstop.Entrypoint.Hook(N.MethodPointer(type,"Defaults",0),defaultsHook,out original);defaultsOriginal=(DefaultsFn)Marshal.GetDelegateForFunctionPointer(original,typeof(DefaultsFn));
   // Do not load Current from inside Apply: lazy Load may itself call Apply.
   applyHook=delegate(IntPtr mi){LockSettingsData(N.StaticRef(type,"current"));applyOriginal(mi);};
   Doorstop.Entrypoint.Hook(Marshal.ReadIntPtr(N.Exact(type,"Apply")),applyHook,out original);applyOriginal=(StaticFn)Marshal.GetDelegateForFunctionPointer(original,typeof(StaticFn));
   applyDataHook=delegate(IntPtr data,IntPtr mi){LockSettingsData(data);applyDataOriginal(data,mi);};
   Doorstop.Entrypoint.Hook(Marshal.ReadIntPtr(N.Exact(type,"Apply","SfANT.Gameplay.UI.GameSettingsData")),applyDataHook,out original);applyDataOriginal=(SettingsFn)Marshal.GetDelegateForFunctionPointer(original,typeof(SettingsFn));
   // Refresh the displayed draft before native labels are calculated. The other
   // controls and the original Apply audio/quality/language paths remain native.
   refreshHook=delegate(IntPtr self,IntPtr mi){
    LockSettingsData(N.RefField(self,"draft"));refreshOriginal(self,mi);LockSettingsControls(self);
   };
   Doorstop.Entrypoint.Hook(N.MethodPointer(Ui("SettingsPanelUI"),"RefreshControls",0),refreshHook,out original);refreshOriginal=(Fn)Marshal.GetDelegateForFunctionPointer(original,typeof(Fn));
  }
  static float UnscaledTime {get{return N.Float(N.Static(U.Core("Time"),"get_unscaledTime"));}}
  static void DebounceEscape(){lastEscapeFrame=U.Frame;nextEscape=UnscaledTime+.18f;}
  static void ShowNativeMenu(){if(HasStarted&&!settingsSession&&!settingsClosing)OpenPanel();}
  static void OpenPanel(){AntMenu.SetOpen(true);}
  public static void Escape(){
   int frame=U.Frame;if(frame==lastEscapeFrame||UnscaledTime<nextEscape||settingsClosing)return;
   if(Alive(settings)&&N.Int(N.Call(settings,"get_ClosedFrame"))==frame)return;
   DebounceEscape();if(SettingsOpen)N.Call(settings,"Close");else OpenSettings();
  }
  // The B header and Escape share the native session and its close debounce.
  public static void ToggleSettings(){Escape();}
  public static void Play(){if(!Ready)return;AntMenu.SetOpen(false);HasStarted=true;IsOpen=false;N.Static(U.Core("Cursor"),"set_lockState",A.I(1));N.Static(U.Core("Cursor"),"set_visible",A.B(false));N.Log("ANT_PLAY: remaining="+AntGame.Remaining+" secondTool="+AntGame.VacuumSelected);}
  public static void OpenLive(){AntMenu.SetOpen(true);}
  public static void OpenSettings(){
   if(SettingsOpen||settingsSession)return;
   var owner=U.Find(Ui("PauseMenuUI"));bool pauseOwner=Alive(owner);if(!pauseOwner)owner=U.Find(Ui("MainMenuUI"));if(!Alive(owner))return;
   var panel=N.RefField(owner,"settingsPanel");if(!Alive(panel))return;
   AntMenu.SuspendInput();
   // Snapshot only the state changed by native settings/pause navigation.
   cursorBeforeSettings=N.Int(N.Static(U.Core("Cursor"),"get_lockState"));
   settingsTimeScale=N.Float(N.Static(U.Core("Time"),"get_timeScale"));
   settingsInput=pauseOwner?N.RefField(owner,"input"):IntPtr.Zero;
   settingsCamera=pauseOwner?N.RefField(owner,"viewCamera"):IntPtr.Zero;
   ownerWasPaused=pauseOwner&&N.Bool(N.Call(owner,"get_IsPaused"));
   inputWasBlocked=Alive(settingsInput)&&N.Bool(N.Call(settingsInput,"get_InputBlocked"));
   cameraWasSuspended=Alive(settingsCamera)&&N.Bool(N.Call(settingsCamera,"get_CursorSuspended"));
   settings=panel;settingsOwner=owner;settingsSession=true;settingsOpenedFrame=U.Frame;
   try{
    EnforceSettings();
    N.Call(owner,"OpenSettings");HideRoot(owner);
    if(!NativeSettingsOpen){RestoreSettings();return;}
    if(Alive(settingsInput))N.Call(settingsInput,"set_InputBlocked",A.B(true));
    if(Alive(settingsCamera))N.Call(settingsCamera,"set_CursorSuspended",A.B(true));
    N.Static(U.Core("Cursor"),"set_lockState",A.I(0));N.Static(U.Core("Cursor"),"set_visible",A.B(true));
   }catch{if(!NativeSettingsOpen)RestoreSettings();throw;}
  }
  static void RestoreSettings(){
   if(!settingsSession||settingsRestoring)return;settingsRestoring=true;
   try{
   DebounceEscape();
   // Native Closed handlers may try ShowMenu. Keep their route suppressed until
   // Resume and cursor/input restoration have finished; leave the B state alone.
   if(Alive(settingsOwner)){
    if(N.ObjectName(settingsOwner)=="PauseMenuUI"&&!ownerWasPaused&&N.Bool(N.Call(settingsOwner,"get_IsPaused")))N.Call(settingsOwner,"Resume");
    HideRoot(settingsOwner);
   }
   if(Alive(settingsInput))N.Call(settingsInput,"set_InputBlocked",A.B(inputWasBlocked));
   if(Alive(settingsCamera))N.Call(settingsCamera,"set_CursorSuspended",A.B(cameraWasSuspended));
   N.Static(U.Core("Time"),"set_timeScale",A.F(settingsTimeScale));
   int mode=AntMenu.IsOpen?0:cursorBeforeSettings;
   N.Static(U.Core("Cursor"),"set_lockState",A.I(mode));N.Static(U.Core("Cursor"),"set_visible",A.B(mode==0));
   settingsSession=false;settingsOwner=settingsInput=settingsCamera=IntPtr.Zero;
   }finally{settingsRestoring=false;}
  }
  public static void Tick(){try{if(settingsSession&&!settingsClosing&&!NativeSettingsOpen)RestoreSettings();if(U.Time>=nextHide){nextHide=U.Time+.2f;HideAll();}if(IsOpen||AntMenu.IsOpen||SettingsOpen){N.Static(U.Core("Cursor"),"set_lockState",A.I(0));N.Static(U.Core("Cursor"),"set_visible",A.B(true));}}catch(Exception e){Error(e);}}
 }
}
