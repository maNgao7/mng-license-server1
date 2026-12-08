$ErrorActionPreference='Stop'
$workspace=Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $PSScriptRoot))
$game=Join-Path $workspace 'outputs/last-call-market-preview-0.1.0/game'
$managed=Join-Path $game 'LastCallMarket_Data/Managed'
$checked=Join-Path $workspace 'outputs/last-call-market-code-check/TikMnG.Market.dll'
if(-not(Test-Path -LiteralPath $checked)){throw 'Run build.ps1 -CheckOnly first.'}
# Managed-only native brain exercise; no Unity process, scene or navigation.
foreach($name in @('UnityEngine.CoreModule.dll','Fusion.Common.dll','Fusion.Runtime.dll','LastCall.dll')){[void][Reflection.Assembly]::LoadFrom((Join-Path $managed $name))}
[void][Reflection.Assembly]::LoadFrom((Join-Path $game 'BepInEx/core/0Harmony.dll'))
$assembly=[Reflection.Assembly]::Load([IO.File]::ReadAllBytes($checked))
$directorType=$assembly.GetType('TikMnG.Market.MarketMonsterDirector',$true)
$flags=[Reflection.BindingFlags]'Static,NonPublic'
$noiseMethod=$directorType.GetMethod('ActionNoise',$flags)
$speedMethod=$directorType.GetMethod('ActionRushSpeed',$flags)
$freshMethod=$directorType.GetMethod('FreshActionPulse',$flags)
$tickMethod=[LastCall.Monster.MonsterBrain].GetMethod('Tick')
$script:checks=0
function Check([bool]$ok,[string]$message){if(-not $ok){throw $message};$script:checks++}
function ActionNoise($position,[float]$strength,[float]$distance){$argsList=[object[]]@($position,[float]$strength,[float]$distance);$argsList[0]=$position.PSObject.BaseObject;return $noiseMethod.Invoke($null,$argsList)}
function TickBrain($brain,$position,[bool]$arrived,$noises,$contacts,[float]$dt=.1){
 $perception=[LastCall.Monster.MonsterPerception]::new($position,$arrived,[float]10,$noises,$contacts,$false)
 $argsList=[object[]]@($null,[float]$dt);$argsList[0]=$perception.PSObject.BaseObject
 return $tickMethod.Invoke($brain,$argsList)
}
function SamePoint($a,$b){return [math]::Abs($a.x-$b.x) -lt .001 -and [math]::Abs($a.y-$b.y) -lt .001 -and [math]::Abs($a.z-$b.z) -lt .001}
function RushSpeed($state,[float]$native,[bool]$rush){return $speedMethod.Invoke($null,[object[]]@($state,[float]$native,[float]6.9,$rush))}
$origin=[UnityEngine.Vector3]::new([float]0,[float]0,[float]0)
$first=[UnityEngine.Vector3]::new([float]140,[float]0,[float]80)
$last=[UnityEngine.Vector3]::new([float]160,[float]0,[float]60)
$bounds=[UnityEngine.Rect]::new([float]0,[float]0,[float]200,[float]200)
$settings=[LastCall.Monster.MonsterBrainSettings]::new([float]2,[float]3,[float]6.9,[float]20,[float]2,[float]30,[float]8,[float]4,[float]1.5,[float]1,[float]1,[float]1,$bounds,$origin,[float]0,[float]0)
$brain=[LastCall.Monster.MonsterBrain]::new($settings,17,$origin)
$heard=New-Object 'System.Collections.Generic.List[LastCall.Monster.HeardNoise]'
$empty=New-Object 'System.Collections.Generic.List[LastCall.Monster.HeardNoise]'
$contacts=New-Object 'System.Collections.Generic.List[LastCall.Monster.PlayerContact]'
$noise=ActionNoise $first 1.8 161.25
Check ($noise.PlayerIndex -eq -1 -and $noise.IsLure) 'Action must be an unattributed native lure.'
Check ([math]::Abs($noise.Distance-161.25) -lt .001 -and $noise.Loudness -eq 10) 'Do not fabricate near distance or amplify beyond native loudness cap.'
Check (-not [LastCall.Noise.HearingRules]::CanHear([float]140,[float]10,[float]1,[float]1)) 'Ordinary hearing radius changed.'
$heard.Add($noise)
$decision=TickBrain $brain $origin $false $heard $contacts
Check ($decision.State.ToString() -eq 'Investigate' -and (SamePoint $decision.Destination $first)) 'Far action must enter native Investigate at its emitted point.'
Check ([math]::Abs((RushSpeed $decision.State $decision.Speed $true)-6.9) -lt .001) 'Explicit investigation must rush at native Hunt speed.'
Check ((RushSpeed $decision.State $decision.Speed $false) -eq $decision.Speed) 'Ordinary investigation speed changed.'
$heard.Clear();$heard.Add((ActionNoise $last 1 170.88))
$decision=TickBrain $brain $origin $false $heard $contacts
Check ((SamePoint $decision.Destination $last)) 'New action pulse must replace the older point.'
# A silently moving player remains visible to the native contact list, but its
# current position must never replace the emitted sound point.
$silentPlayer=[UnityEngine.Vector3]::new([float]190,[float]0,[float]190)
$contacts.Add([LastCall.Monster.PlayerContact]::new(7,$silentPlayer))
for($step=0;$step -lt 50;$step++){
 $decision=TickBrain $brain $origin $false $empty $contacts
 Check ($decision.State.ToString() -eq 'Investigate' -and (SamePoint $decision.Destination $last) -and $brain.HuntTarget -eq -1) 'Silence followed a current player or discarded a distant last-heard point.'
}
$decision=TickBrain $brain $last $true $empty $contacts
Check ($decision.State.ToString() -eq 'Search' -and (SamePoint $decision.Destination $last)) 'Arrival must start native Search at last sound.'
Check ((RushSpeed $decision.State $decision.Speed $true) -eq $decision.Speed) 'Search speed must stay native.'
# Actual ordinary hearing can still start native Hunt; an explicit action then
# takes the native TryLure branch and releases that old live target.
$heard.Clear();$heard.Add([LastCall.Monster.HeardNoise]::new($silentPlayer,[float]2,[float]3,7,$false))
$decision=TickBrain $brain $last $false $heard $contacts
Check ($decision.State.ToString() -eq 'Hunt' -and $brain.HuntTarget -eq 7) 'Normal local hearing no longer starts native Hunt.'
$heard.Clear();$heard.Add((ActionNoise $first 1 161.25))
$decision=TickBrain $brain $last $false $heard $contacts
Check ($decision.State.ToString() -eq 'Investigate' -and $brain.HuntTarget -eq -1 -and (SamePoint $decision.Destination $first)) 'Action did not lure an existing hunt to the explicit point.'
$contacts.Clear();$contacts.Add([LastCall.Monster.PlayerContact]::new(7,$origin))
$decision=TickBrain $brain $origin $false $heard $contacts
Check ($decision.State.ToString() -eq 'Tag' -and $decision.TaggedPlayer -eq 7) 'Native contact tagging must take precedence over action hearing.'
Check ((RushSpeed $decision.State $decision.Speed $true) -eq 0) 'Rush must not override native Tag stop.'
foreach($case in @(@(100,100,$true),@(100,99,$true),@(100,98.99,$false),@(100,100.1,$false))){
 $fresh=$freshMethod.Invoke($null,[object[]]@([float]$case[0],[float]$case[1]))
 Check ($fresh -eq $case[2]) 'Paused/stale pulse freshness boundary failed.'
}
'Action hearing managed-native checks passed: '+$script:checks+'. Native scene/agent/catch/audio integration is separate.'
