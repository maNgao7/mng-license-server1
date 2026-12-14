param([Parameter(Mandatory=$true)][string]$GameRoot)
$ErrorActionPreference='Stop'
$a=[Reflection.Assembly]::LoadFrom((Join-Path $GameRoot 'TikMnG.Ant.dll'))
$food=$a.GetType('TikMnG.Ant.AntNativeFood',$true)
$game=$a.GetType('TikMnG.Ant.AntGame',$true)
$digest=$a.GetType('TikMnG.Ant.AntDigestion',$true)
$progress=$a.GetType('TikMnG.Ant.AntProgression',$true)
$flags=[Reflection.BindingFlags]'Static,NonPublic'
$capacity=$food.GetField('FieldCapacity').GetRawConstantValue()
$start=$food.GetField('StartFruit').GetRawConstantValue()
$volumeType=$a.GetType('TikMnG.Ant.AntFruitVolume',$true)
$rise=$volumeType.GetField('Rise').GetRawConstantValue()
$extent=$volumeType.GetField('ModelExtent').GetRawConstantValue()
if($extent -lt .24 -or $extent -gt .26){throw 'The single model size must be about one-third smaller than in 0.1.20'}
if($capacity -ne 5000000 -or $start -ne 1000000){throw 'A new garden needs one million individual fruits and five million capacity'}
$gardenHalf=32.94*$volumeType.GetField('GardenWidthFactor').GetRawConstantValue()
$outer=$volumeType.GetField('OuterRadius').GetRawConstantValue()
if(($outer+$extent+2.2) -gt $gardenHalf){throw 'The outside fruit and its clearance must fit inside the expanded fence'}
foreach($level in 0,100,500){
 $game.GetField('Level').SetValue($null,[int]$level)
 $digest.GetMethod('Reset').Invoke($null,@()) | Out-Null
 $food.GetMethod('PrepareFreshSession').Invoke($null,@()) | Out-Null
 $v=$food.GetField('volume',$flags).GetValue($null)
 if($level -eq 0){
  $sum=0L;$maxHeight=0;$surfaceColumns=0
  for($c=0;$c -lt $v.Columns;$c++){
   $h=$v.Height($c);$sum+=$h;$maxHeight=[Math]::Max($h,$maxHeight)
   if($h -gt 0){$surfaceColumns++}
  }
  if($surfaceColumns -lt 1 -or $surfaceColumns -gt 500000){throw 'Top surface count must remain bounded below the full five million positions'}
 }
 if($sum -ne $start -or $v.Count -ne $start -or $maxHeight -ge $volumeType.GetField('Stride').GetRawConstantValue()){throw 'Every starting fruit must fit its own position in the compact mound'}
 if($food.GetProperty('Waiting').GetValue($null) -ne 0){throw 'No initial fruit should be in the waiting queue'}
 $col=$v.ClosestColumn(0,-3.66)
 $base=$v.Position($v.Key($col,0))
 $aboveBase=$v.Position($v.Key($col,1))
 if([Math]::Abs($base.Y-$rise/2) -gt .001 -or [Math]::Abs($aboveBase.Y-$base.Y-$rise) -gt .001){throw 'Stacked fruits must sit on the ground or the layer below with no random height gaps'}
 $insideSlot=$v.Key($col,[int][Math]::Floor($v.Height($col)/2.0))
 $inside=$v.Position($insideSlot)
 if(!$v.Contains($insideSlot) -or $v.IsExposed($insideSlot)){throw 'An occupied deep interior fruit must not be exposed'}
 if(@($v.ExposedNear($inside,[float].25)).Count -ne 0){throw 'A small search inside the mound must not return edible targets'}
 $topSlot=$v.Key($col,$v.Height($col)-1)
 if(!$v.IsExposed($topSlot)){throw 'The top fruit must be exposed'}
 $top=$v.Position($topSlot)
 $above=[Activator]::CreateInstance($a.GetType('TikMnG.Ant.V3'),[object[]]@([float]$top.X,[float]($top.Y+1),[float]$top.Z))
 if(@($v.ExposedNear($above,[float]2)) -notcontains $topSlot){throw 'Airborne surface collection must find the exposed top fruit'}
 $taken=[Math]::Min(15,$v.Height($col)-2)
 for($i=0;$i -lt $taken;$i++){
  $slot=$v.Key($col,$v.Height($col)-1)
  $amount=$food.GetMethod('Take',$flags).Invoke($null,[object[]]@([int]$slot,[int]500,[bool]$true,[bool]$true))
  if($amount -ne 1 -or $v.Contains($slot)){throw 'One mouthful must remove exactly one complete fruit slot'}
  if($food.GetMethod('Take',$flags).Invoke($null,[object[]]@([int]$slot,[int]500,[bool]$true,[bool]$true)) -ne 0){throw 'Removed fruit cannot count a second time'}
  if($i -eq 0){
   $newTop=$v.Key($col,$v.Height($col)-1)
   if(!$v.IsExposed($newTop) -or @($v.ExposedNear($v.Position($newTop),[float].15)) -notcontains $newTop){throw 'Taking one top fruit must expose the next occupied slot'}
   if($v.IsExposed($slot)){throw 'A removed top slot must not remain exposed'}
  }
 }
 if($digest.GetProperty('Stored').GetValue($null) -ne $taken -or $v.Count -ne ($start-$taken) -or $food.GetProperty('LogicalRemaining').GetValue($null) -ne ($start-$taken)){throw 'Positioned fruit, counter and stomach must agree'}
 if($maxHeight*$rise -gt 20){throw 'Mound must remain broad rather than a tall column'}
 $slot=$v.AddOne($v.RainColumn(1))
 if($slot -lt 0 -or $v.Count -ne ($start-$taken+1)){throw 'A new fruit must occupy one vacancy, never gain a weight'}
}
$v=[Activator]::CreateInstance($volumeType,[object[]]@([long]$capacity))
$col=$v.ClosestColumn(0,-3.66)
$oldHeight=$v.Height($col)
$oldCount=$v.Count
$removed=$v.RemoveTop($col,$oldHeight)
foreach($neighbour in $v.Neighbours($col)){
 if($v.VisibleStart($neighbour) -ne 0){throw 'A deep removed column must expose resident fruit on every neighbouring side, independent of viewing distance'}
}
$source=@($v.Neighbours($col))[0]
if(!$v.SlideOne($source,$col) -or $v.Count -ne $oldCount-$removed -or $v.Height($col) -ne 1){throw 'Slope settling must move one individual fruit without changing the count'}
$refilled=$v.RefillColumn($col,128)
if($refilled -ne $oldHeight-1 -or $v.Height($col) -ne $oldHeight -or $v.Count -ne $oldCount-1){throw 'Batch refill must restore exactly the vacant individual slots'}
if($progress.GetMethod('BiteInterval').Invoke($null,[object[]]@([int]500)) -ge $progress.GetMethod('BiteInterval').Invoke($null,[object[]]@([int]0))){throw 'Growth must increase cadence rather than bite size'}
$flight=$a.GetType('TikMnG.Ant.AntFlight',$true)
if($progress.GetMethod('BiteAmount').Invoke($null,[object[]]@([int]500)) -le $progress.GetMethod('BiteAmount').Invoke($null,[object[]]@([int]0))){throw 'Growth must increase parallel single-fruit stream'}
if($flight.GetField('VerticalSpeed',$flags).GetRawConstantValue() -gt 10){throw 'Vertical flight must be slower than the old 24'}
Write-Output "PASS: $start initial positions, $capacity field cap, zero starting queue; one fruit per mouthful at 0/100/500; hidden interior rejected, exact refill. Actual-size top fruits $surfaceColumns, max stack $maxHeight."
