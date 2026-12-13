using System;
using System.Collections.Generic;
using N=TikMnG.Carrot.NativeRuntime;
using A=TikMnG.Carrot.NativeRuntime.Arg;
namespace TikMnG.Carrot {
 public static class NativeFart {
  static IntPtr player,motor,body;
  static readonly DoubleSpaceTap tap=new DoubleSpaceTap();
  static readonly FartFlight flight=new FartFlight();
  static readonly Queue<double> puffs=new Queue<double>();
  static bool flying,rising,big,holding;static float originRadius;
  static double started,fallUntil,dashUntil,nextPuff;static float[] dashDirection,restoreDirection,lastDashPosition;
  static int errors;
  public static bool Active{get{return flying||dashUntil>Now();}}
  // Retained QA API: powered ascent OR powered hold; false during native fall.
  public static bool Rising{get{return rising;}}
  public static bool SoundPlaying{get{return NativeFartAudio.Playing;}}
  public static float Height{get;private set;}
  public static float PeakHeight{get;private set;}
  public static long LaunchCount{get;private set;}
  public static long DashCount{get;private set;}
  public static float DashMeters{get;private set;}
  public static int ActiveClouds{get{return puffs.Count;}}
  public static string Error{get;private set;}
  static IntPtr Cl(string name){return N.Class("CarrotPlanet.dll","CarrotPlanet",name);}
  static float Now(){return BitConverter.ToSingle(N.CopyUnboxed(N.Static(N.Class("UnityEngine.CoreModule.dll","UnityEngine","Time"),"get_time"),4),0);}
  static byte[] Bytes(params float[] values){var b=new byte[values.Length*4];Buffer.BlockCopy(values,0,b,0,b.Length);return b;}
  static float[] Vec(IntPtr value){var b=N.CopyUnboxed(value,12);return new[]{BitConverter.ToSingle(b,0),BitConverter.ToSingle(b,4),BitConverter.ToSingle(b,8)};}
  static float[] Position(){return Vec(N.Call(body,"get_position"));}
  static float[] Velocity(){return Vec(N.Call(body,"get_linearVelocity"));}
  static void Velocity(float[] value){N.Call(body,"set_linearVelocity",A.Bytes(Bytes(value)));}
  static float FixedStep(){return BitConverter.ToSingle(N.CopyUnboxed(N.Static(N.Class("UnityEngine.CoreModule.dll","UnityEngine","Time"),"get_fixedDeltaTime"),4),0);}
  static bool EffectsAllowed(){return player!=IntPtr.Zero&&NativePrison.Seconds<=0&&WorldSetup.Ready&&!GameCheckpoint.PendingClose;}
  static bool InputAllowed(){
   if(!EffectsAllowed()||NativeUi.PanelOpen())return false;
   var ui=N.Static(N.Class("CarrotPlanet.dll","CarrotPlanet.UI","UiRoot"),"get_Instance");
   return ui!=IntPtr.Zero&&!N.Bool(N.Call(ui,"TopModalOpen"))&&N.Bool(N.Static(Cl("InputGate"),"get_Gameplay"));
  }
  static void Bind(IntPtr local){
   if(local==IntPtr.Zero){Reset();return;}
   if(player!=local){Reset();player=local;}
   var camera=N.Call(local,"get_Camera");motor=N.RefField(camera,"_motor");body=N.Call(N.RefField(local,"_body"),"get_Body");
  }
  static float[] Forward(){return FartRules.Forward(ReadVec(motor,"_wishDir"),Vec(N.Call(N.Call(player,"get_Camera"),"get_Heading")),FartRules.Unit(Position()));}
  static float[] ReadVec(IntPtr obj,string name){var b=N.ReadField(obj,name,12);return new[]{BitConverter.ToSingle(b,0),BitConverter.ToSingle(b,4),BitConverter.ToSingle(b,8)};}
  static void Report(Exception e){Error=e.Message;if(errors++<6)N.Log("Fart action: "+e);}
  static void AdvanceFlight(double now){flight.Advance(now);rising=flying&&flight.Active;big=flight.Big;}
  static void EndFlight(){flying=rising=holding=big=false;flight.Clear();NativeFartAudio.Loop(false);}
  public static bool TryLaunch(IntPtr local,bool large){return TryLaunch(local,large,1);}
  public static bool TryLaunch(IntPtr local,bool large,int count){
   if(count<1||count>FartRules.MaxCount)throw new ArgumentOutOfRangeException("count");
   Bind(local);if(motor==IntPtr.Zero||body==IntPtr.Zero||!EffectsAllowed())return false;
   NativeFartAudio.Ensure();NativeFartAudio.Volume();
   double now=Now();AdvanceFlight(now);
   var position=Position();var up=FartRules.Unit(position);var velocity=Velocity();float dt=FixedStep();
   if(flying&&now-started>.3&&N.ReadField(motor,"<Grounded>k__BackingField",1)[0]!=0)EndFlight();
   if(!flying){
    // Only the first gift launches. Extensions retain this origin and never
    // RocketJump again, including gifts received during the native fall.
    Velocity(FartRules.Tangent(velocity,up));
    N.Call(motor,"RocketJump",A.Bytes(Bytes(FartRules.Scale(up,FartRules.LaunchSpeed(large,dt)))));
    flight.Clear();started=now;originRadius=FartRules.Length(position);Height=PeakHeight=0;flying=true;holding=false;
   }else{
    Height=FartRules.Length(position)-originRadius;
    if(!rising||large&&flight.TargetHeight<FartRules.BigHeight){
     float target=Math.Max(flight.TargetHeight,large?FartRules.BigHeight:FartRules.SmallHeight);
     Velocity(FartRules.Add(FartRules.Tangent(velocity,up),FartRules.Scale(up,FartRules.SupportSpeed(Height,target,dt))));
     holding=Height>=target;
    }
   }
   flight.Add(now,large,count,dt);AdvanceFlight(now);fallUntil=now+flight.Remaining+12;
   // QA counts accepted commands, including extensions, not individual gifts.
   LaunchCount++;Error="";NativeFartAudio.Loop(true);Emit(big?9:5);nextPuff=now+.075;return true;
  }
  static void Dash(){
   if(!InputAllowed())return;
   NativeFartAudio.Ensure();NativeFartAudio.Volume();
   var position=Position();var up=FartRules.Unit(position);var velocity=Velocity();
   dashDirection=Forward();restoreDirection=FartRules.Tangent(velocity,up);
   lastDashPosition=position;DashMeters=0;
   N.SetField(motor,"_jumpQueued",new byte[]{0});
   // Finite forward glide; never suspend radial gravity or freeze at an apex.
   Velocity(FartRules.Add(FartRules.Scale(dashDirection,FartRules.DashDistance/FartRules.DashDuration),FartRules.Scale(up,Math.Max(4,FartRules.Dot(velocity,up)))));
   N.SetField(motor,"_launchedUntil",BitConverter.GetBytes(Now()+FartRules.DashDuration));
   dashUntil=Now()+FartRules.DashDuration;DashCount++;if(!rising)NativeFartAudio.Once();Emit(5);nextPuff=Now()+.09;
  }
  public static void QaDoubleSpace(IntPtr local){
   if(Environment.GetEnvironmentVariable("CARROT_QA")!="1")throw new InvalidOperationException("Double-Space QA disabled.");
   Bind(local);double now=Now();bool allowed=InputAllowed();
   tap.Sample(now,false,false,allowed);tap.Sample(now,true,true,allowed);tap.Sample(now+.06,false,false,allowed);
   if(tap.Sample(now+.16,true,true,allowed))Dash();tap.Sample(now+.18,false,false,allowed);
  }
  static void Emit(int count){
   try{
    double now=Now();while(puffs.Count>0&&puffs.Peek()<=now)puffs.Dequeue();
    count=Math.Min(count,48-puffs.Count);if(count<1)return;
    var position=Position();var up=FartRules.Unit(position);var rear=FartRules.Rear(position,Forward());
    var tint=new byte[20];tint[0]=1;Buffer.BlockCopy(Bytes(.57f,.91f,.39f,.55f),0,tint,4,16);
    N.Static(Cl("Fx"),"PuffRing",A.Bytes(Bytes(rear)),A.Bytes(Bytes(up)),A.F(.22f),A.I(count),A.F(.25f),A.F(big&&flying?.65f:.38f),A.Bytes(tint));
    for(int i=0;i<count;i++)puffs.Enqueue(now+1.2);
   }catch(Exception e){Report(e);}
  }
  public static void Physics(IntPtr self){
   if(self==IntPtr.Zero||self!=motor||!flying&&dashUntil<=0)return;
   try{
    if(!EffectsAllowed()){Reset();return;}
    double now=Now();var position=Position();var up=FartRules.Unit(position);var velocity=Velocity();float vertical=FartRules.Dot(velocity,up);
    if(dashUntil>0){
     if(lastDashPosition!=null){DashMeters+=FartRules.Length(FartRules.Tangent(FartRules.Add(position,FartRules.Scale(lastDashPosition,-1)),up));lastDashPosition=position;}
     if(now<dashUntil){
      var forward=FartRules.Forward(dashDirection,dashDirection,up);
      Velocity(FartRules.Add(FartRules.Scale(forward,FartRules.DashDistance/FartRules.DashDuration),FartRules.Scale(up,vertical)));
     }else{
      Velocity(FartRules.Add(FartRules.Tangent(restoreDirection,up),FartRules.Scale(up,vertical)));dashUntil=0;
     }
    }
    if(!flying)return;
    Height=FartRules.Length(position)-originRadius;PeakHeight=Math.Max(PeakHeight,Height);
    AdvanceFlight(now);
    if(now-started>.3&&(N.ReadField(motor,"<Grounded>k__BackingField",1)[0]!=0||now>fallUntil)){
     EndFlight();return;
    }
    if(rising){
     if(vertical<=0||Height>=flight.TargetHeight)holding=true;
     if(holding){var current=Velocity();Velocity(FartRules.Add(FartRules.Tangent(current,up),FartRules.Scale(up,FartRules.SupportSpeed(Height,flight.TargetHeight,FixedStep()))));}
    }else NativeFartAudio.Loop(false);
   }catch(Exception e){Report(e);Reset();}
  }
  public static void Tick(IntPtr local){
   try{
    Bind(local);double now=Now();
    if(!EffectsAllowed()){Reset();return;}
    AdvanceFlight(now);if(flying&&now>fallUntil)EndFlight();bool allowed=InputAllowed();
    var keyboard=N.Static(N.Class("Unity.InputSystem.dll","UnityEngine.InputSystem","Keyboard"),"get_current");
    bool down=false,pulse=false;if(keyboard!=IntPtr.Zero){var key=N.Call(keyboard,"get_spaceKey");down=N.Bool(N.Call(key,"get_isPressed"));pulse=N.Bool(N.Call(key,"get_wasPressedThisFrame"));}
    if(tap.Sample(now,down,pulse,allowed))Dash();
    while(puffs.Count>0&&puffs.Peek()<=now)puffs.Dequeue();
    if(player==IntPtr.Zero)return;
    // The same absolute energy clock bounds Update-only/disabled-motor cases.
    // UI gates typing/dash, not an already accepted flight's sound or clouds.
    NativeFartAudio.Volume();NativeFartAudio.Loop(rising);
    if((rising||dashUntil>now)&&now>=nextPuff){Emit(big&&rising?3:2);nextPuff=now+(big&&rising?.075:.09);}
   }catch(Exception e){Report(e);try{NativeFartAudio.Stop();}catch{}}
  }
  public static void Reset(){
   flying=rising=holding=big=false;flight.Clear();dashUntil=fallUntil=0;puffs.Clear();tap.Reset();player=motor=body=IntPtr.Zero;
   try{NativeFartAudio.Stop();}catch(Exception e){Report(e);}
  }
 }
}
