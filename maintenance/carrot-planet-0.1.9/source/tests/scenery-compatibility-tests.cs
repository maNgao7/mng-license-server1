using System;
using System.Collections.Generic;
using System.Reflection;
using TikMnG.Carrot;
class SceneryCompatTests {
 public static List<Delegate> Hooks=new List<Delegate>();static int checks;
 static void Check(bool ok,string name){checks++;if(!ok)throw new Exception(name);}
 static void Reset(){foreach(var f in typeof(NativeSceneryCompatibility).GetFields(BindingFlags.Static|BindingFlags.NonPublic)){if(f.FieldType==typeof(bool))f.SetValue(null,false);else if(f.FieldType==typeof(IntPtr))f.SetValue(null,IntPtr.Zero);}Hooks.Clear();NativeRuntime.Refs.Clear();NativeRuntime.Allocations=NativeRuntime.Keeps=NativeRuntime.Writes=0;}
 static int Main(){try{
  NativeToolProgression.Current=false;NativeSceneryCompatibility.Install();Check(Hooks.Count==0&&NativeRuntime.Writes==0,"older verified builds remain untouched");
  NativeToolProgression.Current=true;NativeRuntime.BadRva=true;bool rejected=false;try{NativeSceneryCompatibility.Install();}catch(InvalidOperationException){rejected=true;}Check(rejected&&Hooks.Count==0&&NativeRuntime.Writes==0,"unknown ABI rejected before any native detour/write");
  Reset();NativeRuntime.BadRva=false;NativeSceneryCompatibility.Install();NativeSceneryCompatibility.Install();Check(Hooks.Count==2&&NativeRuntime.Allocations==2&&NativeRuntime.Keeps==2,"two exact hooks installed once; full-width arrays retained once");
  for(int i=0;i<100;i++)foreach(var h in Hooks)h.DynamicInvoke(IntPtr.Zero);
  Check(NativeRuntime.Writes==5&&NativeRuntime.Allocations==2,"frequent native ensure queries do not allocate/rewrite per frame");
  Check(NativeRuntime.Refs["_mounds"]==NativeRuntime.Refs["_moundFwd"]&&NativeRuntime.Refs["_wild"]==NativeRuntime.Refs["_wildFwd"],"native prop arrays consistently empty");
  NativeRuntime.Refs["_mounds"]=IntPtr.Zero;NativeRuntime.Refs["_wild"]=IntPtr.Zero;foreach(var h in Hooks)h.DynamicInvoke(IntPtr.Zero);
  Check(NativeRuntime.Writes==10&&NativeRuntime.Allocations==2,"native reset reuses retained empty arrays for next world");
  Reset();NativeToolProgression.Current=false;NativeToolProgression.Newest=true;
  NativeRuntime.MoundsRva=0x56a5a0;NativeRuntime.WildRva=0x56b140;
  NativeSceneryCompatibility.Install();Check(Hooks.Count==2,"27215856 keeps its verified addresses");
  Reset();NativeToolProgression.Newest=false;NativeToolProgression.Build27230861=true;
  rejected=false;try{NativeSceneryCompatibility.Install();}catch(InvalidOperationException){rejected=true;}
  Check(rejected&&Hooks.Count==0&&NativeRuntime.Allocations==0,"27230861 rejects the preceding build's addresses before installing");
  NativeRuntime.MoundsRva=0x56b980;NativeRuntime.WildRva=0x56c520;
  NativeSceneryCompatibility.Install();Check(Hooks.Count==2,"27230861 installs both verified targets");
  Console.WriteLine("SCENERY_COMPAT checks="+checks+" failures=0; offline native seam only");return 0;
 }catch(Exception e){Console.Error.WriteLine(e);return 1;}}
}
namespace Doorstop {public static class Entrypoint {public static void Hook(IntPtr target,Delegate d,out IntPtr original){SceneryCompatTests.Hooks.Add(d);original=(IntPtr)123;}}}
namespace TikMnG.Carrot {
 public static class NativeToolProgression {public static bool Current,Newest,Build27230861;public static bool CurrentBuild(){return Current;}public static bool NewestBuild(){return Newest;}public static bool IsBuild27230861(){return Build27230861;}}
 public static class NativeRuntime {
  public static bool BadRva;public static int Allocations,Keeps,Writes,MoundsRva=0x568cc0,WildRva=0x569860;public static Dictionary<string,IntPtr> Refs=new Dictionary<string,IntPtr>();
  public static IntPtr Class(string a,string ns,string n){return n=="Scenery"?(IntPtr)1:n=="Vector3"?(IntPtr)2:(IntPtr)3;}
  public static IntPtr GetModuleHandle(string n){return (IntPtr)0x180000000L;}
  public static IntPtr MethodPointer(IntPtr type,string name,int count){return (IntPtr)(0x180000000L+(name=="EnsureMounds"?MoundsRva:WildRva)+(BadRva?1:0));}
  public static IntPtr StaticRef(IntPtr type,string name){IntPtr p;return Refs.TryGetValue(name,out p)?p:IntPtr.Zero;}
  public static void SetStaticRef(IntPtr type,string name,IntPtr value){Writes++;Refs[name]=value;}
  public static IntPtr EmptyArray(IntPtr type){Allocations++;return (IntPtr)(900+Allocations);}
  public static UIntPtr Keep(IntPtr p){Keeps++;return new UIntPtr(0x100000001UL);}
  public static void Log(string text){}
 }
}
