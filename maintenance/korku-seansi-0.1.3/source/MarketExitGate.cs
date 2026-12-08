using UnityEngine;
using UnityEngine.SceneManagement;
using UnityEngine.Rendering;
using LastCall.Store;
namespace TikMnG.Market {
 // Native MarketDoor remains the sole authority for lock, state and hinges.
 internal sealed class MarketExitGate : MonoBehaviour {
  internal MarketDoor Door;
  Material steel,trim,glass,green,ivory,status,portalGlow;Shader lit;bool open,presented;GameObject frontSign,rearSign;Light interiorLight,spillLight;float glowLevel;
  internal bool IsOpen {get{return open;}}
  internal float LightLevel {get{return glowLevel;}}
  internal float InteriorIntensity {get{return interiorLight==null?0:interiorLight.intensity;}}
  internal static MarketExitGate Create(Vector3 position,Vector3 outward,Scene scene){
   var root=new GameObject("TikMnG Survival Exit");SceneManager.MoveGameObjectToScene(root,scene);
   root.transform.SetPositionAndRotation(position,Quaternion.LookRotation(outward));root.transform.localScale=Vector3.one*1.4f;
   var gate=root.AddComponent<MarketExitGate>();gate.Build();return gate;
  }
  void Build(){
   // Resolve the existing URP asset once; shared materials/textures, no downloads.
   lit=Shader.Find("Universal Render Pipeline/Lit");
   if(lit==null)foreach(var shader in Resources.FindObjectsOfTypeAll<Shader>())if(shader.name=="Universal Render Pipeline/Lit"){lit=shader;break;}
   if(lit==null)throw new System.InvalidOperationException("Exit requires the native URP Lit shader.");
   steel=Material("Satin aluminium",new Color(.5f,.56f,.55f),.45f,.6f,0);
   trim=Material("Graphite seals",new Color(.065f,.085f,.08f),.25f,.4f,0);
   glass=Material("Smoked safety glass",new Color(.22f,.38f,.33f,.20f),.1f,.92f,0);
   glass.SetFloat("_Surface",1);glass.SetFloat("_Blend",0);glass.SetFloat("_ZWrite",0);
   glass.SetFloat("_SrcBlend",(float)BlendMode.SrcAlpha);glass.SetFloat("_DstBlend",(float)BlendMode.OneMinusSrcAlpha);
   glass.SetFloat("_Cull",(float)CullMode.Off);glass.EnableKeyword("_SURFACE_TYPE_TRANSPARENT");
   glass.SetOverrideTag("RenderType","Transparent");glass.renderQueue=(int)RenderQueue.Transparent;glass.SetShaderPassEnabled("ShadowCaster",false);
   green=Material("Exit green backlight",new Color(.015f,.32f,.12f),0,.4f,1.3f);
   ivory=Material("Exit markings",new Color(.68f,.82f,.72f),0,.35f,.65f);
   status=Material("Latch indicator",new Color(.8f,.32f,.06f),0,.3f,1.2f);
   Part(transform,"Left jamb",new Vector3(-1.48f,1.5f,0),new Vector3(.22f,3,.28f),steel);
   Part(transform,"Right jamb",new Vector3(1.48f,1.5f,0),new Vector3(.22f,3,.28f),steel);
   Part(transform,"Header",new Vector3(0,2.92f,0),new Vector3(3.18f,.24f,.32f),steel);
   Barrier(transform,"Left jamb barrier",new Vector3(-1.48f,1.5f,0),new Vector3(.22f,3,.28f));
   Barrier(transform,"Right jamb barrier",new Vector3(1.48f,1.5f,0),new Vector3(.22f,3,.28f));
   Barrier(transform,"Header barrier",new Vector3(0,2.92f,0),new Vector3(3.18f,.24f,.32f));
   // Preserve all original collision envelopes, including roof and rear closure.
   Barrier(transform,"Left vestibule wall",new Vector3(-1.59f,1.5f,1.8f),new Vector3(.18f,3,3.7f));
   Barrier(transform,"Right vestibule wall",new Vector3(1.59f,1.5f,1.8f),new Vector3(.18f,3,3.7f));
   Barrier(transform,"Vestibule rear wall",new Vector3(0,1.5f,3.6f),new Vector3(3.36f,3,.18f));
   Barrier(transform,"Vestibule roof",new Vector3(0,3,1.8f),new Vector3(3.36f,.14f,3.7f));
   for(int side=-1;side<=1;side+=2){
    float x=side*1.59f;
    Part(transform,"Side safety glazing",new Vector3(x,1.5f,1.8f),new Vector3(.035f,2.76f,3.52f),glass);
    for(int end=0;end<3;end++)Part(transform,"Side mullion",new Vector3(x,1.5f,end*1.8f),new Vector3(.1f,3,.09f),steel);
    for(int rail=0;rail<2;rail++)Part(transform,"Side perimeter rail",new Vector3(x,.08f+rail*2.87f,1.8f),new Vector3(.12f,.1f,3.7f),steel);
    Part(transform,"Jamb light recess",new Vector3(side*1.48f,1.48f,-.148f),new Vector3(.035f,2.65f,.014f),trim);
    Part(transform,"Fine edge light",new Vector3(side*1.48f,1.48f,-.16f),new Vector3(.009f,2.58f,.012f),ivory);
   }
   Part(transform,"Rear safety glazing",new Vector3(0,1.5f,3.6f),new Vector3(3.1f,2.78f,.035f),glass);
   for(int rail=0;rail<2;rail++)Part(transform,"Rear rail",new Vector3(0,.08f+rail*2.87f,3.6f),new Vector3(3.36f,.1f,.12f),steel);
   Part(transform,"Rear mullion",new Vector3(0,1.5f,3.6f),new Vector3(.07f,3,.1f),steel);
   Part(transform,"Glazed canopy",new Vector3(0,3,1.8f),new Vector3(3.14f,.025f,3.5f),glass);
   Part(transform,"Canopy end cap",new Vector3(0,3,3.6f),new Vector3(3.36f,.14f,.13f),steel);
   var left=Pivot("Left hinge",-1.37f);var right=Pivot("Right hinge",1.37f);Leaf(left,.685f);Leaf(right,-.685f);
   Part(transform,"Flush threshold",new Vector3(0,.014f,0),new Vector3(2.74f,.022f,.36f),steel);
   Part(transform,"Threshold guide",new Vector3(0,.028f,-.125f),new Vector3(2.58f,.006f,.018f),green);
   for(int i=0;i<3;i++)Part(transform,"Threshold grip",new Vector3(0,.029f,-.06f+i*.07f),new Vector3(2.58f,.004f,.008f),trim);
   Part(transform,"Exit sign aluminium case",new Vector3(0,3.22f,0),new Vector3(1.96f,.46f,.12f),steel);
   SignFace(false);SignFace(true);
   portalGlow=Material("Soft luminous exit interior",new Color(.32f,.56f,.68f),0,.3f,1);
   Part(transform,"Luminous rear panel",new Vector3(0,1.48f,3.51f),new Vector3(2.86f,2.64f,.018f),portalGlow);
   for(int side=-1;side<=1;side+=2){
    Part(transform,"Interior vertical light",new Vector3(side*1.46f,1.48f,3.48f),new Vector3(.035f,2.66f,.026f),portalGlow);
    Part(transform,"Interior floor guide",new Vector3(side*1.43f,.035f,1.72f),new Vector3(.025f,.015f,3.35f),portalGlow);
   }
   Part(transform,"Interior ceiling diffuser",new Vector3(0,2.91f,1.5f),new Vector3(2.55f,.022f,.8f),portalGlow);
   interiorLight=LightSource("Interior soft light",new Vector3(0,1.7f,1.3f),LightType.Point,9);
   spillLight=LightSource("Light spilling through opening",new Vector3(0,2.05f,.65f),LightType.Spot,12);
   spillLight.spotAngle=80;spillLight.innerSpotAngle=40;
   spillLight.transform.localRotation=Quaternion.LookRotation(new Vector3(0,-.55f,-1));
   Door=gameObject.AddComponent<MarketDoor>();Door.Configure(new[]{left,right},2.74f*1.4f,2.8f*1.4f);SetOpen(false);
  }
  Light LightSource(string label,Vector3 position,LightType type,float range){
   var go=new GameObject(label,typeof(Light));go.transform.SetParent(transform,false);go.transform.localPosition=position;
   var light=go.GetComponent<Light>();light.type=type;light.color=new Color(.64f,.85f,1);light.range=range;light.shadows=LightShadows.None;light.intensity=0;return light;
  }
  void SignFace(bool rear){
   var face=new GameObject("Fixed exit sign face");face.transform.SetParent(transform,false);face.transform.localPosition=new Vector3(0,3.22f,rear?.078f:-.078f);
   if(rear)rearSign=face;else frontSign=face;
   if(rear)face.transform.localRotation=Quaternion.Euler(0,180,0);
   Part(face.transform,"Green backlit fascia",Vector3.zero,new Vector3(1.86f,.38f,.012f),green);
   var text=new GameObject("Compact ÇIKIŞ");text.transform.SetParent(face.transform,false);text.transform.localPosition=new Vector3(.29f,0,-.014f);
   var sign=text.AddComponent<TextMesh>();sign.font=Resources.GetBuiltinResource<Font>("LegacyRuntime.ttf");sign.fontSize=64;sign.characterSize=.045f;
   sign.anchor=TextAnchor.MiddleCenter;sign.alignment=TextAlignment.Center;sign.text="ÇIKIŞ";sign.color=new Color(.85f,.95f,.87f);
   // Bound the actual generated glyph geometry, independent of font metrics.
   var renderer=sign.GetComponent<MeshRenderer>();renderer.sharedMaterial=sign.font.material;
   var bounds=renderer.localBounds.size;float fit=Mathf.Min(1.05f/Mathf.Max(.001f,bounds.x),.22f/Mathf.Max(.001f,bounds.y));text.transform.localScale=Vector3.one*Mathf.Min(1,fit);
   var icon=new GameObject("Running person pictogram");icon.transform.SetParent(face.transform,false);icon.transform.localPosition=new Vector3(-.61f,0,-.022f);
   Stroke(icon.transform,"Door top",new Vector2(-.16f,.13f),new Vector2(-.02f,.13f),.022f);
   Stroke(icon.transform,"Door jamb",new Vector2(-.16f,.13f),new Vector2(-.16f,-.13f),.022f);
   Part(icon.transform,"Head",new Vector3(.04f,.105f,0),new Vector3(.047f,.047f,.012f),ivory);
   Stroke(icon.transform,"Torso",new Vector2(.03f,.06f),new Vector2(-.015f,-.025f),.038f);
   Stroke(icon.transform,"Forward arm",new Vector2(.02f,.045f),new Vector2(-.09f,.025f),.023f);
   Stroke(icon.transform,"Rear arm",new Vector2(.02f,.045f),new Vector2(.12f,-.005f),.023f);
   Stroke(icon.transform,"Front leg",new Vector2(-.015f,-.025f),new Vector2(-.09f,-.12f),.025f);
   Stroke(icon.transform,"Back leg",new Vector2(-.015f,-.025f),new Vector2(.1f,-.1f),.025f);
  }
  void Stroke(Transform parent,string label,Vector2 a,Vector2 b,float width){
   var d=b-a;var p=Part(parent,label,new Vector3((a.x+b.x)*.5f,(a.y+b.y)*.5f,0),new Vector3(width,d.magnitude,.012f),ivory);p.localRotation=Quaternion.Euler(0,0,-Mathf.Atan2(d.x,d.y)*Mathf.Rad2Deg);
  }
  Transform Pivot(string label,float x){var go=new GameObject(label);go.transform.SetParent(transform,false);go.transform.localPosition=new Vector3(x,0,0);return go.transform;}
  void Leaf(Transform pivot,float x){
   // Full original leaf collision travels with each native animated hinge.
   Barrier(pivot,"Solid leaf barrier",new Vector3(x,1.4f,0),new Vector3(1.36f,2.78f,.12f));
   Part(pivot,"Inset safety glass",new Vector3(x,1.53f,0),new Vector3(1.19f,2.38f,.035f),glass);
   for(int edge=-1;edge<=1;edge+=2)Part(pivot,"Leaf stile",new Vector3(x+edge*.64f,1.4f,0),new Vector3(.08f,2.78f,.12f),steel);
   Part(pivot,"Top rail",new Vector3(x,2.75f,0),new Vector3(1.36f,.08f,.12f),steel);
   Part(pivot,"Kick plate",new Vector3(x,.17f,0),new Vector3(1.36f,.32f,.12f),steel);
   Part(pivot,"Panic bar rail",new Vector3(x,1.05f,0),new Vector3(1.22f,.1f,.12f),steel);
   for(int side=-1;side<=1;side+=2){
    Part(pivot,"Panic bar mount",new Vector3(x+side*.46f,1.05f,-.1f),new Vector3(.075f,.13f,.12f),trim);
    Part(pivot,"Glass visibility band",new Vector3(x,1.65f,side*.022f),new Vector3(1.18f,.025f,.004f),ivory);
   }
   Part(pivot,"Panic push bar",new Vector3(x,1.05f,-.17f),new Vector3(1.04f,.065f,.07f),steel);
   Part(pivot,"Small latch indicator",new Vector3(x-Mathf.Sign(x)*.49f,1.23f,-.069f),new Vector3(.045f,.045f,.012f),status);
   for(int i=0;i<3;i++)Part(pivot,"Hinge barrel",new Vector3(0,.4f+i*.96f,0),new Vector3(.065f,.15f,.16f),steel);
  }
  Transform Part(Transform parent,string label,Vector3 position,Vector3 scale,Material material){
   var part=GameObject.CreatePrimitive(PrimitiveType.Cube);part.name=label;part.transform.SetParent(parent,false);part.transform.localPosition=position;part.transform.localScale=scale;
   // Decoration cannot introduce a collision step or snag; barriers are explicit.
   var collider=part.GetComponent<Collider>();collider.enabled=false;Destroy(collider);
   var renderer=part.GetComponent<MeshRenderer>();renderer.sharedMaterial=material;
   if(material==glass||material==green||material==ivory||material==status)renderer.shadowCastingMode=ShadowCastingMode.Off;return part.transform;
  }
  void Barrier(Transform parent,string label,Vector3 position,Vector3 size){var go=new GameObject(label);go.transform.SetParent(parent,false);go.transform.localPosition=position;go.AddComponent<BoxCollider>().size=size;}
  Material Material(string label,Color color,float metallic,float smoothness,float emission){
   var mat=new Material(lit);mat.name="TikMnG exit / "+label;mat.SetColor("_BaseColor",color);mat.SetTexture("_BaseMap",Texture2D.whiteTexture);mat.SetFloat("_Metallic",metallic);mat.SetFloat("_Smoothness",smoothness);
   if(emission>0){mat.EnableKeyword("_EMISSION");mat.SetColor("_EmissionColor",color*emission);}return mat;
  }
  internal void SetOpen(bool value){
   if(presented&&open==value)return;presented=true;open=value;
   // The safety sign stays green. Only the small latch lamps show lock state.
   var color=value?new Color(.08f,.7f,.25f):new Color(.8f,.32f,.06f);status.SetColor("_BaseColor",color);status.SetColor("_EmissionColor",color*1.2f);
  }
  void LateUpdate(){
   if(Door!=null)Door.Animate(105,100,150,Time.unscaledDeltaTime);
   glowLevel=Mathf.MoveTowards(glowLevel,open?1:0,Time.unscaledDeltaTime*1.3f);
   if(portalGlow!=null){portalGlow.SetColor("_BaseColor",new Color(.32f,.56f,.68f)*Mathf.Lerp(.08f,1,glowLevel));portalGlow.SetColor("_EmissionColor",new Color(.48f,.78f,1)*Mathf.Lerp(.08f,2.8f,glowLevel));}
   if(interiorLight!=null)interiorLight.intensity=Mathf.Lerp(.15f,3.2f,glowLevel);
   if(spillLight!=null)spillLight.intensity=glowLevel*5;
   // Unity's built-in font material can draw through an opaque rear face.
   // Select the visible fixed sign face; never billboard or mirror the label.
   var camera=Camera.main;if(camera!=null){bool front=Vector3.Dot(camera.transform.position-transform.position,transform.forward)<=0;if(frontSign!=null)frontSign.SetActive(front);if(rearSign!=null)rearSign.SetActive(!front);}
  }
  void OnDestroy(){if(steel!=null)Destroy(steel);if(trim!=null)Destroy(trim);if(glass!=null)Destroy(glass);if(green!=null)Destroy(green);if(ivory!=null)Destroy(ivory);if(status!=null)Destroy(status);if(portalGlow!=null)Destroy(portalGlow);}
 }
}
