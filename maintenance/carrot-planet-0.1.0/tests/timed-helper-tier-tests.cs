using System;
using System.Collections;
using System.Collections.Generic;
using System.Reflection;
using System.Runtime.InteropServices;
using TikMnG.Carrot;

// Real helper/portrait sources, synthetic native transport. No Steam input,
// native process, UI, LIVE connection or save is opened by this harness.
internal static class TimedHelperTierRegression {
 static int checks;
 static readonly Type Helpers=typeof(TimedHelpers);
 static readonly List<Delegate> delegates=new List<Delegate>();
 static void Check(bool ok,string name){checks++;if(!ok)throw new Exception(name);}
 static void Near(float actual,float expected,string name){Check(Math.Abs(actual-expected)<.001f,name+": "+actual);}
 static FieldInfo Field(string name){return Helpers.GetField(name,BindingFlags.Static|BindingFlags.NonPublic);}
 static IList Entries {get{return (IList)Field("entries").GetValue(null);}}
 static object Entry {get{return Entries[Entries.Count-1];}}
 static object Get(object entry,string field){return entry.GetType().GetField(field).GetValue(entry);}
 static void Set(object entry,string field,object value){entry.GetType().GetField(field).SetValue(entry,value);}
 static void Bind(string field,string method){
  var f=Field(field);var d=Delegate.CreateDelegate(f.FieldType,typeof(Fake).GetMethod(method));delegates.Add(d);f.SetValue(null,d);
 }
 static void InvokeBot(IntPtr bot){Helpers.GetMethod("OnBot",BindingFlags.Static|BindingFlags.NonPublic).Invoke(null,new object[]{Fake.Auto,Fake.WorldField,bot,2f,7,.25f,IntPtr.Zero});}
 static void Tick(){foreach(var e in Entries){Set(e,"NextArea",0L);Set(e,"NextZone",0L);}NativeHelpers.TickLifetimes(Fake.World);}
 static NativeHelpers.Result Spawn(int tier,int seconds,string avatar,string sender){
  return NativeHelpers.SpawnTimed(Fake.World,Fake.Player,Fake.Position,seconds,avatar,sender,tier);
 }
 static IntPtr Bot(object e){return Fake.BotFor((int)Get(e,"DockId"));}
 static void Empty(){NativeHelpers.CleanupTimed(Fake.World);Check(Entries.Count==0&&Fake.Bots.Count==0,"native leases cleaned");}
 static void Rules(){
  Near(TimedHelpers.ModelScale(false),1.5f,"legacy normal scale");Near(TimedHelpers.ModelScale(true),4f,"legacy big scale");
  Near(TimedHelpers.ModelScale(NativeHelpers.GiantTier),10f,"giant scale");
  Near(TimedHelpers.ModelScale(2)/TimedHelpers.ModelScale(1),2.5f,"giant exactly 2.5x big model");
  Near(TimedHelpers.AreaRadius(10)/TimedHelpers.AreaRadius(4),2.5f,"real radius grows with model");
  Near(TimedHelpers.AreaRadius(1.5f),3f,"normal radius unchanged");Near(TimedHelpers.AreaRadius(4),8f,"big radius unchanged");
  Check(TimedHelpers.AreaLimit(0)==64&&TimedHelpers.AreaLimit(1)==256&&TimedHelpers.AreaLimit(2)==1600,"bounded proportional harvest budgets");
  foreach(int seconds in new[]{-1,0,3601,int.MaxValue})Check(Spawn(2,seconds,"","").Status==NativeHelpers.SpawnStatus.Blocked,"TTL rejected "+seconds);
  foreach(int tier in new[]{int.MinValue,-1,3,int.MaxValue})Check(Spawn(tier,60,"","").Status==NativeHelpers.SpawnStatus.Blocked,"invalid tier rejected "+tier);
  Check(Spawn(2,60,"../bad","").Status==NativeHelpers.SpawnStatus.Blocked,"portrait path rejected");
  Check(Spawn(2,60,"",new string('x',201)).Status==NativeHelpers.SpawnStatus.Blocked,"sender bounded");
  Check(Entries.Count==0,"validation cannot create a native owner");
 }
 static void Tiers(){
  foreach(int tier in new[]{0,1,2}){
   int seconds=tier==2?3600:1;
   var result=Spawn(tier,seconds,new string('A',64),"Sender "+tier);
   Check(result.Success&&result.NativeBots==1&&result.NativeBotsTotal==1,"one actual bot for tier "+tier);
   var e=Entry;Check((int)Get(e,"SizeTier")==tier&&Fake.Docks.Count==1,"one invisible dock "+tier);
   Check(Fake.Get<byte>((IntPtr)Get(e,"Dock"),"Kind")==0,"no physical collector kind "+tier);
   Check((int)Get(e,"Seconds")==seconds&&(long)Get(e,"Until")>0,"configured TTL starts after confirmation "+tier);
   long remaining=(long)Get(e,"Until")-((System.Diagnostics.Stopwatch)Field("clock").GetValue(null)).ElapsedMilliseconds;
   Check(remaining>=(long)seconds*1000-500&&remaining<=(long)seconds*1000,"lease uses configured seconds "+tier);
   var s=NativeHelpers.ActiveSnapshots;Check(s.Length==1&&s[0].Avatar==new string('a',64)&&s[0].Sender=="Sender "+tier,"canonical portrait identity "+tier);
   Near(s[0].Scale,TimedHelpers.ModelScale(tier),"snapshot scale "+tier);
   Near(Fake.Get<float[]>(Fake.Transform(Bot(e)),"localScale")[1],2*TimedHelpers.ModelScale(tier),"native original model proportions "+tier);
   Tick();Near(Fake.Get<float[]>(Fake.Transform(Bot(e)),"localScale")[1],2*TimedHelpers.ModelScale(tier),"scale never compounds "+tier);
   Near(Fake.LastRadius,TimedHelpers.AreaRadius(TimedHelpers.ModelScale(tier)),"actual native radius for tier "+tier);
   InvokeBot(Bot(e));Check(Fake.LastBin==int.MaxValue,"unlimited bin retained for tier "+tier);
   s[0].Position[0]=123;s[0].Sender="changed";
   var anchors=NativeHelpers.GetActive();Check(anchors[0].Sender=="Sender "+tier&&anchors[0].Position[0]!=123,"detached identity/position "+tier);
   Empty();
  }
  Check(NativeHelpers.SpawnTimed(Fake.World,Fake.Player,Fake.Position,60,"","").Success,"default bool overload retained");Near(NativeHelpers.ActiveSnapshots[0].Scale,1.5f,"default overload normal");Empty();
  Check(NativeHelpers.SpawnTimed(Fake.World,Fake.Player,Fake.Position,60,"","",true).Success,"bool big overload retained");Near(NativeHelpers.ActiveSnapshots[0].Scale,4f,"bool big maps to tier one");Empty();
 }
 static void Retry(){
  Fake.DelaySync=true;var r=Spawn(2,60,"","gift");Check(!r.Success&&r.Status==NativeHelpers.SpawnStatus.Pending,"unconfirmed bot stays pending");
  var entry=Entry;Check(!(bool)Get(entry,"Started"),"TTL does not run before native bot exists");int owners=Fake.CreatedDocks;
  Check(Spawn(1,60,"","gift").Status==NativeHelpers.SpawnStatus.Pending&&Fake.CreatedDocks==owners,"other tier cannot replace pending gift");
  Check(Spawn(2,61,"","gift").Status==NativeHelpers.SpawnStatus.Pending&&Fake.CreatedDocks==owners,"other TTL cannot replace pending gift");
  Fake.DelaySync=false;r=Spawn(2,60,"","gift");Check(r.Success&&ReferenceEquals(entry,Entry)&&Fake.CreatedDocks==owners&&Fake.Bots.Count==1,"retry confirms same native bot without duplicate");
  Empty();
 }
 static void HarvestTravelAndExpiry(){
  Check(Spawn(2,3600,"","dev").Success,"giant long lease");var e=Entry;var bot=Bot(e);
  Fake.Carrots.Clear();Fake.Carrots[17]=new[]{17f,140f,0f};Fake.Carrots[21]=new[]{21f,140f,0f};
  Tick();Near(Fake.LastRadius,20f,"giant native QueryRadius 20m");
  Check(!Fake.Carrots.ContainsKey(17)&&Fake.Carrots.ContainsKey(21),"real native harvest inside widened area only");
  Check(Fake.Get<List<int>>((IntPtr)Get(e,"Dock"),"Zone").Contains(0),"initial grown area selected");
  // All nearby sectors run out, then a remote grown patch becomes the native
  // route. Refresh reads the bot's CURRENT direction, not the spawn point.
  Fake.GrownAt(0,0);Fake.GrownAt(9,5);Fake.Centers[9]=new[]{120f,0f,0f};
  Tick();var zone=Fake.Get<List<int>>((IntPtr)Get(e,"Dock"),"Zone");Check(zone.Count==1&&zone[0]==9,"remote grown area replaces exhausted local zone");
  Fake.GrownAt(9,0);Tick();Check(zone.Count==0,"empty planet waits without fabricating work");
  Fake.GrownAt(7,2);Tick();Check(zone.Count==1&&zone[0]==7,"newly grown area discovered throughout lease");
  Fake.GrownAt(8,2);Fake.Centers[7]=new[]{0f,140f,0f};Fake.Centers[8]=new[]{140f,0f,0f};
  Fake.Set(bot,"Dir",new[]{1f,0f,0f});Tick();Check(zone[0]==8,"route follows current native bot position");
  int calls=Fake.BotTicks;InvokeBot(bot);Check(Fake.BotTicks==calls+1,"leased bot delegates native travel/harvest once");Near(Fake.LastSpeed,6f,"native speed remains 3x");Check(Fake.LastBin==int.MaxValue,"giant unlimited native bin");
  var ordinary=Fake.MakeBot(12345);InvokeBot(ordinary);Near(Fake.LastSpeed,2f,"ordinary bot speed unchanged");Check(Fake.LastBin==7,"ordinary bot bin unchanged");Fake.Bots.Remove(ordinary);
  Set(e,"Until",0L);calls=Fake.BotTicks;InvokeBot(bot);Check(Fake.BotTicks==calls,"expired bot cannot harvest before cleanup");
  int harvests=Fake.HarvestCalls;Tick();Check(Entries.Count==0&&Fake.Bots.Count==0&&Fake.HarvestCalls==harvests,"TTL removes only owned bot before extra harvest");
  Fake.GrownAt(7,0);Fake.GrownAt(8,0);Fake.GrownAt(0,10);
 }
 static void CapacityAndCleanup(){
  for(int i=0;i<10;i++)Check(Spawn(i%3,60,"","gift "+i).Success,"each gift has one bot "+i);
  Check(Fake.Bots.Count==10&&NativeHelpers.ActiveSnapshots.Length==10,"ten distinct native bots/snapshots");
  Check(Spawn(2,60,"","overflow").Status==NativeHelpers.SpawnStatus.Capacity&&Fake.Bots.Count==10,"capacity preserves queued gift without extra bot");
  var ordinary=Fake.MakeBot(12345);NativeHelpers.CleanupBeforeQuit(Fake.World);
  Check(Fake.Bots.Count==1&&Fake.Bots[0]==ordinary&&Entries.Count==0&&NativeHelpers.ActiveSnapshots.Length==0,"quit cleans leases only");Fake.Bots.Clear();
  Check(Fake.Kept==0,"native roots released at cleanup");
 }
 static void Portrait(){
  HelperPortraits.Build(Fake.Allocate("ui"));
  foreach(float scale in new[]{1.5f,4f,10f}){
   var p=Fake.Bytes(new[]{0f,140f,0f});
   HelperPortraits.Tick(new[]{new HelperPortraits.Anchor{Id=1,Position=p,Scale=scale,Sender="<sender>",Avatar=""}},true,1280,720);
   Near(Fake.Projected[1],140f+1.32f*scale+.12f,"crown anchor clears native ears "+scale);
   Near(BitConverter.ToSingle(p,4),140f,"UI leaves native position untouched "+scale);
   Check(Fake.UiRects.Exists(r=>r[2]==38&&r[3]==38&&r[1]+r[3]<336),"compact portrait stays above name and native crown "+scale);
   Check(Fake.PortraitTexts.Contains("‹sender›")&&Fake.PortraitTexts.Contains("S"),"readable name and a distinct no-avatar initial "+scale);
  }
  Check(NoticeIdentity.DisplayName("  \n  ","viewer")=="@viewer","blank sender uses verified handle");
  var longName=new string('a',16)+"😀"+"BC";
  Check(HelperPortraits.ShortText(longName,18)==new string('a',16)+"😀…","name truncation preserves a surrogate pair");
 }
 public static int Main(){
  try{
   Fake.Initialize();Field("installed").SetValue(null,true);Field("worldType").SetValue(null,NativeRuntime.Class("CarrotPlanet.dll","CarrotPlanet.Net","NetWorld"));Field("planetType").SetValue(null,NativeRuntime.Class("CarrotPlanet.dll","CarrotPlanet","Planet"));Field("dockType").SetValue(null,NativeRuntime.Class("CarrotPlanet.dll","","Dock"));
   Bind("objectNew","NewObject");Bind("oldBot","NativeBot");
   Rules();Tiers();Retry();HarvestTravelAndExpiry();CapacityAndCleanup();Portrait();
   Console.WriteLine("Timed helper tiers: {0} checks passed (offline transport; native AI/ABI, profile rendering and LIVE unverified).",checks);return 0;
  }catch(Exception e){Console.Error.WriteLine(e);return 1;}finally{Fake.Dispose();}
 }
}

