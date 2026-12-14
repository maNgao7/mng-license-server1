using System;
using System.Runtime.InteropServices;
using N=TikMnG.Ant.NativeRuntime;
using A=TikMnG.Ant.NativeRuntime.Arg;

namespace TikMnG.Ant {
 // Main-thread only, after the Pile scene and its renderer assets are loaded.
 // One scene setup pass; leave native lighting, colours and other features alone.
 public static class AntAtmosphere {
  static bool attempted;
  [DllImport("kernel32",CharSet=CharSet.Ansi)]static extern IntPtr GetProcAddress(IntPtr module,string name);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]delegate IntPtr ResolveFn([MarshalAs(UnmanagedType.LPStr)]string name);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]delegate void FogFn(byte enabled);
  static FogFn setFog;
  public static void Apply(){
   if(attempted)return;attempted=true;
   try{
    // The managed wrapper is stripped, but this exact static bool binding is
    // present in the installed UnityPlayer and needs no object pointer.
    IntPtr address=GetProcAddress(N.GetModuleHandle("GameAssembly.dll"),"il2cpp_resolve_icall");
    if(address==IntPtr.Zero)throw new InvalidOperationException("Fog resolver unavailable");
    var resolve=(ResolveFn)Marshal.GetDelegateForFunctionPointer(address,typeof(ResolveFn));
    address=resolve("UnityEngine.RenderSettings::set_fog");
    if(address==IntPtr.Zero)throw new InvalidOperationException("Fog binding unavailable");
    setFog=(FogFn)Marshal.GetDelegateForFunctionPointer(address,typeof(FogFn));
    setFog(0);N.Log("ANT_CLEAR_VIEW: native distance fog disabled");
   }catch(Exception e){N.Log("AntAtmosphere: native fog setter unavailable: "+e.Message);}
   try{
    var feature=N.Class("com.cqf.urpvolumetricfog.runtime.dll","","VolumetricFogRendererFeature");
    var find=N.Exact(U.Core("Resources"),"FindObjectsOfTypeAll","System.Type");
    var setActive=N.Exact(feature,"SetActive","System.Boolean");
    var objects=N.Invoke(find,IntPtr.Zero,A.Ref(N.TypeObject(feature)));
    long length=objects==IntPtr.Zero?0:Marshal.ReadInt64(objects,24);
    if(length<0||length>4096)throw new InvalidOperationException("Invalid volumetric fog feature array");
    int disabled=0;
    for(int i=0;i<(int)length;i++){
     var instance=Marshal.ReadIntPtr(objects,32+i*IntPtr.Size);if(instance==IntPtr.Zero)continue;
     N.Invoke(setActive,instance,A.B(false));disabled++;
    }
    N.Log("AntAtmosphere: disabled "+disabled+" volumetric fog renderer features; native lighting and colour settings unchanged.");
   }catch(Exception e){N.Log("AntAtmosphere: volumetric fog unavailable: "+e.Message);}
  }
 }
}
