using System;
using System.Collections.Generic;
namespace TikMnG.Ant {
 // Every occupied slot is exactly ONE fruit, never a weighted representative.
 // Dense columns keep all five million positions resident without creating
 // five million native scene objects.
 public sealed class AntFruitVolume {
  public const int Capacity=5000000, Stride=128;
  public const float Spacing=.455f, Rise=.245f, Radius=133f, ModelExtent=.249f, CenterZ=-3.66f;
  public const float StartZ=-179f,OuterRadius=161f,GardenWidthFactor=6.6f;
  const int Half=500, Side=2*Half+1;
  readonly int[] grid=new int[Side*Side];
  readonly List<int> cells=new List<int>();
  readonly List<float> px=new List<float>(),pz=new List<float>();
  int[] heights,ideal;
  long vacancies;
  readonly Queue<int> available=new Queue<int>();bool[] availableFlag;
  public long Count {get;private set;}
  public int Columns {get{return heights.Length;}}
  public float Ground;
  public AntFruitVolume(long amount){
   if(amount<0||amount>Capacity)throw new ArgumentOutOfRangeException("amount");
   for(int i=0;i<grid.Length;i++)grid[i]=-1;
   double sum=0;var factors=new List<double>();
   for(int z=-Half;z<=Half;z++)for(int x=-Half;x<=Half;x++){
    float wx=(x+((z&1)*.5f))*Spacing,wz=z*Spacing*.8660254f;
    float distanceSq=wx*wx+wz*wz;
    if(distanceSq>=OuterRadius*OuterRadius)continue;
    double angle=Math.Atan2(wz,wx),rim=1+.09*Math.Sin(3*angle)+.055*Math.Cos(5*angle);
    double r=distanceSq/(Radius*Radius*rim*rim);
    double f=0;
    if(r<1){
     // Long, soft crests merge into a single dune field. Short-period waves
     // created rows of ripples that looked flat at the edge and noisy nearby.
     double crests=1+.24*Math.Sin((wx+wz*.35)*.035)+.18*Math.Cos((wz-wx*.2)*.041);
     f=Math.Pow(1-r,1.10)*crests;
    }
    else if(Hash(x,z,11)>.86){f=.00015+Hash(x,z,12)*.0004;}
    if(f<=0)continue;
    // Keep an open, continuous approach in front of the hill. The player and
    // camera begin beyond the scattered fruit instead of inside a hollow pit.
    if(wz+CenterZ<StartZ+6f&&Math.Abs(wx)<5.5f)continue;
    int cell=(z+Half)*Side+x+Half;grid[cell]=px.Count;cells.Add(cell);
    px.Add(wx+(Hash(x,z,3)-.5f)*Spacing*.32f);pz.Add(wz+CenterZ+(Hash(x,z,4)-.5f)*Spacing*.32f);
    factors.Add(f);sum+=f;
   }
   heights=new int[px.Count];ideal=new int[px.Count];availableFlag=new bool[px.Count];long made=0,full=0;
   for(int c=0;c<heights.Length;c++){ideal[c]=(int)(Capacity*factors[c]/sum);heights[c]=(int)(amount*factors[c]/sum);made+=heights[c];full+=ideal[c];}
   for(int c=0;full<Capacity;c=(c+1)%heights.Length){ideal[c]++;full++;}
   for(int c=0;made<amount;c=(c+1)%heights.Length)if(heights[c]<ideal[c]){heights[c]++;made++;}
   for(int c=0;c<heights.Length;c++)MakeAvailable(c);
   Count=amount;
   vacancies=Capacity-amount;
  }
  public int Height(int column){return column<0||column>=Columns?0:heights[column];}
  public V3 ColumnCenter(int column){return new V3(px[column],Ground,pz[column]);}
  public int HeightAt(float x,float z){
   int row=(int)Math.Round((z-CenterZ)/(Spacing*.8660254f))+Half;
   int col=(int)Math.Round(x/Spacing-(((row-Half)&1)*.5f))+Half;
   if(row<0||row>=Side||col<0||col>=Side)return 0;
   return Height(grid[row*Side+col]);
  }
  public IEnumerable<int> ColumnsNear(V3 center,float radius){
   int row=(int)Math.Round((center.Z-CenterZ)/(Spacing*.8660254f))+Half;
   int col=(int)Math.Round(center.X/Spacing)+Half;
   int span=(int)Math.Ceiling(radius/(Spacing*.8660254f))+1;
   float radiusSq=radius*radius;
   for(int z=Math.Max(0,row-span);z<=Math.Min(Side-1,row+span);z++)
    for(int x=Math.Max(0,col-span);x<=Math.Min(Side-1,col+span);x++){
     int c=grid[z*Side+x];if(c<0)continue;
     float dx=px[c]-center.X,dz=pz[c]-center.Z;
     if(dx*dx+dz*dz<=radiusSq)yield return c;
    }
  }
  public float SurfaceHeight(float x,float z){int row=(int)Math.Round((z-CenterZ)/(Spacing*.8660254f))+Half,col=(int)Math.Round(x/Spacing-(((row-Half)&1)*.5f))+Half;if(row<0||row>=Side||col<0||col>=Side)return Ground;int c=grid[row*Side+col];return c<0?Ground:Ground+Math.Max(0,heights[c]-2)*Rise;}
  public int ColumnAt(float x,float z){int row=(int)Math.Round((z-CenterZ)/(Spacing*.8660254f))+Half,col=(int)Math.Round(x/Spacing-(((row-Half)&1)*.5f))+Half;return row<0||row>=Side||col<0||col>=Side?-1:grid[row*Side+col];}
  public bool Contains(int slot){int c=slot/Stride,l=slot%Stride;return slot>=0&&c<Columns&&l<heights[c];}
  public int Key(int column,int layer){return checked(column*Stride+layer);}
  static float Hash(int x,int z,int layer){uint h=unchecked((uint)(x*73856093^z*19349663^layer*83492791));h^=h>>13;h=unchecked(h*1274126177u);return (h&65535)/65535f;}
  public V3 Position(int slot){
   int c=slot/Stride,l=slot%Stride;
   return new V3(px[c]+(Hash(c,l,7)-.5f)*Spacing*.20f,Ground+(l+.5f)*Rise,pz[c]+(Hash(c,l,9)-.5f)*Spacing*.20f);
  }
  public IEnumerable<int> Neighbours(int column){
   int cell=cells[column],row=cell/Side,col=cell%Side;
   for(int z=-1;z<=1;z++)for(int x=-1;x<=1;x++)if(x!=0||z!=0){int r=row+z,k=col+x;if(r>=0&&r<Side&&k>=0&&k<Side){int c=grid[r*Side+k];if(c>=0)yield return c;}}
  }
  int LowestNeighbour(int column){
   int top=Height(column);if(top==0)return 0;int lowest=top,neighbours=0;
   int cell=cells[column],row=cell/Side,col=cell%Side;
   for(int z=-1;z<=1;z++)for(int x=-1;x<=1;x++)if(x!=0||z!=0){int r=row+z,k=col+x;if(r>=0&&r<Side&&k>=0&&k<Side){int c=grid[r*Side+k];if(c>=0){lowest=Math.Min(lowest,heights[c]);neighbours++;}}}
   if(neighbours<8)lowest=0;
   return lowest;
  }
  public int SurfaceStart(int column){return Math.Max(0,LowestNeighbour(column)-2);}
  public int ExposedStart(int column){return Math.Max(0,Math.Min(Height(column)-1,LowestNeighbour(column)));}
  // All exposed sides are resident, irrespective of camera/player distance.
  // One covered layer is prepared before the next bite opens the surface.
  public int VisibleStart(int column){int first=SurfaceStart(column);return first==0?0:Math.Min(Height(column)-1,first+1);}
  int Vacancy(int column){return Math.Max(0,ideal[column]-heights[column]);}
  void SetHeight(int column,int height){
   vacancies-=Vacancy(column);heights[column]=height;vacancies+=Vacancy(column);
  }
  public struct RefillShare {
   public int Column,Amount,Extra;
  }
  public IEnumerable<RefillShare> SpreadRefill(long amount,V3? focus){
   return SpreadRefill(amount,focus,32f);
  }
  public IEnumerable<RefillShare> SpreadRefill(long amount,V3? focus,float radius){
   if(amount<=0)yield break;
   if(float.IsNaN(radius)||float.IsInfinity(radius)||radius<=0)throw new ArgumentOutOfRangeException("radius");
   List<int> area=null;long space=vacancies;
   if(focus.HasValue){
    area=new List<int>();space=0;int planning=0;
    foreach(int column in ColumnsNear(focus.Value,radius)){
     area.Add(column);space+=RefillSpace(column,ForwardRise(column,focus.Value,radius));
     // A large landing area is prepared incrementally, not hidden inside
     // the first MoveNext call where the game's frame budget cannot stop it.
     if(++planning%512==0)yield return new RefillShare{Column=-1};
    }
   }
   long quantity=Math.Min(amount,space),credit=0;
   if(quantity<=0)yield break;
   int count=area==null?Columns:area.Count;
   // Interleave neighbouring cells so a render slice never builds a square wall.
   int step=Math.Min(8191,Math.Max(1,count-1));
   while(Gcd(step,count)!=1)step--;
   for(int i=0,index=0;i<count;i++,index=(index+step)%count){
    int column=area==null?index:area[index],extra=focus.HasValue?ForwardRise(column,focus.Value,radius):0;
    credit+=RefillSpace(column,extra)*quantity;
    int share=(int)(credit/space);credit%=space;
    yield return new RefillShare{Column=column,Amount=share,Extra=extra};
   }
  }
  static int Gcd(int a,int b){while(b!=0){int next=a%b;a=b;b=next;}return a;}
  int ForwardRise(int column,V3 focus,float radius){
   float x=px[column]-focus.X,z=pz[column]-focus.Z;
   float t=Math.Max(0,1-(x*x+z*z)/(radius*radius));
   return (int)Math.Floor(12*t*t);
  }
  int RefillSpace(int column,int extra){return Math.Max(0,Math.Min(Stride-1,ideal[column]+extra)-heights[column]);}
  public int RefillColumn(int column,int amount){return RefillMoundColumn(column,amount,0);}
  public int RefillMoundColumn(int column,int amount,int extra){
   if(column<0||column>=Columns||amount<=0)return 0;
   int n=(int)Math.Min(Math.Min(amount,Capacity-Count),RefillSpace(column,extra));
   SetHeight(column,heights[column]+n);Count+=n;return n;
  }
  // The large vacuum scans outwards in bounded slices. No whole-field search
  // and no hidden fruit can enter a candidate list, even at maximum growth.
  public int AppendExposedSlice(V3 center,float radius,int columnBudget,ref int cursor,List<int> result,float innerRadius){
   if(result==null||columnBudget<0||radius<=0||float.IsNaN(radius)||float.IsInfinity(radius))throw new ArgumentOutOfRangeException("radius");
   int row=(int)Math.Round((center.Z-CenterZ)/(Spacing*.8660254f))+Half,col=(int)Math.Round(center.X/Spacing)+Half;
   int span=(int)Math.Ceiling(radius/(Spacing*.8660254f))+2,side=2*span+1,total=side*side;
   cursor=Math.Max(0,cursor)%total;int visits=Math.Min(columnBudget,total);float square=radius*radius,inner=innerRadius*innerRadius;
   for(int visit=0;visit<visits;visit++){
    int index=cursor;cursor=(cursor+1)%total;int x=0,z=0;
    if(index>0){int ring=(int)Math.Ceiling((Math.Sqrt(index+1)-1)/2),edge=2*ring,offset=(2*ring+1)*(2*ring+1)-1-index;
     if(offset<edge){x=ring-offset;z=-ring;}else if(offset<2*edge){x=-ring;z=-ring+offset-edge;}else if(offset<3*edge){x=-ring+offset-2*edge;z=ring;}else{x=ring;z=ring-offset+3*edge;}}
    int gx=col+x,gz=row+z;if(gx<0||gx>=Side||gz<0||gz>=Side)continue;
    int c=grid[gz*Side+gx];if(c<0||heights[c]==0)continue;
    float dx=px[c]-center.X,dz=pz[c]-center.Z;if(dx*dx+dz*dz>(radius+Spacing*.15f)*(radius+Spacing*.15f))continue;
    int from=Math.Max(ExposedStart(c),(int)Math.Floor((center.Y-radius-Ground)/Rise-.5f));
    int to=Math.Min(heights[c]-1,(int)Math.Ceiling((center.Y+radius-Ground)/Rise-.5f));
    for(int layer=Math.Max(0,from);layer<=to;layer++){int slot=Key(c,layer);V3 d=Position(slot)-center;float distance=d.X*d.X+d.Y*d.Y+d.Z*d.Z;if(distance<=square&&distance>inner)result.Add(slot);}
   }
   return visits;
  }
  public bool SlideOne(int source,int destination){
   if(source<0||destination<0||source>=Columns||destination>=Columns||source==destination||heights[source]<=heights[destination]+2)return false;
   if(heights[destination]>=Stride-1)return false;
   SetHeight(source,heights[source]-1);SetHeight(destination,heights[destination]+1);MakeAvailable(source);return true;
  }
  // A hidden interior slot is not an edible target. Only a top or a side
  // exposed by a shorter neighbouring column can enter the collection stream.
  public bool IsExposed(int slot){
   if(!Contains(slot))return false;
   int c=slot/Stride,l=slot%Stride;if(l==heights[c]-1)return true;
   int cell=cells[c],row=cell/Side,col=cell%Side;
   for(int z=-1;z<=1;z++)for(int x=-1;x<=1;x++)if(x!=0||z!=0){
    int r=row+z,k=col+x;if(r<0||r>=Side||k<0||k>=Side)return true;
    int other=grid[r*Side+k];if(other<0||heights[other]<=l)return true;
   }
   return false;
  }
  public IEnumerable<int> ExposedNear(V3 center,float radius){
   int row=(int)Math.Round((center.Z-CenterZ)/(Spacing*.8660254f))+Half,col=(int)Math.Round(center.X/Spacing)+Half;
   int spread=(int)Math.Ceiling(radius/(Spacing*.8660254f))+2;
   float sq=radius*radius;
   for(int z=Math.Max(0,row-spread);z<=Math.Min(Side-1,row+spread);z++)for(int x=Math.Max(0,col-spread);x<=Math.Min(Side-1,col+spread);x++){
    int c=grid[z*Side+x];if(c<0||heights[c]==0)continue;
    int from=Math.Max(ExposedStart(c),(int)Math.Floor((center.Y-radius-Ground)/Rise-.5f));
    int to=Math.Min(heights[c]-1,(int)Math.Ceiling((center.Y+radius-Ground)/Rise-.5f));
    for(int l=Math.Max(0,from);l<=to;l++){
     int slot=Key(c,l);
     V3 d=Position(slot)-center;if(d.X*d.X+d.Y*d.Y+d.Z*d.Z<=sq)yield return slot;
    }
   }
  }
  // Visit the closest cells first without sorting the entire five-million
  // fruit field for every action. Each column is returned once.
  public IEnumerable<int> ColumnsOutward(V3 center){
   int row=(int)Math.Round((center.Z-CenterZ)/(Spacing*.8660254f))+Half;
   int col=(int)Math.Round(center.X/Spacing)+Half;
   row=Math.Max(0,Math.Min(Side-1,row));col=Math.Max(0,Math.Min(Side-1,col));
   int max=Math.Max(Math.Max(row,Side-1-row),Math.Max(col,Side-1-col));
   for(int ring=0;ring<=max;ring++){
    for(int z=Math.Max(0,row-ring);z<=Math.Min(Side-1,row+ring);z++){
     int left=Math.Max(0,col-ring),right=Math.Min(Side-1,col+ring);
     if(z==row-ring||z==row+ring){for(int x=left;x<=right;x++){int c=grid[z*Side+x];if(c>=0)yield return c;}}
     else{if(col-ring>=0){int c=grid[z*Side+col-ring];if(c>=0)yield return c;}if(ring>0&&col+ring<Side){int c=grid[z*Side+col+ring];if(c>=0)yield return c;}}
    }
   }
  }
  public bool ClearSight(V3 eye,int slot){
   if(!IsExposed(slot))return false;V3 end=Position(slot),delta=end-eye;float distance=delta.Length;
   if(distance<.25f)return true;
   int steps=(int)Math.Ceiling(distance/(Spacing*2));
   for(int i=1;i<steps;i++){float along=(float)i/steps;if((1-along)*distance<.24f)break;V3 p=eye+delta*along;
    if(p.Y<SurfaceHeight(p.X,p.Z)-Rise*.5f)return false;
   }
   return true;
  }
  void MakeAvailable(int c){if(heights[c]<ideal[c]&&!availableFlag[c]){availableFlag[c]=true;available.Enqueue(c);}}
  public bool TakeOne(int slot){if(!Contains(slot))return false;int c=slot/Stride;SetHeight(c,heights[c]-1);Count--;MakeAvailable(c);return true;}
  public int RemoveTop(int column,int amount){if(column<0||column>=Columns)return 0;int n=Math.Min(Height(column),Math.Max(0,amount));SetHeight(column,heights[column]-n);Count-=n;MakeAvailable(column);return n;}
  public int AddOne(int column){
   if(column<0||column>=Columns||Count>=Capacity)return -1;
   if(heights[column]>=ideal[column]){while(available.Count>0&&heights[available.Peek()]>=ideal[available.Peek()])availableFlag[available.Dequeue()]=false;if(available.Count==0)return -1;column=available.Peek();}
   int slot=Key(column,heights[column]);SetHeight(column,heights[column]+1);Count++;return slot;
  }
  public int AddRainOne(int column){
   if(column<0||column>=Columns||Count>=Capacity||heights[column]>=Math.Min(Stride-1,ideal[column]+12))return -1;
   // A column cannot form a vertical fruit wall. Neighbouring support must
   // grow with it; excess accepted fruit stays in the queue until room exists.
   int lowest=heights[column];foreach(int neighbour in Neighbours(column))lowest=Math.Min(lowest,heights[neighbour]);
   if(heights[column]>lowest+1)return -1;
   int slot=Key(column,heights[column]);SetHeight(column,heights[column]+1);Count++;return slot;
  }
  public int RainColumnNear(V3 center,int sequence){
   double a=sequence*2.399963229728653;float r=28f*(float)Math.Sqrt((sequence%4093+.5)/4093.0);
   return ClosestColumn(center.X+(float)Math.Cos(a)*r,center.Z+(float)Math.Sin(a)*r);
  }
  public int RainColumn(int sequence){
   // Refill within the mound, evenly across a central disc, never enlarge the yard.
   double a=sequence*2.399963229728653;float r=3.5f*(float)Math.Sqrt((sequence%127+.5)/127.0);
   return ClosestColumn((float)Math.Cos(a)*r,CenterZ+(float)Math.Sin(a)*r);
  }
  public int ClosestColumn(float x,float z){
   int row=Math.Max(0,Math.Min(Side-1,(int)Math.Round((z-CenterZ)/(Spacing*.8660254f))+Half));
   int col=Math.Max(0,Math.Min(Side-1,(int)Math.Round(x/Spacing-(((row-Half)&1)*.5f))+Half));
   int c=grid[row*Side+col];if(c>=0)return c;
   float best=float.MaxValue;int chosen=0;for(int i=0;i<Columns;i++){float dx=x-px[i],dz=z-pz[i],d=dx*dx+dz*dz;if(d<best){best=d;chosen=i;}}return chosen;
  }
  public int Find(V3 center,float radius){
   if(Count==0||radius<=0)return -1;
   int row=(int)Math.Round((center.Z-CenterZ)/(Spacing*.8660254f))+Half;
   int col=(int)Math.Round(center.X/Spacing)+Half,spread=(int)Math.Ceiling(radius/(Spacing*.8660254f))+2;
   float best=radius*radius;int found=-1;
   for(int z=Math.Max(0,row-spread);z<=Math.Min(Side-1,row+spread);z++)for(int x=Math.Max(0,col-spread);x<=Math.Min(Side-1,col+spread);x++){
    int c=grid[z*Side+x];if(c<0||heights[c]==0)continue;
    int layer=Math.Max(0,Math.Min(heights[c]-1,(int)Math.Floor((center.Y-Ground)/Rise)));
    var d=Position(Key(c,layer))-center;float sq=d.X*d.X+d.Y*d.Y+d.Z*d.Z;
    if(sq<=best){best=sq;found=Key(c,layer);}
   }
   return found;
  }
  public IEnumerable<int> NearInterior(V3 center,float radius){
   int row=(int)Math.Round((center.Z-CenterZ)/(Spacing*.8660254f))+Half,col=(int)Math.Round(center.X/Spacing)+Half;
   int spread=(int)Math.Ceiling(radius/(Spacing*.8660254f))+2;
   for(int z=Math.Max(0,row-spread);z<=Math.Min(Side-1,row+spread);z++)for(int x=Math.Max(0,col-spread);x<=Math.Min(Side-1,col+spread);x++){
    int c=grid[z*Side+x];if(c<0||heights[c]==0)continue;
    int from=Math.Max(0,(int)((center.Y-radius-Ground)/Rise-.5f)),to=Math.Min(SurfaceStart(c)-1,(int)((center.Y+radius-Ground)/Rise+.5f));
    for(int l=from;l<=to;l++){int slot=Key(c,l);var d=Position(slot)-center;if(d.X*d.X+d.Y*d.Y+d.Z*d.Z<=radius*radius)yield return slot;}
   }
  }
  public IEnumerable<int> NearView(V3 center,float radius){
   int row=(int)Math.Round((center.Z-CenterZ)/(Spacing*.8660254f))+Half,col=(int)Math.Round(center.X/Spacing)+Half,spread=(int)Math.Ceiling(radius/(Spacing*.8660254f))+2;
   for(int z=Math.Max(0,row-spread);z<=Math.Min(Side-1,row+spread);z++)for(int x=Math.Max(0,col-spread);x<=Math.Min(Side-1,col+spread);x++){
    int c=grid[z*Side+x];if(c<0||heights[c]==0)continue;
    int target=(int)Math.Floor((center.Y-Ground)/Rise);
    int from=target<heights[c]-3?Math.Max(0,target-5):Math.Max(0,heights[c]-3),to=Math.Min(heights[c]-1,target+5);
    for(int l=from;l<=to;l++){int slot=Key(c,l);var d=Position(slot)-center;if(d.X*d.X+d.Z*d.Z<radius*radius)yield return slot;}
   }
  }
 }
}
