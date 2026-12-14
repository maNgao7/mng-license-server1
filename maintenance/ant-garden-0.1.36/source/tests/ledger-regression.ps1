param([string]$GameRoot=(Join-Path (Split-Path -Parent (Split-Path -Parent $PSScriptRoot)) 'game'))
$ErrorActionPreference='Stop'
$assembly=[Reflection.Assembly]::LoadFrom((Join-Path $GameRoot 'TikMnG.Ant.dll'))
$field=$assembly.GetType('TikMnG.Ant.AntFruitField',$true)
$queue=$field.GetMethod('ApplyQueues',[Reflection.BindingFlags]'Static,NonPublic')
function Run([string]$name,[object[]]$arguments=@()) { return $field.GetMethod($name).Invoke($null,$arguments) }
function Amount { return [long]$field.GetProperty('Remaining').GetValue($null) }
function Drain { 1..8 | ForEach-Object {$queue.Invoke($null,@()) | Out-Null} }
Run 'Reset' | Out-Null
if((Amount) -ne 1000000){throw 'Fresh field must contain one million fruit'}
Run 'Add' @([int]5000) | Out-Null; Drain
if((Amount) -ne 1005000){throw 'Add amount mismatch'}
Run 'Remove' @([int]7000) | Out-Null; Drain
if((Amount) -ne 998000){throw 'Remove amount mismatch'}
$save=Run 'Save'
Run 'EatAny' @([int]5) | Out-Null
if((Amount) -ne 997995){throw 'Eating amount mismatch'}
Run 'Load' @($save) | Out-Null
if((Amount) -ne 998000){throw 'Saved field did not restore exactly'}
Run 'Add' @([int]321) | Out-Null
$pending=Run 'Save';Run 'Reset' | Out-Null;Run 'Load' @($pending) | Out-Null; Drain
if((Amount) -ne 998321){throw 'Pending accepted work was lost across save/load'}
Write-Output 'PASS: million slots, exact add/remove/eat, atomic snapshot payload, pending work restore'
