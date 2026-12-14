using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using N=TikMnG.Ant.NativeRuntime;
using A=TikMnG.Ant.NativeRuntime.Arg;
namespace TikMnG.Ant {
 // A maximized, resizable desktop window keeps minimize/restore/close controls.
 public static class AntWindow {
  public const int WindowedMode=3; // Unity FullScreenMode.Windowed, not game WindowMode.
  [DllImport("kernel32",CharSet=CharSet.Ansi)]static extern IntPtr GetProcAddress(IntPtr module,string name);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]delegate IntPtr ResolveFn([MarshalAs(UnmanagedType.LPStr)]string name);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]delegate void ResolutionFn(int width,int height,int mode,IntPtr refreshRate);
  static ResolutionFn resolutionHook,resolutionOriginal;
  [DllImport("user32.dll")]static extern bool IsZoomed(IntPtr window);
  [DllImport("user32.dll")]static extern bool IsIconic(IntPtr window);
  [DllImport("user32.dll")]static extern bool IsWindow(IntPtr window);
  [DllImport("user32.dll")]static extern bool ShowWindow(IntPtr window,int command);
  [DllImport("user32.dll",EntryPoint="GetWindowLongPtrW")]static extern IntPtr GetWindowLongPtr(IntPtr window,int index);
  [DllImport("user32.dll",EntryPoint="SetWindowLongPtrW")]static extern IntPtr SetWindowLongPtr(IntPtr window,int index,IntPtr value);
  [DllImport("user32.dll")]static extern bool SetWindowPos(IntPtr window,IntPtr after,int x,int y,int width,int height,uint flags);
  static bool installed,windowInitialized,maximizeRequested;static float retry,settleUntil;static int errors,lastWidth,lastHeight;
  static IntPtr ownedWindow;
  static IntPtr Handle {get{using(var process=Process.GetCurrentProcess()){var current=process.MainWindowHandle;if(current!=IntPtr.Zero&&current!=ownedWindow){ownedWindow=current;windowInitialized=false;settleUntil=N.Float(N.Static(U.Core("Time"),"get_unscaledTime"))+3;}}if(ownedWindow!=IntPtr.Zero&&!IsWindow(ownedWindow))ownedWindow=IntPtr.Zero;return ownedWindow;}}
  public static bool Borderless {get{return N.Int(N.Static(U.Core("Screen"),"get_fullScreenMode"))==1;}}
  public static bool Maximized {get{var window=Handle;return window!=IntPtr.Zero&&IsZoomed(window);}}
  public static void Install(){
   if(installed)return;
   // Cpp2IL: SetResolution_Injected(int,int,FullScreenMode,in RefreshRate).
   // Neither native Apply overload can enter exclusive or borderless mode.
   var address=GetProcAddress(N.GetModuleHandle("GameAssembly.dll"),"il2cpp_resolve_icall");
   if(address==IntPtr.Zero)throw new InvalidOperationException("Screen icall resolver unavailable");
   var resolve=(ResolveFn)Marshal.GetDelegateForFunctionPointer(address,typeof(ResolveFn));
   var setResolution=resolve("UnityEngine.Screen::SetResolution_Injected");
   if(setResolution==IntPtr.Zero)throw new InvalidOperationException("Native Screen.SetResolution binding unavailable");
   resolutionHook=delegate(int width,int height,int mode,IntPtr refreshRate){
    // Native settings Apply can resend display configuration even for an
    // audio slider. The owned Windows window keeps its current geometry.
    if(windowInitialized&&mode==WindowedMode&&width==lastWidth&&height==lastHeight)return;
    lastWidth=width;lastHeight=height;
    if(!windowInitialized||maximizeRequested||Maximized){maximizeRequested=true;settleUntil=N.Float(N.Static(U.Core("Time"),"get_unscaledTime"))+2;}
    resolutionOriginal(width,height,WindowedMode,refreshRate);
   };
   IntPtr original;Doorstop.Entrypoint.Hook(setResolution,resolutionHook,out original);
   resolutionOriginal=(ResolutionFn)Marshal.GetDelegateForFunctionPointer(original,typeof(ResolutionFn));installed=true;
   N.Log("ANT_WINDOW_POLICY: native Windowed (3), desktop frame and initial maximize");
  }
  public static void EnsureWindowed(){
   var window=Handle;if(window==IntPtr.Zero||IsIconic(window))return;
   if(N.Int(N.Static(U.Core("Screen"),"get_fullScreenMode"))!=WindowedMode){
    int width=N.Int(N.Static(U.Core("Screen"),"get_width")),height=N.Int(N.Static(U.Core("Screen"),"get_height"));
    if(width>0&&height>0)N.Invoke(N.Exact(U.Core("Screen"),"SetResolution","System.Int32","System.Int32","UnityEngine.FullScreenMode"),IntPtr.Zero,A.I(width),A.I(height),A.I(WindowedMode));
   }
   long style=GetWindowLongPtr(window,-16).ToInt64(),framed=(style&~0x80000000L)|0x00CF0000L;
   if(style!=framed){SetWindowLongPtr(window,-16,new IntPtr(framed));SetWindowPos(window,IntPtr.Zero,0,0,0,0,0x37);}
   bool settling=N.Float(N.Static(U.Core("Time"),"get_unscaledTime"))<settleUntil;
   if(!windowInitialized||maximizeRequested||settling&&!IsZoomed(window)){ShowWindow(window,3);maximizeRequested=!IsZoomed(window);if(!windowInitialized&&!maximizeRequested)N.Log("ANT_WINDOW_MAXIMIZED: resizable title bar and desktop work area");windowInitialized=!maximizeRequested;}
  }
  public static void Tick(){
   try{float now=N.Float(N.Static(U.Core("Time"),"get_unscaledTime"));if(now<retry)return;retry=now+.5f;EnsureWindowed();}
   catch(Exception e){if(errors++<6)N.Log("Ant maximized window: "+e.Message);}
  }
 }
}
