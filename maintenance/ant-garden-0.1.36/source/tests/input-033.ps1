param([Parameter(Mandatory=$true)][string]$GameRoot)
$ErrorActionPreference='Stop'
$a=[Reflection.Assembly]::LoadFrom((Join-Path $GameRoot 'TikMnG.Ant.dll'))
$edit=$a.GetType('TikMnG.Ant.AntTextInput',$true).GetMethod('Edit')
function ResetInput([string]$text='', [bool]$selected=$false){$script:value=$text;$script:caret=$text.Length;$script:selected=$selected}
function Key([int]$code,[int]$character=0,[bool]$control=$false,[string]$paste='', [bool]$numeric=$true,[int]$max=16){
 $args=[object[]]@($script:value,$code,[char]$character,$control,$paste,$max,$numeric,[int]$script:caret,[bool]$script:selected,$false)
 $script:value=$edit.Invoke($null,$args);$script:caret=$args[7];$script:selected=$args[8];$script:finished=$args[9]
}
ResetInput '100' $true
foreach($digit in [char[]]'123'){Key ([int]$digit);Key 0 ([int]$digit)}
if($value -ne '123'){throw "Physical + text event doubled digits: $value"}
ResetInput
foreach($digit in [char[]]'11'){Key 49;Key 0 49}
if($value -ne '11'){throw 'Two intentional identical digits were incorrectly deduplicated'}
ResetInput
Key 257;Key 0 49;Key 258;Key 0 50
if($value -ne '12'){throw 'Numpad key/text event duplicated or lost input'}
Key 8
if($value -ne '1'){throw 'Backspace removed the wrong number of characters'}
Key 97 0 $true;Key 118 0 $true '2.000.000';Key 0 118 $true
if($value -ne '2.000.000'){throw 'Paste doubled, lost selection or accepted shortcut text'}
Key 278;Key 127
if($value -ne '.000.000'){throw 'Home/delete caret editing regressed'}
Key 97 0 $true;Key 0 65
if($value -ne '.000.000' -or !$selected){throw 'Invalid numeric character replaced selection'}
Key 13
if(!$finished){throw 'Enter failed to finish editing'}
ResetInput
foreach($character in [char[]]'rasım'){Key 0 ([int]$character) $false '' $false}
if($value -ne 'rasım'){throw 'Text input lost Turkish translated characters'}
ResetInput
Key 0 49;Key 0 49;Key 0 49
if($value -ne '111'){throw 'Legitimate translated keyboard repeat was lost'}
ResetInput
Key 118 0 $true '12345' $true 3
if($value -ne '123'){throw 'Paste bypassed input length limit'}
$menu=[IO.File]::ReadAllText((Join-Path (Split-Path -Parent $PSScriptRoot) 'AntMenu.cs'))
if(!$menu.Contains('AntTextInput.Edit(') -or $menu.Contains('inputKey>=48') -or $menu.Contains('inputKey>=256')){throw 'Menu still inserts numeric physical key codes separately'}
Write-Output 'PASS: physical+translated digits, intentional 11, numpad, repeat, selection, paste, editing commands, Turkish text, length and real menu handoff.'
