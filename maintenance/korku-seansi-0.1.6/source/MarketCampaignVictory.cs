using System;
using System.IO;
using UnityEngine;
using UnityEngine.UI;
using UnityEngine.EventSystems;
using UnityEngine.InputSystem.UI;
namespace TikMnG.Market {
 // Owns only the terminal presentation/input. The survival host commits the
 // ten-stage result before showing this, and owns the explicit restart.
 internal sealed class MarketCampaignVictory:MonoBehaviour {
  GameObject root,input;EventSystem previous;bool previousEnabled;Action restart;
  Text score,error;Button button;Font font;RectTransform halo;Texture2D backdrop;
  internal void Initialize(Action action){restart=action;}
  internal void Render(bool visible,long wins){
   if(!visible){if(root!=null&&root.activeSelf){root.SetActive(false);ReleaseInput();Cursor.lockState=CursorLockMode.Locked;Cursor.visible=false;}return;}
   if(root==null)Build();
   if(!root.activeSelf){root.SetActive(true);AcquireInput();}
   score.text="10 / 10 ETAP TAMAMLANDI     ·     WIN  "+wins;
   Cursor.lockState=CursorLockMode.None;Cursor.visible=true;
  }
  void Build(){
   font=Resources.GetBuiltinResource<Font>("LegacyRuntime.ttf");
   root=new GameObject("TikMnG Ten Stages Victory",typeof(RectTransform),typeof(Canvas),typeof(CanvasScaler),typeof(GraphicRaycaster));root.transform.SetParent(transform,false);root.SetActive(false);
   var c=root.GetComponent<Canvas>();c.renderMode=RenderMode.ScreenSpaceOverlay;c.sortingOrder=32755;
   var scale=root.GetComponent<CanvasScaler>();scale.uiScaleMode=CanvasScaler.ScaleMode.ScaleWithScreenSize;scale.referenceResolution=new Vector2(1920,1080);scale.matchWidthOrHeight=.5f;
   AddBackdrop();
   var shade=Box(root.transform,"Victory shade",0,0,1920,1080,new Color(0,0,0,backdrop==null?1:.84f));shade.anchorMin=Vector2.zero;shade.anchorMax=Vector2.one;shade.offsetMin=shade.offsetMax=Vector2.zero;
   Color gold=new Color(1,.77f,.37f);
   Label("Brand","TikMnG  /  KORKU SEANSI",0,300,1000,45,26,new Color(.75f,.68f,.85f));
   halo=Box(root.transform,"Crown light",0,223,210,2,gold);
   Label("Survived","YAYINCI\nHEPİNİZİ ELEDİ",0,90,1500,210,78,new Color(1,.96f,.84f));
   Label("Final caption","On etap. Tek kazanan.",0,-70,1200,55,30,gold);
   for(int i=0;i<10;i++){
    var tile=Box(root.transform,"Completed stage "+(i+1),(i-4.5f)*62,-155,48,48,new Color(.35f,.23f,.15f));
    Text t=TextAt(tile,"Stage",(i+1).ToString(),0,0,48,48,22,gold);
   }
   score=Label("Completed total","",0,-232,1400,45,23,new Color(.78f,.76f,.83f));
   var r=Box(root.transform,"Restart campaign",0,-325,480,72,new Color(.8f,.42f,.14f));
   button=r.gameObject.AddComponent<Button>();button.targetGraphic=r.GetComponent<Image>();
   var colors=button.colors;colors.normalColor=Color.white;colors.highlightedColor=new Color(1,1,.75f);colors.pressedColor=new Color(.7f,.6f,.4f);button.colors=colors;
   TextAt(r,"Restart caption","OYUNA BAŞTAN BAŞLA",0,0,450,65,25,new Color(1,.98f,.92f));
   button.onClick.AddListener(delegate{button.interactable=false;try{restart();}catch(Exception e){error.text="Başlatılamadı: "+e.GetBaseException().Message;}finally{button.interactable=true;}});
   error=Label("Restart feedback","1. etap · 5 dakika · 3 yaratık",0,-392,1500,42,20,new Color(.73f,.7f,.78f));
  }
  void Update(){if(root!=null&&root.activeSelf&&halo!=null){halo.localScale=new Vector3(1f+.08f*Mathf.Sin(Time.unscaledTime*1.2f),1,1);Cursor.lockState=CursorLockMode.None;Cursor.visible=true;}}
  void AddBackdrop(){
   try{
    string file=Path.Combine(MarketPlugin.Instance.GameRoot,"TikMnGAssets","korku-seansi-menu-v1.png");
    if(!File.Exists(file)||new FileInfo(file).Length>12*1024*1024)return;
    backdrop=new Texture2D(2,2,TextureFormat.RGBA32,false);
    if(!ImageConversion.LoadImage(backdrop,File.ReadAllBytes(file))||backdrop.width>4096||backdrop.height>4096){Destroy(backdrop);backdrop=null;return;}
    var obj=new GameObject("Victory atmosphere",typeof(RectTransform),typeof(RawImage),typeof(AspectRatioFitter));obj.transform.SetParent(root.transform,false);var image=obj.GetComponent<RawImage>();image.texture=backdrop;image.raycastTarget=false;
    var r=image.rectTransform;r.anchorMin=Vector2.zero;r.anchorMax=Vector2.one;r.offsetMin=r.offsetMax=Vector2.zero;var fit=obj.GetComponent<AspectRatioFitter>();fit.aspectMode=AspectRatioFitter.AspectMode.EnvelopeParent;fit.aspectRatio=(float)backdrop.width/backdrop.height;
   }catch{if(backdrop!=null)Destroy(backdrop);backdrop=null;}
  }
  void AcquireInput(){previous=EventSystem.current;previousEnabled=previous!=null&&previous.enabled;if(previous!=null)previous.enabled=false;input=new GameObject("TikMnG Victory Input",typeof(EventSystem),typeof(InputSystemUIInputModule));input.transform.SetParent(transform,false);input.GetComponent<InputSystemUIInputModule>().AssignDefaultActions();EventSystem.current=input.GetComponent<EventSystem>();}
  void ReleaseInput(){if(input!=null){input.SetActive(false);Destroy(input);input=null;}if(previous!=null){previous.enabled=previousEnabled;if(previousEnabled)EventSystem.current=previous;}previous=null;}
  RectTransform Box(Transform parent,string name,float x,float y,float w,float h,Color color){var r=new GameObject(name,typeof(RectTransform),typeof(Image)).GetComponent<RectTransform>();r.SetParent(parent,false);r.anchorMin=r.anchorMax=r.pivot=new Vector2(.5f,.5f);r.anchoredPosition=new Vector2(x,y);r.sizeDelta=new Vector2(w,h);r.GetComponent<Image>().color=color;return r;}
  Text TextAt(Transform parent,string name,string text,float x,float y,float w,float h,int size,Color color){var t=new GameObject(name,typeof(RectTransform),typeof(Text)).GetComponent<Text>();t.transform.SetParent(parent,false);t.font=font;t.text=text;t.fontSize=size;t.fontStyle=FontStyle.Bold;t.alignment=TextAnchor.MiddleCenter;t.color=color;t.supportRichText=false;t.raycastTarget=false;var r=t.rectTransform;r.anchorMin=r.anchorMax=r.pivot=new Vector2(.5f,.5f);r.anchoredPosition=new Vector2(x,y);r.sizeDelta=new Vector2(w,h);return t;}
  Text Label(string name,string text,float x,float y,float w,float h,int size,Color color){return TextAt(root.transform,name,text,x,y,w,h,size,color);}
  void OnDestroy(){ReleaseInput();if(root!=null)Destroy(root);if(backdrop!=null)Destroy(backdrop);}
 }
}
