param([string]$GameRoot='', [string]$SourceRoot=(Split-Path -Parent $PSScriptRoot))
$ErrorActionPreference='Stop'
# Source-only guard: parse C#, never compile/load a game DLL, launch or install.
# GameRoot is accepted for the shared Nx runner; it is deliberately unused.
[Reflection.Assembly]::LoadFrom((Join-Path $PSHOME 'Microsoft.CodeAnalysis.dll')) | Out-Null
[Reflection.Assembly]::LoadFrom((Join-Path $PSHOME 'Microsoft.CodeAnalysis.CSharp.dll')) | Out-Null
$trees=@{}
foreach($file in @('AntMenu.cs','AntOverlay.cs','AntShell.cs')){
 $path=Join-Path $SourceRoot $file
 $tree=[Microsoft.CodeAnalysis.CSharp.CSharpSyntaxTree]::ParseText([IO.File]::ReadAllText($path))
 $errors=@($tree.GetDiagnostics() | Where-Object Severity -eq Error)
 if($errors.Count){throw ($file+': '+($errors -join '; '))}
 $trees[$file]=$tree.GetRoot()
}
function Body([string]$file,[string]$method){
 $nodes=@($trees[$file].DescendantNodes() | Where-Object { $_.GetType().Name -eq 'MethodDeclarationSyntax' -and $_.Identifier.ValueText -eq $method })
 if($nodes.Count -ne 1){throw "Expected one method: $file/$method"}
 return $nodes[0].Body.ToString()
}
$script:checks=0
function Check([bool]$condition,[string]$message){if(!$condition){throw $message};$script:checks++}
$menu=$trees['AntMenu.cs'].ToFullString()
$draw=Body AntMenu.cs Draw
$hit=Body AntMenu.cs Hit
$paint=Body AntMenu.cs PaintButton
$panel=Body AntMenu.cs Panel
Check ($menu -notmatch 'AntGame\.ToggleMenuInput\s*\(') 'IMGUI must not toggle B (including held KeyDown repeats).'
Check ($draw.Contains('eventType!=0&&eventType!=1&&eventType!=4&&eventType!=5&&eventType!=7')) 'Layout/Used must not create or activate menu controls.'
Check ($draw.Contains('AntGame.MenuBEvent(eventType==4)')) 'Fast B presses must share the physical key latch and receive key-up.'
Check ($paint.Contains('if(eventType==7)')) 'Native Button must be paint-only.'
$buttonCalls=@($trees['AntMenu.cs'].DescendantNodes() | Where-Object { $_.GetType().Name -eq 'InvocationExpressionSyntax' -and $_.Expression.ToString() -eq 'N.Invoke' -and $_.ArgumentList.Arguments[0].ToString() -eq 'buttonMethod' })
Check ($buttonCalls.Count -eq 1 -and $paint.Contains($buttonCalls[0].ToString())) 'A button/input/home route still depends on native transient control IDs.'
Check ($hit.Contains('mouseButton!=0') -and $hit.Contains('eventType==0&&inside') -and $hit.Contains('eventType==1&&pressedControl==key')) 'Clicks require one primary-button down/up on the same control.'
Check ($hit.Contains('(mouseX-ox)/scale') -and $hit.Contains('(mouseY-oy)/scale') -and $hit.Contains('px>=x&&px<x+w&&py>=y&&py<y+h')) 'Hit tests must invert the same scaled, centered coordinate system as drawing.'
Check ($hit.Contains('"panel:"+tab+":"+picker') -and $draw.Contains('if(eventType==1)pressedControl=null')) 'A release outside a control/modal must cancel the old gesture.'
Check ($draw.Contains('if(eventType==0&&!pointerUsed){focusedInput=0;selectAll=false;}')) 'Background clicks must release text focus.'
Check ((Body AntMenu.cs SetOpen).Contains('SuspendInput()') -and (Body AntShell.cs OpenSettings).Contains('AntMenu.SuspendInput()')) 'Closing/opening native settings must discard stale input focus and gestures.'
Check ($panel.Contains('"TikMnG",titleStyle') -and $panel.Contains('AntShell.ToggleSettings();return;') -and $panel.Contains('"Kapat · B")){SetOpen(false);return;}')) 'Header title/settings/close routes regressed.'
Check ((Body AntShell.cs ToggleSettings).Contains('Escape()') -and (Body AntShell.cs Escape).Contains('if(SettingsOpen)N.Call(settings,"Close");else OpenSettings();')) 'Header and Escape must share the native settings open/close session.'
# Extract the real header rectangles; check placement at compact and HD sizes.
$rects=@{}
foreach($match in [regex]::Matches($panel,'Button\((\d+),(\d+),(\d+),(\d+),"(Oyun Ayarları|Kapat · B)"\)')){
 $rects[$match.Groups[5].Value]=@([double]$match.Groups[1].Value,[double]$match.Groups[2].Value,[double]$match.Groups[3].Value,[double]$match.Groups[4].Value)
}
Check ($rects.Count -eq 2) 'Missing header click targets.'
$left=$rects['Oyun Ayarları'];$right=$rects['Kapat · B']
Check ($left[0]+$left[2] -le $right[0]) 'Settings and close click targets overlap.'
foreach($size in @(@(800,600),@(960,540),@(1280,720),@(1920,1080))){
 $scale=[math]::Min(1.0,[math]::Min(($size[0]-16)/900.0,($size[1]-16)/620.0))
 $offsetX=($size[0]-900*$scale)/2;$offsetY=($size[1]-620*$scale)/2
 foreach($rect in $rects.Values){
  Check ($offsetX+$rect[0]*$scale -ge 0 -and $offsetY+$rect[1]*$scale -ge 0 -and $offsetX+($rect[0]+$rect[2])*$scale -le $size[0] -and $offsetY+($rect[1]+$rect[3])*$scale -le $size[1]) 'A header click target leaves the viewport.'
 }
}
Check ($menu.Contains('"helper_timed"') -and $menu.Contains('"helper_big_timed"')) 'Both helper actions must be selectable.'
$level=Body AntMenu.cs HelperLevel
Check ($level.Contains('NumberStyles.None') -and $level.Contains('level<0||level>500') -and $level.Contains('text??DefaultLevel(action)')) 'Independent helper level needs strict 0..500 validation and legacy fallback.'
Check ((Body AntMenu.cs DefaultLevel).Contains('action=="helper_big_timed"?"20":"0"')) 'Normal/big helper defaults must be 0/20.'
Check ((Body AntMenu.cs DefaultAmount).Contains('a==2||a==3?"20"') -and (Body AntMenu.cs ChooseAction).Contains('if(Unit(testAction)!=Unit(a))testAmount=DefaultAmount(a)')) 'Growth default must be 20 without replacing a custom selection when reopened/reselected.'
Check ((Body AntMenu.cs ReadSettings).Contains('amount=Str(r,"amount","")') -and (Body AntMenu.cs ReadSettings).Contains('level=Str(r,"level",DefaultLevel(action))')) 'Reload must preserve saved quantities and independent helper level.'
Check ((Body AntMenu.cs Save).Contains('level=HelperLevel(r.action,r.level)') -and (Body AntMenu.cs StoredInteraction).Contains('level=level')) 'Gift/interaction saves dropped helper level.'
Check ((Body AntMenu.cs GiftsTab).Contains('Input(1000+at,') -and (Body AntMenu.cs TestsTab).Contains('Input(7,') -and (Body AntMenu.cs GiftsTab).Contains('TryAction(r.action,r.amount,r.level)')) 'Gift row and separate test need independently editable level.'
$trial=Body AntMenu.cs TryAction
Check ($trial.Contains('HelperLevel(action,levelText)') -and $trial.Contains('AntGame.ApplyWithLevel(action,amount,') -and $trial.Contains('IsHelper(action)?(int?)level:null') -and $trial -notmatch '\bSave\(|\bRequest\(') 'Tests must send seconds/level independently without saving gift mappings.'
Check ((Body AntMenu.cs BellyHud).Contains('AntDigestion.Capacity') -and (Body AntMenu.cs GrowthPreview).Contains('AntDigestion.Capacity') -and (Body AntMenu.cs GrowthPreview) -notmatch 'FattenedCapacity') 'HUD/preview must read the authoritative digestion capacity.'
$waiting=@($trees['AntOverlay.cs'].DescendantNodes() | Where-Object { $_.GetType().Name -eq 'IfStatementSyntax' -and $_.Condition.ToString() -eq 'AntNativeFood.ExcessWaiting>0' })
Check ($waiting.Count -eq 1) 'Expected one waiting-fruit card.'
$card=$waiting[0].Statement.ToString()
Check (([regex]::Matches($card,'HelperPortrait\(')).Count -eq 1 -and $card.Contains('84,batch.Avatar') -and $card.Contains('break;') -and $card.Contains('waitingCountStyle') -and $card.Contains('waitingNameStyle')) 'Waiting card requires one large circular sender photo and readable amount/name, with no side avatars.'
$portrait=Body AntOverlay.cs Portrait
Check ($portrait.Contains('int side=PortraitSide(info.FullName)') -and $portrait.Contains('slot.Bytes==length&&slot.ShortSide==side') -and $portrait.Contains('side<slot.ShortSide')) 'Same-key HD upgrades must be detected despite unchanged timestamps; late thumbnails cannot downgrade.'
Check ($portrait.Contains('NativeImages.Load(info.FullName,IntPtr.Zero)') -and $portrait.IndexOf('NativeImages.Load(') -lt $portrait.IndexOf('NativeImages.Release(slot.Texture)') -and $portrait -notmatch 'slot.Texture=IntPtr.Zero') 'Decode failure must preserve the currently visible thumbnail.'
Check ($portrait.Contains('actualSide<slot.ShortSide') -and $portrait.Contains('slot.ShortSide=actualSide') -and $portrait.Contains('imageBudget--') -and $portrait.Contains('images.Count>=80')) 'Decoded dimensions and bounded native cache must remain authoritative.'
Write-Output "PASS: $checks source/AST guards (3 C# files parsed); header geometry, single B owner, settings/focus, helper seconds+level, waiting portrait/HD refresh. No compile, installation or native UI/LIVE validation."
