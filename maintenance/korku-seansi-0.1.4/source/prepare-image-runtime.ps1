param([string]$PreviewRoot,[string]$SourceModules='D:/TikMnG-GitHub-Araclari/runtime/npm-tools/node_modules')
$ErrorActionPreference='Stop'
if(-not $PreviewRoot){$workspace=Split-Path -Parent (Split-Path -Parent $PSScriptRoot);$PreviewRoot=Join-Path $workspace 'outputs/last-call-market-preview-0.1.0'}
$version=Get-Content -LiteralPath (Join-Path $SourceModules 'sharp/package.json') -Raw|ConvertFrom-Json
if($version.version -ne '0.35.5'){throw 'Doğrulanmış profil dönüştürücü sürümü bulunamadı.'}
$target=Join-Path $PreviewRoot 'bridge/image-runtime/node_modules'
[void][IO.Directory]::CreateDirectory($target)
foreach($name in @('sharp','detect-libc','semver','@img/colour','@img/sharp-win32-x64')){
 $source=Join-Path $SourceModules $name
 if(-not(Test-Path -LiteralPath $source)){throw ('Profil dönüştürücü bağımlılığı eksik: '+$name)}
 $destination=Join-Path $target $name
 [void][IO.Directory]::CreateDirectory((Split-Path -Parent $destination))
 if(-not(Test-Path -LiteralPath $destination)){Copy-Item -LiteralPath $source -Destination $destination -Recurse}
}
& node -e 'const sharp=require(process.argv[1]); sharp({create:{width:8,height:8,channels:3,background:"#5a7799"}}).webp().toBuffer().then(b=>sharp(b).png().toBuffer()).then(b=>{if(b.readUInt32BE(0)!==0x89504e47)throw Error("PNG check");process.stdout.write("Profil WebP/PNG dönüştürücü hazır.\n")}).catch(e=>{console.error(e.message);process.exitCode=1})' (Join-Path $target 'sharp')
if($LASTEXITCODE -ne 0){throw 'Profil dönüştürücü yerel doğrulaması başarısız.'}
