[CmdletBinding()]
param([string[]]$Modes = @('normal','same_hash','async','successor','nopub','nullpub','throw','journal_error','fault','cancel','missing','reset','exit','pending_exit','capture_error_exit','unbound','loading_exit','veto','changed_locked','restore_domain','restore_legacy','restore_legacy_host','restore_legacy_stale','restore_inflight_domain','restore_inflight_legacy','restore_domain_mismatch','restore_legacy_mismatch'))

$ErrorActionPreference = 'Stop'
$project = [IO.Path]::GetFullPath((Split-Path -Parent $PSScriptRoot))
$workspace = Split-Path -Parent (Split-Path -Parent $project)
$qa = Join-Path $workspace 'outputs/carrot-planet-preview-0.1.0/qa/checkpoint-exit'
New-Item -ItemType Directory -Path $qa -Force | Out-Null
$exe = Join-Path $qa 'checkpoint-exit-tests.exe'
$sources = @('GameCheckpoint.cs','NativeExit.cs') | ForEach-Object { [IO.Path]::GetFullPath((Join-Path $project $_)) }
$sources += [IO.Path]::GetFullPath((Join-Path $PSScriptRoot 'checkpoint-exit-tests.cs'))
$compileLog = Join-Path $qa 'compile.log'
& 'C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe' /nologo /noconfig /target:exe /reference:System.dll ('/out:' + $exe) @sources *> $compileLog
$code = $LASTEXITCODE
Get-Content -LiteralPath $compileLog
Write-Output "checkpoint-exit-compile: exit=$code"
if ($code -ne 0) { throw "Checkpoint/exit harness compilation failed (exit $code)." }
foreach ($mode in $Modes) {
    & $exe $mode *> (Join-Path $qa ($mode + '.log'))
    $code = $LASTEXITCODE
    Get-Content -LiteralPath (Join-Path $qa ($mode + '.log'))
    Write-Output "checkpoint-exit-${mode}: exit=$code"
    if ($code -ne 0) { throw "Checkpoint/exit $mode failed (exit $code)." }
}
Write-Output 'Checkpoint/exit offline checks: exit=0. Real native Quit/save/reopen remains Main-owned.'
