[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
$project = [IO.Path]::GetFullPath((Split-Path -Parent $PSScriptRoot))
$workspace = Split-Path -Parent (Split-Path -Parent $project)
$qa = Join-Path $workspace 'outputs/carrot-planet-preview-0.1.0/qa/timed-helper-tiers'
New-Item -ItemType Directory -Path $qa -Force | Out-Null
$sources = @('NativeHelpers.cs', 'TimedHelpers.cs', 'HelperPortraits.cs', 'NoticeIdentity.cs') | ForEach-Object { Join-Path $project $_ }
$sources += Join-Path $PSScriptRoot 'timed-helper-tier-tests.cs'
$exe = Join-Path $qa 'timed-helper-tier-tests.exe'
$result = [ordered]@{ scope = 'offline native transport only'; sourceHashes = [ordered]@{}; compileExit = -1; harnessExit = -1 }
foreach ($source in $sources) { $result.sourceHashes[$source] = (Get-FileHash -LiteralPath $source -Algorithm SHA256).Hash }
try {
    & 'C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe' /nologo /noconfig /langversion:5 /target:exe /platform:x64 /reference:System.dll ('/out:' + $exe) @sources *> (Join-Path $qa 'compile.log')
    $result.compileExit = $LASTEXITCODE
    Get-Content -LiteralPath (Join-Path $qa 'compile.log')
    if ($result.compileExit -ne 0) { throw "Timed helper compile failed: $($result.compileExit)" }
    & $exe *> (Join-Path $qa 'harness.log')
    $result.harnessExit = $LASTEXITCODE
    Get-Content -LiteralPath (Join-Path $qa 'harness.log')
    if ($result.harnessExit -ne 0) { throw "Timed helper harness failed: $($result.harnessExit)" }
    foreach ($source in $sources) {
        if ((Get-FileHash -LiteralPath $source -Algorithm SHA256).Hash -cne $result.sourceHashes[$source]) { throw "Source changed during regression: $source" }
    }
} finally {
    $result | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath (Join-Path $qa 'results.json') -Encoding UTF8
}
Write-Output 'Timed helper tier checks: exits=0/0. Native movement/harvesting/rendering and normal command route acceptance remain Main-owned.'
