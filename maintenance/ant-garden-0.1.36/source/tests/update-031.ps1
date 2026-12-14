param([Parameter(Mandatory=$true)][string]$GameRoot)
$ErrorActionPreference='Stop'
$a=[Reflection.Assembly]::LoadFrom((Join-Path $GameRoot 'TikMnG.Ant.dll'))
$f=$a.GetType('TikMnG.Ant.AntNativeFood',$true)
$p=$a.GetType('TikMnG.Ant.AntProgression',$true)
$v3=$a.GetType('TikMnG.Ant.V3',$true)
function Vec([float]$x,[float]$y,[float]$z){[Activator]::CreateInstance($v3,[object[]]@($x,$y,$z))}
if($f.GetField('StartFruit').GetRawConstantValue() -ne 1000000 -or $f.GetField('FieldCapacity').GetRawConstantValue() -ne 5000000){throw 'Wrong fresh count or capacity'}
$f.GetMethod('PrepareFreshSession').Invoke($null,@())|Out-Null
$f.GetMethod('Add').Invoke($null,@([int]2500000))|Out-Null
if($f.GetProperty('ExcessWaiting').GetValue($null) -ne 0 -or $f.GetProperty('PendingAdd').GetValue($null) -ne 2500000){throw 'Fruit below 5M must go directly into the field reservation'}
$f.GetMethod('Restore').Invoke($null,@('{"Version":7,"Remaining":5000000,"Eaten":17,"Add":4000000,"Remove":0,"Waiting":200,"SeedWaiting":0,"SeedAdd":0}'))|Out-Null
if($f.GetProperty('ExcessWaiting').GetValue($null) -ne 200 -or $f.GetProperty('PendingAdd').GetValue($null) -ne 4000000){throw 'Legacy five-million accepted quantities were lost'}
$rain=$a.GetType('TikMnG.Ant.AntRainRules',$true)
foreach($direction in @((Vec 0 0 1),(Vec 1 0 0),(Vec 0 8 1))){
 $point=$rain.GetMethod('Ahead').Invoke($null,@((Vec 0 30 -60),$direction,[float]0))
 $distance=[math]::Sqrt($point.X*$point.X+($point.Z+60)*($point.Z+60))
 if([math]::Abs($distance-16) -gt .001 -or $point.Y -ne 0){throw 'Shower forward fallback is not 16m ahead anchored to garden ground'}
}
$view=[Activator]::CreateInstance($a.GetType('TikMnG.Ant.AntVacuumView'))
$view.Eye=Vec 0 0 0;$view.Forward=Vec 0 0 1;$view.Right=Vec 1 0 0;$view.Up=Vec 0 1 0;$view.TanX=1;$view.TanY=1
if(!$view.Contains((Vec 0 0 8)) -or $view.Contains((Vec 0 0 -1)) -or $view.Contains((Vec 20 0 8))){throw 'Offscreen fruit can starve the visible intake heap'}
if($p.GetField('DefaultHelperSeconds').GetRawConstantValue() -ne 60){throw 'Helpers must last sixty seconds'}
$base=[float]$p.GetMethod('BiteAmount').Invoke($null,@([int]0))
$grown=[float]$p.GetMethod('BiteAmount').Invoke($null,@([int]200))
if($grown -lt $base*100 -or $p.GetMethod('HelperRate').Invoke($null,@([int]200)) -le $p.GetMethod('HelperRate').Invoke($null,@([int]0))){throw 'Growth is not materially increasing collection power'}
$normal=$p.GetMethod('PlayerVacuumRadius').Invoke($null,@([int]50,[long]0));$fat=$p.GetMethod('PlayerVacuumRadius').Invoke($null,@([int]50,[long]5000000))
if($fat -le $normal){throw 'Automatic belly growth must also extend the vacuum'}
$cage=$a.GetType('TikMnG.Ant.AntCageRules',$true)
foreach($size in @(0.1,1,25,130)){$box=$cage.GetMethod('Size').Invoke($null,@((Vec $size $size $size)));if($box.X -le $size -or $box.Y -le $size -or $box.Z -le $size){throw 'Cage clips the measured ant body'}}
Write-Output 'PASS: 1M/5M boundary, exact legacy waiting migration, nearby shower fallback, visible intake priority, sixty-second helpers, strong growth, fat reach, fitted cage'
