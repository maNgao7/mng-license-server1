param([Parameter(Mandatory)][string]$Source, [Parameter(Mandatory)][string]$Destination)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
Add-Type -AssemblyName System.IO.Compression
# Windows PowerShell 5.1 CreateFromDirectory writes backslashes into ZIP names.
# Validate every input before creating the archive, then supply explicit ZIP names.
$rootItem = Get-Item -LiteralPath $Source -Force
if (-not $rootItem.PSIsContainer -or ($rootItem.Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw 'ZIP source must be a real directory.' }
$root = $rootItem.FullName.TrimEnd([IO.Path]::DirectorySeparatorChar) + [IO.Path]::DirectorySeparatorChar
$destinationPath = [IO.Path]::GetFullPath($Destination)
if ($destinationPath.StartsWith($root, [StringComparison]::OrdinalIgnoreCase)) { throw 'ZIP destination must be outside its source.' }
if (Test-Path -LiteralPath $destinationPath) { throw 'ZIP destination exists; preserve the previous artifact.' }
$pending = New-Object 'System.Collections.Generic.Stack[string]'
$pending.Push($rootItem.FullName)
$inputs = New-Object 'System.Collections.Generic.List[object]'
$names = New-Object 'System.Collections.Generic.HashSet[string]' ([StringComparer]::OrdinalIgnoreCase)
while ($pending.Count) {
    foreach ($item in Get-ChildItem -LiteralPath $pending.Pop() -Force) {
        if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw ('ZIP inputs must not contain links: ' + $item.FullName) }
        if (-not $item.FullName.StartsWith($root, [StringComparison]::OrdinalIgnoreCase)) { throw 'ZIP input escaped source.' }
        $name = $item.FullName.Substring($root.Length).Replace('\', '/')
        foreach ($part in $name.Split('/')) {
            if (-not $part -or $part -eq '.' -or $part -eq '..' -or $part -match '[\x00-\x1f\x7f<>:"|?*\\]' -or $part -match '[. ]$' -or $part -match '^(con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\.|$)') { throw ('Unsafe ZIP entry: ' + $name) }
        }
        if (-not $names.Add($name.Normalize())) { throw ('Duplicate ZIP path: ' + $name) }
        if ($item.PSIsContainer) { $pending.Push($item.FullName) }
        else { $inputs.Add(@{ Path = $item.FullName; Name = $name }) }
    }
}
$temporaryArchive = $destinationPath + '.' + [guid]::NewGuid().ToString('N') + '.tmp'
try {
    $stream = [IO.File]::Open($temporaryArchive, [IO.FileMode]::CreateNew)
    $archive = $null
    try {
        $archive = New-Object IO.Compression.ZipArchive($stream, [IO.Compression.ZipArchiveMode]::Create, $true)
        foreach ($item in ($inputs | Sort-Object Name)) {
            [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, $item.Path, $item.Name, [IO.Compression.CompressionLevel]::Optimal) | Out-Null
        }
    } finally {
        if ($archive) { $archive.Dispose() }
        $stream.Dispose()
    }
    [IO.File]::Move($temporaryArchive, $destinationPath)
} finally {
    if (Test-Path -LiteralPath $temporaryArchive) { Remove-Item -LiteralPath $temporaryArchive -Force }
}
