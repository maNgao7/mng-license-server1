using System;
using System.IO;
using System.Text;
using System.Collections.Generic;
using System.Text.RegularExpressions;
using N = TikMnG.Ant.NativeRuntime;
using A = TikMnG.Ant.NativeRuntime.Arg;

namespace TikMnG.Ant {
 // Main-thread API. Counts belong to this ledger, never to its bounded mesh pool.
 public static class AntFruitField {
  const int Side=1000, ChunkSide=20, ChunksSide=50, PerChunk=400, Slots=1000000, Chunks=2500;
  const int ViewCount=49, QueueBudget=2048, ScanBudget=8192, EffectCount=12;
  static readonly HashSet<int> nativeSlots=new HashSet<int>();
  static ulong[] removed=new ulong[(Slots+63)/64];
  static int[] occupied=new int[Chunks];
  static long[] quantities=new long[Chunks];
  static Dictionary<int,long> extra=new Dictionary<int,long>();
  static bool[] dirty=new bool[Chunks];
  static readonly float[][] heights=new float[Chunks][];
  static long remaining,eaten,pendingAdd,pendingRemove;
  static int addCursor,removeCursor,eatCursor,effectCursor;
  static bool ready,anchored;
  static V3 origin,lastPlayer;
  static float unit=1,spacing=.08f;
  static IntPtr material,fallMesh,waveMesh;
  sealed class View { public IntPtr Go,Transform,Mesh; public int Chunk=-1; }
  sealed class Effect { public IntPtr Go,Transform,Filter; public V3 Position; public float Age; public bool Wave,Active; }
  static readonly View[] views=new View[ViewCount];
  static readonly Effect[] effects=new Effect[EffectCount];
  static readonly List<int> wanted=new List<int>(ViewCount);
  public static long Remaining { get { Ensure();return remaining; } }
  public static long Eaten { get { Ensure();return eaten; } }
  public static long PendingAdd { get { return pendingAdd; } }
  public static long PendingRemove { get { return pendingRemove; } }
  public static long ReserveNative(int slot){Ensure();if(slot<0||slot>=Slots)throw new ArgumentOutOfRangeException("slot");nativeSlots.Add(slot);dirty[slot/PerChunk]=true;return Amount(slot);}
  public static void ReleaseNative(int slot){if(nativeSlots.Remove(slot))dirty[slot/PerChunk]=true;}
  public static int EatNative(int slot){ReleaseNative(slot);return (int)Take(slot,1,true);}

