$ErrorActionPreference='Stop'
$workspace=Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $PSScriptRoot))
$game=Join-Path $workspace 'outputs/last-call-market-preview-0.1.0/game'
$managed=Join-Path $game 'LastCallMarket_Data/Managed'
$checked=Join-Path $workspace 'outputs/last-call-market-code-check/TikMnG.Market.dll'
if(-not(Test-Path -LiteralPath $checked)){throw 'Run build.ps1 -CheckOnly first.'}
# Read the actual compiled director metadata. No Unity object, native scene,
# game process, microphone, audio source, connection or settings file is opened.
foreach($name in @('UnityEngine.CoreModule.dll','Fusion.Common.dll','Fusion.Runtime.dll','LastCall.dll')){
 [void][Reflection.Assembly]::LoadFrom((Join-Path $managed $name))
}
$assembly=[Reflection.Assembly]::Load([IO.File]::ReadAllBytes($checked))
$type=$assembly.GetType('TikMnG.Market.MarketMonsterDirector',$true)
$flags=[Reflection.BindingFlags]'Static,NonPublic'
$population=$type.GetField('MaxPopulation',$flags).GetRawConstantValue()
$speed=$type.GetField('MovementSpeedMultiplier',$flags).GetRawConstantValue()
if($population -ne 12){throw 'Ten-stage population cap must be twelve.'}
$instanceFlags=[Reflection.BindingFlags]'Instance,NonPublic'
foreach($name in @('Population','PatrolColumns','PatrolRows')){if(-not $type.GetProperty($name,$instanceFlags)){throw ('Missing dynamic stage patrol sizing: '+$name)}}
if(-not $type.GetMethod('ConfigurePopulation',$instanceFlags)){throw 'Stage population must be configured explicitly at round boundaries.'}
if([Math]::Abs($speed-2.07) -gt .0001){throw 'Creature multiplier must increase previous 1.725 by twenty percent.'}
'Creature compiled contract: cap 12, dynamic patrol grid/configuration, speed 2.07. Real stage population/nav checks remain separate.'
