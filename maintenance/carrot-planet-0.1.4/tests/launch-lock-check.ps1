[CmdletBinding()]
param([switch]$CheckInstalledIsolation)
$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
. (Join-Path $project 'launch-preview.ps1') -LibraryOnly
$layout = Get-CarrotLayout $project
$qa = Join-Path $layout.Package ('qa/launch-lock-' + [Guid]::NewGuid().ToString('N'))
[void][IO.Directory]::CreateDirectory($qa)
$signal = Join-Path $qa 'held'
$release = Join-Path $qa 'release'
$fixture = Join-Path $qa 'hold.ps1'
$holder = @'
param([string]$Project,[string]$Signal,[string]$Release)
$ErrorActionPreference='Stop'
. (Join-Path $Project 'launch-preview.ps1') -LibraryOnly
$layout=Get-CarrotLayout $Project
$mutex=Enter-CarrotLock $layout
try {
 [IO.File]::WriteAllText($Signal,'held')
 $timer=[Diagnostics.Stopwatch]::StartNew()
 while(-not [IO.File]::Exists($Release) -and $timer.Elapsed.TotalSeconds -lt 15){Start-Sleep -Milliseconds 50}
} finally {$mutex.ReleaseMutex();$mutex.Dispose()}
'@
[IO.File]::WriteAllText($fixture, $holder)
$shell = Join-Path $env:SystemRoot 'System32/WindowsPowerShell/v1.0/powershell.exe'
$arguments = '-NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "' + $fixture + '" -Project "' + $project + '" -Signal "' + $signal + '" -Release "' + $release + '"'
$child = Start-Process -FilePath $shell -ArgumentList $arguments -WindowStyle Hidden -PassThru
$watch = [Diagnostics.Stopwatch]::StartNew()
while(-not [IO.File]::Exists($signal) -and $watch.Elapsed.TotalSeconds -lt 6){Start-Sleep -Milliseconds 50}
try {
 if(-not [IO.File]::Exists($signal)){throw 'Holder did not acquire the mutex.'}
 $busy = Enter-CarrotLock $layout -AllowBusy
 if($null -ne $busy){$busy.ReleaseMutex();$busy.Dispose();throw 'Contended launch must not acquire the lock.'}
 $strictRejected = $false
 try {$unexpected=Enter-CarrotLock $layout; $unexpected.ReleaseMutex();$unexpected.Dispose()}
 catch {if($_.Exception.Message -like '*already in progress*'){$strictRejected=$true}else{throw}}
 if(-not $strictRejected){throw 'Preparation must still refuse a contended lock.'}
 $before=@(Get-CarrotGameProcesses $layout).Count
 $watch.Restart()
 & $shell -NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -File (Join-Path $project 'launch-preview.ps1') -NoErrorDialog
 if($LASTEXITCODE -ne 0){throw 'Repeated shortcut invocation failed while opening.'}
 if($watch.Elapsed.TotalSeconds -gt 5){throw 'Repeated shortcut did not return promptly.'}
 if(@(Get-CarrotGameProcesses $layout).Count -ne $before){throw 'Contended launch changed the game process count.'}
 Write-Output 'PASS: concurrent shortcut returns successfully without a second game; preparation remains exclusive.'
} finally {[IO.File]::WriteAllText($release,'release')}
if(-not $child.WaitForExit(5000) -or $child.ExitCode -ne 0){throw 'Holder did not release normally.'}
$available=Enter-CarrotLock $layout
try {if($null -eq $available){throw 'Lock could not be reacquired after release.'}}
finally {if($null -ne $available){$available.ReleaseMutex();$available.Dispose()}}
$rejected=$false
try {Get-CarrotPath (Join-Path $qa '../escape') $qa | Out-Null} catch {$rejected=$true}
if(-not $rejected){throw 'Path boundary guard was lost.'}
if((Get-CarrotPath $qa $layout.Package) -cne [IO.Path]::GetFullPath($qa)){throw 'Valid owned path rejected.'}
$modulePath=Join-Path $layout.Modules ''
if(([IO.File]::GetAttributes($modulePath) -band [IO.FileAttributes]::ReparsePoint) -ne 0){
 $rejected=$false
 try {Get-CarrotPath $modulePath | Out-Null} catch {$rejected=$true}
 if(-not $rejected){throw 'Writable redirected path was accepted.'}
 Get-CarrotPath $modulePath -AllowReadOnlyLinks | Out-Null
}
Write-Output 'PASS: lock releases normally; path escape and redirected-write guards remain enforced.'

if ($CheckInstalledIsolation) {
    [void](Assert-CarrotManifest $layout -CheckSource)
    & {
        function Get-CarrotInputFiles { throw 'simulated unprepared developer source' }
        [void](Assert-CarrotManifest $layout)
        $sourceRejected = $false
        try { [void](Assert-CarrotManifest $layout -CheckSource) }
        catch {
            if ($_.Exception.Message -ne 'simulated unprepared developer source') { throw }
            $sourceRejected = $true
        }
        if (-not $sourceRejected) { throw 'Developer verification skipped the source check.' }
    }
    Write-Output 'PASS: shortcut verification uses the installed build when developer sources are unprepared.'
}
