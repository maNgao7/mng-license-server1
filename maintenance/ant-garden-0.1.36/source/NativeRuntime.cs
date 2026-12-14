using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;

namespace TikMnG.Ant {
 public static class NativeRuntime {
  [DllImport("kernel32", CharSet=CharSet.Ansi)] public static extern IntPtr GetModuleHandle(string name);
  [DllImport("kernel32", CharSet=CharSet.Ansi)] static extern IntPtr GetProcAddress(IntPtr module,string name);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate IntPtr NoArgs();
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate IntPtr OnePtr(IntPtr a);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate IntPtr AssembliesFn(IntPtr domain,out UIntPtr size);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate IntPtr ClassFn(IntPtr image,[MarshalAs(UnmanagedType.LPStr)]string ns,[MarshalAs(UnmanagedType.LPStr)]string name);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate IntPtr MethodFn(IntPtr type,[MarshalAs(UnmanagedType.LPStr)]string name,int count);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate IntPtr FieldFn(IntPtr type,[MarshalAs(UnmanagedType.LPStr)]string name);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate IntPtr InvokeFn(IntPtr method,IntPtr obj,IntPtr args,out IntPtr exception);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate void FieldValueFn(IntPtr obj,IntPtr field,IntPtr buffer);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate void StaticFieldFn(IntPtr field,IntPtr buffer);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate IntPtr StringFn([MarshalAs(UnmanagedType.LPWStr)]string value,int length);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate IntPtr IteratorFn(IntPtr type,ref IntPtr iterator);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate uint CountFn(IntPtr method);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]delegate UIntPtr HandleFn(IntPtr obj,[MarshalAs(UnmanagedType.I1)]bool pinned);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]delegate void FreeHandleFn(UIntPtr handle);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]delegate IntPtr ArrayFn(IntPtr type,UIntPtr length);
  static IntPtr module; static NoArgs domainGet; static AssembliesFn assemblies; static OnePtr imageGet,imageName,objectClass,objectNew,unbox,stringChars,threadAttach;
  static ClassFn classGet; static MethodFn methodGet; static FieldFn fieldGet; static InvokeFn invoke; static FieldValueFn getFieldValue,setFieldValue; static StaticFieldFn getStatic,setStatic; static StringFn stringNew;
  static IteratorFn classMethods;static OnePtr methodName,classParent,className;static CountFn parameterCount;
  static HandleFn newHandle;static readonly List<UIntPtr> uiHandles=new List<UIntPtr>();
  static FreeHandleFn freeHandle;static ArrayFn arrayNew;
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate IntPtr ParamFn(IntPtr method,uint index);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate void FreeFn(IntPtr p);
  static ParamFn paramType;static OnePtr typeName,classType,typeObject;static FreeFn nativeFree;
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]delegate IntPtr IcallFn([MarshalAs(UnmanagedType.LPStr)]string name);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]delegate void BoolSetter(byte value);
  public static void Background(){var resolve=Export<IcallFn>("il2cpp_resolve_icall");var p=resolve("UnityEngine.Application::set_runInBackground(System.Boolean)");if(p==IntPtr.Zero)p=resolve("UnityEngine.Application::set_runInBackground");if(p!=IntPtr.Zero)((BoolSetter)Marshal.GetDelegateForFunctionPointer(p,typeof(BoolSetter)))(1);}
  static readonly Dictionary<string,IntPtr> classes=new Dictionary<string,IntPtr>();
  static readonly Dictionary<string,IntPtr> methods=new Dictionary<string,IntPtr>();
  public static string LogPath;
  public static void Log(string text) { try { File.AppendAllText(LogPath,DateTime.UtcNow.ToString("o")+" "+text+Environment.NewLine); } catch {} }
  static T Export<T>(string name) where T:class { var p=GetProcAddress(module,name); if(p==IntPtr.Zero) throw new Exception("Missing runtime export "+name); return Marshal.GetDelegateForFunctionPointer(p,typeof(T)) as T; }
  public static void Initialize() {
   module=GetModuleHandle("GameAssembly.dll"); if(module==IntPtr.Zero) throw new Exception("GameAssembly not loaded");
   domainGet=Export<NoArgs>("il2cpp_domain_get"); assemblies=Export<AssembliesFn>("il2cpp_domain_get_assemblies"); imageGet=Export<OnePtr>("il2cpp_assembly_get_image"); imageName=Export<OnePtr>("il2cpp_image_get_name");
   classGet=Export<ClassFn>("il2cpp_class_from_name"); methodGet=Export<MethodFn>("il2cpp_class_get_method_from_name"); objectClass=Export<OnePtr>("il2cpp_object_get_class"); objectNew=Export<OnePtr>("il2cpp_object_new");
   invoke=Export<InvokeFn>("il2cpp_runtime_invoke"); unbox=Export<OnePtr>("il2cpp_object_unbox"); fieldGet=Export<FieldFn>("il2cpp_class_get_field_from_name"); getFieldValue=Export<FieldValueFn>("il2cpp_field_get_value"); setFieldValue=Export<FieldValueFn>("il2cpp_field_set_value");
   getStatic=Export<StaticFieldFn>("il2cpp_field_static_get_value"); setStatic=Export<StaticFieldFn>("il2cpp_field_static_set_value"); stringNew=Export<StringFn>("il2cpp_string_new_utf16"); stringChars=Export<OnePtr>("il2cpp_string_chars"); threadAttach=Export<OnePtr>("il2cpp_thread_attach");
   classMethods=Export<IteratorFn>("il2cpp_class_get_methods");methodName=Export<OnePtr>("il2cpp_method_get_name");classParent=Export<OnePtr>("il2cpp_class_get_parent");className=Export<OnePtr>("il2cpp_class_get_name");parameterCount=Export<CountFn>("il2cpp_method_get_param_count");
   newHandle=Export<HandleFn>("il2cpp_gchandle_new");
   freeHandle=Export<FreeHandleFn>("il2cpp_gchandle_free");arrayNew=Export<ArrayFn>("il2cpp_array_new");
   paramType=Export<ParamFn>("il2cpp_method_get_param");typeName=Export<OnePtr>("il2cpp_type_get_name");classType=Export<OnePtr>("il2cpp_class_get_type");typeObject=Export<OnePtr>("il2cpp_type_get_object");nativeFree=Export<FreeFn>("il2cpp_free");
   var corlibGet=Export<NoArgs>("il2cpp_get_corlib");
   var mainThreadGet=Export<NoArgs>("mono_thread_get_main");
   RuntimeStartup.AttachWhenReady(()=>corlibGet(),()=>mainThreadGet(),()=>domainGet(),value=>threadAttach(value));
  }
  public static IntPtr Class(string assembly,string ns,string name) {
   string key=assembly+"|"+ns+"|"+name; IntPtr result; if(classes.TryGetValue(key,out result))return result;
   UIntPtr count; var list=assemblies(domainGet(),out count);
   for(int i=0;i<(int)count.ToUInt64();i++) { var img=imageGet(Marshal.ReadIntPtr(list,i*IntPtr.Size)); if(Marshal.PtrToStringAnsi(imageName(img))==assembly) {result=classGet(img,ns,name); if(result==IntPtr.Zero)break;classes[key]=result;return result;} }
   throw new Exception("Type unavailable: "+key);
  }
  public static IntPtr TypeOf(IntPtr obj) { return objectClass(obj); }
  public static string ObjectName(IntPtr obj){return obj==IntPtr.Zero?"":Marshal.PtrToStringAnsi(className(TypeOf(obj)));}
  public static IntPtr Method(IntPtr type,string name,int count) { string key=type+"|"+name+"|"+count;IntPtr p;if(methods.TryGetValue(key,out p))return p;p=methodGet(type,name,count);if(p==IntPtr.Zero){for(var c=type;c!=IntPtr.Zero&&p==IntPtr.Zero;c=classParent(c)){IntPtr it=IntPtr.Zero,candidate;while((candidate=classMethods(c,ref it))!=IntPtr.Zero){var n=Marshal.PtrToStringAnsi(methodName(candidate));if(parameterCount(candidate)==count&&(n==name||n.EndsWith("."+name,StringComparison.Ordinal))){p=candidate;break;}}}}if(p==IntPtr.Zero)throw new Exception("Method unavailable: "+name+"/"+count);methods[key]=p;return p; }
  public static IntPtr MethodPointer(IntPtr type,string name,int count) { return Marshal.ReadIntPtr(Method(type,name,count)); }
  public static IntPtr Exact(IntPtr type,string name,params string[] types) {
   string key=type+"|"+name+"|"+string.Join(",",types);IntPtr found;if(methods.TryGetValue(key,out found))return found;
   for(var c=type;c!=IntPtr.Zero;c=classParent(c)){IntPtr it=IntPtr.Zero,m;while((m=classMethods(c,ref it))!=IntPtr.Zero){if(Marshal.PtrToStringAnsi(methodName(m))!=name||parameterCount(m)!=types.Length)continue;bool ok=true;for(uint i=0;i<types.Length;i++){var p=typeName(paramType(m,i));string n=Marshal.PtrToStringAnsi(p);nativeFree(p);if(n!=types[i]){ok=false;break;}}if(ok){methods[key]=m;return m;}}}
   throw new Exception("Signature unavailable: "+key);
  }
  public static IntPtr TypeObject(IntPtr type){return typeObject(classType(type));}
  public static IntPtr Array(IntPtr element,int length){return arrayNew(element,(UIntPtr)(uint)length);}
  public static IntPtr StructArray(IntPtr element,byte[] data,int stride){var a=Array(element,data.Length/stride);Marshal.Copy(data,0,IntPtr.Add(a,32),data.Length);return a;}
  public static float Float(IntPtr p){return p==IntPtr.Zero?0:BitConverter.ToSingle(CopyUnboxed(p,4),0);}
  public static IntPtr New(IntPtr type) { var p=objectNew(type);uiHandles.Add(newHandle(p,false));Call(p,".ctor");return p; }
  public static IntPtr Allocate(IntPtr type){var p=objectNew(type);uiHandles.Add(newHandle(p,false));return p;}
  public static IntPtr Construct(IntPtr type,params Arg[] args){var p=objectNew(type);uiHandles.Add(newHandle(p,false));Call(p,".ctor",args);return p;}
  public static IntPtr Text(string value) {return stringNew(value,value.Length);}
  public static UIntPtr Keep(IntPtr value){return newHandle(value,false);}
  public static void Release(UIntPtr value){freeHandle(value);}
  public static IntPtr ByteArray(byte[] data){var a=arrayNew(Class("mscorlib.dll","System","Byte"),(UIntPtr)(uint)data.Length);Marshal.Copy(data,0,IntPtr.Add(a,32),data.Length);return a;}
  public static IntPtr FloatArray(float[] data){var a=arrayNew(Class("mscorlib.dll","System","Single"),(UIntPtr)(uint)data.Length);Marshal.Copy(data,0,IntPtr.Add(a,32),data.Length);return a;}
  public static IntPtr EmptyArray(IntPtr elementType){return arrayNew(elementType,UIntPtr.Zero);}
  public static IntPtr ReferenceArray(int length){if(length<0||length>4096)throw new ArgumentOutOfRangeException("length");return arrayNew(Class("mscorlib.dll","System","Object"),(UIntPtr)(uint)length);}
  public static string ReadText(IntPtr p) {return p==IntPtr.Zero?"":Marshal.PtrToStringUni(stringChars(p));}
  public static IntPtr Unbox(IntPtr p) {return p==IntPtr.Zero?IntPtr.Zero:unbox(p);}
  public static int Int(IntPtr p) {return p==IntPtr.Zero?0:Marshal.ReadInt32(unbox(p));}
  public static int Byte(IntPtr p) {return p==IntPtr.Zero?0:Marshal.ReadByte(unbox(p));}
  public static long Long(IntPtr p) {return p==IntPtr.Zero?0:Marshal.ReadInt64(unbox(p));}
  public static double Double(IntPtr p) {return p==IntPtr.Zero?0:(double)Marshal.PtrToStructure(unbox(p),typeof(double));}
  public static bool Bool(IntPtr p) {return p!=IntPtr.Zero&&Marshal.ReadByte(unbox(p))!=0;}
  public sealed class Arg:IDisposable {
   public IntPtr Pointer; bool owned;
   public static Arg Ref(IntPtr p) {return new Arg {Pointer=p};}
   public static Arg String(string s) {return Ref(Text(s));}
   public static Arg Bytes(byte[] bytes) {var a=new Arg {Pointer=Marshal.AllocHGlobal(bytes.Length),owned=true};Marshal.Copy(bytes,0,a.Pointer,bytes.Length);return a;}
   public static Arg I(int n) {return Bytes(BitConverter.GetBytes(n));}
   public static Arg F(float n) {return Bytes(BitConverter.GetBytes(n));}
   public static Arg D(double n) {return Bytes(BitConverter.GetBytes(n));}
   public static Arg B(bool n) {return Bytes(new byte[]{n?(byte)1:(byte)0});}
   public void Dispose(){if(owned){Marshal.FreeHGlobal(Pointer);owned=false;}}
  }
  public static IntPtr Call(IntPtr obj,string name,params Arg[] args) {
   if(obj==IntPtr.Zero)throw new Exception("Object unavailable for "+name);
   var type=TypeOf(obj);
   // Demo 3.2.2 adds a final optional sowable filter. Existing callers request
   // the same native radius/HP semantics; false preserves the old query.
   if(name=="QueryRadius"&&args.Length==6&&ObjectName(obj)=="CarrotField"){
    IntPtr query=IntPtr.Zero;try{query=Method(type,name,7);}catch(Exception){}
    if(query!=IntPtr.Zero){var extended=new Arg[7];System.Array.Copy(args,extended,6);extended[6]=Arg.B(false);return Invoke(query,obj,extended);}
   }
   return Invoke(Method(type,name,args.Length),obj,args);
  }
  public static IntPtr Static(IntPtr type,string name,params Arg[] args) {return Invoke(Method(type,name,args.Length),IntPtr.Zero,args);}
  public static IntPtr Invoke(IntPtr method,IntPtr obj,params Arg[] args) {
   IntPtr pointers=IntPtr.Zero;try {if(args.Length>0){pointers=Marshal.AllocHGlobal(args.Length*IntPtr.Size);for(int i=0;i<args.Length;i++)Marshal.WriteIntPtr(pointers,i*IntPtr.Size,args[i].Pointer);}IntPtr error;var result=invoke(method,obj,pointers,out error);if(error!=IntPtr.Zero)throw new Exception("Oyun işlemi tamamlanamadı: "+Marshal.PtrToStringAnsi(methodName(method))+" ("+ObjectName(error)+")");return result;}
   finally {if(pointers!=IntPtr.Zero)Marshal.FreeHGlobal(pointers);foreach(var a in args)a.Dispose();}
  }
  static IntPtr Field(IntPtr type,string name) {var f=fieldGet(type,name);if(f==IntPtr.Zero)throw new Exception("Field unavailable: "+name);return f;}
  // Caller owns a stack argument array for the duration of this invocation.
  public static IntPtr InvokeBorrowed(IntPtr method,IntPtr obj,IntPtr pointers){
   IntPtr error;var result=invoke(method,obj,pointers,out error);
   if(error!=IntPtr.Zero)throw new Exception("Oyun işlemi tamamlanamadı: "+Marshal.PtrToStringAnsi(methodName(method))+" ("+ObjectName(error)+")");return result;
  }
  public static IntPtr RefField(IntPtr obj,string name) {var p=Marshal.AllocHGlobal(8);try{getFieldValue(obj,Field(TypeOf(obj),name),p);return Marshal.ReadIntPtr(p);}finally{Marshal.FreeHGlobal(p);}}
  public static IntPtr StaticRef(IntPtr type,string name) {var p=Marshal.AllocHGlobal(8);try{getStatic(Field(type,name),p);return Marshal.ReadIntPtr(p);}finally{Marshal.FreeHGlobal(p);}}
  public static byte[] ReadStatic(IntPtr type,string name,int size) {var p=Marshal.AllocHGlobal(size);try{getStatic(Field(type,name),p);var b=new byte[size];Marshal.Copy(p,b,0,size);return b;}finally{Marshal.FreeHGlobal(p);}}
  public static byte[] ReadField(IntPtr obj,string name,int size) {var p=Marshal.AllocHGlobal(size);try{getFieldValue(obj,Field(TypeOf(obj),name),p);var b=new byte[size];Marshal.Copy(p,b,0,size);return b;}finally{Marshal.FreeHGlobal(p);}}
  public static void SetField(IntPtr obj,string name,byte[] data) {using(var a=Arg.Bytes(data))setFieldValue(obj,Field(TypeOf(obj),name),a.Pointer);}
  public static void SetStatic(IntPtr type,string name,byte[] data) {using(var a=Arg.Bytes(data))setStatic(Field(type,name),a.Pointer);}
  public static void SetStaticRef(IntPtr type,string name,IntPtr value) {setStatic(Field(type,name),value);if(StaticRef(type,name)!=value)throw new Exception("Reference field did not retain the expected value: "+name);}
  public static byte[] CopyUnboxed(IntPtr obj,int count) {var data=new byte[count];Marshal.Copy(Unbox(obj),data,0,count);return data;}
 }
}
