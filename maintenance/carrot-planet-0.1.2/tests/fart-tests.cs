using System;
using System.IO;
using TikMnG.Carrot;
class FartTests {
 static int checks;
 static void Check(bool v,string name){if(!v)throw new Exception(name);checks++;}
 static bool Near(float a,float b,float tolerance){return Math.Abs(a-b)<tolerance;}
 static void Throws(Action action){bool fail=false;try{action();}catch(InvalidDataException){fail=true;}Check(fail,"invalid WAV rejected");}
 static void FlightRules(){
  foreach(bool big in new[]{false,true}){
   double ascent=FartRules.AscentDuration(big,.02f);
   var flight=new FartFlight();flight.Add(0,big,3,.02f);
   Check(Math.Abs(flight.Remaining-3*ascent)<.00001,"multi-count is one ascent plus two ascents of hold");
   Check(flight.TargetHeight==(big?100:25),"amount changes duration, not initial height");
   flight.Advance(ascent);Check(flight.Active&&Math.Abs(flight.Remaining-2*ascent)<.00001,"no landing gate between gift counts");
   flight.Add(ascent,big,2,.02f);Check(Math.Abs(flight.Remaining-4*ascent)<.00001,"airborne gift adds all counts immediately");
   flight.Advance(2*ascent);double left=flight.Remaining;
   flight.Advance(2*ascent);flight.Advance(ascent);
   Check(flight.Remaining==left,"Update/Physics at the same or earlier time cannot spend energy twice");
   flight.Advance(5*ascent+.001);Check(!flight.Active&&flight.Remaining==0,"stack expires finitely without more gifts");
   flight.Advance(1000);Check(!flight.Active,"expired energy cannot resume by itself");
   flight.Add(1000,big,1,.02f);Check(flight.Active,"gift during native fall can resume the existing flight");
   flight.Clear();Check(!flight.Active&&!flight.Big&&flight.TargetHeight==0,"detach clears all size energy and radial target");

   // Native semi-implicit gravity, with only the powered apex correction under
   // test. Exercise single and stacked trajectories at different fixed steps.
   foreach(int count in new[]{1,2,5})foreach(float step in new[]{.01f,.02f,.05f}){
    flight.Clear();flight.Add(0,big,count,step);
    float speed=FartRules.LaunchSpeed(big,step),height=0,peak=0;bool holding=false,sawHold=false,expired=false;
    double now=0,deadline=flight.Remaining;
    for(int i=0;i<20000;i++){
     now+=step;speed-=FartRules.Gravity*step;flight.Advance(now);
     if(flight.Active){
      Check(height>-.01f,"stack remains airborne until its duration is spent");
      if(speed<=0||height>=flight.TargetHeight)holding=true;
      if(holding){speed=FartRules.SupportSpeed(height,flight.TargetHeight,step);sawHold=true;}
     }else expired=true;
     height+=speed*step;peak=Math.Max(peak,height);
     if(height<-.1f)break;
    }
    Check(Near(peak,big?100:25,.04f),"stack retains the selected native target height");
    Check(expired&&height<0&&now<deadline+5,"hold releases to a finite native-gravity landing");
    Check(count==1||sawHold,"extra counts sustain the apex instead of landing and relaunching");
   }
  }
  var mixed=new FartFlight();double small=FartRules.AscentDuration(false,.02f),large=FartRules.AscentDuration(true,.02f);
  mixed.Add(0,false,2,.02f);mixed.Advance(.5);double saved=mixed.Remaining;
  mixed.Add(.5,true,2,.02f);Check(mixed.Big&&mixed.TargetHeight==100,"big gift upgrades an existing small flight");
  mixed.Add(.5,false,1,.02f);Check(mixed.Big,"small gift cannot downgrade active big effect");
  mixed.Advance(.5+2*large+.001);
  Check(mixed.Active&&!mixed.Big&&Math.Abs(mixed.Remaining-(saved+small-.001))<.00001,"small energy waits while big drains, then resumes");
  Check(mixed.TargetHeight==100,"small tail retains the original elevated apex without another origin");
  mixed.Advance(100);Check(!mixed.Active,"mixed-size queue also expires");
  mixed.Clear();mixed.Add(0,false,1000000,.02f);
  Check(Math.Abs(mixed.Remaining-1000000*small)<.001,"million count retains all units without per-count expansion");
  mixed.Add(0,true,1000000,.02f);Check(mixed.Big&&Math.Abs(mixed.Remaining-1000000*(small+large))<.001,"big retains prior small units and adds every new unit");
  mixed.Add(0,false,1000000,.02f);mixed.Advance(mixed.Remaining+.001);
  Check(!mixed.Active,"saturated overlapping gifts cannot make an infinite hold");
  foreach(int count in new[]{0,-1,1000001,int.MaxValue}){
   bool rejected=false;try{mixed.Add(200,true,count,.02f);}catch(ArgumentOutOfRangeException){rejected=true;}
   Check(rejected&&!mixed.Active,"invalid count cannot create flight energy");
  }
 }
#if NATIVE_FART_TESTS
 // Compile with NativeFart.cs and /define:NATIVE_FART_TESTS to exercise the real
 // entry points against a deterministic motor/audio double. Not Unity/LIVE QA.
 static void FreshNative(){NativeFart.Reset();NativeRuntime.Fresh();NativeFartAudio.Fresh();}
 static void NativeStep(int count){
  for(int i=0;i<count;i++){
   NativeRuntime.Time+=NativeRuntime.Step;
   var up=FartRules.Unit(NativeRuntime.Position);
   NativeRuntime.Velocity=FartRules.Add(NativeRuntime.Velocity,FartRules.Scale(up,-FartRules.Gravity*NativeRuntime.Step));
   NativeFart.Physics(NativeRuntime.Motor);
   NativeRuntime.Position=FartRules.Add(NativeRuntime.Position,FartRules.Scale(NativeRuntime.Velocity,NativeRuntime.Step));
   NativeRuntime.Grounded=FartRules.Length(NativeRuntime.Position)<=141;
   if(NativeRuntime.Grounded){NativeRuntime.Position=FartRules.Scale(FartRules.Unit(NativeRuntime.Position),141);NativeRuntime.Velocity=FartRules.Tangent(NativeRuntime.Velocity,FartRules.Unit(NativeRuntime.Position));}
   NativeFart.Tick(NativeRuntime.Player);
   Check(NativeFart.ActiveClouds<=48,"native cloud tracking remains bounded");
  }
 }
 static void NativeChecks(){
  FreshNative();long launches=NativeFart.LaunchCount;
  Check(NativeFart.TryLaunch(NativeRuntime.Player,true,3),"aggregated count enters the normal native flight API");
  NativeStep(250);
  Check(NativeFart.Rising&&NativeFart.SoundPlaying&&!NativeRuntime.Grounded&&NativeFart.Height>99.9f,"three-count flight holds its apex continuously");
  NativeRuntime.Panel=true;int starts=NativeFartAudio.Starts,stops=NativeFartAudio.Stops;
  NativeStep(10);NativeRuntime.Panel=false;
  Check(NativeFart.SoundPlaying&&NativeFartAudio.Starts==starts&&NativeFartAudio.Stops==stops,"panel does not interrupt an accepted flight's loop");
  Check(NativeFart.TryLaunch(NativeRuntime.Player,true,2),"new gift extends an already flying motor");
  Check(NativeRuntime.Rockets==1&&NativeFart.LaunchCount==launches+2&&NativeFartAudio.Starts==1,"extensions neither RocketJump nor restart the single loop");
  Check(NativeFart.Height>99.9f&&NativeFart.PeakHeight<100.1f,"extension preserves the initial radial origin and peak");
  NativeStep(450);
  Check(NativeFart.Rising&&NativeFart.SoundPlaying&&NativeFart.Height>99.9f,"stack crosses the old twelve-second watchdog without losing power");
  for(int i=0;i<1300&&NativeFart.Active;i++)NativeStep(1);
  NativeStep(100);
  Check(!NativeFart.Active&&!NativeFart.SoundPlaying&&NativeRuntime.Grounded&&NativeFart.ActiveClouds==0,"stack expires, falls, lands and drains effects");

  FreshNative();Check(NativeFart.TryLaunch(NativeRuntime.Player,false),"legacy overload still launches a single small gift");
  NativeStep(30);Check(NativeFart.TryLaunch(NativeRuntime.Player,true,2),"big upgrades the same small flight");
  NativeStep(10);Check(NativeFart.TryLaunch(NativeRuntime.Player,false,2),"small extends big without downgrading it");
  NativeStep(60);Check(NativeRuntime.PuffSize>.6f&&NativeRuntime.Rockets==1,"big clouds retain priority during overlap");
  NativeStep(260);Check(NativeRuntime.PuffSize<.4f&&NativeFart.Rising&&NativeFart.Height>99.9f,"small tail resumes clouds while holding the existing 100m apex");
  for(int i=0;i<1000&&NativeFart.Active;i++)NativeStep(1);
  Check(!NativeFart.Active&&NativeRuntime.Grounded,"mixed flight eventually lands once");

  FreshNative();NativeFart.TryLaunch(NativeRuntime.Player,false);NativeStep(100);
  Check(!NativeFart.Rising&&NativeFart.Active&&!NativeRuntime.Grounded,"single gift releases to native fall");
  Check(NativeFart.TryLaunch(NativeRuntime.Player,false,2)&&NativeRuntime.Velocity[1]>0,"gift during fall resumes power immediately");
  NativeStep(120);Check(NativeRuntime.Rockets==1&&NativeFart.PeakHeight<25.1f,"fall extension cannot create a new elevated radial origin");
  FreshNative();NativeFart.TryLaunch(NativeRuntime.Player,true,1000000);
  NativeRuntime.Time=(float)(FartRules.AscentDuration(true,.02f)*1000000+2);NativeFart.Tick(NativeRuntime.Player);
  Check(!NativeFart.Rising&&!NativeFart.SoundPlaying,"Update alone expires saturated sound without physics callbacks");
  NativeRuntime.Time+=15;NativeFart.Tick(NativeRuntime.Player);Check(!NativeFart.Active,"disabled motor also has a finite flight watchdog");
  FreshNative();
  foreach(int count in new[]{0,-1,1000001,int.MaxValue}){
   bool rejected=false;try{NativeFart.TryLaunch(NativeRuntime.Player,true,count);}catch(ArgumentOutOfRangeException){rejected=true;}
   Check(rejected&&NativeRuntime.Rockets==0&&!NativeFart.Active&&!NativeFart.SoundPlaying,"invalid native amount is rejected before launch/audio mutation");
  }

  string previous=Environment.GetEnvironmentVariable("CARROT_QA");
  try{
   Environment.SetEnvironmentVariable("CARROT_QA","1");FreshNative();long dashes=NativeFart.DashCount;
   NativeFart.QaDoubleSpace(NativeRuntime.Player);NativeStep(40);
   Check(NativeFart.DashCount==dashes+1&&!NativeFart.Active,"double-Space remains a finite standalone dash");
   Check(FartRules.Length(FartRules.Tangent(NativeRuntime.Velocity,FartRules.Unit(NativeRuntime.Position)))<.01f,"dash removes its own tangent boost");
   FreshNative();NativeFart.TryLaunch(NativeRuntime.Player,true,5);dashes=NativeFart.DashCount;
   NativeFart.QaDoubleSpace(NativeRuntime.Player);
   Check(NativeFart.DashCount==dashes+1&&NativeFartAudio.Shots==0&&NativeFart.SoundPlaying,"dash stays available during powered flight without layering the selected sound");
   NativePrison.Seconds=5;NativeFart.QaDoubleSpace(NativeRuntime.Player);
   Check(NativeFart.DashCount==dashes+1&&!NativeFart.TryLaunch(NativeRuntime.Player,true,2),"prison blocks dash and gift mutation");
   NativeFart.Tick(NativeRuntime.Player);Check(!NativeFart.Active&&!NativeFart.SoundPlaying,"prison cancels the active effect");
  }finally{Environment.SetEnvironmentVariable("CARROT_QA",previous);NativePrison.Seconds=0;NativeFart.Reset();}
  Console.WriteLine("NativeFart entry/motor-double regression passed (not a game launch).");
 }
#endif
 static void Main(string[] args){
  FlightRules();
#if NATIVE_FART_TESTS
  NativeChecks();
#endif
  foreach(bool big in new[]{false,true})foreach(float step in new[]{.01f,.02f,.033333f,.05f}){
   float velocity=FartRules.LaunchSpeed(big,step),height=0,peak=0;
   bool wasRising=true,ended=false;
   for(int i=0;i<1800;i++){
    velocity-=FartRules.Gravity*step;height+=velocity*step;peak=Math.Max(peak,height);
    bool rising=FartRules.Rising((i+1)*step,velocity,height,big);
    if(!rising)ended=true;
    Check(!ended||!rising,"sound cannot resume after apex");
    wasRising=rising;if(height<-.1f)break;
   }
   Check(Near(peak,big?100:25,.04f),"native gravity trajectory reaches selected height");
   Check(height<0&&ended&&!wasRising,"gravity lands rather than hovering or looping forever");
  }
  var tap=new DoubleSpaceTap();
  Check(!tap.Sample(0,true,true,true),"first Space remains a normal jump");
  for(int i=1;i<40;i++)Check(!tap.Sample(i*.004,true,true,true),"held Space cannot retrigger");
  tap.Sample(.17,false,false,true);Check(tap.Sample(.2,true,true,true),"second press triggers once");
  Check(!tap.Sample(.21,true,false,true),"lingering press is not another dash");
  tap.Sample(.25,false,false,true);Check(!tap.Sample(.3,true,true,true),"next pair arms");
  tap.Sample(.33,false,false,true);Check(tap.Sample(.4,true,true,true),"repeated pairs remain available");
  tap.Sample(.5,false,false,false);tap.Sample(.6,true,true,false);
  Check(!tap.Sample(.62,true,true,true),"blocked typing does not replay on menu close");
  tap.Sample(.7,false,false,true);Check(!tap.Sample(.8,true,true,true),"blocked press cannot be first tap");
  tap.Sample(.9,false,false,true);Check(!tap.Sample(1.3,true,true,true),"slow second press remains normal jump");
  var random=new Random(73471);
  for(int i=0;i<500;i++){
   var up=FartRules.Unit(new[]{(float)random.NextDouble()-.5f,(float)random.NextDouble()-.5f,(float)random.NextDouble()-.5f});
   var forward=FartRules.Forward(up,new[]{0f,0f,1f},up);
   Check(Math.Abs(FartRules.Dot(forward,up))<.0001f&&Near(FartRules.Length(forward),1,.0001f),"dash follows the local planetary tangent");
   var pos=FartRules.Scale(up,141f);var rear=FartRules.Rear(pos,forward);var delta=FartRules.Add(rear,FartRules.Scale(pos,-1));
   Check(FartRules.Dot(delta,forward)<-.4f&&FartRules.Dot(delta,up)>.5f,"cloud starts behind and above the player's feet");
  }
  Check(Near(FartRules.DashDistance/FartRules.DashDuration*FartRules.DashDuration,15,.0001f),"forward boost is finite 15m");
  var bytes=File.ReadAllBytes(args[0]);var samples=SelectedFartSound.Read(bytes);
  double energy=0;foreach(var sample in samples)energy+=sample*sample;
  Check(samples.Length==15600&&Math.Sqrt(energy/samples.Length)>.001,"approved fourth recording short clip is 0.65s audible PCM");
  Check(Math.Abs(samples[samples.Length-1])<.0001,"short clip ends without a cut-off click");
  var sustain=SelectedFartSound.Read(File.ReadAllBytes(args[1]));
  Check(sustain.Length/(float)SelectedFartSound.Rate>FartRules.LaunchSpeed(true,.02f)/FartRules.Gravity+.65f,"natural long clip exceeds the maximum ascent sound deadline without restarting");
  Check(sustain.Length/(float)SelectedFartSound.Rate<4.3f,"long clip is the remaining approved recording, not a stretched loop");
  bool same=true;for(int i=0;i<samples.Length-288;i++)if(samples[i]!=sustain[i])same=false;
  Check(same,"short and long sounds use exactly the same approved post-three-second recording");
  Throws(()=>SelectedFartSound.Read(new byte[10]));Throws(()=>SelectedFartSound.Read(new byte[512001]));
  var bad=(byte[])bytes.Clone();bad[0]=0;Throws(()=>SelectedFartSound.Read(bad));
  bad=(byte[])bytes.Clone();bad[22]=2;Throws(()=>SelectedFartSound.Read(bad));
  bad=(byte[])bytes.Clone();bad[24]=0;bad[25]=0;Throws(()=>SelectedFartSound.Read(bad));
  Array.Resize(ref bytes,bytes.Length-12);Throws(()=>SelectedFartSound.Read(bytes));
  Console.WriteLine("Fart rules/audio: "+checks+" checks passed.");
 }
}
#if NATIVE_FART_TESTS
namespace TikMnG.Carrot {
 public static class NativePrison {public static long Seconds;}
 public static class WorldSetup {public static bool Ready=true;}
 public static class GameCheckpoint {public static bool PendingClose;}
 public static class NativeUi {public static bool PanelOpen(){return NativeRuntime.Panel;}}
 public static class NativeFartAudio {
  public static bool Playing;public static int Starts,Stops,Shots;
  public static void Ensure(){}public static void Volume(){}
  public static void Loop(bool on){if(on&&!Playing){Playing=true;Starts++;}else if(!on&&Playing){Playing=false;Stops++;}}
  public static void Once(){Shots++;}public static void Stop(){Loop(false);}
  public static void Fresh(){Playing=false;Starts=Stops=Shots=0;}
 }
 public static class NativeRuntime {
  public static readonly IntPtr Player=new IntPtr(1),Motor=new IntPtr(3);
  public static float Time,Step=.02f,PuffSize;public static bool Grounded,Panel;
  public static int Rockets;public static float[] Position,Velocity;
  static long next=100;static readonly System.Collections.Generic.Dictionary<IntPtr,byte[]> values=new System.Collections.Generic.Dictionary<IntPtr,byte[]>();
  public sealed class Arg {
   public byte[] Data;public float Float;public int Int;
   public static Arg Bytes(byte[] v){return new Arg{Data=v};}public static Arg F(float v){return new Arg{Float=v};}public static Arg I(int v){return new Arg{Int=v};}
  }
  static byte[] Bytes(float[] v){var b=new byte[v.Length*4];Buffer.BlockCopy(v,0,b,0,b.Length);return b;}
  static float[] Vec(byte[] b){return new[]{BitConverter.ToSingle(b,0),BitConverter.ToSingle(b,4),BitConverter.ToSingle(b,8)};}
  static IntPtr Box(byte[] b){var id=new IntPtr(next++);values[id]=b;return id;}
  public static void Fresh(){Time=0;Position=new[]{0f,141f,0f};Velocity=new float[3];Rockets=0;Grounded=Panel=false;values.Clear();next=100;PuffSize=0;}
  public static IntPtr Class(string assembly,string ns,string name){return new IntPtr(10);}
  public static IntPtr Static(IntPtr type,string name,params Arg[] args){
   switch(name){
    case "get_time":return Box(BitConverter.GetBytes(Time));case "get_fixedDeltaTime":return Box(BitConverter.GetBytes(Step));
    case "get_Instance":return new IntPtr(6);case "get_Gameplay":return Box(new byte[]{1});case "get_current":return IntPtr.Zero;
    case "PuffRing":PuffSize=args[5].Float;return IntPtr.Zero;
    default:throw new Exception("Unexpected native static: "+name);
   }
  }
  public static IntPtr Call(IntPtr obj,string name,params Arg[] args){
   switch(name){
    case "get_Camera":return new IntPtr(2);case "get_Body":return new IntPtr(4);
    case "get_position":return Box(Bytes(Position));case "get_linearVelocity":return Box(Bytes(Velocity));
    case "get_Heading":return Box(Bytes(new[]{0f,0f,1f}));case "TopModalOpen":return Box(new byte[]{0});
    case "set_linearVelocity":Velocity=Vec(args[0].Data);return IntPtr.Zero;
    case "RocketJump":Velocity=FartRules.Add(Velocity,Vec(args[0].Data));Rockets++;return IntPtr.Zero;
    default:throw new Exception("Unexpected native call: "+name);
   }
  }
  public static IntPtr RefField(IntPtr obj,string name){if(name=="_motor")return Motor;if(name=="_body")return new IntPtr(5);throw new Exception(name);}
  public static byte[] ReadField(IntPtr obj,string name,int size){if(name=="_wishDir")return Bytes(new[]{0f,0f,1f});if(name=="<Grounded>k__BackingField")return new[]{Grounded?(byte)1:(byte)0};throw new Exception(name);}
  public static void SetField(IntPtr obj,string name,byte[] data){if(name!="_jumpQueued"&&name!="_launchedUntil")throw new Exception(name);}
  public static byte[] CopyUnboxed(IntPtr value,int size){var result=values[value];if(result.Length!=size)throw new Exception("native value size");return result;}
  public static bool Bool(IntPtr value){return values[value][0]!=0;}
  public static void Log(string message){throw new Exception(message);}
 }
}
#endif
