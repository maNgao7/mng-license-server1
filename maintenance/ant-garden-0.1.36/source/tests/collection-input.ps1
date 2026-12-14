param([Parameter(Mandatory=$true)][string]$GameRoot)
$ErrorActionPreference='Stop'
$assembly=[Reflection.Assembly]::LoadFrom((Join-Path $GameRoot 'TikMnG.Ant.dll'))
$rules=$assembly.GetType('TikMnG.Ant.AntInteractionRules',$true).GetMethod('CanCollect')
function Collect([bool]$focus,[bool]$control,[bool]$menu,[bool]$blocked,[int]$slot,[bool]$pickup,[bool]$bite,[bool]$vacuum,[int]$free=100){$rules.Invoke($null,[object[]]@($true,$focus,$control,$menu,$blocked,$slot,$pickup,$bite,$vacuum,$free))}
foreach($slot in 0,1,2){if(Collect $true $true $false $false $slot $false $false $false){throw 'Idle ant must never collect nearby fruit'}}
if(!(Collect $true $true $false $false 0 $true $false $false)){throw 'Mode one pickup'}
if(!(Collect $true $true $false $false 1 $false $false $true)){throw 'Mode two vacuum'}
if((Collect $false $true $false $false 0 $true $false $false) -or (Collect $true $true $true $false 0 $true $false $false) -or (Collect $true $false $false $false 1 $false $false $true) -or (Collect $true $true $false $true 1 $false $false $true) -or (Collect $true $true $false $false 1 $false $false $true 0)){throw 'Focus, menu, prison, block or full belly must stop collection'}
$field=$assembly.GetType('TikMnG.Ant.AntFruitField',$true)
$field.GetMethod('Reset').Invoke($null,@()) | Out-Null
$field.GetMethod('Add').Invoke($null,@([int]100)) | Out-Null
$queue=$field.GetMethod('ApplyQueues',[Reflection.BindingFlags]'Static,NonPublic')
$queue.Invoke($null,@()) | Out-Null
$field.GetMethod('Remove').Invoke($null,@([int]40)) | Out-Null
$queue.Invoke($null,@()) | Out-Null
$field.GetMethod('EatAny').Invoke($null,@([int]10)) | Out-Null
if($field.GetProperty('Remaining').GetValue($null) -ne 1000050 -or $field.GetProperty('Eaten').GetValue($null) -ne 10){throw 'Remaining fruit must equal actual add/remove/eat operations'}
$before=[long]$field.GetProperty('Remaining').GetValue($null)
$field.GetMethod('ReserveNative').Invoke($null,@([int]0)) | Out-Null
if($field.GetProperty('Remaining').GetValue($null) -ne $before){throw 'Binding a visible native fruit must not add a second fruit'}
if($field.GetMethod('EatNative').Invoke($null,@([int]0)) -ne 1 -or $field.GetProperty('Remaining').GetValue($null) -ne $before-1){throw 'One visible native fruit must remove exactly one unit'}
Write-Output 'PASS: idle never harvests; correct mode input/focus/full gates; exact remaining/add/remove/eat count'
