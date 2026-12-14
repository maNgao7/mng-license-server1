param([Parameter(Mandatory=$true)][string]$GameRoot)
$ErrorActionPreference='Stop'
$assembly=[Reflection.Assembly]::LoadFrom((Join-Path $GameRoot 'TikMnG.Ant.dll'))
$game=$assembly.GetType('TikMnG.Ant.AntGame',$true)
$food=$assembly.GetType('TikMnG.Ant.AntNativeFood',$true)
$digest=$assembly.GetType('TikMnG.Ant.AntDigestion',$true)
$snapshot=$assembly.GetType('TikMnG.Ant.AntGame+Snapshot',$true)
$start=$game.GetMethod('StartFreshSession',[Reflection.BindingFlags]'Static,NonPublic')
$prior=[Activator]::CreateInstance($snapshot)
$prior.Schema=2
$prior.Level=19
$prior.Field='{"Version":3,"Remaining":0,"Eaten":5100100,"Add":0,"Remove":0}'
$prior.Stored=4000000L
$prior.DumpRemaining=4000000L
$prior.Pooped=5000000L
$prior.Prison=300
$prior.Receipts=[string[]]@('already-applied','already-applied')
$start.Invoke($null,[object[]]@($prior)) | Out-Null
function CheckFresh {
 if($food.GetProperty('LogicalRemaining').GetValue($null) -ne 1000000 -or $food.GetField('StartFruit').GetRawConstantValue() -ne 1000000 -or $food.GetField('FieldCapacity').GetRawConstantValue() -ne 5000000 -or $food.GetProperty('Eaten').GetValue($null) -ne 0L){throw 'A depleted saved world must open with one million fruits and five million capacity'}
 if($food.GetProperty('Waiting').GetValue($null) -ne 0 -or $food.GetProperty('PendingAdd').GetValue($null) -ne 0){throw 'A clean start must have no artificial waiting or incoming seed fruit'}
 if($game.GetField('Level').GetValue($null) -ne 0 -or $game.GetProperty('PrisonSeconds').GetValue($null) -ne 0){throw 'Prior growth and prison must not leak into the new session'}
 foreach($name in 'Stored','DumpRemaining','Pooped'){if($digest.GetProperty($name).GetValue($null) -ne 0L){throw "Old stomach state leaked: $name"}}
 $receipts=$game.GetField('receipts',[Reflection.BindingFlags]'Static,NonPublic').GetValue($null)
 if($receipts.Count -ne 1 -or !$receipts.Contains('already-applied')){throw 'Fresh gameplay must keep event replay protection'}
}
CheckFresh
$digest.GetMethod('Store').Invoke($null,[object[]]@([int]1000)) | Out-Null
$digest.GetMethod('BeginDump').Invoke($null,@()) | Out-Null
$food.GetMethod('Add').Invoke($null,[object[]]@([int]100)) | Out-Null
$start.Invoke($null,[object[]]@($prior)) | Out-Null
CheckFresh
$progress=$assembly.GetType('TikMnG.Ant.AntProgression',$true)
$before=$digest.GetProperty('Capacity').GetValue($null)
$game.GetField('Level').SetValue($null,[int]3)
if($digest.GetProperty('Capacity').GetValue($null) -ne $before){throw 'Growth must preserve the fixed fifty-thousand fullness threshold'}
if($assembly.GetType('TikMnG.Ant.AntAbilities',$true).GetField('PreferredSlot').GetRawConstantValue() -ne 1){throw 'Start with the second tool'}
Write-Output 'PASS: depleted save and full stomach never carry into a new launch; full-size fresh garden, fixed fifty-thousand capacity, event receipts preserved, second tool default'
