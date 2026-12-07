$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Windows.Forms
$lock=New-Object Threading.Mutex($false,'Local\TikMnGLastCallMarketPreview')
$owned=$false
try{
 $owned=$lock.WaitOne(0)
 if(-not $owned){[void][Windows.Forms.MessageBox]::Show('Market önizlemesi zaten açık.','TikMnG');return}
 $game=Join-Path $PSScriptRoot 'game'
 if(Get-Process -Name LastCallMarket -ErrorAction SilentlyContinue){[void][Windows.Forms.MessageBox]::Show('Açık market penceresini kullanın. İkinci oyun açılmadı.','TikMnG');return}
 $node=(Get-Command node.exe -ErrorAction Stop).Source
 # Existing validated dependencies are reused for this private local preview.
 $workspace=Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
 $modules=Join-Path $workspace 'outputs/launcher-update-8.0.0/launcher/node_modules'
 if(-not(Test-Path -LiteralPath $modules)){throw 'Yayın bağlantısı bağımlılıkları bulunamadı.'}
 $env:BALLOON_NODE_MODULES=$modules
 $env:MARKET_USER_DATA=Join-Path $env:APPDATA 'TikMnG/LastCallMarket/v1'
 [void][IO.Directory]::CreateDirectory($env:MARKET_USER_DATA)
 $env:MARKET_QA='0';$env:SteamAppId='5603940';$env:SteamGameId='5603940'
 $dll=Join-Path $game 'BepInEx/plugins/TikMnGMarket/TikMnG.Market.dll'
 if(-not(Test-Path -LiteralPath $dll)){throw 'Market modu eksik; önizleme hazırlanmalı.'}
 # Safe compact bootstrap; MarketWindow restores window-v1.json after Unity starts.
 # Unity owns resize/canvas events; no exclusive mode or external window manipulation.
 $play=Start-Process -FilePath (Join-Path $game 'LastCallMarket.exe') -WorkingDirectory $game -ArgumentList @('-screen-fullscreen','0','-screen-width','1280','-screen-height','800','-offline','-autohost') -WindowStyle Normal -PassThru
 $bridgeArgs=@(('"'+(Join-Path $PSScriptRoot 'bridge/main.cjs')+'"'),'--game',('"'+$game+'"'),'--data',('"'+$env:MARKET_USER_DATA+'"'),'--parent-pid',$play.Id)
 $bridge=Start-Process -FilePath $node -ArgumentList $bridgeArgs -WorkingDirectory $PSScriptRoot -WindowStyle Hidden -RedirectStandardError (Join-Path $env:MARKET_USER_DATA 'bridge-error.log') -RedirectStandardOutput (Join-Path $env:MARKET_USER_DATA 'bridge.log') -PassThru
 $play.WaitForExit()
 if(-not $bridge.WaitForExit(4000)){throw 'Oyun kapandı; yayın bağlantısının kapanması gecikti.'}
}catch{[void][Windows.Forms.MessageBox]::Show($_.Exception.Message,'TikMnG Market · Açılış hatası')}
finally{if($owned){$lock.ReleaseMutex()};$lock.Dispose()}
