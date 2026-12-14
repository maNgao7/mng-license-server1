param([Parameter(Mandatory=$true)][string]$GameRoot)
$ErrorActionPreference='Stop'
$assembly=[Reflection.Assembly]::LoadFrom((Join-Path $GameRoot 'TikMnG.Ant.dll'))
$progress=$assembly.GetType('TikMnG.Ant.AntProgression',$true)
$digest=$assembly.GetType('TikMnG.Ant.AntDigestion',$true)
$game=$assembly.GetType('TikMnG.Ant.AntGame',$true)
function Rule([string]$name,[int]$level){$progress.GetMethod($name).Invoke($null,@($level))}
function Belly([string]$name,[object[]]$values=@()){$digest.GetMethod($name).Invoke($null,$values)}
function Stored{$digest.GetProperty('Stored').GetValue($null)}
if((Rule 'BellyCapacity' 0) -ne 50000){throw 'Baseline belly capacity'}
if($progress.GetField('DefaultHelperSeconds').GetRawConstantValue() -ne 60){throw 'Helper default must be sixty seconds'}
for($level=0;$level -lt 500;$level++){
 $gain=(Rule 'BodyScale' ($level+1))-(Rule 'BodyScale' $level)
 if([Math]::Abs($gain-0.26) -gt 0.00003){throw 'Each level must add ten percent of the base body, without exponential growth'}
 if([Math]::Abs((Rule 'HelperScale' $level)/(Rule 'BodyScale' $level)-1.5) -gt 0.00001 -or (Rule 'HelperRate' $level) -lt (Rule 'HelperRate' 0)){throw 'Helper must stay fifty percent larger and collect at least as much'}
 if((Rule 'BellyCapacity' ($level+1)) -lt (Rule 'BellyCapacity' $level) -or (Rule 'BiteAmount' ($level+1)) -lt (Rule 'BiteAmount' $level)){throw 'Growth must not reduce capacity or collection'}
 $capacity=Rule 'BellyCapacity' $level
 if($capacity -ne 50000){throw 'All stages fill after fifty thousand fruit'}
 foreach($name in 'BodyScale','BiteInterval','Reach'){$v=Rule $name $level;if([double]::IsNaN($v) -or [double]::IsInfinity($v) -or $v -le 0){throw ('Non-finite progression: '+$name)}}
 if((Rule 'NativeStatLevel' $level) -gt 24){throw 'Five hundred mod levels must not overflow the native stat curves'}
}
$game.GetField('Level').SetValue($null,[int]0)
Belly 'Reset' | Out-Null
if((Belly 'Store' @([int]52000)) -ne 50000 -or (Stored) -ne 50000){throw 'Capacity must prevent excess intake'}
if(!(Belly 'BeginDump')){throw 'Right click must start emptying'}
$emptied=0L
1..3 | ForEach-Object {$emptied+=Belly 'Advance' @([single]0.05)}
if($emptied -ne 50000 -or (Stored) -ne 0 -or $digest.GetProperty('IsEmptying').GetValue($null)){throw 'Full fifty-thousand belly must empty within one second'}
Belly 'Restore' @([long]8000,[long]4000,[long]1000) | Out-Null
if((Belly 'Advance' @([single]1)) -ne 4000 -or (Stored) -ne 4000){throw 'Saved partial dump must resume without deleting new food'}
$game.GetField('Level').SetValue($null,[int]500)
if($digest.GetProperty('Capacity').GetValue($null) -ge 5000000){throw 'Maximum belly must not swallow the whole five-million garden'}
if((Rule 'BodyScale' 1000000) -ne (Rule 'BodyScale' 500) -or (Rule 'BellyCapacity' -1) -ne 50000){throw 'Out-of-range levels must clamp safely'}
Write-Output 'PASS: 500 finite percentage-growth levels; bounded native stats; fixed fifty-thousand fullness; helpers and quick stationary dump'
