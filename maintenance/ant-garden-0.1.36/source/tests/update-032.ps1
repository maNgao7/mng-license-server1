param([Parameter(Mandatory=$true)][string]$GameRoot)
$ErrorActionPreference='Stop'
$a=[Reflection.Assembly]::LoadFrom((Join-Path $GameRoot 'TikMnG.Ant.dll'))
$progress=$a.GetType('TikMnG.Ant.AntProgression',$true)
$digest=$a.GetType('TikMnG.Ant.AntDigestion',$true)
$game=$a.GetType('TikMnG.Ant.AntGame',$true)
$rain=$a.GetType('TikMnG.Ant.AntRainRules',$true)
$v3=$a.GetType('TikMnG.Ant.V3',$true)
function Vec([float]$x,[float]$y,[float]$z){[Activator]::CreateInstance($v3,[object[]]@($x,$y,$z))}
foreach($level in @(0,20,200,500)){
 $game.GetField('Level').SetValue($null,[int]$level)
 $digest.GetMethod('Reset').Invoke($null,@())|Out-Null
 $accepted=$digest.GetMethod('Store').Invoke($null,@([int]49999))
 if($accepted -ne 49999 -or $digest.GetProperty('Free').GetValue($null) -ne 1){throw 'Every body level needs the same exact 50K fullness threshold'}
 $digest.GetMethod('Store').Invoke($null,@([int]100))|Out-Null
 if($digest.GetProperty('Stored').GetValue($null) -ne 50000 -or $digest.GetProperty('Free').GetValue($null) -ne 0){throw 'Full belly accepts more than fifty thousand real fruit'}
 $digest.GetMethod('BeginDump').Invoke($null,@())|Out-Null
 $digest.GetMethod('Advance').Invoke($null,@([float]0.2))|Out-Null
 if($digest.GetProperty('Stored').GetValue($null) -ne 0 -or $digest.GetProperty('TotalEaten').GetValue($null) -ne 50000){throw 'Dump lost permanent earned growth'}
}
$keys=[Activator]::CreateInstance($a.GetType('TikMnG.Ant.AntLevelShortcut',$true))
$latch=[Activator]::CreateInstance($a.GetType('TikMnG.Ant.AntPressLatch',$true))
if(!$latch.Step($true)){throw 'First B input was lost'}
foreach($report in 1..40){if($latch.Step($true)){throw 'Win32/InputSystem/IMGUI duplicate or OS repeat toggled B again'}}
if($latch.Step($false) -or !$latch.Step($true)){throw 'B release did not arm the next real press'}
$level=$keys.Step($true,$false,$true,1,0)
if($level -ne 20){throw 'One grow press must add twenty levels'}
foreach($time in @(1.01,1.2,1.5,2,10)){$level=$keys.Step($true,$false,$true,$time,$level);if($level -ne 20){throw 'Held key or OS repetition produced a second growth'}}
$level=$keys.Step($true,$false,$false,11,$level);$level=$keys.Step($true,$false,$true,12,$level)
if($level -ne 40){throw 'A genuinely new press must grow once more'}
$level=$keys.Step($false,$true,$false,13,$level);$level=$keys.Step($true,$true,$false,14,$level)
if($level -ne 40){throw 'Menu-held input leaked into gameplay'}
$level=$keys.Step($true,$false,$false,15,$level);$level=$keys.Step($true,$true,$false,16,$level)
if($level -ne 20){throw 'One shrink press must remove twenty levels'}
$seen=[Collections.Generic.HashSet[string]]::new()
foreach($wave in 1..64){
 $grounded=$rain.GetMethod('Select').Invoke($null,@((Vec 0 300 -60),(Vec 0 0 1),[uint32]$wave,[float]2))
 $distance=[math]::Sqrt($grounded.X*$grounded.X+($grounded.Z+60)*($grounded.Z+60))
 if($distance -lt 10 -or $distance -gt 24 -or $grounded.Y -ne 2 -or $grounded.Z -lt -53.001){throw 'Rain must use a nearby left/right focus, anchored to garden ground, never the flying ant'}
 $null=$seen.Add(('{0:F2},{1:F2}' -f $grounded.X,$grounded.Z))
 $end=Vec 12 3 -30
 $start=$rain.GetMethod('Start').Invoke($null,@($grounded,$end,[float]5,[int]$wave))
 if($start.Y -ne 11){throw 'Emitter inherited the ant flight altitude'}
 $prior=$start.Y
 foreach($time in @(0,.1,.3,.6,1,2)){
  $p=$rain.GetMethod('FallPosition').Invoke($null,@($start,$end,[float]$time))
  if($p.Y -gt $prior+.001 -or $p.Y -lt $end.Y-.001 -or [float]::IsNaN($p.X)){throw 'Rain is not finite, downward and floor bounded'}
  $prior=$p.Y
 }
 $done=$rain.GetMethod('FallPosition').Invoke($null,@($start,$end,[float]10))
 if([math]::Abs($done.X-$end.X)+[math]::Abs($done.Y-$end.Y)+[math]::Abs($done.Z-$end.Z) -gt .001){throw 'A late slice restarted a completed fall'}
}
if($seen.Count -lt 55){throw 'Independent bulk waves need varied points'}
foreach($level in @(0,20,100,500)){
 $normal=$progress.GetMethod('HelperScaleFor').Invoke($null,@([int]$level,$false));$big=$progress.GetMethod('HelperScaleFor').Invoke($null,@([int]$level,$true))
 $rate=$progress.GetMethod('HelperRateFor').Invoke($null,@([int]$level,$false));$bigRate=$progress.GetMethod('HelperRateFor').Invoke($null,@([int]$level,$true))
 if($big -le $normal -or $bigRate -le $rate){throw 'Big helper needs a real larger body and stronger intake at the same configured level'}
}
if($progress.GetMethod('HelperLevel').Invoke($null,@($null,$false)) -ne 0 -or $progress.GetMethod('HelperLevel').Invoke($null,@($null,$true)) -ne 20){throw 'Normal/big helper defaults lost their independent levels'}
Write-Output 'PASS: exact 50K belly at every level; one press = 20 levels, no held repetition; grounded nearby left/right showers and gravity; independent normal/big helper strength.'
