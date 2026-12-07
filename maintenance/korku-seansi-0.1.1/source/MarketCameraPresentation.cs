using System;
using System.Collections.Generic;
using System.Globalization;
using System.Threading.Tasks;
using LastCall.Monster;
using LastCall.Player;
using LastCall.Shift;
using UnityEngine;
using UnityEngine.InputSystem;
using UnityEngine.UI;

namespace TikMnG.Market {
 // Main: AddComponent<MarketCameraPresentation>().Initialize(). Unity drives
 // this component; do not also tick it from main. Call ResetRound at the round
 // boundary. Diagnostics is safe for main's existing one-second JSON snapshot.
 // E is read only while RMB camera is active; no native input/Use patch here.
 // No shaders/assets/material instances, audio, AI, physics or settings writes.
 internal sealed class MarketCameraPresentation : MonoBehaviour {
  internal const int MaxMonsters=12,MaxVerticesPerMonster=24000,MaxTriangles=120000;
  internal const float RangeMetres=250f,SampleSeconds=.1f;
  const int SortOrder=1050; // B=32760, caught/death use their own higher UI.
  static readonly Color Yellow=new Color(1f,.87f,.10f,1f);
  readonly MarketCameraVisionModel state=new MarketCameraVisionModel();
  readonly List<Slot> slots=new List<Slot>(MaxMonsters);
  readonly List<SkinnedMeshRenderer> skins=new List<SkinnedMeshRenderer>(8);
  readonly Dictionary<string,Topology> topology=new Dictionary<string,Topology>();
  readonly Dictionary<string,Task<Topology>> topologyJobs=new Dictionary<string,Task<Topology>>();
  readonly List<string> deadTopology=new List<string>();
  GameObject overlay;Canvas canvas;MarketCameraFrameGraphic frame;Text hint,readout;
  Camera camera;PlayerMotor owner;PlayerHealth health;PlayerView view;Font font;
  bool initialized,visible,lastNight;float nextScan,nextSample;int lastFrame=-1,bakeCursor;
  readonly List<MonsterVisual> pending=new List<MonsterVisual>(MaxMonsters);
  int samples,bakes,projectedVertices,drawnTriangles,drawnMonsters,frustumSkipped,budgetSkipped,errors;
  string lastError="",roundId="";
  double lastMs,maxMs;
  struct WeldKey : IEquatable<WeldKey> {
   int x,y,z;internal WeldKey(Vector3 p){x=Mathf.RoundToInt(p.x*10000);y=Mathf.RoundToInt(p.y*10000);z=Mathf.RoundToInt(p.z*10000);}
   public bool Equals(WeldKey other){return x==other.x&&y==other.y&&z==other.z;}
   public override bool Equals(object other){return other is WeldKey&&Equals((WeldKey)other);}
   public override int GetHashCode(){unchecked{return (x*73856093)^(y*19349663)^(z*83492791);}}
  }
  sealed class Edge {internal int A,B,FaceA,FaceB=-1;internal bool Feature;}
  sealed class Topology {internal Mesh Source;internal int[] Triangles;internal Edge[] Edges;internal int Vertices;}
  static Topology BuildTopology(Mesh source,int[] triangles,Vector3[] vertices){
   int count=vertices.Length;
   if(count<=0||count>MaxVerticesPerMonster||triangles.Length>MaxTriangles*3)throw new InvalidOperationException("Native silhouette exceeds bounded topology budget.");
   var welded=new Dictionary<WeldKey,int>(count);var remap=new int[count];
   for(int i=0;i<count;i++){int representative;var key=new WeldKey(vertices[i]);if(!welded.TryGetValue(key,out representative)){representative=i;welded.Add(key,i);}remap[i]=representative;}
   var edges=new Dictionary<ulong,Edge>(triangles.Length);var normals=new Vector3[triangles.Length/3];
   for(int i=0;i<triangles.Length;i++)triangles[i]=remap[triangles[i]];
   for(int i=0;i+2<triangles.Length;i+=3){
    int a=triangles[i],b=triangles[i+1],c=triangles[i+2],face=i/3;if(a==b||a==c||b==c)continue;
    normals[face]=Vector3.Cross(vertices[b]-vertices[a],vertices[c]-vertices[a]).normalized;
    AddEdge(edges,a,b,face);AddEdge(edges,b,c,face);AddEdge(edges,c,a,face);
   }
   var result=new Edge[edges.Count];int index=0;
   foreach(var pair in edges){var edge=pair.Value;edge.Feature=edge.FaceB>=0&&Vector3.Dot(normals[edge.FaceA],normals[edge.FaceB])<.65f;result[index++]=edge;}
   return new Topology{Source=source,Vertices=count,Triangles=triangles,Edges=result};
  }
  static void AddEdge(Dictionary<ulong,Edge> edges,int a,int b,int face){
   if(a>b){int swap=a;a=b;b=swap;}ulong key=((ulong)(uint)a<<32)|(uint)b;Edge edge;
   if(edges.TryGetValue(key,out edge)){if(edge.FaceB<0)edge.FaceB=face;}else edges.Add(key,new Edge{A=a,B=b,FaceA=face});
  }
  sealed class Slot {
   internal MonsterVisual Visual;internal SkinnedMeshRenderer Skin;internal Mesh Baked;
   internal Topology Topology;internal MarketCameraSilhouetteGraphic Graphic;internal Text Distance;
   internal readonly List<Vector3> Vertices=new List<Vector3>(MaxVerticesPerMonster);
   internal Vector3[] Projected;internal int[] Indices;internal sbyte[] Facing;internal bool Failed;internal float NextBake;
  }

