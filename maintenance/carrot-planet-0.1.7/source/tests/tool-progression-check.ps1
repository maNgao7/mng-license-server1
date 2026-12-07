[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
$project=Split-Path -Parent $PSScriptRoot
$workspace=Split-Path -Parent (Split-Path -Parent $project)
$qa=Join-Path $workspace 'outputs/carrot-tool-progression-0.1.5/tests'
[void][IO.Directory]::CreateDirectory($qa)
$sources=@('ToolProgression.cs','NativeToolProgression.cs') | ForEach-Object {Join-Path $project $_}
$sources+=Join-Path $PSScriptRoot 'tool-progression-tests.cs'
$hashes=@{};foreach($source in $sources){$hashes[$source]=(Get-FileHash -LiteralPath $source -Algorithm SHA256).Hash}
$exe=Join-Path $qa 'tool-progression-tests.exe'
& 'C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe' /nologo /noconfig /langversion:5 /platform:x64 /target:exe /reference:System.dll ('/out:'+$exe) @sources
if($LASTEXITCODE -ne 0){throw 'Tool progression compilation failed'}
& $exe
if($LASTEXITCODE -ne 0){throw 'Tool progression regression failed'}
foreach($source in $sources){if((Get-FileHash -LiteralPath $source -Algorithm SHA256).Hash -cne $hashes[$source]){throw "Source changed during test: $source"}}
$hashes | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $qa 'source-hashes.json') -Encoding UTF8
Write-Output 'Narrow offline tool checks passed; GameControl receipt/journal integration and real native acceptance remain Main-owned.'
