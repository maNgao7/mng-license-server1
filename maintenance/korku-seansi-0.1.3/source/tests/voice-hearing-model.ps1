$ErrorActionPreference='Stop'
$project=Split-Path -Parent $PSScriptRoot
$workspace=Split-Path -Parent (Split-Path -Parent $project)
$folder=Join-Path $workspace 'outputs/last-call-market-code-check'
[void][IO.Directory]::CreateDirectory($folder)
$policyDll=Join-Path $folder 'MarketVoicePolicy.Model.dll'
& C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe /nologo /langversion:5 /target:library ('/out:'+ $policyDll) (Join-Path $project 'MarketVoicePolicy.cs')
if($LASTEXITCODE -ne 0){throw 'Microphone policy compilation failed.'}
$managed=Join-Path $workspace 'outputs/last-call-market-preview-0.1.0/game/LastCallMarket_Data/Managed'
foreach($name in @('UnityEngine.CoreModule.dll','Fusion.Common.dll','Fusion.Runtime.dll','LastCall.dll')){[void][Reflection.Assembly]::LoadFrom((Join-Path $managed $name))}
$assembly=[Reflection.Assembly]::Load([IO.File]::ReadAllBytes($policyDll))
$policy=$assembly.GetType('TikMnG.Market.MarketVoicePolicy',$true)
$flags=[Reflection.BindingFlags]'Static,NonPublic'
$amplify=$policy.GetMethod('Amplify',$flags)
$threshold=$policy.GetMethod('RawThreshold',$flags)
$quiet=$policy.GetMethod('EffectiveQuiet',$flags)
$due=$policy.GetMethod('Due',$flags)
$script:checks=0
function Check([bool]$ok,[string]$message){if(-not $ok){throw $message};$script:checks++}
function Amplify([float]$peak){return $amplify.Invoke($null,[object[]]@($peak))}
function Noise([float]$peak){return [LastCall.Audio.VoiceRules]::Noise([float](Amplify $peak),[float]-52,[float]-3,[float]1,[float]7)}
function Due([double]$now,[double]$previous,[float]$noise){return $due.Invoke($null,[object[]]@($now,$previous,$noise))}
$rawThreshold=$threshold.Invoke($null,[object[]]@([float]-26))
Check ([math]::Abs($rawThreshold-.0006279716) -lt .0000001) 'Effective detector threshold must match the amplified native Noise threshold.'
Check ([LastCall.Audio.VoiceRules]::Noise([float]0.001,[float]-26,[float]-3,[float]1,[float]7) -eq 0) 'Native quiet mic reproduction changed.'
Check ([LastCall.Audio.VoiceRules]::Decibels([float]0.00015) -lt -76) 'Observed raw mic floor should be far below the original -26 dB gate.'
foreach($peak in @([float]0,[float]0.00015,[float]0.0003,[float]0.0006,[float]::NaN,[float]::PositiveInfinity,[float]-1)){
 Check ((Noise $peak) -eq 0) 'Silence/noise floor/invalid sample must not attract AI.'
}
foreach($peak in @([float]0.0008,[float]0.001,[float]0.002,[float]0.01,[float]0.2)){
 Check ((Noise $peak) -gt 0) 'Quiet actual input above the preserved floor must produce native VoiceRules.Noise.'
 Check ([LastCall.Audio.VoiceRules]::Unpack([LastCall.Audio.VoiceRules]::Pack((Noise $peak))) -gt 0) 'Native voice packing must still carry positive microphone noise.'
}
Check ((Amplify .8) -eq 1) 'Calculation gain must clamp to full scale.'
Check ($quiet.Invoke($null,[object[]]@([float]-60)) -eq -60) 'An already more sensitive native threshold must not become less sensitive.'
Check (Due 1 ([double]::NegativeInfinity) 1) 'First audible sample must route immediately.'
Check (-not (Due 1.149 1 1)) 'Microphone routing must remain bounded below 150 ms.'
Check (Due 1.151 1 1) 'A new positive microphone sample must route after 150 ms.'
Check (-not (Due 1.5 1 0)) 'Detector hangover with zero noise must stay silent.'
Check (-not (Due 1.5 1 ([float]::NaN))) 'Invalid noise cannot route.'
Check (-not (Due .9 1 1)) 'Backward clock must not replay a microphone pulse.'
# Drive the original native brain with microphone-derived positive noise at a
# real far distance. Native contact/arrival/search remain authoritative.
$origin=[UnityEngine.Vector3]::new([float]0,[float]0,[float]0)
$sound=[UnityEngine.Vector3]::new([float]120,[float]0,[float]80)
$silentPlayer=[UnityEngine.Vector3]::new([float]180,[float]0,[float]150)
$bounds=[UnityEngine.Rect]::new([float]0,[float]0,[float]200,[float]200)
$hunt=[float](6*1.725)
Check ([math]::Abs($hunt-10.35) -lt .0001) 'Current 6.9 Hunt speed must increase by exactly 50 percent.'
$settings=[LastCall.Monster.MonsterBrainSettings]::new([float]3.45,[float]5.175,$hunt,[float]20,[float]2,[float]30,[float]8,[float]4,[float]1.5,[float]1,[float]1,[float]1,$bounds,$origin,[float]0,[float]0)
$brain=[LastCall.Monster.MonsterBrain]::new($settings,51,$origin)
$heard=New-Object 'System.Collections.Generic.List[LastCall.Monster.HeardNoise]'
$contacts=New-Object 'System.Collections.Generic.List[LastCall.Monster.PlayerContact]'
$heard.Add([LastCall.Monster.HeardNoise]::new($sound,(Noise .001),[float]144.22,-1,$true))
$tick=[LastCall.Monster.MonsterBrain].GetMethod('Tick')
function TickBrain($position,[bool]$arrived){
 $p=[LastCall.Monster.MonsterPerception]::new($position,$arrived,[float]10,$heard,$contacts,$false)
 $argsList=[object[]]@($null,[float]0.1);$argsList[0]=$p.PSObject.BaseObject
 return $tick.Invoke($brain,$argsList)
}
function SamePoint($a,$b){return [math]::Abs($a.x-$b.x) -lt .001 -and [math]::Abs($a.z-$b.z) -lt .001}
$decision=TickBrain $origin $false
Check ($decision.State.ToString() -eq 'Investigate' -and (SamePoint $decision.Destination $sound) -and $brain.HuntTarget -eq -1) 'Far microphone pulse must investigate its emitted snapshot without live tracking.'
$heard.Clear();$contacts.Add([LastCall.Monster.PlayerContact]::new(7,$silentPlayer))
for($i=0;$i -lt 40;$i++){$decision=TickBrain $origin $false;Check ((SamePoint $decision.Destination $sound) -and $decision.State.ToString() -eq 'Investigate') 'Silent player motion must not move the last microphone target.'}
$decision=TickBrain $sound $true
Check ($decision.State.ToString() -eq 'Search' -and (SamePoint $decision.Destination $sound)) 'Native Search must begin on microphone-point arrival.'
$contacts.Clear();$contacts.Add([LastCall.Monster.PlayerContact]::new(7,$origin));$decision=TickBrain $origin $false
Check ($decision.State.ToString() -eq 'Tag' -and $decision.TaggedPlayer -eq 7) 'Native catch on contact must remain intact.'
'Microphone/native brain checks passed: '+$script:checks+'. No real microphone, Unity scene or LIVE audio was exercised.'
