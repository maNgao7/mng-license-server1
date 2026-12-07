using System;
using System.IO;
using System.Collections.Generic;
using System.Reflection;
using TikMnG.Carrot;

// Executes the presentation sources against an in-memory visual
// hierarchy. No Unity process, native pointer invocation, LIVE or game save IO.
internal static class NativePresentationRegression {
 static int checks;static readonly BindingFlags Private=BindingFlags.Static|BindingFlags.NonPublic;
 static void Check(bool ok,string label){checks++;if(!ok)throw new Exception(label);}
 static object Field(Type type,string name){return type.GetField(name,Private).GetValue(null);}
 static void Set(Type type,string name,object value){type.GetField(name,Private).SetValue(null,value);}
 static object Invoke(Type type,string name,params object[] args){try{return type.GetMethod(name,Private).Invoke(null,args);}catch(TargetInvocationException e){throw e.InnerException;}}
 static NativeRuntime.Node Node(IntPtr value){return NativeRuntime.Nodes[value];}
 static IntPtr Ptr(Type type,string name){return (IntPtr)Field(type,name);}
 static void Reject(Action action,string label){bool rejected=false;try{action();}catch{rejected=true;}Check(rejected,label);}
 static IntPtr Add(IntPtr parent,string kind,string text){var e=NativeRuntime.Make(kind);Node(e).Text=text;NativeRuntime.Call(parent,"Add",NativeRuntime.Arg.Ref(e));return e;}
 static void Round(IntPtr root){
  RoundPresentation.Build(root);var type=typeof(RoundPresentation);IntPtr plate=Ptr(type,"plate"),number=Ptr(type,"number"),title=Ptr(type,"title"),note=Ptr(type,"note"),fill=Ptr(type,"fill");
  int children=Node(root).Children.Count;RoundPresentation.Build(root);Check(Node(root).Children.Count==children,"Build is idempotent");
  foreach(float width in new[]{320f,640f,1280f}){
   for(int second=10;second>=0;second--){RoundPresentation.Tick(true,width,720,second,"countdown",3,15,false);Check(Node(plate).Display,"countdown visible");Check(Node(number).Text==second.ToString(),"only supplied countdown second");Check(Node(plate).X>=0&&Node(plate).X+Node(plate).W<=width,"countdown fits viewport");Check(Node(number).X+Node(number).W<=Node(plate).W,"number fits plate");Check(Node(title).X+Node(title).W<=Node(plate).W,"separate short title fits plate");Check(Node(fill).W>=0&&Node(fill).W<=Node(plate).W-50,"bounded ten-second progress");}
   RoundPresentation.Tick(true,width,720,-1,"waiting",3,15,false);Check(!Node(plate).Display,"planting cancellation hides immediately");
   RoundPresentation.Tick(true,width,720,-1,"win",4,15,true);Check(Node(number).Text=="WIN"&&Node(note).Text.Contains("W 4/15"),"core win state wins over refill presentation");
   RoundPresentation.Tick(true,width,720,-1,"refilling",4,15,true);Check(Node(number).Text=="HAZIRLANIYOR","refill presentation");
   RoundPresentation.Tick(false,width,720,9,"countdown",4,15,false);Check(!Node(plate).Display,"hidden HUD suppresses countdown");
   RoundPresentation.Tick(true,width,720,-1,"blocked",4,15,false);Check(Node(plate).Display&&Node(number).Text=="KONTROL GEREKLİ","blocked is visible and never a win");
  }
  RoundPresentation.Tick(true,1280,720,500,"countdown",long.MaxValue,int.MaxValue,false);Check(Node(number).Text=="10","out of range presentation remains bounded");
  var next=NativeRuntime.Make("Root");RoundPresentation.Reattach(next);Check(Node(plate).Parent==next,"round reattaches to rebuilt root");
  Check(GameControl.Commands==0&&RoundSettings.Saves==0,"round drawing never issues work or writes settings");
 }
 static void Menu(IntPtr root){
  var type=typeof(NativeMenu);NativeMenu.Build(root);Check(GameControl.Commands==0&&RoundSettings.Saves==0,"menu construction is safe before control initialization");
  string[] actions=(string[])Field(type,"actions"),names=(string[])Field(type,"names");Check(actions.Length==9&&names.Length==9&&actions[8]=="giant_helper_timed"&&names[8]=="Dev Yardım Robotu","ninth action identity");
  Check((int)Invoke(type,"Maximum",8)==3600&&(string)Invoke(type,"Unit",8)=="saniye","giant seconds unit and upper bound");
  var picker=Ptr(type,"actionPicker");foreach(var e in Node(picker).Children)Check(Node(e).Y+Node(e).H<=Node(picker).H,"all nine choices and back fit picker");
  Set(type,"editingAction",-1);Invoke(type,"ChooseAction",8);Check(Node(Ptr(type,"testAmount")).Value=="30","giant test defaults to seconds");
  var input=Ptr(type,"testAmount");foreach(string text in new[]{"0","-1","3601","2147483648",""}){Node(input).Value=text;Reject(delegate(){Invoke(type,"Amount",input,8);},"invalid giant duration rejected");}
  foreach(string text in new[]{"1","3600"}){Node(input).Value=text;Check((int)Invoke(type,"Amount",input,8)==int.Parse(text),"giant boundary accepted");}
  var target=Ptr(type,"targetWins");foreach(string text in new[]{"0","-1","2147483648","1.5",""}){Node(target).Value=text;Reject(delegate(){Invoke(type,"SaveTarget");},"invalid target rejected");}
  Check(RoundSettings.Saves==0,"invalid targets never save");Node(target).Value=int.MaxValue.ToString();Invoke(type,"SaveTarget");Check(RoundSettings.TargetWins==int.MaxValue&&RoundSettings.Saves==1,"positive int maximum target delegates once");
  var user=Ptr(type,"username");Node(user).Value="typed_name";Set(type,"usernameSeeded",false);Invoke(type,"SeedUsername");Check(Node(user).Value=="typed_name","launcher context cannot overwrite typed account");
  Node(user).Value="";Invoke(type,"SeedUsername");Check(Node(user).Value=="","clearing a typed account is respected");
  string control=Path.Combine(Path.GetDirectoryName(typeof(NativeMenu).Assembly.Location),"control");Directory.CreateDirectory(control);File.WriteAllText(Path.Combine(control,"bridge-status.json"),"{\"username\":\"context_account\"}");Set(type,"usernameSeeded",false);Invoke(type,"SeedUsername");Check(Node(user).Value=="context_account","empty account accepts launcher context");Check(GameControl.Commands==0,"username context never auto-connects");
 }
 static void Pause(IntPtr root){
  IntPtr ui=NativeRuntime.Make("Ui"),pause=NativeRuntime.Make("Pause"),settings=NativeRuntime.Make("Settings"),appearance=NativeRuntime.Make("Appearance");Node(ui).Fields["Pause"]=pause;Node(ui).Fields["Settings"]=settings;Node(ui).Fields["Appearance"]=appearance;Node(settings).Visible=Node(appearance).Visible=false;
  IntPtr native=Add(root,"Root",""),menu=Add(native,"Menu","");Node(pause).Fields["Root"]=native;
  foreach(string name in new[]{"_steamRow","_lobbyButtons","_confirm"})Node(pause).Fields[name]=Add(native,"Element","");Node(Node(pause).Fields["_confirm"]).Display=false;
  var kept=new List<IntPtr>();foreach(string text in new[]{"Devam et","Ayarlar","Görünüm","Oyunu kaydet","Ana menü"})kept.Add(Add(menu,"Button",text));
  IntPtr crew=Add(menu,"Button","Ekibin"),stuck=Add(menu,"Button","Sıkıştım"),privacy=Add(native,"Element",""),community=Add(root,"Element","");Node(privacy).Classes.Add("pause-privacy");Node(community).Classes.Add("community-panel");
  Node(crew).W=251;Node(crew).H=35;NativePauseUi.Build(root);NativePauseUi.Tick(ui,root,1280,720);
  var type=typeof(NativePauseUi);IntPtr producer=Ptr(type,"producer"),site=Ptr(type,"website");
  Check(!Node(crew).Display&&!Node(stuck).Display,"crew and unstuck removed");Check(!Node(community).Display&&!Node(privacy).Display,"community and privacy removed");
  foreach(var e in kept)Check(Node(e).Display&&Node(e).Parent==menu,"native retained button/callback hierarchy unchanged");
  Check(Node(producer).Parent==menu&&NativePauseUi.ProducerVisible,"producer added to native menu flow");Check(Node(producer).W==251&&Node(producer).H==35,"producer uses native row bounds");Check(Node(site).Text=="www.tikmng.com"&&Node(site).X+Node(site).W<1280,"website inset from right edge");
  Check(GameControl.Commands==0,"pause drawing never performs native actions");Node(producer).Click();Check(GameControl.Commands==1&&GameControl.LastAction=="open_producer"&&GameControl.LastAmount==0&&GameControl.LastText=="","producer queues only official-url command");
  Node(settings).Visible=true;NativePauseUi.Tick(ui,root,1280,720);Check(!NativePauseUi.ProducerVisible&&!Node(producer).Display,"settings modal blocks producer");Node(settings).Visible=false;Node(Node(pause).Fields["_confirm"]).Display=true;NativePauseUi.Tick(ui,root,1280,720);Check(!NativePauseUi.ProducerVisible,"save/quit confirmation blocks producer");Node(Node(pause).Fields["_confirm"]).Display=false;
  Node(crew).Display=true;NativePauseUi.Tick(ui,root,1280,720);Check(!Node(crew).Display,"native refresh cannot restore removed entry");
  Node(pause).Visible=false;NativePauseUi.Tick(ui,root,1280,720);Check(!Node(site).Display&&!NativePauseUi.ProducerVisible,"closed pause hides added chrome");
 }
 static object Member(object instance,string field){return instance.GetType().GetField(field,BindingFlags.Instance|BindingFlags.Public|BindingFlags.NonPublic).GetValue(instance);}
 static object ToastEntry(int index){var f=Field(typeof(ActionToast),"flow");return f.GetType().GetProperty("Item").GetValue(f,new object[]{index});}
 static int ToastCount(){var f=Field(typeof(ActionToast),"flow");return (int)f.GetType().GetProperty("Count").GetValue(f,null);}
 static double ToastUntil(int index){return (double)Member(ToastEntry(index),"Until");}
 static object ToastView(int index){return ((Array)Field(typeof(ActionToast),"views")).GetValue((int)Member(ToastEntry(index),"Slot"));}
 static NativeRuntime.Node Card(object view,string field){return Node((IntPtr)Member(view,field));}
 static void ToastTick(bool visible,double now){Invoke(typeof(ActionToast),"TickAt",visible,640f,620f,now);}
 static void ClearToasts(){ToastTick(false,double.MaxValue);}
 static void Toast(IntPtr root){
  ToastFlowRegression.Run();
  int commands=GameControl.Commands;
  var type=typeof(ActionToast);ActionToast.Build(root);
  var views=(Array)Field(type,"views");Check(views.Length==5,"exactly five reusable native card views");
  int elements=NativeRuntime.Nodes.Count;ActionToast.Build(root);Check(NativeRuntime.Nodes.Count==elements,"toast Build is idempotent");
  string gifts=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"TikMnGAssets","gifts");
  string portraits=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"control","portraits");
  Directory.CreateDirectory(gifts);Directory.CreateDirectory(portraits);
  File.WriteAllBytes(Path.Combine(gifts,"5655.png"),new byte[]{1}); // Decoder is mocked.
  string key=new string('a',64),later=Path.Combine(portraits,key+".png");if(File.Exists(later))File.Delete(later);
  var c=new GameControl.Command{Action="plant",Sender="<Tester>\nname",Source="gift",GiftName="Gül",GiftId="5655",GiftCount=100,Avatar=key};
  ClearToasts();ActionToast.Add(null,"APPLIED");ActionToast.Add(c,"");Check(ToastCount()==0,"no toast without command and applied text");
  DateTime before=DateTime.UtcNow;
  ActionToast.Add(c,"100 HAVUÇ EKTİ");
  Check(ActionToast.ActiveCount==1&&NativeReactions.Current=="KIZGIN","arrival has identity and starts reaction immediately after applied action");
  double deadline=ToastUntil(0),arrival=deadline-2;
  var reactionUntil=(DateTime)Field(typeof(NativeReactions),"until");
  Check(reactionUntil>=before.AddSeconds(3.2)&&reactionUntil<=DateTime.UtcNow.AddSeconds(3.2),"reaction has independent 3.2-second deadline");
  ToastTick(false,arrival+.2);foreach(var view in views)Check(!Card(view,"Plate").Display,"hidden HUD draws no cards");
  ToastTick(true,arrival+.3);
  var first=ToastView(0);
  Check(Card(first,"Plate").Display&&Card(first,"What").Text=="100 HAVUÇ EKTİ","renders supplied applied action and exact amount");
  Check(Card(first,"Who").Text=="‹Tester› name"&&Card(first,"Initial").Display&&Card(first,"Initial").Text=="T","immediate sender identity with initial while real portrait is absent");
  Check(Card(first,"Source").Text=="HEDİYE"&&Card(first,"Detail").Text=="Gül ×100","exact gift trigger, name and count");
  Check(Card(first,"GiftImage").Display&&Card(first,"GiftImage").Image!=IntPtr.Zero,"local gift image uses retained decoder");
  Check(!Card(first,"Picture").Display,"missing portrait cannot delay identity or borrow another card image");
  File.WriteAllBytes(later,new byte[]{1});ToastTick(true,arrival+.44);
  Check(Card(first,"Picture").Display&&!Card(first,"Initial").Display,"async portrait retries within its own two-second lifetime");
  Check(NativeImages.Paths[(IntPtr)Member(first,"AvatarTexture")]==later,"card loads its actual sender portrait");
  Check(ToastUntil(0)==deadline,"portrait arrival does not extend lifetime");
  Check(Card(first,"Plate").W==300&&Card(first,"Plate").X+Card(first,"Plate").W/2==320&&Card(first,"Plate").Y+70==620-145,"compact card is centered above equipment at logical scale");
  Check((Card(first,"Plate").X+Card(first,"Plate").W/2)*1.5f==480,"center remains correct at NativeUi Scale 1.5");
  var pink=Card(first,"Plate").Fill;
  Check(pink[0]>.9f&&pink[1]>.4f&&pink[2]>.6f,"rose-pink border uses existing box fill");
  Check(Card(first,"Inside").X>0&&Card(first,"Inside").W<Card(first,"Plate").W,"inset panel leaves a visible rounded border");
  ToastTick(true,arrival+1.5);
  Check(ToastCount()==1&&Card(first,"Plate").Display,"card and sender portrait remain visible past the former one-second deadline");
  ToastTick(false,deadline);ToastTick(true,deadline+.01);
  Check(ToastCount()==0&&!Card(first,"Plate").Display,"expires exactly at two seconds while hidden; no menu backlog replay");
  Check((DateTime)Field(typeof(NativeReactions),"until")==reactionUntil,"card expiry never shortens reaction");
  Check(NativeImages.Live==0,"expired card releases both detached image textures");

  // Every source and applied action routes through the same card, without a whitelist.
  string[] actions={"plant","collect","upgrade_tool","downgrade_tool","helper_timed","creature","plant_creature","big_helper_timed","giant_helper_timed","prison","prison_release"};
  string[] sources={"gift","like","follow","chat",""};
  string[] triggers={"HEDİYE","BEĞENİ · 25","TAKİP","SOHBET","YEREL"};
  for(int i=0;i<actions.Length;i++){
   c.Action=actions[i];c.Source=sources[i%sources.Length];c.Sender="用户名";c.SenderHandle="viewer";c.TriggerCount=25;c.GiftCount=1;
   string applied=actions[i]+" · 17 SANİYE";
   ActionToast.Add(c,applied);ToastTick(true,ToastUntil(0)-.8);
   var view=ToastView(0);
   Check(Card(view,"What").Text==applied&&Card(view,"Who").Text=="@viewer","all action IDs preserve exact supplied outcome and readable sender");
   Check(Card(view,"Source").Text==triggers[i%sources.Length],"every trigger type is distinguished");
   Check(Card(view,"Detail").Display==(c.Source=="gift"),"gift details are shown only for gift-triggered cards");
   if(c.Source=="gift")Check(Card(view,"Detail").Text=="Gül ×1","single gift count is explicit");
   ClearToasts();
  }

  // Six arrivals immediately show the newest five; no older toast blocks them.
  var expected=new List<string>();
  for(int i=0;i<6;i++){
   c.Sender="Sender"+i;c.Source="gift";c.Avatar=new string((char)('1'+i),64);
   string portrait=Path.Combine(portraits,c.Avatar+".png");File.WriteAllBytes(portrait,new byte[]{1});
   string applied=(i+1)+" HAVUÇ SİLDİ";expected.Add(applied);
   ActionToast.Add(c,applied);ToastTick(true,ToastUntil(ToastCount()-1)-.5);
   Check(ToastCount()==Math.Min(i+1,5),"burst presents immediately with at most five arrivals");
  }
  Check(ActionToast.ActiveCount==5,"QA ActiveCount reports five live arrivals");
  for(int i=0;i<5;i++){
   var view=ToastView(i);Check(Card(view,"What").Text==expected[i+1],"oldest is dropped and never replayed");
   Check(Card(view,"Who").Text=="Sender"+(i+1),"each card retains its sender identity on reuse");
   Check(Card(view,"Picture").Display&&NativeImages.Paths[(IntPtr)Member(view,"AvatarTexture")].EndsWith(new string((char)('2'+i),64)+".png"),"async portraits remain attached to their own card");
   Check(Card(view,"Plate").X+Card(view,"Plate").W/2==320&&Card(view,"Plate").Y>=0,"all five cards fit compact centered stack");
   if(i>0)Check(Card(ToastView(i-1),"Plate").Y+70<Card(view,"Plate").Y,"newer cards are closer to bottom with a gap");
  }
  Check(NativeImages.Live==10&&NativeImages.Maximum<=10,"five views retain at most two textures each");
  Invoke(type,"TickAt",true,640f,360f,ToastUntil(4)-.3);
  int visibleCards=0;foreach(var view in views)if(Card(view,"Plate").Display){visibleCards++;Check(Card(view,"Plate").Y>=0&&Card(view,"Plate").Y+70<=360-145,"short window keeps cards on screen above equipment");}
  Check(visibleCards==2&&ToastCount()==5,"short window shows newest fitting cards but keeps flow bounded to five");
  Check(Card(ToastView(4),"Plate").Display&&Card(ToastView(3),"Plate").Display,"short window prioritizes newest cards");
  ClearToasts();Check(NativeImages.Live==0,"burst textures released after expiry");
  ToastTick(true,double.MaxValue);Check(ToastCount()==0,"burst has no deferred queue");

  // Replacement resets loading and identity immediately, even after a decoder failure.
  c.Source="gift";c.Sender="Old";c.Avatar=key;ActionToast.Add(c,"17 SANİYE HAPİS");ToastTick(true,ToastUntil(0)-.8);
  for(int i=0;i<5;i++){c.Sender="New"+i;c.Avatar=new string('f',64);ActionToast.Add(c,"−7 SANİYE HAPİS");}
  NativeImages.FailPath=Path.Combine(portraits,new string('f',64)+".png");File.WriteAllBytes(NativeImages.FailPath,new byte[]{1});
  ToastTick(true,ToastUntil(4)-.8);var replacement=ToastView(4);
  Check(Card(replacement,"Who").Text=="New4"&&Card(replacement,"Initial").Display&&!Card(replacement,"Picture").Display,"failed portrait uses new identity immediately");
  NativeImages.FailPath=null;ToastTick(true,ToastUntil(4)-.6);
  Check(Card(replacement,"Picture").Display&&!Card(replacement,"Initial").Display,"each failed portrait remains retryable");
  ClearToasts();
  c.GiftName="";c.GiftId="../bad";c.Avatar="../bad";c.Sender="";c.SenderHandle="";c.Source="gift";c.GiftCount=3;
  ActionToast.Add(c,new string('X',150));ToastTick(true,ToastUntil(0)-.8);var fallback=ToastView(0);
  Check(Card(fallback,"Who").Text=="İzleyici"&&Card(fallback,"Detail").Text=="Hediye ×3","sparse sender/gift identity remains explicit");
  Check(Card(fallback,"What").Text.Length==96&&Card(fallback,"What").Text.EndsWith("…"),"untrusted long result text is bounded");
  Check(!Card(fallback,"GiftImage").Display&&!Card(fallback,"Picture").Display,"unsafe image identifiers use fallback only");
  var next=NativeRuntime.Make("Root");ActionToast.Reattach(next);foreach(var view in views)Check(Card(view,"Plate").Parent==next,"all five views reattach after native root rebuild");
  ClearToasts();
  Check(GameControl.Commands==commands,"notification never sends or applies an action");
 }
 static void Title(IntPtr root){
  var native=NativeRuntime.Make("TitleScreen");
  var logo=Add(native,"TitleLogotype","");
  var turbo=Add(native,"TitleLogotypeTurbo","");
  var preview=Add(native,"Preview","");
  var menu=Add(native,"Menu","");
  Node(native).Fields["_logo"]=logo;Node(native).Fields["_turbo"]=turbo;
  TitleBrand.Build(root);
  var type=typeof(TitleBrand);var art=Node(Ptr(type,"artwork"));var brand=Node(Ptr(type,"brand"));var title=Node(Ptr(type,"title"));
  Check(brand.Text=="TikMnG"&&title.Text=="Havuç Gezegeni","original title copy and case");
  TitleBrand.Tick(native,true,1276,800,440,0);
  Check(art.Display&&!Node(logo).Visible&&!Node(turbo).Visible&&Node(logo).Display,"native logotypes hidden without removing their layout");
  Check(Node(preview).Visible&&Node(menu).Visible,"native preview and menu untouched");
  Check(art.X>=65&&art.X<=75&&art.X+art.W<=520&&art.Y+brand.Y>=98&&art.Y+art.H<390,"title fits upper-left logo area at screenshot size");
  Check(brand.Y<title.Y&&Math.Abs(brand.Y-title.Y)>70,"brand sits above game name");
  float before=brand.Y,captionY=title.Y;
  TitleBrand.Tick(native,true,1276,800,440,.95);
  Check(brand.Y>before+5&&title.Y==captionY,"wordmark floats while the title stays anchored");
  TitleBrand.Tick(native,true,640,480,201,1.9);
  Check(art.Display&&art.Y+art.H<201&&art.X+art.W<640,"compact title clears menu");
  TitleBrand.Tick(native,false,1276,800,440,0);
  Check(!art.Display&&Node(preview).Visible,"modal hides replacement while preserving native preview");
  var next=NativeRuntime.Make("Root");TitleBrand.Reattach(next);
  Check(art.Parent==next,"title artwork survives root rebuild");
 }
 static void Reactions(IntPtr root){
  NativeReactions.Build(root);
  var type=typeof(NativeReactions);var image=Node(Ptr(type,"image"));
  var player=NativeRuntime.LocalPlayer=NativeRuntime.Make("PlayerExpressions");
  var rig=NativeRuntime.Make("RabbitRig");var face=NativeRuntime.Make("FaceRig");
  Node(player).Fields["_rig"]=rig;Node(rig).Fields["Face"]=face;Node(player).Number=1<<4;
  Node(face).Number=1<<4;
  NativeReactions.Show("12 HAVUÇ EKTİ",DateTime.UtcNow.AddSeconds(3.2));NativeReactions.Tick(true,1280,800);
  var stage=Node(NativeRuntime.LastStage);
  Check(stage.Number==1<<1&&Node(face).Number==1<<1&&NativeReactions.Current=="KIZGIN","plant uses Angry bit in preview and player rig");
  Check(stage.W==384&&stage.H==384&&stage.Framing==0&&image.Image!=IntPtr.Zero,"one full-body native stage and render texture");
  Check(image.Display&&image.W>=208&&image.W<=215&&image.X>846&&image.X+image.W<=1063,"reference reaction clears tool HUD and right-side stats");
  Check((image.X+image.W/2)*1.5f>=1420&&(image.X+image.W/2)*1.5f<=1450,"reference reaction centered near x=1430 physical pixels");
  Check(Node(player).Number==1<<4,"temporary expression preserves the game's input mask");
  Set(type,"until",DateTime.MinValue);NativeReactions.Tick(true,1280,800);
  Check(!stage.Display&&!image.Display&&Node(face).Number==1<<4,"expiry disables the stage and restores the player face");
  NativeReactions.Show("12 HAVUÇ SİLDİ",DateTime.UtcNow.AddSeconds(3.2));NativeReactions.Tick(true,640,480);
  Check(stage.Number==1<<6&&Node(face).Number==1<<6&&NativeReactions.Current=="MUTLU","collect uses Happy bit in preview and player rig");
  Check(NativeRuntime.StageCreates==1&&image.Y+image.H<=480-214&&image.X>=0,"reuses one stage and clears the toast at narrow sizes");
  Node(face).Number=1<<2;NativeReactions.Tick(false,640,480);
  Check(!image.Display&&!stage.Display&&Node(face).Number==1<<2,"modal hides reaction and preserves a newer native expression");
  Set(type,"until",DateTime.MinValue);NativeReactions.Tick(true,640,480);
  NativeReactions.Show("DEV YARDIM ROBOTU · 30 SANİYE",DateTime.UtcNow.AddSeconds(3.2));NativeReactions.Tick(true,1280,800);
  Check(!image.Display&&NativeRuntime.StageCreates==1,"helper and tool notices do not produce a reaction");
 }
 static void Prompt(IntPtr root){
  CharacterCreationPrompt.Build(root);var type=typeof(CharacterCreationPrompt);IntPtr arrow=Ptr(type,"arrow"),text=Ptr(type,"text");
  Check(Node(text).Text=="Her yayıncı kendi karakterini oluşturuyor","exact prompt sentence inside arrow");
  foreach(float width in new[]{800f,1280f}){CharacterCreationPrompt.Tick(true,width,720,90,450,277,38);Check(Node(arrow).Display&&Node(arrow).X>367,"arrow points left at appearance row");Check(Node(arrow).X+Node(arrow).W<=width,"arrow fits title viewport");Check(Node(text).Parent==arrow&&Node(text).X+Node(text).W<=Node(arrow).W,"prompt stays inside arrow");}
  CharacterCreationPrompt.Tick(false,1280,720,90,450,277,38);Check(!Node(arrow).Display,"overlay/appearance state hides prompt");
  var next=NativeRuntime.Make("Root");CharacterCreationPrompt.Reattach(next);Check(Node(arrow).Parent==next,"prompt reattaches after native root rebuild");Check(GameControl.Commands==1,"arrow has no gameplay or control effects");
 }
 public static int Main(string[] args){try{NativeUi.DataRoot=args[0];Directory.CreateDirectory(args[0]);var root=NativeRuntime.Make("Root");if(args.Length>1&&args[1]=="toast"){Toast(root);Console.WriteLine("CARROT_TOAST_PRESENTATION checks={0} failures=0; real C# with in-memory native/UI doubles",checks);}else{Round(root);Menu(root);Pause(root);Toast(root);Prompt(root);Title(root);Reactions(root);Console.WriteLine("CARROT_NATIVE_PRESENTATION checks={0} failures=0; real C# presentation with in-memory native/UI doubles",checks);}return 0;}catch(Exception e){Console.Error.WriteLine(e);return 1;}}
}

