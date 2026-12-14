using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;
using N=TikMnG.Ant.NativeRuntime;
using A=TikMnG.Ant.NativeRuntime.Arg;

namespace TikMnG.Ant {
 // Unity-main-thread only, after NativeRuntime.Initialize().
 // Detach Image.image before Load; assign ONLY its successful return value.
 // Keep one pointer per visible slot (12 gift cards + 4 rule rows + toast), reuse it,
 // and call Release/ReleaseAll when those slots are discarded. On decode
 // failure the affected texture is invalidated; reset the caller's slot to zero.
 // Local PNG portraits can use the same API. No network or per-gift texture cache.
 public static class NativeImages {
  public const int Capacity=294; // 266 helpers + 12 picker + 4 rows + 10 toast + 1 pending portrait + 1 menu.
  public const int MaxFileBytes=2*1024*1024;
  public const int MaxDimension=2048;
  public const int MaxPixels=1024*1024;
  static readonly Dictionary<IntPtr,UIntPtr> roots=new Dictionary<IntPtr,UIntPtr>();
  static int ownerThread,constructorKind;
  static IntPtr textureType,constructor,destroyMethod;
  static bool initialized;

  [DllImport("kernel32",CharSet=CharSet.Ansi,ExactSpelling=true)]
  static extern IntPtr GetProcAddress(IntPtr module,string name);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate IntPtr ObjectNew(IntPtr type);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate IntPtr Iterate(IntPtr type,ref IntPtr iterator);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate IntPtr OnePointer(IntPtr value);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate uint Count(IntPtr method);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate IntPtr Parameter(IntPtr method,uint index);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate void Free(IntPtr value);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate IntPtr Resolve([MarshalAs(UnmanagedType.LPStr)]string name);
  // Actual metadata: ManagedSpanWrapper.begin @0, length @8 (unboxed x64).
  [StructLayout(LayoutKind.Sequential)] struct SpanBuffer {public IntPtr begin;public int length;}
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
  [return:MarshalAs(UnmanagedType.I1)]
  delegate bool Decode(IntPtr nativeTexture,ref SpanBuffer data,[MarshalAs(UnmanagedType.I1)]bool markNonReadable);
  static ObjectNew objectNew;
  static Iterate classMethods;
  static OnePointer methodName,typeName;
  static Count parameterCount;
  static Parameter parameter;
  static Free free;
  static Decode decode;

