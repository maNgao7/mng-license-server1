param([Parameter(Mandatory=$true)][string]$Action,[int]$Amount=1,[string]$Id=('qa-'+[Guid]::NewGuid().ToString('N')),[string]$SoundId='',[float]$DurationSeconds=0,[float]$VolumePercent=180,[string]$Avatar='',[float]$StartSeconds=0,[float]$EndSeconds=0,[string]$GiftId='',[string]$GiftName='',[string]$Sender='Deneme',[ValidateSet('test','gift','like','follow')][string]$Source='test',[string]$DataDirectory='',[string]$GameRoot='')
$ErrorActionPreference='Stop'
if($Id -notmatch '^[a-zA-Z0-9_-]{1,100}$'){throw 'Geçersiz deneme kimliği.'}
$workspace=Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $PSScriptRoot))
$control=Join-Path $workspace 'outputs/last-call-market-preview-0.1.0/game/control'
if($GameRoot){$control=Join-Path ([IO.Path]::GetFullPath($GameRoot)) 'control'}
$data=if($DataDirectory){[IO.Path]::GetFullPath($DataDirectory)}else{Join-Path $workspace 'outputs/last-call-market-research-20261205/native-qa'}
if(-not(Get-Process -Name LastCallMarket -ErrorAction SilentlyContinue)){throw 'Özel deneme oyunu açık değil.'}
$target=Join-Path $control ('inbox/command-'+$Id+'.json');$tmp=$target+'.tmp'
[IO.File]::WriteAllText($tmp,(@{id=$Id;action=$Action;amount=$Amount;soundId=$SoundId;durationSeconds=$DurationSeconds;volumePercent=$VolumePercent;avatar=$Avatar;startSeconds=$StartSeconds;endSeconds=$EndSeconds;source=$Source;sender=$Sender;giftId=$GiftId;giftName=$GiftName}|ConvertTo-Json -Compress),(New-Object Text.UTF8Encoding($false)))
[IO.File]::Move($tmp,$target)
$receipt=Join-Path $data ('receipts/'+$Id+'.json');$until=[DateTime]::UtcNow.AddSeconds(12)
do{
 if(Test-Path -LiteralPath $receipt){
  try{$result=Get-Content -LiteralPath $receipt -Raw|ConvertFrom-Json;if($result.status -in @('accepted','error')){$result|ConvertTo-Json -Compress;if($result.status -eq 'error'){exit 2};return}}catch{}
 }
 Start-Sleep -Milliseconds 100
}while([DateTime]::UtcNow -lt $until)
throw ('Deneme sonuçlanmadı: '+$Id)
