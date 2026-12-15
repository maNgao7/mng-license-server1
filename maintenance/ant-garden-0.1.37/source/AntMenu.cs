using System;
using System.IO;
using System.Linq;
using System.Collections.Generic;
using System.Globalization;
using System.Runtime.InteropServices;
using System.Text.Json;
using N=TikMnG.Ant.NativeRuntime;
using A=TikMnG.Ant.NativeRuntime.Arg;

namespace TikMnG.Ant {
 // Draw is called ONLY by the parent's native PerformanceHudUI.OnGUI hook.
 // No managed Unity references, component creation, input polling or network I/O.
 public static class AntMenu {
  public static bool IsOpen {get;private set;}
  static int focusedInput,caret;static bool selectAll,nativeEventInput;static int inputKey;static char inputCharacter;static bool inputControl;
  public static bool IsEditing {get{return IsOpen&&focusedInput!=0;}}
  public static void Toggle(){SetOpen(!IsOpen);}
  public static void SuspendInput(){focusedInput=0;selectAll=false;nativeEventInput=false;pressedControl=null;}
  public static void SetOpen(bool value){IsOpen=value;SuspendInput();if(!value){picker=0;confirmRound=false;FlushDraft();}}
  public sealed class Rule {public string giftId{get;set;}public string action{get;set;}public string amount{get;set;}public string level{get;set;}}
  public sealed class Interaction {public bool enabled{get;set;}public string action{get;set;}public string amount{get;set;}public string threshold{get;set;}public string level{get;set;}}
  public sealed class Draft {public int schema{get;set;}public string username{get;set;}public List<Rule> rules{get;set;}public Interaction like{get;set;}public Interaction follow{get;set;}}
  public sealed class Gift {public string id{get;set;}public string name{get;set;}public int coins{get;set;}}
  static readonly string[] actions={"plant","collect","upgrade_tool","downgrade_tool","helper_timed","prison","prison_release","helper_big_timed","add_win","remove_win"};
  static readonly string[] names={"Meyve Ekle","Meyve Sil","Karıncayı Büyüt","Karıncayı Küçült","Yardımcı Çağır","Hapse At","Hapisten Kurtar","Büyük Yardımcı Çağır","Artı WIN","Eksi WIN"};
  static readonly string[] tabs={"Hediyeler","Beğeni ve Takip","Eylem Denemesi","WIN Ayarı"};
  static string winTarget;static bool confirmWins;
  static List<Rule> rules=new List<Rule>();static List<Gift> gifts=new List<Gift>();
  static Interaction like=new Interaction{action="collect",amount="1",threshold="100"},follow=new Interaction{action="plant",amount="10",threshold="100"};
  static string account="",testAmount="100",testLevel,search="",notice="",bridge="Yayın durumu alınıyor",bridgeState="",lastCommand="",catalogError="";
  static string giftVisualRequest="",giftVisualStatus="",giftVisualNotice="";
  static int tab,picker,editing=-1,testAction,rulePage,giftPage;static bool loaded,dirty,confirmRound;
  static DateTime nextPoll,draftAt;static string dataRoot,controlRoot;static DateTime catalogStamp;
  static IntPtr gui,styleType,labelStyle,smallStyle,titleStyle,buttonStyle,activeStyle,inputStyle,boxStyle,white,headerStyle;
  static IntPtr labelMethod,boxMethod,buttonMethod,drawMethod,scrollMethod,endScroll,content;
  static bool labelContent,boxContent,buttonContent;static int drawArgs;
  static bool nativeReady;static float ox,oy,scale=1;static int fontSize;static DateTime retryNative;
  sealed class ImageSlot {public IntPtr texture;public DateTime stamp;}
  static readonly Dictionary<string,ImageSlot> images=new Dictionary<string,ImageSlot>();
  static readonly Queue<string> imageOrder=new Queue<string>();
  static readonly Dictionary<string,DateTime> imageRetry=new Dictionary<string,DateTime>();
  static int imageBudget,eventType;static string lastDrawError;
  static IntPtr currentEvent;static float mouseX,mouseY;static int mouseButton;
  static string pressedControl;static bool pointerUsed;
  static IntPtr Core(string name){return N.Class("UnityEngine.CoreModule.dll","UnityEngine",name);}
  static IntPtr GuiType(string name){return N.Class("UnityEngine.IMGUIModule.dll","UnityEngine",name);}
  static IntPtr Exact(IntPtr type,string name,params string[] args){return N.Exact(type,name,args);}
  static IntPtr Optional(IntPtr type,string name,params string[] args){try{return Exact(type,name,args);}catch{return IntPtr.Zero;}}
  static A Floats(params float[] values){var bytes=new byte[values.Length*4];for(int i=0;i<values.Length;i++)Buffer.BlockCopy(BitConverter.GetBytes(values[i]),0,bytes,i*4,4);return A.Bytes(bytes);}
  static A Rect(float x,float y,float w,float h){return Floats(ox+x*scale,oy+y*scale,w*scale,h*scale);}
  static IntPtr Color(float r,float g,float b,float a){return N.Static(Core("Color"),"get_white");}
  static void SetColor(IntPtr target,string setter,float r,float g,float b,float a){N.Call(target,setter,Floats(r,g,b,a));}
  static IntPtr Solid(float r,float g,float b){var t=N.Construct(Core("Texture2D"),A.I(1),A.I(1));N.Invoke(Exact(Core("Texture2D"),"SetPixel","System.Int32","System.Int32","UnityEngine.Color"),t,A.I(0),A.I(0),Floats(r,g,b,1));N.Invoke(Exact(Core("Texture2D"),"Apply","System.Boolean","System.Boolean"),t,A.B(false),A.B(true));return t;}
  static IntPtr Style(int size,IntPtr background,bool darkText){var s=N.New(styleType);N.Call(s,"set_fontSize",A.I(size));N.Call(s,"set_alignment",A.I(3));N.Call(s,"set_richText",A.B(false));
   var padding=N.Construct(Core("RectOffset"),A.I(8),A.I(8),A.I(3),A.I(3));N.Call(s,"set_padding",A.Ref(padding));
   foreach(string state in new[]{"normal"}){var st=N.Call(s,"get_"+state);if(background!=IntPtr.Zero)N.Call(st,"set_background",A.Ref(background));SetColor(st,"set_textColor",darkText?.17f:1f,darkText?.06f:.97f,darkText?.25f:.90f,1);}
   return s;
  }
  static IntPtr TextOverload(string name,out bool useContent){var m=Optional(gui,name,"UnityEngine.Rect","System.String","UnityEngine.GUIStyle");useContent=m==IntPtr.Zero;return useContent?Exact(gui,name,"UnityEngine.Rect","UnityEngine.GUIContent","UnityEngine.GUIStyle"):m;}
  static void InitNative(){if(nativeReady)return;gui=GuiType("GUI");styleType=GuiType("GUIStyle");content=N.New(GuiType("GUIContent"));
   labelMethod=TextOverload("Label",out labelContent);boxMethod=TextOverload("Box",out boxContent);buttonMethod=TextOverload("Button",out buttonContent);
   // GUI.TextField is stripped in this build. Use the verified native Event path only.
   drawMethod=Optional(gui,"DrawTexture","UnityEngine.Rect","UnityEngine.Texture","UnityEngine.ScaleMode","System.Boolean");drawArgs=4;if(drawMethod==IntPtr.Zero){drawMethod=Exact(gui,"DrawTexture","UnityEngine.Rect","UnityEngine.Texture");drawArgs=2;}
   scrollMethod=Optional(gui,"BeginScrollView","UnityEngine.Rect","UnityEngine.Vector2","UnityEngine.Rect");endScroll=Optional(gui,"EndScrollView");
   white=N.Static(Core("Texture2D"),"get_whiteTexture");
   labelStyle=Style(16,IntPtr.Zero,false);smallStyle=Style(13,IntPtr.Zero,false);titleStyle=Style(23,IntPtr.Zero,false);
   buttonStyle=Style(15,Solid(.96f,.48f,.12f),true);activeStyle=Style(15,Solid(1f,.66f,.25f),true);inputStyle=Style(16,Solid(.96f,.93f,.84f),true);boxStyle=Style(16,Solid(.055f,.085f,.13f),false);headerStyle=Style(16,IntPtr.Zero,false);N.Call(headerStyle,"set_fontStyle",A.I(1));N.Call(headerStyle,"set_alignment",A.I(4));nativeReady=true;
  }
  static A TextArg(string value,bool useContent){if(!useContent)return A.String(value??"");N.Call(content,"set_text",A.String(value??""));return A.Ref(content);}
  static void Label(float x,float y,float w,float h,string text,IntPtr style){if(eventType==7)N.Invoke(labelMethod,IntPtr.Zero,Rect(x,y,w,h),TextArg(text,labelContent),A.Ref(style));}
  static void Label(float x,float y,float w,float h,string text){Label(x,y,w,h,text,labelStyle);}
  static void Box(float x,float y,float w,float h){N.Static(gui,"set_color",Floats(.055f,.085f,.13f,.97f));Texture(x,y,w,h,white);N.Static(gui,"set_color",Floats(1,1,1,1));}
  static void Fill(float x,float y,float w,float h,float r,float g,float b){N.Static(gui,"set_color",Floats(r,g,b,1));Texture(x,y,w,h,white);N.Static(gui,"set_color",Floats(1,1,1,1));}
  // Fixed rects own the pointer gesture. Native GUI.Button IDs depend on the
  // Layout/Repaint control sequence (including optional images and labels).
  // Use Button only to paint; never let a preceding event's hotControl/focus
  // decide which header button or stripped-TextField replacement was clicked.
  static bool Hit(string id,float x,float y,float w,float h){
   if(pointerUsed||mouseButton!=0||(eventType!=0&&eventType!=1)||!N.Bool(N.Static(gui,"get_enabled")))return false;
   string key=(IsOpen?"panel:"+tab+":"+picker:"home")+":"+id;
   float px=(mouseX-ox)/scale,py=(mouseY-oy)/scale;bool inside=px>=x&&px<x+w&&py>=y&&py<y+h;
   if(eventType==0&&inside){pressedControl=key;pointerUsed=true;N.Call(currentEvent,"Use");return false;}
   if(eventType==1&&pressedControl==key){pressedControl=null;pointerUsed=true;N.Call(currentEvent,"Use");return inside;}
   return false;
  }
  static string ButtonId(float x,float y){return x.ToString(CultureInfo.InvariantCulture)+":"+y.ToString(CultureInfo.InvariantCulture);}
  static void PaintButton(float x,float y,float w,float h,string text,IntPtr style){if(eventType==7)N.Invoke(buttonMethod,IntPtr.Zero,Rect(x,y,w,h),TextArg(text,buttonContent),A.Ref(style));}
  static bool Button(float x,float y,float w,float h,string text,bool selected){
   bool header=y==7;bool close=header&&text.StartsWith("Kapat",StringComparison.Ordinal);
   if(header){Rounded(x+1,y+3,w,h,9,.15f,.06f,.08f,.28f);Rounded(x,y,w,h,9,1f,.95f,.82f,1);Rounded(x+2,y+2,w-4,h-4,7,close?.48f:.16f,close?.08f:.10f,close?.14f:.27f,1);N.Call(headerStyle,"set_fontSize",A.I(Math.Max(11,(int)(16*scale))));}
   else if(selected)Fill(x,y,w,h,1f,.66f,.25f);else Fill(x,y,w,h,.96f,.48f,.12f);
   bool clicked=Hit(ButtonId(x,y),x,y,w,h);PaintButton(x,y,w,h,text,header?headerStyle:selected?activeStyle:buttonStyle);if(clicked){focusedInput=0;selectAll=false;}return clicked;
  }
  static bool Button(float x,float y,float w,float h,string text){return Button(x,y,w,h,text,false);}
  static string Input(int id,float x,float y,float w,float h,string text,int max,bool numeric=false){
   string valueText=text??"";
   if(focusedInput==id&&nativeEventInput){nativeEventInput=false;
    string clipboard=inputControl&&inputKey==118?N.ReadText(N.Static(GuiType("GUIUtility"),"get_systemCopyBuffer")):null;bool finished;
    valueText=AntTextInput.Edit(valueText,inputKey,inputCharacter,inputControl,clipboard,max,numeric,ref caret,ref selectAll,out finished);if(finished)focusedInput=0;
   }
   bool focused=focusedInput==id;string visible=valueText;
   if(focused&&!selectAll)visible=visible.Insert(Math.Min(caret,visible.Length),"|");
   // Keep the caret in view without changing the actual value used by Save / Dene.
   int visibleLimit=Math.Max(4,(int)((w-16)/9));if(visible.Length>visibleLimit){int start=focused&&!selectAll?Math.Max(0,Math.Min(caret+1-visibleLimit,visible.Length-visibleLimit)):0;visible=visible.Substring(start,Math.Min(visibleLimit,visible.Length-start));}
   Fill(x,y,w,h,.96f,.93f,.84f);
   bool clicked=Hit("input:"+id,x,y,w,h);PaintButton(x,y,w,h,visible,inputStyle);
   if(clicked){if(focusedInput!=id){focusedInput=id;selectAll=true;}else selectAll=!selectAll;caret=valueText.Length;}
   if(focusedInput==id){Fill(x,y,w,2,.98f,.55f,.18f);Fill(x,y+h-2,w,2,.98f,.55f,.18f);Fill(x,y,2,h,.98f,.55f,.18f);Fill(x+w-2,y,2,h,.98f,.55f,.18f);if(selectAll){Fill(x+3,y+h-5,w-6,2,.42f,.24f,.65f);}}
   return valueText;
  }
  static void Field(float x,float y,float w,ref string value,int max){string next=Input(1,x,y,w,32,value,max);if(next!=value){value=next;Changed();}}
  static void Texture(float x,float y,float w,float h,IntPtr texture){if(eventType!=7||texture==IntPtr.Zero)return;if(drawArgs==4)N.Invoke(drawMethod,IntPtr.Zero,Rect(x,y,w,h),A.Ref(texture),A.I(1),A.B(true));else N.Invoke(drawMethod,IntPtr.Zero,Rect(x,y,w,h),A.Ref(texture));}
  static int Index(string action){return Array.IndexOf(actions,action);}
  static string Unit(int a){return a>=8?"WIN":a==2||a==3?"kademe":a>=4?"saniye":"meyve";}
  static int Maximum(int a,bool interaction){return a>=8?AntProgression.MaxActionAmount:a==2||a==3?AntProgression.MaxLevel:a>=4?3600:AntProgression.MaxActionAmount;}
  static bool IsHelper(string action){return action=="helper_timed"||action=="helper_big_timed";}
  static string DefaultLevel(string action){return action=="helper_big_timed"?"20":"0";}
  static string SelectLevel(string previous,string action,string value){return value==null||value==DefaultLevel(previous)?DefaultLevel(action):value;}
  static int HelperLevel(string action,string text){if(!IsHelper(action))return 0;int level;if(!int.TryParse(text??DefaultLevel(action),NumberStyles.None,CultureInfo.InvariantCulture,out level)||level<0||level>500)throw new Exception("Yardımcı kademesi 0–500 olmalı.");return level;}
  static string DefaultAmount(int a){return a>=8?"1":IsHelper(actions[a])?AntProgression.DefaultHelperSeconds.ToString(CultureInfo.InvariantCulture):a==2||a==3?"20":a>=4?"1":"100";}
  static string ActionName(string action){int a=Index(action);return a<0?"Eylem seç":names[a];}
  static string SettingsPath {get{return Path.Combine(dataRoot,"tikmng-actions-v1.json");}}
  static string DraftPath {get{return Path.Combine(dataRoot,"tikmng-menu-draft-v1.json");}}
  static string ReadFile(string path,int max){using(var stream=new FileStream(path,FileMode.Open,FileAccess.Read,FileShare.Read|FileShare.Delete)){if(stream.Length>max)throw new Exception("Dosya boyutu sınırı aşıldı: "+Path.GetFileName(path));using(var reader=new StreamReader(stream))return reader.ReadToEnd();}}
  static string Str(JsonElement e,string key,string fallback){JsonElement v;return e.ValueKind==JsonValueKind.Object&&e.TryGetProperty(key,out v)&&(v.ValueKind==JsonValueKind.String||v.ValueKind==JsonValueKind.Number)?v.ToString():fallback;}
  static bool Bool(JsonElement e,string key){JsonElement v;return e.ValueKind==JsonValueKind.Object&&e.TryGetProperty(key,out v)&&v.ValueKind==JsonValueKind.True;}
  static Interaction ReadInteraction(JsonElement e,string key,Interaction fallback){JsonElement v;if(!e.TryGetProperty(key,out v)||v.ValueKind!=JsonValueKind.Object)return fallback;string action=Str(v,"action",fallback.action);return new Interaction{enabled=Bool(v,"enabled"),action=action,amount=Str(v,"amount",fallback.amount),threshold=Str(v,"threshold","100"),level=Str(v,"level",DefaultLevel(action))};}
  static void ReadSettings(string path){using(var d=JsonDocument.Parse(ReadFile(path,524288))){var root=d.RootElement;if(Str(root,"schema","")!="1")throw new Exception("Ayar sürümü desteklenmiyor");var next=new List<Rule>();JsonElement rows;if(root.TryGetProperty("rules",out rows)){if(rows.ValueKind!=JsonValueKind.Array||rows.GetArrayLength()>128)throw new Exception("En fazla 128 hediye satırı kullanılabilir");foreach(var r in rows.EnumerateArray()){string action=Str(r,"action","");next.Add(new Rule{giftId=Str(r,"giftId",""),action=action,amount=Str(r,"amount",""),level=Str(r,"level",DefaultLevel(action))});}}
    JsonElement interactions;if(root.TryGetProperty("interactions",out interactions)&&interactions.ValueKind==JsonValueKind.Object){like=ReadInteraction(interactions,"like",like);follow=ReadInteraction(interactions,"follow",follow);}rules=next;account=Str(root,"username",account);
   }}
  static void Load(){if(loaded||string.IsNullOrEmpty(AntGame.DataRoot)||string.IsNullOrEmpty(AntGame.ControlRoot))return;dataRoot=AntGame.DataRoot;controlRoot=AntGame.ControlRoot;loaded=true;
   try{if(File.Exists(SettingsPath))ReadSettings(SettingsPath);else{string root=Path.GetDirectoryName(typeof(AntMenu).Assembly.Location);string seed=Path.Combine(root,"TikMnGAssets","default-actions-v1.json");if(!File.Exists(seed))seed=Path.Combine(root,"assets","settings","default-actions-v1.json");if(File.Exists(seed))ReadSettings(seed);}}
   catch(Exception e){notice="Ayarlar okunamadı: "+e.Message;N.Log(notice);}
   try{if(File.Exists(DraftPath)&&(!File.Exists(SettingsPath)||File.GetLastWriteTimeUtc(DraftPath)>File.GetLastWriteTimeUtc(SettingsPath))){var draft=JsonSerializer.Deserialize<Draft>(ReadFile(DraftPath,524288));if(draft==null||draft.schema!=1||draft.rules==null||draft.rules.Count>128||draft.like==null||draft.follow==null)throw new Exception("Taslak geçersiz");rules=draft.rules;like=draft.like;follow=draft.follow;account=draft.username??account;dirty=true;notice="Kaydedilmemiş düzenlemeler geri yüklendi.";}}
   catch(Exception e){N.Log("Menu draft: "+e.Message);}
  }
  static void Changed(){dirty=true;draftAt=DateTime.UtcNow.AddSeconds(1);}
  static void Atomic(string path,string json){Directory.CreateDirectory(Path.GetDirectoryName(path));string temp=path+"."+Guid.NewGuid().ToString("N")+".tmp";try{File.WriteAllText(temp,json,new System.Text.UTF8Encoding(false));if(File.Exists(path))File.Replace(temp,path,null);else File.Move(temp,path);}finally{if(File.Exists(temp))File.Delete(temp);}}
  static void FlushDraft(){if(!loaded||!dirty)return;try{Atomic(DraftPath,JsonSerializer.Serialize(new Draft{schema=1,username=account,rules=rules,like=like,follow=follow}));draftAt=DateTime.MaxValue;}catch(Exception e){notice="Taslak kaydedilemedi: "+e.Message;draftAt=DateTime.UtcNow.AddSeconds(5);}}
  static int Quantity(string input,int a,bool interaction){string s=(input??"").Trim();if(System.Text.RegularExpressions.Regex.IsMatch(s,@"^[0-9]{1,3}(?:\.[0-9]{3})+$"))s=s.Replace(".","");int n;if(a<0||!int.TryParse(s,NumberStyles.None,CultureInfo.InvariantCulture,out n)||n<1||n>Maximum(a,interaction))throw new Exception("1–"+Maximum(Math.Max(0,a),interaction).ToString("N0")+" "+Unit(Math.Max(0,a))+" girin.");return n;}
  static object StoredInteraction(Interaction item,bool isLike){int a=Index(item.action);if(a<0)throw new Exception("Beğeni/takip eylemini seçin.");int amount;try{amount=Quantity(item.amount,a,true);}catch{if(item.enabled)throw;amount=int.Parse(DefaultAmount(a),CultureInfo.InvariantCulture);}int threshold=100;if(isLike&&(!int.TryParse(item.threshold,NumberStyles.None,CultureInfo.InvariantCulture,out threshold)||threshold<1||threshold>100000)){if(item.enabled)throw new Exception("Beğeni eşiği 1–100.000 olmalı.");threshold=100;}if(IsHelper(item.action)){int level;try{level=HelperLevel(item.action,item.level);}catch{if(item.enabled)throw;level=HelperLevel(item.action,null);}if(isLike)return new{enabled=item.enabled,threshold=threshold,action=item.action,amount=amount,level=level};return new{enabled=item.enabled,action=item.action,amount=amount,level=level};}if(isLike)return new{enabled=item.enabled,threshold=threshold,action=item.action,amount=amount};return new{enabled=item.enabled,action=item.action,amount=amount};}
  static string Request(string action,string text){string id="ui-"+Guid.NewGuid().ToString("N");Atomic(Path.Combine(controlRoot,"outbox",DateTime.UtcNow.Ticks.ToString("D19")+"-"+id+".json"),JsonSerializer.Serialize(new{Id=id,Action=action,Amount=0,Text=text??""}));return id;}
  static void SaveGiftVisual(){focusedInput=0;selectAll=false;giftVisualRequest=Request("save_gift_visual","");giftVisualStatus="saving";giftVisualNotice="Kaydetme konumunu seçin…";}
  static void Save(){var seen=new HashSet<string>();var rows=new List<object>();for(int i=0;i<rules.Count;i++){var r=rules[i];if(!System.Text.RegularExpressions.Regex.IsMatch(r.giftId??"",@"^[0-9]{1,20}$")||!seen.Add(r.giftId)){tab=0;rulePage=i/4;throw new Exception((i+1)+". satırda farklı bir hediye seçin.");}int a=Index(r.action);if(a<0)throw new Exception((i+1)+". satırın eylemini seçin.");try{int amount=Quantity(r.amount,a,false);if(IsHelper(r.action))rows.Add(new{giftId=r.giftId,action=r.action,amount=amount,level=HelperLevel(r.action,r.level)});else rows.Add(new{giftId=r.giftId,action=r.action,amount=amount});}catch(Exception e){tab=0;rulePage=i/4;throw new Exception((i+1)+". satır: "+e.Message);}}
   object likes,follows;try{likes=StoredInteraction(like,true);follows=StoredInteraction(follow,false);}catch{tab=1;throw;}
   Atomic(SettingsPath,JsonSerializer.Serialize(new{schema=1,username=account,rules=rows,interactions=new{like=likes,follow=follows}}));dirty=false;if(File.Exists(DraftPath))File.Delete(DraftPath);notice="Eylemler kaydedildi.";try{Request("reload_rules","");}catch(Exception e){notice="Kaydedildi; köprü bildirimi bekliyor: "+e.Message;}
  }
  static void Connect(){string user=(account??"").Trim().TrimStart('@');if(!System.Text.RegularExpressions.Regex.IsMatch(user,@"^[A-Za-z0-9_.]{2,32}$"))throw new Exception("Yayın hesabına geçerli TikTok kullanıcı adını yazın (2–32 karakter).");account=user.ToLowerInvariant();Changed();Request("connect",account);notice="Bağlantı isteği gönderildi; yayın durumu bekleniyor.";}
  static void Poll(){if(!loaded||DateTime.UtcNow<nextPoll)return;nextPoll=DateTime.UtcNow.AddSeconds(1);
   try{string f=Path.Combine(controlRoot,"bridge-status.json");bridgeState="";bridge="Yayın bağlantısı doğrulanamıyor";if(File.Exists(f))using(var d=JsonDocument.Parse(ReadFile(f,16384))){var v=d.RootElement;string state=Str(v,"status",""),msg=Str(v,"message","");bool alive=false;string beat=Path.Combine(controlRoot,"bridge-ready.json");if(File.Exists(beat))using(var b=JsonDocument.Parse(ReadFile(beat,2048))){long at;if(long.TryParse(Str(b.RootElement,"at","0"),out at)){double age=(DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()-at)/1000.0;alive=age>=-2&&age<=5;}}
     bool room=System.Text.RegularExpressions.Regex.IsMatch(Str(v,"roomId",""),@"^[1-9][0-9]{0,31}$");if((state!="connected"&&state!="connecting")||alive&&(state!="connected"||room)){bridgeState=state;bridge=(state=="connected"?"Bağlı":state=="connecting"?"Bağlanıyor":state=="error"?"Bağlantı hatası":"Bağlı değil")+(msg.Length==0?"":" · "+msg);}
     if(focusedInput!=1&&!dirty&&string.IsNullOrWhiteSpace(account))account=Str(v,"username","");}}
   catch(Exception e){bridge="Yayın durumu okunamadı";N.Log("Menu bridge: "+e.Message);}
   try{string root=Path.GetDirectoryName(typeof(AntMenu).Assembly.Location),f=Path.Combine(controlRoot,"gift-catalog.json");if(!File.Exists(f))f=Path.Combine(root,"TikMnGAssets","gifts.json");if(!File.Exists(f))f=Path.Combine(root,"assets","settings","gifts.json");if(File.Exists(f)&&File.GetLastWriteTimeUtc(f)!=catalogStamp){var next=JsonSerializer.Deserialize<List<Gift>>(ReadFile(f,2097152));if(next==null||next.Count>5000)throw new Exception("Hediye kataloğu geçersiz");var ids=new HashSet<string>();gifts=next.Where(g=>g!=null&&System.Text.RegularExpressions.Regex.IsMatch(g.id??"",@"^[0-9]{1,20}$")&&ids.Add(g.id)).ToList();catalogStamp=File.GetLastWriteTimeUtc(f);catalogError="";}}
   catch(Exception e){catalogError="Katalog okunamadı: "+e.Message;}
   try{string f=Path.Combine(controlRoot,"menu-state.json");if(File.Exists(f))using(var d=JsonDocument.Parse(ReadFile(f,2097152))){var v=d.RootElement;string error=Str(v,"settingsError","");if(error.Length>0)notice="Köprü ayar hatası: "+error;error=Str(v,"outgoingError","");if(error.Length>0)notice="Köprü eylem hatası: "+error;JsonElement cmd;if(v.TryGetProperty("lastCommand",out cmd)){string id=Str(cmd,"id","");if(id!=lastCommand){lastCommand=id;if(!Bool(cmd,"ok")){notice=Str(cmd,"error","Köprü isteği tamamlanamadı.");if(id==giftVisualRequest){giftVisualStatus="error";giftVisualNotice=notice;}}}}JsonElement visual;if(giftVisualRequest.Length>0&&v.TryGetProperty("giftVisual",out visual)&&visual.ValueKind==JsonValueKind.Object&&Str(visual,"id","")==giftVisualRequest){giftVisualStatus=Str(visual,"status","");giftVisualNotice=Str(visual,"message","");}}}
   catch(Exception e){N.Log("Menu state: "+e.Message);}
  }
  static IntPtr GiftTexture(string id){ImageSlot slot;if(images.TryGetValue(id,out slot))return slot.texture;if(eventType!=7||imageBudget<=0)return IntPtr.Zero;DateTime retry;if(imageRetry.TryGetValue(id,out retry)&&DateTime.UtcNow<retry)return IntPtr.Zero;imageRetry[id]=DateTime.UtcNow.AddSeconds(5);imageBudget--;
   try{string root=Path.GetDirectoryName(typeof(AntMenu).Assembly.Location),f=Path.Combine(root,"TikMnGAssets","gifts",id+".png");if(!File.Exists(f))f=Path.Combine(Path.GetDirectoryName(controlRoot),"TikMnGAssets","gifts",id+".png");if(!File.Exists(f))return IntPtr.Zero;var info=new FileInfo(f);if(info.Length<24||info.Length>2097152)return IntPtr.Zero;var bytes=File.ReadAllBytes(f);if(bytes[0]!=137||bytes[1]!=80||bytes[2]!=78||bytes[3]!=71)return IntPtr.Zero;uint w=(uint)(bytes[16]<<24|bytes[17]<<16|bytes[18]<<8|bytes[19]),h=(uint)(bytes[20]<<24|bytes[21]<<16|bytes[22]<<8|bytes[23]);if(w==0||h==0||w>2048||h>2048)return IntPtr.Zero;
    while(images.Count>=96&&imageOrder.Count>0){string old=imageOrder.Dequeue();ImageSlot gone;if(images.TryGetValue(old,out gone)){images.Remove(old);NativeImages.Release(gone.texture);}}var t=NativeImages.Load(f,IntPtr.Zero);images[id]=new ImageSlot{texture=t,stamp=info.LastWriteTimeUtc};imageOrder.Enqueue(id);return t;
   }catch(Exception e){N.Log("Gift image "+id+": "+e.Message);return IntPtr.Zero;}
  }
  static void GiftIcon(float x,float y,string id,float size){IntPtr t=GiftTexture(id??"");if(t!=IntPtr.Zero)Texture(x,y,size,size,t);else Label(x,y,size,size,"◇",smallStyle);}
  static void OpenActions(int target){focusedInput=0;selectAll=false;editing=target;picker=1;}
  static void ChooseAction(int a){if(editing==-1){if(Unit(testAction)!=Unit(a))testAmount=DefaultAmount(a);if(actions[testAction]!=actions[a])testLevel=SelectLevel(actions[testAction],actions[a],testLevel);testAction=a;}else if(editing==-2||editing==-3){var i=editing==-2?like:follow;if(Unit(Math.Max(0,Index(i.action)))!=Unit(a))i.amount=DefaultAmount(a);if(i.action!=actions[a])i.level=SelectLevel(i.action,actions[a],i.level);i.action=actions[a];Changed();}else if(editing>=0&&editing<rules.Count){var r=rules[editing];if(Unit(Math.Max(0,Index(r.action)))!=Unit(a))r.amount=DefaultAmount(a);if(r.action!=actions[a])r.level=SelectLevel(r.action,actions[a],r.level);r.action=actions[a];Changed();}picker=0;}
  static void TryAction(string action,string input,string levelText=null){int a=Index(action);if(a<0)throw new Exception("Denenecek eylemi seçin.");int amount=Quantity(input,a,false),level=HelperLevel(action,levelText);AntGame.ApplyWithLevel(action,amount,"Deneme","test-"+Guid.NewGuid().ToString("N"),IsHelper(action)?(int?)level:null);notice="Deneme uygulandı · "+names[a]+" · "+amount.ToString("N0")+" "+Unit(a)+(IsHelper(action)?" · "+level+" kademe":"");SetOpen(false);}
  static void GiftsTab(){if(Button(18,165,325,38,giftVisualStatus=="saving"?"Kaydetme Penceresi Açık…":"Hediye Görselini İndir / Kaydet",true)&&giftVisualStatus!="saving")SaveGiftVisual();Label(354,165,290,36,"PNG · Eylemler değişmez",smallStyle);if(Button(660,165,212,38,"+ Yeni Eylem")){if(rules.Count>=128)throw new Exception("En fazla 128 hediye satırı kullanılabilir.");focusedInput=0;rules.Add(new Rule{giftId="",action="plant",amount="100"});rulePage=(rules.Count-1)/4;Changed();}
   Label(26,209,193,22,"EYLEM",smallStyle);Label(229,209,277,22,"HEDİYE",smallStyle);Label(518,209,190,22,"MİKTAR / KADEME",smallStyle);Label(721,209,75,22,"DENEME",smallStyle);
   if(rules.Count==0){Label(54,282,790,42,"+ Yeni Eylem ile bir satır ekle.");Label(54,324,790,32,"Hediye, eylem ve miktar aynı satırda görünür.");}
   for(int i=0;i<4;i++){int at=rulePage*4+i;if(at>=rules.Count)break;var r=rules[at];float y=239+i*67;Fill(18,y,856,59,.18f,.09f,.28f);if(Button(26,y+10,193,38,ActionName(r.action)+" ▾"))OpenActions(at);var gift=gifts.Find(g=>g.id==r.giftId);if(Button(229,y+10,277,38,"")){focusedInput=0;editing=at;picker=2;search="";giftPage=0;}GiftIcon(233,y+11,r.giftId,36);SetColor(N.Call(smallStyle,"get_normal"),"set_textColor",.17f,.06f,.25f,1);Label(271,y+10,230,36,(gift==null?(string.IsNullOrEmpty(r.giftId)?"Hediye Seç ▾":"Hediye #"+r.giftId):gift.name+" · "+gift.coins+" coin"),smallStyle);SetColor(N.Call(smallStyle,"get_normal"),"set_textColor",1f,.97f,.90f,1);
    bool helper=IsHelper(r.action);string n=Input(100+at,518,y+(helper?4:11),114,helper?24:32,r.amount,16,true);if(n!=r.amount){r.amount=n;Changed();}Label(637,y+(helper?4:12),76,helper?24:34,Unit(Math.Max(0,Index(r.action))),smallStyle);
    if(helper){string level=Input(1000+at,518,y+31,114,24,r.level??DefaultLevel(r.action),3,true);if(level!=(r.level??DefaultLevel(r.action))){r.level=level;Changed();}Label(637,y+31,76,24,"kademe",smallStyle);}
    if(Button(721,y+10,75,38,"Dene")){TryAction(r.action,r.amount,r.level);return;}if(Button(812,y+10,51,38,"×")){focusedInput=0;rules.RemoveAt(at);rulePage=Math.Min(rulePage,Math.Max(0,(rules.Count-1)/4));Changed();break;}}
   if(Button(18,505,132,32,"Önceki")){focusedInput=0;rulePage=Math.Max(0,rulePage-1);}Label(160,507,570,28,giftVisualNotice.Length>0?giftVisualNotice:(rulePage+1)+" / "+Math.Max(1,(rules.Count+3)/4)+"  ·  "+rules.Count+" eylem",smallStyle);if(Button(742,505,132,32,"Sonraki")){focusedInput=0;rulePage=Math.Min(Math.Max(0,(rules.Count-1)/4),rulePage+1);}
  }
  static void InteractionRow(Interaction item,bool isLike,float y){Label(26,y,180,26,isLike?"BEĞENİ":"TAKİP",smallStyle);if(Button(26,y+32,115,38,item.enabled?"Açık":"Kapalı",item.enabled)){item.enabled=!item.enabled;Changed();}if(Button(156,y+32,330,38,ActionName(item.action)+" ▾"))OpenActions(isLike?-2:-3);bool helper=IsHelper(item.action);string v=Input(isLike?2:3,504,y+34,helper?96:140,32,item.amount,16,true);if(v!=item.amount){item.amount=v;Changed();}Label(helper?602:656,y+34,helper?78:210,30,Unit(Math.Max(0,Index(item.action))),smallStyle);if(helper){string level=Input(isLike?8:9,688,y+34,78,32,item.level??DefaultLevel(item.action),3,true);if(level!=(item.level??DefaultLevel(item.action))){item.level=level;Changed();}Label(770,y+34,104,30,"kademe",smallStyle);}}
  static void InteractionsTab(){Label(26,165,840,35,"Beğeni ve takip geldiğinde ne olsun?",titleStyle);Label(26,201,840,34,"Eylemi, miktarı ve eyleme uygun birimi seç.",smallStyle);InteractionRow(like,true,240);InteractionRow(follow,false,330);Label(26,419,245,30,"Her kaç beğenide?");string threshold=Input(4,284,417,160,32,like.threshold,10,true);if(threshold!=like.threshold){like.threshold=threshold;Changed();}Label(26,470,840,26,"Her kişisel yeni eşik yeniden kazandırır; tekrar teslimi ek eylem üretmez.",smallStyle);Label(26,500,840,26,"Açık / kapalı, eşik ve miktarlar Eylemleri Kaydet ile etkinleşir.",smallStyle);}
  static string GrowthPreview(int level){
   int capacity=level==AntGame.Level?AntDigestion.Capacity:AntProgression.BellyCapacity(level);
   return "Kademe "+level+"  ·  Boyut ×"+AntProgression.BodyScale(level).ToString("0.00",CultureInfo.InvariantCulture)+"  ·  Göbek kapasitesi "+capacity.ToString("N0",hudCulture)+" meyve";
  }
  static void TestsTab(){Label(22,165,840,34,"Eylem Denemesi",titleStyle);Label(22,202,840,26,"Yalnız oyunu etkiler; kayıtlı hediye eşleştirmeleri değişmez.",smallStyle);if(Button(32,250,330,38,names[testAction]+" ▾"))OpenActions(-1);Label(389,232,230,27,"Miktar ("+Unit(testAction)+")");testAmount=Input(5,397,267,200,32,testAmount,16,true);if(IsHelper(actions[testAction])){Label(622,232,225,27,"Kademe (0–500)",smallStyle);testLevel=Input(7,630,267,200,32,testLevel??DefaultLevel(actions[testAction]),3,true);}if(Button(32,315,815,38,"Seçilen Eylemi Dene",true)){TryAction(actions[testAction],testAmount,testLevel);return;}
   Label(32,365,815,28,GrowthPreview(AntGame.Level),smallStyle);
   string preview;try{int amount=Quantity(testAmount,testAction,false);int level=testAction==2?Math.Min(AntProgression.MaxLevel,AntGame.Level+amount):testAction==3?Math.Max(0,AntGame.Level-amount):AntGame.Level;preview=(testAction==2||testAction==3?"Deneme sonrası: ":"Mevcut: ")+GrowthPreview(level);}catch(Exception e){preview=e.Message;}Label(32,397,815,28,preview,smallStyle);
   Label(32,429,815,26,"Isırık "+AntProgression.BiteAmount(AntGame.Level).ToString("N0")+" meyve / "+AntProgression.BiteInterval(AntGame.Level).ToString("0.00",CultureInfo.InvariantCulture)+" sn  ·  Yardımcı "+AntGame.Helpers,smallStyle);
   if(!confirmRound){if(Button(32,480,310,38,"Yeni Tur"))confirmRound=true;}else{Label(32,459,815,22,"Bahçeyi yeni tur için sıfırlamak istiyor musun?",smallStyle);if(Button(32,486,310,38,"Yeni Turu Başlat",true)){AntGame.NewRound();confirmRound=false;notice="Yeni tur başlatıldı.";}if(Button(358,486,190,38,"Vazgeç"))confirmRound=false;}}
  static void ActionPicker(){Box(95,124,710,416);Label(110,132,680,32,"Eylemi seç",titleStyle);for(int i=0;i<actions.Length;i++){int col=i%2,row=i/2;if(Button(110+col*350,172+row*43,330,38,names[i])){ChooseAction(i);focusedInput=0;return;}}if(Button(110,483,680,38,"Geri")){picker=0;focusedInput=0;}}
  static void WinTab(){
   Label(26,174,840,36,"WIN Hedefi",titleStyle);Label(26,220,840,28,"Bahçedeki tüm meyveler bitince 10 saniye sayılır ve bir WIN kazanılır.",smallStyle);
   Label(26,254,840,28,"Yeni meyve veya bekleyen yağış varsa geri sayım iptal olur.",smallStyle);
   Label(26,305,220,32,"Hedef WIN sayısı");winTarget=Input(10,258,305,230,34,winTarget??AntWin.Progress.Target.ToString(CultureInfo.InvariantCulture),14,true);
   if(Button(510,302,350,38,"WIN Hedefini Kaydet",true)){int target=Quantity(winTarget,0,false);AntWin.SetTarget(target);notice="WIN hedefi kaydedildi.";}
   Label(26,366,840,34,"WIN: "+AntWin.Progress.Wins+" / "+AntWin.Progress.Target+(AntWin.Progress.Complete?" · Hedef tamamlandı":""),titleStyle);
   Label(26,411,840,28,"Hedef dolunca sonraki WIN yeni seriyi 1'den başlatır. Hedef ve WIN kaydedilir.",smallStyle);
   if(!confirmWins){if(Button(26,467,330,38,"WIN Sayacını Sıfırla"))confirmWins=true;}
   else{Label(26,449,840,23,"Yalnız WIN sayacını sıfırlamak istiyor musun?",smallStyle);if(Button(26,481,330,38,"Sıfırlamayı Onayla")){AntWin.ResetWins();confirmWins=false;notice="WIN sayacı sıfırlandı.";}if(Button(378,481,180,38,"Vazgeç"))confirmWins=false;}
  }
  static void GiftCards(List<Gift> list,int start,int count,bool scrolling){for(int i=start;i<Math.Min(list.Count,start+count);i++){var g=list[i];int slot=i-start;float x=32+(slot%4)*210,y=221+(slot/4)*89;bool used=rules.Any(r=>r.giftId==g.id);if(Button(x,y,200,83,"",used)){if(editing>=0&&editing<rules.Count){rules[editing].giftId=g.id;Changed();}focusedInput=0;picker=0;return;}GiftIcon(x+76,y+2,g.id,46);SetColor(N.Call(smallStyle,"get_normal"),"set_textColor",.17f,.06f,.25f,1);Label(x+3,y+48,194,18,g.name,smallStyle);Label(x+3,y+66,194,15,g.coins+" coin"+(used?" · Seçili":""),smallStyle);SetColor(N.Call(smallStyle,"get_normal"),"set_textColor",1f,.97f,.90f,1);}}
  static void GiftPicker(){Box(14,161,872,389);string next=Input(6,32,173,560,32,search,80);if(next!=search){search=next;giftPage=0;}if(Button(602,171,100,38,"Ara")){giftPage=0;focusedInput=0;}if(Button(716,171,150,38,"Geri")){picker=0;focusedInput=0;return;}string query=search.Trim();var list=gifts.Where(g=>query.Length==0||(g.name??"").IndexOf(query,StringComparison.CurrentCultureIgnoreCase)>=0||g.id.Contains(query)||g.coins.ToString()==query).ToList();giftPage=Math.Min(giftPage,Math.Max(0,(list.Count-1)/12));
   if(list.Count==0)Label(32,290,825,60,catalogError.Length>0?catalogError:gifts.Count==0?"Hediye kataloğu bekleniyor. Mevcut eşleştirmeler korunuyor.":"Aramana uygun hediye bulunamadı.");else GiftCards(list,giftPage*12,12,false);
   if(Button(32,501,160,38,"Önceki")){focusedInput=0;giftPage=Math.Max(0,giftPage-1);}Label(204,502,480,32,(giftPage+1)+" / "+Math.Max(1,(list.Count+11)/12)+"  ·  "+list.Count+" hediye",smallStyle);if(Button(706,501,160,38,"Sonraki")){focusedInput=0;giftPage=Math.Min(Math.Max(0,(list.Count-1)/12),giftPage+1);}}
  static IntPtr hudCountStyle,hudInfoStyle,hudCaptionStyle,hudBrandStyle,bellyStyle,bellyTitleStyle,growthInfoStyle,roundedDraw,winNumberStyle,winTitleStyle,winNoteStyle;
  static readonly CultureInfo hudCulture=CultureInfo.GetCultureInfo("tr-TR");
  static void Rounded(float x,float y,float w,float h,float radius,float r,float g,float b,float alpha){
   if(eventType!=7||w<=0||h<=0)return;
   if(roundedDraw==IntPtr.Zero)roundedDraw=N.Exact(gui,"DrawTexture","UnityEngine.Rect","UnityEngine.Texture","UnityEngine.ScaleMode","System.Boolean","System.Single","UnityEngine.Color","System.Single","System.Single");
   N.Static(gui,"set_color",Floats(1,1,1,1));
   N.Invoke(roundedDraw,IntPtr.Zero,Rect(x,y,w,h),A.Ref(white),A.I(0),A.B(true),A.F(0),Floats(r,g,b,alpha),A.F(0),A.F(Math.Min(radius,Math.Min(w,h)*.5f)*scale));
  }
  static void BellyHud(float sw,float sh){
   scale=Math.Min(1,Math.Min((sw-20)/380f,sh/230f));ox=(sw-380*scale)/2;oy=sh-172*scale;
   if(bellyStyle==IntPtr.Zero){bellyStyle=Style(14,IntPtr.Zero,false);bellyTitleStyle=Style(18,IntPtr.Zero,false);growthInfoStyle=Style(11,IntPtr.Zero,false);foreach(var s in new[]{bellyStyle,bellyTitleStyle,growthInfoStyle})N.Call(s,"set_alignment",A.I(4));SetColor(N.Call(bellyTitleStyle,"get_normal"),"set_textColor",1f,.71f,.28f,1);}
   N.Call(bellyStyle,"set_fontSize",A.I(Math.Max(9,(int)(14*scale))));N.Call(bellyTitleStyle,"set_fontSize",A.I(Math.Max(12,(int)(18*scale))));
   N.Call(growthInfoStyle,"set_fontSize",A.I(Math.Max(8,(int)(11*scale))));
   long stored=Math.Max(0L,AntDigestion.Stored),remaining=Math.Max(0L,AntDigestion.DumpRemaining);int capacity=Math.Max(1,AntDigestion.Capacity);bool emptying=AntDigestion.IsEmptying;
   bool full=stored>=capacity;float glow=full?.72f+.16f*(float)Math.Sin(U.Time*4):.50f;
   Rounded(2,4,380,160,15,0,0,0,.16f);Rounded(0,0,380,160,15,.35f,.34f,.42f,glow);Rounded(1,1,378,158,14,.12f,.10f,.15f,.95f);
   Label(8,5,364,26,"GÖBEK",bellyTitleStyle);
   Label(8,31,364,22,stored.ToString("N0",hudCulture)+" / "+capacity.ToString("N0",hudCulture)+" meyve",bellyStyle);
   Rounded(16,59,348,10,5,.25f,.22f,.29f,1);float fill=(float)Math.Max(0,Math.Min(1,(double)stored/capacity));if(fill>0)Rounded(16,59,Math.Max(10,348*fill),10,5,.43f,.80f,.20f,1);
   string status=emptying?"Boşaltılıyor…":full?"GÖBEĞİN DOLDU · SAĞ TIKLA BOŞALT":stored==0?"Meyve topla · Dolunca sağ tıkla boşalt":"Doluluk %"+(fill*100).ToString("0",hudCulture)+" · Sağ tıkla boşalt";
   Label(6,76,368,24,status,bellyStyle);
   long total=Math.Max(0L,AntDigestion.TotalEaten),step=AntProgression.FatStepFruit,progress=total%step;
   Label(8,102,364,23,"SIRADAKİ BÜYÜME · +%5",bellyTitleStyle);
   Rounded(16,128,348,8,4,.25f,.22f,.29f,1);float growth=(float)progress/step;if(growth>0)Rounded(16,128,Math.Max(8,348*growth),8,4,1f,.66f,.25f,1);
   Label(8,138,364,18,progress.ToString("N0",hudCulture)+" / "+step.ToString("N0",hudCulture)+"  ·  Toplam yenen: "+total.ToString("N0",hudCulture),growthInfoStyle);
  }
  static void WinHud(float sw,float sh){
   var win=AntWin.Progress;Label(12,78,104,23,"TikMnG",hudBrandStyle);
   Label(118,79,208,22,"WIN  "+win.Wins.ToString("N0",hudCulture)+" / "+win.Target.ToString("N0",hudCulture),hudInfoStyle);
   Rounded(14,103,312,3,1.5f,.25f,.22f,.29f,1);if(win.Fraction>0)Rounded(14,103,Math.Max(3,312*win.Fraction),3,1.5f,.43f,.80f,.20f,1);
  }
  static void FruitBadge(float x,float y,float size,float r,float g,float b){
   Rounded(x+size*.46f,y,size*.07f,size*.20f,3,.46f,.28f,.10f,1);
   Rounded(x+size*.52f,y-size*.01f,size*.30f,size*.14f,size*.07f,.43f,.81f,.22f,1);
   Rounded(x,y+size*.16f,size,size*.84f,size*.34f,r,g,b,1);
   Rounded(x+size*.10f,y+size*.30f,size*.065f,size*.28f,size*.035f,1f,.88f,.55f,.65f);
  }
  static void WinCountdown(float sw,float sh){
   var win=AntWin.Progress;bool award=win.Celebration>0;if(eventType!=7||!win.IsCounting&&!award)return;
   float sx=ox,sy=oy,ss=scale;scale=Math.Max(.1f,Math.Min(1,Math.Min((sw-28)/440f,(sh-50)/330f)));ox=(sw-440*scale)*.5f;oy=(sh-330*scale)*.5f;
   if(winNumberStyle==IntPtr.Zero){winNumberStyle=Style(92,IntPtr.Zero,false);winTitleStyle=Style(20,IntPtr.Zero,false);winNoteStyle=Style(14,IntPtr.Zero,false);foreach(var s in new[]{winNumberStyle,winTitleStyle,winNoteStyle})N.Call(s,"set_alignment",A.I(4));N.Call(winNumberStyle,"set_fontStyle",A.I(1));N.Call(winTitleStyle,"set_fontStyle",A.I(1));}
   string digits=award?win.AwardText:win.DisplaySeconds.ToString(CultureInfo.InvariantCulture);
   N.Call(winNumberStyle,"set_fontSize",A.I(Math.Max(16,(int)(Math.Min(88,190f/Math.Max(2,digits.Length))*scale))));N.Call(winTitleStyle,"set_fontSize",A.I(Math.Max(11,(int)(20*scale))));N.Call(winNoteStyle,"set_fontSize",A.I(Math.Max(9,(int)(14*scale))));
   Rounded(1,5,440,330,30,0,0,0,.15f);Rounded(0,0,440,330,30,.51f,.57f,.36f,.8f);Rounded(1,1,438,328,29,.065f,.105f,.09f,.95f);
   Rounded(193,17,54,3,1.5f,.74f,.79f,.49f,1);
   Label(20,31,400,29,award?(win.CelebrationDelta<0?"WIN GÜNCELLENDİ":"HASAT TAMAMLANDI"):"SON HASAT",winTitleStyle);
   Rounded(129,80,182,182,91,.23f,.32f,.22f,1);Rounded(133,84,174,174,87,.085f,.14f,.11f,1);
   for(int i=0;i<10;i++){double angle=-Math.PI*.5+i*Math.PI*.2;bool active=award||i<win.DisplaySeconds;float px=220+(float)Math.Cos(angle)*105,py=171+(float)Math.Sin(angle)*105;Rounded(px-4,py-4,8,8,4,active?.68f:.22f,active?.83f:.29f,active?.34f:.24f,1);}
   FruitBadge(52,151,40,1f,.48f,.12f);FruitBadge(351,151,37,.65f,.80f,.22f);
   SetColor(N.Call(winNumberStyle,"get_normal"),"set_textColor",1f,.96f,.79f,1);Label(125,103,190,130,digits,winNumberStyle);
   Label(20,276,400,27,award?(win.CelebrationDelta<0?"WIN AZALDI":"WIN KAZANDIN"):"BAHÇEYİ TEMİZ TUT",winTitleStyle);
   Label(20,303,400,22,award?win.Wins+" / "+win.Target+" WIN":"Meyve gelirse geri sayım iptal olur",winNoteStyle);
   ox=sx;oy=sy;scale=ss;
  }
  static void Hud(float sw,float sh){
   // Carrot NativeUi: Scale=1.5, Rect(counterPlate,width/2-155,15,310,131).
   scale=Math.Min(1.0f,Math.Min((sw-20)/340f,sh/170f));ox=(sw-340*scale)/2;oy=Math.Max(48,Math.Min(96,sh*.10f));
   if(hudCountStyle==IntPtr.Zero){hudCountStyle=Style(36,IntPtr.Zero,false);hudInfoStyle=Style(13,IntPtr.Zero,false);hudCaptionStyle=Style(15,IntPtr.Zero,false);hudBrandStyle=Style(18,IntPtr.Zero,false);
    foreach(var s in new[]{hudCountStyle,hudInfoStyle,hudCaptionStyle,hudBrandStyle})N.Call(s,"set_alignment",A.I(4));
    SetColor(N.Call(hudInfoStyle,"get_normal"),"set_textColor",1f,.82f,.47f,1);SetColor(N.Call(hudCaptionStyle,"get_normal"),"set_textColor",1f,.71f,.28f,1);}
   N.Call(hudCountStyle,"set_fontSize",A.I(Math.Max(12,(int)(36*scale))));N.Call(hudCaptionStyle,"set_fontSize",A.I(Math.Max(10,(int)(15*scale))));N.Call(hudInfoStyle,"set_fontSize",A.I(Math.Max(9,(int)(13*scale))));N.Call(hudBrandStyle,"set_fontSize",A.I(Math.Max(10,(int)(18*scale))));
   Rounded(2,4,340,108,16,0,0,0,.16f);Rounded(0,0,340,108,16,.35f,.34f,.42f,.50f);Rounded(1,1,338,106,15,.12f,.10f,.15f,.95f);
   // Fruit silhouette uses only the existing native white texture.
   Fill(37,23,5,15,.55f,.34f,.15f);Rounded(42,21,21,10,5,.45f,.87f,.18f,1);Rounded(18,37,45,44,17,1f,.43f,.06f,1);Rounded(24,43,6,21,3,1f,.72f,.20f,1);
   long remaining=AntGame.Remaining,waiting=AntNativeFood.Waiting;
   Label(76,7,250,44,Math.Max(0L,remaining+AntNativeFood.PendingAdd).ToString("N0",hudCulture),hudCountStyle);
   Label(76,49,250,23,AntNativeFood.IsPreparing?"MEYVELER YERLEŞİYOR…":"KALAN MEYVE",hudCaptionStyle);
   WinHud(sw,sh);
   // Separate invitation card, using the same native rounded draw as the counter.
   Rounded(50,118,240,36,12,.35f,.34f,.42f,.50f);Rounded(51,119,238,34,11,.12f,.10f,.15f,.95f);
   Label(56,122,228,27,"KATIL yaz, böcek ol",hudCaptionStyle);
   BellyHud(sw,sh);
   WinCountdown(sw,sh);
  }
  static void Panel(float sw,float sh){scale=Math.Min(1,Math.Min((sw-16)/900f,(sh-16)/620f));scale=Math.Max(.1f,scale);ox=(sw-900*scale)/2;oy=(sh-620*scale)/2;int size=Math.Max(11,(int)(16*scale));if(fontSize!=size){fontSize=size;N.Call(labelStyle,"set_fontSize",A.I(size));N.Call(smallStyle,"set_fontSize",A.I(Math.Max(10,size-2)));N.Call(titleStyle,"set_fontSize",A.I(Math.Max(15,(int)(25*scale))));foreach(var s in new[]{buttonStyle,activeStyle,inputStyle})N.Call(s,"set_fontSize",A.I(size));}
   Box(0,0,900,620);Fill(0,0,900,620,.12f,.075f,.22f);Fill(0,0,900,52,.96f,.48f,.12f);SetColor(N.Call(titleStyle,"get_normal"),"set_textColor",.17f,.06f,.25f,1);Label(18,8,470,36,"TikMnG",titleStyle);SetColor(N.Call(titleStyle,"get_normal"),"set_textColor",1f,.97f,.90f,1);if(Button(505,7,232,38,"Oyun Ayarları")){AntShell.ToggleSettings();return;}if(Button(760,7,122,38,"Kapat · B")){SetOpen(false);return;}
   // Picker replaces its content area; background controls are never interactive through it.
   if(picker==0){Label(18,67,130,32,"Yayın hesabı");Field(151,65,413,ref account,32);if(Button(575,63,135,38,"Bağlan"))Connect();if(Button(722,63,160,38,"Bağlantıyı Kes")){Request("disconnect","");notice="Bağlantıyı kesme isteği gönderildi.";}}
   else{Label(18,65,860,32,"Yayın hesabı: "+account);}
   for(int i=0;i<tabs.Length;i++){float x=18+i*218,w=210;if(picker==0){if(Button(x,115,w,38,tabs[i],tab==i)){focusedInput=0;selectAll=false;tab=i;confirmRound=confirmWins=false;}}else Label(x,115,w,38,tabs[i],smallStyle);}
   if(picker==1)ActionPicker();else if(picker==2)GiftPicker();else if(tab==0)GiftsTab();else if(tab==1)InteractionsTab();else if(tab==2)TestsTab();else WinTab();
   if(!IsOpen)return;
   if(picker==0){
    Label(474,550,102,32,"Çekme sesi",smallStyle);
    if(Button(577,554,34,28,"−"))AntVacuumEffects.SetVolume(AntVacuumEffects.Volume-10);
    Label(611,554,52,28,"%"+AntVacuumEffects.Volume,smallStyle);
    if(Button(666,554,34,28,"+"))AntVacuumEffects.SetVolume(AntVacuumEffects.Volume+10);
    if(tab<2&&Button(18,550,260,38,"Eylemleri Kaydet"+(dirty?" *":""),true))Save();
    if(Button(711,550,171,38,AntShell.HasStarted?"Oyuna dön":"Girişe dön"))SetOpen(false);
   }Label(283,550,190,38,notice,smallStyle);Label(18,591,864,23,bridge,smallStyle);
  }
  static IntPtr homeImage,homeBrand,homeTitle,homeButton,homeNote;static bool homeImageTried;
  static bool HomeButton(float y,string text,bool primary){
   Rounded(33,y+3,354,57,15,.15f,.25f,.07f,.15f);
   Rounded(32,y,354,57,15,primary?.28f:.99f,primary?.48f:.98f,primary?.12f:.90f,1);
   SetColor(N.Call(homeButton,"get_normal"),"set_textColor",primary?1f:.20f,primary?1f:.29f,primary?.95f:.12f,1);
   bool clicked=Hit(ButtonId(32,y),32,y,354,57);PaintButton(32,y,354,57,text,homeButton);return clicked;
  }
  static void Home(float sw,float sh){
   scale=1;ox=oy=0;Fill(0,0,sw,sh,.70f,.88f,.78f);
   if(homeImage!=IntPtr.Zero&&N.RefField(homeImage,"m_CachedPtr")==IntPtr.Zero){NativeImages.Release(homeImage);homeImage=IntPtr.Zero;homeImageTried=false;}
   if(!homeImageTried&&eventType==7){homeImageTried=true;try{homeImage=NativeImages.LoadMenu(Path.Combine(Path.GetDirectoryName(typeof(AntMenu).Assembly.Location),"TikMnGAssets","menu-garden-v1.png"));N.Log("ANT_HOME_ART_READY");}catch(Exception e){N.Log("Home art: "+e.Message);}}
   if(homeImage!=IntPtr.Zero){const float ratio=1672f/940f;float w=Math.Max(sw,sh*ratio),h=w/ratio;Texture((sw-w)/2,(sh-h)/2,w,h,homeImage);}
   scale=Math.Max(.15f,Math.Min(1.35f,Math.Min((sw-28)/440f,(sh-36)/454f)));ox=sw>=900*scale?sw*.075f:(sw-420*scale)/2;oy=(sh-454*scale)/2;
   if(homeTitle==IntPtr.Zero){homeBrand=Style(18,IntPtr.Zero,false);homeTitle=Style(42,IntPtr.Zero,false);homeButton=Style(21,IntPtr.Zero,false);homeNote=Style(13,IntPtr.Zero,false);foreach(var s in new[]{homeBrand,homeTitle,homeButton,homeNote})N.Call(s,"set_alignment",A.I(4));N.Call(homeTitle,"set_fontStyle",A.I(1));N.Call(homeButton,"set_fontStyle",A.I(1));}
   N.Call(homeBrand,"set_fontSize",A.I(Math.Max(12,(int)(18*scale))));N.Call(homeTitle,"set_fontSize",A.I(Math.Max(24,(int)(42*scale))));N.Call(homeButton,"set_fontSize",A.I(Math.Max(14,(int)(21*scale))));N.Call(homeNote,"set_fontSize",A.I(Math.Max(9,(int)(13*scale))));
   SetColor(N.Call(homeBrand,"get_normal"),"set_textColor",.27f,.43f,.13f,1);SetColor(N.Call(homeTitle,"get_normal"),"set_textColor",.19f,.28f,.10f,1);SetColor(N.Call(homeNote,"get_normal"),"set_textColor",.32f,.37f,.23f,1);
   Rounded(4,7,420,454,27,.10f,.22f,.07f,.14f);Rounded(0,0,420,454,26,1f,.99f,.92f,.94f);
   Label(24,25,372,31,"TikMnG",homeBrand);Label(10,64,400,62,"Böcek Bahçesi",homeTitle);
   Rounded(159,138,102,4,2,.92f,.61f,.20f,1);
   bool active=N.Bool(N.Static(gui,"get_enabled"));N.Static(gui,"set_enabled",A.B(AntShell.Ready));if(HomeButton(178,"Oyna",true))AntShell.Play();N.Static(gui,"set_enabled",A.B(active));
   if(HomeButton(251,"Yayına bağlan",false))AntShell.OpenLive();
   if(HomeButton(324,"Ayarlar",false))AntShell.OpenSettings();
   Label(18,402,384,30,AntShell.Ready?"":"Bahçe hazırlanıyor…",homeNote);
  }
  public static void Draw(){if(DateTime.UtcNow<retryNative)return;byte[] color=null,background=null,ink=null,matrix=null;bool enabled=true,captured=false;
   try{if(AntShell.SettingsOpen)return;InitNative();Load();Poll();if(dirty&&DateTime.UtcNow>=draftAt)FlushDraft();
    color=N.CopyUnboxed(N.Static(gui,"get_color"),16);background=N.CopyUnboxed(N.Static(gui,"get_backgroundColor"),16);ink=N.CopyUnboxed(N.Static(gui,"get_contentColor"),16);matrix=N.CopyUnboxed(N.Static(gui,"get_matrix"),64);enabled=N.Bool(N.Static(gui,"get_enabled"));captured=true;
    N.Static(gui,"set_color",Floats(1,1,1,1));N.Static(gui,"set_backgroundColor",Floats(1,1,1,1));N.Static(gui,"set_contentColor",Floats(1,1,1,1));N.Static(gui,"set_enabled",A.B(true));N.Static(gui,"set_matrix",Floats(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1));
    currentEvent=N.Static(GuiType("Event"),"get_current");eventType=N.Int(N.Call(currentEvent,"get_type"));pointerUsed=false;
    // Absolute-layout UI has no GUILayout pass. Do not create native controls
    // or mutate focus on Layout/Used; paint and pointer routing stay separate.
    if(eventType!=0&&eventType!=1&&eventType!=4&&eventType!=5&&eventType!=7)return;
    if(eventType==0||eventType==1){var point=N.CopyUnboxed(N.Call(currentEvent,"get_mousePosition"),8);mouseX=BitConverter.ToSingle(point,0);mouseY=BitConverter.ToSingle(point,4);mouseButton=N.Int(N.Call(currentEvent,"get_button"));if(eventType==0)pressedControl=null;}
    if(eventType==4&&N.Int(N.Call(currentEvent,"get_keyCode"))==27){AntShell.Escape();N.Call(currentEvent,"Use");eventType=12;if(AntShell.SettingsOpen)return;}
    // Fast taps may occur entirely between two native frames. Route them
    // through the same physical-key latch, never through a second toggle.
    if((eventType==4||eventType==5)&&N.Int(N.Call(currentEvent,"get_keyCode"))==98&&(eventType==5||!IsEditing)){AntGame.MenuBEvent(eventType==4);N.Call(currentEvent,"Use");eventType=12;}
    if(eventType==4||eventType==5){int levelKey=N.Int(N.Call(currentEvent,"get_keyCode"));if((levelKey==49||levelKey==50)&&(eventType==5||!IsEditing)){AntGame.LevelKeyEvent(levelKey==49?1:2,eventType==4);N.Call(currentEvent,"Use");eventType=12;}}
    nativeEventInput=IsEditing&&eventType==4;
    if(nativeEventInput){inputKey=N.Int(N.Call(currentEvent,"get_keyCode"));inputCharacter=(char)Marshal.ReadInt16(N.Unbox(N.Call(currentEvent,"get_character")));inputControl=N.Bool(N.Call(currentEvent,"get_control"));
     // Capture once, before GUI.Button can consume Space / Enter or steal keyboard focus.
     N.Call(currentEvent,"Use");}
    imageBudget=2;float sw=N.Int(N.Static(Core("Screen"),"get_width")),sh=N.Int(N.Static(Core("Screen"),"get_height"));
    if(IsOpen&&loaded)Panel(sw,sh);else if(AntShell.IsOpen)Home(sw,sh);else Hud(sw,sh);
    if(eventType==0&&!pointerUsed){focusedInput=0;selectAll=false;}
    if(eventType==1)pressedControl=null;
    nativeEventInput=false;
    lastDrawError=null;
   }catch(Exception e){notice=e.Message;if(lastDrawError!=e.Message){N.Log("AntMenu: "+e);lastDrawError=e.Message;}if(!nativeReady)retryNative=DateTime.UtcNow.AddSeconds(3);}
   finally{if(captured){N.Static(gui,"set_color",A.Bytes(color));N.Static(gui,"set_backgroundColor",A.Bytes(background));N.Static(gui,"set_contentColor",A.Bytes(ink));N.Static(gui,"set_matrix",A.Bytes(matrix));N.Static(gui,"set_enabled",A.B(enabled));}}
  }
 }
}

