using System;
using System.IO;
using System.Runtime.InteropServices;
using N=TikMnG.Ant.NativeRuntime;
using A=TikMnG.Ant.NativeRuntime.Arg;
namespace TikMnG.Ant {
 // This native build strips AudioClip.Create/SetData. Short PCM cues use
 // Windows playback and the game's master/effects sliders.
 public static class AntDumpSound {
  public enum Cue { Dump, Plant, Remove }
  [DllImport("winmm.dll",EntryPoint="PlaySoundW",SetLastError=true)]static extern bool PlaySound(IntPtr data,IntPtr module,uint flags);
  static GCHandle pin;static int errors;
  static readonly System.Collections.Generic.List<Cue> pending=new System.Collections.Generic.List<Cue>(3);
  static long nextCue;
  static bool musicPreferenceApplied,musicPrepared,musicWritten;static long nextMusicCheck;static int musicErrors;
  static float musicBefore,musicAfter;
  public static long Played{get;private set;}
  public static long PlantPlayed{get;private set;}
  public static long RemovePlayed{get;private set;}
  public static byte[] BuildWave(float volume){
   const int rate=22050,count=4851;if(float.IsNaN(volume)||float.IsInfinity(volume))volume=0;volume=Math.Max(0,Math.Min(1,volume));
   var pcm=new short[count];double phase=0,low=0;uint seed=0x41544e;
   for(int i=0;i<count;i++){
    double t=(double)i/rate,p=(double)i/(count-1),attack=Math.Sin(Math.Min(1,t/.028)*Math.PI*.5),release=Math.Pow(1-p,1.35);
    phase+=2*Math.PI*(124-79*p+10*Math.Sin(2*Math.PI*21*t))/rate;seed=unchecked(seed*1664525u+1013904223u);
    double noise=((seed>>8)/8388607.5-1);low=.86*low+.14*noise;
    // Rounded, low flutter with a soft breath edge; no crack or noise burst.
    double flutter=.35+.65*Math.Pow(Math.Sin(2*Math.PI*(32*t-26*t*t)),2);
    double voiced=Math.Tanh(2.4*Math.Sin(phase))+.1*Math.Sin(phase*2.03);
    double sample=(voiced*.78+low*.22)*flutter*attack*attack*release*.24*volume;
    pcm[i]=(short)Math.Round(Math.Max(-1,Math.Min(1,sample))*32767);
   }
   return Encode(pcm,rate);
  }
  public static byte[] BuildFruitWave(Cue cue,float volume){
   if(cue==Cue.Dump)return BuildWave(volume);
   const int rate=22050;
   var pcm=new short[cue==Cue.Plant?5292:3969];
   if(float.IsNaN(volume)||float.IsInfinity(volume))volume=0;
   volume=Math.Max(0,Math.Min(1,volume));
   for(int i=0;i<pcm.Length;i++){
    double t=(double)i/rate,sample;
    if(cue==Cue.Plant){
     // Rounded, rising three-note droplet for a fruit arrival.
     sample=Note(t,520,18)+.78*Note(t-.052,660,19)+.63*Note(t-.103,880,22);
    }else{
     // A soft descending pop, distinct from both eating and planting.
     double phase=2*Math.PI*(410*t-850*t*t),envelope=Math.Min(1,t/.012)*Math.Exp(-23*t);
     sample=envelope*(Math.Sin(phase)+.22*Math.Sin(phase*1.51));
    }
    double fade=Math.Min(1,(pcm.Length-1-i)/330d);
    pcm[i]=(short)Math.Round(6300*volume*fade*sample);
   }
   return Encode(pcm,rate);
  }
  static double Note(double t,double frequency,double decay){
   if(t<=0)return 0;
   double phase=2*Math.PI*(frequency*t-195*t*t);
   return Math.Min(1,t/.012)*Math.Exp(-decay*t)*(Math.Sin(phase)+.16*Math.Sin(phase*2.012));
  }
  static byte[] Encode(short[] pcm,int rate){
   int count=pcm.Length;
   using(var memory=new MemoryStream())using(var writer=new BinaryWriter(memory)){
    writer.Write(new[]{(byte)'R',(byte)'I',(byte)'F',(byte)'F'});writer.Write(36+count*2);
    writer.Write(new[]{(byte)'W',(byte)'A',(byte)'V',(byte)'E',(byte)'f',(byte)'m',(byte)'t',(byte)' '});writer.Write(16);
    writer.Write((short)1);writer.Write((short)1);writer.Write(rate);writer.Write(rate*2);writer.Write((short)2);writer.Write((short)16);
    writer.Write(new[]{(byte)'d',(byte)'a',(byte)'t',(byte)'a'});writer.Write(count*2);foreach(short value in pcm)writer.Write(value);
    return memory.ToArray();
   }
  }
  static float Field(IntPtr value,string name){return BitConverter.ToSingle(N.ReadField(value,name,4),0);}
  static void ApplyMusicPreference(){
   if(musicPreferenceApplied||Environment.TickCount64<nextMusicCheck)return;
   nextMusicCheck=Environment.TickCount64+1000;
   var prefs=U.Core("PlayerPrefs");
   const string marker="TikMnG.AntGarden.MusicFifth.v1",legacy="TikMnG.AntGarden.MusicHalf.v1",key="SfANT.Settings.MusicVolume";
   if(!musicPrepared){
    if(N.Bool(N.Static(prefs,"HasKey",A.String(marker)))){musicPreferenceApplied=true;return;}
    // Bootstrap owns the old half-volume migration. Wait until it has saved
    // the exact current preference; never halve it again or replace that marker.
    if(!N.Bool(N.Static(prefs,"HasKey",A.String(legacy))))return;
   }
   if(!musicWritten){
    var type=N.Class("Assembly-CSharp.dll","SfANT.Gameplay.UI","GameSettings");
    var settings=N.Static(type,"get_Current");if(settings==IntPtr.Zero)return;
    if(!musicPrepared){
     // Native Load rounds sliders. Scale the exact saved gain, not that draft.
     musicBefore=N.Float(N.Static(prefs,"GetFloat",A.String(key),A.F(Field(settings,"musicVolume"))));
     if(float.IsNaN(musicBefore)||float.IsInfinity(musicBefore))return;
     musicAfter=Math.Max(0,Math.Min(1,musicBefore))*.20f;musicPrepared=true;
    }
    N.SetField(settings,"musicVolume",BitConverter.GetBytes(musicAfter));
    N.Static(type,"ApplyAudio",A.Ref(settings));
    N.Static(prefs,"SetFloat",A.String(key),A.F(musicAfter));
    N.Static(prefs,"SetInt",A.String(marker),A.I(1));musicWritten=true;
   }
   // A failed write/save retries the same gain, never another multiplication.
   N.Static(prefs,"Save");musicPreferenceApplied=true;
   N.Log("ANT_MUSIC_FIFTH before="+musicBefore+" after="+musicAfter);
  }
  public static void Play(){Enqueue(Cue.Dump);}
  public static void Enqueue(Cue cue){
   if(pending.Contains(cue))return;
   if(cue==Cue.Dump)pending.Insert(0,cue);else pending.Add(cue);
  }
  public static void Tick(){
   try{ApplyMusicPreference();}catch(Exception e){if(musicErrors++<3)N.Log("Ant music preference: "+e.Message);}
   if(pending.Count==0||Environment.TickCount64<nextCue)return;try{
   Cue cue=pending[0];pending.RemoveAt(0);
   var settings=N.Static(N.Class("Assembly-CSharp.dll","SfANT.Gameplay.UI","GameSettings"),"get_Current");
   float volume=Math.Max(0,Math.Min(1,Field(settings,"masterVolume")))*Math.Max(0,Math.Min(1,Field(settings,"soundsVolume")));
   if(float.IsNaN(volume)||float.IsInfinity(volume)||volume<=0)return;
   if(pin.IsAllocated){PlaySound(IntPtr.Zero,IntPtr.Zero,0);pin.Free();}
   byte[] wave=BuildFruitWave(cue,volume);
   pin=GCHandle.Alloc(wave,GCHandleType.Pinned);
   if(PlaySound(pin.AddrOfPinnedObject(),IntPtr.Zero,7)){
    if(cue==Cue.Dump)Played++;
    else if(cue==Cue.Plant)PlantPlayed++;
    else RemovePlayed++;
    nextCue=Environment.TickCount64+(wave.Length-44)*500L/22050+20;
   }else if(errors++<3)N.Log("Ant cue could not play: "+cue);
  }catch(Exception e){if(errors++<3)N.Log("Ant cue: "+e.Message);}}
 }
}