  internal void Initialize(){
   if(initialized)return;initialized=true;
   overlay=new GameObject("TikMnG RMB Camera",typeof(RectTransform),typeof(Canvas),typeof(CanvasGroup));
   overlay.transform.SetParent(transform,false);canvas=overlay.GetComponent<Canvas>();
   canvas.renderMode=RenderMode.ScreenSpaceOverlay;canvas.sortingOrder=SortOrder;
   var group=overlay.GetComponent<CanvasGroup>();group.interactable=false;group.blocksRaycasts=false;
   var frameObject=Child("Camera frame",typeof(MarketCameraFrameGraphic));
   frame=frameObject.GetComponent<MarketCameraFrameGraphic>();Stretch(frame.rectTransform);frame.raycastTarget=false;
   font=Resources.GetBuiltinResource<Font>("LegacyRuntime.ttf");
   hint=Label("Camera view hint",20,TextAnchor.LowerRight);
   var rect=hint.rectTransform;rect.anchorMin=rect.anchorMax=new Vector2(1,0);rect.pivot=new Vector2(1,0);
   rect.anchoredPosition=new Vector2(-38,158);rect.sizeDelta=new Vector2(440,64);
   readout=Label("Zoom and recording readout",18,TextAnchor.UpperLeft);
   rect=readout.rectTransform;rect.anchorMin=rect.anchorMax=new Vector2(0,1);rect.pivot=new Vector2(0,1);
   rect.anchoredPosition=new Vector2(42,-40);rect.sizeDelta=new Vector2(360,58);
   overlay.SetActive(false);
   // This observes the final native/Fusion rig, including Q's complete rear
   // quaternion and RMB FOV. Each graphic publishes its mesh immediately so it
   // cannot trail CanvasUpdateRegistry's earlier willRenderCanvases callback.
   Canvas.willRenderCanvases+=Present;
  }
  GameObject Child(string name,Type graphic){
   var result=new GameObject(name,typeof(RectTransform),graphic);result.transform.SetParent(overlay.transform,false);return result;
  }
  Text Label(string name,int size,TextAnchor alignment){
   var text=Child(name,typeof(Text)).GetComponent<Text>();text.font=font;text.fontSize=size;text.alignment=alignment;
   text.color=new Color(.81f,.9f,.83f,.88f);text.raycastTarget=false;text.supportRichText=false;
   text.horizontalOverflow=HorizontalWrapMode.Overflow;text.verticalOverflow=VerticalWrapMode.Overflow;return text;
  }
  static void Stretch(RectTransform rect){rect.anchorMin=Vector2.zero;rect.anchorMax=Vector2.one;rect.offsetMin=rect.offsetMax=Vector2.zero;rect.pivot=Vector2.zero;}
  bool Allowed(){
   if(!Application.isFocused||MarketJump.InputBlocked()||MarketPlugin.CampaignFinished||MarketJumpscare.Active||!MarketCameraZoom.Active)return false;
   var next=MarketPlugin.LocalPlayer();
   if(!MarketJump.ValidLocal(next))return false;
   if(owner!=next){owner=next;health=owner.GetComponent<PlayerHealth>();view=owner.GetComponent<PlayerView>();}
   var director=MarketPlugin.Director();
   return health!=null&&!health.IsDead&&!owner.IsStunned&&view!=null&&!view.InCaughtSequence&&!view.InShotSequence&&
    director!=null&&(director.Phase==MatchPhase.Lobby||director.Phase==MatchPhase.ShiftActive)&&
    camera!=null&&camera.isActiveAndEnabled&&camera.targetTexture==null;
  }
  void Update(){
   if(!initialized)Initialize();
   var plugin=MarketPlugin.Instance;
   string id=plugin!=null&&plugin.Survival!=null?plugin.Survival.Round.Id:"";
   if(roundId!=id){ResetRound();roundId=id;}
   camera=MarketCameraZoom.CurrentCamera;
   bool allowed=Allowed();var keyboard=Keyboard.current;
   state.Observe(allowed,keyboard!=null&&keyboard.eKey.isPressed);
   SetVisible(allowed);
   if(!allowed)return;
   if(state.NightVision!=lastNight){nextSample=0;lastNight=state.NightVision;ClearSilhouettes();}
   frame.NightVision=state.NightVision;frame.SetVerticesDirty();
   float scale=Mathf.Clamp(Mathf.Min(Screen.width/1280f,Screen.height/800f),.55f,1.5f);
   hint.fontSize=Mathf.Max(12,Mathf.RoundToInt(20*scale));readout.fontSize=Mathf.Max(12,Mathf.RoundToInt(18*scale));
   hint.rectTransform.anchoredPosition=new Vector2(-38*scale,158*scale);
   hint.rectTransform.sizeDelta=new Vector2(440*scale,64*scale);
   hint.text=state.NightVision?"KAMERA GÖRÜNÜMÜ\nE · Normal görüşe dön":"KAMERA GÖRÜNÜMÜ\nE · Gece görüşüne geç";
   if(Time.unscaledTime>=nextSample){nextSample=Time.unscaledTime+SampleSeconds;readout.text=(state.NightVision?"NV  ·  ":"REC  ·  ")+MarketCameraZoom.ZoomFactor.ToString("0.0",CultureInfo.InvariantCulture)+"×\nRMB · KAMERA";}
   if(state.NightVision&&Time.unscaledTime>=nextScan){nextScan=Time.unscaledTime+1f;Scan();}
  }
  void SetVisible(bool show){
   if(overlay==null)return;
   if(visible!=show){visible=show;overlay.SetActive(show);nextSample=0;if(!show)ClearSilhouettes();}
  }
  void Present(){
   if(!initialized||!visible)return;
   camera=MarketCameraZoom.CurrentCamera;
   if(!Allowed()){SetVisible(false);return;}
   if(!state.NightVision)return;
   if(lastFrame==Time.frameCount)return;lastFrame=Time.frameCount;
   var watch=System.Diagnostics.Stopwatch.StartNew();
   projectedVertices=drawnTriangles=drawnMonsters=frustumSkipped=budgetSkipped=0;samples++;
   try {
    // Bind at most one native body per render; shared topology is built once.
    while(pending.Count>0&&slots.Count<MaxMonsters){var visual=pending[0];pending.RemoveAt(0);if(!Valid(visual))continue;
     skins.Clear();visual.GetComponentsInChildren<SkinnedMeshRenderer>(true,skins);SkinnedMeshRenderer body=null;
     for(int j=0;j<skins.Count;j++){var skin=skins[j];if(skin!=null&&skin.sharedMesh!=null&&skin.sharedMesh.vertexCount<=MaxVerticesPerMonster&&(body==null||skin.sharedMesh.vertexCount>body.sharedMesh.vertexCount))body=skin;}
     if(body!=null)Bind(visual,body);break;
    }
    // Two poses/frame, staggered fairly: 10 Hz at 60 fps for twelve bodies,
    // 5 Hz at 30 fps. Camera projection never waits for this pose cadence.
    int remaining=2;
    for(int n=0;n<slots.Count;n++){int i=(bakeCursor+n)%slots.Count;var slot=slots[i];
     if(remaining>0&&!slot.Failed&&Time.unscaledTime>=slot.NextBake&&Valid(slot.Visual)&&slot.Skin!=null&&slot.Skin.gameObject.activeInHierarchy&&InViewport(slot.Skin.bounds)){
      try{slot.Skin.BakeMesh(slot.Baked,false);slot.Baked.GetVertices(slot.Vertices);bakes++;slot.NextBake=Time.unscaledTime+SampleSeconds;remaining--;}
      catch(Exception ex){slot.Failed=true;errors++;lastError=ex.GetBaseException().Message;}
     }
    }
    if(slots.Count>0)bakeCursor=(bakeCursor+2)%slots.Count;
    var projection=camera.projectionMatrix*camera.worldToCameraMatrix;var pixel=camera.pixelRect;
    var canvasRect=canvas.GetComponent<RectTransform>().rect;
    float sx=canvasRect.width/Mathf.Max(1,Screen.width),sy=canvasRect.height/Mathf.Max(1,Screen.height);
    for(int i=0;i<slots.Count;i++)Project(slots[i],projection,pixel,sx,sy);
   }
   catch(Exception ex){errors++;lastError=ex.GetBaseException().Message;ClearSilhouettes();}
   finally{watch.Stop();lastMs=watch.Elapsed.TotalMilliseconds;maxMs=Math.Max(maxMs,lastMs);}
  }
  void Scan(){
   // One bounded registry refresh/second only while NV is visible. No frame
   // Find, renderer/material duplication or change to native animation culling.
   var found=UnityEngine.Object.FindObjectsByType<MonsterVisual>(FindObjectsInactive.Exclude,FindObjectsSortMode.None);
   for(int i=slots.Count-1;i>=0;i--){
    var slot=slots[i];bool keep=false;
    for(int j=0;j<found.Length;j++)if(found[j]==slot.Visual&&Valid(slot.Visual)&&slot.Skin!=null&&slot.Skin.sharedMesh==slot.Topology.Source){keep=true;break;}
    if(!keep){Dispose(slot);slots.RemoveAt(i);}
   }
   pending.Clear();
   for(int i=0;i<found.Length&&slots.Count+pending.Count<MaxMonsters;i++){
    var visual=found[i];if(!Valid(visual))continue;bool exists=false;
    for(int j=0;j<slots.Count;j++)if(slots[j].Visual==visual){exists=true;break;}
    if(!exists)pending.Add(visual);
   }
   // Retain only topology used by current native meshes (bounded on respawn).
   deadTopology.Clear();foreach(var item in topology){bool used=false;for(int i=0;i<slots.Count;i++)if(slots[i].Topology==item.Value){used=true;break;}if(!used)deadTopology.Add(item.Key);}
   for(int i=0;i<deadTopology.Count;i++)topology.Remove(deadTopology[i]);
  }
  bool Valid(MonsterVisual visual){return visual!=null&&visual.isActiveAndEnabled&&visual.Object!=null&&visual.Object.IsValid&&camera!=null&&visual.gameObject.scene==camera.gameObject.scene;}
  void Bind(MonsterVisual visual,SkinnedMeshRenderer skin){
   Mesh baked=null;Slot slot=null;
   try{
    Topology shape;string key=skin.sharedMesh.GetEntityId().ToString();
    if(!topology.TryGetValue(key,out shape)){
     Task<Topology> job;
     if(!topologyJobs.TryGetValue(key,out job)){
      // Only the native pose read stays on Unity's thread. Welding/adjacency
      // took >200ms on the first view; build those PURE arrays off the frame.
      baked=new Mesh();skin.BakeMesh(baked,false);bakes++;
      var verts=baked.vertices;var indices=baked.triangles;var source=skin.sharedMesh;
      topologyJobs[key]=Task.Factory.StartNew(()=>BuildTopology(source,indices,verts));
      Destroy(baked);baked=null;pending.Add(visual);return;
     }
     if(!job.IsCompleted){pending.Add(visual);return;}
     if(job.IsFaulted)throw job.Exception.GetBaseException();
     shape=job.Result;topologyJobs.Remove(key);topology.Add(key,shape);
    }
    baked=new Mesh();baked.name="TikMnG camera native pose";baked.MarkDynamic();skin.BakeMesh(baked,false);bakes++;
    slot=new Slot{Visual=visual,Skin=skin,Baked=baked,Topology=shape,Projected=new Vector3[shape.Vertices],Indices=new int[2048],Facing=new sbyte[shape.Triangles.Length/3],NextBake=Time.unscaledTime+SampleSeconds};
    slot.Graphic=Child("Native monster silhouette",typeof(MarketCameraSilhouetteGraphic)).GetComponent<MarketCameraSilhouetteGraphic>();
    Stretch(slot.Graphic.rectTransform);slot.Graphic.raycastTarget=false;slot.Graphic.color=Yellow;
    slot.Graphic.Points=slot.Projected;slot.Graphic.Indices=slot.Indices;slot.Baked.GetVertices(slot.Vertices);
    slot.Distance=Label("Native monster distance",14,TextAnchor.LowerCenter);slot.Distance.color=Yellow;
    slot.Distance.rectTransform.anchorMin=slot.Distance.rectTransform.anchorMax=Vector2.zero;
    slot.Distance.rectTransform.pivot=new Vector2(.5f,0);slot.Distance.rectTransform.sizeDelta=new Vector2(110,22);
    slot.Graphic.gameObject.SetActive(false);slot.Distance.gameObject.SetActive(false);slots.Add(slot);
   }catch(Exception ex){errors++;lastError=ex.GetBaseException().Message;if(slot!=null)Dispose(slot);else if(baked!=null)Destroy(baked);}
  }
  void Project(Slot slot,Matrix4x4 projection,Rect pixel,float sx,float sy){
   if(slot.Failed||!Valid(slot.Visual)||slot.Skin==null||!slot.Skin.gameObject.activeInHierarchy){Hide(slot);return;}
   var bounds=slot.Skin.bounds;float distance=Vector3.Distance(camera.transform.position,bounds.center);
   if(distance>RangeMetres+bounds.extents.magnitude||!InViewport(bounds)){frustumSkipped++;Hide(slot);return;}
   try{
    if(slot.Vertices.Count!=slot.Projected.Length){slot.Failed=true;lastError="Native mesh topology changed; waiting for registry refresh.";Hide(slot);return;}
    var matrix=projection*slot.Skin.localToWorldMatrix;
    float ox=(pixel.x+pixel.width*.5f)*sx,oy=(pixel.y+pixel.height*.5f)*sy,hx=pixel.width*.5f*sx,hy=pixel.height*.5f*sy;
    for(int i=0;i<slot.Vertices.Count;i++){
     var v=slot.Vertices[i];
     float w=matrix.m30*v.x+matrix.m31*v.y+matrix.m32*v.z+matrix.m33;
     float x=matrix.m00*v.x+matrix.m01*v.y+matrix.m02*v.z+matrix.m03;
     float y=matrix.m10*v.x+matrix.m11*v.y+matrix.m12*v.z+matrix.m13;
     float inv=w>.00001f?1f/w:0;
     slot.Projected[i]=new Vector3(ox+x*inv*hx,oy+y*inv*hy,w);
    }
    projectedVertices+=slot.Vertices.Count;
    int count=0;var triangles=slot.Topology.Triangles;var points=slot.Projected;
    float near=Mathf.Max(.01f,camera.nearClipPlane);
    for(int face=0;face<slot.Facing.Length;face++){
     int i=face*3;var a=points[triangles[i]];var b=points[triangles[i+1]];var c=points[triangles[i+2]];
     float area=(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
     slot.Facing[face]=(sbyte)(a.z<near||b.z<near||c.z<near||float.IsNaN(area)||float.IsInfinity(area)?0:area<0?-1:1);
    }
    var edges=slot.Topology.Edges;
    // Only front/back adjacency boundaries: no filled triangles or full wireframe.
    for(int i=0;i<edges.Length&&count<1920;i++){
     var edge=edges[i];int a=slot.Facing[edge.FaceA],b=edge.FaceB<0?0:slot.Facing[edge.FaceB];
     if((edge.FaceB<0&&a!=0)||(a!=0&&b!=0&&a!=b)){
      if(!VisibleEdge(points[edge.A],points[edge.B],near,sx,sy))continue;
      slot.Indices[count++]=edge.A;slot.Indices[count++]=edge.B;
     }
    }
    slot.Graphic.ContourCount=count;
    int features=0;
    for(int i=0;i<edges.Length&&features<40&&count+2<=slot.Indices.Length;i++){
     var edge=edges[i];if(!edge.Feature||edge.FaceB<0||slot.Facing[edge.FaceA]>=0||slot.Facing[edge.FaceB]>=0)continue;
     var a=points[edge.A];var b=points[edge.B];float dx=b.x-a.x,dy=b.y-a.y;
     if(dx*dx+dy*dy<16||!VisibleEdge(a,b,near,sx,sy))continue;
     slot.Indices[count++]=edge.A;slot.Indices[count++]=edge.B;features++;
    }
    if(count==0){Hide(slot);return;}
    slot.Graphic.Count=count;slot.Graphic.Width=distance<8?1.6f:1.3f;
    if(!slot.Graphic.gameObject.activeSelf)slot.Graphic.gameObject.SetActive(true);slot.Graphic.Publish();drawnMonsters++;drawnTriangles+=count;
    var label=camera.WorldToViewportPoint(new Vector3(bounds.center.x,bounds.max.y,bounds.center.z));
    bool showLabel=label.z>near&&label.x>=.03f&&label.x<=.97f&&label.y>=.06f&&label.y<=.92f;
    if(showLabel){
     slot.Distance.rectTransform.anchoredPosition=new Vector2((pixel.x+label.x*pixel.width)*sx,(pixel.y+label.y*pixel.height)*sy+6);
     string text=distance.ToString("0",CultureInfo.InvariantCulture)+" m";if(slot.Distance.text!=text)slot.Distance.text=text;
    }
    if(slot.Distance.gameObject.activeSelf!=showLabel)slot.Distance.gameObject.SetActive(showLabel);
   }catch(Exception ex){slot.Failed=true;errors++;lastError=ex.GetBaseException().Message;Hide(slot);}
  }
  static bool VisibleEdge(Vector3 a,Vector3 b,float near,float sx,float sy){
   return a.z>=near&&b.z>=near&&Mathf.Max(a.x,b.x)>=0&&Mathf.Min(a.x,b.x)<=Screen.width*sx&&Mathf.Max(a.y,b.y)>=0&&Mathf.Min(a.y,b.y)<=Screen.height*sy;
  }
  bool InViewport(Bounds bounds){
   float minX=float.MaxValue,minY=float.MaxValue,minZ=float.MaxValue,maxX=float.MinValue,maxY=float.MinValue,maxZ=float.MinValue;
   var low=bounds.min;var high=bounds.max;
   for(int i=0;i<8;i++){
    var p=camera.WorldToViewportPoint(new Vector3((i&1)==0?low.x:high.x,(i&2)==0?low.y:high.y,(i&4)==0?low.z:high.z));
    minX=Mathf.Min(minX,p.x);minY=Mathf.Min(minY,p.y);minZ=Mathf.Min(minZ,p.z);maxX=Mathf.Max(maxX,p.x);maxY=Mathf.Max(maxY,p.y);maxZ=Mathf.Max(maxZ,p.z);
   }
   if(maxZ<=camera.nearClipPlane)return false;
   if(minZ<=camera.nearClipPlane)return true;
   return maxX>=0&&minX<=1&&maxY>=0&&minY<=1;
  }
  static void Hide(Slot slot){slot.Graphic.Count=0;if(slot.Graphic.gameObject.activeSelf)slot.Graphic.gameObject.SetActive(false);if(slot.Distance.gameObject.activeSelf)slot.Distance.gameObject.SetActive(false);}
  void ClearSilhouettes(){for(int i=0;i<slots.Count;i++)Hide(slots[i]);drawnMonsters=drawnTriangles=projectedVertices=0;}
  void Dispose(Slot slot){if(slot.Baked!=null)Destroy(slot.Baked);if(slot.Graphic!=null)Destroy(slot.Graphic.gameObject);if(slot.Distance!=null)Destroy(slot.Distance.gameObject);}
  internal void ResetRound(){
   state.Reset();lastNight=false;nextSample=nextScan=0;SetVisible(false);
   for(int i=0;i<slots.Count;i++)Dispose(slots[i]);slots.Clear();topology.Clear();topologyJobs.Clear();
   pending.Clear();lastFrame=-1;bakeCursor=0;owner=null;health=null;view=null;
  }
  internal void QaNightVision(bool enabled){
   if(Environment.GetEnvironmentVariable("MARKET_QA")!="1")throw new InvalidOperationException("MARKET_QA=1 is required.");
   state.Set(enabled);nextSample=nextScan=0;lastNight=enabled;if(!enabled)ClearSilhouettes();
  }
  internal object Diagnostics {get{return new{initialized=initialized,visible=visible,nightVision=state.NightVision,
   cameraActive=MarketCameraZoom.Active,rear=MarketRearView.Active,rangeMetres=RangeMetres,hz=10,projectionHz="every render",maxPoseBakesPerFrame=2,tracked=slots.Count,
   rendered=drawnMonsters,vertices=projectedVertices,triangles=drawnTriangles,segments=drawnTriangles/2,fillAlpha=0,maxTriangles=MaxTriangles,maxVerticesPerMonster=MaxVerticesPerMonster,
   samples=samples,bakes=bakes,frustumSkipped=frustumSkipped,budgetSkipped=budgetSkipped,errors=errors,lastError=lastError,topologyLoading=topologyJobs.Count,
   sampleMs=lastMs,maxSampleMs=maxMs,sortingOrder=SortOrder,raycasts=false,source="native welded topology contours",hint=hint==null?"":hint.text};}}
  void OnApplicationFocus(bool focused){if(!focused){state.Observe(false,true);SetVisible(false);}}
  void OnDisable(){SetVisible(false);}
  void OnDestroy(){Canvas.willRenderCanvases-=Present;for(int i=0;i<slots.Count;i++)Dispose(slots[i]);slots.Clear();topology.Clear();if(overlay!=null)Destroy(overlay);}
 }

