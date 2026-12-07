using System;
using System.Linq;
using System.Collections;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.UI;
using UnityEngine.Rendering.Universal;
using UnityEngine.Rendering;
using UnityEngine.SceneManagement;
using LastCall.Monster;
using LastCall.Audio;
using LastCall.Core;
namespace TikMnG.Market {
 // Snapshot only render meshes into a dedicated camera. Do not clone network
 // behaviours, teleport the real monster, call Kill or change player camera/state.
 internal static class MarketJumpscare {
  internal static int Count;
  internal static bool Active;
  internal const float Duration=1.6f;
  internal static int RenderFrames;
  internal static string LastError="";
  internal const float VolumePercent=300;
  internal static float GainMultiplier=VolumePercent/100f,PortraitSize;
  internal static int FilterBlocks,PortraitShows;
  internal static bool PortraitVisible;
  internal static string LastSender="";
  internal static IEnumerator Show(string avatar="",string sender=""){
   RenderFrames=0;FilterBlocks=0;LastError="";
   var work=ShowCore(avatar,sender);
   try{
    while(true){
     bool more;
     try{more=work.MoveNext();}catch(Exception e){LastError=e.GetBaseException().Message;throw;}
     if(!more)break;
     yield return work.Current;
    }
   }finally{var disposable=work as IDisposable;if(disposable!=null)disposable.Dispose();}
  }
  static IEnumerator ShowCore(string avatar,string sender){
   var cache=MarketPlugin.Instance==null?null:MarketPlugin.Instance.AvatarCache;
   if(cache!=null)cache.Prefetch(avatar);
   var visual=UnityEngine.Object.FindObjectsByType<MonsterVisual>(FindObjectsInactive.Exclude).FirstOrDefault(x=>x.Object!=null&&x.Object.IsValid&&x.Head!=null&&x.GetComponentsInChildren<Renderer>(true).Length>0);
   if(visual==null)throw new InvalidOperationException("Marketin yaratık modeli henüz hazır değil.");
   var root=new GameObject("TikMnG Jumpscare · presentation only");
   SceneManager.MoveGameObjectToScene(root,visual.gameObject.scene);
   var meshes=new List<Mesh>();RenderTexture texture=null;Texture2D portraitTexture=null,maskTexture=null;Sprite maskSprite=null;MarketSoundGain soundGain=null;IDisposable presentation=null;
   try{
    Vector3 offset=Vector3.zero;
    int rendered=0;
    foreach(var original in visual.GetComponentsInChildren<Renderer>(true)){
     Mesh mesh=null;var skin=original as SkinnedMeshRenderer;
     if(skin!=null&&skin.sharedMesh!=null){mesh=new Mesh();skin.BakeMesh(mesh);meshes.Add(mesh);}
     else {var filter=original.GetComponent<MeshFilter>();if(filter!=null)mesh=filter.sharedMesh;}
     if(mesh==null||mesh.vertexCount==0)continue;
     var copy=new GameObject("ScareMesh",typeof(MeshFilter),typeof(MeshRenderer));copy.layer=31;copy.transform.SetParent(root.transform,false);
     copy.transform.position=original.transform.position+offset;copy.transform.rotation=original.transform.rotation;copy.transform.localScale=skin!=null?Vector3.one:original.transform.lossyScale;
     copy.GetComponent<MeshFilter>().sharedMesh=mesh;var renderer=copy.GetComponent<MeshRenderer>();renderer.sharedMaterials=original.sharedMaterials;
     renderer.shadowCastingMode=UnityEngine.Rendering.ShadowCastingMode.Off;renderer.receiveShadows=false;rendered++;
     var properties=new MaterialPropertyBlock();original.GetPropertyBlock(properties);renderer.SetPropertyBlock(properties);
    }
    if(rendered==0)throw new InvalidOperationException("Jumpscare için gerçek yaratık yüzü çizilemedi.");
    Vector3 face=visual.Head.position+offset;
    Vector3 forward=visual.FaceForward.normalized;if(forward.sqrMagnitude<.5f)forward=visual.transform.forward;
    var cameraObject=new GameObject("ScareCamera",typeof(Camera));cameraObject.transform.SetParent(root.transform,false);
    var camera=cameraObject.GetComponent<Camera>();camera.clearFlags=CameraClearFlags.SolidColor;camera.backgroundColor=Color.black;camera.cullingMask=1<<31;
    camera.scene=visual.gameObject.scene;camera.enabled=false;camera.useOcclusionCulling=false;
    var cameraData=cameraObject.AddComponent<UniversalAdditionalCameraData>();cameraData.renderPostProcessing=false;cameraData.renderShadows=false;cameraData.SetRenderer(-1);
    camera.nearClipPlane=.015f;camera.farClipPlane=8;camera.fieldOfView=55;camera.allowHDR=false;
    texture=new RenderTexture(1024,768,24);if(!texture.Create())throw new InvalidOperationException("Jumpscare çizim yüzeyi oluşturulamadı.");camera.targetTexture=texture;
    var request=new UniversalRenderPipeline.SingleCameraRequest();request.destination=texture;
    if(!RenderPipeline.SupportsRenderRequest(camera,request))throw new InvalidOperationException("Korkutma kamerası bu çizim sistemiyle uyumlu değil.");
    var lampObject=new GameObject("ScareFaceLight",typeof(Light));lampObject.transform.SetParent(root.transform,false);
    var light=lampObject.GetComponent<Light>();light.type=LightType.Point;light.color=new Color(.78f,.86f,1);light.intensity=4;light.range=3;light.cullingMask=1<<31;
    var screen=new GameObject("ScareScreen",typeof(RectTransform),typeof(Canvas),typeof(CanvasGroup));screen.transform.SetParent(root.transform,false);
    var canvas=screen.GetComponent<Canvas>();canvas.renderMode=RenderMode.ScreenSpaceOverlay;canvas.sortingOrder=32766;
    var group=screen.GetComponent<CanvasGroup>();group.blocksRaycasts=false;group.interactable=false;
    var portrait=new GameObject("NativeMonsterPortrait",typeof(RectTransform),typeof(RawImage));portrait.transform.SetParent(screen.transform,false);
    var rect=portrait.GetComponent<RectTransform>();rect.anchorMin=Vector2.zero;rect.anchorMax=Vector2.one;rect.offsetMin=Vector2.zero;rect.offsetMax=Vector2.zero;
    var image=portrait.GetComponent<RawImage>();image.texture=texture;image.raycastTarget=false;
    // The photo occupies the projected creature face, rather than a sender badge.
    var faceObject=new GameObject("Gift sender face",typeof(RectTransform),typeof(Image),typeof(Mask));faceObject.transform.SetParent(screen.transform,false);
    var faceRect=faceObject.GetComponent<RectTransform>();faceRect.anchorMin=faceRect.anchorMax=new Vector2(.5f,.5f);faceRect.pivot=new Vector2(.5f,.5f);
    maskTexture=new Texture2D(256,256,TextureFormat.RGBA32,false);var maskPixels=new Color[65536];
    for(int y=0;y<256;y++)for(int x=0;x<256;x++){float d=new Vector2(x-127.5f,y-127.5f).magnitude;maskPixels[y*256+x]=new Color(1,1,1,Mathf.Clamp01(128-d));}
    maskTexture.SetPixels(maskPixels);maskTexture.Apply(false,true);maskSprite=Sprite.Create(maskTexture,new UnityEngine.Rect(0,0,256,256),new Vector2(.5f,.5f));
    var maskImage=faceObject.GetComponent<Image>();maskImage.sprite=maskSprite;maskImage.raycastTarget=false;faceObject.GetComponent<Mask>().showMaskGraphic=false;
    var senderImageObject=new GameObject("Sender portrait",typeof(RectTransform),typeof(RawImage));senderImageObject.transform.SetParent(faceObject.transform,false);
    var senderRect=senderImageObject.GetComponent<RectTransform>();senderRect.anchorMin=Vector2.zero;senderRect.anchorMax=Vector2.one;senderRect.offsetMin=senderRect.offsetMax=Vector2.zero;
    var senderImage=senderImageObject.GetComponent<RawImage>();senderImage.raycastTarget=false;faceObject.SetActive(false);PortraitVisible=false;PortraitSize=0;LastSender=sender??"";
    var audioConfig=Resources.FindObjectsOfTypeAll<AudioConfig>().FirstOrDefault(x=>x.CaughtStinger!=null);
    soundGain=root.AddComponent<MarketSoundGain>();soundGain.Multiplier=VolumePercent/100f;GainMultiplier=soundGain.Multiplier;
    presentation=MarketPresentationAudio.Begin();
    MarketScareAudio.Play(root,audioConfig,GameSettings.SfxVolume);
    float began=Time.unscaledTime;Active=true;
    while(Time.unscaledTime-began<Duration){
     float elapsed=Time.unscaledTime-began;
     float distance=Mathf.Lerp(1.45f,1.05f,Mathf.Clamp01(elapsed/.08f));
     camera.transform.position=face+forward*distance+Vector3.up*.025f;
     camera.transform.LookAt(face,Vector3.up);lampObject.transform.position=camera.transform.position+Vector3.up*.08f;
     RenderPipeline.SubmitRenderRequest(camera,request);
     RenderFrames++;if(RenderFrames==1)Count++;
     // Deliberately no NoiseSystem / lure callback for this scare presentation.
     if(portraitTexture==null&&cache!=null){var ready=cache.Get(avatar);if(ready!=null){portraitTexture=UnityEngine.Object.Instantiate(ready);senderImage.texture=portraitTexture;float aspect=(float)portraitTexture.width/portraitTexture.height;senderImage.uvRect=aspect>1?new UnityEngine.Rect((1-1/aspect)*.5f,0,1/aspect,1):new UnityEngine.Rect(0,(1-aspect)*.5f,1,aspect);faceObject.SetActive(true);PortraitVisible=true;PortraitShows++;}}
     if(portraitTexture!=null){Vector3 point=camera.WorldToViewportPoint(face);faceRect.anchoredPosition=new Vector2((point.x-.5f)*Screen.width,(point.y-.5f)*Screen.height)+rect.anchoredPosition;float projected=.72f/(2*distance*Mathf.Tan(camera.fieldOfView*Mathf.Deg2Rad*.5f))*Screen.height;PortraitSize=Mathf.Clamp(projected,Screen.height*.30f,Screen.height*.53f);faceRect.sizeDelta=new Vector2(PortraitSize,PortraitSize);}
     group.alpha=1-Mathf.Clamp01((elapsed-(Duration-.25f))/.25f);
     rect.anchoredPosition=new Vector2(Mathf.Sin(elapsed*103)*7,Mathf.Sin(elapsed*129)*4)*Mathf.Clamp01(1-elapsed);
     yield return null;
    }
   }finally{
    Active=false;PortraitVisible=false;if(presentation!=null)presentation.Dispose();if(soundGain!=null)FilterBlocks=soundGain.Blocks;UnityEngine.Object.Destroy(root);foreach(var mesh in meshes)UnityEngine.Object.Destroy(mesh);
    if(portraitTexture!=null)UnityEngine.Object.Destroy(portraitTexture);if(maskSprite!=null)UnityEngine.Object.Destroy(maskSprite);if(maskTexture!=null)UnityEngine.Object.Destroy(maskTexture);
    if(texture!=null){texture.Release();UnityEngine.Object.Destroy(texture);}
   }
  }
 }
}
