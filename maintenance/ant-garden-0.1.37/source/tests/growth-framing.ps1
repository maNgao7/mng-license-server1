param([Parameter(Mandatory=$true)][string]$GameRoot)
$ErrorActionPreference='Stop'
$a=[Reflection.Assembly]::LoadFrom((Join-Path $GameRoot 'TikMnG.Ant.dll'))
$p=$a.GetType('TikMnG.Ant.AntProgression',$true)
$c=$a.GetType('TikMnG.Ant.AntCameraFraming',$true)
$g=$a.GetType('TikMnG.Ant.AntGroundingPolicy',$true)
function Rule([string]$name,[int]$level){$p.GetMethod($name).Invoke($null,[object[]]@($level))}
$baseBody=Rule 'BodyScale' 0
$last=0
$lastCamera=0
foreach($level in 0..500){
 $mult=Rule 'CollectionMultiplier' $level
 if([math]::Abs($mult-(1+.2*$level)) -gt .0001){throw 'Every growth level must add twenty percent of baseline collection power'}
 $batch=Rule 'BiteAmount' $level
 if($batch -lt $last -or $batch -gt $p.GetField('MaxBitePerTick').GetRawConstantValue()){throw 'Growth stream must be monotonic and bounded'}
 $last=$batch
 $frame=$c.GetMethod('Calculate').Invoke($null,[object[]]@([single](Rule 'BodyScale' $level),[single]$baseBody,[single]14))
 if([math]::Abs($frame.Distance/$frame.Growth-14) -gt .0001){throw 'Growth must preserve rear distance relative to the pivot'}
 if($frame.Distance -lt 14 -or $frame.Distance -gt 24 -or $frame.Growth -gt (24.0/14+.0001) -or $frame.Distance -lt $lastCamera){throw 'Automatic camera framing must ease monotonically within 14..24m with a bounded pivot'}
 if($level -eq 15 -and $frame.Distance -gt 16){throw 'Low growth must not immediately consume the automatic camera range'}
 if($level -eq 200 -and ($frame.Distance -lt 21 -or $frame.Distance -gt 22)){throw 'Level 200 must keep the ant closer at roughly 21m'}
 if($level -eq 500 -and [math]::Abs($frame.Distance-24) -gt .0001){throw 'Maximum growth must stop automatic zoom at 24m'}
 $lastCamera=$frame.Distance
 $scale=[single](Rule 'BodyScale' $level)
 $support=$g.GetMethod('Calculate').Invoke($null,[object[]]@([single]0.32,[single]1.56,$scale,[single]$baseBody,[single]0.05,[single]0.25))
 if([math]::Abs($support.LocalStep*$scale-$support.WorldStep) -gt .0001){throw 'Inverse-scale compensation must happen exactly once for world steps'}
 if($support.WorldStep -lt .3199 -or $support.WorldStep -gt .4801 -or $support.LocalStep -gt $support.LocalLimit){throw 'Larger ants need bounded useful ground steps without an oversized collider'}
 if($support.TiltSeconds -lt .2999 -or $support.TiltSeconds -gt .5001 -or $support.VisualLag -gt .1201){throw 'Large-body tilt and visible step bounce must stay controlled'}
}
$manual=$c.GetMethod('RescaleDistance').Invoke($null,[object[]]@([single]7,[single]14,[single]24,[single]0.06,[single]192))
if([math]::Abs($manual-12) -gt .0001){throw 'Native current zoom distance must scale with the target without losing the manual zoom share'}
$restored=$c.GetMethod('RescaleDistance').Invoke($null,[object[]]@([single]$manual,[single]24,[single]14,[single]0.06,[single]192))
if([math]::Abs($restored-7) -gt .0001){throw 'Shrinking must preserve manual zoom without cumulative drift'}
$farManual=$c.GetMethod('RescaleDistance').Invoke($null,[object[]]@([single]72,[single]24,[single]24,[single]0.06,[single]192))
if([math]::Abs($farManual-72) -gt .0001){throw 'The automatic cap must not override deliberate mouse-wheel zoom out'}
$invalid=$c.GetMethod('Calculate').Invoke($null,[object[]]@([single]::NaN,[single]0,[single]::PositiveInfinity))
if($invalid.Distance -ne 14 -or $invalid.Growth -ne 1){throw 'Invalid body inputs must recover to the finite starting frame'}
function SustainableRate([int]$level){
 $time=$p.GetMethod('IntakeSeconds').Invoke($null,[object[]]@($level,[single]6))
 [math]::Min((Rule 'BiteAmount' $level)/(Rule 'BiteInterval' $level),$p.GetField('MaxConcurrentIntake').GetRawConstantValue()/$time)
}
$initial=SustainableRate 0
$grown=SustainableRate 200
if($grown -lt $initial*20){throw 'The animation pool must support a serious intake increase at level 200'}
$plain=$p.GetMethod('PlayerBiteAmount').Invoke($null,[object[]]@([int]200,[long]0))
$fat=$p.GetMethod('PlayerBiteAmount').Invoke($null,[object[]]@([int]200,[long]50000))
if($fat -le $plain){throw 'Earned belly mass must also improve collection power'}
foreach($level in 0..500){
 if((Rule 'BellyCapacity' $level) -ne (50000+2500*$level)){throw "Incorrect capacity at $level"}
 if($level -gt 0 -and (SustainableRate $level) -le (SustainableRate ($level-1))){throw "Growth stopped improving intake at $level"}
}
if((SustainableRate 20) -lt 2800 -or (SustainableRate 500) -lt 40000){throw 'Too little improvement in the bounded stream'}
$game=$a.GetType('TikMnG.Ant.AntGame',$true)
$d=$a.GetType('TikMnG.Ant.AntDigestion',$true)
$game.GetField('Level').SetValue($null,[int]200)
$d.GetMethod('Reset').Invoke($null,@()) | Out-Null
$accepted=$d.GetMethod('Store').Invoke($null,[object[]]@([int]($plain+1)))
if($accepted -ne $plain+1 -or $d.GetProperty('Stored').GetValue($null) -ne $plain+1){throw 'A larger stream must still count every individual arrival exactly once'}
$d.GetMethod('Restore').Invoke($null,@([long]70000,[long]0,[long]0))
$game.GetField('Level').SetValue($null,[int]0)
$d.GetMethod('StoreReserved',[Reflection.BindingFlags]'NonPublic,Static').Invoke($null,@())
if($d.GetProperty('Stored').GetValue($null) -ne 70001 -or $d.GetProperty('Free').GetValue($null) -ne 0 -or $d.GetMethod('Store').Invoke($null,@([int]1)) -ne 0){throw 'Shrink must preserve accepted fruit, finish pending arrivals and block new intake'}
$null=$d.GetMethod('BeginDump').Invoke($null,@())
if($d.GetMethod('Advance').Invoke($null,@([single]0.2)) -ne 70001){throw 'Shrinking lost fruit before emptying'}
Write-Output ('PASS: eased 24m rear framing and manual zoom at 0..500; useful ground steps, bounded tilt/bounce; level 200 intake budget '+[math]::Round($grown/$initial,1)+'x baseline, bounded animation pool, growing belly and exact single-fruit arrivals')
$keys=[Activator]::CreateInstance($a.GetType('TikMnG.Ant.AntLevelShortcut'))
if($keys.Step($true,$false,$true,1,0) -ne 20 -or $keys.Step($true,$false,$true,1.2,20) -ne 20 -or $keys.Step($true,$false,$true,1.5,20) -ne 20){throw 'One press must add twenty levels without held repetition'}
if($keys.Step($false,$false,$true,2,20) -ne 20 -or $keys.Step($true,$false,$true,3,20) -ne 20){throw 'Menu typing must not leak held grow input'}
if($keys.Step($true,$true,$false,4,40) -ne 20){throw 'Shrink key must remove twenty levels'}
$helper=$a.GetType('TikMnG.Ant.AntHelperRules')
for($i=0;$i -lt 64;$i++){if($helper.GetMethod('SpawnOffset').Invoke($null,@([int]$i)).Length -gt 10){throw 'Helper spawned beyond ten metres'}}
$rate=$p.GetMethod('HelperRate').Invoke($null,@([int]0))
$baseRate=(Rule 'BiteAmount' 0)/(Rule 'BiteInterval' 0)
if([math]::Abs($rate/$baseRate-10) -gt .001){throw 'Helper rate must be ten times initial player rate'}
Write-Output 'PASS: 1/2 tap and hold with menu isolation; 64 helper positions within 10m; exact 10x helper budget'

if([math]::Abs((Rule 'CollectionMultiplier' 1)-1.2) -gt .0001 -or [math]::Abs((Rule 'CollectionMultiplier' 10)-3) -gt .0001){throw 'Intake power must add twenty percent of baseline each level'}

if($a.GetType('TikMnG.Ant.AntMovement').GetField('SprintMultiplier').GetRawConstantValue() -lt 3.5){throw 'Shift must use the faster shared ground/flight multiplier'}

if((Rule 'VacuumRadius' 0) -ne 3 -or (Rule 'VacuumRadius' 200) -lt 30 -or (Rule 'VacuumRadius' 500) -ne 72){throw 'Vacuum range must grow to 72 metres rather than plateau at 18'}
if((Rule 'BiteAmount' 500) -lt 768 -or $p.GetField('MaxConcurrentIntake').GetRawConstantValue() -ne 1024){throw 'Large ants need a larger bounded stream and prepared animation pool'}
