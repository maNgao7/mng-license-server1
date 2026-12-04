import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
const {chromium}=createRequire(import.meta.url)('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

test('large admin lists stay bounded, every record remains searchable, and a large backup imports through the actual UI',async t=>{
    const licenses=Array.from({length:10_003},(_,i)=>({id:String(i),kod:'UI-'+i,musteri_adi:'Test '+i,sure_birim:'gun',sure_miktar:7,durum:'beklemede'}));
    const batches=[],errors=[];
    const server=http.createServer(async(req,res)=>{
        const url=new URL(req.url,'http://localhost');
        if(url.pathname.startsWith('/api/admin/')){
            res.setHeader('Content-Type','application/json');
            if(url.pathname.endsWith('/lisanslar-senkronize')){
                let text='';for await(const part of req)text+=part;
                batches.push({bytes:Buffer.byteLength(text),rows:JSON.parse(text).lisanslar});
                return res.end(JSON.stringify({eklenen:JSON.parse(text).lisanslar.length,toplam:10_003+batches.reduce((n,b)=>n+b.rows.length,0)}));
            }
            return res.end(JSON.stringify(url.pathname.endsWith('/lisanslar')?licenses:url.pathname.endsWith('/talepler')?[]:{ok:true}));
        }
        const name=url.pathname==='/admin/'?'index.html':url.pathname.replace('/admin/','');
        if(!/^[a-z0-9.-]+$/i.test(name)){res.statusCode=404;return res.end();}
        const file=new URL('../admin/public/'+name,import.meta.url);
        if(!fs.existsSync(file)){res.statusCode=404;return res.end();}
        res.setHeader('Content-Type',name.endsWith('.html')?'text/html':name.endsWith('.css')?'text/css':'text/javascript');
        res.end(fs.readFileSync(file));
    });await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));
    const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});t.after(()=>browser.close());
    const page=await browser.newPage({viewport:{width:1400,height:950}});page.on('pageerror',e=>errors.push(e.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/admin/`);
    await page.locator('#resultCount').filter({hasText:'10003 kayıt'}).waitFor();
    assert.equal(await page.locator('tr[data-license]').count(),100);
    assert.equal(await page.locator('#licensePage').innerText(),'1 / 101');
    await page.locator('#licenseNext').click();assert.equal(await page.locator('#licensePage').innerText(),'2 / 101');
    await page.locator('#search').fill('UI-10002');
    assert.equal(await page.locator('tr[data-license]').count(),1);
    assert.equal(await page.locator('tr[data-license]').getAttribute('data-license'),'UI-10002');
    assert.equal(await page.locator('#licensePagination').isHidden(),true);
    await page.locator('#search').fill('');
    const backup=Array.from({length:10_005},(_,i)=>({kod:'RESTORE-'+i,notlar:'ş'.repeat(450)}));
    page.on('dialog',dialog=>dialog.accept());
    await page.locator('#importFile').setInputFiles({name:'test-backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(backup))});
    await page.locator('#toast').filter({hasText:'10005 lisans eklendi.'}).waitFor();
    assert.equal(batches.flatMap(b=>b.rows).length,10_005);
    assert.ok(batches.every(b=>b.bytes<2_000_000&&b.rows.length<=500));
    assert.deepEqual(errors,[]);
    fs.mkdirSync(new URL('./artifacts/',import.meta.url),{recursive:true});
    await page.screenshot({path:new URL('./artifacts/admin-capacity-10k.png',import.meta.url).pathname.replace(/^\/([A-Za-z]:)/,'$1')});
});
