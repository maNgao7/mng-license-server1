param([Parameter(Mandatory=$true)][string]$GameRoot)
$ErrorActionPreference='Stop'
$assembly=[Reflection.Assembly]::LoadFrom((Join-Path $GameRoot 'TikMnG.Ant.dll'))
$progress=$assembly.GetType('TikMnG.Ant.AntProgression',$true)
$digest=$assembly.GetType('TikMnG.Ant.AntDigestion',$true)
$game=$assembly.GetType('TikMnG.Ant.AntGame',$true)
function Growth([long]$eaten){$progress.GetMethod('FatGrowth').Invoke($null,[object[]]@($eaten))}
if((Growth 49999) -ne 1 -or [Math]::Abs((Growth 50000)-1.05) -gt 0.00001 -or [Math]::Abs((Growth 100000)-1.10) -gt 0.00001){throw 'Every completed fifty-thousand actual fruit must add exactly five percent'}
$game.GetField('Level').SetValue($null,10)
$digest.GetMethod('Reset').Invoke($null,@()) | Out-Null
$digest.GetMethod('Store').Invoke($null,[object[]]@([int]49999)) | Out-Null
if($digest.GetProperty('TotalEaten').GetValue($null) -ne 49999 -or $digest.GetProperty('Capacity').GetValue($null) -ne 50000){throw 'Threshold must not activate early'}
$digest.GetMethod('Store').Invoke($null,[object[]]@([int]1)) | Out-Null
if($digest.GetProperty('TotalEaten').GetValue($null) -ne 50000 -or $digest.GetProperty('Capacity').GetValue($null) -ne 50000){throw 'Real stored fruit must activate visual growth while fullness remains fifty thousand'}
$digest.GetMethod('BeginDump').Invoke($null,@()) | Out-Null
$digest.GetMethod('Advance').Invoke($null,[object[]]@([single]0.2)) | Out-Null
if($digest.GetProperty('Stored').GetValue($null) -ne 0 -or $digest.GetProperty('TotalEaten').GetValue($null) -ne 50000){throw 'Emptying must not erase earned belly growth'}
if($progress.GetMethod('FattenedCapacity').Invoke($null,[object[]]@([int]500,[long]1000000000)) -ge 5000000){throw 'Automatic growth must respect the maximum belly capacity'}
$sound=$assembly.GetType('TikMnG.Ant.AntDumpSound',$true)
$wave=[byte[]]$sound.GetMethod('BuildWave').Invoke($null,[object[]]@([single]1))
if([Text.Encoding]::ASCII.GetString($wave,0,4) -ne 'RIFF' -or [BitConverter]::ToInt32($wave,24) -ne 22050 -or [BitConverter]::ToInt32($wave,40) -ne $wave.Length-44){throw 'Invalid effect WAV'}
$peak=0;for($i=44;$i -lt $wave.Length;$i+=2){$peak=[Math]::Max($peak,[Math]::Abs([int][BitConverter]::ToInt16($wave,$i)))}
if($peak -lt 1000 -or $peak -gt 15000){throw 'Short effect must be audible without clipping'}
$silent=[byte[]]$sound.GetMethod('BuildWave').Invoke($null,[object[]]@([single]0))
for($i=44;$i -lt $silent.Length;$i++){if($silent[$i] -ne 0){throw 'Muted sound must contain silence'}}
Write-Output 'PASS: exact 50K thresholds, actual-player intake, retained fat after dump, capacity limit, short unclipped volume-aware PCM'
$hashes=[Collections.Generic.HashSet[string]]::new()
foreach($cue in @('Dump','Plant','Remove')){
 $kind=[Enum]::Parse($assembly.GetType('TikMnG.Ant.AntDumpSound+Cue'),$cue)
 $wave=[byte[]]$sound.GetMethod('BuildFruitWave').Invoke($null,@($kind,[float]1))
 $silent=[byte[]]$sound.GetMethod('BuildFruitWave').Invoke($null,@($kind,[float]0))
 $peak=0
 for($i=44;$i -lt $wave.Length;$i+=2){
  $peak=[math]::Max($peak,[math]::Abs([int][BitConverter]::ToInt16($wave,$i)))
  if([BitConverter]::ToInt16($silent,$i) -ne 0){throw "$cue bypassed effect mute"}
 }
 if($peak -lt 1000 -or $peak -gt 15000 -or !$hashes.Add([Convert]::ToBase64String([Security.Cryptography.SHA256]::HashData($wave)))){throw "$cue is inaudible, loud or duplicated"}
}
Write-Output 'PASS: distinct soft plant, removal and dump cues, each obeys mute'
