$ErrorActionPreference='Stop'
$workspace=Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $PSScriptRoot))
$control=Join-Path $workspace 'outputs/last-call-market-preview-0.1.0/game/control'
$data=Join-Path $workspace 'outputs/last-call-market-research-20261205/native-qa'
function State { for($retry=0;$retry -lt 20;$retry++){try{return (Get-Content -LiteralPath (Join-Path $control 'state.json') -Raw|ConvertFrom-Json)}catch{Start-Sleep -Milliseconds 20}};throw 'Oyun durumu okunamadı.' }
function Send([string]$id,[string]$action,[int]$amount=1,[string]$sound=''){
 $target=Join-Path $control ('inbox/command-'+$id+'.json')
 [IO.File]::WriteAllText($target+'.tmp',(@{id=$id;action=$action;amount=$amount;soundId=$sound;sender='Yerel Deneme';source='test'}|ConvertTo-Json -Compress))
 [IO.File]::Move($target+'.tmp',$target)
}
function Receipt([string]$id){$file=Join-Path $data ('receipts/'+$id+'.json');if(Test-Path -LiteralPath $file){Get-Content -LiteralPath $file -Raw|ConvertFrom-Json}}
function Until([scriptblock]$check,[string]$message,[int]$seconds=12){
 $end=[DateTime]::UtcNow.AddSeconds($seconds)
 do{if(& $check){return};Start-Sleep -Milliseconds 100}while([DateTime]::UtcNow -lt $end)
 throw $message
}
$before=State
if($before.phase -ne 'ShiftActive' -or $before.dead){throw 'Önce özel QA marketini açın.'}
$run='qa-regression-'+[Guid]::NewGuid().ToString('N')
$soundFile=Join-Path $data 'sounds/qa_silence.wav'
# A silent local fixture exercises native hearing emission, not the user's
# future sound choice. It is never shipped as a sound effect or LIVE default.
$stream=[IO.File]::Create($soundFile);$writer=New-Object IO.BinaryWriter($stream)
try{$samples=44100*5;$writer.Write([Text.Encoding]::ASCII.GetBytes('RIFF'));$writer.Write([int](36+$samples*2));$writer.Write([Text.Encoding]::ASCII.GetBytes('WAVEfmt '));$writer.Write([int]16);$writer.Write([int16]1);$writer.Write([int16]1);$writer.Write([int]44100);$writer.Write([int]88200);$writer.Write([int16]2);$writer.Write([int16]16);$writer.Write([Text.Encoding]::ASCII.GetBytes('data'));$writer.Write([int]($samples*2));$writer.Write((New-Object byte[] ($samples*2)))}finally{$writer.Dispose()}
try{
 & (Join-Path $PSScriptRoot 'native-probe.ps1') -Action qa_stamina -Id ($run+'-stamina')
 if((Receipt ($run+'-stamina')).status -ne 'accepted'){throw 'Stamina kontrolü başarısız.'}
 Send ($run+'-noise') 'noise' 1 'qa_silence'
 Until { (Receipt ($run+'-noise')).status -eq 'applying' } 'Ses eylemi başlamadı.'
 Send ($run+'-scare') 'jumpscare'
 Until { (Receipt ($run+'-scare')).status -eq 'accepted' } 'Jumpscare sesin arkasında bekledi.' 3
 if((Receipt ($run+'-noise')).status -ne 'applying'){throw 'Ayrı eylem kanalları doğrulanamadı.'}
 Until { (State).jumpscareCount -eq $before.jumpscareCount+1 } 'Jumpscare adedi yanlış.'
 Send ($run+'-scare') 'jumpscare'
 Start-Sleep -Milliseconds 1400
 if((State).jumpscareCount -ne $before.jumpscareCount+1){throw 'Aynı eylem iki kez çalıştı.'}
 Send ($run+'-scare-two') 'jumpscare' 2
 Until { (Receipt ($run+'-scare-two')).status -eq 'accepted' } 'Yeni iki efekt tamamlanmadı.'
 Until { (State).jumpscareCount -eq $before.jumpscareCount+3 } 'Gerçek yeni eylem adedi korunmadı.'
 Until { (Receipt ($run+'-noise')).status -eq 'accepted' } 'Ses eylemi tamamlanmadı.'
 $after=State
 if($after.dead -or $after.stamina -ne 1 -or $after.goals -ne 0 -or [math]::Abs($after.timeLeft-450) -gt .1){throw 'Oyun temeli kontrolü başarısız.'}
 Send ($run+'-missing') 'noise' 1 'qa_missing_sound'
 Until { (Receipt ($run+'-missing')).status -eq 'error' } 'Eksik ses başarı gibi raporlandı.'
 $evidence=@{schema=1;clientDate='2026-12-05';kind='native-offline';results=@('6000 stamina steps','no tasks / frozen shift timer','instant scare during 5s noise','duplicate scare ignored','new amount two = two effects','scare does not kill','missing sound fails visibly');before=$before;after=$after;liveTested=$false}
 [IO.File]::WriteAllText((Join-Path $data 'native-regression-result.json'),($evidence|ConvertTo-Json -Depth 10))
 'Native offline regression passed.'
}finally{if(Test-Path -LiteralPath $soundFile){Remove-Item -LiteralPath $soundFile}}
