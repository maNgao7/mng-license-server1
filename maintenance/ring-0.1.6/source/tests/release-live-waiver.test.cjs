'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process');

test('LIVE waiver is opt-in for authorized 0.1.5/0.1.6 and cannot skip or hide a failing native smoke',()=>{
 const root=path.resolve(__dirname,'..'),fixture=path.resolve(root,'../verification/waiver-gate-fixture');
 fs.mkdirSync(path.join(fixture,'tests'),{recursive:true});
 fs.writeFileSync(path.join(fixture,'tests/verify-live-ring.ps1'),'param([string]$AppRoot)\n$global:ringEvidenceChecks++\nreturn $false\n');
 const result=spawnSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',String.raw`
$ErrorActionPreference='Stop'
$tokens=$null;$errors=$null
$ast=[System.Management.Automation.Language.Parser]::ParseFile($env:RING_GATE_FILE,[ref]$tokens,[ref]$errors)
if($errors.Count){throw 'Gate syntax invalid'}
$parameter=$ast.ParamBlock.Parameters | Where-Object {$_.Name.VariablePath.UserPath -eq 'SkipLiveEvidence'}
if(-not $parameter -or $parameter.DefaultValue){throw 'Waiver must default off'}
$ifs=$ast.FindAll({param($a) $a -is [System.Management.Automation.Language.IfStatementAst]},$true)
$guard=$ifs | Where-Object {$_.Clauses[0].Item1.Extent.Text -eq '$SkipLiveEvidence'} | Select-Object -First 1
$matches=$ifs | Where-Object {$_.Clauses[0].Item1.Extent.Text -eq '-not $FoundationOnly'} | Select-Object -First 1
if(-not $guard -or -not $matches){throw 'Missing waiver or match gate'}
$guardCode=[scriptblock]::Create($guard.Extent.Text)
$matchCode=[scriptblock]::Create($matches.Extent.Text.Replace('$PSScriptRoot','$env:RING_WAIVER_TESTS'))
$env:RING_WAIVER_TESTS=Join-Path $env:RING_WAIVER_FIXTURE 'tests'
$boxProjectRoot=$env:RING_WAIVER_FIXTURE
function node {$global:ringNativeCalls++;$global:LASTEXITCODE=$global:ringNativeExit}
Push-Location $env:RING_WAIVER_FIXTURE
try {
 foreach($scenario in @('strict','waived','waived-previous','native-failed','wrong-version','foundation-only')){
  $SkipLiveEvidence=$scenario -ne 'strict';$FoundationOnly=$scenario -eq 'foundation-only'
  $version=if($scenario -eq 'wrong-version'){'0.1.7'}elseif($scenario -eq 'waived-previous'){'0.1.5'}else{'0.1.6'}
  @{version=$version}|ConvertTo-Json|Set-Content package.json
  $global:ringNativeCalls=0;$global:ringEvidenceChecks=0;$global:ringNativeExit=if($scenario -eq 'native-failed'){1}else{0}
  $failure='';$output=@()
  try {$output=@(& $guardCode;& $matchCode)}catch{$failure=$_.Exception.Message}
  switch($scenario){
   'strict' {if($failure -notlike '*live gift-to-punch*' -or $global:ringEvidenceChecks -ne 1 -or $global:ringNativeCalls -ne 0){throw "Default gate accepted missing LIVE evidence: failure=$failure evidence=$global:ringEvidenceChecks native=$global:ringNativeCalls"}}
   'waived' {if($failure -or $global:ringEvidenceChecks -ne 0 -or $global:ringNativeCalls -ne 1 -or ($output -join ' ') -notlike '*USER WAIVER*Genuine LIVE*remain unverified*'){throw 'Waiver failed to disclose its limits or require native smoke'}}
   'waived-previous' {if($failure -or $global:ringEvidenceChecks -ne 0 -or $global:ringNativeCalls -ne 1){throw 'Previous authorized release stopped accepting its waiver'}}
   'native-failed' {if($failure -notlike '*Native ring and second match regression failed*' -or $global:ringNativeCalls -ne 1){throw 'Waiver hid a native smoke failure'}}
   'wrong-version' {if($failure -notlike '*only to Ring 0.1.5*' -or $global:ringNativeCalls -ne 0){throw 'Waiver escaped its release scope'}}
   'foundation-only' {if($failure -notlike '*requires the full gate*' -or $global:ringNativeCalls -ne 0){throw 'Waiver accepted a foundation-only pass'}}
  }
 }
 'Six LIVE waiver/default/native-failure scenarios passed'
}finally{Pop-Location}
`],{cwd:root,encoding:'utf8',env:{...process.env,RING_GATE_FILE:path.join(__dirname,'release-gate.ps1'),RING_WAIVER_FIXTURE:fixture},windowsHide:true});
 assert.equal(result.status,0,result.stdout+result.stderr);
 assert.match(result.stdout,/Six LIVE waiver\/default\/native-failure scenarios passed/);
});
