using System;
using System.IO;
using System.Threading;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using TikMnG.Ant;
using N=TikMnG.Ant.NativeRuntime;
namespace Doorstop {
 public static class Entrypoint {
  [DllImport("kernel32",CharSet=CharSet.Unicode)]static extern IntPtr LoadLibrary(string path);
  [DllImport("dobby",CallingConvention=CallingConvention.Cdecl)]static extern int DobbyHook(IntPtr target,IntPtr replacement,out IntPtr original);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]delegate void Fn(IntPtr self,IntPtr method);
  static readonly List<Delegate> keep=new List<Delegate>();static int errors;
  public static IntPtr OwnHud;
  public static void Hook(IntPtr method,Delegate replacement,out IntPtr original){keep.Add(replacement);if(DobbyHook(method,Marshal.GetFunctionPointerForDelegate(replacement),out original)!=0)throw new Exception("Native hook failed");}
  public static void Start(){
   var root=Path.GetDirectoryName(typeof(Entrypoint).Assembly.Location);N.LogPath=Path.Combine(root,"ant-runtime.log");N.Log("TikMnG Ant v0.1.37 starting");
   new Thread(delegate(){try{
    IntPtr hud=IntPtr.Zero;for(int i=0;i<450;i++){try{N.Initialize();hud=N.Class("Assembly-CSharp.dll","SfANT.Gameplay.UI","PerformanceHudUI");break;}catch{Thread.Sleep(200);}}
    if(hud==IntPtr.Zero)throw new Exception("Unity runtime did not initialize");
    if(LoadLibrary(Path.Combine(root,"BepInEx","core","dobby.dll"))==IntPtr.Zero)throw new Exception("Dobby unavailable");
    AntWindow.Install();AntShell.Install();AntGame.Initialize(root);AntNativeFood.Install();AntAbilities.Install();AntMovement.Install();Fn draw=null;Fn oldDraw=null;draw=delegate(IntPtr self,IntPtr mi){if(self==OwnHud){try{AntGame.Tick();AntMenu.Draw();AntOverlay.Draw();}catch(Exception e){Error(e);}}else if(oldDraw!=null)oldDraw(self,mi);};IntPtr p;Hook(N.MethodPointer(hud,"OnGUI",0),draw,out p);oldDraw=(Fn)Marshal.GetDelegateForFunctionPointer(p,typeof(Fn));
    UpdateHook(N.Class("Assembly-CSharp.dll","SfANT.Gameplay.UI","MenuTubeRider"),"Update",false);
    UpdateHook(hud,"Update",false);
    UpdateHook(N.Class("Assembly-CSharp.dll","SfANT.Gameplay.Player","AntController"),"Update",true);
    N.Log("TIKMNG_ANT_HOOKS_READY");
   }catch(Exception e){N.Log("BOOT FAILED "+e);}}){IsBackground=true}.Start();
  }
  static void UpdateHook(IntPtr type,string name,bool player){Fn original=null;Fn fn=delegate(IntPtr self,IntPtr mi){if(original!=null)original(self,mi);try{
    if(OwnHud==IntPtr.Zero){var go=U.Create("TikMnG Ant control");OwnHud=U.Add(go,N.Class("Assembly-CSharp.dll","SfANT.Gameplay.UI","PerformanceHudUI"));N.Static(U.Core("Object"),"DontDestroyOnLoad",N.Arg.Ref(go));AntShell.EnforceSettings();AntWindow.EnsureWindowed();N.Background();}
    if(player)AntGame.PlayerUpdate(self);AntGame.Tick();
   }catch(Exception e){Error(e);}};IntPtr p;Hook(N.MethodPointer(type,name,0),fn,out p);original=(Fn)Marshal.GetDelegateForFunctionPointer(p,typeof(Fn));}
  static void Error(Exception e){if(errors++<25)N.Log("Tick error "+e);}
 }
}





