param([Parameter(Mandatory=$true)][string]$GameRoot)
$ErrorActionPreference='Stop'
$a=[Reflection.Assembly]::LoadFrom((Join-Path $GameRoot 'TikMnG.Ant.dll'))
$rain=$a.GetType('TikMnG.Ant.AntRainRules',$true)
$v3=$a.GetType('TikMnG.Ant.V3',$true)
$flight=$a.GetType('TikMnG.Ant.AntFlightRules',$true)
$centres=[Collections.Generic.HashSet[string]]::new()
for($wave=1;$wave -le 64;$wave++){
 $focus=$rain.GetMethod('Focus').Invoke($null,[object[]]@([uint32]$wave,[float]0))
 if([math]::Sqrt($focus.X*$focus.X+($focus.Z+3.66)*($focus.Z+3.66)) -gt 32.001){throw 'Rain focus escaped the central garden area'}
 $null=$centres.Add(('{0:F1},{1:F1}' -f $focus.X,$focus.Z))
 foreach($landing in @(@(-150,0,-120),@(150,20,120))){
  $end=[Activator]::CreateInstance($v3,[object[]]@([float]$landing[0],[float]$landing[1],[float]$landing[2]))
  $start=$rain.GetMethod('Start').Invoke($null,[object[]]@($focus,$end,[float]10,[int]$wave))
  if([math]::Sqrt([math]::Pow($start.X-$focus.X,2)+[math]::Pow($start.Z-$focus.Z,2)) -gt 18.001){throw 'Rain followed a remote landing slot instead of its central shower'}
  if($start.Y -lt [math]::Max(10,$end.Y)+3.999){throw 'Rain must begin above the surface and land under gravity'}
 }
}
if($centres.Count -lt 60){throw 'Independent showers did not select varied central positions'}
$keep=$flight.GetMethod('KeepHover')
if(!$keep.Invoke($null,[object[]]@($true,$true,$true,$true,[float]0))){throw 'An active latched flight must survive a control interruption'}
foreach($state in @(@($false,$true,$true,$true,0),@($true,$false,$true,$true,0),@($true,$true,$false,$true,0),@($true,$true,$true,$false,0),@($true,$true,$true,$true,1))){
 if($keep.Invoke($null,[object[]]@([bool]$state[0],[bool]$state[1],[bool]$state[2],[bool]$state[3],[float]$state[4]))){throw 'Inactive or restricted flight was sustained'}
}
Write-Output 'PASS: 64 varied central showers; distant landing slots never move the emitter; active hover survives interruption without reviving landed or restricted flight.'
