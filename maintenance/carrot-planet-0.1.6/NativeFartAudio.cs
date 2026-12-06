using System;
using System.IO;
using System.Runtime.InteropServices;
using N=TikMnG.Carrot.NativeRuntime;
using A=TikMnG.Carrot.NativeRuntime.Arg;
namespace TikMnG.Carrot {
 public static class NativeFartAudio {
  public const float VolumeMultiplier=1.25f;
  static IntPtr clip,shortClip,loop,shot;
  static UIntPtr clipRoot,shortRoot,loopRoot,shotRoot;
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]delegate IntPtr PtrFn(IntPtr p);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]delegate IntPtr IteratorFn(IntPtr p,ref IntPtr it);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]delegate uint CountFn(IntPtr p);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]delegate IntPtr ParamFn(IntPtr p,uint i);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]delegate void FreeFn(IntPtr p);
  [DllImport("kernel32",CharSet=CharSet.Ansi)]static extern IntPtr GetProcAddress(IntPtr module,string name);
  static T Export<T>(string name) where T:class{return Marshal.GetDelegateForFunctionPointer(GetProcAddress(N.GetModuleHandle("GameAssembly.dll"),name),typeof(T)) as T;}
  static IntPtr Exact(IntPtr type,string name,params string[] args){
   var methods=Export<IteratorFn>("il2cpp_class_get_methods");var count=Export<CountFn>("il2cpp_method_get_param_count");var methodName=Export<PtrFn>("il2cpp_method_get_name");var param=Export<ParamFn>("il2cpp_method_get_param");var typeName=Export<PtrFn>("il2cpp_type_get_name");var free=Export<FreeFn>("il2cpp_free");
   IntPtr it=IntPtr.Zero,m;
   while((m=methods(type,ref it))!=IntPtr.Zero){
    if(Marshal.PtrToStringAnsi(methodName(m))!=name||count(m)!=args.Length)continue;
    bool same=true;for(uint i=0;i<args.Length;i++){var text=typeName(param(m,i));try{if(Marshal.PtrToStringAnsi(text)!=args[i])same=false;}finally{free(text);}}
    if(same)return m;
   }throw new InvalidOperationException("Selected audio API unavailable: "+name);
  }
  static IntPtr Unity(string name){return N.Class("UnityEngine.CoreModule.dll","UnityEngine",name);}
  static bool Alive(IntPtr p){return p!=IntPtr.Zero&&N.Bool(N.Static(Unity("Object"),"op_Implicit",A.Ref(p)));}
  static IntPtr Source(IntPtr host,bool repeating){
   var classType=Export<PtrFn>("il2cpp_class_get_type");var typeObject=Export<PtrFn>("il2cpp_type_get_object");
   var type=N.Class("UnityEngine.AudioModule.dll","UnityEngine","AudioSource");
   var source=N.Invoke(Exact(Unity("GameObject"),"AddComponent","System.Type"),host,A.Ref(typeObject(classType(type))));
   N.Call(source,"set_playOnAwake",A.B(false));N.Call(source,"set_loop",A.B(repeating));
   N.Call(source,"set_spatialBlend",A.F(0));N.Call(source,"set_pitch",A.F(1));N.Call(source,"set_clip",A.Ref(repeating?clip:shortClip));return source;
  }
  static IntPtr Load(string name,ref UIntPtr root){
    if(root!=UIntPtr.Zero){N.Release(root);root=UIntPtr.Zero;}
    string file=Path.Combine(Path.GetDirectoryName(typeof(NativeFartAudio).Assembly.Location),"TikMnGAssets","audio",name);
    var samples=SelectedFartSound.Read(File.ReadAllBytes(file));
    var type=N.Class("UnityEngine.AudioModule.dll","UnityEngine","AudioClip");
    var result=N.Static(type,"Create",A.String("TikMnG "+name),A.I(samples.Length),A.I(1),A.I(SelectedFartSound.Rate),A.B(false));root=N.Keep(result);
    if(!N.Bool(N.Invoke(Exact(type,"SetData","System.Single[]","System.Int32"),result,A.Ref(N.FloatArray(samples)),A.I(0))))throw new InvalidOperationException("Selected fart samples were rejected.");
    return result;
  }
  public static void Ensure(){
   if(!Alive(clip))clip=Load("selected-fart-long.wav",ref clipRoot);
   if(!Alive(shortClip))shortClip=Load("selected-fart-short.wav",ref shortRoot);
   if(Alive(loop)&&Alive(shot))return;
   if(loopRoot!=UIntPtr.Zero){N.Release(loopRoot);loopRoot=UIntPtr.Zero;}if(shotRoot!=UIntPtr.Zero){N.Release(shotRoot);shotRoot=UIntPtr.Zero;}
   var sfx=N.StaticRef(N.Class("CarrotPlanet.dll","CarrotPlanet","Sfx"),"_instance");
   if(!Alive(sfx))throw new InvalidOperationException("Game audio is not ready.");
   var host=N.Call(sfx,"get_gameObject");loop=Source(host,true);loopRoot=N.Keep(loop);shot=Source(host,false);shotRoot=N.Keep(shot);
  }
  public static bool Playing{get{return Alive(loop)&&N.Bool(N.Call(loop,"get_isPlaying"))||Alive(shot)&&N.Bool(N.Call(shot,"get_isPlaying"));}}
  public static void Loop(bool on){
   if(!Alive(loop))return;
   if(on){if(!N.Bool(N.Call(loop,"get_isPlaying")))N.Call(loop,"Play");}else N.Call(loop,"Stop");
  }
  public static void Once(){Ensure();N.Call(shot,"Stop");N.Call(shot,"Play");}
  public static void Volume(){
   if(!Alive(loop))return;
   var settings=N.Class("CarrotPlanet.dll","CarrotPlanet","GameSettings");
   float master=BitConverter.ToSingle(N.CopyUnboxed(N.Static(settings,"get_Volume"),4),0),effects=BitConverter.ToSingle(N.CopyUnboxed(N.Static(settings,"get_SfxVolume"),4),0);
   float volume=Math.Max(0,Math.Min(1,master*effects));
   N.Call(loop,"set_volume",A.F(volume*.8f*VolumeMultiplier));N.Call(shot,"set_volume",A.F(volume*.65f*VolumeMultiplier));
  }
  public static void Stop(){if(Alive(loop))N.Call(loop,"Stop");if(Alive(shot))N.Call(shot,"Stop");}
 }
}
