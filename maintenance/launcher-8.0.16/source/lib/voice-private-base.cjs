'use strict';
const fs=require('node:fs'),fsp=fs.promises,path=require('node:path'),crypto=require('node:crypto');
const {assertSafePath,safeRelativePath,hashFile}=require('./download.cjs');
const baseFile=name=>['CAAAHR.exe','UnityPlayer.dll','UnityCrashHandler64.exe','baselib.dll','steam_api64.dll','steam_api.dll'].includes(name)||/^(CAAAHR_Data|MonoBleedingEdge|D3D12)\//.test(name);
const mac=(secret,value)=>crypto.createHmac('sha256',secret).update(JSON.stringify(value)).digest('hex');
async function regular(file){const stat=await fsp.lstat(assertSafePath(file));if(!stat.isFile()||stat.nlink!==1)throw Error('Sesli Sürüş temel dosyası normal bir dosya olmalı.');return stat;}
async function prepareVoicePrivateBase({gameDirectory,dataDirectory,steamBaseDirectory,signal}){
    const data=assertSafePath(path.resolve(dataDirectory));
    const source=gameDirectory ? assertSafePath(path.resolve(gameDirectory)) : null;
    const destination=assertSafePath(steamBaseDirectory?path.resolve(steamBaseDirectory):data+'-steam-base'),proofFile=path.join(data,'steam-base-proof.json'),keyFile=path.join(data,'.steam-base-key');
    const inside=(a,b)=>a===b||a.startsWith(b+path.sep);
    if([source,data,destination].filter(Boolean).some((a,i,all)=>all.some((b,j)=>i!==j&&(inside(a.toLowerCase(),b.toLowerCase())||inside(b.toLowerCase(),a.toLowerCase())))))throw Error('Steam, kayıt ve ayrı oyun klasörleri birbirinden ayrı olmalı.');
    if(fs.existsSync(proofFile)){
        const proof=JSON.parse(await fsp.readFile(assertSafePath(proofFile),'utf8')),secret=await fsp.readFile(assertSafePath(keyFile));
        if(secret.length!==32||proof.value?.schema!==1||proof.value?.game!=='caahr'||!Array.isArray(proof.value?.files)||proof.value.files.length>20000||!/^[a-f0-9]{64}$/.test(proof.mac||'')||!crypto.timingSafeEqual(Buffer.from(proof.mac,'hex'),Buffer.from(mac(secret,proof.value),'hex')))throw Error('Sesli Sürüş ayrı oyun kopyasının kaydı doğrulanamadı.');
        if(!proof.value.files.some(row=>row.path==='CAAAHR.exe')||!proof.value.files.some(row=>row.path==='UnityPlayer.dll'))throw Error('Sesli Sürüş temel dosya kaydı eksik.');
        const names=new Set();
        for(const row of proof.value.files){signal?.throwIfAborted();safeRelativePath(row.path);if(!baseFile(row.path)||names.has(row.path.toLowerCase())||!/^[a-f0-9]{64}$/.test(row.sha256)||!Number.isSafeInteger(row.bytes)||row.bytes<0)throw Error('Geçersiz temel dosya kaydı.');names.add(row.path.toLowerCase());const file=path.join(destination,row.path);if((await regular(file)).size!==row.bytes||await hashFile(file,signal)!==row.sha256)throw Error('Sesli Sürüş ayrı oyun kopyası bozuk; Steam güncellemesiyle üzerine yazılmadı.');}
        return destination;
    }
    if (!source) throw Error('İlk kurulum için Steam’den ücretsiz CAAAHR! Demo oyununu kurun.');
    if(fs.existsSync(destination))throw Error('Sesli Sürüş tanınmayan ayrı oyun klasörüne yazılmadı.');
    const names=[];
    async function walk(dir,prefix=''){
        for(const entry of await fsp.readdir(assertSafePath(dir),{withFileTypes:true})){
            const name=prefix+entry.name;safeRelativePath(name);
            if(!baseFile(name)&&!['CAAAHR_Data','MonoBleedingEdge','D3D12'].includes(name))continue;
            if(entry.isDirectory())await walk(path.join(dir,entry.name),name+'/');
            else if(entry.isFile()){await regular(path.join(source,name));names.push(name);if(names.length>20000)throw Error('Sesli Sürüş temel dosya sınırı aşıldı.');}
            else throw Error('Sesli Sürüş Steam temel dosyalarında bağlantı kabul edilmez.');
        }
    }
    await walk(source);if(!names.includes('CAAAHR.exe')||!names.includes('UnityPlayer.dll'))throw Error('Sesli Sürüş Steam demosunun temel dosyaları eksik.');
    await fsp.mkdir(data,{recursive:true});
    let secret;
    try{secret=await fsp.readFile(assertSafePath(keyFile));if(secret.length!==32)throw Error('Geçersiz Sesli Sürüş doğrulama anahtarı.');}catch(error){if(error.code!=='ENOENT')throw error;secret=crypto.randomBytes(32);await fsp.writeFile(assertSafePath(keyFile),secret,{flag:'wx',mode:0o600});}
    const staging=assertSafePath(destination+'-install-'+crypto.randomUUID());await fsp.mkdir(staging,{recursive:true});const files=[];
    for(const name of names.sort()){
        signal?.throwIfAborted();const from=assertSafePath(path.join(source,name)),to=assertSafePath(path.join(staging,name)),stat=await regular(from),sha256=await hashFile(from,signal);
        await fsp.mkdir(path.dirname(to),{recursive:true});await fsp.copyFile(from,to,fs.constants.COPYFILE_EXCL);
        if((await regular(to)).size!==stat.size||await hashFile(to,signal)!==sha256||await hashFile(from,signal)!==sha256)throw Error('Steam demosu kopyalama sırasında değişti. Ayrı kopya etkinleştirilmedi.');files.push({path:name,bytes:stat.size,sha256});
    }
    signal?.throwIfAborted();const value={schema:1,game:'caahr',files};await fsp.rename(staging,destination);
    const temporary=proofFile+'.tmp';await fsp.writeFile(temporary,JSON.stringify({value,mac:mac(secret,value)}),{flag:'wx',mode:0o600});await fsp.rename(temporary,proofFile);return destination;
}
module.exports={prepareVoicePrivateBase};
