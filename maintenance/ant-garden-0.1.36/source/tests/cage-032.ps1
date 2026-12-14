param([Parameter(Mandatory=$true)][string]$GameRoot)
$ErrorActionPreference='Stop'
# Invoked by main's selected Nx target after its build. No native game required.
$assembly=[Reflection.Assembly]::LoadFrom((Join-Path $GameRoot 'TikMnG.Ant.dll'))
$rules=$assembly.GetType('TikMnG.Ant.AntCageRules',$true)
$visual=$assembly.GetType('TikMnG.Ant.AntCageVisual',$true)
$v3=$assembly.GetType('TikMnG.Ant.V3',$true)
$privateStatic=[Reflection.BindingFlags]'Static,NonPublic'
function Vec([float]$x,[float]$y,[float]$z){[Activator]::CreateInstance($v3,[object[]]@($x,$y,$z))}
function Rule([string]$name,[object[]]$arguments){$rules.GetMethod($name).Invoke($null,$arguments)}
function Near([float]$a,[float]$b,[string]$message){if([math]::Abs($a-$b) -gt .002){throw $message}}
function Same($a,$b,[string]$message){foreach($axis in @('X','Y','Z')){Near $a.$axis $b.$axis $message}}
function Finite($p){foreach($axis in @('X','Y','Z')){if([float]::IsNaN($p.$axis) -or [float]::IsInfinity($p.$axis)){throw 'Non-finite cage result'}}}
$origin=Vec 11 25 -16
$bounds=Vec 1.4 1.1 3.2
$offset=Vec .3 .8 -.6
$size=Rule FitSize @($bounds,$offset)
$center=Rule CageCenter @($origin,$size,$bounds,$offset)
$limits=Rule CalculateLimits @($origin,$size,$bounds,$offset)
Near $limits.Minimum.Y ($origin.Y-.08) 'Floor must stay relative to the captured ROOT, not cage Center'
if($limits.Maximum.Y -lt $origin.Y+.49){throw 'There is no room below the roof'}
if($limits.Maximum.X-$origin.X -lt .74 -or $limits.Maximum.Z-$origin.Z -lt .74){throw 'The ant cannot walk within its cage'}
$inside=Vec 11.2 25.2 -16.25
Same (Rule ClampPrisonPosition @($inside,$origin,$size,$bounds,$offset)) $inside 'Inside movement was reset to origin'
Same (Rule ClampPrisonPosition @($origin,$origin,$size,$bounds,$offset)) $origin 'Initial root shifted toward the mesh center'
Same (Rule ClampPrisonPosition @((Vec 999 999 -999),$origin,$size,$bounds,$offset)) (Vec $limits.Maximum.X $limits.Maximum.Y $limits.Minimum.Z) 'XYZ overshoot escaped a wall, floor or roof'
Same (Rule ClampPrisonPosition @((Vec -999 -999 999),$origin,$size,$bounds,$offset)) (Vec $limits.Minimum.X $limits.Minimum.Y $limits.Maximum.Z) 'Opposite XYZ overshoot escaped the cage'
Same (Rule ClampPrisonPosition @((Vec 11 25.1 -16),$origin,$size,$bounds,$offset)) (Vec 11 25.1 -16) 'Native descent inside the cage was pinned'
Finite (Rule ClampPrisonPosition @((Vec ([float]::NaN) ([float]::PositiveInfinity) ([float]::NegativeInfinity)),$origin,$size,$bounds,$offset))

# The asymmetric belly may rotate at any boundary without crossing a metal wall.
$frame=Rule FrameThickness @($size)
foreach($rootX in @($limits.Minimum.X,$limits.Maximum.X)){
 foreach($rootZ in @($limits.Minimum.Z,$limits.Maximum.Z)){
  for($angle=0;$angle -lt 360;$angle+=15){
   $sin=[math]::Sin($angle*[math]::PI/180);$cos=[math]::Cos($angle*[math]::PI/180)
   foreach($sx in @(-1,1)){foreach($sz in @(-1,1)){
    $x=$offset.X+$sx*$bounds.X*.5;$z=$offset.Z+$sz*$bounds.Z*.5
    $worldX=$rootX+$x*$cos-$z*$sin;$worldZ=$rootZ+$x*$sin+$z*$cos
    if([math]::Abs($worldX-$center.X) -gt $size.X*.5-$frame+.002 -or [math]::Abs($worldZ-$center.Z) -gt $size.Z*.5-$frame+.002){throw 'Turning belly crossed a wall'}
   }}
  }
 }
}
Near ($limits.Minimum.Y+$offset.Y-$bounds.Y*.5) ($center.Y-$size.Y*.5+$frame) 'Feet crossed the initial floor'
if($limits.Maximum.Y+$offset.Y+$bounds.Y*.5 -gt $center.Y+$size.Y*.5-$frame+.002){throw 'Body crossed roof'}
$grownBounds=Vec 8.4 6.6 19.2;$grownOffset=Vec 1.8 4.8 -3.6
$grownSize=Rule FitSize @($grownBounds,$grownOffset)
$grown=Rule CalculateLimits @($origin,$grownSize,$grownBounds,$grownOffset)
Near (($grown.Minimum.X+$grown.Maximum.X)*.5) $origin.X 'Growth moved the root anchor X'
Near (($grown.Minimum.Z+$grown.Maximum.Z)*.5) $origin.Z 'Growth moved the root anchor Z'
Near $grown.Minimum.Y $limits.Minimum.Y 'Growth moved the relative floor'
if($grownSize.X -le $size.X -or $grownSize.Y -le $size.Y -or $grownSize.Z -le $size.Z){throw 'Cage did not fit growth'}
foreach($scale in @(.1,1,25,130)){
 $s=Rule Size @((Vec $scale $scale $scale));Finite $s
 if($s.X -le $scale -or $s.Y -le $scale -or $s.Z -le $scale){throw 'Legacy fitted-size API clips body'}
}
Finite (Rule Size @((Vec ([float]::NaN) ([float]::PositiveInfinity) -5)))

