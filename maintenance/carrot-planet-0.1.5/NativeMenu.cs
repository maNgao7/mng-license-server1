using System;
using System.IO;
using System.Text.Json;
using System.Collections.Generic;
using N=TikMnG.Carrot.NativeRuntime;
using A=TikMnG.Carrot.NativeRuntime.Arg;
using U=TikMnG.Carrot.NativeUi;
namespace TikMnG.Carrot {
 public static class NativeMenu {
  public sealed class Gift {public string id{get;set;}public string name{get;set;}public int coins{get;set;} }
  public sealed class Rule {internal string draftAmount;public string giftId{get;set;}public string action{get;set;}public int amount{get;set;} }
  static readonly string[] actions={"plant","collect","upgrade_tool","downgrade_tool","helper_timed","creature","plant_creature","big_helper_timed","giant_helper_timed","prison","prison_release","fart_small","fart_big"};
  static readonly string[] names={"Havuç Dik","Havuç Sil","Aleti Yükselt","Aleti Düşür","Yardımcı Çağır","Patlayan Havuç","Havuç Dik + Patlat","Büyük Yardım Robotu","Dev Yardım Robotu","Hapse At","Hapisten Kurtar","Küçük Osuruk","Büyük Osuruk"};
  static List<Gift> gifts=new List<Gift>(),filtered=new List<Gift>();static List<Rule> rules=new List<Rule>();static bool usernameSeeded;
  static JsonElement interactions;static readonly bool[] interactionEnabled={false,false};static readonly int[] interactionActions={6,6};static readonly IntPtr[] interactionButtons=new IntPtr[2],interactionLabels=new IntPtr[2],interactionAmounts=new IntPtr[2],interactionUnits=new IntPtr[2];static IntPtr likeThreshold;static int page,rulePage,editingGift=-1,editingAction=-1,testAction,tick;static bool tests,engagement,picking,selecting;static string assets,searchText="";static DateTime catalogStamp;
  static IntPtr toolPreviewLabel;static long lastToolWheel;static IntPtr restoreDefaults,saveButton,panel,actionsPane,testPane,engagementPane,picker,actionPicker,search,pageLabel,rulePageLabel,empty,username,testAmount,testLabel,testActionLabel,targetWins;
  static bool viewerJoinEnabled=true;static int viewerJoinSavedSeconds=60;static string viewerJoinLoadError;
  static IntPtr viewerJoinButton,viewerJoinMinutes,viewerJoinSeconds;
  static readonly List<IntPtr> rowRoots=new List<IntPtr>(),rowActions=new List<IntPtr>(),rowImages=new List<IntPtr>(),rowGifts=new List<IntPtr>(),rowAmounts=new List<IntPtr>(),rowUnits=new List<IntPtr>();
  static readonly List<IntPtr> giftCards=new List<IntPtr>(),giftImages=new List<IntPtr>(),giftNames=new List<IntPtr>(),giftCoins=new List<IntPtr>();
  static readonly List<IntPtr> rowTextures=new List<IntPtr>(),pageTextures=new List<IntPtr>();
  public static IntPtr Status {get;private set;}
  public static int RuleCount {get{return rules.Count;}}
  static string Read(IntPtr e){return N.ReadText(N.Call(e,"get_value"));}static void Text(IntPtr e,string s){N.Call(e,"set_text",A.String(s));}
  static IntPtr Button(IntPtr parent,string text,float x,float y,float w,Action callback,Func<bool> when){var b=U.Button(parent,text,x,y,w,callback);U.ClickWhen(b,when);return b;}
  static bool ActionsVisible(){return !tests&&!engagement&&!picking&&!selecting;}static bool TestsVisible(){return tests&&!picking&&!selecting;}
  static int Maximum(int index){return index==2||index==3?11:Timed(index)?3600:index==5?1:index==11||index==12?1000:1000000;}
  static string Unit(int index){return index==2||index==3?"kademe":Timed(index)?"saniye":index==5||index==11||index==12?"kez":"havuç";}
  static bool Timed(int index){return index==4||index==7||index==8||index==9||index==10;}
  // Helpers default to 30 seconds; prison and partial release default to 1 second.
  static int DefaultAmount(int index,int carrots){return index==4||index==7||index==8?30:index>=2&&index!=6?1:carrots;}
  static void SaveTarget(){int value;if(!TryQuantity(Read(targetWins),out value)||value<1)throw new Exception("WIN hedefi pozitif bir tam sayı olmalı.");RoundSettings.SetTarget(value);Notify("WIN hedefi kaydedildi: "+RoundSettings.TargetWins);}
  static void Connect(){
   string name=Read(username).Trim();
   if(name.StartsWith("@"))name=name.Substring(1);
   if(!System.Text.RegularExpressions.Regex.IsMatch(name,@"^[A-Za-z0-9_.]{2,32}$")){
    U.FocusNext(username);
    Notify(name.Length==0?"Yayın hesabına TikTok kullanıcı adını yaz.":"Kullanıcı adı 2–32 karakter olmalı. Harf, rakam, nokta veya alt çizgi kullan.");
    return;
   }
   feedbackUntil=DateTime.MinValue;GameControl.Enqueue("connect",0,name.ToLowerInvariant());
  }
  static void SeedUsername(){
   if(usernameSeeded||username==IntPtr.Zero)return;
   if(!string.IsNullOrWhiteSpace(Read(username))){usernameSeeded=true;return;}
   string file=Path.Combine(Path.GetDirectoryName(typeof(NativeMenu).Assembly.Location),"control","bridge-status.json");
   try{if(!File.Exists(file)||new FileInfo(file).Length>262144)return;using(var doc=JsonDocument.Parse(File.ReadAllText(file))){JsonElement value;if(doc.RootElement.TryGetProperty("username",out value)&&value.ValueKind==JsonValueKind.String){string name=value.GetString();if(!string.IsNullOrWhiteSpace(name)&&name.Length<=100){N.Call(username,"set_value",A.String(name));usernameSeeded=true;}}}}catch(Exception e){N.Log("Username context unavailable: "+e.Message);}
  }
  static string RulePath(){return Path.Combine(U.DataRoot,"tikmng-actions-v1.json");}
  static void LoadViewerJoin(){
   viewerJoinEnabled=true;viewerJoinSavedSeconds=60;viewerJoinLoadError=null;
   try{if(File.Exists(RulePath()))using(var d=JsonDocument.Parse(File.ReadAllText(RulePath()))){
    JsonElement join;if(!d.RootElement.TryGetProperty("viewerJoin",out join))return;
    JsonElement enabled,seconds;int duration;
    if(join.ValueKind!=JsonValueKind.Object||!join.TryGetProperty("enabled",out enabled)||
     (enabled.ValueKind!=JsonValueKind.True&&enabled.ValueKind!=JsonValueKind.False)||!join.TryGetProperty("seconds",out seconds)||
     seconds.ValueKind!=JsonValueKind.Number||!seconds.TryGetInt32(out duration)||duration<1||duration>3600)
     throw new Exception("Katıl ayarı geçersiz; açık/kapalı ve süreyi yeniden seçin.");
    viewerJoinEnabled=enabled.GetBoolean();viewerJoinSavedSeconds=duration;
   }}catch(Exception e){viewerJoinEnabled=false;viewerJoinLoadError=e.Message;N.Log("Saved viewer join: "+e.Message);}
  }
  static void SeedDefaults(){
   string file=RulePath();if(File.Exists(file))return;
   string bundled=Path.Combine(Path.GetDirectoryName(typeof(NativeMenu).Assembly.Location),"TikMnGAssets","default-actions-v1.json");
   string contents=File.ReadAllText(bundled);using(var d=JsonDocument.Parse(contents)){if(d.RootElement.GetProperty("schema").GetInt32()!=1||d.RootElement.GetProperty("rules").GetArrayLength()==0)throw new Exception("Başlangıç eylemleri geçersiz.");}
   Directory.CreateDirectory(U.DataRoot);string tmp=file+"."+Guid.NewGuid().ToString("N")+".tmp";
   try{File.WriteAllText(tmp,contents);try{File.Move(tmp,file);}catch(IOException){if(!File.Exists(file))throw;}}finally{if(File.Exists(tmp))File.Delete(tmp);}
  }
  static void RestoreEmptyDefaults(){
   if(rules.Count!=0)throw new Exception("Mevcut eylemler korunuyor.");
   string file=Path.Combine(Path.GetDirectoryName(typeof(NativeMenu).Assembly.Location),"TikMnGAssets","default-actions-v1.json");
   List<Rule> next;using(var d=JsonDocument.Parse(File.ReadAllText(file)))next=JsonSerializer.Deserialize<List<Rule>>(d.RootElement.GetProperty("rules").GetRawText());
   if(next==null||next.Count==0)throw new Exception("Hazır eylemler okunamadı.");
   foreach(var r in next)if(Find(r.giftId)==null||Array.IndexOf(actions,r.action)<0)throw new Exception("Hazır eylem kataloğa uymuyor.");
   rules=next;rulePage=0;RenderRows();Save();
  }
  static DateTime feedbackUntil;
  public static bool ShowingFeedback {get{return DateTime.UtcNow<feedbackUntil;}}
  internal static void Notify(string value){feedbackUntil=DateTime.UtcNow.AddSeconds(4);Text(Status,value);N.Log(value);}
  static void Load(){
   assets=Path.Combine(Path.GetDirectoryName(typeof(NativeMenu).Assembly.Location),"TikMnGAssets");
   SeedDefaults();
   LoadViewerJoin();
   try{gifts=JsonSerializer.Deserialize<List<Gift>>(File.ReadAllText(Path.Combine(assets,"gifts.json")))??new List<Gift>();var seen=new HashSet<string>();gifts.RemoveAll(g=>g==null||string.IsNullOrEmpty(g.id)||!seen.Add(g.id));}catch(Exception e){N.Log("Gift catalog: "+e.Message);}
   using(var d=JsonDocument.Parse("{\"like\":{\"enabled\":false,\"threshold\":100,\"action\":\"collect\",\"amount\":1},\"follow\":{\"enabled\":false,\"action\":\"plant\",\"amount\":10}}"))interactions=d.RootElement.Clone();
   try{if(File.Exists(RulePath()))using(var d=JsonDocument.Parse(File.ReadAllText(RulePath()))){if(d.RootElement.GetProperty("schema").GetInt32()!=1)throw new Exception("Ayar sürümü desteklenmiyor.");rules=JsonSerializer.Deserialize<List<Rule>>(d.RootElement.GetProperty("rules").GetRawText())??new List<Rule>();JsonElement i;if(d.RootElement.TryGetProperty("interactions",out i))interactions=i.Clone();}}catch(Exception e){N.Log("Saved gift rules: "+e.Message);rules.Clear();}foreach(var r in rules)if(r.action=="helper"){r.action="helper_timed";r.amount=30;}rules.RemoveAll(r=>Array.IndexOf(actions,r.action)<0);for(int t=0;t<2;t++){JsonElement item;if(interactions.TryGetProperty(t==0?"like":"follow",out item)){interactionEnabled[t]=item.GetProperty("enabled").GetBoolean();string action=item.GetProperty("action").GetString();if(action=="helper")action="helper_timed";int at=Array.IndexOf(actions,action);interactionActions[t]=at<0?6:at;if(at<0)interactionEnabled[t]=false;}}
  }

