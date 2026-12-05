using System;
using System.Collections.Generic;
using System.Reflection;
using System.Runtime.InteropServices;
using TikMnG.Carrot;

// Offline seam test: compile with REAL NativeMovement.cs + CameraZoomRules.cs.
// Fake IL2CPP transport/originals below exercise its installed callbacks and
// Tick input path. This does not validate live Dobby/IL2CPP ABI or launch a game.
// Pass absolute source paths to Framework csc; write the executable under QA.
internal static class NativeMovementRegression {
 internal static readonly Dictionary<string,Delegate> Hooks=new Dictionary<string,Delegate>();
 internal static readonly List<Delegate> Roots=new List<Delegate>();
 internal static readonly IntPtr Player=(IntPtr)100,Camera=(IntPtr)101,Motor=(IntPtr)102,Remote=(IntPtr)103;
 internal static float SeenSpeed,SeenJump,SeenIndoor;
 internal static int FixedCalls,CameraCalls;
 internal static bool ThrowFixed,NestedRemote,NativeModifier;
 internal static int DriveCalls;
 internal static float DriveTarget,DrivePitch;
 static int checks;
 static void Check(bool value,string message){checks++;if(!value)throw new Exception(message);}
 static void Near(float actual,float expected,string message){Check(Math.Abs(actual-expected)<.0001f,message+": "+actual+" != "+expected);}
 internal static float NativeSpeed(IntPtr method){return 10f;}
 internal static float NativeJump(IntPtr method){return 8f;}
 internal static float NativeIndoor(IntPtr method){return 5f;}
 internal static float Stat(string name){return (float)Hooks["Stats."+name].DynamicInvoke(IntPtr.Zero);}
 static void Fixed(IntPtr motor){Hooks["PlayerMotor.FixedUpdate"].DynamicInvoke(motor,IntPtr.Zero);}
 internal static void NativeFixed(IntPtr self,IntPtr method){
  FixedCalls++;
  bool crouch=NativeRuntime.Flag(self,"<Crouching>k__BackingField");
  bool sprint=NativeRuntime.Flag(self,"_sprint")&&!crouch;
  // Frozen native consumer multiplies Stats.MoveSpeed by 1.35 for sprint.
  SeenSpeed=Stat("get_MoveSpeed")*(crouch?.5f:sprint?1.35f:1f);
  SeenJump=Stat("get_Jump");SeenIndoor=Stat("get_IndoorJump");
  if(NestedRemote&&self==Motor){NestedRemote=false;Fixed(Remote);Near(Stat("get_MoveSpeed"),15.5f,"local scope restored after nested remote step");}
  if(ThrowFixed)throw new InvalidOperationException("native seam failure");
 }
 internal static void NativeCamera(IntPtr self,IntPtr method){
  CameraCalls++;
  Check(!NativeRuntime.Enabled("View"),"F4 action disabled before native camera consumer");
 }
 static byte Drive(IntPtr target){return (byte)Hooks["PlayerCamera.Drive"].DynamicInvoke(target,(IntPtr)777,.016f,IntPtr.Zero);}
 internal static byte NativeDrive(IntPtr self,IntPtr transform,float dt,IntPtr method){
  DriveCalls++;
  Check(transform==(IntPtr)777&&Math.Abs(dt-.016f)<.00001f&&method==IntPtr.Zero,"Drive arguments preserved");
  // Frozen demo 3.2.2 RVAs 0x3620c6..0x3621ac: native modifier
  // Scroll changes _distance and clamps 2.2..10, only for nonzero input.
  if(NativeModifier&&NativeRuntime.Enabled("Scroll")&&Math.Abs(NativeRuntime.WheelY)>.01f)
   NativeRuntime.Distance=Math.Max(2.2f,Math.Min(10f,NativeRuntime.Distance-Math.Sign(NativeRuntime.WheelY)*.6f));
  DriveTarget=NativeRuntime.Distance;DrivePitch=NativeRuntime.Pitch;
  return 1;
 }
 static void Tick(IntPtr player){NativeRuntime.Frame++;NativeMovement.Tick(player);if(player!=IntPtr.Zero)Drive(NativeRuntime.NextCamera);}
 static void Tick(){Tick(Player);}
 static void PressQ(){NativeRuntime.Down=NativeRuntime.Pulse=true;Tick();}
 static void ReleaseQ(){NativeRuntime.Down=NativeRuntime.Pulse=false;Tick();}
 static void Motion(){
  int count=FixedCalls;Fixed(Motor);Check(FixedCalls==count+1,"native physics called once");
  Near(SeenSpeed,10f,"walk unchanged");Near(SeenJump,9.28f,"local native jump +16 percent");Near(SeenIndoor,5.8f,"indoor impulse retains native baseline");
  NativeRuntime.SetFlag(Motor,"_sprint",true);Fixed(Motor);Near(SeenSpeed,20.925f,"55 percent above original 13.5 sprint");
  Fixed(Motor);Near(SeenSpeed,20.925f,"sprint does not compound");
  NativeRuntime.SetFlag(Motor,"<Crouching>k__BackingField",true);Fixed(Motor);Near(SeenSpeed,5f,"crouch cancels sprint boost");
  NativeRuntime.SetFlag(Motor,"<Crouching>k__BackingField",false);
  NativeRuntime.SetFlag(Remote,"_sprint",true);Fixed(Remote);Near(SeenSpeed,13.5f,"remote native sprint unchanged");Near(SeenJump,8f,"remote jump unchanged");Near(SeenIndoor,5f,"remote indoor jump unchanged");
  Near(Stat("get_MoveSpeed"),10f,"stats outside native motor unchanged");Near(Stat("get_Jump"),8f,"jump outside native motor unchanged");
  NestedRemote=true;Fixed(Motor);Near(Stat("get_MoveSpeed"),10f,"scope cleared after nested native steps");
  ThrowFixed=true;bool threw=false;try{Fixed(Motor);}catch(TargetInvocationException){threw=true;}finally{ThrowFixed=false;}
  Check(threw,"native failure is not swallowed");Near(Stat("get_MoveSpeed"),10f,"sprint scope restored after exception");Near(Stat("get_Jump"),8f,"jump scope restored after exception");
 }
 static void InputAndCamera(){
  Check(!NativeRuntime.First,"default third person");Check(!NativeRuntime.BodyHidden,"third person body visible");
  Near(NativeRuntime.Fov,100f,"native maximum FOV");int writes=NativeRuntime.FovWrites;Tick();Check(NativeRuntime.FovWrites==writes,"FOV does not write settings every frame");
  PressQ();Check(NativeRuntime.First&&NativeRuntime.BodyHidden,"Q enters FPS with native body hiding");
  int changes=NativeRuntime.CameraChanges;NativeMovement.Tick(Player);Check(NativeRuntime.CameraChanges==changes,"duplicate Tick in a frame cannot toggle twice");
  Tick();Check(NativeRuntime.First,"held Q does not repeat");ReleaseQ();PressQ();Check(!NativeRuntime.First&&!NativeRuntime.BodyHidden,"second Q returns TPS");ReleaseQ();
  NativeUi.Open=true;PressQ();Check(!NativeRuntime.First,"Q typed in own panel is blocked");NativeUi.Open=false;Tick();Check(!NativeRuntime.First,"held typing Q not replayed after panel closes");ReleaseQ();
  NativeRuntime.Modal=true;PressQ();Check(!NativeRuntime.First,"native E upgrade/text modal blocks Q");NativeRuntime.Modal=false;Tick();Check(!NativeRuntime.First,"held Q not replayed after native modal closes");ReleaseQ();
  NativeRuntime.Gameplay=false;PressQ();Check(!NativeRuntime.First,"native gameplay lock blocks Q");NativeRuntime.Gameplay=true;ReleaseQ();
  foreach(string flag in new[]{"_forcedThird","_downView","_leavingDown"}){
   NativeRuntime.SetFlag(Camera,flag,true);PressQ();Check(!NativeRuntime.First,"preserve native camera state "+flag);NativeRuntime.SetFlag(Camera,flag,false);ReleaseQ();
  }
  foreach(string action in new[]{"View","PlantMode","Capsule"})NativeRuntime.Actions[action]=true;
  Hooks["PlayerCamera.Update"].DynamicInvoke(Camera,IntPtr.Zero);Check(CameraCalls==1,"original native camera update runs");
  Check(!NativeRuntime.Enabled("PlantMode")&&!NativeRuntime.Enabled("Capsule"),"Q plant and C capsule disabled after map re-enable");
  Check(NativeRuntime.Enabled("Sprint")&&NativeRuntime.Enabled("Jump")&&NativeRuntime.Enabled("Crouch")&&NativeRuntime.Enabled("Interact"),"other native actions untouched");
  NativeRuntime.Fov=65;PressQ();Near(NativeRuntime.Fov,100,"FOV max in FPS after settings reload");ReleaseQ();NativeRuntime.Fov=50;PressQ();Near(NativeRuntime.Fov,100,"FOV max in TPS");ReleaseQ();
  NativeRuntime.NextCamera=(IntPtr)201;NativeRuntime.First=true;Tick();Check(!NativeRuntime.First,"replacement camera starts TPS");
  Tick(IntPtr.Zero);Fixed(Motor);Near(SeenSpeed,13.5f,"leaving clears local sprint scope");Near(SeenJump,8f,"leaving clears jump scope");
  NativeRuntime.NextCamera=Camera;Tick();
  // Zero player must clear immediately even if a second caller shares a frame.
  NativeMovement.Tick(IntPtr.Zero);Fixed(Motor);Near(SeenSpeed,13.5f,"same-frame zero player clears local motor");
 }
 static void QFrame(string name,bool down,bool pulse,bool panel,bool modal,bool toggle){
  NativeRuntime.Down=down;NativeRuntime.Pulse=pulse;NativeUi.Open=panel;NativeRuntime.Modal=modal;
  int before=NativeRuntime.CameraChanges;Tick();
  Check(NativeRuntime.CameraChanges==before+(toggle?1:0),name);
 }
 static void PulseEdges(){
  ReleaseQ(); // Rebind after the preceding same-frame zero-player test.
  QFrame("short tap with pulse but no held sample",false,true,false,false,true);
  QFrame("stale pulse without held state cannot repeat",false,true,false,false,false);
  QFrame("stale pulse remains consumed on later frames",false,true,false,false,false);
  QFrame("pulse settles",false,false,false,false,false);
  QFrame("down edge works without pulse",true,false,false,false,true);
  QFrame("held down without pulse cannot repeat",true,false,false,false,false);
  QFrame("late pulse cannot duplicate earlier down edge",true,true,false,false,false);
  QFrame("release with lingering pulse cannot repeat",false,true,false,false,false);
  QFrame("lingering release pulse remains consumed",false,true,false,false,false);
  QFrame("fresh down edge works despite stale pulse",true,true,false,false,true);
  QFrame("held down and pulse cannot repeat",true,true,false,false,false);
  QFrame("release settles both edges",false,false,false,false,false);
  QFrame("short typing tap blocked in own panel",false,true,true,false,false);
  QFrame("closing own panel does not replay stale tap",false,true,false,false,false);
  QFrame("own panel pulse settles",false,false,false,false,false);
  QFrame("short typing tap blocked in E modal",false,true,false,true,false);
  QFrame("closing E modal does not replay stale tap",false,true,false,false,false);
  QFrame("native modal pulse settles",false,false,false,false,false);
  QFrame("new short tap after modal is accepted",false,true,false,false,true);
  ReleaseQ();
 }
 static void StrikeCamera(){
  NativeRuntime.First=false;NativeRuntime.Tool=0;Tick();
  NativeRuntime.Distance=6.4f;NativeRuntime.CurrentDistance=2f;
  int writes=NativeRuntime.FovWrites;
  NativeRuntime.Tool=4;Tick();Near(NativeRuntime.Distance,10f,"Strike uses native maximum TPS distance");
  Near(NativeRuntime.CurrentDistance,2f,"native obstruction distance untouched");
  NativeRuntime.WheelY=-120;Tick();Near(NativeRuntime.Distance,11.2f,"wheel can extend Strike zoom");
  NativeRuntime.WheelY=0;Tick();Near(NativeRuntime.Distance,11.2f,"Strike does not overwrite wheel zoom every frame");
  Tick();NativeRuntime.Tool=9;Tick();Near(NativeRuntime.Distance,6.4f,"other tool restores exact previous zoom without compounding");
  foreach(int other in new[]{0,1,2,3,9,255}){
   NativeRuntime.Tool=4;Tick();NativeRuntime.Tool=other;Tick();Near(NativeRuntime.Distance,6.4f,"restored when selecting tool "+other);
  }
  NativeRuntime.First=true;NativeRuntime.Tool=4;Tick();
  Check(NativeRuntime.First,"Strike does not force FPS to TPS");Near(NativeRuntime.Distance,6.4f,"FPS keeps its prior zoom target");
  PressQ();Near(NativeRuntime.Distance,10f,"Q to TPS applies Strike zoom immediately");ReleaseQ();
  PressQ();Near(NativeRuntime.Distance,6.4f,"Q to FPS restores prior target immediately");ReleaseQ();
  NativeRuntime.First=false;Tick();NativeRuntime.ToolsAvailable=false;Tick();Near(NativeRuntime.Distance,6.4f,"missing tools restores prior zoom");NativeRuntime.ToolsAvailable=true;
  Check(NativeRuntime.FovWrites==writes,"Strike zoom never changes FOV setting");Near(NativeRuntime.Fov,100f,"Strike keeps FOV 100");
  NativeRuntime.Tool=0;Tick();
 }
 static void WheelInput(){
  NativeRuntime.First=false;NativeRuntime.Distance=6f;NativeRuntime.Pitch=15f;
  NativeRuntime.CurrentDistance=2f;NativeRuntime.WheelX=500f;
  int fovWrites=NativeRuntime.FovWrites;
  // Read the Y component of the real Mouse scroll Vector2; both backend units.
  float[,] cases={{120,4.8f,13.32f},{-120,6f,15f},{1,4.8f,13.32f},{-1,6f,15f},{0,6f,15f},{.001f,6f,15f}};
  for(int i=0;i<cases.GetLength(0);i++){
   NativeRuntime.WheelY=cases[i,0];int reads=NativeRuntime.WheelReads;Tick();
   Check(NativeRuntime.WheelReads==reads+1,"raw mouse scroll sampled once "+i);
   Near(NativeRuntime.Distance,cases[i,1],"wheel distance "+i);Near(NativeRuntime.Pitch,cases[i,2],"wheel pitch "+i);
   reads=NativeRuntime.WheelReads;NativeMovement.Tick(Player);Check(NativeRuntime.WheelReads==reads,"same-frame scroll not replayed "+i);
  }
  Check(!NativeRuntime.Enabled("Scroll"),"TPS raw wheel owns Scroll instead of native tool cycling");
  string[] guards={"panel","modal","gameplay","FPS","forced","down","leaving","no mouse"};
  for(int i=0;i<guards.Length;i++){
   NativeUi.Open=i==0;NativeRuntime.Modal=i==1;NativeRuntime.Gameplay=i!=2;NativeRuntime.First=i==3;
   NativeRuntime.SetFlag(Camera,"_forcedThird",i==4);NativeRuntime.SetFlag(Camera,"_downView",i==5);NativeRuntime.SetFlag(Camera,"_leavingDown",i==6);
   NativeRuntime.MouseAvailable=i!=7;NativeRuntime.WheelY=120;
   int reads=NativeRuntime.WheelReads,writes=NativeRuntime.ZoomWrites;Tick();
   Check(NativeRuntime.WheelReads==reads&&NativeRuntime.ZoomWrites==writes,"wheel guard "+guards[i]);
   if(i==3)Check(NativeRuntime.Enabled("Scroll"),"FPS retains native Scroll action");
  }
  NativeUi.Open=NativeRuntime.Modal=NativeRuntime.First=false;NativeRuntime.Gameplay=NativeRuntime.MouseAvailable=true;
  foreach(string flag in new[]{"_forcedThird","_downView","_leavingDown"})NativeRuntime.SetFlag(Camera,flag,false);
  NativeRuntime.WheelX=NativeRuntime.WheelY=0;Tick();
  Check(!NativeRuntime.Enabled("Scroll"),"returning to TPS takes back Scroll");
  Near(NativeRuntime.CurrentDistance,2f,"wheel leaves native obstruction/smoothing untouched");
  Check(NativeRuntime.FovWrites==fovWrites,"wheel leaves FOV setting untouched");
 }
 static void CameraConsumerOrdering(){
  NativeRuntime.First=false;NativeRuntime.Tool=0;NativeRuntime.WheelY=0;Tick();
  NativeRuntime.Distance=20f;NativeRuntime.Pitch=15f;NativeRuntime.WheelY=-120;
  NativeRuntime.Frame++;NativeMovement.Tick(Player);
  Near(NativeRuntime.Distance,20f,"UI Tick does not apply wheel ahead of native consumer");
  NativeRuntime.Actions["Scroll"]=true;NativeModifier=true;
  int reads=NativeRuntime.WheelReads,calls=DriveCalls;
  Check(Drive(Camera)==1,"original Drive return preserved");
  Check(DriveCalls==calls+1,"native Drive runs exactly once");
  Check(NativeRuntime.WheelReads==reads+1,"raw device sampled even when native action ownership changes");
  Near(DriveTarget,21.2f,"native consumer sees this frame's target above native 10m limit");
  Near(DrivePitch,16.68f,"native consumer sees this frame's pitch");
  NativeRuntime.Actions["Scroll"]=true;Drive(Camera);
  Near(DriveTarget,21.2f,"second Drive cannot replay wheel or native modifier clamp");
  Check(NativeRuntime.WheelReads==reads+1,"second Drive in frame does not sample raw delta again");
  NativeModifier=false;NativeRuntime.WheelY=0;
  // Drive may run before UiRoot.Tick; use the current local binding and frame.
  NativeRuntime.Frame++;NativeRuntime.WheelY=120;Drive(Camera);
  Near(DriveTarget,20f,"Drive before UI Tick still applies wheel immediately");
  NativeMovement.Tick(Player);Drive(Camera);Near(DriveTarget,20f,"later UI Tick cannot replay earlier Drive input");
  NativeRuntime.Frame++;reads=NativeRuntime.WheelReads;Drive(Remote);
  Check(NativeRuntime.WheelReads==reads,"remote camera does not consume local wheel");
  NativeRuntime.WheelY=0;
  Check(NativeMovement.QaCameraState().Contains("target=20"),"QA snapshot reads actual target");
  Check(NativeMovement.QaCameraState().Contains("current=2"),"QA snapshot reads native obstruction distance");
  NativeRuntime.Distance=19f;Check(NativeMovement.QaCameraState().Contains("target=19"),"QA snapshot reflects external native change, no fake zoom count");
 }
 public static int Main(){
  try{
   NativeMovement.Install();NativeMovement.Install();Check(Hooks.Count==6,"Install is idempotent");
   Tick();Motion();InputAndCamera();PulseEdges();StrikeCamera();WheelInput();CameraConsumerOrdering();Console.WriteLine("NativeMovement: {0} checks passed (offline transport; native runtime/game unverified).",checks);return 0;
  }catch(Exception e){Console.Error.WriteLine(e);return 1;}
 }
}

