param([string]$GameRoot=(Join-Path (Split-Path -Parent (Split-Path -Parent $PSScriptRoot)) 'game'))
$ErrorActionPreference='Stop'
$assembly=[Reflection.Assembly]::LoadFrom((Join-Path $GameRoot 'TikMnG.Ant.dll'))
$arguments=[object[]]@($null,$null)
$assembly.GetType('TikMnG.Ant.RemovalWave',$true).GetMethod('Build').Invoke($null,$arguments) | Out-Null
$vertices=[float[]]$arguments[0];$triangles=[int[]]$arguments[1]
$normals=New-Object 'double[]' ($vertices.Length/3)
for($i=0;$i -lt $triangles.Length;$i+=3){
 $p=$triangles[$i]*3;$q=$triangles[$i+1]*3;$r=$triangles[$i+2]*3
 $ax=$vertices[$q]-$vertices[$p];$az=$vertices[$q+2]-$vertices[$p+2]
 $bx=$vertices[$r]-$vertices[$p];$bz=$vertices[$r+2]-$vertices[$p+2]
 $up=$az*$bx-$ax*$bz
 if([double]::IsNaN($up) -or $up -le 0.000001){throw 'Removal wave has an inverted or degenerate face'}
 foreach($index in @($triangles[$i],$triangles[$i+1],$triangles[$i+2])){$normals[$index]+=$up}
}
if(@($normals|Where-Object {$_ -le 0.000001}).Count){throw 'Removal wave vertex normals cancel'}
$field=$assembly.GetType('TikMnG.Ant.AntFruitField',$true)
$vector=$assembly.GetType('TikMnG.Ant.V3',$true)
$center=[Activator]::CreateInstance($vector,[object[]]@([single]0,[single]0,[single]0))
$field.GetMethod('Reset').Invoke($null,@()) | Out-Null
$field.GetMethod('Initialize').Invoke($null,[object[]]@($center,[single]1)) | Out-Null
$cursor=$field.GetField('effectCursor',[Reflection.BindingFlags]'Static,NonPublic')
$before=$cursor.GetValue($null)
$eaten=$field.GetMethod('Eat').Invoke($null,[object[]]@($center,[single]1,[int]5))
if($eaten -lt 1 -or $cursor.GetValue($null) -ne $before){throw 'Normal eating must not create the large removal wave'}
Write-Output 'PASS: finite upward wave normals; walking/eating does not spawn removal waves'
$verts=[Collections.Generic.List[single]]::new();$faces=[Collections.Generic.List[int]]::new()
$field.GetMethod('Octa',[Reflection.BindingFlags]'Static,NonPublic').Invoke($null,[object[]]@($verts,$faces,$center,[single]1)) | Out-Null
for($i=0;$i -lt $faces.Count;$i+=3){$a=$faces[$i]*3;$b=$faces[$i+1]*3;$c=$faces[$i+2]*3;$ax=$verts[$b]-$verts[$a];$ay=$verts[$b+1]-$verts[$a+1];$az=$verts[$b+2]-$verts[$a+2];$bx=$verts[$c]-$verts[$a];$by=$verts[$c+1]-$verts[$a+1];$bz=$verts[$c+2]-$verts[$a+2];$nx=$ay*$bz-$az*$by;$ny=$az*$bx-$ax*$bz;$nz=$ax*$by-$ay*$bx;$cx=($verts[$a]+$verts[$b]+$verts[$c])/3;$cy=($verts[$a+1]+$verts[$b+1]+$verts[$c+1])/3;$cz=($verts[$a+2]+$verts[$b+2]+$verts[$c+2])/3;if($nx*$cx+$ny*$cy+$nz*$cz -le 0){throw 'Fruit faces must point outward; jumping must not reveal inverted surfaces'}}
Write-Output 'PASS: fruit mesh normals face outward on every triangle'
