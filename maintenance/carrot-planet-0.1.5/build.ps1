param([string]$PreviewRoot,[string]$AssemblyName='TikMnG.Carrot.dll')
$ErrorActionPreference = 'Stop'
if (-not $PreviewRoot) { $PreviewRoot = Join-Path (Split-Path -Parent (Split-Path -Parent $PSScriptRoot)) 'outputs/carrot-planet-preview-0.1.0/game' }
$compiler = 'C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe'
$references = @(Get-ChildItem -LiteralPath (Join-Path $PreviewRoot 'dotnet') -Filter '*.dll' | Where-Object { try { [System.Reflection.AssemblyName]::GetAssemblyName($_.FullName) | Out-Null; $true } catch { $false } } | ForEach-Object { '/reference:"' + $_.FullName + '"' })
if ($AssemblyName -notmatch '^TikMnG\.Carrot(?:\.next)?\.dll$') { throw 'Unexpected mod assembly name.' }
# A response file keeps the 172 installed runtime references below Windows'
# command-line limit, including in the longer verified preparation directory.
$response = Join-Path $PreviewRoot ('.carrot-build-' + [Guid]::NewGuid().ToString('N') + '.rsp')
try {
    $arguments = @('/nologo', '/target:library', '/platform:x64', '/nostdlib', ('/out:"' + (Join-Path $PreviewRoot $AssemblyName) + '"'))
    $arguments += $references
    $arguments += @(Get-ChildItem -LiteralPath $PSScriptRoot -Filter '*.cs' | ForEach-Object { '"' + $_.FullName + '"' })
    [IO.File]::WriteAllLines($response, $arguments, (New-Object Text.UTF8Encoding($false)))
    & $compiler /noconfig ('@' + $response)
    if ($LASTEXITCODE -ne 0) { throw 'Carrot native bridge compilation failed.' }
} finally {
    if ([IO.File]::Exists($response)) { [IO.File]::Delete($response) }
}
Write-Output 'Carrot native bridge compiled.'
