using System;
using System.Reflection;
using System.Collections.Generic;
using System.Globalization;
using HarmonyLib;
using UnityEngine;
using UnityEngine.UI;
using LastCall.Player;
using LastCall.Shift;
using LastCall.UI;
using Fusion;
namespace TikMnG.Market {
 // Own only the failure visual/input interval. Never write native IsDead,
 // revive, suppress PlayerView.Render, or interfere with a successful escape.
 internal sealed class MarketDeathPresentation : MonoBehaviour {
  internal readonly SurvivalFailure Flow=new SurvivalFailure();
  internal static MarketDeathPresentation Current;
  Harmony patches;GameObject overlay,content;CanvasGroup group;Text title,countdown,pageLabel,emptyLabel;RectTransform grid;
  Texture2D circleTexture;Sprite circleSprite;Font font;
  bool warned;double began,nextPortraitPoll;int requests,presentations,page=-1,portraitsLoaded;
  const int PageSize=64;
  const float GridWidth=1664f,GridHeight=624f;
  int displayedCountdown=int.MinValue;
  sealed class Contributor {internal string Name,Avatar,Count;}
  sealed class Tile {internal GameObject Root;internal RawImage Photo;internal Text Initial;internal Texture2D Owned;internal Contributor Person;internal bool Requested;internal double RequestedAt;}
  readonly List<Contributor> contributors=new List<Contributor>();
  readonly List<Tile> tiles=new List<Tile>(PageSize);
  static readonly MethodInfo HideResults=AccessTools.Method(typeof(ResultsScreen),"Show");
  static readonly PropertyInfo PhaseTimer=AccessTools.Property(typeof(ShiftDirector),"PhaseTimer");
  internal bool Active {get{return Flow.Active;}}
  internal object Diagnostics {get{
   double now=Time.realtimeSinceStartupAsDouble,alpha=Flow.BlackAlpha(now),elapsed=presentations==0?0:Math.Max(0,now-began);
   string phase=!Flow.Active?"idle":Flow.Revealing?"revealing":Flow.RestartRequested?"waiting_native_round":elapsed<SurvivalFailure.CatchSeconds?"native_caught":alpha<1?"fade_black":"death_title";
   return new{active=Flow.Active,phase=phase,alpha=alpha,title=Flow.ShowTitle(now)?"Seni öldüren kişiler":"",deathTitle=Flow.ShowTitle(now)?"ÖLDÜN":"",countdown=Flow.Countdown(now),holdSeconds=SurvivalFailure.HoldSeconds,contributors=contributors.Count,contributorCount=contributors.Count,visibleContributors=tiles.Count,profileCount=OwnedTextureCount(),page=page<0?0:page+1,pages=Math.Max(1,(contributors.Count+PageSize-1)/PageSize),pageCount=Math.Max(1,(contributors.Count+PageSize-1)/PageSize),portraitsLoaded=portraitsLoaded,ownedTextures=OwnedTextureCount(),requests=requests,presentations=presentations,time=now,elapsed=elapsed,roundId=Flow.RoundId,restartRequested=Flow.RestartRequested,revealing=Flow.Revealing};
  }}
  internal bool TryRequestRestart(double now,bool nativeRunOver,bool inCaughtSequence){if(!Flow.TryRequestRestart(now,nativeRunOver,inCaughtSequence))return false;requests++;return true;}
  internal void Initialize(){
   Current=this;patches=new Harmony("com.tikmng.lastcallmarket.death-presentation");
   Patch(typeof(ResultsScreen),"Update","ResultsPrefix");
   Patch(typeof(ShiftDirector),"FixedUpdateNetwork","HoldFailureTimer");
   Patch(typeof(PlayerInputReader),"Update","InputPrefix");
   Patch(typeof(PlayerMotor),"Move","InputPrefix");
   Patch(typeof(PauseMenu),"Update","InputPrefix");
  }
  void Patch(Type type,string method,string prefix){patches.Patch(AccessTools.Method(type,method),prefix:new HarmonyMethod(typeof(MarketDeathPresentation),prefix));}
  static bool InputPrefix(){return Current==null||!Current.Active;}
  static bool ResultsPrefix(ResultsScreen __instance){
   if(Current==null||!Current.Active)return true;
   if(__instance.Shown)HideResults.Invoke(__instance,new object[]{false});
   return false;
  }
  static void HoldFailureTimer(ShiftDirector __instance){
   if(Current==null||!Current.Active||Current.Flow.RestartRequested||!__instance.HasStateAuthority)return;
   if(__instance.Phase==MatchPhase.RunFail||__instance.Phase==MatchPhase.Results)
    PhaseTimer.SetValue(__instance,TickTimer.CreateFromSeconds(__instance.Runner,30),null);
  }
  internal bool Begin(string roundId,double now){
   bool completed=MarketPlugin.Instance!=null&&MarketPlugin.Instance.Health!=null&&MarketPlugin.Instance.Health.FatalAnimationCompleted;
   if(!Flow.Begin(roundId,now,completed))return false;
   began=now-(completed?SurvivalFailure.CatchSeconds:0);presentations++;
   if(MarketPlugin.Instance!=null)MarketPlugin.Instance.CloseForCatch();
   ClearTiles();contributors.Clear();page=-1;portraitsLoaded=0;nextPortraitPoll=0;displayedCountdown=int.MinValue;
   var source=MarketPlugin.Instance==null?null:MarketPlugin.Instance.Contributors;
   if(source!=null){var snapshot=source.Snapshot();if(snapshot!=null)foreach(var person in snapshot){if(person==null)continue;contributors.Add(new Contributor{Name=person.Name??"",Avatar=person.Avatar??"",Count=Convert.ToString(person.Count,CultureInfo.InvariantCulture)});}}
   Build();content.SetActive(false);warned=false;return true;
  }
  void Build(){
   if(overlay!=null)return;
   font=Resources.GetBuiltinResource<Font>("LegacyRuntime.ttf");
   BuildCircleMask();
   overlay=new GameObject("TikMnG Death Presentation",typeof(RectTransform),typeof(Canvas),typeof(CanvasGroup));overlay.transform.SetParent(transform,false);
   var canvas=overlay.GetComponent<Canvas>();canvas.renderMode=RenderMode.ScreenSpaceOverlay;canvas.sortingOrder=32767;
   var scaler=overlay.AddComponent<CanvasScaler>();scaler.uiScaleMode=CanvasScaler.ScaleMode.ScaleWithScreenSize;scaler.referenceResolution=new Vector2(1920,1080);scaler.matchWidthOrHeight=.5f;
   group=overlay.GetComponent<CanvasGroup>();group.interactable=false;group.blocksRaycasts=false;group.alpha=0;
   var black=new GameObject("Black fade",typeof(RectTransform),typeof(Image));black.transform.SetParent(overlay.transform,false);
   var rect=black.GetComponent<RectTransform>();rect.anchorMin=Vector2.zero;rect.anchorMax=Vector2.one;rect.offsetMin=rect.offsetMax=Vector2.zero;
   var image=black.GetComponent<Image>();image.color=Color.black;image.raycastTarget=false;
   content=new GameObject("Round contributors",typeof(RectTransform));content.transform.SetParent(overlay.transform,false);
   var contentRect=content.GetComponent<RectTransform>();contentRect.anchorMin=Vector2.zero;contentRect.anchorMax=Vector2.one;contentRect.offsetMin=contentRect.offsetMax=Vector2.zero;
   Label(content.transform,"Death title","ÖLDÜN",0,66,1600,44,26,new Color(.92f,.34f,.33f)).fontStyle=FontStyle.Bold;
   title=Label(content.transform,"Contributors title","Seni öldüren kişiler",0,123,1600,66,48,new Color(.96f,.95f,.93f));
   Label(content.transform,"Contributors context","Bu turdaki hediye gönderenler",0,196,1600,26,18,new Color(.56f,.59f,.65f));
   pageLabel=Label(content.transform,"Page indicator","",0,230,1600,24,16,new Color(.52f,.56f,.62f));
   var gridObject=new GameObject("Contributor grid",typeof(RectTransform));gridObject.transform.SetParent(content.transform,false);grid=gridObject.GetComponent<RectTransform>();TopRect(grid,0,272,GridWidth,GridHeight);
   emptyLabel=Label(content.transform,"Empty contributors","Bu turda katkı kaydı yok.",0,520,1600,54,26,new Color(.63f,.66f,.71f));
   Label(content.transform,"Restart caption","OTOMATİK YENİ TUR",0,922,1600,22,13,new Color(.52f,.56f,.62f));
   countdown=Label(content.transform,"New round countdown","",0,952,1600,46,28,new Color(.9f,.88f,.85f));
   content.SetActive(false);
  }
  void BuildCircleMask(){
   if(circleSprite!=null)return;
   const int side=256;const float radius=127f;
   circleTexture=new Texture2D(side,side,TextureFormat.RGBA32,false);circleTexture.name="Shared contributor circle mask";circleTexture.hideFlags=HideFlags.HideAndDontSave;circleTexture.filterMode=FilterMode.Bilinear;circleTexture.wrapMode=TextureWrapMode.Clamp;
   var pixels=new Color32[side*side];
   for(int y=0;y<side;y++)for(int x=0;x<side;x++){
    float dx=x-127.5f,dy=y-127.5f;
    float alpha=Mathf.Clamp01((radius-Mathf.Sqrt(dx*dx+dy*dy)+.75f)/1.5f);
    pixels[y*side+x]=new Color32(255,255,255,(byte)Mathf.RoundToInt(alpha*255));
   }
   circleTexture.SetPixels32(pixels);circleTexture.Apply(false,true);
   circleSprite=Sprite.Create(circleTexture,new Rect(0,0,side,side),new Vector2(.5f,.5f),100,0,SpriteMeshType.FullRect);circleSprite.name="Shared contributor circle";circleSprite.hideFlags=HideFlags.HideAndDontSave;
  }
  static void TopRect(RectTransform rect,float x,float top,float width,float height){rect.anchorMin=rect.anchorMax=new Vector2(.5f,1);rect.pivot=new Vector2(.5f,1);rect.anchoredPosition=new Vector2(x,-top);rect.sizeDelta=new Vector2(width,height);}
  Text Label(Transform parent,string name,string text,float x,float top,float width,float height,int size,Color color){
   var obj=new GameObject(name,typeof(RectTransform),typeof(Text));obj.transform.SetParent(parent,false);TopRect(obj.GetComponent<RectTransform>(),x,top,width,height);
   var label=obj.GetComponent<Text>();label.font=font;label.text=text;label.fontSize=size;label.alignment=TextAnchor.MiddleCenter;label.color=color;label.raycastTarget=false;label.supportRichText=false;label.horizontalOverflow=HorizontalWrapMode.Wrap;label.verticalOverflow=VerticalWrapMode.Truncate;return label;
  }
  int OwnedTextureCount(){int count=0;foreach(var tile in tiles)if(tile.Owned!=null)count++;return count;}
  void ClearTiles(){
   foreach(var tile in tiles){
    // Disable before deferred Destroy, so page changes never stack live masks.
    if(tile.Root!=null)tile.Root.SetActive(false);
    if(tile.Photo!=null){tile.Photo.texture=null;tile.Photo.enabled=false;}
    if(tile.Owned!=null){Destroy(tile.Owned);tile.Owned=null;}
    if(tile.Root!=null)Destroy(tile.Root);
    tile.Person=null;
   }
   tiles.Clear();
  }
  void PortraitRim(Transform parent,float top,float picture,float thickness){
   var obj=new GameObject("Portrait rim",typeof(RectTransform),typeof(Image));obj.transform.SetParent(parent,false);
   TopRect(obj.GetComponent<RectTransform>(),0,top-thickness,picture+thickness*2,picture+thickness*2);
   var image=obj.GetComponent<Image>();image.sprite=circleSprite;image.color=new Color(.40f,.29f,.31f,.85f);image.raycastTarget=false;
  }
  void ShowPage(int selected){
   ClearTiles();page=selected;nextPortraitPoll=0;
   int start=page*PageSize,count=Math.Min(PageSize,contributors.Count-start),pages=Math.Max(1,(contributors.Count+PageSize-1)/PageSize);
   pageLabel.text=contributors.Count==0?"":contributors.Count.ToString(CultureInfo.InvariantCulture)+" kişi"+(pages>1?" · Sayfa "+(page+1)+" / "+pages:"");
   emptyLabel.gameObject.SetActive(contributors.Count==0);
   if(count<=0)return;
   // Keep the existing 64-person page model. Small groups get large portraits;
   // crowded pages retain room for a circular photo, one name and the count.
   int columns=count<=3?count:count<=8?4:count<=15?5:count<=24?6:count<=42?7:8;
   int rows=(count+columns-1)/columns;
   bool dense=rows>=5;
   float nameHeight=dense?16:28,countHeight=dense?12:20,gap=dense?4:10;
   float cellWidth=Math.Min(360,GridWidth/columns),cellHeight=Math.Min(348,GridHeight/rows);
   float picture=Math.Min(count<=3?272:count<=8?224:184,Math.Min(cellWidth-32,cellHeight-nameHeight-countHeight-gap-(dense?4:8)));
   float portraitTop=(cellHeight-picture-nameHeight-countHeight-gap)*.5f;
   for(int i=0;i<count;i++){
    var person=contributors[start+i];var root=new GameObject("Contributor tile",typeof(RectTransform));root.transform.SetParent(grid,false);
    int inRow=Math.Min(columns,count-(i/columns)*columns);
    float x=(i%columns-(inRow-1)*.5f)*cellWidth,y=(GridHeight-rows*cellHeight)*.5f+(i/columns)*cellHeight;
    TopRect(root.GetComponent<RectTransform>(),x,y,cellWidth,cellHeight);
    PortraitRim(root.transform,portraitTop,picture,dense?1.25f:3f);
    var placeholder=new GameObject("Portrait circle mask",typeof(RectTransform),typeof(Image),typeof(Mask));placeholder.transform.SetParent(root.transform,false);TopRect(placeholder.GetComponent<RectTransform>(),0,portraitTop,picture,picture);var background=placeholder.GetComponent<Image>();background.sprite=circleSprite;background.color=new Color(.075f,.085f,.11f);background.raycastTarget=false;placeholder.GetComponent<Mask>().showMaskGraphic=true;
    string name=person.Name.Length==0?"İzleyici":person.Name;
    string initial=StringInfo.GetNextTextElement(name,0).ToUpperInvariant();
    var fallback=Label(placeholder.transform,"Initial",initial,0,0,picture,picture,(int)Math.Min(78,picture*.36f),new Color(.77f,.80f,.86f));
    var photoObject=new GameObject("Contributor portrait",typeof(RectTransform),typeof(RawImage));photoObject.transform.SetParent(placeholder.transform,false);TopRect(photoObject.GetComponent<RectTransform>(),0,0,picture,picture);var photo=photoObject.GetComponent<RawImage>();photo.raycastTarget=false;photo.enabled=false;
    var caption=Label(root.transform,"Contributor name",name,0,portraitTop+picture+gap,cellWidth-20,nameHeight,dense?14:23,new Color(.93f,.94f,.96f));caption.resizeTextForBestFit=true;caption.resizeTextMinSize=dense?11:14;caption.resizeTextMaxSize=dense?14:23;
    Label(root.transform,"Contribution count","×"+person.Count,0,portraitTop+picture+gap+nameHeight,cellWidth-20,countHeight,dense?11:15,new Color(.57f,.61f,.68f));
    tiles.Add(new Tile{Root=root,Photo=photo,Initial=fallback,Person=person});
   }
  }
  void RefreshContributors(double now){
   int pages=Math.Max(1,(contributors.Count+PageSize-1)/PageSize);
   // Every contributor gets a slot during the ten-second hold. With large
   // lists pages necessarily get shorter; only this page requests portraits.
   double dwell=SurvivalFailure.HoldSeconds/pages;
   int selected=Math.Min(pages-1,(int)(Flow.HoldElapsed(now)/dwell));
   if(selected!=page)ShowPage(selected);
   int left=Flow.Countdown(now);
   if(left!=displayedCountdown){countdown.text=left>0?"Yeni tur · "+left.ToString(CultureInfo.InvariantCulture):"Yeni tur hazırlanıyor…";displayedCountdown=left;}
   if(now<nextPortraitPoll)return;nextPortraitPoll=now+.1;
   var cache=MarketPlugin.Instance==null?null:MarketPlugin.Instance.AvatarCache;if(cache==null)return;
   // Cache capacity is sixteen. Queue a small batch, clone completed images,
   // then continue; never pin borrowed textures or enqueue all 64 together.
   int waiting=0;
   foreach(var tile in tiles){
    if(tile.Owned!=null||String.IsNullOrEmpty(tile.Person.Avatar))continue;
    var borrowed=cache.Get(tile.Person.Avatar);
    if(borrowed!=null){tile.Owned=UnityEngine.Object.Instantiate(borrowed);tile.Photo.texture=tile.Owned;float aspect=(float)tile.Owned.width/tile.Owned.height;tile.Photo.uvRect=aspect>1?new Rect((1-1/aspect)*.5f,0,1/aspect,1):new Rect(0,(1-aspect)*.5f,1,aspect);tile.Photo.enabled=true;tile.Initial.enabled=false;portraitsLoaded++;continue;}
    if(tile.Requested&&now-tile.RequestedAt<5)waiting++;
   }
   foreach(var tile in tiles){
    if(waiting>=8)break;
    if(tile.Owned!=null||tile.Requested||String.IsNullOrEmpty(tile.Person.Avatar))continue;
    cache.Prefetch(tile.Person.Avatar);tile.Requested=true;tile.RequestedAt=now;waiting++;
   }
  }
  internal void Reveal(double now,PlayerHealth health){
   // Only after the supported native RespawnPlayers/Revive path succeeded.
   if(health==null||health.IsDead)return;
   var view=health.GetComponent<PlayerView>();
   if(view!=null){AccessTools.Method(typeof(PlayerView),"OnDeathChanged").Invoke(view,new object[]{false});AccessTools.Method(typeof(PlayerView),"ClearCaughtDarkness").Invoke(view,null);}
   Flow.Reveal(now);
  }
  void LateUpdate(){
   if(overlay==null)return;double now=Time.realtimeSinceStartupAsDouble;
   if(Flow.Active&&MarketPlugin.PanelOpen&&MarketPlugin.Instance!=null)MarketPlugin.Instance.CloseForCatch();
   group.alpha=(float)Flow.BlackAlpha(now);bool show=Flow.ShowTitle(now);if(content.activeSelf!=show)content.SetActive(show);
   if(show)RefreshContributors(now);
   if(Flow.Finish(now)){group.alpha=0;content.SetActive(false);ClearTiles();page=-1;}
  }
  internal void NoteWaiting(double elapsed){if(!warned&&elapsed>45){warned=true;Debug.LogWarning("Death recovery is waiting for native lobby/player/map readiness; no fake revive was applied.");}}
  void OnDestroy(){if(Current==this)Current=null;if(patches!=null)patches.UnpatchSelf();ClearTiles();if(overlay!=null){overlay.SetActive(false);Destroy(overlay);}if(circleSprite!=null)Destroy(circleSprite);if(circleTexture!=null)Destroy(circleTexture);overlay=content=null;circleSprite=null;circleTexture=null;font=null;}
 }
}
