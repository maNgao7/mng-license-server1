# Parent installs/opens the private MARKET_QA=1 preview first. This script never launches or installs.
$ErrorActionPreference='Stop'
$workspace=Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $PSScriptRoot))
$control=Join-Path $workspace 'outputs/last-call-market-preview-0.1.0/game/control'
$data=Join-Path $workspace 'outputs/last-call-market-research-20261205/native-qa'
function ReadJson([string]$path){for($i=0;$i -lt 25;$i++){try{return (Get-Content -LiteralPath $path -Raw -ErrorAction Stop|ConvertFrom-Json)}catch{Start-Sleep -Milliseconds 20}};throw ('Cannot read '+$path)}
function State {ReadJson (Join-Path $control 'state.json')}
function Diagnostics {ReadJson (Join-Path $control 'diagnostics.json')}
function Receipt([string]$id){$path=Join-Path $data ('receipts/'+$id+'.json');if(Test-Path -LiteralPath $path){ReadJson $path}}
function Until([scriptblock]$test,[string]$message,[int]$seconds=12){$clock=[Diagnostics.Stopwatch]::StartNew();do{if(& $test){return};Start-Sleep -Milliseconds 50}while($clock.Elapsed.TotalSeconds -lt $seconds);throw $message}
function Send([string]$id,[string]$action,[int]$amount=1,[string]$sound=''){
 $path=Join-Path $control ('inbox/command-'+$id+'.json')
 [IO.File]::WriteAllText($path+'.tmp',(@{id=$id;action=$action;amount=$amount;soundId=$sound;sender='Yerel Deneme';source='test'}|ConvertTo-Json -Compress),(New-Object Text.UTF8Encoding($false)))
 [IO.File]::Move($path+'.tmp',$path)
}
function Probe([string]$action,[int]$amount=1){$id='qa-reverse-'+[Guid]::NewGuid().ToString('N');Send $id $action $amount;Until {(Receipt $id).status -in @('accepted','error')} ('Probe timed out: '+$action);if((Receipt $id).status -ne 'accepted'){throw ((Receipt $id)|ConvertTo-Json -Compress)}}
$before=State
if($before.phase -ne 'ShiftActive' -or $before.dead){throw 'Parent must open a live round in the isolated native QA preview first.'}
if([DateTime]::UtcNow-([DateTime]$before.at).ToUniversalTime() -gt [TimeSpan]::FromSeconds(8)){throw 'Native QA state is stale.'}
$run='qa-reverse-'+[Guid]::NewGuid().ToString('N')
$soundId=$run+'-silence';$soundFile=Join-Path $data ('sounds/'+$soundId+'.wav')
# Temporary, silent 12-second fixture only in isolated QA data, never a user sound/default/mapping.
$writer=$null;$paused=$false
try{
 Probe qa_close_menu
 Probe qa_reverse_probe
 $probe=ReadJson (Join-Path $control 'reverse-mouse-probe.json')
 if($probe.results.Count -ne 6 -or -not $probe.settingsUnchanged -or -not $probe.bAndEscBlocked){throw 'Native look probe incomplete.'}
 Probe qa_ai_pause;$paused=$true
 $baseline=(Diagnostics).reverseMouse
 if($baseline.active){throw 'Start reverse regression with no existing inversion.'}
 $writer=New-Object IO.BinaryWriter([IO.File]::Create($soundFile))
 $samples=44100*12
 $writer.Write([Text.Encoding]::ASCII.GetBytes('RIFF'));$writer.Write([int](36+$samples*2));$writer.Write([Text.Encoding]::ASCII.GetBytes('WAVEfmt '));$writer.Write([int]16);$writer.Write([int16]1);$writer.Write([int16]1);$writer.Write([int]44100);$writer.Write([int]88200);$writer.Write([int16]2);$writer.Write([int16]16);$writer.Write([Text.Encoding]::ASCII.GetBytes('data'));$writer.Write([int]($samples*2));$writer.Write((New-Object byte[] ($samples*2)));$writer.Dispose();$writer=$null
 Send ($run+'-noise') noise 1 $soundId
 Until {(Receipt ($run+'-noise')).status -eq 'applying'} 'Long noise did not start.'
 Send ($run+'-scare') jumpscare 4
 Send ($run+'-first') reverse_mouse 5
 Until {(Receipt ($run+'-first')).status -in @('accepted','error')} 'Reverse waited behind noise/jumpscares.' 2
 if((Receipt ($run+'-first')).status -ne 'accepted' -or (Receipt ($run+'-noise')).status -ne 'applying' -or (Receipt ($run+'-scare')).status -ne 'applying'){throw 'Independent immediate reverse channel failed.'}
 Until {(Diagnostics).reverseMouse.count -eq $baseline.count+1} 'Reverse count not updated.' 3
 $first=(Diagnostics).reverseMouse
 Send ($run+'-second') reverse_mouse 3
 Until {(Diagnostics).reverseMouse.count -eq $baseline.count+2} 'New seconds did not extend.' 3
 $extended=(Diagnostics).reverseMouse
 if($extended.remainingSeconds -lt $first.remainingSeconds+1){throw 'New amount did not add seconds to the remaining duration.'}
 Send ($run+'-first') reverse_mouse 5
 Start-Sleep -Milliseconds 1100
 $replayed=(Diagnostics).reverseMouse
 if($replayed.count -ne $baseline.count+2 -or $replayed.remainingSeconds -gt $extended.remainingSeconds){throw 'Duplicate command extended duration.'}
 Until {-not (Diagnostics).reverseMouse.active} 'Reverse did not expire on monotonic time.' 10
 $expired=(Diagnostics).reverseMouse
 if($expired.sensitivity -ne $baseline.sensitivity -or $expired.invertY -ne $baseline.invertY){throw 'Normal preferences changed.'}
 Until {(Receipt ($run+'-noise')).status -eq 'accepted' -and (Receipt ($run+'-scare')).status -eq 'accepted'} 'Independent effects did not finish.' 15
 if((State).dead){throw 'Jumpscare/reverse killed the player.'}
 # Real automatic round boundary using native player movement through the open exit.
 Send ($run+'-reset') reverse_mouse 60
 Until {(Diagnostics).reverseMouse.active} 'Round reset fixture did not activate.'
 $round=(State).survival.roundId
 Probe qa_advance 600
 Probe qa_exit_inside 3
 Probe qa_walk_exit
 Until {(State).survival.roundId -ne $round -and -not (Diagnostics).reverseMouse.active} 'New native round did not clear inversion.'
 Send ($run+'-reset') reverse_mouse 60
 Start-Sleep -Milliseconds 1100
 if((Diagnostics).reverseMouse.active){throw 'Old command replayed across round reset.'}
 $evidence=@{schema=1;at=[DateTime]::UtcNow.ToString('o');kind='native-offline-reverse';liveTested=$false;physicalMouseTested=$false;probe=$probe;baseline=$baseline;first=$first;extended=$extended;replayed=$replayed;expired=$expired;after=(Diagnostics);results=@('native real look function both axes, normal/active/restored','B and ESC block look','movement and saved preferences unchanged','immediate during noise and jumpscare','new seconds extend, duplicate does not','monotonic expiry','real automatic round resets; old replay ignored')}
 [IO.File]::WriteAllText((Join-Path $data 'reverse-native-result.json'),($evidence|ConvertTo-Json -Depth 18))
 'Native reverse mouse regression passed (synthetic mouse input; real native yaw/pitch; isolated QA WIN +1).'
}finally{
 if($writer){$writer.Dispose()}
 if($paused){Probe qa_ai_resume}
 if(Test-Path -LiteralPath $soundFile){Remove-Item -LiteralPath $soundFile}
}
