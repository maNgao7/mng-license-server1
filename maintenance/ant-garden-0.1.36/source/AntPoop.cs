using System;
using System.Runtime.InteropServices;
using N=TikMnG.Ant.NativeRuntime;
using A=TikMnG.Ant.NativeRuntime.Arg;
namespace TikMnG.Ant {
 public static class AntPoop {
  sealed class Beetle {
   public IntPtr Root,Transform;public readonly IntPtr[] Legs=new IntPtr[6];public V3 Side;
  }
  sealed class Pile {
   public IntPtr Root,Transform,Ball;public readonly Beetle[] Beetles=new Beetle[6];
   public V3 Position,Direction;public float Age,Size,EndGround;public int Count,LegFrame;public bool Active;
  }
  const float ArriveAt=1.5f,RollSeconds=2, SinkSeconds=.5f,Life=ArriveAt+RollSeconds+SinkSeconds;
  static readonly Pile[] pool=new Pile[24];static int cursor;
  static long seenDumpId;static bool anchored,emitted;static V3 anchor,direction;static float size;
  static bool Finite(float n){return !float.IsNaN(n)&&!float.IsInfinity(n);}
  // Snapshot per dump: one extra worker at every real 50,000 eaten, at most six.
  public static int CountForEating(long totalEaten){return 1+(int)Math.Min(5L,Math.Max(0L,totalEaten)/AntProgression.FatStepFruit);}
  static float Clamp01(float n){return Math.Max(0,Math.Min(1,n));}
  // Transform get/set_localEulerAngles are present in this game's v39 metadata.
  static void Euler(IntPtr t,V3 angles){N.Call(t,"set_localEulerAngles",A.Bytes(angles.Bytes()));}
  static IntPtr Part(IntPtr parent,V3 p,V3 scale,float r,float g,float b){
   var part=U.Primitive(0,p,scale,r,g,b);var t=U.Transform(part);
   N.Call(t,"SetParent",A.Ref(parent),A.B(false));return t;
  }
  static Pile CreatePile(){
   var pile=new Pile{Root=U.Create("Kahverengi kaka ve bok böceği")};pile.Transform=U.Transform(pile.Root);
   U.Active(pile.Root,false);
   var ball=U.Create("Yuvarlanan kaka");pile.Ball=U.Transform(ball);
   N.Call(pile.Ball,"SetParent",A.Ref(pile.Transform),A.B(false));
   // Centre the rolling pivot while preserving the original three-lump silhouette.
   U.Position(pile.Ball,new V3(0,.34f,0));
   for(int i=0;i<3;i++){
    float r=1-i*.26f;
    Part(pile.Ball,new V3(i==1?.06f:0,i*.34f-.34f,0),new V3(r,.58f,r*.85f),.25f+i*.022f,.11f+i*.01f,.037f);
   }
   for(int i=0;i<pile.Beetles.Length;i++)pile.Beetles[i]=CreateBeetle(pile.Transform,i==0?null:pile.Beetles[0]);
   return pile;
  }
  static Beetle CreateBeetle(IntPtr parent,Beetle source){
   // Clones share the prototype's meshes/materials; all six are created once.
   var beetle=new Beetle{Root=source==null?U.Create("Küçük bok böceği"):U.Clone(source.Root)};
   beetle.Transform=U.Transform(beetle.Root);N.Call(beetle.Transform,"SetParent",A.Ref(parent),A.B(false));U.Active(beetle.Root,false);
   if(source!=null){for(int i=0;i<6;i++)beetle.Legs[i]=N.Call(beetle.Transform,"GetChild",A.I(i+2));return beetle;}
   Part(beetle.Transform,new V3(0,.32f,-.12f),new V3(.8f,.52f,.95f),.105f,.12f,.065f);
   Part(beetle.Transform,new V3(0,.26f,.42f),new V3(.43f,.32f,.4f),.075f,.085f,.04f);
   for(int i=0;i<6;i++){
    int side=i<3?-1:1,row=i%3;
    beetle.Legs[i]=Part(beetle.Transform,new V3(side*.44f,.12f,(row-1)*.32f),new V3(.62f,.075f,.12f),.07f,.065f,.035f);
   }
   for(int side=-1;side<=1;side+=2){
    var antenna=Part(beetle.Transform,new V3(side*.18f,.37f,.68f),new V3(.06f,.07f,.4f),.13f,.12f,.055f);
    Euler(antenna,new V3(-20,side*25,0));
   }
   return beetle;
  }
  // Called on the first Tick after BeginDump, even if Advance returns zero.
  // Capture once: neither walking nor jumping drags this dump into a trail.
  static void Anchor(IntPtr ant){
   var t=U.Transform(ant);var p=U.Position(t);var scale=U.Scale(t);
   float body=Math.Max(Math.Abs(scale.X),Math.Max(Math.Abs(scale.Y),Math.Abs(scale.Z)));
   if(!Finite(body))body=1;body=Math.Max(.01f,Math.Min(AntProgression.MaxBodyScale,body));
   var boxed=N.Call(t,"get_forward");var forward=(V3)Marshal.PtrToStructure(N.Unbox(boxed),typeof(V3));forward.Y=0;
   float length=forward.Length;forward=Finite(length)&&length>.001f?forward*(1/length):new V3(0,0,1);
   size=Math.Max(.08f,body*.15f);anchor=p-forward*(body*.3f);direction=forward*-1;
   anchor.Y=U.Ground(anchor.X,anchor.Z,p.Y)+size*.3f;anchored=true;
  }
  static void Emit(){
   var pile=pool[cursor];
   if(pile==null||!N.Bool(N.Static(U.Core("Object"),"op_Implicit",A.Ref(pile.Root)))){
    pile=CreatePile();
    pool[cursor]=pile;
   }
   cursor=(cursor+1)%pool.Length;pile.Position=anchor;pile.Direction=direction;pile.Size=size;pile.Age=0;pile.Active=true;
   var end=anchor+direction*(size*2.4f);pile.EndGround=U.Ground(end.X,end.Z,anchor.Y)+size*.3f;
   Euler(pile.Transform,new V3(0,(float)(Math.Atan2(direction.X,direction.Z)*180/Math.PI),0));
   pile.Count=CountForEating(AntDigestion.TotalEaten);pile.LegFrame=-1;var right=new V3(direction.Z,0,-direction.X);
   for(int i=0;i<pile.Beetles.Length;i++){
    var beetle=pile.Beetles[i];U.Active(beetle.Root,i<pile.Count);if(i>=pile.Count)continue;
    float degrees=pile.Count==1?0:(i/(float)(pile.Count-1)*2-1)*Math.Min(95,35+pile.Count*10),angle=degrees*(float)Math.PI/180;
    beetle.Side=right*(float)Math.Sin(angle)-direction*(float)Math.Cos(angle);
    Euler(beetle.Transform,new V3(0,-degrees,0));U.Scale(beetle.Transform,new V3(.72f,.72f,.72f));
   }
   Pose(pile);U.Active(pile.Root,true);emitted=true;
  }
  static void Pose(Pile pile){
   float age=pile.Age,roll=Clamp01((age-ArriveAt)/RollSeconds),sink=Clamp01((age-ArriveAt-RollSeconds)/SinkSeconds);
   // Keep the dump anchored during arrival; movement is purely cosmetic afterwards.
   var p=pile.Position+pile.Direction*(pile.Size*2.4f*roll);
   p.Y=pile.Position.Y+(pile.EndGround-pile.Position.Y)*roll-pile.Size*1.5f*sink;
   U.Position(pile.Transform,p);
   float f=pile.Size*Math.Min(1,.2f+age*8);U.Scale(pile.Transform,new V3(f,f,f));
   Euler(pile.Ball,new V3(roll*2.4f/.48f*(180f/(float)Math.PI),0,0));
   // Half a second to establish the pile, then a one-second approach from behind.
   float approach=Clamp01((age-.5f)/(ArriveAt-.5f)),gap=.95f+(1-approach)*2;
   bool walking=age>=.5f&&age<ArriveAt+RollSeconds;
   int legFrame=walking?(int)((age-.5f)*12)+1:0;bool poseLegs=legFrame!=pile.LegFrame;pile.LegFrame=legFrame;
   for(int j=0;j<pile.Count;j++){
    var beetle=pile.Beetles[j];var b=p+beetle.Side*(pile.Size*gap);b.Y=p.Y-pile.Size*.3f;
    U.Position(beetle.Transform,b);
    if(!poseLegs)continue;
    for(int i=0;i<6;i++){
     int side=i<3?-1:1,row=i%3;
     float step=walking?(float)Math.Sin((age-.5f)*22+j*.7f+(row+(side>0?1:0))*Math.PI)*18:0;
     Euler(beetle.Legs[i],new V3(0,(row-1)*side*25+step,side*15));
    }
   }
  }
  public static void Tick(IntPtr ant,float dt,long amount,bool finished){
   if(seenDumpId!=AntDigestion.DumpId){seenDumpId=AntDigestion.DumpId;anchored=emitted=false;}
   if(ant!=IntPtr.Zero&&!anchored&&(AntDigestion.IsEmptying||amount>0))Anchor(ant);
   if(amount>0&&anchored&&!emitted)Emit();
   if(!Finite(dt)||dt<0)dt=0;dt=Math.Min(.12f,dt);
   foreach(var pile in pool)if(pile!=null&&pile.Active){
    pile.Age+=dt;if(pile.Age>=Life){pile.Active=false;U.Active(pile.Root,false);continue;}Pose(pile);
   }
  }
  public static void Reset(){seenDumpId=AntDigestion.DumpId;anchored=emitted=false;cursor=0;foreach(var pile in pool)if(pile!=null){pile.Active=false;U.Active(pile.Root,false);}}
 }
}
