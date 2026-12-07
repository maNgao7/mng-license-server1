$ErrorActionPreference='Stop'
if($PSVersionTable.PSVersion.Major -lt 7){
 & pwsh.exe -NoProfile -File $PSCommandPath
 if($LASTEXITCODE -ne 0){throw 'Story voice model failed.'}
 return
}
$project=Split-Path -Parent $PSScriptRoot
$taskRoot=Join-Path ([IO.Path]::GetTempPath()) ('market-story-model-'+[Guid]::NewGuid().ToString('N'))
[void][IO.Directory]::CreateDirectory($taskRoot)
try {
 $taskOutside=Join-Path $taskRoot 'outside';[void][IO.Directory]::CreateDirectory($taskOutside)
 $taskLink=Join-Path $taskRoot 'linked-story'
 New-Item -ItemType Junction -Path $taskLink -Target $taskOutside | Out-Null
 $sources=@((Join-Path $project 'MarketStoryVoicePolicy.cs'),(Join-Path $project 'MarketStoryVoice.cs'),(Join-Path $project 'MarketAnnouncerVoice.cs'),(Join-Path $project 'MarketAnnouncerPolicy.cs'),(Join-Path $project 'MarketPresentationAudio.cs'),(Join-Path $PSScriptRoot 'StoryVoiceTests.cs'))
 $refs=@((Join-Path $PSHOME 'Newtonsoft.Json.dll'))+@(Get-ChildItem -LiteralPath (Join-Path $PSHOME 'ref') -Filter '*.dll' | ForEach-Object FullName)
 $types=Add-Type -Path $sources -ReferencedAssemblies $refs -CompilerOptions @('/langversion:5','/nowarn:0649,1701') -PassThru
 $entry=($types|Where-Object FullName -eq 'TikMnG.Market.StoryVoiceTests').GetMethod('Main')
 $taskArgs=[object[]]::new(1);$taskArgs[0]=[string[]]@($taskRoot,(Join-Path $taskLink 'voice.wav'))
 [void]$entry.Invoke($null,$taskArgs)
 $catalog=Get-Content -LiteralPath (Join-Path $project 'assets/story-voice-lines.json') -Raw | ConvertFrom-Json
 if($catalog.schemaVersion -ne 1 -or $catalog.audioGenerated -ne $true -or $catalog.voiceStatus -ne 'ready-selected' -or $catalog.selectedVoiceId -ne '01-genc-nefesli-korkmus' -or $catalog.lines.Count -ne 14){throw 'Story catalog must retain the explicitly selected voice and all fourteen cues.'}
 $taskIds=@($catalog.lines|ForEach-Object id)
 if(($taskIds|Select-Object -Unique).Count -ne 14 -or @($catalog.lines|Where-Object { -not $_.text }).Count){throw 'Story IDs/transcripts missing.'}
 if(($taskIds -join ',') -ne 'entry,monster,discovery,five_minutes,thirty_seconds,gift_stop,gift_why,idle,death,close_call,quiet,gift_leave,first_catch,gift_help'){throw 'Catalog IDs differ from the approved fourteen cue identities.'}
 'Fourteen Turkish transcripts and the user-selected synthetic character voice retained; fixture tests never change the actual selection.'
} finally {
 # Remove only the exact test-owned junction, then the resolved mktemp subtree.
 if(Test-Path -LiteralPath (Join-Path $taskRoot 'linked-story')){[IO.Directory]::Delete((Join-Path $taskRoot 'linked-story'))}
 $taskResolved=[IO.Path]::GetFullPath($taskRoot)
 if([IO.Path]::GetDirectoryName($taskResolved) -ne [IO.Path]::GetFullPath([IO.Path]::GetTempPath()).TrimEnd('\') -or [IO.Path]::GetFileName($taskResolved) -notlike 'market-story-model-*'){throw 'Test cleanup target outside owned temporary root.'}
 Remove-Item -LiteralPath $taskResolved -Recurse -Force
}
