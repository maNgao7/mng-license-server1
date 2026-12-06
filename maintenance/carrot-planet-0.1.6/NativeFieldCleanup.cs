using System;
using System.Runtime.InteropServices;
using System.Threading;
using N=TikMnG.Carrot.NativeRuntime;
using A=TikMnG.Carrot.NativeRuntime.Arg;

namespace TikMnG.Carrot {
 // Unity 6000.6.8f1 / metadata108, frozen GameAssembly 8f480fe6...c758.
 // ContentView's explicit side-content roots are deactivated. Do not
 // disable ContentView itself: it also owns native Strike/Slam presentation.
 // NpcsView.Create (RVA 0x46a890) creates a separate child GameObject owning
 // friendly NPC bodies/beacons. Delete that root; never walk into its parent.
 // Native OnDestroy clears NpcsView.Instance. NetBots/helpers, hub stations,
 // character appearance and NPC save records are untouched.
 // No Content/save/PodFound/CarrotField writes, reward claims or hub traversal.
 public static class NativeFieldCleanup {
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
  delegate void SyncFn(IntPtr self,IntPtr method);
  static SyncFn syncHook,oldSync,npcUpdateHook,npcStreamHook;
  static IntPtr contentType,timeType,npcsType,objectType;
  static bool installed,attempted;
  static int thread,lastFrame=-1,npcFrame=-1,errors;
  static bool? dictionaryComets;
  static IntPtr cometArray;static UIntPtr cometHandle;
  static readonly object installLock=new object();
  public static int PodsHidden {get;private set;}
  public static int ShrinesHidden {get;private set;}
  public static int OtherHidden {get;private set;}
  public static string Status {get;private set;}

