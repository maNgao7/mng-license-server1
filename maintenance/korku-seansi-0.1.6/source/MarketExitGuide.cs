using UnityEngine;
using UnityEngine.UI;
namespace TikMnG.Market {
 internal sealed class MarketExitGuide : MonoBehaviour {
  GameObject overlay;RectTransform canvasRect,marker;Text label;MarketGuideArrow arrow;
  bool shown,opened;Vector3 target;
  internal bool Visible {get{return overlay!=null&&overlay.activeInHierarchy;}}
  internal void Render(bool visible,Vector3 exitPosition,bool isOpen){
   shown=visible;target=exitPosition;opened=isOpen;
   if(visible&&overlay==null)Build();
   if(overlay!=null)overlay.SetActive(visible&&isActiveAndEnabled);
  }
  void Build(){
   overlay=new GameObject("TikMnG exit direction",typeof(RectTransform));overlay.transform.SetParent(transform,false);
   var canvas=overlay.AddComponent<Canvas>();canvas.renderMode=RenderMode.ScreenSpaceOverlay;canvas.sortingOrder=1201;
   canvasRect=overlay.GetComponent<RectTransform>();
   var scaler=overlay.AddComponent<CanvasScaler>();scaler.uiScaleMode=CanvasScaler.ScaleMode.ScaleWithScreenSize;scaler.referenceResolution=new Vector2(1920,1080);scaler.matchWidthOrHeight=.5f;
   var group=overlay.AddComponent<CanvasGroup>();group.blocksRaycasts=false;group.interactable=false;
   marker=new GameObject("Exit marker",typeof(RectTransform)).GetComponent<RectTransform>();marker.SetParent(overlay.transform,false);marker.sizeDelta=new Vector2(190,65);
   var text=new GameObject("Exit distance",typeof(RectTransform),typeof(Text));text.transform.SetParent(marker,false);
   var rect=text.GetComponent<RectTransform>();rect.sizeDelta=new Vector2(190,30);rect.anchoredPosition=new Vector2(0,22);
   label=text.GetComponent<Text>();label.font=Resources.GetBuiltinResource<Font>("LegacyRuntime.ttf");label.fontSize=20;label.fontStyle=FontStyle.Bold;label.alignment=TextAnchor.MiddleCenter;label.raycastTarget=false;
   var shadow=text.AddComponent<Shadow>();shadow.effectColor=new Color(0,0,0,.85f);shadow.effectDistance=new Vector2(1,-1);
   arrow=new GameObject("Direction",typeof(RectTransform),typeof(MarketGuideArrow)).GetComponent<MarketGuideArrow>();arrow.transform.SetParent(marker,false);arrow.rectTransform.sizeDelta=new Vector2(22,24);arrow.rectTransform.anchoredPosition=new Vector2(0,-8);arrow.raycastTarget=false;
  }
  void LateUpdate(){
   if(!shown||overlay==null)return;var camera=Camera.main;if(camera==null){overlay.SetActive(false);return;}
   overlay.SetActive(true);
   var viewport=camera.WorldToViewportPoint(target+Vector3.up*2.1f);
   bool onscreen=viewport.z>0&&viewport.x>.08f&&viewport.x<.92f&&viewport.y>.12f&&viewport.y<.78f;
   Vector2 bounds=canvasRect.rect.size*.5f-new Vector2(115,250),point;
   if(onscreen){
    RectTransformUtility.ScreenPointToLocalPointInRectangle(canvasRect,camera.WorldToScreenPoint(target+Vector3.up*2.1f),null,out point);
    point.x=Mathf.Clamp(point.x,-bounds.x,bounds.x);point.y=Mathf.Clamp(point.y,-bounds.y,bounds.y);
    arrow.rectTransform.localRotation=Quaternion.Euler(0,0,180);
   }else{
    Vector3 delta=target-camera.transform.position;delta.y=0;Vector3 forward=camera.transform.forward;forward.y=0;
    float yaw=Vector3.SignedAngle(forward,delta,Vector3.up)*Mathf.Deg2Rad;
    Vector2 direction=new Vector2(Mathf.Sin(yaw),Mathf.Cos(yaw));
    float factor=Mathf.Min(bounds.x/Mathf.Max(.001f,Mathf.Abs(direction.x)),bounds.y/Mathf.Max(.001f,Mathf.Abs(direction.y)));
    point=direction*factor;arrow.rectTransform.localRotation=Quaternion.Euler(0,0,Mathf.Atan2(-direction.x,direction.y)*Mathf.Rad2Deg);
   }
   marker.anchoredPosition=point;
   float distance=Vector3.Distance(camera.transform.position,target);
   label.text="ÇIKIŞ · "+Mathf.CeilToInt(distance)+" m";
   var color=opened?new Color(.5f,1,.65f):new Color(1,.78f,.38f);label.color=color;arrow.color=color;
  }
  void OnDestroy(){if(overlay!=null)Destroy(overlay);}
 }
 internal sealed class MarketGuideArrow : Graphic {
  protected override void OnPopulateMesh(VertexHelper mesh){
   mesh.Clear();var r=rectTransform.rect;
   mesh.AddVert(new Vector3(0,r.yMax),color,Vector2.zero);mesh.AddVert(new Vector3(r.xMin,r.yMin),color,Vector2.zero);mesh.AddVert(new Vector3(0,r.yMin+7),color,Vector2.zero);mesh.AddVert(new Vector3(r.xMax,r.yMin),color,Vector2.zero);
   mesh.AddTriangle(0,1,2);mesh.AddTriangle(0,2,3);
  }
 }
}