namespace Doorstop {
 public static class Entrypoint {
  public static void Hook(IntPtr target,Delegate replacement,out IntPtr original){
   string name=NativeRuntime.Targets[target];
   NativeMovementRegression.Hooks.Add(name,replacement);
   string source=name=="Stats.get_MoveSpeed"?"NativeSpeed":name=="Stats.get_Jump"?"NativeJump":name=="Stats.get_IndoorJump"?"NativeIndoor":name=="PlayerMotor.FixedUpdate"?"NativeFixed":name=="PlayerCamera.Drive"?"NativeDrive":"NativeCamera";
   var fn=Delegate.CreateDelegate(replacement.GetType(),typeof(NativeMovementRegression).GetMethod(source,BindingFlags.Static|BindingFlags.NonPublic));
   NativeMovementRegression.Roots.Add(fn);original=Marshal.GetFunctionPointerForDelegate(fn);
  }
 }
}

namespace TikMnG.Carrot {
 public static class NativeFart {public static void Tick(IntPtr player){}public static void Physics(IntPtr motor){}}
 public static class NativeUi {public static bool Open;public static bool PanelOpen(){return Open;}}
 public static class NativeRuntime {
  public sealed class Arg {public object Value;public static Arg B(bool x){return new Arg{Value=x};}public static Arg F(float x){return new Arg{Value=x};}public static Arg Bytes(byte[] x){return new Arg{Value=x};}}
  static int id=1000;
  static readonly Dictionary<IntPtr,string> Types=new Dictionary<IntPtr,string>();
  static readonly Dictionary<IntPtr,object> Boxes=new Dictionary<IntPtr,object>();
  static readonly Dictionary<string,bool> Flags=new Dictionary<string,bool>();
  public static readonly Dictionary<IntPtr,string> Targets=new Dictionary<IntPtr,string>();
  public static readonly Dictionary<string,bool> Actions=new Dictionary<string,bool>{{"Scroll",true},{"View",true},{"PlantMode",true},{"Capsule",true},{"Sprint",true},{"Jump",true},{"Crouch",true},{"Interact",true}};
  static readonly Dictionary<IntPtr,string> ActionNames=new Dictionary<IntPtr,string>();
  public static int Frame,FovWrites,CameraChanges,WheelReads,ZoomWrites;
  public static int Tool;
  public static bool ToolsAvailable=true;
  public static float Distance=5f,CurrentDistance=5f,Pitch=15f,WheelX,WheelY;
  public static bool MouseAvailable=true;
  public static bool Down,Pulse,First=true,BodyHidden=true,Modal,Gameplay=true;
  public static float Fov=65;
  public static IntPtr NextCamera=NativeMovementRegression.Camera;
  public static bool Enabled(string action){return Actions[action];}
  public static bool Flag(IntPtr obj,string field){bool b;return Flags.TryGetValue(obj+"/"+field,out b)&&b;}
  public static void SetFlag(IntPtr obj,string field,bool value){Flags[obj+"/"+field]=value;}
  public static void Log(string text){}
  static IntPtr Box(object x){IntPtr p=(IntPtr)id++;Boxes.Add(p,x);return p;}
  public static bool Bool(IntPtr p){return (bool)Boxes[p];}
  public static int Int(IntPtr p){return (int)Boxes[p];}
  public static int Byte(IntPtr p){return (int)Boxes[p];}
  public static byte[] CopyUnboxed(IntPtr p,int size){
   var vector=Boxes[p] as float[];
   if(vector!=null){if(size!=8||vector.Length!=2)throw new Exception("scroll Vector2 size");var bytes=new byte[8];Buffer.BlockCopy(vector,0,bytes,0,8);return bytes;}
   if(size!=4)throw new Exception("scalar size");return BitConverter.GetBytes((float)Boxes[p]);
  }
  public static IntPtr Class(string assembly,string ns,string name){IntPtr p=(IntPtr)id++;Types[p]=name;return p;}
  public static IntPtr MethodPointer(IntPtr type,string name,int count){if(count!=(name=="Drive"?2:0))throw new Exception("signature arity");IntPtr p=(IntPtr)id++;Targets[p]=Types[type]+"."+name;return p;}
  public static IntPtr Static(IntPtr type,string name,params Arg[] args){
   switch(Types[type]+"."+name){
    case "Time.get_frameCount":return Box(Frame);
    case "Mouse.get_current":return MouseAvailable?(IntPtr)303:IntPtr.Zero;
    case "Keyboard.get_current":return (IntPtr)300;
    case "UiRoot.get_Instance":return (IntPtr)400;
    case "GameSettings.get_Fov":return Box(Fov);
    case "GameSettings.set_Fov":Fov=(float)args[0].Value;FovWrites++;return IntPtr.Zero;
    case "InputGate.get_Gameplay":return Box(Gameplay);
   }
   throw new Exception("Unexpected static "+Types[type]+"."+name);
  }
  public static IntPtr StaticRef(IntPtr type,string field){IntPtr p=(IntPtr)id++;ActionNames[p]=field;return p;}
  public static IntPtr RefField(IntPtr obj,string field){if(field=="_motor")return NativeMovementRegression.Motor;throw new Exception(field);}
  public static byte[] ReadField(IntPtr obj,string field,int size){if(field=="_distance")return BitConverter.GetBytes(Distance);if(field=="_currentDistance")return BitConverter.GetBytes(CurrentDistance);if(field=="_pitch")return BitConverter.GetBytes(Pitch);return new byte[]{Flag(obj,field)?(byte)1:(byte)0};}
  public static void SetField(IntPtr obj,string field,byte[] bytes){if(field=="_distance"){Distance=BitConverter.ToSingle(bytes,0);ZoomWrites++;return;}if(field=="_pitch"){Pitch=BitConverter.ToSingle(bytes,0);ZoomWrites++;return;}if(field=="_currentDistance"){CurrentDistance=BitConverter.ToSingle(bytes,0);return;}SetFlag(obj,field,bytes[0]!=0);}
  public static IntPtr Call(IntPtr obj,string name,params Arg[] args){
   switch(name){
    case "get_scroll":if(obj!=(IntPtr)303)throw new Exception("Mouse receiver");return (IntPtr)304;
    case "ReadValue":if(obj!=(IntPtr)304)throw new Exception("scroll receiver");WheelReads++;return Box(new[]{WheelX,WheelY});
    case "get_enabled":return Box(Actions[ActionNames[obj]]);
    case "Enable":Actions[ActionNames[obj]]=true;return IntPtr.Zero;
    case "Disable":Actions[ActionNames[obj]]=false;return IntPtr.Zero;
    case "get_qKey":return (IntPtr)301;
    case "get_isPressed":return Box(Down);
    case "get_wasPressedThisFrame":return Box(Pulse);
    case "get_Camera":return NextCamera;
    case "get_Tools":return ToolsAvailable?(IntPtr)302:IntPtr.Zero;
    case "get_Tool":return Box(Tool);
    case "set_FirstPerson":First=(bool)args[0].Value;CameraChanges++;return IntPtr.Zero;
    case "get_FirstPerson":return Box(First&&!Flag(obj,"_forcedThird")&&!Flag(obj,"_downView")&&!Flag(obj,"_leavingDown"));
    case "SetBodyHidden":BodyHidden=(bool)args[0].Value;return IntPtr.Zero;
    case "TopModalOpen":return Box(Modal);
   }
   throw new Exception("Unexpected call "+name);
  }
 }
}
