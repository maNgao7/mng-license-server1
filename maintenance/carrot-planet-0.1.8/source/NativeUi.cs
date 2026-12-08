using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;
using N=TikMnG.Carrot.NativeRuntime;
using A=TikMnG.Carrot.NativeRuntime.Arg;
namespace TikMnG.Carrot {
 public static class NativeUi {
  static IntPtr root,ui,hud,panel,titleMenu,startMenu,screen,keyboard,mouse,status;
  static IntPtr pendingFocus;static int focusWait;
  static IntPtr startStatus,carrotLabel,bagLabel,toolLabel,counterPlate,bagPlate,counterIcon,winLabel,joinHint;static float rootWidth=900,rootHeight=620;static int ticks;static bool built,open,choice,buildAttempted,bDown,bPulse;
  static readonly List<Tuple<IntPtr,Action>> clicks=new List<Tuple<IntPtr,Action>>();
  static readonly Dictionary<IntPtr,Func<bool>> clickRules=new Dictionary<IntPtr,Func<bool>>();
  public static void ClickWhen(IntPtr e,Func<bool> condition){clickRules[e]=condition;}
  public static string DataRoot {get;private set;}
  static readonly Dictionary<IntPtr,int> groups=new Dictionary<IntPtr,int>();static int buildingGroup=1;const float Scale=1.5f;
  static IntPtr Cl(string name){return N.Class("UnityEngine.UIElementsModule.dll","UnityEngine.UIElements",name);}
  static byte[] Num(float value,int size){var a=new byte[size];Buffer.BlockCopy(BitConverter.GetBytes(value),0,a,0,4);return a;}
  internal static byte[] Enum(int value){var a=new byte[8];Buffer.BlockCopy(BitConverter.GetBytes(value),0,a,0,4);return a;}
  static byte[] Color(float r,float g,float b,float a){var result=new byte[20];Buffer.BlockCopy(BitConverter.GetBytes(r),0,result,0,4);Buffer.BlockCopy(BitConverter.GetBytes(g),0,result,4,4);Buffer.BlockCopy(BitConverter.GetBytes(b),0,result,8,4);Buffer.BlockCopy(BitConverter.GetBytes(a),0,result,12,4);return result;}
  internal static IntPtr Style(IntPtr e){return N.Call(e,"get_style");}
  public static void Display(IntPtr e,bool on){if(e!=IntPtr.Zero)N.Call(Style(e),"set_display",A.Bytes(Enum(on?0:1)));}
  internal static void Length(IntPtr e,string key,float value){N.Call(Style(e),"set_"+key,A.Bytes(Num(value,12)));}
  internal static void Rect(IntPtr e,float x,float y,float w,float h){N.Call(Style(e),"set_position",A.Bytes(Enum(1)));Length(e,"left",x*Scale);Length(e,"top",y*Scale);Length(e,"width",w*Scale);Length(e,"height",h*Scale);}
  internal static IntPtr Label(IntPtr parent,string text,float x,float y,float w,float h,float size) {var e=N.New(Cl("Label"));N.Call(e,"set_text",A.String(text));N.Call(parent,"Add",A.Ref(e));Rect(e,x,y,w,h);Length(e,"fontSize",size*Scale);N.Call(Style(e),"set_color",A.Bytes(Color(1f,.97f,.90f,1)));N.Call(Style(e),"set_unityTextAlign",A.Bytes(Enum(4)));return e;}
  static void Round(IntPtr e,float radius){foreach(var key in new[]{"borderTopLeftRadius","borderTopRightRadius","borderBottomLeftRadius","borderBottomRightRadius"})Length(e,key,radius*Scale);}
  internal static void Fill(IntPtr e,float r,float g,float b,float alpha){N.Call(Style(e),"set_backgroundColor",A.Bytes(Color(r,g,b,alpha)));}
  internal static void Ink(IntPtr e,float r,float g,float b){N.Call(Style(e),"set_color",A.Bytes(Color(r,g,b,1)));}
  internal static IntPtr Box(IntPtr parent,float x,float y,float w,float h,float alpha){var e=N.New(Cl("VisualElement"));N.Call(parent,"Add",A.Ref(e));Rect(e,x,y,w,h);Fill(e,.12f,.075f,.22f,alpha);Round(e,20);return e;}
  static void CarrotIcon(IntPtr parent){CarrotIcon(parent,9,7,1);}
  internal static void CarrotIcon(IntPtr parent,float x,float y,float scale){var icon=Box(parent,x,y,78*scale,88*scale,0);var left=Box(icon,17*scale,9*scale,13*scale,23*scale,1);Fill(left,.34f,.76f,.13f,1);var right=Box(icon,43*scale,9*scale,13*scale,23*scale,1);Fill(right,.45f,.87f,.18f,1);var middle=Box(icon,30*scale,scale,13*scale,32*scale,1);Fill(middle,.42f,.82f,.15f,1);for(int i=0;i<6;i++){float w=37-i*5;var body=Box(icon,(36-w/2)*scale,(28+i*8)*scale,w*scale,17*scale,1);Fill(body,1f,.43f,.06f,1);}var glint=Box(icon,23*scale,35*scale,5*scale,21*scale,1);Fill(glint,1f,.72f,.20f,1);}
  internal static IntPtr Button(IntPtr parent,string text,float x,float y,float w,Action action){var e=Label(parent,text,x,y,w,38,w<130?14:17);N.Call(Style(e),"set_backgroundColor",A.Bytes(Color(.31f,.15f,.51f,1)));foreach(var key in new[]{"borderTopLeftRadius","borderTopRightRadius","borderBottomLeftRadius","borderBottomRightRadius"})Length(e,key,12*Scale);clicks.Add(Tuple.Create(e,action));groups[e]=buildingGroup;return e;}
  internal static IntPtr Input(IntPtr parent,string value,float x,float y,float w){var e=N.New(Cl("TextField"));N.Call(parent,"Add",A.Ref(e));Rect(e,x,y,w,35);N.Call(e,"set_value",A.String(value));Length(e,"fontSize",17*Scale);Ink(e,.15f,.07f,.23f);try{var inner=N.Call(e,"get_textInputBase");Fill(inner,.22f,.12f,.31f,1);Ink(inner,1f,.96f,.86f);}catch{}return e;}
  static string deferredMessage;
  public static void Message(string text){
   if(open&&NativeMenu.ShowingFeedback)deferredMessage=text;
   else {if(status!=IntPtr.Zero)N.Call(status,"set_text",A.String(text));deferredMessage=null;}
   N.Log(text);
  }
  public static void OpenMap(){if(ui==IntPtr.Zero)return;Toggle(false);N.Call(ui,"ToggleMap");}
  public static void ClosePanel(){Toggle(false);}
  internal static void FocusNext(IntPtr field){pendingFocus=field;focusWait=2;}
  static void FocusPending(){
   if(pendingFocus==IntPtr.Zero)return;
   if(!open){pendingFocus=IntPtr.Zero;return;}
   if(focusWait-->0)return;
   if(mouse!=IntPtr.Zero&&N.Bool(N.Call(N.Call(mouse,"get_leftButton"),"get_isPressed")))return;
   var field=pendingFocus;pendingFocus=IntPtr.Zero;
   N.Call(field,"Focus");
  }
  static void Build(IntPtr self){
   ui=self;root=N.Call(self,"get_Root");if(root==IntPtr.Zero)return;
   var user=N.Class("CarrotPlanet.dll","CarrotPlanet","UserData");string data=Environment.GetEnvironmentVariable("CARROT_USER_DATA");if(string.IsNullOrWhiteSpace(data))data=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData),"TikMnG","CarrotPlanet",WorldSetup.StorageSchema);data=Path.GetFullPath(data);Directory.CreateDirectory(data);N.SetStaticRef(user,"_root",N.Text(data));
   var loc=N.Class("CarrotPlanet.dll","CarrotPlanet","Loc");if(N.ReadText(N.Static(loc,"get_CurrentLocale"))!="tr")N.Static(N.Class("CarrotPlanet.dll","CarrotPlanet","GameSettings"),"SetLocale",A.String("tr"));root=N.Call(self,"get_Root");
   DataRoot=data;N.Log("Isolated save root: "+data);
   // A normal game UiScreen participates in the game's own modal/cursor rules.
   screen=N.Construct(N.Class("CarrotPlanet.dll","CarrotPlanet.UI","UiScreen"),A.String("tikmng-carrot-screen"));var screenRoot=N.RefField(screen,"Root");N.Call(root,"Add",A.Ref(screenRoot));N.Call(N.RefField(ui,"_screens"),"Add",A.Ref(screen));N.Call(screen,"SetVisible",A.B(false));N.Log("Custom screen cursor="+N.Bool(N.Call(screen,"get_WantsCursor"))+" modal="+N.Bool(N.Call(screen,"get_Modal")));
   // Root is kept alive by the game's visual hierarchy.
   buildingGroup=1;panel=NativeMenu.Build(root);status=NativeMenu.Status;Display(panel,false);
   hud=Box(root,0,0,1,1,0);counterPlate=Box(hud,0,0,310,131,.94f);Fill(counterPlate,.17f,.095f,.28f,.94f);foreach(var side in new[]{"borderTopWidth","borderRightWidth","borderBottomWidth","borderLeftWidth"})Length(counterPlate,side,2*Scale);foreach(var side in new[]{"borderTopColor","borderRightColor","borderBottomColor","borderLeftColor"})N.Call(Style(counterPlate),"set_"+side,A.Bytes(Color(.98f,.55f,.18f,1)));CarrotIcon(counterPlate);carrotLabel=Label(counterPlate,"0",76,9,221,53,34);var caption=Label(counterPlate,"KALAN HAVUÇ",76,60,221,23,17);Ink(caption,1f,.71f,.28f);winLabel=Label(counterPlate,"W 0/10",76,84,221,19,13);Ink(winLabel,1f,.82f,.47f);Label(counterPlate,"TikMnG",65,101,60,18,10);joinHint=Label(hud,"Katıl yaz, tavşan ol",0,148,310,20,12);Ink(joinHint,1f,.82f,.47f);Fill(joinHint,.17f,.095f,.28f,.94f);Round(joinHint,8);N.Call(joinHint,"set_pickingMode",A.I(1));PendingPlantUi.Build(hud);bagPlate=Box(hud,0,0,1,1,0);bagLabel=Label(bagPlate,"",0,0,1,1,1);Display(bagPlate,false);toolLabel=Label(hud,"El · En üst seviye",0,0,390,34,19);ActionToast.Build(root);HelperPortraits.Build(root);NativeReactions.Build(root);TitleBrand.Build(root);CarrotMapGlow.Build(root);NativeCarrotGuide.Build(root);HandHarvestIndicator.Build(root);RoundFinish.Build(root);NativePrison.Build(root);CharacterCreationPrompt.Build(root);buildingGroup=4;NativePauseUi.Build(root);
   buildingGroup=2;titleMenu=Box(root,120,390,305,267,.98f);Button(titleMenu,"Oyuna Başla",14,14,277,delegate(){choice=true;});Button(titleMenu,"Yayına Bağlan",14,61,277,delegate(){OpenPanel();});Button(titleMenu,"Ayarlar",14,108,277,delegate(){N.Call(N.Call(ui,"get_Settings"),"SetVisible",A.B(true));});Button(titleMenu,"Görünüm",14,155,277,delegate(){N.Call(N.Call(ui,"get_Appearance"),"Open",A.Ref(IntPtr.Zero));});Button(titleMenu,"Oyundan Çık",14,202,277,delegate(){N.Static(N.Class("CarrotPlanet.dll","CarrotPlanet","Session"),"Quit");});
   buildingGroup=3;startMenu=Box(root,120,390,390,250,.99f);Label(startMenu,"NASIL BAŞLAYALIM?",12,10,365,37,23);Button(startMenu,"Kaldığın Yerden Devam Et",14,58,360,delegate(){Command("continue",0,"");});Button(startMenu,"En Baştan Başla",14,105,360,delegate(){Command("new",0,"");});Button(startMenu,"Geri",14,152,360,delegate(){choice=false;});startStatus=Label(startMenu,"",14,196,360,46,12);Ink(startStatus,1,.72f,.40f);N.Call(Style(startStatus),"set_whiteSpace",A.Bytes(Enum(0)));Display(startMenu,false);
   N.Call(N.Call(ui,"get_Demo"),"SetVisible",A.B(false));built=true;N.Log("TIKMNG_CARROT_UI_READY");
  }
  public static void StartResult(bool accepted,string text){choice=!accepted;if(startStatus!=IntPtr.Zero)N.Call(startStatus,"set_text",A.String(text??""));}
  static void Command(string action,int amount,string text){GameControl.Enqueue(action,amount,text);}
  static void Toggle(bool value){open=value;N.Call(screen,"SetVisible",A.B(open));Display(panel,open);if(open){N.Call(panel,"BringToFront");} SetCursor(open);N.Log("B panel "+(open?"open":"closed"));}
  public static void OpenPanel(){Toggle(true);}
  public static bool PanelOpen(){return open;}
  public static bool OwnScreenOpen(IntPtr candidate){return candidate==screen&&open;}
  static void SetCursor(bool visible){var type=N.Class("UnityEngine.CoreModule.dll","UnityEngine","Cursor");N.Static(type,"set_lockState",A.I(visible?0:1));N.Static(type,"set_visible",A.B(visible));}
  static void HudLabels(IntPtr e,int depth){if(e==IntPtr.Zero||depth>7)return;if(N.ObjectName(e)=="Label"){string text=N.ReadText(N.Call(e,"get_text"));if(text=="F4")N.Call(e,"set_text",A.String("Q"));if(text=="İNŞAAT"||text=="İNŞA ET")N.Call(e,"set_text",A.String("YAYIN VE EYLEMLER"));if(text.IndexOf("ANA GEMİ SİPARİŞİ",StringComparison.OrdinalIgnoreCase)>=0||text.IndexOf("MOTHERSHIP ORDER",StringComparison.OrdinalIgnoreCase)>=0)Display(N.Call(e,"get_parent"),false);}int count=N.Int(N.Call(e,"get_childCount"));for(int i=0;i<Math.Min(count,24);i++)HudLabels(N.Call(e,"get_Item",A.I(i)),depth+1);}
  static bool Pressed(IntPtr key){return key!=IntPtr.Zero&&N.Bool(N.Call(key,"get_wasPressedThisFrame"));}
  static bool EditingText(){if(!open)return false;try{var host=N.Call(root,"get_panel");var focus=N.Call(N.Call(host,"get_focusController"),"get_focusedElement");string name=N.ObjectName(focus);return name.Contains("TextInput")||name.Contains("TextField");}catch{return false;}}
  static bool Inside(IntPtr e,float x,float y){var box=N.CopyUnboxed(N.Call(e,"get_worldBound"),16);float left=BitConverter.ToSingle(box,0),top=BitConverter.ToSingle(box,4),w=BitConverter.ToSingle(box,8),h=BitConverter.ToSingle(box,12);return w>0&&h>0&&x>=left&&x<=left+w&&y>=top&&y<=top+h;}
  static bool Visible(IntPtr e){return e!=IntPtr.Zero&&N.Bool(N.Call(e,"get_visible"));}
  public static void Tick(IntPtr self){
   ticks++;if(!built){if(ticks>=120&&ticks%10==0&&!buildAttempted){buildAttempted=true;Build(self);}return;}
   if(N.Call(titleMenu,"get_parent")!=N.Call(self,"get_Root")){N.Log("UI rebuilt by game; reattaching overlay.");root=N.Call(self,"get_Root");foreach(var item in new[]{hud,titleMenu,startMenu,N.RefField(screen,"Root"),panel})N.Call(root,"Add",A.Ref(item));N.Call(N.RefField(self,"_screens"),"Add",A.Ref(screen));ActionToast.Reattach(root);HelperPortraits.Reattach(root);NativeReactions.Reattach(root);TitleBrand.Reattach(root);CarrotMapGlow.Reattach(root);NativeCarrotGuide.Reattach(root);HandHarvestIndicator.Reattach(root);RoundFinish.Reattach(root);NativePrison.Reattach(root);CharacterCreationPrompt.Reattach(root);NativePauseUi.Reattach(root);counterIcon=IntPtr.Zero;}
   ui=self;NativeHubBrand.Tick(self);
   keyboard=N.Static(N.Class("Unity.InputSystem.dll","UnityEngine.InputSystem","Keyboard"),"get_current");mouse=N.Static(N.Class("Unity.InputSystem.dll","UnityEngine.InputSystem","Mouse"),"get_current");
   var controls=N.Class("CarrotPlanet.dll","CarrotPlanet","Controls");var plantAction=N.StaticRef(controls,"PlantMode");if(plantAction!=IntPtr.Zero)N.Call(plantAction,"Disable");var buildAction=N.StaticRef(controls,"BuildMenu");if(buildAction!=IntPtr.Zero)N.Call(buildAction,"Disable");
   if(keyboard!=IntPtr.Zero){var key=N.Call(keyboard,"get_bKey");bool down=N.Bool(N.Call(key,"get_isPressed")),pulse=Pressed(key);if((down&&!bDown||pulse&&!bPulse)&&!EditingText()){if(open)Toggle(false);else OpenPanel();}bDown=down;bPulse=pulse;}
   if(open&&keyboard!=IntPtr.Zero&&Pressed(N.Call(keyboard,"get_escapeKey")))Toggle(false);
   if(open){SetCursor(true);N.Call(panel,"BringToFront");}
   var titleScreen=N.Call(ui,"get_Title");bool title=N.Bool(N.Call(titleScreen,"get_Visible"));bool menuVisible=title&&!N.Bool(N.Call(ui,"TopModalOpen"));bool map=N.Bool(N.Static(N.Class("CarrotPlanet.dll","CarrotPlanet","MapView"),"get_Open"));
   Display(titleMenu,menuVisible&&!choice&&!open);Display(startMenu,menuVisible&&choice&&!open);bool clearPlay=!title&&!map&&!open&&!N.Bool(N.Call(ui,"TopModalOpen"));Display(hud,clearPlay);
   var appearance=N.Call(ui,"get_Appearance");
   bool editing=N.Bool(N.Call(appearance,"get_Visible"));
   NativePreviewIsolation.Tick(titleScreen,appearance,title,editing);
   if(title){
    Display(N.RefField(titleScreen,"_preview"),!editing);
    Display(N.RefField(titleScreen,"_community"),false);
    N.Call(Style(N.RefField(titleScreen,"_menu")),"set_visibility",A.Bytes(Enum(1)));
   }
   else {var gameHud=N.Call(ui,"get_Hud");Display(N.RefField(gameHud,"_compassStrip"),false);Display(N.RefField(gameHud,"_compass"),false);var content=N.RefField(gameHud,"_content");if(content!=IntPtr.Zero){Display(N.Call(N.RefField(content,"_orderText"),"get_parent"),false);Display(N.Call(N.RefField(content,"_orderFill"),"get_parent"),false);}N.Call(Style(N.RefField(gameHud,"Root")),"set_visibility",A.Bytes(Enum(map?1:0)));var gauge=N.RefField(gameHud,"_carried");N.Call(N.RefField(gauge,"_cap"),"set_text",A.String("/ ∞"));N.Call(N.RefField(gauge,"_value"),"set_text",A.String(GameControl.CollectedTotal.ToString("N0",System.Globalization.CultureInfo.GetCultureInfo("tr-TR"))));Display(N.RefField(gauge,"_percent"),false);var mapUi=N.Call(ui,"get_Map");N.Call(Style(N.RefField(mapUi,"Root")),"set_visibility",A.Bytes(Enum(map?1:0)));}
   if(ticks%12==0){var state=GameControl.State();N.Call(carrotLabel,"set_text",A.String(state.CarrotText));N.Call(bagLabel,"set_text",A.String(state.BagText));N.Call(toolLabel,"set_text",A.String(state.ToolText));
    var rb=N.CopyUnboxed(N.Call(root,"get_worldBound"),16);float width=BitConverter.ToSingle(rb,8)/Scale,height=BitConverter.ToSingle(rb,12)/Scale;rootWidth=width;rootHeight=height;Rect(counterPlate,width/2-155,15,310,131);Rect(joinHint,width/2-155,148,310,20);string wins="W "+RoundFinish.Wins+"/"+RoundSettings.TargetWins;N.Call(winLabel,"set_text",A.String(wins));Length(winLabel,"fontSize",(wins.Length>26?8:wins.Length>20?10:13)*Scale);Rect(toolLabel,width/2-195,height-119,390,34);Rect(titleMenu,width*.094f,Math.Min(height*.55f,height-279),305,267);Rect(startMenu,width*.094f,Math.Min(height*.55f,height-262),390,250);Rect(panel,Math.Max(8,(width-900)/2),Math.Max(8,(height-620)/2),900,620);CarrotMapGlow.Tick(map,width,height);HudInset.Tick(ui,root);NativeToolUi.Tick(ui);var nativeHud=N.Call(ui,"get_Hud");HudLabels(N.RefField(nativeHud,"Right"),0);HudLabels(N.RefField(N.RefField(nativeHud,"_hints"),"Side"),0);var guide=N.RefField(N.RefField(nativeHud,"_content"),"_guide");Display(N.RefField(guide,"Tip"),false);N.Call(Style(N.RefField(guide,"Tip")),"set_visibility",A.Bytes(Enum(1)));var loc=N.Class("CarrotPlanet.dll","CarrotPlanet","Loc");if(N.ReadText(N.Static(loc,"get_CurrentLocale"))!="tr")N.Static(N.Class("CarrotPlanet.dll","CarrotPlanet","GameSettings"),"SetLocale",A.String("tr"));
   }
   TitleBrand.Tick(title?titleScreen:IntPtr.Zero,menuVisible&&!open&&!N.Bool(N.Call(N.Call(ui,"get_Appearance"),"get_Visible")),rootWidth,rootHeight,Math.Min(rootHeight*.55f,rootHeight-279));
   ActionToast.Tick(clearPlay,rootWidth,rootHeight);NativeReactions.Tick(clearPlay,rootWidth,rootHeight);
   PendingPlantUi.Tick(clearPlay,rootWidth);
   HandHarvestIndicator.Tick(false,rootWidth,rootHeight,ticks);NativeHarvestAim.Tick(clearPlay);NativeCarrotGuide.Tick(clearPlay,rootWidth,ticks);
   if(ticks%2==0)HelperPortraits.Tick(clearPlay?NativeViewerRabbits.WithHelpers(NativeHelpers.GetActive()):null,clearPlay,rootWidth,rootHeight);
   CharacterCreationPrompt.Tick(menuVisible&&!choice&&!open&&!N.Bool(N.Call(N.Call(ui,"get_Appearance"),"get_Visible")),rootWidth,rootHeight,rootWidth*.094f+14,Math.Min(rootHeight*.55f,rootHeight-279)+155,277,38);
   RoundFinish.Tick(clearPlay,rootWidth,rootHeight);NativePrison.Present(clearPlay,rootWidth,rootHeight);NativePauseUi.Tick(ui,root,rootWidth,rootHeight);
   if(open)NativeMenu.Tick();
   if(mouse!=IntPtr.Zero&&Pressed(N.Call(mouse,"get_leftButton"))){var control=N.Call(mouse,"get_position");var vec=N.Call(control,"ReadValue");var data=N.CopyUnboxed(vec,8);float x=BitConverter.ToSingle(data,0),y=BitConverter.ToSingle(data,4);int height=N.Int(N.Static(N.Class("UnityEngine.CoreModule.dll","UnityEngine","Screen"),"get_height"));var rb=N.CopyUnboxed(N.Call(root,"get_worldBound"),16);float rh=BitConverter.ToSingle(rb,12);int width=N.Int(N.Static(N.Class("UnityEngine.CoreModule.dll","UnityEngine","Screen"),"get_width"));x=x/width*BitConverter.ToSingle(rb,8);y=(height-y)/height*rh;
    int group=open?1:menuVisible?(choice?3:2):NativePauseUi.ProducerVisible?4:0;for(int i=clicks.Count-1;i>=0;i--){var item=clicks[i];if(groups[item.Item1]==group&&(!clickRules.ContainsKey(item.Item1)||clickRules[item.Item1]())&&Visible(item.Item1)&&Inside(item.Item1,x,y)){try{item.Item2();}catch(Exception ex){if(open)NativeMenu.Notify(ex.Message);else Message(ex.Message);}break;}}
   }
   FocusPending();
   if(open&&!NativeMenu.ShowingFeedback&&deferredMessage!=null){
    N.Call(status,"set_text",A.String(deferredMessage));deferredMessage=null;
   }
  }
 }
}
