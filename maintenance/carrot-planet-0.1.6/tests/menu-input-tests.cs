// Runs the production NativeMenu with an in-memory native UI double.
// Actual Unity input, rendering and LIVE are validated separately in game.
using System;
using System.IO;
using System.Reflection;
using System.Collections.Generic;
using System.Text.Json;
using TikMnG.Carrot;

class MenuInputTests {
 static int checks;
 static void Check(bool value,string name){checks++;if(!value)throw new Exception(name);}
 static object Invoke(string name,params object[] args){
  try{return typeof(NativeMenu).GetMethod(name,BindingFlags.NonPublic|BindingFlags.Static).Invoke(null,args);}
  catch(TargetInvocationException ex){throw ex.InnerException;}
 }
 static object Field(string name){return typeof(NativeMenu).GetField(name,BindingFlags.NonPublic|BindingFlags.Static).GetValue(null);}
 static void Set(string name,object value){typeof(NativeMenu).GetField(name,BindingFlags.NonPublic|BindingFlags.Static).SetValue(null,value);}
 static IntPtr Handle(string name){return (IntPtr)Field(name);}
 static void Value(IntPtr field,string value){NativeRuntime.Call(field,"set_value",NativeRuntime.Arg.String(value));}
 static string Read(IntPtr field){return NativeRuntime.ReadText(NativeRuntime.Call(field,"get_value"));}
 static void Reject(string method,string fragment){
  try{Invoke(method);throw new Exception("Expected validation failure");}
  catch(Exception ex){Check(ex.Message.Contains(fragment),"Validation: "+ex.Message);}
 }
 static void Main(string[] args){
  NativeUi.DataRoot=args[0];Directory.CreateDirectory(args[0]);
  string assets=Path.Combine(AppContext.BaseDirectory,"TikMnGAssets");Directory.CreateDirectory(assets);
  var gifts=new List<NativeMenu.Gift>();var rules=new List<NativeMenu.Rule>();
  for(int i=0;i<5;i++){gifts.Add(new NativeMenu.Gift{id=(i+1).ToString(),name="Gift "+i,coins=1});rules.Add(new NativeMenu.Rule{giftId=(i+1).ToString(),action="plant",amount=100});}
  File.WriteAllText(Path.Combine(assets,"gifts.json"),JsonSerializer.Serialize(gifts));
  string settings=Path.Combine(args[0],"tikmng-actions-v1.json");
  File.WriteAllText(Path.Combine(assets,"default-actions-v1.json"),JsonSerializer.Serialize(new{schema=1,rules=rules}));
  Invoke("SeedDefaults");Check(File.Exists(settings),"Native-only launch seeds packaged gift rules");
  using(var seeded=JsonDocument.Parse(File.ReadAllText(settings)))Check(seeded.RootElement.GetProperty("rules").GetArrayLength()==5,"Native seed retains every bundled rule");
  File.WriteAllText(settings,"{\"schema\":1,\"rules\":[]}");Invoke("SeedDefaults");Check(File.ReadAllText(settings)=="{\"schema\":1,\"rules\":[]}","Existing explicitly empty custom rules are not overwritten");
  File.WriteAllText(settings,JsonSerializer.Serialize(new{schema=1,rules=rules}));
  NativeMenu.Build(NativeRuntime.New(IntPtr.Zero));string initial=File.ReadAllText(settings);
  var amounts=(List<IntPtr>)Field("rowAmounts");
  Value(amounts[0],"10.000");Value(amounts[1],"");
  NativeUi.Click("Hediye Görselini İndir");
  Check(GameControl.LastAction=="download_gift_poster"&&File.ReadAllText(settings)==initial,"Poster download dispatch is independent of unsaved/incomplete rule edits");
  Invoke("Tab",true);Check((bool)Field("tests"),"Empty gift amount must not block test tab");
  Invoke("OpenActions",-1);Invoke("ChooseAction",1);
  Value(Handle("testAmount"),"1.234");NativeUi.Click("Seçilen Eylemi Dene");
  Check(GameControl.LastAction=="collect"&&GameControl.LastAmount==1234,"Test dispatch with grouped digits");
  Invoke("Tab",false);Invoke("RenderRows");
  Check(Read(amounts[0])=="10.000"&&Read(amounts[1])=="","Drafts survive tab changes");
  Invoke("OpenActions",0);Invoke("ChooseAction",1);
  Check(Read(amounts[0])=="10.000","Switch plant to collect keeps chosen amount");
  Value(Handle("username"),"");int before=GameControl.Commands;Invoke("Connect");
  Check(GameControl.Commands==before&&NativeUi.Focus==Handle("username"),"Empty username never dispatched");
  Value(Handle("username")," @AliBisakinol ");Invoke("Connect");
  Check(GameControl.LastAction=="connect"&&GameControl.LastText=="alibisakinol","Username normalized");
  Value(Handle("likeThreshold"),"");foreach(var input in (IntPtr[])Field("interactionAmounts"))Value(input,"");
  Reject("Save","2. satır");Check(File.ReadAllText(settings)==initial,"Invalid save leaves file unchanged");
  Value(amounts[1],"200");Invoke("CaptureRows");Set("rulePage",1);Invoke("RenderRows");Value(amounts[0],"");
  Invoke("Tab",true);Reject("Save","5. satır");
  Check((int)Field("rulePage")==1&&NativeUi.Focus==amounts[0],"Invalid off-page row is shown and focused");
  Check(File.ReadAllText(settings)==initial,"Off-page invalid save leaves settings unchanged");
  Value(amounts[0],"233");Invoke("Save");
  Check(Read(Handle("likeThreshold"))=="100","Disabled threshold restores its saved value");
  Check(Read(((IntPtr[])Field("interactionAmounts"))[1])=="10","Disabled follow restores its saved amount");
  using(var doc=JsonDocument.Parse(File.ReadAllText(settings))){
   Check(doc.RootElement.GetProperty("rules")[0].GetProperty("amount").GetInt32()==10000,"Grouped amount stored as integer");
   Check(doc.RootElement.GetProperty("rules")[4].GetProperty("amount").GetInt32()==233,"Off-page amount saved");
   JsonElement ignored;Check(!doc.RootElement.GetProperty("rules")[0].TryGetProperty("draftAmount",out ignored),"Draft is not persisted");
  }
  ((bool[])Field("interactionEnabled"))[0]=true;Value(Handle("likeThreshold"),"");Reject("Save","Beğeni eşiği");
  Check((bool)Field("engagement")&&NativeUi.Focus==Handle("likeThreshold"),"Enabled like error opens its editor");
  Value(Handle("likeThreshold"),"100");Value(((IntPtr[])Field("interactionAmounts"))[0],"");Reject("Save","Beğeni eylemi");
  Value(((IntPtr[])Field("interactionAmounts"))[0],"1.000");Invoke("Save");
  using(var doc=JsonDocument.Parse(File.ReadAllText(settings)))Check(doc.RootElement.GetProperty("interactions").GetProperty("like").GetProperty("amount").GetInt32()==1000,"Enabled like amount saved");
  Invoke("OpenActions",-10);int action=((int[])Field("interactionActions"))[0];Invoke("ChooseAction",action);
  Check(Read(((IntPtr[])Field("interactionAmounts"))[0])=="1.000","Reselecting an engagement action retains its amount");
  var configured=(List<NativeMenu.Rule>)Field("rules");
  configured.Add(new NativeMenu.Rule{giftId="",action="plant",amount=100});
  string savedSettings=File.ReadAllText(settings);
  Reject("Save","6. satır");Check((int)Field("editingGift")==5&&(bool)Field("picking"),"Missing gift opens the correct row picker");
  configured[5].giftId="1";Reject("Save","Aynı hediye");
  Check((int)Field("editingGift")==5&&File.ReadAllText(settings)==savedSettings,"Duplicate gift shown without overwriting settings");
  foreach(string invalid in new[]{"1.23","1..000","-1","1e3","999999999999999999"}){
   object[] values={invalid,0};Check(!(bool)Invoke("TryQuantity",values),"Reject "+invalid);
  }
  Set("rules",new List<NativeMenu.Rule>());Invoke("RenderRows");Invoke("RestoreEmptyDefaults");
  using(var restored=JsonDocument.Parse(File.ReadAllText(settings))){Check(restored.RootElement.GetProperty("rules").GetArrayLength()==5,"Explicit empty-list recovery loads and saves bundled rules");Check(restored.RootElement.GetProperty("interactions").GetProperty("like").GetProperty("amount").GetInt32()==1000,"Recovery preserves chosen engagement amount");}
  Reject("RestoreEmptyDefaults","Mevcut eylemler");
  Console.WriteLine("MENU_INPUT checks="+checks+" failures=0");
 }
}

