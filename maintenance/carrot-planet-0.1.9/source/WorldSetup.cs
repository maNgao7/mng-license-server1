using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using N=TikMnG.Carrot.NativeRuntime;

namespace TikMnG.Carrot {
 // Unity 6000.6.8f1 / metadata108; native offsets verified against 8f480fe6...c758.
 // No count getter overrides: readiness requires real installed HP/Health and counters.
 public static class WorldSetup {
  public const int StartingCarrots=1000000;
  public const float Radius=140f;
  public const string StorageSchema="million-v3-r140-dense";
  const int ManifestMagic=0x33575043,ManifestVersion=3;
  enum Stage { None,Waiting,Warming,RefillSelecting,RefillPlanning,Applying,Verifying,Ready,Failed }
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate void VoidFn(IntPtr self,IntPtr method);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate IntPtr LayoutFn(IntPtr self,int id,IntPtr method);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate IntPtr InstallFn(IntPtr self,IntPtr layout,IntPtr method);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate void RestoreFn(IntPtr self,IntPtr plot,IntPtr blob,IntPtr method);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate void InitFn(IntPtr self,IntPtr saved,IntPtr method);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate void PlotFn(IntPtr self,int id,IntPtr method);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate void HpFn(IntPtr self,int index,byte hp,IntPtr method);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate byte IceFn(int sector,IntPtr method);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate int DamageFn(IntPtr self,int index,float amount,short who,int room,byte melt,IntPtr method);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate IntPtr SaveFn(byte shown,IntPtr method);
  // This Unity build returns GC handle slot addresses in full RAX, not uint IDs.
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate UIntPtr HandleFn(IntPtr obj,byte pinned);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)] delegate void FreeFn(UIntPtr handle);
  [DllImport("kernel32",CharSet=CharSet.Ansi)] static extern IntPtr GetProcAddress(IntPtr module,string name);
  static VoidFn buildHook,originalBuild,contentHook,originalContent,tickHook,originalTick;
  static LayoutFn layoutHook,originalLayout;
  static InstallFn installHook,originalInstall;
  static RestoreFn restoreHook,originalRestore;
  static InitFn initHook,originalInit;
  static PlotFn evictHook,originalEvict,fillPlot;
  static HpFn hpHook,originalHp;
  static IceFn iceHook;
  static DamageFn damageHook,originalDamage;
  static SaveFn saveHook,originalSave;
  static HandleFn hold;static FreeFn release;
  static IntPtr fieldType,netWorldType,saveType,field,fillMethod,hpMethod,materializeMethod,completedTask;
  static int plotHealthOffset=168,plotIceOffset=312;
  static UIntPtr fieldHandle,taskHandle;
  static Stage stage;static bool installed,serverInitialized,contentFinished,resumed,internalWrite,selectionDirty;
  static int plots,per,rows,cols,cursor,restoreDepth,installDepth,auditDepth,geometryVersion,phaseVersion,auditedLayouts;
  static int blockedChanges,emptyChanges;static long startedAt,lastGeometryAt;
  static byte[][] selected,legal;static int[] candidates,quotas;
  static long actualPlanted,actualGrown,actualFull,actualOut,actualInvalid,actualHealthInvalid,actualIce,actualNonVoid,selectionSlots;
  static readonly HashSet<int> pendingPlantSelections=new HashSet<int>();
  static long actualLegal;static string failure="",status="Gezegen bekleniyor.",manifestPath;
  static readonly Stopwatch clock=Stopwatch.StartNew();
  static object startupAudit;
  static bool refilling;static int completedRefills;static byte[][] refillSelection;
  public static bool Refilling {get{return refilling;}}
  public static int CompletedRefills {get{return completedRefills;}}
  public static int RefillPlotsDone {get{return refilling?cursor:0;}}
  public static string RefillPhase {get{return refilling?stage.ToString():"idle";}}
  public static object LastRefillAudit {get;private set;}
  public static bool Ready {get{return field!=IntPtr.Zero&&stage==Stage.Ready;}}
  public static bool IsReady {get{return Ready;}}
  public static string Failure {get{return failure;}}
  public static string Status {get{return status;}}
  public static int AuditedLayouts {get{return auditedLayouts;}}
  public static object StartupAudit {get{return startupAudit;}}
  static IntPtr Cl(string name){return N.Class("CarrotPlanet.dll","CarrotPlanet",name);}
  static IntPtr Net(string name){return N.Class("CarrotPlanet.dll","CarrotPlanet.Net",name);}
  static int Length(IntPtr a){if(a==IntPtr.Zero)throw new Exception("Eksik yerel havuç dizisi.");long n=Marshal.ReadInt64(a,24);if(n<0||n>20000000)throw new Exception("Yerel dizi boyutu geçersiz.");return (int)n;}
  static IntPtr Array(IntPtr owner,int offset,int length){var a=Marshal.ReadIntPtr(owner,offset);if(Length(a)!=length)throw new Exception("Yerel havuç dizisi boyutu uyuşmuyor.");return a;}
  static byte[] Bytes(IntPtr a,int length){if(Length(a)!=length)throw new Exception("Havuç alanı boyutu değişti.");var bytes=new byte[length];Marshal.Copy(IntPtr.Add(a,32),bytes,0,length);return bytes;}
  static void Fail(Exception e){failure=e.Message;status="Gezegen hazırlanamadı: "+failure;stage=Stage.Failed;N.Log("WORLD_SETUP_FAILED "+e);}
  static T Bind<T>(IntPtr pointer) where T:class {if(pointer==IntPtr.Zero)throw new Exception("Yerel işlev bulunamadı.");return Marshal.GetDelegateForFunctionPointer(pointer,typeof(T)) as T;}
  static IntPtr Attach(IntPtr type,string name,int count,Delegate replacement){IntPtr original;Doorstop.Entrypoint.Hook(N.MethodPointer(type,name,count),replacement,out original);return original;}

  public static void Install(){
   if(installed)return;
   var module=N.GetModuleHandle("GameAssembly.dll");
   hold=Bind<HandleFn>(GetProcAddress(module,"il2cpp_gchandle_new"));release=Bind<FreeFn>(GetProcAddress(module,"il2cpp_gchandle_free"));
   fieldType=Cl("CarrotField");netWorldType=Net("NetWorld");saveType=Net("SaveSystem");
   ConfigurePlotLayout((name,count)=>N.Method(fieldType,name,count));
   completedTask=N.Static(N.Class("mscorlib.dll","System.Threading.Tasks","Task"),"get_CompletedTask");
   if(completedTask==IntPtr.Zero)throw new Exception("Yerel kayıt bekleme görevi bulunamadı.");taskHandle=hold(completedTask,0);
   var wg=Cl("WorldGen");N.Static(wg,"get_Shape");var shapes=N.StaticRef(wg,"Shapes");
   if(Length(shapes)!=1)throw new Exception("Beklenmeyen dünya biçimi sürümü.");
   var shape=new byte[16];Buffer.BlockCopy(BitConverter.GetBytes(Radius),0,shape,0,4);Buffer.BlockCopy(BitConverter.GetBytes(20f),0,shape,4,4);Buffer.BlockCopy(BitConverter.GetBytes(.51f),0,shape,8,4);Buffer.BlockCopy(BitConverter.GetBytes(.355f),0,shape,12,4);Marshal.Copy(shape,0,IntPtr.Add(shapes,32),16);N.Static(wg,"Forget");
   // Static bool ABI: sector ECX, MethodInfo RDX, result AL. Preserve terrain/biomes.
   iceHook=delegate(int sector,IntPtr method){return 0;};Attach(fieldType,"IceTouches",1,iceHook);
   fillMethod=N.Method(fieldType,"FillPlot",1);fillPlot=Bind<PlotFn>(Marshal.ReadIntPtr(fillMethod));
   hpMethod=N.Method(fieldType,"SetHp",2);materializeMethod=N.Method(fieldType,"Materialize",1);
   hpHook=OnHp;originalHp=Bind<HpFn>(Attach(fieldType,"SetHp",2,hpHook));
   layoutHook=OnLayout;originalLayout=Bind<LayoutFn>(Attach(fieldType,"ComputeLayout",1,layoutHook));
   installHook=OnInstall;originalInstall=Bind<InstallFn>(Attach(fieldType,"Install",1,installHook));
   restoreHook=OnRestore;originalRestore=Bind<RestoreFn>(Attach(fieldType,"Restore",2,restoreHook));
   evictHook=OnEvict;originalEvict=Bind<PlotFn>(Attach(fieldType,"Evict",1,evictHook));
   initHook=OnInit;originalInit=Bind<InitFn>(Attach(fieldType,"InitServer",1,initHook));
   buildHook=OnBuild;originalBuild=Bind<VoidFn>(Attach(fieldType,"Build",0,buildHook));
   contentHook=OnContent;originalContent=Bind<VoidFn>(Attach(Cl("ContentView"),"Awake",0,contentHook));
   damageHook=OnDamage;originalDamage=Bind<DamageFn>(Attach(fieldType,"Damage",5,damageHook));
   tickHook=OnServerTick;originalTick=Bind<VoidFn>(Attach(fieldType,"ServerTick",0,tickHook));
   saveHook=OnSave;originalSave=Bind<SaveFn>(Attach(saveType,"Save",1,saveHook));
   installed=true;N.Log("WORLD_SETUP_INSTALLED radius="+Radius+" schema="+StorageSchema+"; native plots, full-width GC handles, no carrot ice.");
  }
  internal static void ConfigurePlotLayout(Func<string,int,IntPtr> method){
   // Sparse shifts Health in 3.2.2. Build 27155743 keeps Sparse/Health but
   // removes the RegrowAt array AFTER Health: Ice returns to 312, IceMask=320.
   // QueryRadius remains seven arguments, so its arity alone is insufficient.
   try{method("QueryRadius",7);}
   catch(Exception){method("QueryRadius",6);plotHealthOffset=168;plotIceOffset=312;return;}
   plotHealthOffset=176;
   try{method("RegrowOf",1);plotIceOffset=312;}
   catch(Exception){method("RegrowAt",1);plotIceOffset=320;}
  }
  static void Reset(){
   if(fieldHandle!=UIntPtr.Zero){release(fieldHandle);fieldHandle=UIntPtr.Zero;}
   field=IntPtr.Zero;stage=Stage.None;selected=null;legal=null;candidates=null;quotas=null;startupAudit=null;refilling=false;completedRefills=0;LastRefillAudit=null;refillSelection=null;
   pendingPlantSelections.Clear();selectionDirty=false;selectionSlots=0;
   serverInitialized=false;contentFinished=false;resumed=false;failure="";status="Gezegen bekleniyor.";
   cursor=0;auditedLayouts=0;geometryVersion=0;blockedChanges=0;emptyChanges=0;
  }
  static void OnBuild(IntPtr self,IntPtr method){
   if(self==field&&serverInitialized){N.Log("WORLD_DUPLICATE_BUILD_IGNORED; existing native progress retained.");return;}
   Reset();originalBuild(self,method);
   try{
    plots=Marshal.ReadInt32(self,52);per=Marshal.ReadInt32(self,36);rows=Marshal.ReadInt32(self,40);cols=Marshal.ReadInt32(self,44);
    if(plots<1||plots>5000||per<1||per>20000||(long)rows*cols!=per||(long)plots*per>20000000)throw new Exception("Küçük gezegen boyutları doğrulanamadı.");
    field=self;fieldHandle=hold(self,0);stage=Stage.Waiting;startedAt=lastGeometryAt=clock.ElapsedMilliseconds;
    status="Gezegen ve yerleşimler hazırlanıyor…";
    N.Log("WORLD_BUILD_WAITING plots="+plots+" per="+per+"; no estimated million is published.");
   }catch(Exception e){Fail(e);}
  }
  static void OnContent(IntPtr self,IntPtr method){
   originalContent(self,method);if(field==IntPtr.Zero)return;
   contentFinished=true;lastGeometryAt=clock.ElapsedMilliseconds;
   N.Log("WORLD_CONTENT_PLACED; native shrine/pod footprints retained.");
  }
  static void OnInit(IntPtr self,IntPtr saved,IntPtr method){
   if(self!=field){originalInit(self,saved,method);return;}
   if(serverInitialized){N.Log("WORLD_DUPLICATE_INIT_IGNORED; no reseeding.");return;}
   try{
    int slot=N.Int(N.Static(saveType,"get_Active"));string folder=N.ReadText(N.Static(saveType,"SlotFolder",N.Arg.I(slot)));
    if(string.IsNullOrWhiteSpace(folder))throw new Exception("Özel gezegen kayıt klasörü bulunamadı.");
    manifestPath=Path.Combine(folder,"tikmng-world-selection-v3.bin");
    bool hasSaved=saved!=IntPtr.Zero&&Length(saved)>0;
    if(File.Exists(manifestPath)){
     if(!hasSaved)throw new Exception("Seçim kaydı var ancak yerel havuç kaydı yok; mevcut ilerleme yeniden doldurulmadı.");
     selected=ReadSelection(manifestPath);selectionSlots=CountSelection(selected);resumed=true;
     MaskResumeResidents();
    }else if(hasSaved)throw new Exception("Bu kayıt yeni gezegen şemasına ait değil. Temiz bir özel kayıt yuvası kullanın ("+StorageSchema+").");
    originalInit(self,saved,method);serverInitialized=true;lastGeometryAt=clock.ElapsedMilliseconds;
   }catch(Exception e){Fail(e);}
  }
  static void MaskResumeResidents(){
   // Some plots exist before InitServer loads saved HP. Mask that generated baseline
   // first, so a later saved HP0 remains a genuinely empty/plantable cell, while saved
   // unregistered standing carrots cannot be confused with an unmasked template.
   var resident=Array(field,80,plots);internalWrite=true;
   try{
    for(int id=0;id<plots;id++){
     var p=Marshal.ReadIntPtr(resident,32+id*8);if(p==IntPtr.Zero)continue;
     var hp=Array(p,120,per);var v=Array(p,144,per);
     for(int k=0;k<per;k++)if(selected[id][k]==0&&Marshal.ReadByte(v,32+k)==0){byte current=Marshal.ReadByte(hp,32+k);if(current!=0&&current!=255)originalHp(field,id*per+k,255,hpMethod);}
    }
   }finally{internalWrite=false;}
  }
  static IntPtr OnLayout(IntPtr self,int id,IntPtr method){
   var layout=originalLayout(self,id,method);var mask=selected;
   if(layout==IntPtr.Zero||self!=field||mask==null)return layout;
   UIntPtr handle=hold(layout,0);
   try{
    if(id<0||id>=mask.Length)throw new Exception("Havuç alanı kimliği değişti.");
    var array=Marshal.ReadIntPtr(layout,136);var hp=Bytes(array,per);var v=Bytes(Marshal.ReadIntPtr(layout,144),per);
    // Layout HP+136, Void+144. InCell+24 describes geometry and stays original.
    // Reserve only surplus cells; native Restore applies saved depletion afterwards.
    for(int k=0;k<per;k++)if(mask[id][k]==0&&v[k]==0)hp[k]=255;
    Marshal.Copy(hp,0,IntPtr.Add(array,32),per);
   }catch(Exception e){Fail(e);}finally{release(handle);}
   return layout;
  }
  static IntPtr OnInstall(IntPtr self,IntPtr layout,IntPtr method){
   if(self!=field)return originalInstall(self,layout,method);
   installDepth++;
   try{
    var p=originalInstall(self,layout,method);
    if(p!=IntPtr.Zero){Marshal.WriteByte(p,plotIceOffset,0);ReconcileTotals();}
    return p;
   }catch(Exception e){Fail(e);return IntPtr.Zero;}finally{installDepth--;}
  }
  static void OnRestore(IntPtr self,IntPtr plot,IntPtr blob,IntPtr method){
   if(self!=field){originalRestore(self,plot,blob,method);return;}
   restoreDepth++;
   try{originalRestore(self,plot,blob,method);ReconcileTotals();}
   catch(Exception e){Fail(e);}finally{restoreDepth--;}
  }
  static void OnEvict(IntPtr self,int id,IntPtr method){
   // Hold all plots resident only for initialization/audit; normal eviction then resumes.
   if(self==field&&(stage!=Stage.Ready||auditDepth>0))return;
   originalEvict(self,id,method);
  }
  static void OnHp(IntPtr self,int index,byte hp,IntPtr method){
   if(self==field&&refilling&&!internalWrite&&restoreDepth==0&&installDepth==0)return;
   int before=-1;
   if(self==field&&index>=0&&(long)index<(long)per*plots){
    var a=Marshal.ReadIntPtr(self,80);if(a!=IntPtr.Zero){var p=Marshal.ReadIntPtr(a,32+(index/per)*8);if(p!=IntPtr.Zero){var h=Marshal.ReadIntPtr(p,120);if(h!=IntPtr.Zero)before=Marshal.ReadByte(h,32+index%per);}}
   }
   originalHp(self,index,hp,method);
   if(self!=field||before<0||before==hp)return;
   if(stage==Stage.Ready&&before==0&&hp!=0&&hp!=255)NativeSectorCleanup.Planted(self,index/per);
   if(stage==Stage.Ready&&before==0&&hp==200&&pendingPlantSelections.Remove(index)){
    // Authorizing the attempt never changed HP/counters. Commit only its confirmed
    // native growth, using the post-call plot state rather than the requested value.
    int id=index/per,k=index%per;var a=Array(self,80,plots);var p=Marshal.ReadIntPtr(a,32+id*8);
    if(p!=IntPtr.Zero&&Marshal.ReadByte(Array(p,120,per),32+k)==200&&Marshal.ReadByte(Array(p,144,per),32+k)==0&&selected[id][k]==0){selected[id][k]=1;selectionSlots++;selectionDirty=true;}
   }
   else if(hp!=0)pendingPlantSelections.Remove(index);
   if(hp==0){emptyChanges++;if(stage==Stage.Ready){NativeCreatures.ForgetProtectedPlot(index);GameControl.RememberEmpty(index);}}
   if(hp==255&&!internalWrite&&restoreDepth==0&&installDepth==0){
    blockedChanges++;geometryVersion++;lastGeometryAt=clock.ElapsedMilliseconds;
    if(blockedChanges<=8)N.Log("WORLD_NATIVE_FOOTPRINT index="+index+" oldHp="+before+" stage="+stage);
   }
  }
  static int OnDamage(IntPtr self,int index,float amount,short who,int room,byte melt,IntPtr method){
   // HarvestResult.None skips crop damage while keeping the native explosion,
   // knockback and sound. Only the current combined action's own crop is shielded.
   if(self==field&&(stage!=Stage.Ready||NativeCreatures.ProtectsFromCurrentBlast(index)))return 0;
   return originalDamage(self,index,amount,who,room,melt,method);
  }
  static void OnServerTick(IntPtr self,IntPtr method){if(self==field&&stage!=Stage.Ready){Tick();return;}originalTick(self,method);}
  static IntPtr OnSave(byte shown,IntPtr method){
   if(field!=IntPtr.Zero&&stage!=Stage.Ready)return completedTask;
   try{FlushSelection();return originalSave(shown,method);}catch(Exception e){Fail(e);return completedTask;}
  }
  // Game thread only. This is a permission for ONE currently legal empty native slot,
  // not a carrot or counter mutation. Call after HP/Void checks, before native Push200.
  // A new mask bit commits in OnHp only if the native transition really succeeds.
  public static bool MarkPlantSelection(int index){
   if(!Ready||selected==null||index<0||(long)index>=(long)plots*per)return false;
   try{
    int id=index/per,k=index%per;var p=Materialize(id);if(p==IntPtr.Zero)return false;
    if(Marshal.ReadByte(Array(p,144,per),32+k)!=0||Marshal.ReadByte(Array(p,120,per),32+k)!=0)return false;
    if(selected[id][k]==0)pendingPlantSelections.Add(index);
    return true;
   }catch(Exception e){Fail(e);return false;}
  }
  // Main checkpoint and native Save both call this before persisting carrot state.
  // Atomic + SHA256 manifest writes; failed attempts never dirty the durable mask.
  public static void FlushSelection(){
   if(!selectionDirty){pendingPlantSelections.Clear();return;}
   if(!Ready||string.IsNullOrWhiteSpace(manifestPath))throw new InvalidOperationException("Ekim seçimi kaydedilemedi: gezegen kaydı hazır değil.");
   WriteSelection(manifestPath);selectionDirty=false;pendingPlantSelections.Clear();
  }
  static IntPtr Materialize(int id){return N.Invoke(materializeMethod,field,N.Arg.I(id));}
  // In-place reset: keep the world/save slot, wallet, tools, settings and LIVE
  // ownership. Existing authorized slots may exceed a million after gift planting.
  public static bool BeginRoundRefill(IntPtr current){
   if(!Ready||current!=field||refilling||GameCheckpoint.Blocked||GameCheckpoint.PendingClose||GameCheckpoint.CloseCommitted)return false;
   if(N.Int(N.Call(field,"get_GrownCount"))!=0)return false;
   try{
    FlushSelection();
    refilling=true;stage=Stage.RefillSelecting;startedAt=clock.ElapsedMilliseconds;phaseVersion=geometryVersion;
    legal=new byte[plots][];candidates=new int[plots];cursor=0;actualLegal=0;
    status="Yeni tur için gerçek ekim yerleri seçiliyor…";
    N.Log("ROUND_REFILL_BEGIN authorized="+selectionSlots+"; queues, receipts, wallet and tools retained.");return true;
   }catch(Exception e){Fail(e);return false;}
  }
  internal static byte[] RefillEligibility(byte[] mask,byte[] hp,byte[] invalid){
   if(mask.Length!=hp.Length||mask.Length!=invalid.Length)throw new ArgumentException("Refill plot dimensions changed");
   var result=new byte[mask.Length];
   for(int k=0;k<mask.Length;k++)if(mask[k]!=0){
    if(invalid[k]!=0||hp[k]==255)throw new InvalidOperationException("Yetkili ekim yeri artık güvenli değil.");
    result[k]=1;
   }
   return result;
  }
  static void RefillPlotSelection(int id){
   var p=Materialize(id);if(p==IntPtr.Zero)throw new Exception("Yeni tur alanı kurulamadı.");
   var eligible=RefillEligibility(selected[id],Bytes(Array(p,120,per),per),Bytes(Array(p,144,per),per));
   int count=0;foreach(byte bit in eligible)if(bit!=0)count++;
   legal[id]=eligible;candidates[id]=count;actualLegal+=count;
  }
  static void ReconcileTotals(){
   // InstallLayout replaces per-plot counts without adjusting total; Restore replays255.
   // Sum authoritative native plot state after both operations, never the target million.
   var p=Array(field,128,plots);var g=Array(field,120,plots);long ps=0,gs=0;
   for(int i=0;i<plots;i++){int pv=Marshal.ReadInt32(p,32+i*4),gv=Marshal.ReadInt32(g,32+i*4);if(pv<0||pv>per||gv<0||gv>pv)throw new Exception("Yerel havuç sayaçları geçersiz.");ps+=pv;gs+=gv;}
   Marshal.WriteInt32(field,580,checked((int)ps));Marshal.WriteInt32(field,584,checked((int)(ps-gs)));
  }
  static void BeginWarm(){
   candidates=new int[plots];legal=resumed?null:new byte[plots][];cursor=0;actualLegal=0;auditedLayouts=0;
   phaseVersion=geometryVersion;stage=Stage.Warming;status="Gerçek havuç alanları sayılıyor…";
  }
  static void WarmPlot(int id){
   var p=Materialize(id);if(p==IntPtr.Zero)throw new Exception("Yerel havuç alanı kurulamadı.");
   var hp=Bytes(Array(p,120,per),per);var v=Bytes(Array(p,144,per),per);
   if(resumed){
    for(int k=0;k<per;k++)if(selected[id][k]==0&&hp[k]!=0&&hp[k]!=255&&v[k]==0)throw new Exception("Kayıtlı havuç ile ekim seçimi uyuşmuyor; ilerleme değiştirilmedi.");
   }else{
    var eligible=new byte[per];int n=0;for(int k=0;k<per;k++)if(hp[k]!=255&&v[k]==0){eligible[k]=1;n++;}
    legal[id]=eligible;candidates[id]=n;actualLegal+=n;
   }
   Marshal.WriteByte(p,plotIceOffset,0);auditedLayouts++;
  }
  // Pure helpers: QA exercises actual production selection code without native access.
  internal static int[] AllocateQuotas(int[] counts,int target){
   long total=0;foreach(int n in counts){if(n<0)throw new ArgumentException("Negative legal count");total+=n;}
   if(target<0||total<target)throw new ArgumentException("Insufficient legal slots");
   var result=new int[counts.Length];long cumulative=0,previous=0;if(total==0)return result;
   for(int i=0;i<counts.Length;i++){cumulative+=counts[i];long next=cumulative*target/total;result[i]=(int)(next-previous);previous=next;}return result;
  }
  internal static byte[] SelectDense(byte[] eligible,int quota){
   var result=new byte[eligible.Length];int kept=0;
   // Original arrays are row-major: whole legal rows/runs, then one boundary.
   // No periodic deleted carrot every few visible instances.
   for(int k=0;k<eligible.Length&&kept<quota;k++)if(eligible[k]!=0){result[k]=1;kept++;}
   if(quota<0||kept!=quota)throw new ArgumentException("Insufficient legal slots in plot");return result;
  }
  static void PlanSelection(){
   if(actualLegal<StartingCarrots)throw new Exception("Bu gezegende yerleşimlerden sonra bir milyon güvenli yer yok: "+actualLegal+". Yeni bir dünyada boyut/yoğunluk ayarlanmalı.");
   quotas=AllocateQuotas(candidates,StartingCarrots);var mask=new byte[plots][];
   for(int id=0;id<plots;id++)mask[id]=SelectDense(legal[id],quotas[id]);
   selected=mask;selectionSlots=StartingCarrots;if(refilling)selectionDirty=true;cursor=0;stage=Stage.Applying;status="Bir milyon gerçek havuç yerleştiriliyor…";
   N.Log("WORLD_POST_CONTENT_LEGAL="+actualLegal+"; dense row selection="+StartingCarrots+" radius="+Radius);
  }
  static void ApplyPlot(int id){
   var p=Materialize(id);var hp=Bytes(Array(p,120,per),per);var v=Bytes(Array(p,144,per),per);
   internalWrite=true;
   try{
    for(int k=0;k<per;k++){
     if(selected[id][k]!=0){if(hp[k]==255||v[k]!=0)throw new Exception("Yerleşim seçilen havuç yerini kapattı; dünya hazır sayılmadı.");}
     else if(hp[k]!=255&&v[k]==0)originalHp(field,id*per+k,255,hpMethod);
    }
    // Native FillPlot restores server Health and soil before Push(200), not just HP.
    fillPlot(field,id,fillMethod);
   }finally{internalWrite=false;}
  }
  static void BeginVerify(){cursor=0;ClearAudit();stage=Stage.Verifying;status="Gerçek başlangıç miktarı doğrulanıyor…";}
  static void ClearAudit(){actualPlanted=actualGrown=actualFull=actualOut=actualInvalid=actualHealthInvalid=actualIce=actualNonVoid=0;}
  static void InspectPlot(int id){
   var p=Materialize(id);var hp=Bytes(Array(p,120,per),per);var v=Bytes(Array(p,144,per),per);var health=Array(p,plotHealthOffset,per);
   var hs=new float[per];Marshal.Copy(IntPtr.Add(health,32),hs,0,per);
   int planted=0,grown=0,outCount=0;bool ice=Marshal.ReadByte(p,plotIceOffset)!=0;
   for(int k=0;k<per;k++){
    if(v[k]!=0){if(hp[k]!=255&&hp[k]!=0)actualInvalid++;continue;}
    actualNonVoid++;
    if(hp[k]!=255)planted++;
    if(hp[k]!=0&&hp[k]!=255){
     grown++;if(hp[k]==1)outCount++;if(hp[k]==200)actualFull++;
     if(float.IsNaN(hs[k])||float.IsInfinity(hs[k])||(hp[k]!=1&&hs[k]<=0))actualHealthInvalid++;
     if(ice)actualIce++;if(selected!=null&&selected[id][k]==0)actualInvalid++;
    }
   }
   if(Marshal.ReadInt32(Array(field,128,plots),32+id*4)!=planted||Marshal.ReadInt32(Array(field,120,plots),32+id*4)!=grown||Marshal.ReadInt32(Array(field,136,plots),32+id*4)!=outCount)throw new Exception("Gerçek HP ile alan sayaçları uyuşmuyor: "+id);
   actualPlanted+=planted;actualGrown+=grown;actualOut+=outCount;
  }
  static bool CountersMatch(){return Marshal.ReadInt32(field,580)==actualPlanted&&Marshal.ReadInt32(field,584)==actualPlanted-actualGrown&&N.Int(N.Call(field,"get_PlantedCount"))==actualPlanted&&N.Int(N.Call(field,"get_GrownCount"))==actualGrown;}
  static bool ValidLiveState(bool consistent){return consistent&&actualPlanted>=0&&actualPlanted<=actualNonVoid&&actualNonVoid<=(long)plots*per&&actualGrown>=0&&actualGrown<=actualPlanted&&actualGrown<=selectionSlots&&actualOut<=actualGrown&&actualInvalid==0&&actualHealthInvalid==0&&actualIce==0;}
  static object AuditResult(bool initial,bool consistent){
   bool exact=consistent&&actualPlanted==StartingCarrots&&actualGrown==StartingCarrots&&actualFull==StartingCarrots&&actualOut==0&&actualInvalid==0&&actualHealthInvalid==0&&actualIce==0;
   bool valid=ValidLiveState(consistent);
   return new{schema=3,storageSchema=StorageSchema,initial=initial,resumed=resumed,templateCarrots=(long?)null,actualCarrots=actualGrown,actualFull=actualFull,invalid=actualInvalid,invalidHealth=actualHealthInvalid,frozen=actualIce,plots=plots,planted=actualPlanted,grown=actualGrown,outCount=actualOut,plantedTotal=Marshal.ReadInt32(field,580),missing=Marshal.ReadInt32(field,584),authorizedSelection=selectionSlots,nonVoidCapacity=actualNonVoid,radius=Radius,consistent=consistent,validLiveState=valid,exactInitialMillion=exact,passed=initial?exact:valid,blockedChanges=blockedChanges,emptyChanges=emptyChanges};
  }
  static void Finish(){
   ReconcileTotals();if(!CountersMatch())throw new Exception("Toplam sayaç ile gerçek havuç durumu uyuşmuyor.");
   if((!resumed||refilling)&&(actualPlanted!=StartingCarrots||actualGrown!=StartingCarrots||actualFull!=StartingCarrots||actualOut!=0||actualInvalid!=0||actualHealthInvalid!=0||actualIce!=0))throw new Exception("Gerçek başlangıç alanı tam bir milyon sağlıklı, buzsuz havuç değil.");
   if(resumed&&!ValidLiveState(true))throw new Exception("Kayıtlı gerçek havuç durumu doğrulanamadı.");
   if(!resumed||refilling){WriteSelection(manifestPath);selectionDirty=false;pendingPlantSelections.Clear();}
   if(refilling){
    LastRefillAudit=AuditResult(true,true);stage=Stage.Ready;
    GameCheckpoint.Changed(true);if(GameCheckpoint.Blocked)throw new Exception("Yeni tur eylem kaydı yazılamadı.");
    // Publish only a completely audited field; no clean journal is claimed here.
    N.Call(field,"ClearPending");N.Call(field,"ClearPendingSoil");
    N.SetStatic(saveType,"_savedFrame",BitConverter.GetBytes(-1));N.Static(saveType,"SaveNow");
    completedRefills++;refilling=false;legal=null;candidates=null;status="Yeni tur hazır: 1.000.000 havuç.";
    N.Log("ROUND_REFILL_READY completed="+completedRefills+" actual="+actualGrown+" full="+actualFull);return;
   }
   startupAudit=AuditResult(!resumed,true);legal=null;candidates=null;stage=Stage.Ready;status="Gezegen hazır.";
   N.Log("WORLD_ACTUAL_READY radius="+Radius+" planted="+actualPlanted+" grown="+actualGrown+" full="+actualFull+" missing="+Marshal.ReadInt32(field,584)+" frozen="+actualIce+" resumed="+resumed+" elapsedMs="+(clock.ElapsedMilliseconds-startedAt));
   if(!resumed){N.Call(field,"ClearPending");N.Call(field,"ClearPendingSoil");N.Static(saveType,"SaveNow");}
  }
  // Main: call once per frame BEFORE commands. ServerTick also drives this bounded work.
  public static void Tick(){
   if(!installed||field==IntPtr.Zero)return;
   try{
    var current=N.Static(fieldType,"get_Instance");if(current==IntPtr.Zero){Reset();return;}
    if(current!=field)throw new Exception("Etkin gezegen alanı değişti.");
    if(stage==Stage.Ready||stage==Stage.Failed)return;
    if(clock.ElapsedMilliseconds-startedAt>120000)throw new Exception("Gerçek gezegen hazırlığı 120 saniyede tamamlanamadı: "+status);
    if(stage==Stage.Waiting){
     var world=N.Static(netWorldType,"get_Instance");
     if(!serverInitialized||!contentFinished||world==IntPtr.Zero||!N.Bool(N.Call(world,"get_Ready"))||clock.ElapsedMilliseconds-lastGeometryAt<500)return;
     BeginWarm();
    }
    if(geometryVersion!=phaseVersion){
     if(stage==Stage.Warming){if(clock.ElapsedMilliseconds-lastGeometryAt<500)return;BeginWarm();}
     else throw new Exception("Yerleşim doğrulama sırasında değişti; eksik başlangıç hazır sayılmadı.");
    }
    var budget=Stopwatch.StartNew();int processed=0;
    while(cursor<plots&&processed<2&&budget.Elapsed.TotalMilliseconds<4){
     int id=cursor;
     if(stage==Stage.Warming)WarmPlot(id);else if(stage==Stage.RefillSelecting)RefillPlotSelection(id);else if(stage==Stage.RefillPlanning)refillSelection[id]=SelectDense(legal[id],quotas[id]);else if(stage==Stage.Applying)ApplyPlot(id);else if(stage==Stage.Verifying)InspectPlot(id);else break;
     cursor++;processed++;
    }
    if(cursor==plots){
     if(stage==Stage.RefillSelecting){ReconcileTotals();quotas=AllocateQuotas(candidates,StartingCarrots);refillSelection=new byte[plots][];cursor=0;stage=Stage.RefillPlanning;}
     else if(stage==Stage.RefillPlanning){selected=refillSelection;refillSelection=null;selectionSlots=StartingCarrots;selectionDirty=true;cursor=0;stage=Stage.Applying;status="Yeni tur için bir milyon gerçek havuç ekiliyor…";}
     else if(stage==Stage.Warming){ReconcileTotals();if(resumed)BeginVerify();else PlanSelection();}
     else if(stage==Stage.Applying)BeginVerify();else if(stage==Stage.Verifying)Finish();
    }
   }catch(Exception e){Fail(e);}
  }
  public static object AuditTemplates(){
   // Compatibility API: now audits live plots (and native compact restores), not templates.
   if(!Ready)throw new Exception("Gezegen hazır değil: "+status);
   auditDepth++;
   try{ClearAudit();for(int id=0;id<plots;id++)InspectPlot(id);return AuditResult(false,CountersMatch());}
   finally{auditDepth--;}
  }
  // Explicit QA-only read of old selection versus current native geometry.
  // No refill, new authorization, HP, counters or save writes.
  public static object AuditSelectionGeometry(){
   if(Environment.GetEnvironmentVariable("CARROT_QA")!="1"||field==IntPtr.Zero||selected==null)throw new Exception("Geometry audit requires a loaded QA world.");
   long chosen=0,blocked=0,voided=0,grown=0;var samples=new List<object>();
   for(int id=0;id<plots;id++){
    var p=Materialize(id);var hp=Bytes(Array(p,120,per),per);var v=Bytes(Array(p,144,per),per);
    for(int k=0;k<per;k++)if(selected[id][k]!=0){chosen++;if(hp[k]!=0&&hp[k]!=255&&v[k]==0)grown++;if(hp[k]==255)blocked++;if(v[k]!=0)voided++;if((hp[k]==255||v[k]!=0)&&samples.Count<24)samples.Add(new{plot=id,cell=k,hp=hp[k],invalid=v[k]});}
   }
   return new{chosen=chosen,blocked=blocked,voided=voided,grown=grown,stage=stage.ToString(),samples=samples};
  }
  static byte[][] ReadSelection(string path){
   var all=File.ReadAllBytes(path);if(all.Length<64||all.Length>4000000)throw new Exception("Gezegen seçim kaydı bozuk.");
   int count=all.Length-32;byte[] digest;using(var sha=SHA256.Create())digest=sha.ComputeHash(all,0,count);
   for(int i=0;i<32;i++)if(digest[i]!=all[count+i])throw new Exception("Gezegen seçim kaydı sağlama değeri uyuşmuyor.");
   using(var stream=new MemoryStream(all,0,count,false))using(var reader=new BinaryReader(stream)){
    if(reader.ReadInt32()!=ManifestMagic||reader.ReadInt32()!=ManifestVersion||reader.ReadSingle()!=Radius||reader.ReadInt32()!=plots||reader.ReadInt32()!=per||reader.ReadInt32()!=rows||reader.ReadInt32()!=cols||reader.ReadInt32()!=StartingCarrots)throw new Exception("Kayıt farklı gezegen biçimine ait; ilerleme yeniden ekilmedi.");
    int bytes=(per+7)/8;var result=new byte[plots][];long kept=0;
    for(int id=0;id<plots;id++){var packed=reader.ReadBytes(bytes);if(packed.Length!=bytes)throw new Exception("Eksik seçim kaydı.");var mask=new byte[per];for(int k=0;k<per;k++)if((packed[k/8]&(1<<(k%8)))!=0){mask[k]=1;kept++;}result[id]=mask;}
    if(kept<StartingCarrots||kept>(long)plots*per||stream.Position!=count)throw new Exception("Başlangıç ve ekim seçim kaydı geçersiz.");return result;
   }
  }
  static long CountSelection(byte[][] mask){long count=0;foreach(var plot in mask)foreach(byte value in plot)if(value!=0)count++;return count;}
  static void WriteSelection(string path){
   byte[] payload;
   using(var stream=new MemoryStream()){
    using(var writer=new BinaryWriter(stream,System.Text.Encoding.UTF8,true)){
     writer.Write(ManifestMagic);writer.Write(ManifestVersion);writer.Write(Radius);writer.Write(plots);writer.Write(per);writer.Write(rows);writer.Write(cols);writer.Write(StartingCarrots);
     for(int id=0;id<plots;id++){var packed=new byte[(per+7)/8];for(int k=0;k<per;k++)if(selected[id][k]!=0)packed[k/8]|=(byte)(1<<(k%8));writer.Write(packed);}
    }payload=stream.ToArray();
   }
   byte[] digest;using(var sha=SHA256.Create())digest=sha.ComputeHash(payload);
   Directory.CreateDirectory(Path.GetDirectoryName(path));string tmp=path+"."+Guid.NewGuid().ToString("N")+".tmp";
   try{
    using(var stream=new FileStream(tmp,FileMode.CreateNew,FileAccess.Write,FileShare.None)){stream.Write(payload,0,payload.Length);stream.Write(digest,0,digest.Length);stream.Flush(true);}
    if(File.Exists(path))File.Replace(tmp,path,null);else File.Move(tmp,path);
   }finally{if(File.Exists(tmp))File.Delete(tmp);}
  }
 }
}
