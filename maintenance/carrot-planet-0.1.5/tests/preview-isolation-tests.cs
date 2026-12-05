using System;
using System.Collections.Generic;
using TikMnG.Carrot;
namespace TikMnG.Carrot {
 public static class NativeRuntime {
  public sealed class Node {
   public bool Alive=true,Active=true;public int Layer=29,Mask=1<<29;
   public Dictionary<string,IntPtr> Fields=new Dictionary<string,IntPtr>();
   public List<IntPtr> Children=new List<IntPtr>();
  }
  public static readonly Dictionary<IntPtr,Node> Nodes=new Dictionary<IntPtr,Node>();
  static int next=1;
  public static IntPtr Make(){var p=(IntPtr)next++;Nodes[p]=new Node();return p;}
  public sealed class Arg {public object Value;public static Arg Ref(IntPtr p){return new Arg{Value=p};}public static Arg I(int n){return new Arg{Value=n};}public static Arg B(bool b){return new Arg{Value=b};}}
  static object value;
  static IntPtr Result(object v){value=v;return (IntPtr)(-1);}
  public static bool Bool(IntPtr p){return (bool)value;}
  public static int Int(IntPtr p){return (int)value;}
  public static IntPtr Class(string a,string n,string t){return (IntPtr)(-2);}
  public static IntPtr RefField(IntPtr p,string f){return Nodes[p].Fields.ContainsKey(f)?Nodes[p].Fields[f]:IntPtr.Zero;}
  public static IntPtr Static(IntPtr t,string method,params Arg[] args){
   if(method=="op_Implicit")return Result(Nodes.ContainsKey((IntPtr)args[0].Value)&&Nodes[(IntPtr)args[0].Value].Alive);
   if(method=="SetLayer"){Layer((IntPtr)args[0].Value,(int)args[1].Value);return IntPtr.Zero;}
   throw new Exception(method);
  }
  static void Layer(IntPtr p,int layer){Nodes[p].Layer=layer;foreach(var child in Nodes[p].Children)Layer(child,layer);}
  public static IntPtr Call(IntPtr p,string method,params Arg[] args){
   switch(method){
    case "get_gameObject":return p;
    case "get_activeSelf":return Result(Nodes[p].Active);
    case "SetActive":Nodes[p].Active=(bool)args[0].Value;return IntPtr.Zero;
    case "get_Camera":return RefField(p,"camera");
    case "get_cullingMask":return Result(Nodes[p].Mask);
    case "set_cullingMask":Nodes[p].Mask=(int)args[0].Value;return IntPtr.Zero;
   }throw new Exception(method);
  }
 }
}
class PreviewIsolationTests {
 static int checks;
 static void Check(bool condition,string name){if(!condition)throw new Exception(name);checks++;}
 static IntPtr MakeScreen(){var s=NativeRuntime.Make();var stage=NativeRuntime.Make();NativeRuntime.Nodes[s].Fields["_stage"]=stage;foreach(var field in new[]{"camera","_model","_pedestal"})NativeRuntime.Nodes[stage].Fields[field]=NativeRuntime.Make();return s;}
 static NativeRuntime.Node Stage(IntPtr s){return NativeRuntime.Nodes[NativeRuntime.RefField(s,"_stage")];}
 static IntPtr Field(IntPtr s,string f){return Stage(s).Fields[f];}
 static bool Seen(IntPtr screen,IntPtr model){return (NativeRuntime.Nodes[Field(screen,"camera")].Mask&(1<<NativeRuntime.Nodes[model].Layer))!=0;}
 static void Main(){
  var title=MakeScreen();var edit=MakeScreen();
  for(int i=0;i<4;i++){
   NativePreviewIsolation.Tick(title,edit,true,false);
   Check(Stage(title).Active&&!Stage(edit).Active,"title is sole active preview");
   NativePreviewIsolation.Tick(title,edit,true,true);
   Check(!Stage(title).Active&&Stage(edit).Active,"editor is sole active preview");
   Check(Seen(edit,Field(edit,"_model"))&&!Seen(edit,Field(title,"_model")),"editor sees own model only");
   // The native editor replaces bodies and adds accessories while staying open.
   Stage(edit).Fields["_model"]=NativeRuntime.Make();
   var accessory=NativeRuntime.Make();NativeRuntime.Nodes[Field(edit,"_model")].Children.Add(accessory);
   NativePreviewIsolation.Tick(title,edit,true,true);
   Check(Seen(edit,accessory)&&!Seen(title,accessory),"replacement model and accessory stay isolated");
   // Even another active renderer at the same position cannot leak through.
   Stage(title).Active=true;
   Check(!Seen(edit,Field(title,"_model"))&&!Seen(title,Field(edit,"_model")),"both active cameras cannot see the other body");
   NativePreviewIsolation.Tick(title,edit,true,false);
   Check(Seen(title,Field(title,"_model"))&&!Stage(edit).Active,"title returns after editor closes");
  }
  NativePreviewIsolation.Tick(title,edit,false,false);
  Check(!Stage(title).Active&&!Stage(edit).Active,"gameplay leaves both previews inactive");
  NativePreviewIsolation.Tick(title,edit,false,true);
  Check(!Stage(title).Active&&Stage(edit).Active,"pause appearance uses only editor");
  NativeRuntime.Nodes[NativeRuntime.RefField(edit,"_stage")].Alive=false;
  NativePreviewIsolation.Tick(title,edit,false,false);
  NativePreviewIsolation.Tick(IntPtr.Zero,IntPtr.Zero,false,false);
  var before=NativeRuntime.Nodes.Count;
  Stage(edit).Fields["_model"]=IntPtr.Zero;Stage(edit).Fields["_pedestal"]=IntPtr.Zero;
  NativeRuntime.Nodes[NativeRuntime.RefField(edit,"_stage")].Alive=true;
  NativePreviewIsolation.Tick(title,edit,false,true);
  Check(NativeRuntime.Nodes.Count==before,"no character/stage allocation or replacement");
  Console.WriteLine("Preview isolation: "+checks+" checks passed.");
 }
}