namespace TikMnG.Carrot {
 public static class NativeRuntime {
  public static IntPtr Static(IntPtr type,string method,params Arg[] args){return IntPtr.Zero;}public static byte[] CopyUnboxed(IntPtr value,int count){return new byte[count];}

  static long next;static readonly Dictionary<IntPtr,string> values=new Dictionary<IntPtr,string>();
  public sealed class Arg {public IntPtr p;public string s;public static Arg Ref(IntPtr p){return new Arg{p=p};}public static Arg String(string s){return new Arg{s=s};}public static Arg I(int i){return new Arg();}}
  public static IntPtr Class(params string[] parts){return IntPtr.Zero;}
  public static IntPtr New(IntPtr type){var id=new IntPtr(++next);values[id]="";return id;}
  public static string ReadText(IntPtr ptr){return values[ptr];}
  public static IntPtr Call(IntPtr target,string method,params Arg[] args){
   if(method=="set_value"||method=="set_text")values[target]=args[0].s;
   return target;
  }
  public static void Log(string text){}
 }
 public static class NativeUi {
  public static string DataRoot;public static IntPtr Focus;static readonly Dictionary<IntPtr,Action> callbacks=new Dictionary<IntPtr,Action>();
  public static IntPtr Button(IntPtr p,string text,float x,float y,float w,Action callback){var id=Label(p,text,x,y,w,38,14);callbacks[id]=callback;return id;}
  public static void Click(string text){foreach(var entry in callbacks)if(NativeRuntime.ReadText(entry.Key)==text){entry.Value();return;}throw new Exception("No button "+text);}
  public static IntPtr Input(IntPtr p,string value,float x,float y,float w){return Label(p,value,x,y,w,35,14);}
  public static IntPtr Label(IntPtr p,string text,float x,float y,float w,float h,float size){var id=NativeRuntime.New(IntPtr.Zero);NativeRuntime.Call(id,"set_value",NativeRuntime.Arg.String(text));return id;}
  public static IntPtr Box(IntPtr p,float x,float y,float w,float h,float alpha){return NativeRuntime.New(IntPtr.Zero);}
  public static void ClickWhen(IntPtr p,Func<bool> when){}public static void Display(IntPtr p,bool show){}
  public static void Fill(IntPtr p,float r,float g,float b,float a){}public static void Ink(IntPtr p,float r,float g,float b){}
  public static void Rect(IntPtr p,float x,float y,float w,float h){}public static void Length(IntPtr p,string key,float value){}
  public static void FocusNext(IntPtr field){Focus=field;}public static void ClosePanel(){}
 }
 public static class NativeImages {public static IntPtr Load(string path,IntPtr current){return IntPtr.Zero;}}
 public static class RoundSettings {public static int TargetWins=10;public static void SetTarget(int value){TargetWins=value;}}
 public static class GameControl {
  public static int CurrentToolTier;public static string CurrentToolName="Patiler";public static int Commands,LastAmount;public static string LastAction,LastText;
  public static void Enqueue(string action,int amount,string text){Commands++;LastAction=action;LastAmount=amount;LastText=text;}
 }
}
