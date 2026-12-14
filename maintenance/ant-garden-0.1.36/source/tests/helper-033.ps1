param([Parameter(Mandatory=$true)][string]$GameRoot)
$ErrorActionPreference='Stop'
$a=[Reflection.Assembly]::LoadFrom((Join-Path $GameRoot 'TikMnG.Ant.dll'))
$food=$a.GetType('TikMnG.Ant.AntNativeFood',$true)
$game=$a.GetType('TikMnG.Ant.AntGame',$true)
$progress=$a.GetType('TikMnG.Ant.AntProgression',$true)
$v3=$a.GetType('TikMnG.Ant.V3',$true)
$searchType=$a.GetType('TikMnG.Ant.AntNativeFood+HelperTargetSearch',$true)
$flags=[Reflection.BindingFlags]'Static,NonPublic'
function Vec([float]$x,[float]$y,[float]$z){[Activator]::CreateInstance($v3,[object[]]@($x,$y,$z))}
function Search($search,$garden,$center,[int]$budget=2048,$valid=$null,$clock=$null){
 $arguments=[object[]]@($garden,$center,[float]0.75,[int]$budget,$valid,$clock,[int]-1)
 $found=$searchType.GetMethod('Find').Invoke($search,$arguments)
 if($search.Visited -gt [Math]::Min(2048,[Math]::Max(0,$budget))){throw 'Helper target search exceeded its column budget'}
 if($found -and !$garden.Contains([int]$arguments[6])){throw 'Helper chose an empty fruit slot'}
 [pscustomobject]@{Found=$found;Slot=[int]$arguments[6];Visits=$search.Visited}
}
function FindAcrossSlices($search,$garden,$center){
 $attempts=[int][Math]::Ceiling($garden.Columns/1920.0)+2
 for($i=0;$i -lt $attempts;$i++){$result=Search $search $garden $center;if($result.Found){return $result}}
 throw 'Persistent bounded search failed to cross an empty region to occupied fruit'
}
$garden=[Activator]::CreateInstance($a.GetType('TikMnG.Ant.AntFruitVolume',$true),[object[]]@([long]0))
$remote=$garden.ClosestColumn([float]64,[float]30)
if($garden.RefillColumn($remote,1) -ne 1){throw 'Sparse helper fixture could not add its one real fruit'}
$remoteSlot=$garden.Key($remote,0)
$center=Vec -90 0 -80
$search=[Activator]::CreateInstance($searchType,[object[]]@([int]0))
$zero=Search $search $garden $center 0
if($zero.Found -or $zero.Visits -ne 0){throw 'A zero-budget search did work or invented a target'}
$expired=[Diagnostics.Stopwatch]::StartNew()
while($expired.Elapsed.TotalMilliseconds -lt 4){}
$blocked=Search $search $garden $center 2048 $null $expired
if($blocked.Found -or $blocked.Visits -ne 0){throw 'An expired shared 3ms budget still scanned helper targets'}
$result=FindAcrossSlices $search $garden $center
if($result.Slot -ne $remoteSlot -or $garden.Count -ne 1){throw 'Searching changed fruit count or selected a phantom fallback'}
$underfoot=$garden.ClosestColumn([float]0,[float]-3.66)
$null=$garden.RefillColumn($underfoot,1)
$feet=$garden.Position($garden.Key($underfoot,0));$feet.Y=0
$search=[Activator]::CreateInstance($searchType,[object[]]@([int]0))
$foundOnward=$false
for($i=0;$i -lt [Math]::Ceiling($garden.Columns/1920.0)+2;$i++){
 $result=Search $search $garden $feet
 if($result.Found -and $result.Slot -eq $remoteSlot){$foundOnward=$true;break}
}
if(!$foundOnward){throw 'Underfoot fruit parked a helper instead of permitting onward roaming'}
$null=$garden.RemoveTop($underfoot,1)
$null=$garden.RemoveTop($remote,1)
$empty=Search $search $garden $feet
if($empty.Found -or $empty.Slot -ne -1 -or $empty.Visits -ne 0){throw 'An empty garden must have no target, no fake column and no scan'}
$null=$garden.RefillColumn($remote,1)
$again=FindAcrossSlices $search $garden $feet
if($again.Slot -ne $remoteSlot){throw 'A waiting helper failed to resume when new fruit arrived'}