  static void CheckThread() {
   int current=Thread.CurrentThread.ManagedThreadId;
   Interlocked.CompareExchange(ref ownerThread,current,0);
   if(ownerThread!=current)throw new InvalidOperationException("NativeImages must run on its owning Unity main thread.");
  }
  static T Export<T>(IntPtr module,string name) where T:class {
   IntPtr address=GetProcAddress(module,name);
   if(address==IntPtr.Zero)throw new NotSupportedException("NativeImages: missing IL2CPP export "+name);
   return Marshal.GetDelegateForFunctionPointer(address,typeof(T)) as T;
  }
  static bool SameType(IntPtr method,uint index,string expected) {
   IntPtr name=typeName(parameter(method,index));
   if(name==IntPtr.Zero)return false;
   try{return Marshal.PtrToStringAnsi(name)==expected;}
   finally{free(name);}
  }
  static IntPtr FindConstructor(params string[] signature) {
   IntPtr iterator=IntPtr.Zero,method;
   while((method=classMethods(textureType,ref iterator))!=IntPtr.Zero) {
    if(parameterCount(method)!=(uint)signature.Length||Marshal.PtrToStringAnsi(methodName(method))!=".ctor")continue;
    bool match=true;
    for(uint i=0;i<(uint)signature.Length;i++)if(!SameType(method,i,signature[i])){match=false;break;}
    if(match)return method;
   }
   return IntPtr.Zero;
  }
  static void Initialize() {
   if(initialized)return;
   if(IntPtr.Size!=8)throw new NotSupportedException("NativeImages supports this game's x64 IL2CPP runtime only.");
   IntPtr module=N.GetModuleHandle("GameAssembly.dll");
   if(module==IntPtr.Zero)throw new InvalidOperationException("NativeImages: GameAssembly is not loaded.");
   objectNew=Export<ObjectNew>(module,"il2cpp_object_new");
   classMethods=Export<Iterate>(module,"il2cpp_class_get_methods");
   methodName=Export<OnePointer>(module,"il2cpp_method_get_name");
   parameterCount=Export<Count>(module,"il2cpp_method_get_param_count");
   parameter=Export<Parameter>(module,"il2cpp_method_get_param");
   typeName=Export<OnePointer>(module,"il2cpp_type_get_name");
   free=Export<Free>(module,"il2cpp_free");
   var resolve=Export<Resolve>(module,"il2cpp_resolve_icall");
   textureType=N.Class("UnityEngine.CoreModule.dll","UnityEngine","Texture2D");
   // Preview metadata v108 / Unity 6000.6.8f1:
   // 0x06000775 is this ctor. 0x06000771 is ALSO arity 4 but takes
   // GraphicsFormat + TextureCreationFlags. Never use arity-only Construct.
   string i="System.Int32",b="System.Boolean",format="UnityEngine.TextureFormat";
   constructor=FindConstructor(i,i,format,b);constructorKind=4;
   if(constructor==IntPtr.Zero){constructor=FindConstructor(i,i,format,b,b);constructorKind=5;}
   if(constructor==IntPtr.Zero){constructor=FindConstructor(i,i,format,i,b);constructorKind=15;}
   if(constructor==IntPtr.Zero){constructor=FindConstructor(i,i,format,b,b,b);constructorKind=6;}
   if(constructor==IntPtr.Zero){constructor=FindConstructor(i,i,format,i,b,b);constructorKind=16;}
   if(constructor==IntPtr.Zero)throw new NotSupportedException("NativeImages: no retained Texture2D RGBA32 constructor with a supported 4/5/6-argument signature.");
   destroyMethod=N.Method(N.Class("UnityEngine.CoreModule.dll","UnityEngine","Object"),"Destroy",1);
   // Managed LoadImage is stripped in this build. UnityPlayer retains this
   // icall; UnityCsReference 6000.6 ImageConversion.bindings.cs uses a byte span.
   // The first argument is the engine pointer, NOT the IL2CPP object wrapper.
   IntPtr entry=resolve("UnityEngine.ImageConversion::LoadImage_Injected");
   if(entry==IntPtr.Zero)throw new NotSupportedException("NativeImages: Unity ImageConversion.LoadImage_Injected is unavailable.");
   decode=(Decode)Marshal.GetDelegateForFunctionPointer(entry,typeof(Decode));
   initialized=true;
  }
  static IntPtr NewTexture() {
   if(roots.Count>=Capacity)throw new InvalidOperationException("NativeImages: all 17 texture slots are occupied; reuse or release a slot.");
   IntPtr texture=objectNew(textureType);
   if(texture==IntPtr.Zero)throw new InvalidOperationException("NativeImages: Texture2D allocation failed.");
   UIntPtr root=N.Keep(texture);
   if(root==UIntPtr.Zero)throw new InvalidOperationException("NativeImages: Texture2D GC handle allocation failed.");
   roots.Add(texture,root);
   // RGBA32 = 4 (verified metadata literal); one mip, sRGB, initialized data.
   try{switch(constructorKind) {
    case 4:N.Invoke(constructor,texture,A.I(2),A.I(2),A.I(4),A.B(false));break;
    case 5:N.Invoke(constructor,texture,A.I(2),A.I(2),A.I(4),A.B(false),A.B(false));break;
    case 15:N.Invoke(constructor,texture,A.I(2),A.I(2),A.I(4),A.I(1),A.B(false));break;
    case 6:N.Invoke(constructor,texture,A.I(2),A.I(2),A.I(4),A.B(false),A.B(false),A.B(false));break;
    case 16:N.Invoke(constructor,texture,A.I(2),A.I(2),A.I(4),A.I(1),A.B(false),A.B(false));break;
   }
   return texture;
   }catch(Exception error){
    try{Release(texture);}
    catch(Exception cleanup){throw new InvalidOperationException("Texture constructor failed: "+error.Message+"; cleanup failed: "+cleanup.Message,error);}
    throw;
   }
  }
  static uint BigEndian(byte[] bytes,int at) {
   return ((uint)bytes[at]<<24)|((uint)bytes[at+1]<<16)|((uint)bytes[at+2]<<8)|bytes[at+3];
  }
  static byte[] ReadPng(string file,out int width,out int height,bool menu) {
   if(string.IsNullOrWhiteSpace(file)||file.IndexOf("://",StringComparison.Ordinal)>=0)
    throw new ArgumentException("NativeImages accepts a local PNG file path, never a URL.","file");
   file=Path.GetFullPath(file);
   if(file.StartsWith(@"\\",StringComparison.Ordinal))throw new ArgumentException("NativeImages does not load network paths.","file");
   byte[] bytes;
   using(var stream=new FileStream(file,FileMode.Open,FileAccess.Read,FileShare.Read)) {
    if(stream.Length<33||stream.Length>(menu?8*1024*1024:MaxFileBytes))throw new InvalidDataException("PNG exceeds its file-size budget.");
    bytes=new byte[(int)stream.Length];int read=0;
    while(read<bytes.Length){int n=stream.Read(bytes,read,bytes.Length-read);if(n==0)throw new EndOfStreamException("PNG changed or ended during reading.");read+=n;}
   }
   byte[] magic={137,80,78,71,13,10,26,10};
   for(int n=0;n<magic.Length;n++)if(bytes[n]!=magic[n])throw new InvalidDataException("File is not a PNG.");
   if(BigEndian(bytes,8)!=13||bytes[12]!=73||bytes[13]!=72||bytes[14]!=68||bytes[15]!=82)
    throw new InvalidDataException("PNG has no valid IHDR header.");
   uint w=BigEndian(bytes,16),h=BigEndian(bytes,20);
   if(w==0||h==0||w>MaxDimension||h>MaxDimension||(ulong)w*h>(ulong)(menu?4*1024*1024:MaxPixels))
    throw new InvalidDataException("PNG exceeds its dimension budget.");
   width=(int)w;height=(int)h;
   return bytes;
  }
  public static IntPtr Load(string path,IntPtr reusableTexture) {
   return LoadImage(path,reusableTexture,false);
  }
  public static IntPtr LoadMenu(string path){return LoadImage(path,IntPtr.Zero,true);}
  static IntPtr LoadImage(string path,IntPtr reusableTexture,bool menu) {
   CheckThread();
   IntPtr texture=reusableTexture;UIntPtr bytesRoot=UIntPtr.Zero;
   try {
    int width,height;byte[] bytes=ReadPng(path,out width,out height,menu);
    Initialize();
    if(texture!=IntPtr.Zero&&!roots.ContainsKey(texture))
     throw new ArgumentException("Reuse only a live texture returned by NativeImages.Load.","reusableTexture");
    // Allocate/root directly; N.Construct permanently retains UI handles.
    if(texture==IntPtr.Zero)texture=NewTexture();
    if(menu)N.Call(texture,"set_hideFlags",A.I(32)); // Survive native transition's UnloadUnusedAssets.
    IntPtr nativeTexture=N.RefField(texture,"m_CachedPtr");
    if(nativeTexture==IntPtr.Zero)throw new InvalidOperationException("Texture2D has no live engine object.");
    IntPtr nativeBytes=N.ByteArray(bytes);bytesRoot=N.Keep(nativeBytes);
    if(bytesRoot==UIntPtr.Zero)throw new InvalidOperationException("Image byte-array GC handle allocation failed.");
    // Same x64 array layout used by NativeRuntime.ByteArray (payload at +32).
    var span=new SpanBuffer{begin=IntPtr.Add(nativeBytes,32),length=bytes.Length};
    if(!decode(nativeTexture,ref span,menu))throw new InvalidDataException("Unity rejected PNG data.");
    if(N.Int(N.Call(texture,"get_width"))!=width||N.Int(N.Call(texture,"get_height"))!=height)
     throw new InvalidDataException("Decoded image dimensions do not match its PNG header.");
    return texture;
   } catch(Exception error) {
    try{Release(texture);}
    catch(Exception cleanup){throw new InvalidOperationException("Image load failed: "+path+" · "+error.Message+"; texture cleanup failed: "+cleanup.Message,error);}
    throw new InvalidOperationException("Image load failed: "+path+" · "+error.Message,error);
   } finally {if(bytesRoot!=UIntPtr.Zero)N.Release(bytesRoot);}
  }
  public static void Release(IntPtr texture) {
   CheckThread();UIntPtr root;
   if(texture==IntPtr.Zero||!roots.TryGetValue(texture,out root))return;
   // Caller must detach this texture from UI before release. A failed Destroy
   // retains the bounded root for a later cleanup attempt instead of losing it.
   if(N.RefField(texture,"m_CachedPtr")!=IntPtr.Zero)N.Invoke(destroyMethod,IntPtr.Zero,A.Ref(texture));
   N.Release(root);roots.Remove(texture);
  }
  public static void ReleaseAll() {
   CheckThread();var errors=new List<Exception>();
   foreach(var texture in new List<IntPtr>(roots.Keys))try{Release(texture);}catch(Exception error){errors.Add(error);}
   if(errors.Count>0)throw new AggregateException("NativeImages could not release every texture slot.",errors);
  }
 }
}