  static bool Finite(float f) { return !float.IsNaN(f)&&!float.IsInfinity(f); }
  static void Ensure() { if(!ready) ResetLedger(); }
  static void ResetLedger() {
   Array.Clear(removed,0,removed.Length);extra.Clear();nativeSlots.Clear();remaining=Slots;eaten=0;
   for(int c=0;c<Chunks;c++){occupied[c]=PerChunk;quantities[c]=PerChunk;dirty[c]=true;}
   addCursor=removeCursor=PlayerSlot();eatCursor=0;ready=true;
  }
  public static void Initialize(V3 center,float antScale) {
   Ensure();if(anchored)return;
   if(!Finite(center.X)||!Finite(center.Y)||!Finite(center.Z)||!Finite(antScale))throw new ArgumentException("Invalid fruit field origin/scale");
   origin=lastPlayer=center;unit=Math.Max(.0001f,Math.Min(1000,Math.Abs(antScale)));spacing=unit*.08f;anchored=true;addCursor=removeCursor=PlayerSlot();
  }
  // A clean round preserves every accepted but unfinished add/remove operation.
  public static void Reset() { ResetLedger(); }
  static int PlayerSlot() { return Id(Grid(lastPlayer.X,origin.X),Grid(lastPlayer.Z,origin.Z)); }
  public static void Add(int count) { if(count<=0)return;Ensure();long next=checked(pendingAdd+count);if(pendingAdd==0)addCursor=PlayerSlot();pendingAdd=next; }
  public static void Remove(int count) { if(count<=0)return;Ensure();long next=checked(pendingRemove+count);if(pendingRemove==0)removeCursor=PlayerSlot();pendingRemove=next; }
  static bool Absent(int id) { return (removed[id>>6]&(1UL<<(id&63)))!=0; }
  static long Amount(int id) { if(Absent(id))return 0;long n;return extra.TryGetValue(id,out n)?n+1:1; }
  static V3 Point(int id) {
   int c=id/PerChunk,l=id%PerChunk,x=(c%ChunksSide)*ChunkSide+l%ChunkSide,z=(c/ChunksSide)*ChunkSide+l/ChunkSide;
   uint h=unchecked((uint)id*747796405u+2891336453u);h=(h^(h>>16))*2246822519u;
   float jx=((h&255)/255f-.5f)*.22f,jz=(((h>>8)&255)/255f-.5f)*.22f;
   float y=origin.Y;var hc=heights[c];if(hc!=null){float a=(l%ChunkSide)/19f,b=(l/ChunkSide)/19f;y=(hc[0]*(1-a)+hc[1]*a)*(1-b)+(hc[2]*(1-a)+hc[3]*a)*b;}
   return new V3(origin.X+(x-499.5f+jx)*spacing,y+unit*.085f,origin.Z+(z-499.5f+jz)*spacing);
  }
  static long Take(int id,long count,bool eating) {
   long have=Amount(id),n=Math.Min(count,have);if(n<=0)return 0;
   if(eating&&eaten>long.MaxValue-n)throw new OverflowException("Eaten count overflow");int c=id/PerChunk;
   if(n==have){removed[id>>6]|=1UL<<(id&63);extra.Remove(id);occupied[c]--;}
   else {long left=have-n-1;if(left==0)extra.Remove(id);else extra[id]=left;}
   remaining-=n;quantities[c]-=n;if(eating)eaten=checked(eaten+n);dirty[c]=true;if(n==have)nativeSlots.Remove(id);return n;
  }
  static void Put(int id) {
   if(remaining==long.MaxValue)throw new OverflowException("Fruit count overflow");
   int c=id/PerChunk;
   if(Absent(id)){removed[id>>6]&=~(1UL<<(id&63));occupied[c]++;}
   else {long n;extra.TryGetValue(id,out n);extra[id]=checked(n+1);}
   remaining++;quantities[c]++;dirty[c]=true;
  }
  static int Wrap(int n) { return n>=Slots?0:n; }
  static void ApplyQueues() {
   int made=0,scanned=0;bool didAdd=false,didRemove=false;
   // Empty cells are preferred. Full occupancy stacks additional logical fruit in
   // existing slots, so Add never loses work at the original one-million limit.
   while(pendingAdd>0&&remaining<AntProgression.MaxFruitAmount&&made<QueueBudget&&scanned++<ScanBudget){
    int id=addCursor,c=id/PerChunk;addCursor=Wrap(id+1);
    if(occupied[c]==PerChunk&&remaining<Slots){addCursor=Wrap((c+1)*PerChunk);continue;}
    if(remaining<Slots&&!Absent(id))continue;
    Put(id);pendingAdd--;made++;didAdd=true;
   }
   made=0;scanned=0;
   while(pendingRemove>0&&remaining>0&&made<QueueBudget&&scanned++<ScanBudget){
    int id=removeCursor,c=id/PerChunk;removeCursor=Wrap(id+1);
    if(quantities[c]==0){removeCursor=Wrap((c+1)*PerChunk);continue;}
    long n=Take(id,Math.Min(pendingRemove,QueueBudget-made),false);if(n==0)continue;
    pendingRemove-=n;made+=(int)n;didRemove=true;
   }
   if(didAdd)StartEffect(lastPlayer+new V3(0,unit*.12f,0),false);if(didRemove)StartEffect(lastPlayer,true);
  }
  static int ClampGrid(int n) { return Math.Max(0,Math.Min(Side-1,n)); }
  static int Grid(float position,float start) { double n=(position-start)/spacing+499.5;return n<=0?0:n>=999?999:(int)Math.Floor(n); }
  static int Id(int x,int z) { return ((z/ChunkSide)*ChunksSide+x/ChunkSide)*PerChunk+(z%ChunkSide)*ChunkSide+x%ChunkSide; }
  public static int Eat(V3 center,float radius,int budget) {
   Ensure();if(budget<=0||!Finite(radius)||radius<=0||!Finite(center.X)||!Finite(center.Y)||!Finite(center.Z))return 0;
   int x0=Grid(center.X-radius-spacing,origin.X),x1=Grid(center.X+radius+spacing,origin.X);
   int z0=Grid(center.Z-radius-spacing,origin.Z),z1=Grid(center.Z+radius+spacing,origin.Z);
   int width=x1-x0+1,area=width*(z1-z0+1),visits=Math.Min(area,ScanBudget),start=eatCursor%area,total=0;
   double rr=(double)radius*radius;V3 last=center;
   for(int i=0;i<visits&&total<budget;i++){
    int cell=(start+i)%area,id=Id(x0+cell%width,z0+cell/width);eatCursor=(cell+1)%area;
    if(Absent(id)||nativeSlots.Contains(id))continue;V3 p=Point(id);double dx=p.X-center.X,dy=p.Y-center.Y,dz=p.Z-center.Z;
    if(dx*dx+dy*dy+dz*dz>rr)continue;
    total+=(int)Take(id,budget-total,true);last=p;
   }
   // Eating is continuous. The large removal wave belongs to an explicit
   // remove action, otherwise walking through fruit fills the camera with it.
   return total;
  }
  public static int EatAny(int budget){Ensure();int scanned=0,total=0;while(total<budget&&remaining>0&&scanned++<ScanBudget){int id=removeCursor;removeCursor=Wrap(id+1);total+=(int)Take(id,budget-total,true);}return total;}
  static float ChunkGap(int c,V3 from) {
   float x=origin.X+((c%ChunksSide)*ChunkSide-499.5f)*spacing,z=origin.Z+((c/ChunksSide)*ChunkSide-499.5f)*spacing;
   float dx=Math.Max(0,Math.Max(x-spacing*.2f-from.X,from.X-(x+(ChunkSide-.8f)*spacing)));
   float dz=Math.Max(0,Math.Max(z-spacing*.2f-from.Z,from.Z-(z+(ChunkSide-.8f)*spacing)));
   return dx*dx+dz*dz;
  }
  public static V3 Nearest(V3 from) {
   Ensure();if(remaining==0||!Finite(from.X)||!Finite(from.Y)||!Finite(from.Z))return from;
   int[] candidates=new int[8];float[] distances=new float[8];for(int j=0;j<8;j++){candidates[j]=-1;distances[j]=float.MaxValue;}
   for(int c=0;c<Chunks;c++)if(quantities[c]>0){float d=ChunkGap(c,from);for(int j=0;j<8;j++)if(d<distances[j]){for(int k=7;k>j;k--){distances[k]=distances[k-1];candidates[k]=candidates[k-1];}distances[j]=d;candidates[j]=c;break;}}
   V3 answer=from;double best=double.MaxValue;
   for(int j=0;j<8&&candidates[j]>=0;j++){
    if(distances[j]>best)break;int first=candidates[j]*PerChunk;
    for(int k=0;k<PerChunk;k++)if(!Absent(first+k)&&!nativeSlots.Contains(first+k)){V3 p=Point(first+k);double dx=p.X-from.X,dy=p.Y-from.Y,dz=p.Z-from.Z,d=dx*dx+dy*dy+dz*dz;if(d<best){best=d;answer=p;}}
   }
   return answer;
  }
  public static void Tick(V3 player,float dt,int level) {
   Ensure();if(!Finite(player.X)||!Finite(player.Y)||!Finite(player.Z))return;if(!anchored)Initialize(player,1);lastPlayer=player;if(!Finite(dt)||dt<0)dt=0;dt=Math.Min(dt,.1f);
   ApplyQueues();UpdateEffects(dt);Draw(player);
  }
  static IntPtr Component(IntPtr go,string name) { return U.Add(go,U.Core(name)); }
  static IntPtr MakeMesh() { return N.New(U.Core("Mesh")); }
  static void MeshData(IntPtr mesh,float[] vertices,int[] triangles) {
   byte[] vb=new byte[vertices.Length*4],ib=new byte[triangles.Length*4];Buffer.BlockCopy(vertices,0,vb,0,vb.Length);Buffer.BlockCopy(triangles,0,ib,0,ib.Length);
   N.Call(mesh,"Clear");N.Call(mesh,"set_vertices",A.Ref(N.StructArray(U.Core("Vector3"),vb,12)));
   N.Call(mesh,"set_triangles",A.Ref(N.StructArray(N.Class("mscorlib.dll","System","Int32"),ib,4)));
   N.Call(mesh,"RecalculateNormals");N.Call(mesh,"RecalculateBounds");
  }
  static void Octa(List<float> v,List<int> t,V3 p,float r) {
   int b=v.Count/3;v.AddRange(new float[]{p.X,p.Y+r,p.Z});for(int ring=0;ring<2;ring++)for(int j=0;j<8;j++){double a=j*Math.PI/4;v.AddRange(new float[]{p.X+(float)Math.Cos(a)*r*.87f,p.Y+(ring==0?.45f:-.45f)*r,p.Z+(float)Math.Sin(a)*r*.87f});}v.AddRange(new float[]{p.X,p.Y-r,p.Z});for(int j=0;j<8;j++){int next=(j+1)%8;t.AddRange(new int[]{b,b+1+next,b+1+j,b+1+j,b+9+next,b+9+j,b+1+j,b+1+next,b+9+next,b+17,b+9+j,b+9+next});}
  }
  static View CreateView(string name) {
   if(material==IntPtr.Zero)material=U.Material(.94f,.26f,.075f);
   var v=new View();v.Go=U.Create(name);v.Transform=U.Transform(v.Go);v.Mesh=MakeMesh();
   var filter=Component(v.Go,"MeshFilter");N.Call(filter,"set_sharedMesh",A.Ref(v.Mesh));
   var renderer=Component(v.Go,"MeshRenderer");N.Call(renderer,"set_sharedMaterial",A.Ref(material));return v;
  }
  static void Draw(V3 player) {
   int cx=Grid(player.X,origin.X)/ChunkSide,cz=Grid(player.Z,origin.Z)/ChunkSide;wanted.Clear();
   // Center first, then rings: the first native mesh appears directly at spawn.
   for(int ring=0;ring<=3;ring++)for(int z=-ring;z<=ring;z++)for(int x=-ring;x<=ring;x++){
    if(Math.Max(Math.Abs(x),Math.Abs(z))!=ring)continue;int ax=cx+x,az=cz+z;if(ax>=0&&ax<ChunksSide&&az>=0&&az<ChunksSide)wanted.Add(az*ChunksSide+ax);
   }
   for(int i=0;i<ViewCount;i++)if(views[i]!=null&&views[i].Chunk>=0&&!wanted.Contains(views[i].Chunk)){U.Active(views[i].Go,false);views[i].Chunk=-1;}
   // At most one 400-fruit mesh upload per Tick; no per-fruit native objects.
   for(int w=0;w<wanted.Count;w++){
    int c=wanted[w],slot=-1;for(int i=0;i<ViewCount;i++)if(views[i]!=null&&views[i].Chunk==c){slot=i;break;}
    if(slot>=0&&!dirty[c])continue;
    if(slot<0){for(int i=0;i<ViewCount;i++)if(views[i]==null||views[i].Chunk<0){slot=i;break;}}
    if(slot<0)break;if(views[slot]==null)views[slot]=CreateView("TikMnG fruit chunk "+slot);
    if(heights[c]==null){int gx=(c%ChunksSide)*ChunkSide,gz=(c/ChunksSide)*ChunkSide;float x=origin.X+(gx-499.5f)*spacing,z=origin.Z+(gz-499.5f)*spacing,edge=19*spacing;heights[c]=new float[]{U.Ground(x,z,origin.Y),U.Ground(x+edge,z,origin.Y),U.Ground(x,z+edge,origin.Y),U.Ground(x+edge,z+edge,origin.Y)};}
    var view=views[slot];var vertices=new List<float>(PerChunk*18);var triangles=new List<int>(PerChunk*24);
    for(int k=0;k<PerChunk;k++){int id=c*PerChunk+k;if(Absent(id)||nativeSlots.Contains(id))continue;int count=(int)Math.Min(5,Amount(id));V3 p=Point(id)-origin;for(int j=0;j<count;j++){float a=j*2.39996f;var offset=j==0?new V3(0,0,0):new V3((float)Math.Cos(a)*unit*.026f,j*unit*.055f,(float)Math.Sin(a)*unit*.026f);Octa(vertices,triangles,p+offset,unit*.08f);}}
    MeshData(view.Mesh,vertices.ToArray(),triangles.ToArray());U.Position(view.Transform,origin);U.Scale(view.Transform,new V3(1,1,1));U.Active(view.Go,vertices.Count>0);view.Chunk=c;dirty[c]=false;break;
   }
  }
  static void StartEffect(V3 p,bool wave) {
   // Effects are representatives of the applied batch, never authoritative fruit.
   var e=effects[effectCursor];if(e==null)effects[effectCursor]=e=new Effect();effectCursor=(effectCursor+1)%EffectCount;
   e.Position=p;e.Age=0;e.Wave=wave;e.Active=true;
  }
  static IntPtr EffectMesh(bool wave) {
   if(wave&&waveMesh!=IntPtr.Zero)return waveMesh;if(!wave&&fallMesh!=IntPtr.Zero)return fallMesh;
   IntPtr mesh=MakeMesh();var v=new List<float>();var t=new List<int>();
   if(!wave)Octa(v,t,new V3(0,0,0),1);
   else {float[] vertices;int[] triangles;RemovalWave.Build(out vertices,out triangles);v.AddRange(vertices);t.AddRange(triangles);}
   MeshData(mesh,v.ToArray(),t.ToArray());if(wave)waveMesh=mesh;else fallMesh=mesh;return mesh;
  }
  static void UpdateEffects(float dt) {
   int created=0;
   for(int i=0;i<EffectCount;i++){
    var e=effects[i];if(e==null||!e.Active)continue;e.Age+=dt;
    if(e.Age>=.55f){e.Active=false;if(e.Go!=IntPtr.Zero)U.Active(e.Go,false);continue;}
    if(e.Go==IntPtr.Zero){if(created++>0)continue;var v=CreateView("TikMnG fruit effect "+i);e.Go=v.Go;e.Transform=v.Transform;U.Destroy(v.Mesh);e.Filter=N.Invoke(N.Exact(U.Core("GameObject"),"GetComponent","System.Type"),e.Go,A.Ref(N.TypeObject(U.Core("MeshFilter"))));}
    N.Call(e.Filter,"set_sharedMesh",A.Ref(EffectMesh(e.Wave)));float f=e.Age/.55f,s=e.Wave?unit*(.3f+f*3):unit*.16f;
    U.Position(e.Transform,e.Position+new V3(0,e.Wave?unit*.025f:unit*2*(1-f)*(1-f),0));U.Scale(e.Transform,new V3(s,s,s));U.Active(e.Go,true);
   }
  }
  public static string Save() {
   Ensure();using(var stream=new MemoryStream())using(var w=new BinaryWriter(stream)){
    w.Write(0x41465431);w.Write(1);w.Write(anchored);w.Write(origin.X);w.Write(origin.Y);w.Write(origin.Z);w.Write(unit);
    w.Write(remaining);w.Write(eaten);w.Write(pendingAdd);w.Write(pendingRemove);w.Write(addCursor);w.Write(removeCursor);w.Write(eatCursor);
    byte[] bits=new byte[removed.Length*8];Buffer.BlockCopy(removed,0,bits,0,bits.Length);w.Write(bits.Length);w.Write(bits);w.Write(extra.Count);
    foreach(var entry in extra){w.Write(entry.Key);w.Write(entry.Value);}w.Flush();return "{\"version\":1,\"data\":\""+Convert.ToBase64String(stream.ToArray())+"\"}";
   }
  }
  public static void Load(string json) {
   if(string.IsNullOrWhiteSpace(json)){Reset();return;}
   var match=Regex.Match(json,"^\\s*\\{\\s*\"version\"\\s*:\\s*1\\s*,\\s*\"data\"\\s*:\\s*\"([A-Za-z0-9+/=]+)\"\\s*\\}\\s*$");
   if(!match.Success||json.Length>24000000)throw new FormatException("Invalid fruit snapshot");
   using(var stream=new MemoryStream(Convert.FromBase64String(match.Groups[1].Value)))using(var r=new BinaryReader(stream)){
    if(r.ReadInt32()!=0x41465431||r.ReadInt32()!=1)throw new FormatException("Unsupported fruit snapshot");
    bool anchor=r.ReadBoolean();V3 o=new V3(r.ReadSingle(),r.ReadSingle(),r.ReadSingle());float u=r.ReadSingle();
    long rem=r.ReadInt64(),ate=r.ReadInt64(),pa=r.ReadInt64(),pr=r.ReadInt64();int ac=r.ReadInt32(),rc=r.ReadInt32(),ec=r.ReadInt32();
    if(!Finite(o.X)||!Finite(o.Y)||!Finite(o.Z)||!Finite(u)||u<.0001f||u>1000||rem<0||ate<0||pa<0||pr<0||ac<0||ac>=Slots||rc<0||rc>=Slots||ec<0||ec>=Slots)throw new FormatException("Invalid fruit values");
    int bytes=r.ReadInt32();if(bytes!=removed.Length*8)throw new FormatException("Invalid fruit bitset");byte[] bits=r.ReadBytes(bytes);if(bits.Length!=bytes)throw new EndOfStreamException();
    var nr=new ulong[removed.Length];Buffer.BlockCopy(bits,0,nr,0,bytes);var nx=new Dictionary<int,long>();int count=r.ReadInt32();if(count<0||count>Slots)throw new FormatException("Invalid extra fruit count");
    var nq=new long[Chunks];var no=new int[Chunks];long actual=0;
    for(int id=0;id<Slots;id++)if((nr[id>>6]&(1UL<<(id&63)))==0){no[id/PerChunk]++;nq[id/PerChunk]++;actual++;}
    for(int i=0;i<count;i++){int id=r.ReadInt32();long n=r.ReadInt64();if(id<0||id>=Slots||n<=0||n==long.MaxValue||nx.ContainsKey(id)||(nr[id>>6]&(1UL<<(id&63)))!=0)throw new FormatException("Invalid extra fruit slot");nx.Add(id,n);actual=checked(actual+n);nq[id/PerChunk]=checked(nq[id/PerChunk]+n);}
    if(actual!=rem||stream.Position!=stream.Length)throw new FormatException("Fruit snapshot count mismatch");
    // Commit only after full validation. A bad snapshot leaves the current field intact.
    removed=nr;extra=nx;quantities=nq;occupied=no;remaining=rem;eaten=ate;pendingAdd=pa;pendingRemove=pr;origin=lastPlayer=o;unit=u;spacing=u*.08f;anchored=anchor;addCursor=ac;removeCursor=rc;eatCursor=ec;ready=true;
    for(int c=0;c<Chunks;c++)dirty[c]=true;
   }
  }
 }
}