internal static class Fake {
 internal static readonly IntPtr World=(IntPtr)1,Player=(IntPtr)2,Auto=(IntPtr)3,WorldField=(IntPtr)4;
 internal static readonly byte[] Position=Bytes(new[]{0f,140f,0f});
 internal static readonly Dictionary<IntPtr,Dictionary<string,object>> Objects=new Dictionary<IntPtr,Dictionary<string,object>>();
 internal static readonly Dictionary<IntPtr,string> Types=new Dictionary<IntPtr,string>();
 internal static readonly Dictionary<string,IntPtr> Classes=new Dictionary<string,IntPtr>();
 internal static readonly Dictionary<IntPtr,object> Boxes=new Dictionary<IntPtr,object>();
 internal static readonly List<IntPtr> Bots=new List<IntPtr>();internal static readonly Dictionary<int,IntPtr> Docks=new Dictionary<int,IntPtr>();
 internal static readonly Dictionary<int,float[]> Carrots=new Dictionary<int,float[]>();
 internal static readonly List<float[]> UiRects=new List<float[]>();
 internal static readonly List<string> PortraitTexts=new List<string>();
 internal static readonly float[][] Centers=new float[10][];
 static int next=100,botId;internal static int CreatedDocks,Kept,BotTicks,LastBin,HarvestCalls;
 internal static float LastSpeed,LastRadius;internal static float[] Projected;internal static string LastText;
 internal static bool DelaySync;static IntPtr grown,docks,dockList,bots,bank,patch,view;
 internal static IntPtr Allocate(string type){var p=(IntPtr)next++;Objects[p]=new Dictionary<string,object>();Types[p]=type;return p;}
 internal static T Get<T>(IntPtr p,string f){return (T)Objects[p][f];}
 internal static void Set(IntPtr p,string f,object value){Objects[p][f]=value;}
 internal static byte[] Bytes(float[] v){var b=new byte[v.Length*4];Buffer.BlockCopy(v,0,b,0,b.Length);return b;}
 internal static float[] Vector(byte[] v){var x=new float[v.Length/4];Buffer.BlockCopy(v,0,x,0,v.Length);return x;}
 internal static IntPtr Box(object v){var p=(IntPtr)next++;Boxes[p]=v;return p;}
 internal static void GrownAt(int i,int n){Marshal.WriteInt32(grown,32+i*4,n);}
 internal static void Initialize(){
  foreach(var p in new[]{World,Player,Auto,WorldField})Objects[p]=new Dictionary<string,object>();
  docks=Allocate("dictionary");Set(docks,"items",Docks);dockList=Allocate("list");Set(dockList,"items",new List<IntPtr>());bots=Allocate("list");Set(bots,"items",Bots);
  bank=Allocate("bank");patch=Allocate("query");Set(patch,"items",new List<int>());view=Allocate("view");Classes["view"]=view;
  Set(Auto,"_docks",docks);Set(Auto,"_dockList",dockList);Set(Auto,"_bots",bots);Set(World,"_bank",bank);Set(WorldField,"_patch",patch);
  grown=Marshal.AllocHGlobal(32+40);Marshal.WriteInt64(grown,24,10);for(int i=0;i<10;i++){GrownAt(i,i==0?10:0);Centers[i]=new[]{i*10f,140f,0f};}Set(WorldField,"_grown",grown);
 }
 public static IntPtr NewObject(IntPtr type){
  var p=Allocate(Types[type]);if(Types[type]=="Dock"){CreatedDocks++;Set(p,"Zone",new List<int>());var z=Allocate("query");Set(z,"items",Get<List<int>>(p,"Zone"));Set(p,"zonePtr",z);}else Set(p,"items",new List<int>());return p;
 }
 internal static IntPtr MakeBot(int dock){var p=Allocate("bot");Set(p,"Dock",dock);Set(p,"Id",++botId);Set(p,"Load",0);Set(p,"Dir",new[]{0f,1f,0f});var t=Allocate("transform");Set(t,"localScale",new[]{1f,2f,3f});Set(t,"position",new[]{0f,140f,0f});Set(p,"transform",t);Bots.Add(p);return p;}
 internal static IntPtr BotFor(int dock){return Bots.Find(p=>Get<int>(p,"Dock")==dock);}
 internal static IntPtr Transform(IntPtr bot){return Get<IntPtr>(bot,"transform");}
 public static void NativeBot(IntPtr self,IntPtr field,IntPtr bot,float speed,int bin,float dt,IntPtr method){BotTicks++;LastSpeed=speed;LastBin=bin;}
 static void Sync(){
  Bots.RemoveAll(p=>Get<int>(p,"Dock")<0&&!Docks.ContainsKey(Get<int>(p,"Dock")));
  if(!DelaySync)foreach(var pair in Docks)if(BotFor(pair.Key)==IntPtr.Zero)MakeBot(pair.Key);
 }
 internal static object Value(NativeRuntime.Arg[] a,int i){return a[i].Value;}
 internal static IntPtr Call(IntPtr p,string name,NativeRuntime.Arg[] a){
  switch(name){
   case ".ctor":case "AddUi":case "set_pickingMode":case "BringToFront":case "set_overflow":case "set_textOverflow":case "set_scaleMode":case "set_borderTopLeftRadius":case "set_borderTopRightRadius":case "set_borderBottomLeftRadius":case "set_borderBottomRightRadius":case "set_image":return IntPtr.Zero;
   case "get_IsHost":return Box(true);
   case "get_Automation":return Auto;
   case "get_SectorCount":return Box(10);
   case "SectorCenter":return Box(Centers[(int)Value(a,0)]);
   case "get_Value":return Box(0d);
   case "SyncBots":Sync();return IntPtr.Zero;
   case "Count":return Box(Bots.FindAll(b=>Get<int>(b,"Dock")== (int)Value(a,0)).Count);
   case "ContainsKey":return Box(Docks.ContainsKey((int)Value(a,0)));
   case "Contains":return Box(Get<List<IntPtr>>(p,"items").Contains((IntPtr)Value(a,0)));
   case "Remove":if(p==docks)Docks.Remove((int)Value(a,0));else Get<List<IntPtr>>(p,"items").Remove((IntPtr)Value(a,0));return IntPtr.Zero;
   case "Add":if(p==docks)Docks.Add((int)Value(a,0),(IntPtr)Value(a,1));else if(Types[p]=="query")Get<List<int>>(p,"items").Add((int)Value(a,0));else if(Types[p]=="list")Get<List<IntPtr>>(p,"items").Add((IntPtr)Value(a,0));return IntPtr.Zero;
   case "Clear":Get<List<int>>(p,"items").Clear();return IntPtr.Zero;
   case "get_Count":return Box(Types[p]=="query"?Get<List<int>>(p,"items").Count:Get<List<IntPtr>>(p,"items").Count);
   case "get_Item":return Types[p]=="query"?Box(Get<List<int>>(p,"items")[(int)Value(a,0)]):Get<List<IntPtr>>(p,"items")[(int)Value(a,0)];
   case "Bot":return Transform(Bots.Find(b=>Get<int>(b,"Id")== (int)Value(a,0)));
   case "get_localScale":return Box(Get<float[]>(p,"localScale"));
   case "set_localScale":Set(p,"localScale",Vector((byte[])Value(a,0)));return IntPtr.Zero;
   case "get_position":return Box(Get<float[]>(p,"position"));
   case "QueryRadius":
    LastRadius=(float)Value(a,1);if(!(bool)Value(a,3)||(bool)Value(a,4)||(bool)Value(a,5))throw new Exception("unsafe radius flags");
    var center=Vector((byte[])Value(a,0));var hits=Get<List<int>>((IntPtr)Value(a,2),"items");
    foreach(var c in Carrots){float d=0;for(int k=0;k<3;k++){float v=c.Value[k]-center[k];d+=v*v;}if(d<=LastRadius*LastRadius)hits.Add(c.Key);}return IntPtr.Zero;
   case "ServerHarvest":HarvestCalls++;Carrots.Remove((int)Value(a,0));return IntPtr.Zero;
   case "get_style":return p;
   case "set_text":LastText=(string)Value(a,0);PortraitTexts.Add(LastText);return IntPtr.Zero;
   case "WorldToScreenPoint":Projected=Vector((byte[])Value(a,0));return Box(new[]{640f,360f,1f});
  }
  throw new Exception("Unexpected native call "+name);
 }
 internal static void Dispose(){if(grown!=IntPtr.Zero)Marshal.FreeHGlobal(grown);}
}
namespace Doorstop {public static class Entrypoint {public static void Hook(IntPtr p,Delegate d,out IntPtr old){throw new Exception("Native hooks are forbidden in offline tests.");}}}
namespace TikMnG.Carrot {
 public static class NativeEconomy {public static bool Installed=true;public static long TotalSold;}
 public static class NativeImages {public static IntPtr Load(string path,IntPtr prior){throw new Exception("No portrait file is loaded offline.");}}
 public static class NativeUi {
  public static IntPtr Box(IntPtr root,float x,float y,float w,float h,float opacity){return Fake.Allocate("ui");}
  public static IntPtr Label(IntPtr root,string text,float x,float y,float w,float h,int size){return Fake.Allocate("ui");}
  public static void Rect(IntPtr p,float x,float y,float w,float h){Fake.UiRects.Add(new[]{x,y,w,h});}
  public static void Display(IntPtr p,bool visible){}
  public static void Fill(IntPtr p,float r,float g,float b,float a){}
  public static void Ink(IntPtr p,float r,float g,float b){}
 }
 public static class NativeRuntime {
  public sealed class Arg {
   public object Value;public static Arg I(int v){return new Arg{Value=v};}public static Arg F(float v){return new Arg{Value=v};}public static Arg D(double v){return new Arg{Value=v};}public static Arg B(bool v){return new Arg{Value=v};}public static Arg Bytes(byte[] v){return new Arg{Value=v};}public static Arg Ref(IntPtr v){return new Arg{Value=v};}public static Arg String(string v){return new Arg{Value=v};}
  }
  public static IntPtr Class(string assembly,string ns,string name){IntPtr p;if(!Fake.Classes.TryGetValue(name,out p)){p=Fake.Allocate(name);Fake.Classes[name]=p;}return p;}
  public static IntPtr TypeOf(IntPtr p){return Class("","",Fake.Types[p]);}
  public static IntPtr New(IntPtr type){return Fake.NewObject(type);}
  public static IntPtr Method(IntPtr type,string name,int count){return type;}
  public static IntPtr MethodPointer(IntPtr type,string name,int count){return type;}
  public static IntPtr GetModuleHandle(string name){throw new Exception("Native modules forbidden offline.");}
  public static IntPtr Call(IntPtr p,string name,params Arg[] a){return Fake.Call(p,name,a);}
  public static IntPtr Static(IntPtr p,string name,params Arg[] a){
   string type=Fake.Types[p];
   if(name=="get_Instance")return type=="NetWorld"?Fake.World:type=="CarrotField"?Fake.WorldField:Fake.Classes["view"];
   if(name=="get_main")return Class("","","camera");if(name=="get_width")return Fake.Box(1280);if(name=="get_height")return Fake.Box(720);
   if(name=="SurfaceUnder")return Fake.Box(Fake.Vector((byte[])a[0].Value));
   if(name=="Surface"){var v=Fake.Vector((byte[])a[0].Value);for(int k=0;k<3;k++)v[k]*=140;return Fake.Box(v);}
   throw new Exception("Unexpected static "+type+"."+name);
  }
  public static IntPtr RefField(IntPtr p,string name){if(name=="Zone")return Fake.Get<IntPtr>(p,"zonePtr");return Fake.Get<IntPtr>(p,name);}
  public static byte[] ReadField(IntPtr p,string name,int size){var v=Fake.Objects[p][name];return v is float[]?Fake.Bytes((float[])v):v is int?BitConverter.GetBytes((int)v):BitConverter.GetBytes((double)v);}
  public static void SetField(IntPtr p,string name,byte[] bytes){object v=bytes.Length==12?(object)Fake.Vector(bytes):bytes.Length==8?(object)BitConverter.ToDouble(bytes,0):bytes.Length==1?(object)bytes[0]:BitConverter.ToInt32(bytes,0);Fake.Set(p,name,v);}
  public static UIntPtr Keep(IntPtr p){Fake.Kept++;return new UIntPtr(0x100000001UL);}
  public static void Release(UIntPtr h){if(h.ToUInt64()!=0x100000001UL)throw new Exception("truncated native handle");Fake.Kept--;}
  public static bool Bool(IntPtr p){return (bool)Fake.Boxes[p];}public static int Int(IntPtr p){return (int)Fake.Boxes[p];}public static double Double(IntPtr p){return (double)Fake.Boxes[p];}
  public static byte[] CopyUnboxed(IntPtr p,int size){var v=Fake.Boxes[p];var b=v is float[]?Fake.Bytes((float[])v):BitConverter.GetBytes((float)v);if(b.Length!=size)throw new Exception("wrong unbox size");return b;}
  public static void Log(string message){Console.WriteLine(message);}
 }
}