  static void BuildInteractions(){
   U.Label(engagementPane,"Beğeni ve takip geldiğinde ne olsun?",12,0,840,35,21);
   U.Label(engagementPane,"Havuç Dik + Patlat: seçtiğin miktarı diker, yanında bir patlayan havuç çağırır.",12,36,840,34,14);
   for(int t=0;t<2;t++){int slot=t;float y=75+t*90;U.Label(engagementPane,t==0?"BEĞENİ":"TAKİP",12,y,180,26,15);interactionButtons[t]=Button(engagementPane,interactionEnabled[t]?"Açık":"Kapalı",12,y+32,115,delegate(){interactionEnabled[slot]=!interactionEnabled[slot];Text(interactionButtons[slot],interactionEnabled[slot]?"Açık":"Kapalı");},()=>engagement&&!selecting&&!picking);interactionLabels[t]=Button(engagementPane,names[interactionActions[t]]+" ▾",142,y+32,330,delegate(){OpenActions(-10-slot);},()=>engagement&&!selecting&&!picking);int amount=t==0?1:10;JsonElement item;if(interactions.TryGetProperty(t==0?"like":"follow",out item))amount=item.GetProperty("amount").GetInt32();interactionAmounts[t]=U.Input(engagementPane,amount.ToString(),490,y+34,140);interactionUnits[t]=U.Label(engagementPane,Unit(interactionActions[t]),642,y+34,210,30,14);}
   int threshold=100;JsonElement like;if(interactions.TryGetProperty("like",out like))threshold=like.GetProperty("threshold").GetInt32();U.Label(engagementPane,"Her kaç beğenide?",12,254,245,30,16);likeThreshold=U.Input(engagementPane,threshold.ToString(),270,252,160);
   U.Label(engagementPane,"Sohbete katıl",12,305,180,30,17);
   viewerJoinButton=Button(engagementPane,viewerJoinEnabled?"Açık":"Kapalı",202,302,100,delegate(){viewerJoinEnabled=!viewerJoinEnabled;viewerJoinLoadError=null;Text(viewerJoinButton,viewerJoinEnabled?"Açık":"Kapalı");},()=>engagement&&!selecting&&!picking);
   U.Label(engagementPane,"Dakika",340,305,75,30,15);viewerJoinMinutes=U.Input(engagementPane,(viewerJoinSavedSeconds/60).ToString(),420,304,100);
   U.Label(engagementPane,"Saniye",548,305,75,30,15);viewerJoinSeconds=U.Input(engagementPane,(viewerJoinSavedSeconds%60).ToString(),628,304,100);
   U.Label(engagementPane,viewerJoinLoadError??"İzleyici başına bir tavşan · toplam süre 1–3600 saniye · süre bitince yeniden katılabilir.",12,345,840,24,13);
  }
  static int CaptureViewerJoin(){
   if(viewerJoinMinutes==IntPtr.Zero)return viewerJoinSavedSeconds;
   int minutes,seconds;bool validMinutes=TryQuantity(Read(viewerJoinMinutes),out minutes)&&minutes<=60;
   bool validSeconds=TryQuantity(Read(viewerJoinSeconds),out seconds)&&seconds<=3600;
   long total=(long)minutes*60+seconds;
   if(viewerJoinLoadError!=null){
    if(Read(viewerJoinMinutes)=="1"&&Read(viewerJoinSeconds)=="0"){
     OpenEngagement();U.FocusNext(viewerJoinMinutes);throw new Exception(viewerJoinLoadError);
    }
    viewerJoinLoadError=null;
   }
   if(!validMinutes||!validSeconds||total<1||total>3600){
    if(viewerJoinEnabled){OpenEngagement();U.FocusNext(!validMinutes?viewerJoinMinutes:viewerJoinSeconds);throw new Exception("Katıl süresi toplam 1–3600 saniye olmalı (dakika + saniye).");}
    total=viewerJoinSavedSeconds;
   }
   N.Call(viewerJoinMinutes,"set_value",A.String((total/60).ToString()));N.Call(viewerJoinSeconds,"set_value",A.String((total%60).ToString()));
   return (int)total;
  }
  static void CaptureInteractions(){
   if(likeThreshold==IntPtr.Zero)return;
   int threshold;
   if(!TryQuantity(Read(likeThreshold),out threshold)||threshold<1||threshold>100000){
    if(interactionEnabled[0]){
     OpenEngagement();U.FocusNext(likeThreshold);
     throw new Exception("Beğeni eşiği için 1–100.000 arasında bir sayı girin.");
    }
    threshold=interactions.GetProperty("like").GetProperty("threshold").GetInt32();
    N.Call(likeThreshold,"set_value",A.String(threshold.ToString()));
   }
   var amounts=new int[2];
   for(int t=0;t<2;t++){
    int index=interactionActions[t],value;
    if(!TryQuantity(Read(interactionAmounts[t]),out value)||value<1||value>Maximum(index)){
     if(interactionEnabled[t]){
      OpenEngagement();U.FocusNext(interactionAmounts[t]);
      throw new Exception((t==0?"Beğeni":"Takip")+" eylemi için 1–"+Maximum(index)+" "+Unit(index)+" girin.");
     }
     value=DefaultAmount(index,1000);
     JsonElement saved;
     if(interactions.TryGetProperty(t==0?"like":"follow",out saved)&&saved.GetProperty("action").GetString()==actions[index])
      value=saved.GetProperty("amount").GetInt32();
     N.Call(interactionAmounts[t],"set_value",A.String(value.ToString()));
    }
    amounts[t]=value;
   }
   using(var doc=JsonDocument.Parse(JsonSerializer.Serialize(new{
    like=new{enabled=interactionEnabled[0],threshold=threshold,action=actions[interactionActions[0]],amount=amounts[0]},
    follow=new{enabled=interactionEnabled[1],action=actions[interactionActions[1]],amount=amounts[1]}
   })))interactions=doc.RootElement.Clone();
  }
  static void OpenEngagement(){CaptureRows();U.Display(saveButton,true);tests=false;engagement=true;picking=selecting=false;U.Display(actionsPane,false);U.Display(testPane,false);U.Display(engagementPane,true);U.Display(picker,false);U.Display(actionPicker,false);}
  static bool TryQuantity(string input,out int value){
   string digits=(input??"").Trim();
   if(System.Text.RegularExpressions.Regex.IsMatch(digits,@"^[0-9]{1,3}(?:\.[0-9]{3})+$"))digits=digits.Replace(".","");
   return int.TryParse(digits,System.Globalization.NumberStyles.None,System.Globalization.CultureInfo.InvariantCulture,out value);
  }
  static int Amount(IntPtr input,int index){int value;if(!TryQuantity(Read(input),out value)||value<1||value>Maximum(index))throw new Exception("Miktar 1–"+Maximum(index)+" "+Unit(index)+" arasında olmalı.");return value;}
  // Keep incomplete edits across tabs and pages. Only Save commits amounts.
  static void CaptureRows(){
   for(int i=0;i<rowAmounts.Count;i++){
    int at=rulePage*4+i;
    if(at<rules.Count)rules[at].draftAmount=Read(rowAmounts[i]);
   }
  }
  static IntPtr Image(IntPtr parent,float x,float y,float w,float h){var image=N.New(N.Class("UnityEngine.UIElementsModule.dll","UnityEngine.UIElements","Image"));N.Call(parent,"Add",A.Ref(image));U.Rect(image,x,y,w,h);N.Call(image,"set_scaleMode",A.I(1));return image;}
  static void SetImage(IntPtr image,string id,List<IntPtr> textures,int index){N.Call(image,"set_image",A.Ref(IntPtr.Zero));if(string.IsNullOrEmpty(id))return;try{textures[index]=NativeImages.Load(Path.Combine(assets,"gifts",id+".png"),textures[index]);N.Call(image,"set_image",A.Ref(textures[index]));}catch(Exception e){textures[index]=IntPtr.Zero;N.Log("Gift image unavailable: "+e.Message);}}
  static Gift Find(string id){return gifts.Find(g=>g.id==id);}
  static void RenderRows(){for(int i=0;i<4;i++){int at=rulePage*4+i;bool exists=at<rules.Count;U.Display(rowRoots[i],exists);if(!exists)continue;var r=rules[at];int a=Math.Max(0,Array.IndexOf(actions,r.action));Text(rowActions[i],names[a]+" ▾");var gift=Find(r.giftId);Text(rowGifts[i],gift==null?"Hediye Seç ▾":gift.name+" · "+gift.coins+" coin");SetImage(rowImages[i],r.giftId,rowTextures,i);N.Call(rowAmounts[i],"set_value",A.String(r.draftAmount??r.amount.ToString()));Text(rowUnits[i],Unit(a));}U.Display(empty,rules.Count==0);U.Display(restoreDefaults,rules.Count==0);Text(rulePageLabel,(rulePage+1)+" / "+Math.Max(1,(rules.Count+3)/4));}
  static void Add(){CaptureRows();if(rules.Count>=128)throw new Exception("En fazla 128 hediye eylemi eklenebilir.");rules.Add(new Rule{giftId="",action="plant",amount=100});rulePage=(rules.Count-1)/4;RenderRows();Notify("Yeni satırda eylemi, hediyeyi ve miktarı seç.");}
  static void Save(){CaptureRows();CaptureInteractions();int joinSeconds=CaptureViewerJoin();var seen=new HashSet<string>();for(int i=0;i<rules.Count;i++){var r=rules[i];if(Find(r.giftId)==null){Tab(false);rulePage=i/4;RenderRows();OpenGifts(i);throw new Exception((i+1)+". satırın hediyesini seçin.");}if(!seen.Add(r.giftId)){Tab(false);rulePage=i/4;RenderRows();OpenGifts(i);throw new Exception("Aynı hediye iki satırda olamaz: "+Find(r.giftId).name);}int a=Array.IndexOf(actions,r.action);int value;
    if(a<0)throw new Exception((i+1)+". satırda bir eylem seçin.");
    if(!TryQuantity(r.draftAmount??r.amount.ToString(),out value)||value<1||value>Maximum(a)){
     Tab(false);rulePage=i/4;RenderRows();U.FocusNext(rowAmounts[i%4]);
     throw new Exception((i+1)+". satır için 1–"+Maximum(a)+" "+Unit(a)+" girin.");
    }
    r.amount=value;}
   string file=RulePath(),tmp=file+"."+Guid.NewGuid().ToString("N")+".tmp";File.WriteAllText(tmp,JsonSerializer.Serialize(new{schema=1,rules=rules,interactions=interactions,viewerJoin=new{enabled=viewerJoinEnabled,seconds=joinSeconds}}));if(File.Exists(file))File.Replace(tmp,file,null);else File.Move(tmp,file);viewerJoinSavedSeconds=joinSeconds;GameControl.Enqueue("reload_rules",0,"");Notify("Hediye eylemleri kaydedildi.");}
  static void Tab(bool test){CaptureRows();U.Display(saveButton,!test);engagement=false;tests=test;picking=selecting=false;U.Display(actionsPane,!tests);U.Display(testPane,tests);U.Display(engagementPane,false);U.Display(picker,false);U.Display(actionPicker,false);}
  static void ChooseAction(int a){if(editingAction<=-10){int t=-10-editingAction;
   if(Unit(interactionActions[t])!=Unit(a))N.Call(interactionAmounts[t],"set_value",A.String(DefaultAmount(a,1000).ToString()));
   interactionActions[t]=a;Text(interactionLabels[t],names[a]+" ▾");Text(interactionUnits[t],Unit(a));}else if(editingAction<0){testAction=a;Text(testActionLabel,names[a]+" ▾");Text(testLabel,"Miktar ("+Unit(a)+")");N.Call(testAmount,"set_value",A.String(DefaultAmount(a,100).ToString()));}else if(editingAction<rules.Count){if(rules[editingAction].action!=actions[a]){
    int old=Array.IndexOf(actions,rules[editingAction].action);
    if(old<0||Unit(old)!=Unit(a)){
     rules[editingAction].amount=DefaultAmount(a,100);
     rules[editingAction].draftAmount=null;
    }
    rules[editingAction].action=actions[a];
   }RenderRows();}selecting=false;U.Display(actionPicker,false);}
  static void OpenActions(int at){CaptureRows();editingAction=at;selecting=true;U.Display(actionPicker,true);N.Call(actionPicker,"BringToFront");}
  static void OpenGifts(int at){CaptureRows();editingGift=at;picking=true;U.Display(picker,true);N.Call(picker,"BringToFront");Filter();}
  static void Pick(int slot){int at=page*12+slot;if(at<0||at>=filtered.Count)return;if(editingGift>=0&&editingGift<rules.Count)rules[editingGift].giftId=filtered[at].id;picking=false;U.Display(picker,false);RenderRows();}
  static void Filter(){searchText=Read(search);string q=searchText.Trim();filtered=gifts.FindAll(g=>q.Length==0||(g.name??"").IndexOf(q,StringComparison.CurrentCultureIgnoreCase)>=0||g.id.Contains(q)||g.coins.ToString()==q);page=0;RenderGifts();}
  static void RenderGifts(){for(int i=0;i<12;i++){int at=page*12+i;bool exists=at<filtered.Count;U.Display(giftCards[i],exists);if(!exists)continue;var gift=filtered[at];Text(giftNames[i],gift.name);Text(giftCoins[i],gift.coins+" coin");SetImage(giftImages[i],gift.id,pageTextures,i);}Text(pageLabel,(page+1)+" / "+Math.Max(1,(filtered.Count+11)/12)+"  ·  "+filtered.Count+" hediye");}
  public static IntPtr Build(IntPtr root){Load();panel=U.Box(root,0,0,900,620,.99f);var header=U.Box(panel,0,0,900,52,1);U.Fill(header,.96f,.48f,.12f,1);var title=U.Label(header,"Yayın ve Eylemler",18,8,680,36,25);U.Ink(title,.17f,.06f,.25f);Button(header,"Kapat · B",760,7,122,delegate(){U.ClosePanel();},()=>true);
   U.Label(panel,"Yayın hesabı",18,67,130,32,16);username=U.Input(panel,"",151,65,413);SeedUsername();Button(panel,"Bağlan",575,63,135,Connect,()=>!picking&&!selecting);Button(panel,"Bağlantıyı Kes",722,63,160,delegate(){GameControl.Enqueue("disconnect",0,"");},()=>!picking&&!selecting);
   Button(panel,"Hediyeler",18,115,180,delegate(){Tab(false);},()=>!picking&&!selecting);Button(panel,"Eylem Denemesi",425,115,215,delegate(){Tab(true);},()=>!picking&&!selecting);
   var download=Button(panel,"Hediye Görselini İndir",652,115,230,delegate(){GameControl.Enqueue("download_gift_poster",0,"");},()=>!picking&&!selecting);U.Length(download,"fontSize",21);
   Button(panel,"Beğeni ve Takip",209,115,205,OpenEngagement,()=>!picking&&!selecting);engagementPane=U.Box(panel,14,165,872,370,0);BuildInteractions();actionsPane=U.Box(panel,14,165,872,370,0);testPane=U.Box(panel,14,165,872,370,0);
   U.Label(actionsPane,"Hediyeyi seç, eylemini ve miktarını belirle.",6,0,593,31,16);Button(actionsPane,"+ Yeni Eylem",646,0,212,Add,ActionsVisible);
   U.Label(actionsPane,"EYLEM",12,44,200,22,12);U.Label(actionsPane,"HEDİYE",235,44,335,22,12);U.Label(actionsPane,"MİKTAR",585,44,150,22,12);
   for(int i=0;i<4;i++){int slot=i;var row=U.Box(actionsPane,4,74+i*67,856,59,.7f);rowRoots.Add(row);rowActions.Add(Button(row,"",8,10,207,delegate(){OpenActions(rulePage*4+slot);},()=>ActionsVisible()&&rulePage*4+slot<rules.Count));var giftButton=Button(row,"",225,10,335,delegate(){OpenGifts(rulePage*4+slot);},()=>ActionsVisible()&&rulePage*4+slot<rules.Count);rowImages.Add(Image(giftButton,4,1,36,36));rowGifts.Add(U.Label(giftButton,"Hediye Seç ▾",42,0,288,36,14));rowAmounts.Add(U.Input(row,"100",572,11,118));rowUnits.Add(U.Label(row,"havuç",696,12,91,34,13));Button(row,"×",794,10,51,delegate(){CaptureRows();int at=rulePage*4+slot;if(at<rules.Count)rules.RemoveAt(at);rulePage=Math.Min(rulePage,Math.Max(0,(rules.Count-1)/4));RenderRows();},()=>ActionsVisible()&&rulePage*4+slot<rules.Count);rowTextures.Add(IntPtr.Zero);}
   empty=U.Label(actionsPane,"+ Yeni Eylem ile bir satır ekle.\nHediye, eylem ve miktar aynı satırda görünür.",40,117,790,113,21);
   Button(actionsPane,"Önceki",4,340,132,delegate(){CaptureRows();rulePage=Math.Max(0,rulePage-1);RenderRows();},ActionsVisible);rulePageLabel=U.Label(actionsPane,"",146,342,580,28,14);Button(actionsPane,"Sonraki",728,340,132,delegate(){CaptureRows();rulePage=Math.Min(Math.Max(0,(rules.Count-1)/4),rulePage+1);RenderRows();},ActionsVisible);
   U.Label(testPane,"Oyun içindeki sonucu dene; hediye ayarların değişmez.",8,0,840,42,18);testActionLabel=Button(testPane,"Havuç Dik ▾",18,70,330,delegate(){OpenActions(-1);},TestsVisible);testLabel=U.Label(testPane,"Miktar (havuç)",375,65,440,33,17);testAmount=U.Input(testPane,"100",383,105,200);Button(testPane,"Seçilen Eylemi Dene",18,162,815,delegate(){GameControl.Enqueue(actions[testAction],Amount(testAmount,testAction),"");U.ClosePanel();},TestsVisible);Button(testPane,"‹",18,223,63,delegate(){PreviewTool(-1);},TestsVisible);toolPreviewLabel=U.Label(testPane,"Alet denemesi · 1/12",86,223,665,35,17);Button(testPane,"›",770,223,63,delegate(){PreviewTool(1);},TestsVisible);U.Label(testPane,"Aletleri fare tekerleğiyle tek tek dene.\nDikim yakından başlar, diğer boş alanlara yayılır.\nYardımcılar: varsayılan 30 saniye. Hapis / süre azaltma: 1 saniye.",18,268,815,86,14);
   saveButton=Button(panel,"Eylemleri Kaydet",18,550,260,Save,()=>!tests&&!picking&&!selecting);U.Fill(saveButton,.27f,.59f,.25f,1);U.Label(panel,"WIN hedefi",292,550,108,35,13);targetWins=U.Input(panel,RoundSettings.TargetWins.ToString(),402,552,133);U.Length(targetWins,"fontSize",19);Button(panel,"Hedefi Kaydet",545,550,155,SaveTarget,()=>!picking&&!selecting);Button(panel,"Oyuna Dön",711,550,171,delegate(){U.ClosePanel();},()=>!picking&&!selecting);Status=U.Label(panel,"B · Yayın bağlantısı kapalı",18,591,860,23,13);
   actionPicker=U.Box(panel,95,124,710,416,1);U.Fill(actionPicker,.18f,.09f,.28f,1);U.Label(actionPicker,"Eylemi seç",15,8,680,32,22);for(int i=0;i<names.Length;i++){int at=i,col=i%2,row=i/2;Button(actionPicker,names[i],15+col*350,48+row*43,330,delegate(){ChooseAction(at);},()=>selecting);}Button(actionPicker,"Geri",15,359,680,delegate(){selecting=false;U.Display(actionPicker,false);},()=>selecting);
   picker=U.Box(panel,14,161,872,389,1);U.Fill(picker,.18f,.09f,.28f,1);search=U.Input(picker,"",18,12,560);Button(picker,"Ara",588,10,100,Filter,()=>picking);Button(picker,"Geri",702,10,150,delegate(){picking=false;U.Display(picker,false);},()=>picking);
   for(int i=0;i<12;i++){int slot=i,col=i%4,row=i/4;var card=Button(picker,"",18+col*210,60+row*89,200,delegate(){Pick(slot);},()=>picking);U.Rect(card,18+col*210,60+row*89,200,83);giftCards.Add(card);giftImages.Add(Image(card,76,2,46,46));giftNames.Add(U.Label(card,"",3,48,194,18,12));giftCoins.Add(U.Label(card,"",3,66,194,15,10));pageTextures.Add(IntPtr.Zero);}
   Button(picker,"Önceki",18,340,160,delegate(){page=Math.Max(0,page-1);RenderGifts();},()=>picking);pageLabel=U.Label(picker,"",190,341,480,32,14);Button(picker,"Sonraki",692,340,160,delegate(){page=Math.Min(Math.Max(0,(filtered.Count-1)/12),page+1);RenderGifts();},()=>picking);
   restoreDefaults=Button(actionsPane,"Hazır Eylemleri Yükle",220,208,430,RestoreEmptyDefaults,()=>ActionsVisible()&&rules.Count==0);
   RenderRows();U.Display(engagementPane,false);U.Display(testPane,false);U.Display(picker,false);U.Display(actionPicker,false);return panel;
  }
  public static void QaChoose(string id){if(rules.Count==0)rules.Add(new Rule{giftId="",action="plant",amount=100});editingGift=0;var gift=Find(id);if(gift==null)throw new Exception("Hediye bulunamadı.");filtered=new List<Gift>{gift};page=0;Pick(0);}
  static int PreviewTier {get{return Math.Max(0,Math.Min(11,GameControl.CurrentToolTier));}}
  static void PreviewTool(int direction){GameControl.Enqueue("equip_tier",Math.Max(0,Math.Min(11,PreviewTier+(direction<0?-1:1))),"");}
  static void ToolPreviewTick(){if(!TestsVisible()||toolPreviewLabel==IntPtr.Zero)return;Text(toolPreviewLabel,"Alet denemesi · "+(PreviewTier+1)+"/12 · "+GameControl.CurrentToolName);var mouse=N.Static(N.Class("Unity.InputSystem.dll","UnityEngine.InputSystem","Mouse"),"get_current");if(mouse==IntPtr.Zero)return;var delta=N.CopyUnboxed(N.Call(N.Call(mouse,"get_scroll"),"ReadValue"),8);float amount=BitConverter.ToSingle(delta,4);long now=DateTime.UtcNow.Ticks/TimeSpan.TicksPerMillisecond;if(!float.IsNaN(amount)&&!float.IsInfinity(amount)&&Math.Abs(amount)>.01f&&now-lastToolWheel>=100){lastToolWheel=now;PreviewTool(amount>0?1:-1);}}
  public static void Tick(){ToolPreviewTick();if(picking&&Read(search)!=searchText)Filter();if(++tick%60==0){SeedUsername();var f=Path.Combine(Path.GetDirectoryName(typeof(NativeMenu).Assembly.Location),"control","gift-catalog.json");if(File.Exists(f)&&File.GetLastWriteTimeUtc(f)!=catalogStamp){try{var rows=JsonSerializer.Deserialize<List<Gift>>(File.ReadAllText(f));if(rows!=null&&rows.Count>0){gifts=rows;catalogStamp=File.GetLastWriteTimeUtc(f);}}catch(Exception e){N.Log("Gift catalog update: "+e.Message);}}}}
 }
}
