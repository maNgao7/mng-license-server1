using System;
using UnityEngine;
using UnityEngine.UI;
namespace TikMnG.Market {
 internal sealed class MarketHealthEffects:MonoBehaviour {
  readonly MarketHealthEffectState state=new MarketHealthEffectState();
  GameObject overlay;RawImage blood,healing;Texture2D bloodMask,healMask;
  int healingFrames;float healingPeak;
  void Start(){if(overlay==null)Build();overlay.SetActive(false);}
  internal void ResetRound(){state.Reset();healingFrames=0;healingPeak=0;if(overlay!=null)overlay.SetActive(false);}
  internal void Render(int lives,int capacity,bool visible){
   state.Observe(lives,capacity,visible,Time.unscaledTimeAsDouble);
   bool show=visible&&(state.Blood>0||state.Healing>0);
   if(show&&overlay==null)Build();
   if(overlay==null)return;
   overlay.SetActive(show);blood.color=new Color(.43f,.025f,.035f,state.Blood*.7f);
   healing.color=new Color(.25f,1,.65f,state.Healing*.42f);
   if(show&&state.Healing>0){healingFrames++;healingPeak=Mathf.Max(healingPeak,state.Healing*.42f);}
  }
  void Build(){
   overlay=new GameObject("TikMnG Health Screen Effects",typeof(RectTransform),typeof(Canvas),typeof(CanvasGroup));overlay.transform.SetParent(transform,false);
   var canvas=overlay.GetComponent<Canvas>();canvas.renderMode=RenderMode.ScreenSpaceOverlay;canvas.sortingOrder=1100;
   var group=overlay.GetComponent<CanvasGroup>();group.blocksRaycasts=false;group.interactable=false;
   bloodMask=Mask(true);healMask=Mask(false);blood=Layer("Subtle blood at edges",bloodMask);healing=Layer("Brief healing glow",healMask);
  }
  RawImage Layer(string name,Texture texture){
   var obj=new GameObject(name,typeof(RectTransform),typeof(RawImage));obj.transform.SetParent(overlay.transform,false);
   var image=obj.GetComponent<RawImage>();image.texture=texture;image.raycastTarget=false;
   var rect=image.rectTransform;rect.anchorMin=Vector2.zero;rect.anchorMax=Vector2.one;rect.offsetMin=rect.offsetMax=Vector2.zero;return image;
  }
  static Texture2D Mask(bool blood){
   const int width=320,height=180;var texture=new Texture2D(width,height,TextureFormat.RGBA32,false);texture.wrapMode=TextureWrapMode.Clamp;texture.filterMode=FilterMode.Bilinear;
   var pixels=new Color32[width*height];
   // Fixed, sparse edge smears. Nothing is drawn over the playable centre.
   Vector2[] drops={new Vector2(.035f,.92f),new Vector2(.075f,.96f),new Vector2(.16f,.99f),new Vector2(.9f,.97f),new Vector2(.97f,.82f),new Vector2(.985f,.5f),new Vector2(.96f,.1f),new Vector2(.82f,.018f),new Vector2(.055f,.08f),new Vector2(.012f,.35f)};
   for(int y=0;y<height;y++)for(int x=0;x<width;x++){
    float u=(x+.5f)/width,v=(y+.5f)/height,edge=Mathf.Min(Mathf.Min(u,1-u),Mathf.Min(v,1-v));
    float alpha=Mathf.Pow(Mathf.Clamp01(1-edge/(blood?.105f:.16f)),2)*(blood?.44f:.85f);
    if(blood){
     alpha*=.75f+.25f*Mathf.Sin(u*109+v*67)*Mathf.Sin(v*89-u*57);
     for(int i=0;i<drops.Length;i++){
      float rx=.009f+(i%3)*.007f,ry=.018f+(i%4)*.008f;
      float dx=(u-drops[i].x)/rx,dy=(v-drops[i].y)/ry;
      float d=Mathf.Sqrt(dx*dx+dy*dy),ragged=.84f+.12f*Mathf.Sin(Mathf.Atan2(dy,dx)*5+i);
      alpha=Mathf.Max(alpha,Mathf.Clamp01((ragged-d)*5)*(.65f+(i%2)*.15f));
     }
    }
    pixels[y*width+x]=new Color32(255,255,255,(byte)(Mathf.Clamp01(alpha)*255));
   }
   texture.SetPixels32(pixels);texture.Apply(false,true);return texture;
  }
  internal object Diagnostics {get{return new{visible=overlay!=null&&overlay.activeInHierarchy,bloodStrength=state.Blood,bloodAlpha=state.Blood*.7f,healingAlpha=state.Healing*.42f,healingFrames=healingFrames,healingPeakAlpha=healingPeak,healStarts=state.HealStarts,healingSeconds=MarketHealthEffectState.HealSeconds,raycasts=false,textureCount=overlay==null?0:2};}}
  void OnDestroy(){if(overlay!=null)Destroy(overlay);if(bloodMask!=null)Destroy(bloodMask);if(healMask!=null)Destroy(healMask);}
 }
}