namespace TikMnG.Carrot {
 public static class NativeRuntime {
  public sealed class Node {public string Kind,Text="",Value="";public bool Display=true,Visible=true;public float X,Y,W,H,Font;public float[] Fill;public IntPtr Parent,Image;public Action Click;public byte[] Bytes;public int Number,Framing;public readonly List<IntPtr> Children=new List<IntPtr>();public readonly HashSet<string> Classes=new HashSet<string>();public readonly Dictionary<string,IntPtr> Fields=new Dictionary<string,IntPtr>();}
  public static readonly Dictionary<IntPtr,Node> Nodes=new Dictionary<IntPtr,Node>();static int next;
  public static IntPtr LocalPlayer,LastStage;
  public static int StageCreates;
  public static IntPtr Make(string kind){var id=new IntPtr(++next);Nodes[id]=new Node{Kind=kind};return id;}
  public static IntPtr Class(string assembly,string ns,string name){return Make(name);}public static IntPtr New(IntPtr type){return Make(Nodes[type].Kind);}
  public sealed class Arg {public object Value;public static Arg Ref(IntPtr n){return new Arg{Value=n};}public static Arg String(string s){return new Arg{Value=s};}public static Arg I(int n){return new Arg{Value=n};}public static Arg B(bool n){return new Arg{Value=n};}public static Arg F(float n){return new Arg{Value=n};}public static Arg Bytes(byte[] b){return new Arg{Value=b};}}
  static IntPtr Number(int n){var p=Make("Number");Nodes[p].Number=n;return p;}
  public static UIntPtr Keep(IntPtr p){return new UIntPtr(0x100000001UL);}
  public static void Release(UIntPtr handle){}
  public static IntPtr Static(IntPtr type,string method,params Arg[] args){
   if(method=="op_Implicit")return Number((IntPtr)args[0].Value!=IntPtr.Zero?1:0);
   if(method=="TryLoad")return Number(0);
   if(method=="Prefab")return Make("RabbitPrefab");
   if(method=="get_Local")return LocalPlayer;
   if(method=="Create"&&Nodes[type].Kind=="CharacterPreviewStage"){
    StageCreates++;LastStage=Make("Stage");
    var stage=Nodes[LastStage];stage.W=(int)args[1].Value;stage.H=(int)args[2].Value;
    stage.Framing=(int)args[3].Value;stage.Image=Make("RenderTexture");
    return LastStage;
   }
   throw new Exception("Unexpected native static presentation invocation: "+method);
  }
  public static IntPtr Call(IntPtr e,string method,params Arg[] args){
   var n=Nodes[e];if(method=="Add"){var child=(IntPtr)args[0].Value;var c=Nodes[child];if(c.Parent!=IntPtr.Zero)Nodes[c.Parent].Children.Remove(child);c.Parent=e;n.Children.Add(child);return IntPtr.Zero;}
   if(method=="get_parent")return n.Parent;if(method=="get_childCount")return Number(n.Children.Count);if(method=="get_Item")return n.Children[(int)args[0].Value];
   if(method=="set_text"){n.Text=(string)args[0].Value;return IntPtr.Zero;}if(method=="set_value"){n.Value=(string)args[0].Value;return IntPtr.Zero;}
   if(method=="get_text"||method=="get_value"){var s=Make("String");Nodes[s].Text=method=="get_text"?n.Text:n.Value;return s;}
   if(method=="ClassListContains")return Number(n.Classes.Contains((string)args[0].Value)?1:0);
   if(method=="get_Visible"||method=="get_visible")return Number(n.Visible?1:0);
   if(method=="get_display")return Number(n.Display?0:1);
   if(method=="get_style"||method=="get_resolvedStyle")return e;
   if(method=="get_worldBound"){var b=Make("Bounds");Nodes[b].Bytes=new byte[16];Buffer.BlockCopy(BitConverter.GetBytes(n.W*1.5f),0,Nodes[b].Bytes,8,4);Buffer.BlockCopy(BitConverter.GetBytes(n.H*1.5f),0,Nodes[b].Bytes,12,4);return b;}
   if(method=="get_Pause"||method=="get_Settings"||method=="get_Appearance")return n.Fields[method.Substring(4)];
   if(method=="set_visibility"){n.Visible=BitConverter.ToInt32((byte[])args[0].Value,0)==0;return IntPtr.Zero;}
   if(method=="set_image"){n.Image=(IntPtr)args[0].Value;return IntPtr.Zero;}
   if(method=="get_Texture")return n.Image;
   if(method=="get_gameObject")return e;
   if(method=="SetActive"){n.Display=(bool)args[0].Value;return IntPtr.Zero;}
   if(method=="SetExpressionMask"){n.Number=(int)args[0].Value;return IntPtr.Zero;}
   if(method=="get_Face")return n.Fields["Face"];
   if(method=="get_Mask")return Number(n.Number);
   if(method=="Show"&&n.Kind=="PlayerExpressions"){Nodes[Nodes[n.Fields["_rig"]].Fields["Face"]].Number=(int)args[0].Value;return IntPtr.Zero;}
   if(method=="BringToFront"||method=="set_scaleMode"||method=="set_position"||method=="set_overflow"||method=="set_textOverflow"||method=="set_whiteSpace"||method=="set_pickingMode"||method=="set_unityTextAlign"||method=="set_unityFontStyleAndWeight"||method=="SetYaw"||method.StartsWith("set_border"))return IntPtr.Zero;
   throw new Exception("Unexpected native presentation invocation: "+method);
  }
  public static IntPtr RefField(IntPtr e,string name){return Nodes[e].Fields[name];}public static string ObjectName(IntPtr e){return e==IntPtr.Zero?"":Nodes[e].Kind;}public static bool Bool(IntPtr e){return Nodes[e].Number!=0;}public static int Int(IntPtr e){return Nodes[e].Number;}public static string ReadText(IntPtr e){return Nodes[e].Text;}public static byte[] CopyUnboxed(IntPtr e,int length){return Nodes[e].Bytes;}public static void Log(string text){Console.Error.WriteLine(text);}
 }
 public static class NativeUi {
  public static void FocusNext(IntPtr field){}
  public static string DataRoot;public static bool PanelOpen(){return false;}public static void ClosePanel(){}public static byte[] Enum(int n){return BitConverter.GetBytes(n);}public static IntPtr Style(IntPtr e){return e;}
  public static void Display(IntPtr e,bool show){if(e!=IntPtr.Zero)NativeRuntime.Nodes[e].Display=show;}public static void Fill(IntPtr e,float r,float g,float b,float a){NativeRuntime.Nodes[e].Fill=new[]{r,g,b,a};}public static void Ink(IntPtr e,float r,float g,float b){}public static void ClickWhen(IntPtr e,Func<bool> rule){}
  public static void Length(IntPtr e,string key,float value){var n=NativeRuntime.Nodes[e];if(key=="width")n.W=value/1.5f;if(key=="height")n.H=value/1.5f;if(key=="fontSize")n.Font=value/1.5f;if(key=="left")n.X=value/1.5f;if(key=="top")n.Y=value/1.5f;}
  public static void Rect(IntPtr e,float x,float y,float w,float h){var n=NativeRuntime.Nodes[e];n.X=x;n.Y=y;n.W=w;n.H=h;}
  public static IntPtr Box(IntPtr parent,float x,float y,float w,float h,float alpha){var e=NativeRuntime.Make("Element");NativeRuntime.Call(parent,"Add",NativeRuntime.Arg.Ref(e));Rect(e,x,y,w,h);return e;}
  public static IntPtr Label(IntPtr parent,string text,float x,float y,float w,float h,float size){var e=Box(parent,x,y,w,h,0);var n=NativeRuntime.Nodes[e];n.Kind="Label";n.Text=text;n.Font=size;return e;}
  public static IntPtr Button(IntPtr parent,string text,float x,float y,float w,Action callback){var e=Label(parent,text,x,y,w,38,17);NativeRuntime.Nodes[e].Click=callback;return e;}
  public static IntPtr Input(IntPtr parent,string value,float x,float y,float w){var e=Box(parent,x,y,w,35,0);NativeRuntime.Nodes[e].Value=value;return e;}
 }
 public static class GameControl {public sealed class Command {public string Action,Sender,SenderHandle,Source,GiftName,GiftId,Avatar;public int GiftCount,TriggerCount;}public static int CurrentToolTier;public static string CurrentToolName="Patiler";public static int Commands,LastAmount;public static string LastAction,LastText;public static void Enqueue(string action,int amount,string text){Commands++;LastAction=action;LastAmount=amount;LastText=text;}}
 public static class RoundSettings {public static int TargetWins=10,Saves;public static void SetTarget(int target){TargetWins=target;Saves++;}}
 public static class NativeImages {
  public static string LastPath,FailPath;public static int Maximum;
  public static readonly Dictionary<IntPtr,string> Paths=new Dictionary<IntPtr,string>();
  public static int Live {get{return Paths.Count;}}
  static void Detached(IntPtr texture){if(texture!=IntPtr.Zero)foreach(var node in NativeRuntime.Nodes.Values)if(node.Image==texture)throw new Exception("Image must detach before reuse/release");}
  public static IntPtr Load(string path,IntPtr reuse){
   Detached(reuse);LastPath=path;
   if(path==FailPath){Release(reuse);throw new Exception("Mock portrait decode failure");}
   if(reuse==IntPtr.Zero)reuse=NativeRuntime.Make("Texture");
   Paths[reuse]=path;Maximum=Math.Max(Maximum,Live);return reuse;
  }
  public static void Release(IntPtr texture){Detached(texture);Paths.Remove(texture);}
 }
}
