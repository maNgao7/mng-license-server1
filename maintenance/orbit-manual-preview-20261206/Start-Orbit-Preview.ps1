$ErrorActionPreference = 'Stop'
$orbitRoot = $PSScriptRoot
$orbitPort = 3037
$orbitUrl = "http://127.0.0.1:$orbitPort/"
$orbitReady = $false
try {
  $orbitHealth = Invoke-RestMethod -Uri ($orbitUrl + 'api/health') -TimeoutSec 2
  $orbitReady = $orbitHealth.app -eq 'mng-orbit-manual-preview'
} catch {}
if (-not $orbitReady) {
  if (Get-NetTCPConnection -LocalPort $orbitPort -State Listen -ErrorAction SilentlyContinue) { throw 'Orbit önizleme bağlantı noktası başka bir uygulama tarafından kullanılıyor.' }
  $env:PORT = [string]$orbitPort
  $env:ORBIT_USER_DATA = Join-Path $env:LOCALAPPDATA 'TikMnG/OrbitPreview/manual-v1'
  foreach ($orbitEnvName in @('ORBIT_QA','ORBIT_QA_TOKEN','MNG_SHARED_LIVE_URL','MNG_WIDGET_PORT','MNG_WIDGET_ACCESS_KEY','MNG_LIVE_PORT','MNG_LIVE_ACCESS_KEY')) { [Environment]::SetEnvironmentVariable($orbitEnvName,$null,'Process') }
  $orbitNode = (Get-Command node -ErrorAction Stop).Source
  Start-Process -FilePath $orbitNode -ArgumentList @('server.js') -WorkingDirectory $orbitRoot -WindowStyle Hidden
  for ($orbitAttempt=0; $orbitAttempt -lt 40; $orbitAttempt++) {
    Start-Sleep -Milliseconds 150
    try { $orbitHealth = Invoke-RestMethod -Uri ($orbitUrl + 'api/health') -TimeoutSec 1; if ($orbitHealth.app -eq 'mng-orbit-manual-preview') { $orbitReady=$true; break } } catch {}
  }
  if (-not $orbitReady) { throw 'Orbit önizlemesi açılamadı. Oyun dosyalarını ve hata kaydını kontrol edin.' }
}
$orbitChrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
if (-not (Test-Path -LiteralPath $orbitChrome)) { $orbitChrome = 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe' }
if (-not (Test-Path -LiteralPath $orbitChrome)) { throw 'Önizleme için Chrome bulunamadı.' }
$orbitBrowserProfile = Join-Path $env:LOCALAPPDATA 'TikMnG/OrbitPreview/browser'
Start-Process -FilePath $orbitChrome -ArgumentList @("--app=$orbitUrl",'--window-size=1280,820',"--user-data-dir=`"$orbitBrowserProfile`"",'--no-first-run','--no-default-browser-check') -WindowStyle Normal
