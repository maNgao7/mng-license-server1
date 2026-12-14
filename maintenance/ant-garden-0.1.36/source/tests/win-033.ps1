param([Parameter(Mandatory=$true)][string]$GameRoot)
$ErrorActionPreference='Stop'
$a=[Reflection.Assembly]::LoadFrom((Join-Path $GameRoot 'TikMnG.Ant.dll'))
$type=$a.GetType('TikMnG.Ant.AntWinProgress',$true);$win=[Activator]::CreateInstance($type)
if($win.Wins -ne 0 -or $win.Target -ne 10 -or $win.Fraction -ne 0){throw 'Default must be 0 / 10 WIN'}
foreach($i in 1..100){$null=$win.Advance($false,[single]0.1)}
if($win.Wins -ne 0){throw 'An occupied garden awarded a WIN'}
$null=$win.Advance($true,[single]9)
if($win.Wins -ne 0 -or $win.Countdown -ne 1){throw 'WIN countdown timing wrong'}
$null=$win.Advance($false,[single]0.5)
if($win.Countdown -ne 10){throw 'A new fruit/rain must cancel the countdown'}
$null=$win.Advance($true,[single]10)
if($win.Wins -ne 1 -or !$win.RefillPending){throw 'Clearing the garden must award once and reserve refill'}
foreach($i in 1..100){$null=$win.Advance($true,[single]10)}
if($win.Wins -ne 1){throw 'Pending refill awarded duplicate WINs'}
$win.Refilled();$win.SetTarget(2);$null=$win.Advance($true,[single]10)
if($win.Wins -ne 2 -or !$win.Complete -or $win.Fraction -ne 1){throw 'Configured target did not complete'}
$win.Refilled();$null=$win.Advance($true,[single]10)
if($win.Wins -ne 1){throw 'A new series must start at one after the completed target'}
$win.Refilled();$win.SetTarget(1000000000)
foreach($bad in @(0,-1,1000000001)){$threw=$false;try{$win.SetTarget($bad)}catch{$threw=$true};if(!$threw){throw 'Invalid WIN goal accepted'}}
$win.Refilled();$null=$win.Advance($true,[single]0);$null=$win.Advance($true,[single]::NaN)
if($win.Countdown -ne 10){throw 'Paused or invalid time advanced countdown'}
$visual=[Activator]::CreateInstance($type)
foreach($digit in 10..1){
 $null=$visual.Advance($true,[single]0.01)
 if(!$visual.IsCounting -or $visual.DisplaySeconds -ne $digit -or $visual.Wins -ne 0){throw ('Centered countdown digit incorrect: '+$digit)}
 $null=$visual.Advance($true,[single]0.99)
}
if($visual.Wins -ne 1 -or $visual.IsCounting -or $visual.Celebration -le 0){throw 'Final digit did not become exactly one WIN and +1 feedback'}
$visual.Refilled();$null=$visual.Advance($false,[single]1)
if($visual.Celebration -le 0 -or $visual.Wins -ne 1){throw '+1 disappeared before it could be shown over the fresh garden'}
$null=$visual.Advance($false,[single]2)
if($visual.Celebration -ne 0){throw '+1 feedback never ended'}
$null=$visual.Advance($true,[single]0.1);$null=$visual.Advance($false,[single]0.1)
if($visual.IsCounting -or $visual.DisplaySeconds -ne 10 -or $visual.Wins -ne 1){throw 'New fruit left a stale center countdown or awarded another WIN'}
$manual=[Activator]::CreateInstance($type)
if(!$manual.ApplyAction('gift-win-1',2) -or $manual.Wins -ne 2 -or !$manual.ClearFruitPending -or !$manual.RefillPending -or $manual.AwardText -ne '+2'){throw 'Artı WIN did not grant the exact amount and reserve fruit clearing'}
if($manual.ApplyAction('gift-win-1',2) -or $manual.Wins -ne 2){throw 'Replayed Artı WIN counted twice'}
$manual.Refilled()
if(!$manual.ApplyAction('gift-win-2',-1) -or $manual.Wins -ne 1 -or $manual.ClearFruitPending -or $manual.RefillPending){throw 'Eksi WIN changed the world or failed to reduce the counter'}
$null=$manual.ApplyAction('gift-win-3',-100)
if($manual.Wins -ne 0){throw 'Eksi WIN went below zero'}
$root=Join-Path ([IO.Path]::GetTempPath()) ('ant-win-033-'+[guid]::NewGuid().ToString('N'))
[IO.Directory]::CreateDirectory($root)|Out-Null
try{
 $api=$a.GetType('TikMnG.Ant.AntWin',$true)
 $api.GetMethod('Initialize').Invoke($null,[object[]]@([string]$root))|Out-Null
 $api.GetMethod('SetTarget').Invoke($null,@([int]25))|Out-Null
 $api.GetMethod('Initialize').Invoke($null,[object[]]@([string]$root))|Out-Null
 if($api.GetProperty('Progress').GetValue($null).Target -ne 25){throw 'WIN target did not survive reopening'}
 $saved=Get-Content -Raw -LiteralPath (Join-Path $root 'tikmng-win-v1.json')|ConvertFrom-Json
 if($saved.Schema -ne 1 -or $saved.Wins -ne 0){throw 'Versioned WIN persistence is invalid'}
 $api.GetMethod('ApplyAction').Invoke($null,[object[]]@('persisted-gift',[int]3))|Out-Null
 $api.GetMethod('Initialize').Invoke($null,[object[]]@([string]$root))|Out-Null
 $api.GetMethod('ApplyAction').Invoke($null,[object[]]@('persisted-gift',[int]3))|Out-Null
 if($api.GetProperty('Progress').GetValue($null).Wins -ne 3){throw 'WIN replay after restart awarded a duplicate'}
}finally{foreach($file in Get-ChildItem -LiteralPath $root -File){Remove-Item -LiteralPath $file.FullName};[IO.Directory]::Delete($root)}
$src=Split-Path -Parent $PSScriptRoot;$game=[IO.File]::ReadAllText((Join-Path $src 'AntGame.cs'));$code=[IO.File]::ReadAllText((Join-Path $src 'AntWin.cs'));$menu=[IO.File]::ReadAllText((Join-Path $src 'AntMenu.cs'))
if(!$game.Contains('AntWin.Tick(dt)') -or !$menu.Contains('WinHud(sw,sh)') -or !$menu.Contains('WIN Ayarı')){throw 'WIN behavior is not integrated into actual game and B menu'}
if(!$menu.Contains('WinCountdown(sw,sh)') -or !$menu.Contains('(sw-440*scale)*.5f') -or !$menu.Contains('(sh-330*scale)*.5f') -or !$menu.Contains('FruitBadge(52,151,40') -or !$menu.Contains('award?win.AwardText:win.DisplaySeconds')){throw 'Center fruit badge/countdown/+1 is not wired to the actual HUD'}
if(!$game.Contains('AntWin.ApplyAction(id,action=="add_win"?amount:-amount)') -or !$code.Contains('AntGame.NewRound(Progress.ClearFruitPending)') -or !$menu.Contains('Label(12,78,104,23,"TikMnG"') -or $menu.Contains('"Bahçede "+remaining')){throw 'WIN actions or requested TikMnG/WIN footer placement regressed'}
foreach($guard in @('AntNativeFood.PendingAdd==0','AntNativeFood.ExcessWaiting==0','AntNativeFood.InFlight==0','AntVacuumEffects.ActiveCount==0','!AntNativeFood.IsPreparing')){if(!$code.Contains($guard)){throw ('WIN ignores pending world work: '+$guard)}}
Write-Output 'PASS: 0/10 defaults, ten-second clear, cancellation, exact award, pending refill replay, goal/series, pause, persistence and world-busy integration.'

# add_win/remove_win are exercised by the new native action regression.
