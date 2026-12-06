using System;
using System.Reflection;
using System.Runtime.InteropServices;
using TikMnG.Carrot;

class HarvestAimTests {
 static int checks;
 static bool throwBlast,nested;
 static float queryRadius,viewRadius,previewRadius,previewLength;
 static byte previewReady;
 static readonly Type Aim=typeof(NativeHarvestAim);
 static void Check(bool ok,string message){checks++;if(!ok)throw new Exception(message);}
 static void Set(string name,object value){Aim.GetField(name,BindingFlags.Static|BindingFlags.NonPublic).SetValue(null,value);}
 static void Bind(string field,string method){var f=Aim.GetField(field,BindingFlags.Static|BindingFlags.NonPublic);f.SetValue(null,Delegate.CreateDelegate(f.FieldType,typeof(HarvestAimTests).GetMethod(method,BindingFlags.Static|BindingFlags.NonPublic)));}
 static void Run(string name,params object[] args){Aim.GetMethod(name,BindingFlags.Static|BindingFlags.NonPublic).Invoke(null,args);}
 static void Query(IntPtr self,IntPtr point,float radius,IntPtr list,byte grown,byte blocked,byte frozen,IntPtr method){
  queryRadius=radius;Check(grown==1&&blocked==0&&frozen==0,"Query flags retain the native crop semantics");
 }
 static byte sowableSeen;
 static void QuerySowable(IntPtr self,IntPtr point,float radius,IntPtr list,byte grown,byte blocked,byte frozen,byte sowable,IntPtr method){sowableSeen=sowable;Query(self,point,radius,list,grown,blocked,frozen,method);}
 static void View(IntPtr self,IntPtr point,float radius,byte style,IntPtr method){viewRadius=radius;Check(style==1,"Strike effect keeps its native style");}
 static void Zone(IntPtr self,IntPtr center,IntPtr direction,float length,float radius,byte ready,IntPtr method){previewRadius=radius;previewReady=ready;previewLength=length;}
 static void Blast(IntPtr self,IntPtr point,IntPtr owner,IntPtr method){
  if(throwBlast)throw new Exception("Native blast error");
  if(nested){nested=false;Run("StrikeBlast",self,point,new IntPtr(99),method);nested=true;}
  Run("Query",IntPtr.Zero,point,3.2f,IntPtr.Zero,(byte)1,(byte)0,(byte)0,IntPtr.Zero);
  Run("BlastView",IntPtr.Zero,point,3.2f,(byte)1,IntPtr.Zero);
 }
 static void Main(){
  Set("localPlayer",new IntPtr(7));Set("localZone",new IntPtr(8));
  Bind("oldQuery","Query");Bind("oldBlastView","View");Bind("oldBlast","Blast");Bind("oldZone","Zone");
  Bind("oldQuerySowable","QuerySowable");
  Run("QuerySowable",IntPtr.Zero,IntPtr.Zero,2f,IntPtr.Zero,(byte)1,(byte)0,(byte)0,(byte)1,IntPtr.Zero);
  Check(queryRadius==2&&sowableSeen==1,"Current Steam query preserves its extra sowable filter");
  Set("ownBlast",true);Run("QuerySowable",IntPtr.Zero,IntPtr.Zero,2f,IntPtr.Zero,(byte)1,(byte)0,(byte)0,(byte)0,IntPtr.Zero);Set("ownBlast",false);
  Check(queryRadius==6.4f&&sowableSeen==0,"Current Steam strike uses the matching expanded radius and native filter");
  Run("Query",IntPtr.Zero,IntPtr.Zero,2f,IntPtr.Zero,(byte)1,(byte)0,(byte)0,IntPtr.Zero);
  Check(queryRadius==2,"Normal hand, robot and planting queries stay at their own radius");
  Run("StrikeBlast",IntPtr.Zero,IntPtr.Zero,new IntPtr(7),IntPtr.Zero);
  Check(queryRadius==6.4f&&viewRadius==6.4f,"Local strike harvest and effect use the doubled radius");
  Check(NativeHarvestAim.ExpandedBlasts==1,"Actual expanded impacts are observed once");
  Run("StrikeBlast",IntPtr.Zero,IntPtr.Zero,new IntPtr(99),IntPtr.Zero);
  Check(queryRadius==3.2f&&viewRadius==3.2f,"Other owners use their original native radii");
  nested=true;Run("StrikeBlast",IntPtr.Zero,IntPtr.Zero,new IntPtr(7),IntPtr.Zero);nested=false;
  Check(queryRadius==6.4f,"Nested unrelated impact restores the outer strike scope");
  throwBlast=true;try{Run("StrikeBlast",IntPtr.Zero,IntPtr.Zero,new IntPtr(7),IntPtr.Zero);}catch(TargetInvocationException){}throwBlast=false;
  Run("Query",IntPtr.Zero,IntPtr.Zero,8f,IntPtr.Zero,(byte)1,(byte)0,(byte)0,IntPtr.Zero);
  Check(queryRadius==8,"A failed native strike cannot leak its radius into the next query");
  WorldSetup.Ready=false;
  Run("StrikeBlast",IntPtr.Zero,IntPtr.Zero,new IntPtr(7),IntPtr.Zero);
  Check(queryRadius==3.2f,"World changes leave normal crop queries intact");
  WorldSetup.Ready=true;
  Run("Zone",new IntPtr(8),IntPtr.Zero,IntPtr.Zero,56f,3.2f,(byte)0,IntPtr.Zero);
  Check(previewRadius==6.4f&&previewLength==56f&&previewReady==1,"Cooling and ready strike show the same expanded preview");
  Check(NativeRuntime.ReadyBlue&&NativeRuntime.CoolingBlue,"Both native indicator states use blue");
  Run("Zone",new IntPtr(9),IntPtr.Zero,IntPtr.Zero,12f,5f,(byte)0,IntPtr.Zero);
  Check(previewRadius==5f&&previewLength==12f&&previewReady==0,"Other native previews retain their dimensions");
  NativeToolProgression.Strike=8.32f;
  Run("StrikeBlast",IntPtr.Zero,IntPtr.Zero,new IntPtr(7),IntPtr.Zero);
  Check(queryRadius==8.32f&&viewRadius==8.32f,"Tiered strike query and native blast effect share one radius");
  Run("Zone",new IntPtr(8),IntPtr.Zero,IntPtr.Zero,56f,3.2f,(byte)0,IntPtr.Zero);
  Check(previewRadius==8.32f,"Tiered native strike preview matches the real query");
  Run("StrikeBlast",IntPtr.Zero,IntPtr.Zero,new IntPtr(99),IntPtr.Zero);
  Check(queryRadius==3.2f&&viewRadius==3.2f,"Tier upgrade never changes another owner's impact");
  Run("QuerySowable",IntPtr.Zero,IntPtr.Zero,1.6f,IntPtr.Zero,(byte)1,(byte)0,(byte)0,(byte)1,IntPtr.Zero);
  Check(queryRadius==1.6f&&sowableSeen==1,"Viewer paws and native filters remain unchanged after tier upgrade");
  NativeToolProgression.Strike=6.4f;
  float[] radii={1.6f,5f,8f,12f,6.4f};
  for(int i=0;i<radii.Length;i++)Check(HarvestArea.Radius(i)==radii[i],"Harvest ring follows selected tool "+i);
  Check(HarvestArea.Radius(9)==0,"Retired tool has no harvest ring");
  foreach(var origin in new[]{new[]{0f,140f,0f},new[]{140f,0f,0f},new[]{0f,0f,-140f}}) {
   float[] heading=origin[0]!=0?new[]{0f,2f,1f}:new[]{1f,2f,0f};
   if(origin[2]!=0)heading=new[]{1f,0f,2f};
   var p=new byte[12];var h=new byte[12];Buffer.BlockCopy(origin,0,p,0,12);Buffer.BlockCopy(heading,0,h,0,12);
   byte[] point=HarvestArea.FrontPoint(p,h);double distance=0,radial=0;
   for(int i=0;i<3;i++){double delta=BitConverter.ToSingle(point,i*4)-origin[i];distance+=delta*delta;radial+=delta*origin[i];}
   Check(Math.Abs(Math.Sqrt(distance)-2.4)<.001,"Marker stays at a fixed distance in front on every hemisphere");
   Check(Math.Abs(radial)<.001,"Looking up or down does not lift the marker off its surface plane");
  }
  Console.WriteLine("HARVEST_AIM checks="+checks+" failures=0");
 }
}

