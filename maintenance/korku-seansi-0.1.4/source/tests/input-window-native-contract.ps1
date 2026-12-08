$ErrorActionPreference='Stop'
if($PSVersionTable.PSVersion.Major -lt 7){
 & pwsh.exe -NoProfile -File $PSCommandPath
 if($LASTEXITCODE -ne 0){throw 'Focused native API contract test failed.'}
 return
}
$project=Split-Path -Parent $PSScriptRoot
$workspace=Split-Path -Parent (Split-Path -Parent $project)
$game=Join-Path $workspace 'outputs/last-call-market-preview-0.1.0/game'
$managed=Join-Path $game 'LastCallMarket_Data/Managed'
$folder=Join-Path $workspace 'outputs/last-call-market-input-window-sprint-check/native-contract'
[void][IO.Directory]::CreateDirectory($folder)
if(-not(Test-Path -LiteralPath (Join-Path $project 'MarketPresentationAudio.cs'))){throw 'Wait for main-owned MarketPresentationAudio before compiling this slice.'}
$refs=@('mscorlib.dll','netstandard.dll','System.dll','System.Core.dll','LastCall.dll','Fusion.Runtime.dll','Fusion.Common.dll','Fusion.Sockets.dll','Fusion.Unity.dll','Fusion.Log.dll','Newtonsoft.Json.dll','Unity.InputSystem.dll','UnityEngine.dll')
$refs+=Get-ChildItem -LiteralPath $managed -Filter 'UnityEngine.*Module.dll' | ForEach-Object Name
$argsList=@('/nologo','/target:library','/platform:x64','/nostdlib','/langversion:5',('/out:"'+(Join-Path $folder 'MarketInputWindow.Check.dll')+'"'))
$argsList+=@($refs|Select-Object -Unique|ForEach-Object {'/reference:"'+(Join-Path $managed $_)+'"'})
$argsList+='/reference:"'+(Join-Path $game 'BepInEx/core/0Harmony.dll')+'"'
foreach($name in @('MarketVoiceHearing.cs','MarketVoicePolicy.cs','MarketMicrophoneInput.cs','MarketMicrophoneSettings.cs','TimerKeyLatch.cs','MarketWindow.cs','MarketAtomicFile.cs','MarketFootstepAudio.cs','MarketPresentationAudio.cs')){
 $argsList+='"'+(Join-Path $project $name)+'"'
}
$argsList+='"'+(Join-Path $PSScriptRoot 'InputWindowIntegrationStubs.cs')+'"'
$rsp=Join-Path $folder 'focused.rsp'
[IO.File]::WriteAllLines($rsp,$argsList,(New-Object Text.UTF8Encoding($false)))
& C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe /noconfig ('@'+$rsp)
if($LASTEXITCODE -ne 0){throw 'Focused native API contract compilation failed.'}
foreach($name in @('UnityEngine.CoreModule.dll','Fusion.Common.dll','Fusion.Runtime.dll','LastCall.dll')){[void][Reflection.Assembly]::LoadFrom((Join-Path $managed $name))}
$nativeAssembly=[Reflection.Assembly]::LoadFrom((Join-Path $managed 'LastCall.dll'))
$voiceType=$nativeAssembly.GetType('LastCall.Player.PlayerVoice',$true)
$flags=[Reflection.BindingFlags]'Instance,NonPublic,Public'
foreach($field in @('recorder','balance','health','speaking','heldNoise','pendingNoise')){
 if($null -eq $voiceType.GetField($field,$flags)){throw ('Native voice field changed: '+$field)}
}
$recorder=$voiceType.GetField('recorder',$flags).FieldType
foreach($property in @('RecordingEnabled','TransmitEnabled','VoiceDetectionThreshold')){
 $member=$recorder.GetProperty($property,$flags)
 if($null -eq $member -or -not $member.CanRead -or -not $member.CanWrite){throw ('Native recorder API changed: '+$property)}
}
foreach($method in @('UpdateMicrophone','TakeVoice','FixedUpdateNetwork')){
 if($null -eq $voiceType.GetMethod($method,$flags)){throw ('Native voice method changed: '+$method)}
}
if(-not $voiceType.GetProperty('CurrentNoise',$flags).CanWrite){throw 'Native CurrentNoise reset API missing.'}
$hearing=Get-Content -LiteralPath (Join-Path $project 'MarketVoiceHearing.cs') -Raw
foreach($contract in @('MarketPresentationAudio.SuppressMicrophone','HarmonyPatch(typeof(PlayerVoice), "TakeVoice")','HarmonyPatch(typeof(PlayerVoice), "FixedUpdateNetwork")','MarketVoiceHearing.Silence(__instance)','HeldField.SetValue(voice,0f);PendingField.SetValue(voice,0f)')){
 if(-not $hearing.Contains($contract)){throw ('Voice gate wiring missing: '+$contract)}
}
$window=Get-Content -LiteralPath (Join-Path $project 'MarketWindow.cs') -Raw
if($window -match 'IsZoomed\(handle\)\)Toggle'){throw 'Maximize must never force borderless.'}
if(-not $window.Contains('state.ObserveNormal(Screen.width,Screen.height,false,IsZoomed(handle),false,now)')){throw 'Maximized dimensions must not overwrite normal window size.'}
'Focused input/window/hearing API slice compiled against pinned native DLLs; main API stubs only. No full plugin build, DLL install, game control, actual microphone, audio or LIVE test.'
