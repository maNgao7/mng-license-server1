using System;
using System.Linq;
using System.Reflection;
using System.IO;
using HarmonyLib;
using UnityEngine;
using UnityEngine.UI;
using UnityEngine.EventSystems;
using UnityEngine.InputSystem.UI;
using LastCall.UI;
namespace TikMnG.Market {
 internal sealed class MarketTitleMenu:MonoBehaviour {
  GameObject overlay,menu,loading,eventRoot;EventSystem previousEvents;bool previousEnabled;
  MarketPlugin host;Font font;Text loadingText,detail,connection;Button play;
  bool ready,starting,entered,settings;double began;string error="";
  Texture2D artwork;GameObject settingsBack;
  static readonly FieldInfo PauseRoot=AccessTools.Field(typeof(PauseMenu),"menuRoot");
  static readonly FieldInfo SettingsPanel=AccessTools.Field(typeof(PauseMenu),"settingsPanel");
  internal bool BlocksPlay {get{return !entered;}}
  internal bool Ready {get{return ready;}}
  internal bool Starting {get{return starting;}}
  internal bool SettingsOpen {get{return settings;}}
  internal void Initialize(MarketPlugin owner){host=owner;began=Time.unscaledTimeAsDouble;Build();}
  void Build(){
   font=Resources.GetBuiltinResource<Font>("LegacyRuntime.ttf");
   overlay=new GameObject("TikMnG Market Entrance",typeof(RectTransform),typeof(Canvas),typeof(CanvasScaler),typeof(GraphicRaycaster));overlay.transform.SetParent(transform,false);
   var canvas=overlay.GetComponent<Canvas>();canvas.renderMode=RenderMode.ScreenSpaceOverlay;canvas.sortingOrder=32740;
   var scale=overlay.GetComponent<CanvasScaler>();scale.uiScaleMode=CanvasScaler.ScaleMode.ScaleWithScreenSize;scale.referenceResolution=new Vector2(1920,1080);scale.matchWidthOrHeight=.5f;
   LoadArtwork();
   var shade=Box(overlay.transform,"Backdrop",new Vector2(1920,1080),Vector2.zero,new Color(.015f,.013f,.025f,artwork==null?.84f:.14f));
   shade.anchorMin=Vector2.zero;shade.anchorMax=Vector2.one;shade.offsetMin=shade.offsetMax=Vector2.zero;
   menu=new GameObject("Entrance menu",typeof(RectTransform));menu.transform.SetParent(overlay.transform,false);
   Label(menu.transform,"Brand","TikMnG",-460,350,780,60,42,new Color(1,.65f,.29f));
   var heading=Label(menu.transform,"Heading","KORKU\nSEANSI",-460,175,820,280,120,new Color(1,.97f,.90f));
   heading.fontStyle=FontStyle.Bold;heading.lineSpacing=.87f;
   var shadow=heading.gameObject.AddComponent<Shadow>();shadow.effectColor=new Color(0,0,0,.85f);shadow.effectDistance=new Vector2(3,-5);
   Box(menu.transform,"Title underline",new Vector2(92,3),new Vector2(-460,3),new Color(.96f,.48f,.12f));
   detail=Label(menu.transform,"Rules","",-460,-43,660,48,20,new Color(.85f,.82f,.86f));
   play=Button(menu.transform,"Oyuna Başla",-460,-124,delegate{try{host.StartGame();}catch(Exception e){error=e.Message;}});
   var primary=play.colors;primary.normalColor=new Color(.96f,.48f,.12f);primary.highlightedColor=primary.selectedColor=new Color(1,.65f,.28f);primary.pressedColor=new Color(.8f,.35f,.06f);play.colors=primary;
   Button(menu.transform,"Yayın Bağlantısı ve Eylemler",-460,-208,host.OpenLivePanel);
   Button(menu.transform,"Ayarlar",-460,-292,OpenSettings);
   connection=Label(menu.transform,"Connection","",-460,-364,700,45,17,new Color(.73f,.7f,.77f));
   Label(menu.transform,"Atmosphere hint","SESSİZ KAL.  ÇIKIŞI BUL.",-460,-440,700,40,22,new Color(.85f,.82f,.86f));
   var backCanvas=new GameObject("Entrance settings return",typeof(RectTransform),typeof(Canvas),typeof(CanvasScaler),typeof(GraphicRaycaster));backCanvas.transform.SetParent(transform,false);settingsBack=backCanvas;
   backCanvas.GetComponent<Canvas>().renderMode=RenderMode.ScreenSpaceOverlay;backCanvas.GetComponent<Canvas>().sortingOrder=32750;
   var backScale=backCanvas.GetComponent<CanvasScaler>();backScale.uiScaleMode=CanvasScaler.ScaleMode.ScaleWithScreenSize;backScale.referenceResolution=new Vector2(1920,1080);backScale.matchWidthOrHeight=.5f;
   Button(backCanvas.transform,"Girişe Dön",0,-445,CloseSettings);settingsBack.SetActive(false);
   loading=new GameObject("Loading",typeof(RectTransform));loading.transform.SetParent(overlay.transform,false);
   loadingText=Label(loading.transform,"Loading status","MARKET YÜKLENİYOR…",0,0,1000,120,32,Color.white);
   menu.SetActive(false);AcquireEvents();
  }
  internal void BeginPlay(){CloseSettings();starting=true;error="";}
  void LoadArtwork(){
   try{
    string path=Path.Combine(host.GameRoot,"TikMnGAssets","korku-seansi-menu-v1.png");
    if(!File.Exists(path)||new FileInfo(path).Length>12*1024*1024)return;
    artwork=new Texture2D(2,2,TextureFormat.RGBA32,false);
    if(!ImageConversion.LoadImage(artwork,File.ReadAllBytes(path))||artwork.width>4096||artwork.height>4096){Destroy(artwork);artwork=null;return;}
    var image=new GameObject("Korku Seansı artwork",typeof(RectTransform),typeof(RawImage),typeof(AspectRatioFitter));image.transform.SetParent(overlay.transform,false);
    var raw=image.GetComponent<RawImage>();raw.texture=artwork;raw.raycastTarget=false;
    var rect=raw.rectTransform;rect.anchorMin=Vector2.zero;rect.anchorMax=Vector2.one;rect.offsetMin=rect.offsetMax=Vector2.zero;
    var fit=image.GetComponent<AspectRatioFitter>();fit.aspectMode=AspectRatioFitter.AspectMode.EnvelopeParent;fit.aspectRatio=(float)artwork.width/artwork.height;
   }catch{if(artwork!=null)Destroy(artwork);artwork=null;}
  }
  void Update(){
   if(host==null||entered)return;
   var director=MarketPlugin.Director();var player=MarketPlugin.LocalPlayer();
   bool next=director!=null&&player!=null&&player.Object!=null&&player.Object.IsValid;
   if(next&&!ready){ready=true;host.WelcomeAnnouncer();}
   if(starting&&host.Survival!=null&&host.Survival.Round.Phase=="surviving"){
    entered=true;starting=false;overlay.SetActive(false);ReleaseEvents();Cursor.lockState=CursorLockMode.Locked;Cursor.visible=false;return;
   }
   if(settings){var pause=UnityEngine.Object.FindObjectsByType<PauseMenu>().FirstOrDefault();var root=pause==null?null:PauseRoot.GetValue(pause) as GameObject;var panel=pause==null?null:SettingsPanel.GetValue(pause) as Component;if((root==null||!root.activeInHierarchy)&&(panel==null||!panel.gameObject.activeInHierarchy))settings=false;}
   settingsBack.SetActive(settings&&!MarketPlugin.PanelOpen);
   bool visible=!MarketPlugin.PanelOpen&&!settings;
   overlay.SetActive(visible);menu.SetActive(ready&&!starting);loading.SetActive(!ready||starting);
   loadingText.text=starting?"MARKET AÇILIYOR…":Time.unscaledTimeAsDouble-began>45?"YÜKLEME BEKLENENDEN UZUN SÜRDÜ\nPencereyi kapatıp tekrar deneyebilirsin.":"MARKET YÜKLENİYOR…";
   double seconds=host.Survival==null?300:host.Survival.Duration;
   int count=host.Survival==null?3:host.Survival.CreatureCount;
   detail.text=(host.Settings.stagedDifficulty?"ETAP "+host.Survival.Stage+" / 10     ·     ":"")+"KAÇIŞ  "+Math.Floor(seconds/60).ToString("00")+":"+(seconds%60).ToString("00")+"     ·     "+count+" YARATIK     ·     3 CAN";
   connection.text=error.Length>0?error:host.ConnectionStatus;
   play.interactable=ready&&!starting;
   if(visible){Cursor.lockState=CursorLockMode.None;Cursor.visible=true;}
  }
  internal void OpenSettings(){
   try{var pause=UnityEngine.Object.FindObjectsByType<PauseMenu>().FirstOrDefault();if(pause==null)throw new InvalidOperationException("Ayarlar hazırlanıyor.");AccessTools.Method(typeof(PauseMenu),"SetOpen").Invoke(pause,new object[]{true});AccessTools.Method(typeof(PauseMenu),"ShowSettings").Invoke(pause,new object[]{true});settings=true;overlay.SetActive(false);}
   catch(Exception){error="Ayarlar açılamadı; tekrar dene.";}
  }
  internal void CloseSettings(){
   if(settings){var pause=UnityEngine.Object.FindObjectsByType<PauseMenu>().FirstOrDefault();if(pause!=null)AccessTools.Method(typeof(PauseMenu),"SetOpen").Invoke(pause,new object[]{false});}
   settings=false;if(settingsBack!=null)settingsBack.SetActive(false);
  }
  void AcquireEvents(){
   previousEvents=EventSystem.current;previousEnabled=previousEvents!=null&&previousEvents.enabled;
   if(previousEvents!=null)previousEvents.enabled=false;
   eventRoot=new GameObject("TikMnG Entrance Input",typeof(EventSystem),typeof(InputSystemUIInputModule));eventRoot.transform.SetParent(transform,false);eventRoot.GetComponent<InputSystemUIInputModule>().AssignDefaultActions();EventSystem.current=eventRoot.GetComponent<EventSystem>();
  }
  void ReleaseEvents(){if(eventRoot!=null){eventRoot.SetActive(false);Destroy(eventRoot);eventRoot=null;}if(previousEvents!=null){previousEvents.enabled=previousEnabled;if(previousEnabled)EventSystem.current=previousEvents;}previousEvents=null;}
  RectTransform Box(Transform parent,string name,Vector2 size,Vector2 position,Color color){var o=new GameObject(name,typeof(RectTransform),typeof(Image));o.transform.SetParent(parent,false);var r=o.GetComponent<RectTransform>();r.anchorMin=r.anchorMax=r.pivot=new Vector2(.5f,.5f);r.sizeDelta=size;r.anchoredPosition=position;o.GetComponent<Image>().color=color;return r;}
  Text Label(Transform parent,string name,string text,float x,float y,float width,float height,int size,Color color){var o=new GameObject(name,typeof(RectTransform),typeof(Text));o.transform.SetParent(parent,false);var t=o.GetComponent<Text>();t.font=font;t.text=text;t.fontSize=size;t.color=color;t.alignment=TextAnchor.MiddleCenter;t.supportRichText=false;t.raycastTarget=false;var r=t.rectTransform;r.anchorMin=r.anchorMax=r.pivot=new Vector2(.5f,.5f);r.sizeDelta=new Vector2(width,height);r.anchoredPosition=new Vector2(x,y);return t;}
  Button Button(Transform parent,string text,float x,float y,Action action){var r=Box(parent,text,new Vector2(560,66),new Vector2(x,y),Color.white);var b=r.gameObject.AddComponent<Button>();b.targetGraphic=r.GetComponent<Image>();var colors=b.colors;colors.normalColor=new Color(.11f,.07f,.16f,.85f);colors.highlightedColor=colors.selectedColor=new Color(.31f,.15f,.51f,.98f);colors.pressedColor=new Color(.73f,.35f,.12f);colors.disabledColor=new Color(.2f,.15f,.25f);b.colors=colors;b.onClick.AddListener(()=>action());Label(r,text+" caption",text,0,0,530,56,25,new Color(1,.97f,.90f));return b;}
  internal object Diagnostics {get{var pause=UnityEngine.Object.FindObjectsByType<PauseMenu>().FirstOrDefault();var panel=pause==null?null:SettingsPanel.GetValue(pause) as Component;return new{active=BlocksPlay,ready=ready,starting=starting,entered=entered,settingsOpen=settings,nativeSettingsVisible=panel!=null&&panel.gameObject.activeInHierarchy&&panel.GetComponentsInChildren<Text>().Any(t=>t.enabled&&t.text.Length>0),error=error};}}
  void OnDestroy(){ReleaseEvents();if(overlay!=null)Destroy(overlay);if(settingsBack!=null)Destroy(settingsBack);if(artwork!=null)Destroy(artwork);}
 }
}
