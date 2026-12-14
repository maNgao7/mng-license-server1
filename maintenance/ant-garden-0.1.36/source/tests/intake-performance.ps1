param([Parameter(Mandatory=$true)][string]$GameRoot)
$ErrorActionPreference='Stop'
$a=[Reflection.Assembly]::LoadFrom((Join-Path $GameRoot 'TikMnG.Ant.dll'))
$buffer=[Activator]::CreateInstance($a.GetType('TikMnG.Ant.AntFoodCandidates'),[object[]]@([int]1536))
$random=[Random]::new(289)
$points=for($i=0;$i -lt 6000;$i++){[pscustomobject]@{Id=$i;Distance=[float]$random.Next(0,10000)}}
$sorted=@($points|Sort-Object Distance,Id)
foreach($limit in @(192,384,1536,0,6)){
 $buffer.Reset($limit)
 foreach($p in $points){$buffer.Offer($p.Id,$p.Distance)}
 $buffer.Offer(-1,[float]::NaN);$buffer.Offer(-2,[float]::PositiveInfinity)
 $buffer.Sort()
 if($buffer.Count -ne $limit){throw 'Nearest candidate buffer changed its bound'}
 for($i=0;$i -lt $limit;$i++){if($buffer.Item($i).Id -ne $sorted[$i].Id){throw 'Bounded selection must match a full nearest-fruit sort exactly'}}
}
$v=[Activator]::CreateInstance($a.GetType('TikMnG.Ant.AntFruitVolume'),[object[]]@([long]3000000))
$check=[Collections.Generic.HashSet[int]]::new()
for($i=0;$i -lt 64;$i++){$c=$random.Next($v.Columns);$null=$v.RemoveTop($c,$random.Next(0,45));$null=$check.Add($c);foreach($n in $v.Neighbours($c)){$null=$check.Add($n)}}
foreach($c in $check){$first=$v.ExposedStart($c);for($l=0;$l -lt $v.Height($c);$l++){if(($l -ge $first) -ne $v.IsExposed($v.Key($c,$l))){throw 'Fast exposed-layer search changed which individual fruit may be eaten'}}}
Write-Output 'PASS: bounded nearest-fruit selection matches full sorting across growing budgets and reset; fast exposed layers match individual visibility after cuts.'
$schedule=$a.GetType('TikMnG.Ant.AntIntakeSchedule').GetMethod('Accrue')
foreach($fps in @(30,60,144)){
 $credit=0d;$spent=0
 for($i=0;$i -lt $fps*3;$i++){$credit=$schedule.Invoke($null,[object[]]@([double]$credit,[float](1d/$fps),[int]198,[float]0.022));$take=[int][math]::Floor($credit);$spent+=$take;$credit-=$take}
 if([math]::Abs(($spent+$credit)-27000) -gt 0.05){throw 'Frame slicing must preserve the nominal intake rate across frame rates'}
}
$paused=$schedule.Invoke($null,[object[]]@([double]0,[float]60,[int]198,[float]0.022))
if($paused -gt 396){throw 'An interrupted frame must not accumulate an unbounded catch-up burst'}
$m=$a.GetType('TikMnG.Ant.AntMoundSurface');$flags=[Reflection.BindingFlags]'Static,NonPublic'
if([math]::Abs(2*$m.GetField('HalfWidth',$flags).GetRawConstantValue()/$m.GetField('Divisions',$flags).GetRawConstantValue()-.4) -gt .0001){throw 'The smaller collision patch must retain its original ground detail'}
Write-Output 'PASS: continuous intake credit preserves growth rates without burst debt; smaller local collider retains 0.4m ground detail.'
$v=[Activator]::CreateInstance($a.GetType('TikMnG.Ant.AntFruitVolume'),[object[]]@([long]1000000))
$point=[Activator]::CreateInstance($a.GetType('TikMnG.Ant.V3'),[object[]]@([float]0,[float]2,[float]-3.66))
$expected=[Collections.Generic.HashSet[int]]::new()
foreach($slot in $v.ExposedNear($point,[float]72)){$null=$expected.Add($slot)}
$actual=[Collections.Generic.List[int]]::new()
$cursor=0;$seen=[Collections.Generic.HashSet[int]]::new()
$span=[int][Math]::Ceiling(72/(.455*.8660254))+2;$total=(2*$span+1)*(2*$span+1);$work=0
$timer=[Diagnostics.Stopwatch]::StartNew()
while($work -lt $total){
 $budget=[Math]::Min(4096,$total-$work)
 $visited=$v.AppendExposedSlice($point,[float]72,[int]$budget,[ref]$cursor,$actual,[float]0)
 if($visited -ne $budget){throw 'Large-area search exceeded or skipped its per-frame column budget'}
 $work+=$visited
}
foreach($slot in $actual){if(!$seen.Add($slot)){throw 'A bounded search returned an individual fruit twice'}}
if(!$expected.SetEquals($seen)){throw 'Bounded outward search must find every exposed fruit in the full 72m sphere'}
Write-Output ('PASS: 72m sliced search covers '+$seen.Count+' visible individual fruits with no duplicates, bounded to 4096 columns per call; total managed traversal '+$timer.ElapsedMilliseconds+'ms.')
