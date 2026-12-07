using System;
using System.Collections.Generic;
using System.Reflection;
using System.Runtime.InteropServices;
using TikMnG.Carrot;

// Offline native transport seam. Compile with real NativeFieldCleanup.cs only.
// This cannot establish actual Unity visibility, collider or prompt behavior.
internal static class NativeFieldCleanupRegression {
 internal static Delegate Hook,Original;
 internal static readonly Dictionary<string,Delegate> NpcHooks=new Dictionary<string,Delegate>();
 internal static int SyncCalls;
 static int checks;
 static readonly List<IntPtr> memory=new List<IntPtr>();
 static void Check(bool ok,string name){checks++;if(!ok)throw new Exception(name);}
 internal static void NativeSync(IntPtr self,IntPtr method){SyncCalls++;NativeRuntime.Active[(IntPtr)10]=true;}
 internal static IntPtr Array(params IntPtr[] items){
  var p=Marshal.AllocHGlobal(32+Math.Max(1,items.Length)*IntPtr.Size);memory.Add(p);
  Marshal.WriteInt64(p,24,items.Length);
  for(int i=0;i<items.Length;i++)Marshal.WriteIntPtr(p,32+i*IntPtr.Size,items[i]);
  return p;
 }
 static void Tick(){NativeRuntime.Frame++;NativeFieldCleanup.Tick();}
 public static int Main(){
  try{
   NativeRuntime.Fields["_pods"]=Array((IntPtr)10,IntPtr.Zero,(IntPtr)11);
   NativeRuntime.Fields["_shrines"]=Array((IntPtr)20,(IntPtr)40,(IntPtr)60,(IntPtr)80,IntPtr.Zero);
   NativeRuntime.Fields["_comet"]=(IntPtr)30;NativeRuntime.Fields["_cometRock"]=(IntPtr)31;
   foreach(int id in new[]{1,10,11,21,24,25,30,31,44,50,65,151})NativeRuntime.Active[(IntPtr)id]=true;
   NativeFieldCleanup.Install();NativeFieldCleanup.Install();Check(NativeRuntime.Hooks==3,"idempotent install, only Sync and dedicated NPC Update/Stream");
   Tick();Check(!NativeRuntime.Active[(IntPtr)10]&&!NativeRuntime.Active[(IntPtr)11],"pod roots hidden including children");
   Check(!NativeRuntime.Active[(IntPtr)24]&&!NativeRuntime.Active[(IntPtr)25],"ShrineLook.Use and _root resolve to separate hidden GameObjects");
   Check(NativeRuntime.Active[(IntPtr)21],"ShrineLook itself remains active");
   Check(!NativeRuntime.Active[(IntPtr)44]&&!NativeRuntime.Active[(IntPtr)65],"missing visual/use fields and null shrine entries are tolerated independently");
   Check(!NativeRuntime.Active[(IntPtr)30]&&!NativeRuntime.Active[(IntPtr)31],"comet side reward roots hidden");
   Check(NativeRuntime.Active[(IntPtr)1],"ContentView root remains active for Strike/Slam");
   Check(NativeRuntime.Active[(IntPtr)50],"native hub upgrade object remains active");
   Check(NativeRuntime.Destroyed.Count==1&&NativeRuntime.Destroyed[0]==(IntPtr)151,"actual Unity Destroy targets only separate NPC root");
   Check(!NativeRuntime.Active[(IntPtr)151],"NPC root disabled before deferred Destroy, including interactables");
   NativeRuntime.NpcView=(IntPtr)150;NativeRuntime.Active[(IntPtr)151]=true;NativeRuntime.Frame++;
   NpcHooks["Update"].DynamicInvoke((IntPtr)150,IntPtr.Zero);
   Check(NativeRuntime.Destroyed.Count==2&&!NativeRuntime.Active[(IntPtr)151],"native NPC Update deletes root before streaming bodies");
   NativeRuntime.NpcView=(IntPtr)150;NativeRuntime.Frame++;
   NpcHooks["Stream"].DynamicInvoke((IntPtr)150,IntPtr.Zero);
   Check(NativeRuntime.Destroyed.Count==3,"StreamNow route cannot respawn NPC interactables");
   NativeRuntime.NpcView=(IntPtr)150;NativeRuntime.NpcRoot=(IntPtr)1;NativeRuntime.Frame++;
   NpcHooks["Stream"].DynamicInvoke((IntPtr)150,IntPtr.Zero);
   Check(NativeRuntime.Destroyed.Count==3&&NativeRuntime.Active[(IntPtr)1],"aliased ContentView root is protected from NPC deletion");
   NativeRuntime.NpcView=IntPtr.Zero;NativeRuntime.NpcRoot=(IntPtr)151;
   Check(NativeFieldCleanup.PodsHidden==2&&NativeFieldCleanup.ShrinesHidden==2&&NativeFieldCleanup.OtherHidden==2,"observed target counts include visual roots only");
   int calls=NativeRuntime.HideCalls;Tick();Check(calls==NativeRuntime.HideCalls,"already inactive roots do not receive repeated deactivation");
   Hook.DynamicInvoke((IntPtr)2,IntPtr.Zero);Check(SyncCalls==1,"original content Sync runs once");
   Check(!NativeRuntime.Active[(IntPtr)10],"native Sync reactivation suppressed after original");
   NativeRuntime.Active[(IntPtr)10]=true;NativeFieldCleanup.Tick();Check(NativeRuntime.Active[(IntPtr)10],"same-frame duplicate Tick is bounded");
   Tick();Check(!NativeRuntime.Active[(IntPtr)10],"next Tick suppresses late side root");
   typeof(NativeFieldCleanup).GetField("dictionaryComets",BindingFlags.Static|BindingFlags.NonPublic).SetValue(null,null);
   NativeRuntime.Fields["_comets"]=(IntPtr)200;NativeRuntime.CometCount=2;
   NativeRuntime.Active[(IntPtr)30]=NativeRuntime.Active[(IntPtr)31]=NativeRuntime.Active[(IntPtr)35]=NativeRuntime.Active[(IntPtr)36]=true;
   Tick();Check(NativeFieldCleanup.OtherHidden==4,"new dictionary hides every crater and rock");
   Check(!NativeRuntime.Active[(IntPtr)30]&&!NativeRuntime.Active[(IntPtr)31]&&!NativeRuntime.Active[(IntPtr)35]&&!NativeRuntime.Active[(IntPtr)36],"dictionary CopyTo uses actual object references");
   Check(NativeRuntime.CopyCalls==1,"one bounded collection copy");
   NativeRuntime.CometCount=257;Tick();Check(NativeFieldCleanup.Status.Contains("collection length")&&NativeRuntime.CopyCalls==1,"oversized dictionary rejected before CopyTo");NativeRuntime.CometCount=2;
   NativeRuntime.View=IntPtr.Zero;Tick();Check(NativeFieldCleanup.PodsHidden==0&&NativeFieldCleanup.ShrinesHidden==0,"leaving resets observations without mutating a world");Check(NativeRuntime.ReleaseCalls==1,"leaving releases the one cached reference array");
   NativeRuntime.View=(IntPtr)2;NativeRuntime.Fields["_pods"]=Array((IntPtr)1);Tick();
   Check(NativeRuntime.Active[(IntPtr)1],"malformed side array cannot disable content root");
   Check(NativeFieldCleanup.Status.Contains("cannot be hidden"),"malformed root reported");
   NativeRuntime.Fields["_pods"]=Array();Marshal.WriteInt64(NativeRuntime.Fields["_pods"],24,257);Tick();
   Check(NativeFieldCleanup.Status.Contains("array length"),"unexpected array rejected before reading elements");
   Check(NativeRuntime.Active[(IntPtr)50],"hub still active after rejected cleanup");
   Console.WriteLine("NativeFieldCleanup: {0} checks passed (offline seam; in-game presentation unverified).",checks);return 0;
  }catch(Exception e){Console.Error.WriteLine(e);return 1;}
  finally{foreach(var p in memory)Marshal.FreeHGlobal(p);}
 }
}
namespace Doorstop {
 public static class Entrypoint {
  public static void Hook(IntPtr target,Delegate replacement,out IntPtr original){
   NativeRuntime.Hooks++;
   if(target!=(IntPtr)102){NativeFieldCleanupRegression.NpcHooks[target==(IntPtr)103?"Update":"Stream"]=replacement;original=IntPtr.Zero;return;}
   NativeFieldCleanupRegression.Hook=replacement;
   var method=typeof(NativeFieldCleanupRegression).GetMethod("NativeSync",BindingFlags.Static|BindingFlags.NonPublic);
   NativeFieldCleanupRegression.Original=Delegate.CreateDelegate(replacement.GetType(),method);
   original=Marshal.GetFunctionPointerForDelegate(NativeFieldCleanupRegression.Original);
  }
 }
}
namespace TikMnG.Carrot {
 public static class NativeRuntime {
  public sealed class Arg {public bool Value;public IntPtr Pointer;public static Arg B(bool b){return new Arg{Value=b};}public static Arg Ref(IntPtr p){return new Arg{Pointer=p};}public static Arg I(int value){return new Arg();}}
  public static readonly Dictionary<string,IntPtr> Fields=new Dictionary<string,IntPtr>();
  public static readonly Dictionary<IntPtr,bool> Active=new Dictionary<IntPtr,bool>();
  public static int Frame,Hooks,HideCalls;
  public static int CometCount,CopyCalls,ReleaseCalls;
  public static IntPtr ReferenceArray(int count){return NativeFieldCleanupRegression.Array(new IntPtr[count]);}
  public static UIntPtr Keep(IntPtr obj){return (UIntPtr)1;}
  public static void Release(UIntPtr handle){ReleaseCalls++;}
  public static IntPtr View=(IntPtr)2;
  public static IntPtr NpcView=(IntPtr)150,NpcRoot=(IntPtr)151;
  public static readonly List<IntPtr> Destroyed=new List<IntPtr>();
  public static IntPtr Class(string assembly,string ns,string name){return name=="Time"?(IntPtr)100:name=="NpcsView"?(IntPtr)110:name=="Object"?(IntPtr)111:(IntPtr)101;}
  public static IntPtr Method(IntPtr type,string name,int count){if(type!=(IntPtr)111||name!="Destroy"||count!=1)throw new Exception("signature");return (IntPtr)112;}
  public static IntPtr MethodPointer(IntPtr type,string name,int count){if(count!=0)throw new Exception("signature");if(type==(IntPtr)101&&name=="Sync")return (IntPtr)102;if(type==(IntPtr)110&&name=="Update")return (IntPtr)103;if(type==(IntPtr)110&&name=="Stream")return (IntPtr)104;throw new Exception(name);}
  public static IntPtr Static(IntPtr type,string name,params Arg[] args){if(name=="get_frameCount")return (IntPtr)Frame;if(name=="get_Instance")return type==(IntPtr)110?NpcView:View;if(type==(IntPtr)111&&name=="Destroy"){if(Active[args[0].Pointer])throw new Exception("NPC root must deactivate before deletion");Destroyed.Add(args[0].Pointer);NpcView=IntPtr.Zero;return IntPtr.Zero;}throw new Exception(name);}
  public static IntPtr RefField(IntPtr obj,string name){
   if(obj==(IntPtr)2){if(!Fields.ContainsKey(name))throw new Exception("Field unavailable: "+name);return Fields[name];}
   if(obj==(IntPtr)301&&name=="Crater")return (IntPtr)30;if(obj==(IntPtr)301&&name=="Rock")return (IntPtr)31;
   if(obj==(IntPtr)302&&name=="Crater")return (IntPtr)35;if(obj==(IntPtr)302&&name=="Rock")return (IntPtr)36;
   if(name=="Use")return obj==(IntPtr)20?(IntPtr)22:obj==(IntPtr)40?(IntPtr)42:IntPtr.Zero;
   if(name=="_root")return obj==(IntPtr)20?(IntPtr)23:obj==(IntPtr)60?(IntPtr)63:IntPtr.Zero;
   throw new Exception("Unexpected field: "+name);
  }
  public static int Int(IntPtr value){return value.ToInt32();}
  public static bool Bool(IntPtr value){return value!=IntPtr.Zero;}
  public static void Log(string text){}
  public static IntPtr Call(IntPtr obj,string name,params Arg[] args){
   if(obj==(IntPtr)200&&name=="get_Values")return (IntPtr)201;
   if(obj==(IntPtr)201&&name=="get_Count")return (IntPtr)CometCount;
   if(obj==(IntPtr)201&&name=="System.Collections.ICollection.CopyTo"){CopyCalls++;Marshal.WriteIntPtr(args[0].Pointer,32,(IntPtr)301);Marshal.WriteIntPtr(args[0].Pointer,40,(IntPtr)302);return IntPtr.Zero;}
   if(name=="get_gameObject"){
    if(obj==(IntPtr)150)return NpcRoot;
    if(obj==(IntPtr)2)return (IntPtr)1;
    if(obj==(IntPtr)20)return (IntPtr)21;
    if(obj==(IntPtr)22)return (IntPtr)24;if(obj==(IntPtr)23)return (IntPtr)25;
    if(obj==(IntPtr)42)return (IntPtr)44;if(obj==(IntPtr)63)return (IntPtr)65;
    throw new Exception("Unexpected GameObject owner: "+obj);
   }
   if(name=="get_activeSelf")return Active[obj]?(IntPtr)1:IntPtr.Zero;
   if(name=="SetActive"){if(args[0].Value)throw new Exception("unexpected activation");Active[obj]=false;HideCalls++;return IntPtr.Zero;}
   throw new Exception("Unexpected native mutation/call: "+name);
  }
 }
}