 // One bounded UI graphic per native body; each edge is a thin line quad.
 // No native mesh triangles are submitted, so shelves never become a yellow fill.
 internal sealed class MarketCameraSilhouetteGraphic : MaskableGraphic {
  internal Vector3[] Points;internal int[] Indices;internal int Count,ContourCount;internal float Width=1.3f;
  internal void Publish(){SetVerticesDirty();Rebuild(CanvasUpdate.PreRender);}
  protected override void OnPopulateMesh(VertexHelper helper){
   helper.Clear();if(Points==null||Indices==null||Count==0)return;
   Color32 shade=color;Color32 feature=shade;feature.a=45;shade.a=215;
   for(int i=0;i+1<Count;i+=2){
    var a=Points[Indices[i]];var b=Points[Indices[i+1]];float dx=b.x-a.x,dy=b.y-a.y;
    if(!Clip(ref a,ref b,rectTransform.rect.width,rectTransform.rect.height))continue;
    dx=b.x-a.x;dy=b.y-a.y;float length=Mathf.Sqrt(dx*dx+dy*dy);if(length<.05f)continue;
    float half=(i<ContourCount?Width:.8f)*.5f;float nx=-dy/length*half,ny=dx/length*half;
    Color32 tint=i<ContourCount?shade:feature;int start=helper.currentVertCount;
    helper.AddVert(new Vector3(a.x+nx,a.y+ny,0),tint,Vector2.zero);helper.AddVert(new Vector3(b.x+nx,b.y+ny,0),tint,Vector2.zero);
    helper.AddVert(new Vector3(b.x-nx,b.y-ny,0),tint,Vector2.zero);helper.AddVert(new Vector3(a.x-nx,a.y-ny,0),tint,Vector2.zero);
    helper.AddTriangle(start,start+1,start+2);helper.AddTriangle(start,start+2,start+3);
   }
  }
  static bool Clip(ref Vector3 a,ref Vector3 b,float width,float height){
   float dx=b.x-a.x,dy=b.y-a.y,low=0,high=1;
   if(!Limit(-dx,a.x,ref low,ref high)||!Limit(dx,width-a.x,ref low,ref high)||!Limit(-dy,a.y,ref low,ref high)||!Limit(dy,height-a.y,ref low,ref high))return false;
   var origin=a;a=new Vector3(origin.x+dx*low,origin.y+dy*low,0);b=new Vector3(origin.x+dx*high,origin.y+dy*high,0);return true;
  }
  static bool Limit(float p,float q,ref float low,ref float high){
   if(Mathf.Abs(p)<.000001f)return q>=0;float r=q/p;
   if(p<0){if(r>high)return false;if(r>low)low=r;}else{if(r<low)return false;if(r<high)high=r;}return true;
  }
 }
 internal sealed class MarketCameraFrameGraphic : MaskableGraphic {
  internal bool NightVision;
  void Quad(VertexHelper h,float x,float y,float w,float height,Color32 shade){
   int start=h.currentVertCount;h.AddVert(new Vector3(x,y,0),shade,Vector2.zero);h.AddVert(new Vector3(x+w,y,0),shade,Vector2.zero);
   h.AddVert(new Vector3(x+w,y+height,0),shade,Vector2.zero);h.AddVert(new Vector3(x,y+height,0),shade,Vector2.zero);
   h.AddTriangle(start,start+1,start+2);h.AddTriangle(start,start+2,start+3);
  }
  protected override void OnPopulateMesh(VertexHelper h){
   h.Clear();float w=rectTransform.rect.width,height=rectTransform.rect.height;
   Color32 tint=NightVision?new Color32(35,90,52,24):new Color32(21,35,27,5);Quad(h,0,0,w,height,tint);
   Color32 line=new Color32(190,218,196,145);float margin=Mathf.Min(w,height)*.045f,length=Mathf.Min(w,height)*.055f;
   for(int i=0;i<4;i++){
    float x=(i&1)==0?margin:w-margin,y=(i&2)==0?margin:height-margin;
    Quad(h,(i&1)==0?x:x-length,y,length,1.4f,line);Quad(h,x,(i&2)==0?y:y-length,1.4f,length,line);
   }
   line=new Color32(190,218,196,80);float cx=w*.5f,cy=height*.5f;
   for(int i=0;i<4;i++){
    float x=cx+((i&1)==0?-34:34),y=cy+((i&2)==0?-24:24);
    Quad(h,(i&1)==0?x:x-9,y,9,1,line);Quad(h,x,(i&2)==0?y:y-7,1,7,line);
   }
  }
 }
}
