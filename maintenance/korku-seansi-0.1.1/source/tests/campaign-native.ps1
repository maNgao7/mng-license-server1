param([Parameter(Mandatory=$true)][string]$DataDirectory)
$ErrorActionPreference='Stop'
$workspace=Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $PSScriptRoot))
$data=[IO.Path]::GetFullPath($DataDirectory)
if(-not $data.StartsWith((Join-Path $workspace 'outputs/'),[StringComparison]::OrdinalIgnoreCase)){throw 'Isolated campaign data required.'}
$control=Join-Path $workspace 'outputs/last-call-market-preview-0.1.0/game/control'
$checks=New-Object Collections.Generic.List[object]
function View {
 for($i=0;$i -lt 30;$i++){try{return [pscustomobject]@{d=(Get-Content -LiteralPath (Join-Path $control 'diagnostics.json') -Raw|ConvertFrom-Json);s=(Get-Content -LiteralPath (Join-Path $control 'state.json') -Raw|ConvertFrom-Json)}}catch{Start-Sleep -Milliseconds 30}}
 throw 'Native state unavailable.'
}
function Wait-State([scriptblock]$Condition,[string]$Label,[int]$Seconds=12){
 $until=[DateTime]::UtcNow.AddSeconds($Seconds)
 do{$v=View;if(& $Condition $v){$checks.Add([pscustomobject]@{check=$Label;state=$v});return $v};Start-Sleep -Milliseconds 80}while([DateTime]::UtcNow -lt $until)
 throw ('Timed out: '+$Label)
}
function Qa([string]$Action,[int]$Amount=1){
 $global:LASTEXITCODE=0;$r=& (Join-Path $PSScriptRoot 'native-probe.ps1') -Action $Action -Amount $Amount -DataDirectory $data
 if($LASTEXITCODE -ne 0 -or ($r|ConvertFrom-Json).status -ne 'accepted'){throw ('Command failed: '+$Action)}
}
function Stage([int]$Number){
 $v=Wait-State {param($v) $v.d.campaign.stage -eq $Number -and $v.d.patrol.count -eq $Number+2 -and $v.d.patrol.active -and $v.s.survival.phase -eq 'surviving'} ('stage '+$Number+' exact native population')
 if($v.d.survivalTimer.limit -ne ($Number+4)*60 -or -not $v.d.survivalTimer.running){throw 'Wrong stage time or paused countdown.'}
 if(@($v.d.patrol.monsters|Where-Object{-not $_.onNavMesh}).Count){throw 'Creature outside native navmesh.'}
 $null=Wait-State {param($v) $v.d.creatureAppearance.renderers -eq $Number+2 -and -not $v.d.creatureAppearance.error} ('stage '+$Number+' purple population')
 return $v
}
function Escape {
 $before=View;$stage=$before.d.campaign.stage;$wins=$before.s.survival.wins
 Qa qa_ai_pause
 for($jump=0;$jump -lt 4;$jump++){$v=View;if($v.s.survival.phase -eq 'exit_open'){break};Qa qa_advance ([Math]::Min(600,[Math]::Ceiling($v.s.survival.remaining)))}
 $null=Wait-State {param($v) $v.s.survival.phase -eq 'exit_open'} 'zero opens gate only'
 if((View).s.survival.wins -ne $wins){throw 'Deadline awarded WIN without physical exit.'}
 Qa qa_exit_inside 2;Qa qa_walk_exit
 if($stage -eq 10){$v=Wait-State {param($v) $v.d.campaign.complete -and $v.s.survival.wins -eq $wins+1} 'tenth actual exit completes campaign'}
 else{$v=Stage ($stage+1);if($v.s.survival.wins -ne $wins+1){throw 'Exit score mismatch.'}}
 return $v
}
try {
 Qa qa_microphone;Qa qa_stage_mode;if(-not (View).d.entrance.entered){Qa qa_start_game}
 $first=Stage 1
 if($first.d.announcer.preparedClips -ne 8){throw 'Selected stage announcements missing.'}
 Qa qa_ai_pause
 for($i=1;$i -lt 9;$i++){$null=Escape}
 $nine=View
 Qa health_remove 2;Qa qa_ai_resume;Qa qa_contact_monster
 $null=Wait-State {param($v) $v.d.catchRecovery.active -and $v.d.health.lives -eq 1} 'last life gets actual native catch'
 $dead=Wait-State {param($v) $v.s.survival.phase -eq 'failed' -and $v.d.campaign.stage -eq 8} 'death drops nine to eight once' 12
 if($dead.s.survival.wins -ne $nine.s.survival.wins-1){throw 'Death score did not settle atomically with rollback.'}
 $restart=Wait-State {param($v) $v.d.health.lives -eq 3 -and $v.s.survival.phase -eq 'surviving' -and -not $v.d.death.active -and $v.d.campaign.stage -eq 8} 'death restarts stage eight automatically' 25
 $null=Stage 8
 $null=Wait-State {param($v) $v.d.announcer.cue -eq 'stage_retry'} 'retry encouragement announcement' 3
 Qa qa_ai_pause
 $null=Escape;$ten=Escape
 $null=Wait-State {param($v) $v.d.announcer.cue -eq 'stage_final'} 'special final-stage encouragement' 3
 $final=Escape
 $null=Wait-State {param($v) $v.d.announcer.cue -eq 'campaign_win' -and -not $v.d.survivalTimer.running} 'terminal victory announces and waits for explicit restart' 3
 Start-Sleep -Milliseconds 1300
 $steady=View
 if($steady.s.survival.wins -ne $final.s.survival.wins -or -not $steady.d.campaign.complete){throw 'Final state replayed or auto-restarted.'}
 [pscustomobject]@{passed=$true;scope='Private offline native physical exits, rollback and terminal screen; no LIVE';checks=$checks}|ConvertTo-Json -Depth 20|Set-Content -LiteralPath (Join-Path $data 'campaign-native-result.json')
 'Campaign native checks passed. Terminal victory left for UI restart check.'
}catch{
 [pscustomobject]@{passed=$false;error=$_.Exception.Message;checks=$checks}|ConvertTo-Json -Depth 20|Set-Content -LiteralPath (Join-Path $data 'campaign-native-result.json');throw
}
