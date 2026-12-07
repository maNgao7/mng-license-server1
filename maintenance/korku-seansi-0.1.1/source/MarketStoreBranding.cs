using System;
using System.IO;
using System.Reflection;
using HarmonyLib;
using UnityEngine;
using UnityEngine.UI;
using LastCall.Store;
namespace TikMnG.Market {
 // Reuse the native double-sided sign masks and world canvases. Never select
 // arbitrary UI text by its wording: exit, HUD and product labels stay intact.
 internal sealed class MarketStoreBranding:MonoBehaviour {
  static readonly FieldInfo overlayField=AccessTools.Field(typeof(LocalizedSign),"overlay");
  static readonly FieldInfo configField=AccessTools.Field(typeof(LocalizedSign),"config");
  static readonly MethodInfo build=AccessTools.Method(typeof(LocalizedSign),"Build");
  static Texture2D logo;static bool applying;float nextScan;
  internal static string LastError="";
  internal static void Apply(LocalizedSign sign){
   if(sign==null||applying)return;
   applying=true;
   try{
    if(configField.GetValue(sign)==null)return;
    var overlay=overlayField.GetValue(sign) as GameObject;
    // English normally uses baked atlas lettering. Build the same native
    // masking faces in every language so that no original lettering remains.
    if(overlay==null){build.Invoke(sign,null);overlay=overlayField.GetValue(sign) as GameObject;}
    if(overlay==null)return;
    overlay.SetActive(true);
    if(logo==null){
     var path=Path.Combine(Path.GetDirectoryName(typeof(MarketStoreBranding).Assembly.Location),"TikMnGAssets","menu-logo.png");
     var image=new Texture2D(2,2,TextureFormat.RGBA32,false);
     if(!ImageConversion.LoadImage(image,File.ReadAllBytes(path),true)){Destroy(image);throw new IOException("Logo okunamadı.");}
     logo=image;logo.filterMode=FilterMode.Bilinear;
    }
    foreach(var text in overlay.GetComponentsInChildren<Text>(true)){
     if(text.transform.parent==null||text.transform.parent.GetComponent<Canvas>()==null)continue;
     var parent=(RectTransform)text.transform.parent;
     float width=parent.rect.width,height=parent.rect.height;
     if(width<1||height<1)continue;
     float side=Mathf.Min(height*.86f,width*.18f),gap=Mathf.Min(height*.22f,width*.04f);
     float labelWidth=Mathf.Min(height*4.05f,width-side-gap);
     float row=side+gap+labelWidth;
     var rect=text.rectTransform;
     rect.anchorMin=rect.anchorMax=rect.pivot=new Vector2(.5f,.5f);
     rect.sizeDelta=new Vector2(labelWidth,height);
     rect.anchoredPosition=new Vector2((side+gap)*.5f,0);
     text.text="TikMnG";text.alignment=TextAnchor.MiddleCenter;text.resizeTextForBestFit=true;
     text.resizeTextMinSize=10;text.resizeTextMaxSize=Mathf.Max(10,Mathf.FloorToInt(height*.94f));
     text.color=new Color(.88f,.88f,.89f,1f);
     text.horizontalOverflow=HorizontalWrapMode.Wrap;text.verticalOverflow=VerticalWrapMode.Truncate;
     var child=parent.Find("TikMnG sign logo");
     if(child==null){
      var node=new GameObject("TikMnG sign logo",typeof(RectTransform),typeof(RawImage));
      node.transform.SetParent(parent,false);child=node.transform;
      var raw=node.GetComponent<RawImage>();raw.texture=logo;raw.raycastTarget=false;
     }
     var icon=(RectTransform)child;icon.anchorMin=icon.anchorMax=icon.pivot=new Vector2(.5f,.5f);
     icon.sizeDelta=new Vector2(side,side);icon.anchoredPosition=new Vector2(-row*.5f+side*.5f,0);
    }
   }catch(Exception){LastError="Market tabelası markası uygulanamadı.";}
   finally{applying=false;}
  }
  void Update(){
   if(Time.unscaledTime<nextScan)return;nextScan=Time.unscaledTime+2;
   // Initial map attachment/rebuilt language canvases only; existing graphics
   // are stable objects and neither the board mesh nor materials are replaced.
   foreach(var sign in UnityEngine.Object.FindObjectsByType<LocalizedSign>()){
    var overlay=overlayField.GetValue(sign) as GameObject;
    if(overlay==null||!overlay.activeSelf||overlay.transform.Find("WordsFront/TikMnG sign logo")==null)Apply(sign);
   }
  }
  void OnDestroy(){if(logo!=null)Destroy(logo);logo=null;}
 }
}
