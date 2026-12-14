param([switch]$Prepackaged)
$ErrorActionPreference='Stop'
$appRoot=$PSScriptRoot
$proof=Join-Path (Split-Path -Parent $appRoot) 'launcher-ant-release-8.0.27-proof'
[IO.Directory]::CreateDirectory($proof) | Out-Null
$env:ELECTRON_BUILDER_CACHE=Join-Path (Split-Path -Parent $appRoot) 'launcher-update-8.0.26-releaseproof/builder-cache'
$env:CSC_IDENTITY_AUTO_DISCOVERY='false'
$env:TEMP=Join-Path $proof 'tmp';$env:TMP=$env:TEMP
[IO.Directory]::CreateDirectory($env:TEMP) | Out-Null
$electronDist=Join-Path $appRoot 'node_modules/electron/dist'
if(!(Test-Path -LiteralPath $electronDist)){throw 'Verified existing Electron runtime missing'}
Push-Location -LiteralPath $appRoot
try {
 $buildArgs=@('--win','nsis','portable','--x64','--publish','never',"-c.electronDist=$electronDist")
 if($Prepackaged){$buildArgs+=@('--prepackaged',(Join-Path (Split-Path -Parent $appRoot) 'launcher-ant-release-8.0.27-dist/win-unpacked'))}
 & node 'D:/TikMnG-Forza-0.5.5/launcher/node_modules/electron-builder/cli.js' @buildArgs 2>&1 | Tee-Object -FilePath (Join-Path $proof 'build.log')
 $buildCode=$LASTEXITCODE
}finally{Pop-Location}
@{exitCode=$buildCode;version='8.0.27';published=$false;finishedAt=[DateTime]::UtcNow.ToString('o')} | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $proof 'build-status.json') -Encoding utf8NoBOM
exit $buildCode
