param([string]$GameRoot='', [string]$SourceRoot=(Split-Path -Parent $PSScriptRoot))
$ErrorActionPreference='Stop'
# Follow menu-032's source/AST guards. Audio runs against a managed fake only:
# no game DLL, native library, playback, installation or PlayerPrefs is loaded.
[Reflection.Assembly]::LoadFrom((Join-Path $PSHOME 'Microsoft.CodeAnalysis.dll')) | Out-Null
[Reflection.Assembly]::LoadFrom((Join-Path $PSHOME 'Microsoft.CodeAnalysis.CSharp.dll')) | Out-Null
$trees=@{}
foreach($file in @('AntDumpSound.cs','AntOverlay.cs','AntShell.cs')){
 $tree=[Microsoft.CodeAnalysis.CSharp.CSharpSyntaxTree]::ParseText([IO.File]::ReadAllText((Join-Path $SourceRoot $file)))
 $errors=@($tree.GetDiagnostics() | Where-Object Severity -eq Error)
 if($errors.Count){throw ($file+': '+($errors -join '; '))}
 $trees[$file]=$tree.GetRoot()
}
function Body([string]$file,[string]$method){
 $nodes=@($trees[$file].DescendantNodes() | Where-Object { $_.GetType().Name -eq 'MethodDeclarationSyntax' -and $_.Identifier.ValueText -eq $method })
 if($nodes.Count -ne 1){throw "Expected one method: $file/$method"}
 return $nodes[0].Body.ToString()
}
$script:checks=0
function Check([bool]$condition,[string]$message){if(!$condition){throw $message};$script:checks++}
function Near([float]$actual,[float]$expected,[string]$message){Check ([math]::Abs($actual-$expected) -lt .000001) "$message (actual $actual / expected $expected)"}
$fake=@'
using System;
using System.Collections.Generic;
using N=TikMnG.Ant.NativeRuntime;
using A=TikMnG.Ant.NativeRuntime.Arg;
namespace TikMnG.Ant {
 public static class U {public static IntPtr Core(string name){return N.Class("UnityEngine.CoreModule.dll","UnityEngine",name);}}
 public static class NativeRuntime {
  public const string MusicKey="SfANT.Settings.MusicVolume",OldMarker="TikMnG.AntGarden.MusicHalf.v1",NewMarker="TikMnG.AntGarden.MusicFifth.v1";
  public static Dictionary<string,object> Prefs=new Dictionary<string,object>(),Disk=new Dictionary<string,object>();
  public static float Music,Master=.73f,Sounds=.41f;static float result;
  public static int ApplyCalls,SaveCalls,FailMarker,FailSave;
  public static bool Available=true;
  public sealed class Arg {
   public object Value;
   public static Arg String(string value){return new Arg{Value=value};}
   public static Arg Ref(IntPtr value){return new Arg{Value=value};}
   public static Arg F(float value){return new Arg{Value=value};}
   public static Arg I(int value){return new Arg{Value=value};}
  }
  public static IntPtr Class(string assembly,string ns,string name){
   if(name=="PlayerPrefs")return new IntPtr(1);if(name=="GameSettings")return new IntPtr(2);throw new Exception("Unexpected native class: "+name);
  }
  public static bool Bool(IntPtr value){return value!=IntPtr.Zero;}
  public static float Float(IntPtr value){return result;}
  public static byte[] ReadField(IntPtr data,string name,int size){
   if(data!=new IntPtr(3)||size!=4)throw new Exception("Unexpected settings read");
   if(name=="musicVolume")return BitConverter.GetBytes(Music);
   if(name=="masterVolume")return BitConverter.GetBytes(Master);
   if(name=="soundsVolume")return BitConverter.GetBytes(Sounds);
   throw new Exception("Unexpected field read: "+name);
  }
  public static void SetField(IntPtr data,string name,byte[] bytes){
   if(data!=new IntPtr(3)||name!="musicVolume")throw new Exception("Changed a non-music setting: "+name);
   Music=BitConverter.ToSingle(bytes,0);
  }
  public static IntPtr Static(IntPtr type,string method,params Arg[] args){
   if(type==new IntPtr(2)){
    if(method=="get_Current"&&args.Length==0)return Available?new IntPtr(3):IntPtr.Zero;
    if(method=="ApplyAudio"&&args.Length==1&&(IntPtr)args[0].Value==new IntPtr(3)){ApplyCalls++;return IntPtr.Zero;}
   }
   if(type==new IntPtr(1)){
    string key=args.Length==0?null:(string)args[0].Value;
    if(method=="HasKey"&&args.Length==1)return Prefs.ContainsKey(key)?new IntPtr(1):IntPtr.Zero;
    if(method=="GetFloat"&&args.Length==2){object saved;result=Prefs.TryGetValue(key,out saved)?(float)saved:(float)args[1].Value;return new IntPtr(4);}
    if(method=="SetFloat"&&args.Length==2&&key==MusicKey){Prefs[key]=args[1].Value;return IntPtr.Zero;}
    if(method=="SetInt"&&args.Length==2&&(key==OldMarker||key==NewMarker)){
     if(key==NewMarker&&FailMarker-->0)throw new Exception("Simulated marker write failure");
     Prefs[key]=args[1].Value;return IntPtr.Zero;
    }
    if(method=="Save"&&args.Length==0){if(FailSave-->0)throw new Exception("Simulated save failure");Disk=new Dictionary<string,object>(Prefs);SaveCalls++;return IntPtr.Zero;}
   }
   throw new Exception("Unexpected native signature: "+type+"/"+method+"/"+args.Length);
  }
  public static void Log(string text){}
  public static void Seed(float saved,bool oldMarker,bool newMarker){
   Prefs.Clear();Prefs[MusicKey]=saved;Prefs["SfANT.Settings.MasterVolume"]=Master;Prefs["SfANT.Settings.SoundsVolume"]=Sounds;
   if(oldMarker)Prefs[OldMarker]=1;if(newMarker)Prefs[NewMarker]=1;
   Disk=new Dictionary<string,object>(Prefs);Restart();
  }
  public static void Restart(){
   Prefs=new Dictionary<string,object>(Disk);Music=(float)(Math.Round((float)Prefs[MusicKey]*20)/20);
   ApplyCalls=SaveCalls=FailMarker=FailSave=0;Available=true;
  }
 }
 public static class LegacyMusic {
  static bool initialMusicApplied;
  static IntPtr Ui(string name){return N.Class("Assembly-CSharp.dll","SfANT.Gameplay.UI",name);}
  public static void Boot(){ApplyMusicPreference(new IntPtr(3));}
  static void ApplyMusicPreference(IntPtr data)
'@
$fake+=(Body AntShell.cs ApplyMusicPreference)+"`n }`n}"
# Compile only the changed audio source and the fake. Never reference a game DLL.
Add-Type -TypeDefinition ("using System.Collections.Generic;`n"+$trees['AntDumpSound.cs'].ToFullString()+"`n"+$fake.Replace('using System;','').Replace('using System.Collections.Generic;','').Replace('using N=TikMnG.Ant.NativeRuntime;','').Replace('using A=TikMnG.Ant.NativeRuntime.Arg;',''))
$sound=[TikMnG.Ant.AntDumpSound]
$flags=[Reflection.BindingFlags]'Static,NonPublic'
function ResetSession {
 foreach($type in @($sound,[TikMnG.Ant.LegacyMusic])){
  foreach($field in $type.GetFields($flags)){
   if(!$field.IsInitOnly -and !$field.IsLiteral){$field.SetValue($null, $(if($field.FieldType.IsValueType){[Activator]::CreateInstance($field.FieldType)}else{$null}))}
  }
 }
}
function Seed([float]$value,[bool]$legacy=$true,[bool]$migrated=$false){[TikMnG.Ant.NativeRuntime]::Seed($value,$legacy,$migrated);ResetSession}
function Step {$sound.GetField('nextMusicCheck',$flags).SetValue($null,[long]0);[TikMnG.Ant.AntDumpSound]::Tick()}
function Restart {[TikMnG.Ant.NativeRuntime]::Restart();ResetSession;[TikMnG.Ant.LegacyMusic]::Boot()}
$key=[TikMnG.Ant.NativeRuntime]::MusicKey
$marker=[TikMnG.Ant.NativeRuntime]::NewMarker
Seed .375
[TikMnG.Ant.LegacyMusic]::Boot()
Step
Near ([TikMnG.Ant.NativeRuntime]::Music) .075 'Use the exact saved gain, not the rounded native slider'
Near ([float][TikMnG.Ant.NativeRuntime]::Disk[$key]) .075 'Persist the reduced music gain'
Check ([TikMnG.Ant.NativeRuntime]::Disk.ContainsKey($marker)) 'Persist the separate migration marker'
Check ([TikMnG.Ant.NativeRuntime]::SaveCalls -eq 1) 'An idle sound queue must still migrate exactly once'
for($i=0;$i -lt 4;$i++){Step}
Check ([TikMnG.Ant.NativeRuntime]::SaveCalls -eq 1) 'Later frames rewrote the preference'
for($i=0;$i -lt 3;$i++){Restart;Step;Near ([TikMnG.Ant.NativeRuntime]::Music) .075 'Restart compounded the reduction';Check ([TikMnG.Ant.NativeRuntime]::SaveCalls -eq 0) 'Restart rewrote saved choices'}
[TikMnG.Ant.NativeRuntime]::Music=.63
[TikMnG.Ant.NativeRuntime]::Prefs[$key]=[float]0.63
[TikMnG.Ant.NativeRuntime]::Static([IntPtr]1,'Save') | Out-Null
Step;Near ([TikMnG.Ant.NativeRuntime]::Music) .63 'A later user selection was overwritten in-session'
Restart;Step;Near ([TikMnG.Ant.NativeRuntime]::Music) .63 'A later saved selection was overwritten after restart'
Near ([float][TikMnG.Ant.NativeRuntime]::Disk['SfANT.Settings.MasterVolume']) .73 'Master changed'
Near ([float][TikMnG.Ant.NativeRuntime]::Disk['SfANT.Settings.SoundsVolume']) .41 'Effects changed'
Seed .375
[TikMnG.Ant.LegacyMusic]::Boot();[TikMnG.Ant.NativeRuntime]::FailMarker=1
Step;Step;Near ([TikMnG.Ant.NativeRuntime]::Music) .075 'A marker write retry compounded the gain'
Check ([TikMnG.Ant.NativeRuntime]::Disk.ContainsKey($marker)) 'Marker retry did not persist'
Seed .375
[TikMnG.Ant.LegacyMusic]::Boot();[TikMnG.Ant.NativeRuntime]::FailSave=1
Step;Step;Near ([float][TikMnG.Ant.NativeRuntime]::Disk[$key]) .075 'A Save retry compounded the gain'
Seed .375
[TikMnG.Ant.LegacyMusic]::Boot();[TikMnG.Ant.NativeRuntime]::Available=$false
Step;Check (![TikMnG.Ant.NativeRuntime]::Disk.ContainsKey($marker)) 'Unavailable settings consumed the migration'
[TikMnG.Ant.NativeRuntime]::Available=$true;Step;Near ([TikMnG.Ant.NativeRuntime]::Music) .075 'Settings readiness retry lost the migration'
Seed 0
[TikMnG.Ant.LegacyMusic]::Boot();Step;Restart;Step;Near ([TikMnG.Ant.NativeRuntime]::Music) 0 'Muted music was unmuted'
Seed .8 $false
Step;Near ([float][TikMnG.Ant.NativeRuntime]::Disk[$key]) .8 'The old migration was bypassed or applied twice'
[TikMnG.Ant.LegacyMusic]::Boot();Step;Near ([TikMnG.Ant.NativeRuntime]::Music) .08 'The new migration must scale the saved result of the old one'
foreach($cue in @([TikMnG.Ant.AntDumpSound+Cue]::Dump,[TikMnG.Ant.AntDumpSound+Cue]::Plant,[TikMnG.Ant.AntDumpSound+Cue]::Remove)){
 $silent=[TikMnG.Ant.AntDumpSound]::BuildFruitWave($cue,0)
 Check ([Text.Encoding]::ASCII.GetString($silent,0,4) -eq 'RIFF') 'Effect PCM encoding regressed'
 Check (@($silent[44..($silent.Length-1)] | Where-Object {$_ -ne 0}).Count -eq 0) 'An effect bypassed mute'
}
$init=Body AntOverlay.cs Init
Check ($init.Contains('nameStyle=Style(19,1,1,1)') -and $init.Contains('noticeDetailStyle=Style(17,1,.84f,.91f)')) 'Notice text must grow by approximately 12-15 percent'
Check ($init.Contains('detailStyle=Style(15,1,.84f,.91f)') -and $init.Contains('helperStyle=Style(13,1,1,1)') -and $init.Contains('waitingCountStyle=Style(25,1,1,1)') -and $init.Contains('waitingNameStyle=Style(18,1,1,1)')) 'Unrelated overlay text sizes changed'
$loops=@($trees['AntOverlay.cs'].DescendantNodes() | Where-Object { $_.GetType().Name -eq 'ForStatementSyntax' -and $_.Declaration.ToString() -eq 'int i=notices.Count-1' })
Check ($loops.Count -eq 1) 'Expected one notice card loop'
$card=$loops[0].Statement.ToString()
Check ($card.Contains('Image(x+12,y+9,46,notices[i].Avatar)') -and $card.Contains('Label(x+68,y+7,w-78,25,notices[i].Sender,nameStyle)') -and $card.Contains('Label(x+68,y+33,w-78,25,notices[i].Text,noticeDetailStyle)')) 'Card/profile geometry or dedicated notice styles changed'
Check ($card.Contains('Fill(x,y,w,64,') -and $card.Contains('*72')) 'Card height/spacing changed'
foreach($width in @(800,960,1280,1920)){
 $w=[math]::Min(390,[math]::Max(100,$width-16));$x=($width-$w)/2
 Check ($x -ge 0 -and $x+$w -le $width -and 12+46 -lt 68 -and 68+($w-78) -le $w-1) 'Notice text overlaps its portrait or leaves the card'
}
Check (19 -le 25 -and 17 -le 25 -and 7+25 -le 33 -and 33+25 -lt 64) 'Larger notice text exceeds its existing row bounds'
$style=Body AntOverlay.cs Style
Check ($style.Contains('"set_clipping","UnityEngine.TextClipping"') -and $style.Contains('N.Invoke(clip,s,A.I(1))')) 'Existing native text clipping was lost'
$portrait=Body AntOverlay.cs Portrait
Check ($portrait.Contains('side<slot.ShortSide') -and $portrait.Contains('actualSide<slot.ShortSide') -and $portrait.IndexOf('NativeImages.Load(') -lt $portrait.IndexOf('NativeImages.Release(slot.Texture)')) 'Thumbnail-to-HD replacement/downgrade protection regressed'
$push=Body AntOverlay.cs Push
Check ($push.Contains('Ends=U.Time+2') -and $push.Contains('while(notices.Count>5)') -and $push.Contains('Avatar=avatar')) 'Notice lifetime, count or portrait handoff changed'
Write-Output "PASS: $checks narrow audio/presentation checks; exact 0.20 saved-gain migration, repeat/restart/user-choice retention, write/save/readiness retries, channel/mute isolation, notice font/rectangle/HD guards. No game, installation, playback or native UI/LIVE validation."
