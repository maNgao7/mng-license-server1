param([Parameter(Mandatory=$true)][string]$GameRoot)
$ErrorActionPreference='Stop'
$assembly=[Reflection.Assembly]::LoadFrom((Join-Path $GameRoot 'TikMnG.Ant.dll'))
$food=$assembly.GetType('TikMnG.Ant.AntNativeFood',$true)
$game=$assembly.GetType('TikMnG.Ant.AntGame',$true)
$flags=[Reflection.BindingFlags]'Static,NonPublic'
function Run([string]$name,[object[]]$values=@()){$food.GetMethod($name).Invoke($null,$values)}
function Value([string]$name){$food.GetProperty($name).GetValue($null)}
$capacity=$food.GetField('FieldCapacity').GetRawConstantValue()
$start=$food.GetField('StartFruit').GetRawConstantValue()
$seed=0
Run 'PrepareFreshSession' | Out-Null
Run 'Add' @([int]($capacity-$start)) | Out-Null
if((Value 'ExcessWaiting') -ne 0 -or (Value 'PendingAdd') -ne ($capacity-$start) -or (Value 'LogicalRemaining') -ne $start){throw 'The first two million additions must reserve real field space before anything becomes excess waiting'}
Run 'Add' @([int]1000000) | Out-Null
if((Value 'ExcessWaiting') -ne 1000000){throw 'Waiting begins only beyond the five-million field reservation'}
Run 'PrepareFreshSession' | Out-Null
Run 'Restore' @('{"Version":7,"Remaining":5000000,"Eaten":0,"Add":0,"Remove":0,"Waiting":0,"SeedWaiting":0,"SeedAdd":0}') | Out-Null
Run 'Add' @([int]12000000) | Out-Null
if((Value 'LogicalRemaining') -ne $capacity -or (Value 'Waiting') -ne (12000000 + $seed) -or (Value 'PendingAdd') -ne 0){throw 'Above-cap fruit must wait, never vanish or spawn before consumption'}
if((Value 'ExcessWaiting') -ne 12000000){throw 'Only fruit exceeding the five-million field reservation belongs to waiting'}
$v=$food.GetField('volume',$flags).GetValue($null)
$column=$v.ClosestColumn(0,-3.66)
for($i=0;$i -lt 15;$i++){
 $slot=$v.Key($column,$v.Height($column)-1)
 $food.GetMethod('Take',$flags).Invoke($null,[object[]]@([int]$slot,[int]1,[bool]$false,[bool]$true)) | Out-Null
}
if((Value 'LogicalRemaining') -ne ($capacity-15) -or (Value 'Waiting') -ne (12000000+$seed) -or (Value 'PendingAdd') -ne 15 -or (Value 'Eaten') -ne 15){throw 'Each eaten unit must release exactly one deferred unit into the rain queue'}
if((Value 'ExcessWaiting') -ne 11999985){throw 'Freed field capacity must move waiting fruit immediately into rain'}
$saved=Run 'Save'
Run 'PrepareFreshSession' | Out-Null
Run 'Restore' @([string]$saved) | Out-Null
if((Value 'Waiting') -ne (12000000+$seed) -or (Value 'PendingAdd') -ne 15){throw 'Accepted deferred and in-flight fruit must survive saved-state restore'}
$snapshot=[Activator]::CreateInstance($assembly.GetType('TikMnG.Ant.AntGame+Snapshot',$true))
$snapshot.Schema=2;$snapshot.Field=$saved;$snapshot.Receipts=[string[]]@('already-added')
$game.GetMethod('StartFreshSession',$flags).Invoke($null,[object[]]@($snapshot)) | Out-Null
if((Value 'Waiting') -ne (12000000+$seed) -or (Value 'LogicalRemaining') -ne $start -or (Value 'PendingAdd') -ne 4000000 -or (Value 'ExcessWaiting') -ne 8000000){throw 'Fresh starts must preserve accepted gifts and reserve the available space immediately'}
$receipts=$game.GetField('receipts',$flags).GetValue($null)
if(!$receipts.Contains('already-added')){throw 'Restart must preserve anti-replay receipts together with deferred fruit'}
Run 'Add' @([int]10000000) | Out-Null
if((Value 'Waiting') -ne (22000000+$seed)){throw 'A second real addition must remain independent of the first'}
Write-Output 'PASS: 12M queued without loss; exact eaten-to-rain handoff; saved/reopened pending quantity and receipts; independent next addition'
$batches=$assembly.GetType('TikMnG.Ant.AntWaitingFruit',$true)
$batches.GetMethod('Clear').Invoke($null,@()) | Out-Null
$batches.GetMethod('Add').Invoke($null,[object[]]@([long]12000000,'Deneme katılımcısı',('a'*64),'queue1')) | Out-Null
$saved=Run 'Save';Run 'PrepareFreshSession' | Out-Null
# Expected queue after the second addition is 22M, so an incomplete historic
# presentation cannot invent a sender for the missing quantity.
Run 'Restore' @([string]$saved) | Out-Null
$views=@($batches.GetProperty('Views').GetValue($null))
if(($views | Measure-Object Count -Sum).Sum -ne 22000000){throw 'Queue presentation must preserve exact restored quantity'}
$v=$food.GetField('volume',$flags).GetValue($null)
$seen=[Collections.Generic.HashSet[int]]::new()
$point=[Activator]::CreateInstance($assembly.GetType('TikMnG.Ant.V3'),[object[]]@([float]0,[float]0,[float]-90))
foreach($c in $v.ColumnsOutward($point)){if(!$seen.Add($c)){throw 'Fast removal visits a column twice'}}
if($seen.Count -ne $v.Columns){throw 'Fast removal must reach every column exactly once'}
Write-Output 'PASS: restored waiting presentation totals and fast radial removal traversal'
Run 'PrepareFreshSession' | Out-Null
Run 'Add' @([int]2000000) | Out-Null
$batches.GetMethod('Add').Invoke($null,[object[]]@([long]2000000,'Katılımcı',('a'*64),'queue-photo')) | Out-Null
$saved=Run 'Save';Run 'PrepareFreshSession' | Out-Null;Run 'Restore' @([string]$saved) | Out-Null
$view=@($batches.GetProperty('Views').GetValue($null))[0]
if($view.Count -ne 2000000 -or $view.Sender -ne 'Katılımcı' -or $view.Avatar -ne ('a'*64)){throw 'Waiting sender photo and exact quantity must survive restart'}
$v=$food.GetField('volume',$flags).GetValue($null)
$c=$v.ClosestColumn(0,-65);$old=$v.Height($c)
$other=$v.ClosestColumn(20,-65);$otherHeight=$v.Height($other);$removed=$v.RemoveTop($other,20)
$s=$v.AddRainOne($c)
if($s -lt 0 -or $v.Height($c) -ne $old+1 -or $v.Height($other) -ne ($otherHeight-$removed)){throw 'Rain should occupy its landing column rather than teleport into a distant hole'}
$accepted=0
for($i=0;$i -lt 200;$i++){if($v.AddRainOne($c) -ge 0){$accepted++}}
if($v.Height($c) -gt $old+2){throw 'A rain column must not turn into a tall unsupported fruit tower'}
Write-Output 'PASS: 2M sender/photo queue survives restart; rain uses its selected landing column'
$v=[Activator]::CreateInstance($assembly.GetType('TikMnG.Ant.AntFruitVolume'),@([long]1000000))
$placed=0L;$positive=0;$largest=0
foreach($share in $v.SpreadRefill(100000,$null)){
 if($share.Amount -le 0){continue}
 $placed+=$v.RefillMoundColumn($share.Column,$share.Amount,$share.Extra)
 $positive++
 $largest=[math]::Max($largest,$share.Amount)
}
if($placed -ne 100000 -or $v.Count -ne 1100000 -or $positive -lt 50000 -or $largest -gt 5){throw '100K must be spread across the mound instead of making a column block'}
$point=[Activator]::CreateInstance($assembly.GetType('TikMnG.Ant.V3'),@([float]0,[float]0,[float]-55))
$placed=0L
foreach($share in $v.SpreadRefill(20000,$point)){
 if($share.Amount -le 0){continue}
 $c=$v.ColumnCenter($share.Column)
 if(([math]::Pow($c.X,2)+[math]::Pow($c.Z+55,2)) -gt 32.001*32.001){throw 'Forward mound spilled outside its landing area'}
 $placed+=$v.RefillMoundColumn($share.Column,$share.Amount,$share.Extra)
}
if($placed -ne 20000 -or $v.Count -ne 1120000){throw 'Forward mound did not place all reserved fruit'}
Write-Output 'PASS: 100K interleaved across the central mound; 20K stays in the forward landing area'
