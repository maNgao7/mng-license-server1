using System;
using System.IO;
using System.Text;
using Newtonsoft.Json;
#if !MARKET_WINDOW_MODEL
using System.Runtime.InteropServices;
using UnityEngine;
using UnityEngine.InputSystem;
#endif

namespace TikMnG.Market {
 internal sealed class MarketWindowPreferences {
  [JsonProperty(Required=Required.Always)]public int schema=1;
  [JsonProperty(Required=Required.Always)]public int width=1280;
  [JsonProperty(Required=Required.Always)]public int height=800;
  [JsonProperty(Required=Required.Always)]public string mode="windowed";
  internal bool Valid {get{return schema==1&&ValidSize(width,height)&&(mode=="windowed"||mode=="borderless");}}
  internal static bool ValidSize(int w,int h){return w>=640&&h>=360&&w<=16384&&h<=8640;}
 }
 internal sealed class MarketWindowState {
  internal readonly MarketWindowPreferences Value;
  internal bool Dirty {get;private set;}
  double changedAt;
  internal MarketWindowState(MarketWindowPreferences value){Value=value!=null&&value.Valid?value:new MarketWindowPreferences();}
  internal void SetMode(bool borderless,double now){string mode=borderless?"borderless":"windowed";if(Value.mode==mode)return;Value.mode=mode;Changed(now);}
  internal void ObserveNormal(int width,int height,bool minimized,bool maximized,bool transitioning,double now){
   if(Value.mode!="windowed"||minimized||maximized||transitioning||!MarketWindowPreferences.ValidSize(width,height))return;
   if(Value.width==width&&Value.height==height)return;
   Value.width=width;Value.height=height;Changed(now);
  }
  void Changed(double now){Dirty=true;changedAt=now;}
  internal bool Due(double now){return Dirty&&now-changedAt>=.5;}
  internal void Saved(){Dirty=false;}
 }
 internal sealed class MarketWindowStore {
  readonly string path;
  internal string Error {get;private set;}
  internal MarketWindowStore(string root){path=Path.Combine(root,"window-v1.json");}
  internal MarketWindowPreferences Load(){
   try{
    if(!File.Exists(path))return new MarketWindowPreferences();
    using(var input=new FileStream(path,FileMode.Open,FileAccess.Read,FileShare.ReadWrite|FileShare.Delete)){
     if(input.Length>4096)throw new InvalidDataException("Pencere kaydı çok büyük.");
     using(var reader=new StreamReader(input)){
      var value=JsonConvert.DeserializeObject<MarketWindowPreferences>(reader.ReadToEnd(),new JsonSerializerSettings{MissingMemberHandling=MissingMemberHandling.Error,MaxDepth=4});
      if(value==null||!value.Valid)throw new InvalidDataException("Pencere kaydı geçersiz.");
      return value;
     }
    }
   }catch(Exception e){Error=e.Message;return new MarketWindowPreferences();}
  }
  internal void Save(MarketWindowPreferences value){
   if(value==null||!value.Valid)throw new InvalidDataException("Pencere ayarı geçersiz.");
   MarketAtomicFile.Write(path,new UTF8Encoding(false).GetBytes(JsonConvert.SerializeObject(value)));Error=null;
  }
 }
 internal struct MarketFrameSummary {internal int samples,spikes50ms;internal double averageMs,p95Ms,maxMs;}
 internal sealed class MarketFrameWindow {
  internal const int Capacity=300;
  readonly double[] values=new double[Capacity],sorted=new double[Capacity];int count,next;
  internal void Add(double seconds){if(double.IsNaN(seconds)||double.IsInfinity(seconds)||seconds<=0)return;values[next]=seconds*1000;next=(next+1)%Capacity;if(count<Capacity)count++;}
  internal MarketFrameSummary Read(){
   var result=new MarketFrameSummary{samples=count};if(count==0)return result;
   for(int i=0;i<count;i++){double ms=values[i];sorted[i]=ms;result.averageMs+=ms;if(ms>result.maxMs)result.maxMs=ms;if(ms>=50)result.spikes50ms++;}
   Array.Sort(sorted,0,count);result.averageMs/=count;result.p95Ms=sorted[(int)Math.Ceiling(count*.95)-1];return result;
  }
 }
#if !MARKET_WINDOW_MODEL
 /// <summary>Own-process window presentation only; never restarts a scene, game or LIVE owner.</summary>
 public sealed class MarketWindow : MonoBehaviour {
  const int StyleIndex=-16,ExStyleIndex=-20;
  const int WindowedStyle=0x00C00000|0x00080000|0x00040000|0x00020000|0x00010000;
  const int Popup=unchecked((int)0x80000000);
  const uint FrameChanged=0x0020,NoSize=0x0001,NoMove=0x0002,NoZOrder=0x0004,NoActivate=0x0010;
  [StructLayout(LayoutKind.Sequential)]struct Rect {public int left,top,right,bottom;}
  [StructLayout(LayoutKind.Sequential)]struct MonitorInfo {public int size;public Rect monitor,work;public uint flags;}
  delegate bool EnumProc(IntPtr window,IntPtr data);
  delegate IntPtr WindowProc(IntPtr window,uint message,IntPtr wParam,IntPtr lParam);
  [DllImport("user32.dll",EntryPoint="SetWindowLongPtrW",SetLastError=true)]static extern IntPtr SetWindowProc(IntPtr window,int index,IntPtr value);
  [DllImport("user32.dll",EntryPoint="GetWindowLongPtrW")]static extern IntPtr GetWindowProc(IntPtr window,int index);
  [DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern IntPtr CallWindowProc(IntPtr previous,IntPtr window,uint message,IntPtr wParam,IntPtr lParam);
  [DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern IntPtr DefWindowProc(IntPtr window,uint message,IntPtr wParam,IntPtr lParam);
  [DllImport("user32.dll")]static extern bool EnumWindows(EnumProc callback,IntPtr data);
  [DllImport("user32.dll")]static extern uint GetWindowThreadProcessId(IntPtr window,out uint pid);
  [DllImport("user32.dll")]static extern bool IsWindow(IntPtr window);
  [DllImport("user32.dll")]static extern bool IsWindowVisible(IntPtr window);
  [DllImport("user32.dll")]static extern bool IsIconic(IntPtr window);
  [DllImport("user32.dll")]static extern bool IsZoomed(IntPtr window);
  [DllImport("user32.dll")]static extern IntPtr GetWindow(IntPtr window,uint command);
  [DllImport("user32.dll")]static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern int GetClassName(IntPtr window,StringBuilder text,int count);
  [DllImport("user32.dll",EntryPoint="GetWindowLongW")]static extern int GetStyle(IntPtr window,int index);
  [DllImport("user32.dll",EntryPoint="SetWindowLongW",SetLastError=true)]static extern int SetStyle(IntPtr window,int index,int style);
  [DllImport("user32.dll",SetLastError=true)]static extern bool SetWindowPos(IntPtr window,IntPtr after,int x,int y,int width,int height,uint flags);
  [DllImport("user32.dll")]static extern bool GetClientRect(IntPtr window,out Rect rect);
  [DllImport("user32.dll")]static extern bool AdjustWindowRectEx(ref Rect rect,int style,bool menu,int exStyle);
  [DllImport("user32.dll")]static extern bool ShowWindow(IntPtr window,int command);
  [DllImport("user32.dll")]static extern IntPtr MonitorFromWindow(IntPtr window,uint flags);
  [DllImport("user32.dll",CharSet=CharSet.Unicode)]static extern bool GetMonitorInfo(IntPtr monitor,ref MonitorInfo info);
  readonly MarketFrameWindow frames=new MarketFrameWindow();
  readonly StringBuilder className=new StringBuilder(128);
  MarketWindowStore store;MarketWindowState state;EnumProc enumerate;
  IntPtr handle;uint processId;bool initialized,stopped,comboHeld;
  double nextPoll,settleUntil,nextStyle,nextSaveAttempt;string error;
  int requests;
  WindowProc procedure;IntPtr previousProcedure,ownProcedure,hookedWindow;int nativeMaximizeCommands,nativeRestoreCommands;
  public void Initialize(string dataRoot){
   if(initialized)return;
   if(string.IsNullOrEmpty(dataRoot))throw new ArgumentException("DataRoot gerekli.");
   Directory.CreateDirectory(dataRoot);store=new MarketWindowStore(dataRoot);state=new MarketWindowState(store.Load());
   if(store.Error!=null)Debug.LogWarning("TikMnG pencere kaydı: "+store.Error+" · 1280x800 kullanılacak.");
   using(var process=System.Diagnostics.Process.GetCurrentProcess())processId=(uint)process.Id;
   enumerate=FindWindow;initialized=true;
   // Desktop vSync takes precedence in Unity. Keep the user's vSync/quality choice.
   if(Application.targetFrameRate<=0||Application.targetFrameRate>60)Application.targetFrameRate=60;
   EnumWindows(enumerate,IntPtr.Zero);ApplyMode(Time.realtimeSinceStartupAsDouble);
  }
  bool OwnWindow(IntPtr window){uint pid;return window!=IntPtr.Zero&&IsWindow(window)&&GetWindowThreadProcessId(window,out pid)!=0&&pid==processId;}
  bool FindWindow(IntPtr window,IntPtr data){
   if(!OwnWindow(window)||!IsWindowVisible(window)||GetWindow(window,4)!=IntPtr.Zero)return true;
   className.Length=0;GetClassName(window,className,className.Capacity);
   if(!className.ToString().StartsWith("UnityWndClass",StringComparison.Ordinal))return true;
   handle=window;return false;
  }
  void ApplyMode(double now){
   bool fullscreen=state.Value.mode=="borderless";
   int width=state.Value.width,height=state.Value.height;
   if(fullscreen){
    var info=new MonitorInfo{size=Marshal.SizeOf(typeof(MonitorInfo))};
    if(OwnWindow(handle)&&GetMonitorInfo(MonitorFromWindow(handle,2),ref info)){width=info.monitor.right-info.monitor.left;height=info.monitor.bottom-info.monitor.top;}
    else {var resolution=Screen.currentResolution;width=resolution.width;height=resolution.height;}
   }else if(OwnWindow(handle)&&(IsIconic(handle)||IsZoomed(handle)))ShowWindow(handle,9);
   Screen.SetResolution(width,height,fullscreen?FullScreenMode.FullScreenWindow:FullScreenMode.Windowed);
   settleUntil=now+1;nextStyle=0;requests++;
  }
  void Toggle(double now){
   // Capture a just-finished drag before leaving normal mode. Maximized desktop
   // dimensions must never replace the user's last normal client size.
   if(OwnWindow(handle))state.ObserveNormal(Screen.width,Screen.height,IsIconic(handle),IsZoomed(handle),now<settleUntil,now);
   state.SetMode(state.Value.mode!="borderless",now);ApplyMode(now);
  }
  public void SetBorderless(bool enabled){
   if(!initialized||stopped||state.Value.mode==(enabled?"borderless":"windowed"))return;
   Toggle(Time.realtimeSinceStartupAsDouble);
  }
  public void RestoreNormal(){
   if(!initialized||stopped)return;
   double now=Time.realtimeSinceStartupAsDouble;state.SetMode(false,now);ApplyMode(now);
  }
  void Update(){
   if(!initialized||stopped)return;
   frames.Add(Time.unscaledDeltaTime);double now=Time.realtimeSinceStartupAsDouble;
   var keyboard=Keyboard.current;
   bool combo=keyboard!=null&&(keyboard.leftAltKey.isPressed||keyboard.rightAltKey.isPressed)&&(keyboard.enterKey.isPressed||keyboard.numpadEnterKey.isPressed);
   bool press=combo&&!comboHeld;comboHeld=combo;
   if(press&&Application.isFocused&&OwnWindow(handle)&&GetForegroundWindow()==handle)Toggle(now);
   if(now<nextPoll)return;nextPoll=now+.1;
   if(!OwnWindow(handle)){handle=IntPtr.Zero;EnumWindows(enumerate,IntPtr.Zero);}
   if(OwnWindow(handle)&&hookedWindow==IntPtr.Zero)InstallWindowCommands();
   if(OwnWindow(handle)&&!IsIconic(handle)&&now>=settleUntil){
    // Maximize is an ordinary framed OS window. Only explicit Alt+Enter/API
    // requests enter borderless mode; native restore keeps its original size.
    // Unity may transiently change its presentation mode during native maximize.
    // Reapplying the saved resolution here undoes the user's maximize click.
    // ApplyMode is owned only by initialization and explicit mode commands.
    {
     if(state.Value.mode=="windowed"){
      if(now>=nextStyle){nextStyle=now+1;EnsureResizable();}
      state.ObserveNormal(Screen.width,Screen.height,false,IsZoomed(handle),false,now);
     }
    }
   }
   if(state.Due(now)&&now>=nextSaveAttempt)Save(now);
  }
  void EnsureResizable(){
   if(!OwnWindow(handle)||IsIconic(handle)||Screen.fullScreenMode!=FullScreenMode.Windowed)return;
   int before=GetStyle(handle,StyleIndex),after=(before&~Popup)|WindowedStyle;if(before==after)return;
   Rect client;if(!GetClientRect(handle,out client))return;
   var outer=client;if(!AdjustWindowRectEx(ref outer,after,false,GetStyle(handle,ExStyleIndex)))return;
   // The command hook retains Unity's client input/WM_SIZE and canvas events.
   if(!OwnWindow(handle))return;
   if(SetStyle(handle,StyleIndex,after)==0){error="Pencere çerçevesi uygulanamadı: "+Marshal.GetLastWin32Error();return;}
   if(!SetWindowPos(handle,IntPtr.Zero,0,0,outer.right-outer.left,outer.bottom-outer.top,FrameChanged|NoMove|NoZOrder|NoActivate|(IsZoomed(handle)?NoSize:0)))error="Pencere boyutu uygulanamadı: "+Marshal.GetLastWin32Error();
  }
  void InstallWindowCommands(){
   if(!OwnWindow(handle))return;
   procedure=WindowMessage;ownProcedure=Marshal.GetFunctionPointerForDelegate(procedure);
   previousProcedure=SetWindowProc(handle,-4,ownProcedure);
   if(previousProcedure==IntPtr.Zero){error="Pencere düğmeleri uygulanamadı: "+Marshal.GetLastWin32Error();return;}
   hookedWindow=handle;
  }
  IntPtr WindowMessage(IntPtr window,uint message,IntPtr wParam,IntPtr lParam){
   // Keep Unity's input, rendering/WM_SIZE, DPI and all other messages intact.
   // Only normal-window max/restore commands use the OS's framed-window path.
   // Unity's built-in fullscreen-switch handler otherwise immediately restores it.
   if(!stopped&&window==hookedWindow&&state!=null&&state.Value.mode=="windowed"){
    if(message==0x0024)return DefWindowProc(window,message,wParam,lParam);
    if(message==0x0084){
     IntPtr hit=DefWindowProc(window,message,wParam,lParam);
     if(hit.ToInt64()>=10&&hit.ToInt64()<=17)return hit;
    }
    if(message==0x00A1&&wParam.ToInt64()>=10&&wParam.ToInt64()<=17)return DefWindowProc(window,message,wParam,lParam);
    if(message==0x0112){
    long command=wParam.ToInt64()&0xFFF0;
    if(command==0xF030){nativeMaximizeCommands++;return DefWindowProc(window,message,wParam,lParam);}
    if(command==0xF120){nativeRestoreCommands++;return DefWindowProc(window,message,wParam,lParam);}
    }
   }
   return CallWindowProc(previousProcedure,window,message,wParam,lParam);
  }
  void ReleaseWindowCommands(){
   if(hookedWindow!=IntPtr.Zero&&OwnWindow(hookedWindow)&&GetWindowProc(hookedWindow,-4)==ownProcedure)SetWindowProc(hookedWindow,-4,previousProcedure);
   hookedWindow=IntPtr.Zero;
  }
  void Save(double now){
   try{store.Save(state.Value);state.Saved();nextSaveAttempt=now;error=null;}
   catch(Exception e){nextSaveAttempt=now+5;error=e.Message;Debug.LogWarning("TikMnG pencere kaydı yazılamadı: "+error);}
  }
  void Flush(){
   if(!initialized||stopped)return;
   double now=Time.realtimeSinceStartupAsDouble;
   if(OwnWindow(handle))state.ObserveNormal(Screen.width,Screen.height,IsIconic(handle),IsZoomed(handle),now<settleUntil,now);
   if(state.Dirty)Save(now);
  }
  void OnApplicationQuit(){Flush();stopped=true;ReleaseWindowCommands();}
  void OnDestroy(){Flush();stopped=true;ReleaseWindowCommands();}
  public object Diagnostics {get{
   var sample=frames.Read();bool own=OwnWindow(handle);int style=own?GetStyle(handle,StyleIndex):0;
   return new{mode=state==null?"uninitialized":state.Value.mode,actualMode=Screen.fullScreenMode.ToString(),width=Screen.width,height=Screen.height,
    normalWidth=state==null?1280:state.Value.width,normalHeight=state==null?800:state.Value.height,
    ownWindow=own,minimized=own&&IsIconic(handle),maximized=own&&IsZoomed(handle),windowStyle=style,
    framed=own&&(style&WindowedStyle)==WindowedStyle,titleBar=own&&(style&0x00C00000)==0x00C00000,
    resizable=own&&(style&0x00040000)!=0,minimizeButton=own&&(style&0x00020000)!=0,maximizeButton=own&&(style&0x00010000)!=0,
    targetFrameRate=Application.targetFrameRate,vSyncCount=QualitySettings.vSyncCount,
    sampleFrames=sample.samples,frameAverageMs=sample.averageMs,frameP95Ms=sample.p95Ms,frameMaxMs=sample.maxMs,spikes50ms=sample.spikes50ms,
    modeRequests=requests,nativeWindowCommands=hookedWindow!=IntPtr.Zero,maximizeCommands=nativeMaximizeCommands,restoreCommands=nativeRestoreCommands,error=error??(store==null?null:store.Error)};
  }}
 }
#endif
}