# Exercise the exact main-facing method without creating any native object.
$rootField=$visual.GetField('root',$privateStatic);$visibleField=$visual.GetField('visible',$privateStatic)
$minField=$visual.GetField('<MinPosition>k__BackingField',$privateStatic);$maxField=$visual.GetField('<MaxPosition>k__BackingField',$privateStatic)
$saved=@($rootField.GetValue($null),$visibleField.GetValue($null),$minField.GetValue($null),$maxField.GetValue($null))
try{
 Same ($visual.GetMethod('ClampPosition').Invoke($null,@($inside))) $inside 'Inactive cage modified movement'
 $rootField.SetValue($null,[IntPtr]1);$visibleField.SetValue($null,$true);$minField.SetValue($null,$limits.Minimum);$maxField.SetValue($null,$limits.Maximum)
 Same ($visual.GetMethod('ClampPosition').Invoke($null,@($inside))) $inside 'Public ClampPosition blocked inside movement'
 Same ($visual.GetMethod('ClampPosition').Invoke($null,@((Vec 999 999 -999)))) (Vec $limits.Maximum.X $limits.Maximum.Y $limits.Minimum.Z) 'Public ClampPosition failed XYZ limits'
}finally{
 $rootField.SetValue($null,$saved[0]);$visibleField.SetValue($null,$saved[1]);$minField.SetValue($null,$saved[2]);$maxField.SetValue($null,$saved[3])
}

# Same bounded, non-degenerate native mesh topology at every supported body size.
$geometry=$visual.GetMethod('BuildGeometry',$privateStatic)
$maxVertices=$visual.GetField('MaxVertices').GetRawConstantValue();$maxTriangles=$visual.GetField('MaxTriangles').GetRawConstantValue()
$vertexCount=0;$triangleCount=0
foreach($s in @($size,$grownSize,(Rule Size @((Vec .1 .1 .1))),(Rule Size @((Vec 130 130 130))))){
 $arguments=[object[]]@($s,$null,$null);$geometry.Invoke($null,$arguments)|Out-Null
 [float[]]$vertices=$arguments[1];[int[]]$indices=$arguments[2];$count=$vertices.Length/3
 if($vertices.Length%3 -ne 0 -or $indices.Length%3 -ne 0 -or $count -gt $maxVertices -or $indices.Length/3 -gt $maxTriangles){throw 'Cage exceeded native mesh budget'}
 if($vertexCount -and ($count -ne $vertexCount -or $indices.Length/3 -ne $triangleCount)){throw 'Growth changed topology or draw budget'}
 $vertexCount=$count;$triangleCount=$indices.Length/3
 foreach($n in $vertices){if([float]::IsNaN($n) -or [float]::IsInfinity($n)){throw 'Invalid cage vertex'}}
 foreach($index in $indices){if($index -lt 0 -or $index -ge $count){throw 'Cage triangle has an invalid index'}}
 for($i=0;$i -lt $indices.Length;$i+=3){
  $a=$indices[$i]*3;$b=$indices[$i+1]*3;$c=$indices[$i+2]*3
  $ax=$vertices[$b]-$vertices[$a];$ay=$vertices[$b+1]-$vertices[$a+1];$az=$vertices[$b+2]-$vertices[$a+2]
  $bx=$vertices[$c]-$vertices[$a];$by=$vertices[$c+1]-$vertices[$a+1];$bz=$vertices[$c+2]-$vertices[$a+2]
  $nx=$ay*$bz-$az*$by;$ny=$az*$bx-$ax*$bz;$nz=$ax*$by-$ay*$bx
  if($nx*$nx+$ny*$ny+$nz*$nz -le 1e-20){throw 'Degenerate cage triangle'}
 }
}
Write-Output "PASS: fixed-root XYZ walls/floor/roof, free interior movement, turning belly, growth, inactive release; bounded cage mesh $vertexCount vertices / $triangleCount triangles. No native visual or LIVE claim."
