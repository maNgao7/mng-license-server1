[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$workspace = Split-Path -Parent (Split-Path -Parent $project)
$qa = Join-Path $workspace 'outputs/carrot-planet-preview-0.1.0/qa/economy'
$compiler = 'C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe'
New-Item -ItemType Directory -Path $qa -Force | Out-Null

function Check([string]$Name, [string]$Command, [string[]]$Arguments) {
    $log = Join-Path $qa ($Name + '.log')
    & $Command @Arguments *> $log
    $code = $LASTEXITCODE
    Get-Content -LiteralPath $log
    if ($code -ne 0) { throw "$Name failed: exit $code" }
    Write-Output "${Name}: exit=0"
}

# Actual metadata signatures/RVAs, not guessed UI method names. This reads the
# inspection evidence and hashes the installed original without starting it.
$metadata = Get-Content -Raw -LiteralPath (Join-Path $workspace 'outputs/carrot-planet-inspection-20261202/metadata.json') | ConvertFrom-Json
if ($metadata.metadata_version -ne 108 -or $metadata.engine -ne '6000.6.8f1') { throw 'Unexpected metadata/Unity version.' }
foreach ($inputFile in $metadata.input_sha256.PSObject.Properties) {
    if ((Get-FileHash -LiteralPath $inputFile.Name -Algorithm SHA256).Hash -ine $inputFile.Value) { throw "Native input changed: $($inputFile.Name)" }
}
$expected = @(
    @('CarrotPlanet.Net.NetPlayer', 'Put', 'void', 'int,double', '0x6bb120'),
    @('CarrotPlanet.Net.NetPlayer', 'ServerTakeAll', 'bool', 'ref int,ref double', '0x6c7460'),
    @('CarrotPlanet.Net.NetWorld', 'Credit', 'void', 'double,int,bool', '0x6feb00'),
    @('CarrotPlanet.Net.NetContent', 'StateOrder', 'void', '', '0x68e3c0'),
    @('CarrotPlanet.Net.NetContent', 'Progress', 'void', 'CarrotPlanet.OrderKind,double', '0x67dae0')
)
foreach ($row in $expected) {
    $type = @($metadata.types | Where-Object full_name -CEQ $row[0])
    $method = @($type.methods | Where-Object name -CEQ $row[1])
    if ($method.Count -ne 1 -or $method[0].return_type_name -cne $row[2] -or (($method[0].parameters | ForEach-Object type) -join ',') -cne $row[3] -or $method[0].native_rva -cne $row[4]) { throw "Native signature mismatch: $($row[0]).$($row[1])" }
    Write-Output ('SIGNATURE ' + $method[0].signature + ' RVA=' + $row[4])
}
$worldType = $metadata.types | Where-Object full_name -CEQ 'CarrotPlanet.Net.NetWorld'
$bank = @($worldType.fields | Where-Object name -CEQ '_bank')
if ($bank.Count -ne 1 -or $bank[0].type -cne 'FishNet.Object.Synchronizing.SyncVar`1<double>' -or $bank[0].offset -ne 248) { throw 'Native wallet field mismatch.' }
Write-Output 'native signatures and original input hashes: passed'

$rules = Join-Path $qa 'rules-tests.exe'
Check 'rules-compile' $compiler @('/nologo', '/noconfig', '/target:exe', ('/out:' + $rules), (Join-Path $project 'ModRules.cs'), (Join-Path $PSScriptRoot 'test.cs'))
Check 'rules-tests' $rules @()
$harness = Join-Path $qa 'native-economy-tests.exe'
Check 'economy-compile' $compiler @('/nologo', '/noconfig', '/target:exe', ('/out:' + $harness), (Join-Path $project 'ModRules.cs'), (Join-Path $project 'NativeEconomy.cs'), (Join-Path $PSScriptRoot 'native-economy-tests.cs'))
foreach ($mode in @('success', 'before', 'after', 'save', 'take', 'precision')) { Check ('economy-' + $mode) $harness @($mode) }
Write-Output 'Offline economy checks passed. Native IL2CPP invocation, game behavior and final release gate remain Main-owned.'
