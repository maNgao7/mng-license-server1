using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;
using N=TikMnG.Ant.NativeRuntime;
using A=TikMnG.Ant.NativeRuntime.Arg;
using F=TikMnG.Ant.AntFastInterop;
namespace TikMnG.Ant {
 // A renderer-only copy of the exact fruit; never a second FoodItem or collider.
 // The caller reserves one fruit; arrival notifies its ledger once, including Reset.
 public static class AntVacuumEffects {
  const int MaxFlights=AntProgression.MaxConcurrentIntake,MaxParts=4,MaxPooledParts=MaxFlights*MaxParts,MaxTemplates=128;
  sealed class Part {public IntPtr Root,Transform,Filter,Renderer;public SharedPart Shared;}
  sealed class SharedPart {
   public IntPtr Mesh,Materials;public UIntPtr MeshHandle,MaterialHandle;public int[] Path;
   public void Release(){if(!MaterialHandle.Equals(UIntPtr.Zero)){N.Release(MaterialHandle);MaterialHandle=UIntPtr.Zero;}if(!MeshHandle.Equals(UIntPtr.Zero)){N.Release(MeshHandle);MeshHandle=UIntPtr.Zero;}}
  }
  sealed class Template {
   public readonly List<SharedPart> Parts=new List<SharedPart>();
   public int ValidatedFrame=-1;
   public void Release(){foreach(var p in Parts)p.Release();}
  }
  sealed class Flight {public IntPtr Root,Transform;public readonly List<Part> Parts=new List<Part>();public V3 Start,Side,Target;public float At,Seconds,Rise;public int Curve;public bool Active,Leased,HelperTarget;public Action Arrival;}
  static readonly List<Flight> pool=new List<Flight>();
  static readonly Stack<Flight> spareFlights=new Stack<Flight>();
  public static int Available{get{return MaxFlights-pool.Count+spareFlights.Count;}}
  static readonly Stack<Part> spareParts=new Stack<Part>();
  static readonly Dictionary<string,Template> templates=new Dictionary<string,Template>();
  static int partCount;
  static IntPtr storage,mouth,sounds;
  static float nextSound;static int errors;
  static int callbackErrors;static bool resetting;
  static IntPtr volumeOwner;
  static float originalVacuumVolume=1;
  public static int Volume {get;private set;}
  static AntVacuumEffects(){Volume=100;}
  static string VolumePath {get{return Path.Combine(AntGame.DataRoot,"vacuum-volume-v1.txt");}}
  public static void LoadVolume(){
   try{int value;if(File.Exists(VolumePath)&&int.TryParse(File.ReadAllText(VolumePath),out value))Volume=Math.Max(0,Math.Min(100,value));}
   catch(IOException e){N.Log("Çekme sesi ayarı okunamadı: "+e.Message);}
  }
  public static void SetVolume(int value){
   value=Math.Max(0,Math.Min(100,value));
   if(value==Volume)return;
   string temp=VolumePath+".tmp";
   File.WriteAllText(temp,value.ToString(System.Globalization.CultureInfo.InvariantCulture));
   if(File.Exists(VolumePath))File.Replace(temp,VolumePath,null);else File.Move(temp,VolumePath);
   Volume=value;ApplyNativeVolume();
  }
  static void ApplyNativeVolume(){
   if(!Alive(sounds))sounds=U.Find(N.Class("Assembly-CSharp.dll","SfANT.Gameplay.Audio","AntSounds"));
   if(!Alive(sounds))return;
   if(volumeOwner!=sounds){
    volumeOwner=sounds;
    originalVacuumVolume=BitConverter.ToSingle(N.ReadField(sounds,"vacuumVolume",4),0);
   }
   N.SetField(sounds,"vacuumVolume",BitConverter.GetBytes(originalVacuumVolume*Volume/100f));
  }
  public static void BindVolume(){try{ApplyNativeVolume();}catch(Exception e){N.Log("Çekme sesi: "+e.Message);}}
  static int poseFrame=-1;static float poseTime;static V3 poseMouth;static bool poseReady;
  public static int ActiveCount{get{int n=0;foreach(var f in pool)if(f.Active)n++;return n;}}
  public static long Started{get;private set;}public static long Arrived{get;private set;}
  static bool Alive(IntPtr p){return F.Alive(p);}
  static V3 Vec(IntPtr p){return (V3)Marshal.PtrToStructure(N.Unbox(p),typeof(V3));}
  static IntPtr Component(IntPtr go,IntPtr type){return N.Invoke(N.Exact(U.Core("GameObject"),"GetComponent","System.Type"),go,A.Ref(N.TypeObject(type)));}
  public static void Bind(IntPtr ownerStorage){if(storage!=ownerStorage){Reset();ClearTemplates();poseFrame=-1;}storage=ownerStorage;var nextMouth=storage!=IntPtr.Zero?N.Call(storage,"get_Mouth"):IntPtr.Zero;if(nextMouth!=mouth)poseFrame=-1;mouth=nextMouth;}
  public static V3 MouthPosition(V3 fallback){return Alive(mouth)?F.Position(mouth):fallback;}
  static bool FramePose(){
   int frame=F.Frame;if(frame!=poseFrame){poseFrame=frame;poseReady=Alive(mouth);if(poseReady){poseTime=U.Time;poseMouth=F.Position(mouth);}}return poseReady;
  }
  static Flight Aquire(){
   if(spareFlights.Count>0){var f=spareFlights.Pop();if(!Alive(f.Root)){f.Root=U.Create("Meyve emiş animasyonu");f.Transform=U.Transform(f.Root);F.Active(f.Root,false);}f.Leased=true;return f;}
   if(pool.Count>=MaxFlights)return null;
   var go=U.Create("Meyve emiş animasyonu");var flight=new Flight{Root=go,Transform=U.Transform(go),Leased=true};F.Active(go,false);pool.Add(flight);return flight;
  }
  static Part TakePart(Flight f){
   Part p=null;
   while(spareParts.Count>0){var candidate=spareParts.Pop();if(Alive(candidate.Root)){p=candidate;break;}partCount--;}
   if(p==null){
    if(partCount>=MaxPooledParts)return null;
    var go=U.Create("Meyve modeli");F.Active(go,false);
    try{p=new Part{Root=go,Transform=U.Transform(go),Filter=U.Add(go,U.Core("MeshFilter")),Renderer=U.Add(go,U.Core("MeshRenderer"))};partCount++;}
    catch{U.Destroy(go);throw;}
   }
   f.Parts.Add(p);F.Parent(p.Transform,f.Transform);return p;
  }
  static void Recycle(Flight f){
   f.Arrival=null;
   if(!f.Leased)return;
   // Parts belong exclusively to this root; one root check covers their lifetime.
   bool rootAlive=Alive(f.Root);f.Active=false;if(rootAlive)F.Active(f.Root,false);
   foreach(var p in f.Parts){if(rootAlive){F.Active(p.Root,false);spareParts.Push(p);}else partCount--;}
   f.Parts.Clear();f.Leased=false;spareFlights.Push(f);
  }
  static void Complete(Flight f){
   if(!f.Active)return;
   var callback=f.Arrival;f.Arrival=null;f.Active=false;
   try{Recycle(f);}catch(Exception e){if(errors++<6)N.Log("Vacuum recycle: "+e.Message);}
   Arrived++;
   // Clear/recycle before notifying: reentrant Reset cannot deliver it twice.
   if(callback!=null)try{callback();}catch(Exception e){if(callbackErrors++<6)N.Log("Vacuum arrival callback: "+e.Message);}
  }
  static void ClearTemplates(){foreach(var t in templates.Values)t.Release();templates.Clear();}
  static int[] PartPath(IntPtr root,IntPtr part){
   var path=new List<int>();
   while(part!=root){if(part==IntPtr.Zero||path.Count>=16)throw new InvalidOperationException("Meyve modeli hiyerarşisi");path.Add(N.Int(N.Call(part,"GetSiblingIndex")));part=N.Call(part,"get_parent");}
   path.Reverse();return path.ToArray();
  }
  static IntPtr ResolvePart(IntPtr root,int[] path){
   foreach(int index in path){if(index<0||index>=N.Int(N.Call(root,"get_childCount")))throw new InvalidOperationException("Meyve şablonu hiyerarşisi değişti");root=N.Call(root,"GetChild",A.I(index));}return root;
  }
  static Template ModelTemplate(IntPtr item,IntPtr source){
   string key=N.ReadText(N.Call(item,"get_FoodId"));
   if(string.IsNullOrEmpty(key))key="prefab:"+N.Int(N.Call(item,"get_PrefabIndex"));
   Template existing;
   if(templates.TryGetValue(key,out existing)){
    // Parallel starts of the same model share one validation per frame.
    if(existing.ValidatedFrame==poseFrame)return existing;
    bool valid=true;foreach(var p in existing.Parts)if(!Alive(p.Mesh)){valid=false;break;}
    if(valid){existing.ValidatedFrame=poseFrame;return existing;}existing.Release();templates.Remove(key);
   }
   var model=new Template();
   try{
    var filters=N.Invoke(N.Exact(U.Core("GameObject"),"GetComponentsInternal","System.Type","System.Boolean","System.Boolean","System.Boolean","System.Boolean","System.Object"),U.GameObject(item),A.Ref(N.TypeObject(U.Core("MeshFilter"))),A.B(false),A.B(true),A.B(false),A.B(false),A.Ref(IntPtr.Zero));
    int n=filters==IntPtr.Zero?0:(int)Math.Min(128,Marshal.ReadInt64(filters,24));
    for(int i=0;i<n&&model.Parts.Count<MaxParts;i++){
     var filter=Marshal.ReadIntPtr(filters,32+i*IntPtr.Size);if(!Alive(filter))continue;
     var renderer=Component(U.GameObject(filter),U.Core("MeshRenderer"));if(!Alive(renderer))continue;
     var mesh=N.Call(filter,"get_sharedMesh");if(!Alive(mesh))continue;
     var p=new SharedPart{Mesh=mesh,Path=PartPath(source,U.Transform(filter))};model.Parts.Add(p);
     p.MeshHandle=N.Keep(mesh);p.Materials=N.Call(renderer,"get_sharedMaterials");
     if(p.Materials!=IntPtr.Zero)p.MaterialHandle=N.Keep(p.Materials);
    }
    if(model.Parts.Count==0){model.Release();return null;}
    if(templates.Count>=MaxTemplates)ClearTemplates();model.ValidatedFrame=poseFrame;templates.Add(key,model);return model;
   }catch{model.Release();throw;}
  }
  public static bool TryStart(IntPtr item){return TryStart(item,null);}
  public static void Prewarm(){
   if(pool.Count>=MaxFlights)return;var rented=new List<Flight>();
   for(int i=pool.Count;i<MaxFlights;i++){var f=Aquire();if(f==null)break;rented.Add(f);for(int p=0;p<MaxParts;p++)if(TakePart(f)==null)break;}
   foreach(var f in rented)Recycle(f);
  }
  public static bool TryStart(IntPtr item,Action arrived){
   if(resetting||!Alive(item)||!FramePose())return false;
   return TryStartCore(item,poseMouth,poseTime,arrived,false);
  }
  public static bool TryStartTo(IntPtr item,V3 target,Action arrival){
   if(resetting||!Alive(item))return false;
   FramePose();return TryStartCore(item,target,U.Time,arrival,true);
  }
  static bool TryStartCore(IntPtr item,V3 target,float now,Action arrived,bool helper){
   var f=Aquire();if(f==null)return false;
   try{
    var source=U.Transform(item);var model=ModelTemplate(item,source);if(model==null){Recycle(f);return false;}
    if(model.Parts.Count>spareParts.Count+MaxPooledParts-partCount){Recycle(f);return false;}
    f.Start=F.Position(source);
    F.Position(f.Transform,f.Start);F.Scale(f.Transform,new V3(1,1,1));
    foreach(var shared in model.Parts){
     var st=ResolvePart(source,shared.Path);var p=TakePart(f);if(p==null){Recycle(f);return false;}
     if(!object.ReferenceEquals(p.Shared,shared)){
      F.Mesh(p.Filter,shared.Mesh);F.Materials(p.Renderer,shared.Materials);p.Shared=shared;
     }
     F.LocalPosition(p.Transform,F.Position(st)-f.Start);
     F.LocalRotation(p.Transform,F.GetRotation(st));
     F.Scale(p.Transform,F.LossyScale(st));F.Active(p.Root,true);
    }
    var delta=target-f.Start;float length=delta.Length,horizontal=(float)Math.Sqrt(delta.X*delta.X+delta.Z*delta.Z);
    f.Curve=(int)(Started&1);uint seed=unchecked((uint)N.Int(N.Call(item,"get_InstanceId"))*2654435761u+(uint)Started*2246822519u);
    float bend=(.16f+(seed%101)/100f*.24f)*Math.Min(2f,Math.Max(.4f,length*.1f));
    var side=horizontal>.001f?new V3(-delta.Z/horizontal,0,delta.X/horizontal):new V3(1,0,0);
    f.Side=side*(f.Curve==0?bend:-bend);f.Rise=Math.Min(.6f,length*.10f);
    f.Target=target;f.HelperTarget=helper;f.At=now;f.Seconds=helper?Math.Min(.12f,AntProgression.IntakeSeconds(0,length)):AntProgression.IntakeSeconds(AntGame.Level,length);F.Active(f.Root,true);
    // Accept the callback only after every fallible startup operation succeeded.
    f.Arrival=arrived;f.Active=true;Started++;return true;
   }catch(Exception e){Recycle(f);if(errors++<6)N.Log("Vacuum model: "+e.Message);return false;}
  }
  static void Gulp(float now){
   if(now<nextSound)return;nextSound=now+.06f;
   try{
    if(!Alive(sounds))sounds=U.Find(N.Class("Assembly-CSharp.dll","SfANT.Gameplay.Audio","AntSounds"));
    if(!Alive(sounds))return;
    var src=N.RefField(sounds,"oneShotSource");
    if(!Alive(src))return;
    float volume=Math.Max(0,Math.Min(1,N.Float(N.Call(sounds,"CurrentVolume"))))*Volume/100f;
    if(volume<=0)return;
    var bite=N.RefField(sounds,"biteClip");var gulp=N.RefField(sounds,"vacuumCatchClip");
    if(Alive(bite))N.Call(src,"PlayOneShot",A.Ref(bite),A.F(.55f*volume));
    if(Alive(gulp))N.Call(src,"PlayOneShot",A.Ref(gulp),A.F(.77f*volume));
   }catch(Exception e){if(errors++<6)N.Log("Vacuum gulp sound: "+e.Message);}
  }
  public static void Tick(){
   bool playerReady=FramePose();float now=playerReady?poseTime:U.Time;bool arrived=false;
   int count=pool.Count;for(int i=0;i<count;i++){var f=pool[i];if(!f.Active)continue;
    if(!playerReady&&!f.HelperTarget){Complete(f);continue;}
    if(!Alive(f.Root)){Complete(f);continue;}
    float t=Math.Max(0,Math.Min(1,(now-f.At)/f.Seconds));float travel=t*t*(3-2*t);float scale=Math.Max(.025f,(float)Math.Pow(1-t,.72));
    // Two deterministic, opposite-side Bezier arches; no native Random state.
    var end=f.HelperTarget?f.Target:poseMouth;var delta=end-f.Start;float u=1-travel;
    var first=f.Start+delta*(f.Curve==0?.24f:.34f)+f.Side+new V3(0,f.Rise,0);
    var second=f.Start+delta*(f.Curve==0?.72f:.66f)+f.Side*(f.Curve==0?.45f:1.1f)+new V3(0,f.Rise*(f.Curve==0?.6f:.85f),0);
    V3 pos=f.Start*(u*u*u)+first*(3*u*u*travel)+second*(3*u*travel*travel)+end*(travel*travel*travel);
    F.Position(f.Transform,pos);F.Scale(f.Transform,new V3(scale,scale,scale));
    if(t>=1){if(!f.HelperTarget)arrived=true;Complete(f);}
   }
   if(arrived)Gulp(now);
  }
  public static void Reset(){
   if(resetting)return;resetting=true;
   try{for(int i=0;i<pool.Count;i++){var f=pool[i];if(f.Active)Complete(f);else Recycle(f);}}
   finally{resetting=false;}
  }
 }
}