  public static void Install(){
   lock(installLock){
    if(installed)return;
    if(attempted)throw new InvalidOperationException("NativeFieldCleanup installation previously failed.");
    attempted=true;
    contentType=N.Class("CarrotPlanet.dll","CarrotPlanet","ContentView");
    timeType=N.Class("UnityEngine.CoreModule.dll","UnityEngine","Time");
    npcsType=N.Class("CarrotPlanet.dll","CarrotPlanet","NpcsView");
    objectType=N.Class("UnityEngine.CoreModule.dll","UnityEngine","Object");
    var target=N.MethodPointer(contentType,"Sync",0);
    var npcUpdate=N.MethodPointer(npcsType,"Update",0); // RVA 0x46fc00
    var npcStream=N.MethodPointer(npcsType,"Stream",0); // RVA 0x46ef70
    N.Method(objectType,"Destroy",1);
    IntPtr original;syncHook=AfterSync;
    Doorstop.Entrypoint.Hook(target,syncHook,out original);
    oldSync=(SyncFn)Marshal.GetDelegateForFunctionPointer(original,typeof(SyncFn));
    // StreamNow and native Update cannot recreate deleted NPCs. Keep the
    // singleton's native destruction lifecycle, rather than returning fake NPCs.
    npcUpdateHook=DeleteNpcs;npcStreamHook=DeleteNpcs;
    Doorstop.Entrypoint.Hook(npcUpdate,npcUpdateHook,out original);
    Doorstop.Entrypoint.Hook(npcStream,npcStreamHook,out original);
    installed=true;Status="Yan nesne temizliği hazır.";
   }
  }
  static void MainThread(){
   int current=Thread.CurrentThread.ManagedThreadId;
   Interlocked.CompareExchange(ref thread,current,0);
   if(thread!=current)throw new InvalidOperationException("NativeFieldCleanup requires the Unity main thread.");
  }
  static void Error(Exception e){Status="Yan nesne temizliği: "+e.Message;if(errors++<8)N.Log("NativeFieldCleanup: "+e);}
  static void AfterSync(IntPtr self,IntPtr method){
   oldSync(self,method);
   try{MainThread();Apply(self);}catch(Exception e){Error(e);}
  }
  static void DeleteNpcs(IntPtr view,IntPtr method){
   try{
    MainThread();
    int frame=N.Int(N.Static(timeType,"get_frameCount"));
    if(frame==npcFrame||view==IntPtr.Zero)return;
    if(view!=N.Static(npcsType,"get_Instance"))return;
    var root=N.Call(view,"get_gameObject");
    var content=N.Static(contentType,"get_Instance");
    if(content!=IntPtr.Zero&&root==N.Call(content,"get_gameObject"))throw new InvalidOperationException("NPC root aliases ContentView.");
    if(root==IntPtr.Zero)throw new InvalidOperationException("NPC root is unavailable.");
    // Disable immediately, including E prompts/colliders, then really delete
    // the owned root and its children through Unity's deferred Destroy.
    Hide(root,IntPtr.Zero);
    N.Static(objectType,"Destroy",A.Ref(root));
    npcFrame=frame;
   }catch(Exception e){Error(e);}
  }
  static int Hide(IntPtr obj,IntPtr contentRoot){
   if(obj==IntPtr.Zero)return 0;
   if(obj==contentRoot)throw new InvalidOperationException("ContentView root cannot be hidden.");
   if(N.Bool(N.Call(obj,"get_activeSelf")))N.Call(obj,"SetActive",A.B(false));
   // SetActive(false) also invokes Interactable.OnDisable and disables the
   // side prop's collider/children; hiding renderers alone would leave E use.
   return 1;
  }
  static int HideArray(IntPtr view,string field,bool components,IntPtr root){
   var array=N.RefField(view,field);if(array==IntPtr.Zero)return 0;
   // This frozen x64 IL2CPP layout is shared with NativeRuntime.ByteArray:
   // max_length at +24, reference elements at +32. Bound the side-prop list.
   long count=Marshal.ReadInt64(array,24);
   if(count<0||count>256)throw new InvalidOperationException("Unexpected side-content array length: "+field);
   int hidden=0;
   for(int i=0;i<(int)count;i++){
    var obj=Marshal.ReadIntPtr(array,32+i*IntPtr.Size);
    if(obj!=IntPtr.Zero&&components){var use=N.RefField(obj,"Use");if(use!=IntPtr.Zero)Hide(N.Call(use,"get_gameObject"),root);var visual=N.RefField(obj,"_root");obj=visual==IntPtr.Zero?IntPtr.Zero:N.Call(visual,"get_gameObject");}
    hidden+=Hide(obj,root);
   }
   return hidden;
  }
  static void ReleaseComets(){if(cometHandle!=UIntPtr.Zero)N.Release(cometHandle);cometHandle=UIntPtr.Zero;cometArray=IntPtr.Zero;}
  static int HideComets(IntPtr view,IntPtr root){
   IntPtr comets=IntPtr.Zero;
   if(dictionaryComets!=false){
    try{comets=N.RefField(view,"_comets");dictionaryComets=true;}
    catch(Exception e){if(e.Message!="Field unavailable: _comets")throw;dictionaryComets=false;}
   }
   if(dictionaryComets==false)return Hide(N.RefField(view,"_comet"),root)+Hide(N.RefField(view,"_cometRock"),root);
   if(comets==IntPtr.Zero){ReleaseComets();return 0;}
   var values=N.Call(comets,"get_Values");int count=N.Int(N.Call(values,"get_Count"));
   if(count<0||count>256)throw new InvalidOperationException("Unexpected comet collection length.");
   if(cometArray==IntPtr.Zero){cometArray=N.ReferenceArray(256);cometHandle=N.Keep(cometArray);}
   // The explicit ICollection overload accepts Object[]; no guessed dictionary
   // Entry stride, generic struct receiver or removed legacy fields are used.
   N.Call(values,"System.Collections.ICollection.CopyTo",A.Ref(cometArray),A.I(0));
   int hidden=0;
   for(int i=0;i<count;i++){var look=Marshal.ReadIntPtr(cometArray,32+i*IntPtr.Size);if(look!=IntPtr.Zero)hidden+=Hide(N.RefField(look,"Crater"),root)+Hide(N.RefField(look,"Rock"),root);}
   return hidden;
  }
  static void Apply(IntPtr view){
   PodsHidden=ShrinesHidden=OtherHidden=0;
   if(view==IntPtr.Zero){ReleaseComets();Status="Gezegen yan nesneleri bekleniyor.";return;}
   var root=N.Call(view,"get_gameObject");
   PodsHidden=HideArray(view,"_pods",false,root);
   ShrinesHidden=HideArray(view,"_shrines",true,root);
   // The falling comet and its landed reward rock are separate side roots.
   OtherHidden=HideComets(view,root);
   Status="Sondalar, sunaklar ve yan ödül nesneleri gizlendi.";
  }
  public static void Tick(){
   if(!installed)return;
   MainThread();
   int frame=N.Int(N.Static(timeType,"get_frameCount"));
   if(frame==lastFrame)return;lastFrame=frame;
   DeleteNpcs(N.Static(npcsType,"get_Instance"),IntPtr.Zero);
   try{Apply(N.Static(contentType,"get_Instance"));}catch(Exception e){Error(e);}
  }
 }
}