namespace Doorstop {public static class Entrypoint {public static bool SaveIsolationReady=true;public static void Hook(IntPtr a,Delegate b,out IntPtr c){c=IntPtr.Zero;}}}
namespace TikMnG.Carrot {
 public static class NativeToolProgression {public static float Strike=6.4f;public static float RadiusForTool(int tool){return tool==4?Strike:HarvestArea.Radius(tool);}}
 public static class WorldSetup {public static bool Ready=true;}
 public static class NativeHandHarvest {public const float Radius=1.6f;public static void AimFront(IntPtr p,IntPtr t,IntPtr f){}}
 public static class NativeRuntime {
  public static bool ReadyBlue,CoolingBlue;
  public class Arg {
   public static Arg Ref(IntPtr v){return new Arg();} public static Arg Bytes(byte[] v){return new Arg();}
   public static Arg F(float v){return new Arg();}public static Arg B(bool v){return new Arg();}public static Arg String(string v){return new Arg();}public static Arg I(int v){return new Arg();}
  }
  public static IntPtr Class(string a,string b,string c){return IntPtr.Zero;}public static IntPtr MethodPointer(IntPtr a,string b,int c){return IntPtr.Zero;}
  public static IntPtr Call(IntPtr a,string b,params Arg[] c){return IntPtr.Zero;}public static IntPtr Static(IntPtr a,string b,params Arg[] c){return IntPtr.Zero;}
  public static IntPtr Invoke(IntPtr a,IntPtr b,params Arg[] c){return IntPtr.Zero;}public static IntPtr RefField(IntPtr a,string b){return IntPtr.Zero;}
  public static bool Bool(IntPtr v){return true;}public static int Int(IntPtr v){return 0;}public static int Byte(IntPtr v){return 0;}
  public static byte[] CopyUnboxed(IntPtr a,int b){return new byte[b];}public static IntPtr GetModuleHandle(string v){return IntPtr.Zero;}
  public static void Log(string v){throw new Exception(v);}
  public static void SetField(IntPtr obj,string name,byte[] v){bool blue=BitConverter.ToSingle(v,0)<.2f&&BitConverter.ToSingle(v,8)==1f;if(name=="Ready")ReadyBlue=blue;if(name=="Cooling")CoolingBlue=blue;}
 }
}
