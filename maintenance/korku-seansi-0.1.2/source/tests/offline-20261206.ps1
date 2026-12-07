param([ValidateSet('timer','scare','sound','hover','reverse','improvements','action-hearing','catch')][string[]]$Checks=@('timer','scare','sound','hover','reverse','improvements','action-hearing','catch'))
$ErrorActionPreference='Stop'
$workspace=Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $PSScriptRoot))
$evidence=Join-Path $workspace 'outputs/last-call-market-offline-20261206'
[void][IO.Directory]::CreateDirectory($evidence)
$env:MARKET_TEST_REPORT_ROOT=$evidence
$control=Join-Path $workspace 'outputs/last-call-market-preview-0.1.0/game/control'
function Probe([string]$action,[int]$amount=1){
 & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'native-probe.ps1') -Action $action -Amount $amount | Out-Null
 if($LASTEXITCODE -ne 0){throw ('Native setup failed: '+$action)}
}
function ReadDiagnostics {for($retry=0;$retry -lt 30;$retry++){try{return Get-Content -LiteralPath (Join-Path $control 'diagnostics.json') -Raw -ErrorAction Stop|ConvertFrom-Json}catch{Start-Sleep -Milliseconds 30}};throw 'Diagnostics unavailable during game write.'}
Probe qa_ai_pause
Probe qa_microphone 1
$settled=[DateTime]::UtcNow.AddSeconds(12)
do{$diagnostics=ReadDiagnostics;if(-not $diagnostics.catchRecovery.active){break};Start-Sleep -Milliseconds 100}while([DateTime]::UtcNow -lt $settled)
if($diagnostics.catchRecovery.active){throw 'An earlier catch must finish before controlled tests.'}
$diagnostics=ReadDiagnostics
if($diagnostics.patrol.count -ne 5){throw 'The actual native scene must contain five creatures.'}
if($diagnostics.health.lives -lt 3){Probe health_add (3-$diagnostics.health.lives)}
if($diagnostics.health.lives -gt 3){Probe health_remove ($diagnostics.health.lives-3)}
foreach($check in $Checks){
 $original=Join-Path $PSScriptRoot ($check+'-native.ps1')
 $temporary=Join-Path $PSScriptRoot ('__offline20261206-'+$check+'.ps1')
 if(Test-Path -LiteralPath $temporary){throw ('Owned test wrapper already exists: '+$temporary)}
 $text=[IO.File]::ReadAllText($original)
 $text=[regex]::Replace($text,"Join-Path \`$data '([a-zA-Z0-9_-]+-result\.json)'",{param($match) 'Join-Path $env:MARKET_TEST_REPORT_ROOT '''+$match.Groups[1].Value+''''})
 if($check -eq 'sound'){$text=$text.Replace("`$report=Join-Path `$workspace 'outputs/market-selected-sounds-20261205/native-result.json'","`$report=Join-Path `$env:MARKET_TEST_REPORT_ROOT 'sound-native-result.json'")}
 [IO.File]::WriteAllText($temporary,$text,(New-Object Text.UTF8Encoding($false)))
 $timer=[Diagnostics.Stopwatch]::StartNew()
 try{
  if($check -eq 'timer'){Probe qa_exit_inside 3;Probe qa_ai_resume}
  Write-Output ('Testing native '+$check+'...')
  $ErrorActionPreference='Continue'
  & powershell.exe -NoProfile -ExecutionPolicy Bypass -File $temporary *>&1 | Tee-Object -FilePath (Join-Path $evidence ($check+'.log'))
  $code=$LASTEXITCODE
  $ErrorActionPreference='Stop'
  $result=@{check=$check;exitCode=$code;seconds=$timer.Elapsed.TotalSeconds;at=[DateTime]::UtcNow.ToString('o');scope='private offline native; no LIVE account'}
  [IO.File]::WriteAllText((Join-Path $evidence ($check+'-execution.json')),($result|ConvertTo-Json),(New-Object Text.UTF8Encoding($false)))
  if($code -ne 0){throw ('Native '+$check+' test failed; see its log.')}
 }finally{
  Remove-Item -LiteralPath $temporary
  try{Probe qa_ai_pause}catch{}
 }
}
'Requested native offline checks passed.'
