$ErrorActionPreference='Stop'
$project=Split-Path -Parent $PSScriptRoot
$workspace=Split-Path -Parent (Split-Path -Parent $project)
$output=Join-Path $workspace 'outputs/last-call-market-code-check/NotificationModelTests.exe'
& C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe /nologo /langversion:5 /target:exe ('/out:'+$output) (Join-Path $project 'MarketActionNotificationModel.cs') (Join-Path $PSScriptRoot 'NotificationModelTests.cs')
if($LASTEXITCODE -ne 0){throw 'Notification model compilation failed.'}
& $output
if($LASTEXITCODE -ne 0){throw 'Notification model regression failed.'}
