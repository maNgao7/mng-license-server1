using System;
using System.IO;
using System.Reflection;
using System.Collections.Generic;
using System.Text.Json;
using TikMnG.Carrot;

class ViewerJoinMenuTests {
 static int checks;
 static void Check(bool value,string name){checks++;if(!value)throw new Exception(name);}
 static object Invoke(string name,params object[] args){try{return typeof(NativeMenu).GetMethod(name,BindingFlags.NonPublic|BindingFlags.Static).Invoke(null,args);}catch(TargetInvocationException e){throw e.InnerException;}}
 static object Field(string name){return typeof(NativeMenu).GetField(name,BindingFlags.NonPublic|BindingFlags.Static).GetValue(null);}
 static IntPtr Handle(string name){return (IntPtr)Field(name);}
 static string Read(string name){return NativeRuntime.ReadText(NativeRuntime.Call(Handle(name),"get_value"));}
 static void Value(string name,string text){NativeRuntime.Call(Handle(name),"set_value",NativeRuntime.Arg.String(text));}
 static void Reject(string file){string before=File.ReadAllText(file);try{Invoke("Save");throw new Exception("Expected join validation");}catch(Exception e){Check(e.Message.Contains("Katıl"),"Join error is explicit: "+e.Message);}Check(File.ReadAllText(file)==before,"Failed save leaves settings unchanged");Check((bool)Field("engagement"),"Failed save reveals engagement tab");}
 static void Main(string[] args){
  NativeUi.DataRoot=args[0];Directory.CreateDirectory(args[0]);
  string assets=Path.Combine(AppContext.BaseDirectory,"TikMnGAssets");Directory.CreateDirectory(assets);
  var gifts=new[]{new NativeMenu.Gift{id="1",name="Gift",coins=1}};
  var rules=new[]{new NativeMenu.Rule{giftId="1",action="plant",amount=113}};
  string initial=JsonSerializer.Serialize(new{schema=1,rules=rules,interactions=new{
   like=new{enabled=false,threshold=200,action="collect",amount=27},follow=new{enabled=false,action="plant",amount=37}
  }});
  File.WriteAllText(Path.Combine(assets,"gifts.json"),JsonSerializer.Serialize(gifts));
  File.WriteAllText(Path.Combine(assets,"default-actions-v1.json"),initial);
  string file=Path.Combine(args[0],"tikmng-actions-v1.json");File.WriteAllText(file,initial);
  NativeMenu.Build(NativeRuntime.New(IntPtr.Zero));
  Check((bool)Field("viewerJoinEnabled"),"Absent setting enables joins");
  Check(Read("viewerJoinMinutes")=="1"&&Read("viewerJoinSeconds")=="0","Default is sixty seconds");
  Check(File.ReadAllText(file)==initial,"Opening B does not rewrite old settings");
  Check(Array.IndexOf((string[])Field("actions"),"viewer_join")<0,"Join is absent from gift/test picker");
  Value("viewerJoinMinutes","2");Value("viewerJoinSeconds","7");Invoke("Save");
  using(var d=JsonDocument.Parse(File.ReadAllText(file))){
   var r=d.RootElement;Check(r.GetProperty("viewerJoin").GetProperty("seconds").GetInt32()==127,"Minutes plus seconds persist as seconds");
   Check(r.GetProperty("viewerJoin").GetProperty("enabled").GetBoolean(),"Enabled persisted");
   Check(r.GetProperty("rules")[0].GetProperty("amount").GetInt32()==113,"Gift quantity retained");
   Check(r.GetProperty("interactions").GetProperty("like").GetProperty("threshold").GetInt32()==200,"Like threshold retained");
   Check(r.GetProperty("interactions").GetProperty("follow").GetProperty("amount").GetInt32()==37,"Follow retained");
  }
  Check(GameControl.LastAction=="reload_rules","B uses existing reload route");
  NativeUi.Click(Handle("viewerJoinButton"));Value("viewerJoinMinutes","");Value("viewerJoinSeconds","");Invoke("Save");
  Check(Read("viewerJoinMinutes")=="2"&&Read("viewerJoinSeconds")=="7","Disabled invalid draft restores chosen duration");
  Invoke("LoadViewerJoin");Invoke("BuildInteractions");
  Check(!(bool)Field("viewerJoinEnabled")&&(int)Field("viewerJoinSavedSeconds")==127,"Disabled custom duration reloads");
  NativeUi.Click(Handle("viewerJoinButton"));Value("viewerJoinMinutes","0");Value("viewerJoinSeconds","0");Reject(file);
  Value("viewerJoinMinutes","61");Value("viewerJoinSeconds","0");Reject(file);
  Check(NativeUi.Focus==Handle("viewerJoinMinutes"),"Invalid minute field focused");
  Value("viewerJoinMinutes","0");Value("viewerJoinSeconds","3601");Reject(file);
  Check(NativeUi.Focus==Handle("viewerJoinSeconds"),"Invalid seconds focused");
  Value("viewerJoinSeconds","1");Invoke("Save");
  using(var d=JsonDocument.Parse(File.ReadAllText(file)))Check(d.RootElement.GetProperty("viewerJoin").GetProperty("seconds").GetInt32()==1,"One second accepted");
  Value("viewerJoinMinutes","60");Value("viewerJoinSeconds","0");Invoke("Save");
  using(var d=JsonDocument.Parse(File.ReadAllText(file)))Check(d.RootElement.GetProperty("viewerJoin").GetProperty("seconds").GetInt32()==3600,"Sixty minutes accepted");
  Invoke("Tab",true);NativeUi.Click("Seçilen Eylemi Dene");
  using(var d=JsonDocument.Parse(File.ReadAllText(file)))Check(d.RootElement.GetProperty("viewerJoin").GetProperty("seconds").GetInt32()==3600,"Action test does not modify join settings");
  File.WriteAllText(file,initial.Substring(0,initial.Length-1)+",\"viewerJoin\":{\"enabled\":false,\"seconds\":0}}");
  Invoke("LoadViewerJoin");Invoke("BuildInteractions");Reject(file);
  Check(Field("viewerJoinLoadError")!=null,"Present invalid settings are not treated as missing defaults");
  NativeUi.Click(Handle("viewerJoinButton"));Value("viewerJoinMinutes","1");Value("viewerJoinSeconds","0");Invoke("Save");
  Check(Field("viewerJoinLoadError")==null,"Explicit choice recovers invalid join settings");
  Console.WriteLine("VIEWER_JOIN_MENU checks="+checks+" failures=0");
 }
}