# Native-free readiness: camera is deliberately absent. Real shown/exposed
# fruit is eligible; hidden, falling and rain-reserved fruit is not.
$volumeField=$food.GetField('volume',$flags);$oldVolume=$volumeField.GetValue($null)
$frameField=$food.GetField('currentFrame',$flags);$oldFrame=$frameField.GetValue($null)
$slotIds=$food.GetField('slotIds',$flags).GetValue($null)
$shown=$food.GetField('shownAt',$flags).GetValue($null)
$rain=$food.GetField('rainFloor',$flags).GetValue($null)
$falling=$food.GetField('falling',$flags).GetValue($null)
$fakeId=987654321
try{
 $volumeField.SetValue($null,$garden);$frameField.SetValue($null,[int]12)
 $slotIds.Add([int]$remoteSlot,[int]$fakeId);$shown.Add([int]$fakeId,[int]10)
 $ready=$food.GetMethod('IsHelperTargetValid')
 if(!$ready.Invoke($null,@([int]$remoteSlot))){throw 'An off-camera ready fruit was rejected as a helper target'}
 $shown[$fakeId]=11
 if($ready.Invoke($null,@([int]$remoteSlot))){throw 'A fruit shown less than two frames ago became edible'}
 $shown[$fakeId]=10;$rain.Add([int]$remote,[int]0)
 if($ready.Invoke($null,@([int]$remoteSlot))){throw 'A rain-reserved column became a helper target'}
 $rain.Remove([int]$remote)|Out-Null
 $fallType=$a.GetType('TikMnG.Ant.AntNativeFood+Fall',$true)
 $falling.Add([int]$fakeId,[Activator]::CreateInstance($fallType,$true))
 if($ready.Invoke($null,@([int]$remoteSlot))){throw 'A falling fruit became a helper target'}
 $falling.Remove([int]$fakeId)|Out-Null
 $arguments=[object[]]@($feet,[float]36,[int]256,[int]0,$expired,(Vec 0 0 0))
 if($food.GetMethod('EatHelperTargets').Invoke($null,$arguments) -ne 0 -or $garden.Count -ne 1){throw 'An expired budget consumed fruit or entered native intake'}
 $shown.Remove([int]$fakeId)|Out-Null
 if($ready.Invoke($null,@([int]$remoteSlot))){throw 'An unshown fruit became an edible helper target'}
}finally{
 $slotIds.Remove([int]$remoteSlot)|Out-Null;$shown.Remove([int]$fakeId)|Out-Null
 $rain.Remove([int]$remote)|Out-Null;$falling.Remove([int]$fakeId)|Out-Null
 $volumeField.SetValue($null,$oldVolume);$frameField.SetValue($null,$oldFrame)
}

$step=$game.GetMethod('HelperStep')
$helperRules=$a.GetType('TikMnG.Ant.AntHelperRules',$true)
foreach($altitude in @(2,100,300)){
 $owner=Vec 8 $altitude -80
 for($i=0;$i -lt 64;$i++){
  $offset=$helperRules.GetMethod('SpawnOffset').Invoke($null,@([int]$i))
  $spawn=$helperRules.GetMethod('SpawnAt').Invoke($null,@($owner,$offset,[float]2))
  $distance=[Math]::Sqrt([Math]::Pow($spawn.X-$owner.X,2)+[Math]::Pow($spawn.Y-$owner.Y,2)+[Math]::Pow($spawn.Z-$owner.Z,2))
  if($distance -gt 10){throw 'A helper must spawn within ten metres even when the owner is flying'}
  if($altitude -gt 10 -and $spawn.Y -ne $owner.Y){throw 'A flying owner helper teleported to the distant ground instead of falling naturally'}
 }
}
foreach($fps in @(30,60,144)){
 $position=Vec 0 2 0;$speed=[float]0
 for($i=0;$i -lt 2*$fps;$i++){
  $arguments=[object[]]@($position,(Vec 20 200 0),$true,[float]2,[float](1.0/$fps),[int]0,$speed)
  $position=$step.Invoke($null,$arguments);$speed=[float]$arguments[6]
  if([Math]::Abs($position.Y-2) -gt 0.001){throw 'Helper flew toward fruit altitude instead of walking on ground'}
 }
 if([Math]::Abs($position.X-8) -gt 0.01){throw 'Helper roaming speed changed with frame rate'}
 # No target is a timed wait, with no stale-target movement for the next 60s.
 for($i=0;$i -lt 60*$fps;$i++){
  $arguments=[object[]]@($position,(Vec 99 200 99),$false,[float]2,[float](1.0/$fps),[int]0,$speed)
  $position=$step.Invoke($null,$arguments);$speed=[float]$arguments[6]
 }
 if([Math]::Abs($position.X-8) -gt 0.01 -or $position.Z -ne 0){throw 'A helper without fruit walked toward its stale target'}
}
$position=Vec 0 4 0;$speed=[float]0;$priorY=$position.Y
for($i=0;$i -lt 90;$i++){
 $arguments=[object[]]@($position,(Vec 0 99 0),$false,[float]0,[float](1.0/60),[int]0,$speed)
 $position=$step.Invoke($null,$arguments);$speed=[float]$arguments[6]
 if($position.Y -gt $priorY -or $position.Y -lt 0){throw 'A cleared patch must let the helper fall naturally and stop on ground'}
 if($i -eq 0 -and ($position.Y -le 3.9 -or $position.Y -ge 4)){throw 'Ground clearing teleported the helper or left it hovering'}
 $priorY=$position.Y
}
if($position.Y -ne 0){throw 'Helper did not settle on cleared ground'}
if($progress.GetField('DefaultHelperSeconds').GetRawConstantValue() -ne 60){throw 'Helper default lifetime must remain 60 seconds'}
foreach($level in @(0,20,500)){
 $normal=$progress.GetMethod('HelperRateFor').Invoke($null,@([int]$level,$false))
 $big=$progress.GetMethod('HelperRateFor').Invoke($null,@([int]$level,$true))
 if($big -le $normal){throw 'Independent big helper strength was lost'}
}
Write-Output 'PASS: bounded occupied search crosses cleared patches, prefers onward roaming, resumes after no-target wait; off-camera readiness, shared 3ms intake stop, <=10m spawn for flying owners, ground motion/gravity and unchanged 60s/default helper levels. Native consume/render/LIVE not run.'
