param([Parameter(Mandatory=$true)][string]$GameRoot)
$ErrorActionPreference='Stop'
$assembly=[Reflection.Assembly]::LoadFrom((Join-Path $GameRoot 'TikMnG.Ant.dll'))
$rain=$assembly.GetType('TikMnG.Ant.AntRainRules',$true)
$vector=$assembly.GetType('TikMnG.Ant.V3',$true)
$volumeType=$assembly.GetType('TikMnG.Ant.AntFruitVolume',$true)
function Point([float]$x,[float]$y,[float]$z){[Activator]::CreateInstance($vector,[object[]]@($x,$y,$z))}
$player=Point 0 140 -55
$forward=Point 0 0 1
$sides=[Collections.Generic.HashSet[int]]::new()
for($wave=1;$wave -le 64;$wave++){
 $focus=$rain.GetMethod('Select').Invoke($null,[object[]]@($player,$forward,[uint32]$wave,[float]2))
 $distance=[math]::Sqrt([math]::Pow($focus.X-$player.X,2)+[math]::Pow($focus.Z-$player.Z,2))
 if($distance -lt 10 -or $distance -gt 24 -or $focus.Y -ne 2){throw 'Shower focus must be near the left/right of the player and grounded independently of flight'}
 $null=$sides.Add([math]::Sign($focus.X))
}
if($sides.Count -ne 2){throw 'Repeated actions must use both sides, not one distant fixed point'}
foreach($edge in @((Point 0 10 -179),(Point 157 10 -3.66),(Point -157 10 -3.66))){
 $focus=$rain.GetMethod('Select').Invoke($null,[object[]]@($edge,$forward,[uint32]9,[float]2))
 if([math]::Sqrt($focus.X*$focus.X+[math]::Pow($focus.Z+3.66,2)) -gt 159.001){throw 'Near showers must stay in the playable garden'}
}
$volume=[Activator]::CreateInstance($volumeType,[object[]]@([long]1000000))
$measurements=[Collections.Generic.List[object]]::new()
$sequence=100
foreach($amount in @(100000,100000,100000,100000,1000000)){
 $sequence++
 $focus=$rain.GetMethod('Select').Invoke($null,[object[]]@($player,$forward,[uint32]$sequence,[float]0))
 $left=[long]$amount;$radius=[float]18;$preview=$true;$passes=0;$positive=0;$startCount=$volume.Count
 $clock=[Diagnostics.Stopwatch]::StartNew()
 while($left -gt 0 -and $passes++ -lt 12){
  $quantity=if($preview){[math]::Min($left,20000)}else{$left}
  foreach($share in $volume.SpreadRefill([long]$quantity,$focus,[float]$radius)){
   if($share.Amount -le 0){continue}
   $column=$volume.ColumnCenter($share.Column)
   if([math]::Pow($column.X-$focus.X,2)+[math]::Pow($column.Z-$focus.Z,2) -gt ($radius+.001)*($radius+.001)){throw 'A shower moved fruit outside its selected local landing area'}
   $left-=$volume.RefillMoundColumn($share.Column,[int][math]::Min($left,$share.Amount),$share.Extra)
   $positive++
  }
  if($left -eq 0){break}
  $radius=[float][math]::Min(326,[math]::Max($rain.GetMethod('LandingRadius').Invoke($null,[object[]]@($left)),$radius*1.65))
  $preview=$false
 }
 if($left -ne 0 -or $volume.Count -ne $startCount+$amount){throw 'Repeated nearby additions lost or duplicated accepted fruit'}
 $measurements.Add(@{amount=$amount;passes=$passes;radius=$radius;columns=$positive;planningMs=$clock.Elapsed.TotalMilliseconds})
}
if($volume.Count -ne 2400000){throw 'Overlapping burst total is not exact'}
$food=$assembly.GetType('TikMnG.Ant.AntNativeFood',$true)
$food.GetMethod('PrepareFreshSession').Invoke($null,@()) | Out-Null
foreach($amount in @(100000,100000,100000,100000,1000000,3000000)){$food.GetMethod('Add').Invoke($null,[object[]]@([int]$amount)) | Out-Null}
if($food.GetProperty('PendingAdd').GetValue($null) -ne 4000000 -or $food.GetProperty('ExcessWaiting').GetValue($null) -ne 400000){throw 'Back-to-back actions must reserve exactly 5M and defer only the overflow'}
$saved=$food.GetMethod('Save').Invoke($null,@())
$food.GetMethod('PrepareFreshSession').Invoke($null,@()) | Out-Null
$food.GetMethod('Restore').Invoke($null,[object[]]@([string]$saved)) | Out-Null
if($food.GetProperty('PendingAdd').GetValue($null) -ne 4000000 -or $food.GetProperty('ExcessWaiting').GetValue($null) -ne 400000){throw 'Pending burst changed after restart'}
Write-Output 'PASS: near left/right rain, grounded focus, edge safety, 4x100K + 1M exact local allocation, 5M overflow and saved burst.'
$measurements | ConvertTo-Json -Compress | Write-Output
