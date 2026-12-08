$ErrorActionPreference='Stop'
if($PSVersionTable.PSVersion.Major -lt 7){
 & pwsh.exe -NoProfile -File $PSCommandPath
 if($LASTEXITCODE -ne 0){throw 'Native footstep audio policy test failed.'}
 return
}
$project=Split-Path -Parent $PSScriptRoot
$workspace=Split-Path -Parent (Split-Path -Parent $project)
$folder=Join-Path $workspace 'outputs/last-call-market-input-window-sprint-check/footstep'
[void][IO.Directory]::CreateDirectory($folder)
$managed=Join-Path $workspace 'outputs/last-call-market-preview-0.1.0/game/LastCallMarket_Data/Managed'
$dll=Join-Path $folder 'MarketFootstepAudio.Model.dll'
$refs=@('mscorlib.dll','netstandard.dll','System.dll','LastCall.dll')|ForEach-Object {'/reference:'+(Join-Path $managed $_)}
& C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe /noconfig /nologo /nostdlib /langversion:5 /target:library ('/out:'+$dll) $refs (Join-Path $project 'MarketFootstepAudio.cs')
if($LASTEXITCODE -ne 0){throw 'Footstep policy compilation failed.'}
foreach($name in @('UnityEngine.CoreModule.dll','Fusion.Common.dll','Fusion.Runtime.dll','LastCall.dll')){[void][Reflection.Assembly]::LoadFrom((Join-Path $managed $name))}
$type=[Reflection.Assembly]::Load([IO.File]::ReadAllBytes($dll)).GetType('TikMnG.Market.MarketFootstepAudio',$true)
$method=$type.GetMethod('Volume',[Reflection.BindingFlags]'Static,NonPublic')
$checks=0
foreach($id in [Enum]::GetValues([LastCall.Audio.SoundId])){
 foreach($volume in @([float]0,[float].1,[float].7,[float]1)){
  $actual=$method.Invoke($null,[object[]]@($id,$volume))
  $expected=$volume*1.2
  if($id -eq [LastCall.Audio.SoundId]::FootstepSprint){$expected*=.2}
  if([math]::Abs($actual-$expected) -gt .000001){throw ('Wrong native cue gain: '+$id)}
  $checks++
 }
}
$patches=Get-Content -LiteralPath (Join-Path $project 'MarketPatches.cs') -Raw
if($patches -notmatch 'MarketFootstepAudio.Volume\(__instance.Id,__result\)'){throw 'Real native SoundCue.Volume hook must apply sprint policy.'}
if($patches -notmatch '(?s)bool SilentMovement\(ref float __result\).*?__result=0;SilentStrideQueries\+\+;return false;'){throw 'AI stride loudness exception must stay zero.'}
$play=[LastCall.Audio.SoundEvents].GetMethod('PlayLocal',[Type[]]@([LastCall.Audio.SoundId],[UnityEngine.Vector3]))
if($null -eq $play -or $null -eq $play.GetMethodBody()){throw 'Pinned native footstep playback API missing.'}
'Native cue gain policy: '+$checks+' checks passed; sprint is 20% of prior audio, other cues unchanged. No actual audio/game session.'
