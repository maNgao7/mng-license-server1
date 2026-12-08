using System;
using System.Runtime.InteropServices;
using N=TikMnG.Carrot.NativeRuntime;
using A=TikMnG.Carrot.NativeRuntime.Arg;
using U=TikMnG.Carrot.NativeUi;
namespace TikMnG.Carrot {
 public static class NativeReactions {
  const string Game="CarrotPlanet.dll",Characters="CarrotPlanet.Characters";
  // KeyOrder starts Neutral, Happy, Angry. Both native FaceRig entry points
  // take a bitset and select the first set bit from 1 through 8.
  const int AngryMask=1<<1,HappyMask=1<<6,FullBody=0,Roster=8,ReactionSlot=31,Resolution=384;
  static IntPtr image,stage,localExpression;
  static UIntPtr stageHandle;
  static DateTime until;
  static int mask,localMask,errors;
  static bool active,pending;
  static float lastWidth,lastHeight;
  public static string Current {get;private set;}

  public static int Kind(string message){
   if(message==null)return 0;
   if(message.EndsWith(" HAVUÇ EKTİ",StringComparison.Ordinal)||message.Contains(" HAVUÇ EKİLİYOR"))return 1;
   if(message.EndsWith(" HAVUÇ SİLDİ",StringComparison.Ordinal)||message.Contains(" HAVUÇ SİLİNİYOR"))return 2;
   return 0;
  }
  public static void Build(IntPtr root){
   if(image!=IntPtr.Zero)return;
   image=N.New(N.Class("UnityEngine.UIElementsModule.dll","UnityEngine.UIElements","Image"));
   N.Call(root,"Add",A.Ref(image));
   N.Call(image,"set_scaleMode",A.I(2)); // ScaleToFit keeps the body and ears in frame.
   N.Call(image,"set_pickingMode",A.I(1));
   U.Display(image,false);
  }
  public static void Reattach(IntPtr root){if(image!=IntPtr.Zero)N.Call(root,"Add",A.Ref(image));}
  public static void Show(string message,DateTime expires){
   int kind=Kind(message);
   if(kind==0)return;
   mask=kind==1?AngryMask:HappyMask;
   Current=kind==1?"KIZGIN":"MUTLU";
   until=expires;
   pending=true;
  }
  static IntPtr LoadLook(){
   IntPtr output=Marshal.AllocHGlobal(IntPtr.Size);
   Marshal.WriteIntPtr(output,IntPtr.Zero);
   try{
    var type=N.Class(Game,Characters,"LocalCharacterAppearance");
    return N.Bool(N.Static(type,"TryLoad",A.Ref(output)))?Marshal.ReadIntPtr(output):IntPtr.Zero;
   }finally{Marshal.FreeHGlobal(output);}
  }
  static bool Alive(IntPtr obj){
   return obj!=IntPtr.Zero&&N.Bool(N.Static(N.Class("UnityEngine.CoreModule.dll","UnityEngine","Object"),"op_Implicit",A.Ref(obj)));
  }
  static void Ensure(IntPtr look){
   if(Alive(stage))return;
   N.Call(image,"set_image",A.Ref(IntPtr.Zero));
   if(stageHandle!=UIntPtr.Zero){N.Release(stageHandle);stageHandle=UIntPtr.Zero;}
   stage=IntPtr.Zero;
   var prefab=N.Static(N.Class(Game,Characters,"CharacterBodies"),"Prefab",A.Ref(look));
   var type=N.Class(Game,Characters,"CharacterPreviewStage");
   stage=N.Static(type,"Create",A.Ref(prefab),A.I(Resolution),A.I(Resolution),A.I(FullBody),A.I(Roster),A.I(ReactionSlot));
   if(stage==IntPtr.Zero)throw new InvalidOperationException("Native character stage was unavailable.");
   stageHandle=N.Keep(stage);
   if(stageHandle==UIntPtr.Zero){
    N.Call(stage,"Dispose");
    stage=IntPtr.Zero;
    throw new InvalidOperationException("Native character stage could not be retained.");
   }
  }
  static IntPtr GetLocal(){
   return N.Static(N.Class(Game,Characters,"PlayerExpressions"),"get_Local");
  }
  static IntPtr GetFace(IntPtr player){
   var rig=N.RefField(player,"_rig");
   return Alive(rig)?N.Call(rig,"get_Face"):IntPtr.Zero;
  }
  static void ApplyLocal(){
   var player=GetLocal();
   if(!Alive(player)||!Alive(GetFace(player)))return;
   // Pinned Show calls FaceRig.SetExpression and leaves the native mask,
   // input latch, and networked expression untouched.
   N.Call(player,"Show",A.I(mask));
   localExpression=player;
   localMask=mask;
  }
  static void RestoreLocal(){
   var player=localExpression;
   localExpression=IntPtr.Zero;
   if(player==IntPtr.Zero||GetLocal()!=player||!Alive(player))return;
   var face=GetFace(player);
   if(Alive(face)&&N.Int(N.Call(face,"get_Mask"))==localMask)
    N.Call(player,"Show",A.I(N.Int(N.Call(player,"get_Mask"))));
  }
  internal static float[] Layout(float width,float height){
   const float bottom=36,centerHudHalf=195,hudGap=14;
   float right=Math.Min(220,width*.17f);
   float edge=width/2-centerHudHalf-right-hudGap;
   float size=Math.Min(258,Math.Min(height*.36f,edge));
   // Narrow windows still have space above the centered tool and toast rows.
   float inset=bottom;
   if(size<132){
    inset=214;
    size=Math.Min(176,Math.Min(width*.36f,height-inset-152));
   }
   return new[]{width-right-size,height-inset-size,Math.Max(0,size)};
  }
  static void Report(Exception e){if(errors++<4)N.Log("Action expression: "+e);}
  static void Hide(){
   if(!active&&localExpression==IntPtr.Zero)return;
   active=false;
   U.Display(image,false);
   try{if(Alive(stage))N.Call(N.Call(stage,"get_gameObject"),"SetActive",A.B(false));}
   catch(Exception e){Report(e);}
   try{RestoreLocal();}
   catch(Exception e){Report(e);}
  }
  public static void Tick(bool visible,float width,float height){
   if(image==IntPtr.Zero)return;
   if(DateTime.UtcNow>=until){pending=false;Hide();return;}
   if(!visible){Hide();return;}
   try{
    var layout=Layout(width,height);
    if(layout[2]<48){Hide();return;}
    if(!active||pending){
     var look=LoadLook();
     UIntPtr lookHandle=look==IntPtr.Zero?UIntPtr.Zero:N.Keep(look);
     try{
      active=true;
      Ensure(look);
      N.Call(N.Call(stage,"get_gameObject"),"SetActive",A.B(true));
      N.Call(image,"set_image",A.Ref(N.Call(stage,"get_Texture")));
      if(look!=IntPtr.Zero)N.Static(N.Class(Game,"CarrotPlanet.UI","PreviewStages"),"Apply",A.Ref(stage),A.Ref(look),A.B(false));
     }finally{if(lookHandle!=UIntPtr.Zero)N.Release(lookHandle);}
     N.Call(stage,"SetYaw",A.F(12));
     N.Call(stage,"SetExpressionMask",A.I(mask));
     if(pending){
      pending=false;
      try{ApplyLocal();}
      catch(Exception e){Report(e);}
     }
     U.Display(image,true);
     lastWidth=0;
    }
    if(lastWidth!=width||lastHeight!=height){
     U.Rect(image,layout[0],layout[1],layout[2],layout[2]);
     lastWidth=width;lastHeight=height;
    }
   }catch(Exception e){until=DateTime.MinValue;pending=false;Hide();Report(e);}
  }
 }
}
