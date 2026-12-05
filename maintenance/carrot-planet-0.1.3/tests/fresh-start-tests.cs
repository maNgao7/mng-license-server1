using System;
using System.Collections.Generic;
using System.IO;
using TikMnG.Carrot;

class FreshStartTests {
 static int checks;static string root;
 static void Check(bool ok,string message){checks++;if(!ok)throw new Exception(message);}
 static void Reject(Action action,string message){bool rejected=false;try{action();}catch{rejected=true;}Check(rejected,message);}
 static string FileIn(string path,string text){Directory.CreateDirectory(Path.GetDirectoryName(path));File.WriteAllText(path,text);return path;}
 static void Storage(){
  root=Path.Combine(root,"five-slots");Directory.CreateDirectory(root);
  foreach(string name in new[]{"outfits.json","settings.json","tikmng-actions-v1.json"})FileIn(Path.Combine(root,name),"global "+name);
  for(int i=1;i<=5;i++){
   string slot=Path.Combine(root,"slot"+i);
   foreach(string name in new[]{"planet.json","planet.json.bak","tikmng-work-v1.json","tikmng-world-selection-v3.bin","tikmng-round-progress-v1.json","snapshots/old.json"})
    FileIn(Path.Combine(slot,name),"verbatim corrupt/inflight fixture "+i+" "+name);
  }
  var before=new Dictionary<string,byte[]>();foreach(string file in Directory.GetFiles(root,"*",SearchOption.AllDirectories))before.Add(file,File.ReadAllBytes(file));
  string first=Path.Combine(root,"slot1"),archive=FreshStartStorage.Archive(root,first);
  Check(!Directory.Exists(first)&&Directory.Exists(archive),"all five used slots permit fresh start by archiving slot1");
  foreach(var pair in before){
   string file=pair.Key.StartsWith(first+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase)?archive+pair.Key.Substring(first.Length):pair.Key;
   Check(Convert.ToBase64String(File.ReadAllBytes(file))==Convert.ToBase64String(pair.Value),"verbatim backup and other four slots/global settings preserved");
  }
  Check(FreshStartStorage.Archive(root,first)==string.Empty,"absent slot stays absent");
  string later=FileIn(Path.Combine(first,"planet.json"),"second fresh world");
  string second=FreshStartStorage.Archive(root,first);
  Check(second!=archive&&File.ReadAllText(Path.Combine(second,"planet.json"))=="second fresh world","repeated new starts get unique complete backup");
  Reject(()=>FreshStartStorage.Archive(root,Path.Combine(root,"slot2")),"other slot rejected");
  Reject(()=>FreshStartStorage.Archive(root,Path.Combine(root,"..","slot1")),"escape rejected");
  FileIn(Path.Combine(root,"slot1"),"path is a file");
  Reject(()=>FreshStartStorage.Archive(root,first),"file cannot impersonate slot directory");
  Check(File.ReadAllText(first)=="path is a file","failure preserves source evidence");
  string blocked=Path.Combine(root,"blocked-root");Directory.CreateDirectory(blocked);FileIn(Path.Combine(blocked,"slot1","planet.json"),"keep me");FileIn(Path.Combine(blocked,"tikmng-start-backups"),"blocked archive");
  Reject(()=>FreshStartStorage.Archive(blocked,Path.Combine(blocked,"slot1")),"archive failure vetoes reset");
  Check(File.ReadAllText(Path.Combine(blocked,"slot1","planet.json"))=="keep me","archive failure leaves original planet intact");
 }
 static void Native(){
  root=Path.Combine(root,"native");Directory.CreateDirectory(root);NativeRuntime.Root=root;
  FileIn(Path.Combine(root,"slot1","planet.json"),"old planet");
  NativeGameStart.Open(false);
  Check(File.ReadAllText(Path.Combine(root,"slot1","planet.json"))=="old planet","continue never archives");
  Check(NativeRuntime.Hosts==1&&NativeRuntime.Forgets==1&&GameCheckpoint.Prepared==1,"continue clears native loaded cache and prepares primary slot before Host");
  NativeGameStart.Open(true);
  Check(!File.Exists(Path.Combine(root,"slot1","planet.json"))&&NativeRuntime.Hosts==2,"fresh Host sees no old native planet");
  Check(Directory.GetFiles(Path.Combine(root,"tikmng-start-backups"),"planet.json",SearchOption.AllDirectories).Length==1,"native fresh preserves old planet in backup");
  FileIn(Path.Combine(root,"slot1","planet.json"),"must survive");
  NativeRuntime.World=true;Reject(()=>NativeGameStart.Open(true),"active native world prevents archive");NativeRuntime.World=false;
  NativeRuntime.Busy=true;Reject(()=>NativeGameStart.Open(true),"pending native save prevents archive");NativeRuntime.Busy=false;
  GameCheckpoint.PendingClose=true;Reject(()=>NativeGameStart.Open(true),"unfinished close prevents archive");GameCheckpoint.PendingClose=false;
  Doorstop.Entrypoint.SaveIsolationReady=false;Reject(()=>NativeGameStart.Open(true),"unverified isolation prevents archive");Doorstop.Entrypoint.SaveIsolationReady=true;
  Check(File.ReadAllText(Path.Combine(root,"slot1","planet.json"))=="must survive"&&NativeRuntime.Hosts==2,"all vetoes preserve source and never Host");
 }
 static void Main(string[] args){root=Path.GetFullPath(args[0]);Directory.CreateDirectory(root);Storage();Native();Console.WriteLine("Fresh start storage/native routing: "+checks+" checks passed.");}
}
namespace Doorstop{public static class Entrypoint{public static bool SaveIsolationReady=true;}}
namespace TikMnG.Carrot {
 public static class GameCheckpoint{public static bool PendingClose;public static int Prepared;public static void Tick(){}public static void Prepare(int slot){if(slot!=0)throw new Exception("wrong slot");Prepared++;}}
 public static class NativeRuntime{
  public static string Root;public static bool World,Busy;public static int Hosts,Forgets;static string text;
  public class Arg{public object Value;public static Arg I(int v){return new Arg{Value=v};}}
  public static IntPtr Class(string asm,string ns,string name){return new IntPtr(name=="NetPlayer"?1:name=="NetWorld"?2:name=="SaveSystem"?3:4);}
  public static IntPtr Static(IntPtr type,string name,params Arg[] args){
   if(name=="get_Local"||name=="get_Instance")return World?new IntPtr(10):IntPtr.Zero;
   if(name=="get_Busy")return Busy?new IntPtr(1):IntPtr.Zero;
   if(name=="Forget"){Forgets++;return IntPtr.Zero;}
   if(name=="get_Root"){text=Root;return new IntPtr(30);}
   if(name=="SlotFolder"){text=Path.Combine(Root,"slot1");return new IntPtr(30);}
   if(name=="Host"){if(GameCheckpoint.Prepared!=Hosts+1)throw new Exception("Host before checkpoint");Hosts++;return IntPtr.Zero;}
   throw new Exception("Unexpected native call "+name);
  }
  public static bool Bool(IntPtr value){return value!=IntPtr.Zero;}public static string ReadText(IntPtr value){return text;}
  public static void SetStatic(IntPtr type,string name,byte[] value){}public static void Log(string text){}
 }
}
