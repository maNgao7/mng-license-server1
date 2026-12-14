$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
$game=Join-Path $root 'game'
$launcher=Join-Path $game 'TikMnGLauncher'
[IO.Directory]::CreateDirectory((Join-Path $game 'TikMnGAssets')) | Out-Null
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'assets/menu-garden-v1.png') -Destination (Join-Path $game 'TikMnGAssets/menu-garden-v1.png') -Force
foreach($file in @('desktop.cjs','package.json')){Copy-Item -LiteralPath (Join-Path $PSScriptRoot $file) -Destination $launcher -Force}
foreach($dir in @('bridge','assets')){
 & robocopy (Join-Path $PSScriptRoot $dir) (Join-Path $launcher $dir) /E /NFL /NDL /NJH /NJS /NP
 if($LASTEXITCODE -ge 8){throw "Cannot stage $dir"}
}
$iconArgument=@();$gameIcon=Join-Path $PSScriptRoot 'assets/ant-garden.ico';if(Test-Path -LiteralPath $gameIcon){$iconArgument=@('/win32icon:'+$gameIcon)}
& 'C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe' /nologo /target:winexe /reference:System.Windows.Forms.dll @iconArgument ('/out:'+(Join-Path $game 'TikMnG-Karinca-Bahcesi.exe')) (Join-Path $PSScriptRoot 'LaunchAnt.cs.txt')
if($LASTEXITCODE -ne 0){throw 'Starter compilation failed'}
Write-Output 'Standalone desktop starter staged'
