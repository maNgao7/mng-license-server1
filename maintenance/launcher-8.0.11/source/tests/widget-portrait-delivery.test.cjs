'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const test=require('node:test');
const {createWidgetPortraits}=require('../lib/widget-portraits.cjs');
const id='11111111-1111-4111-8111-111111111111';
const local='./tikmng/media/file/'+id;
const avatar='/widget/gift-assets/portrait-'+id+'.png';
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function fixture(options={}){
    const folder=fs.mkdtempSync(path.join(os.tmpdir(),'tikmng-portrait-test-'));
    const file=path.join(folder,id+'.png');fs.writeFileSync(file,'fixture');
    const calls={sources:[],downloads:[],info:0};
    let clock=100000;
    const engine={
        PortraitCache:class{
            info(){calls.info++;return {width:720,height:720};}
            file(value){return value===id&&fs.existsSync(file)?file:'';}
            get(urls){calls.downloads.push(urls);if(urls.length&&!fs.existsSync(file))fs.writeFileSync(file,'fixture');return Promise.resolve(urls.length?local:'');}
            close(){}
        },
        ProfileSources:class{get(name){calls.sources.push(name);return options.source?options.source(name):Promise.resolve([{urls:['https://portrait.test/'+name],profile:{nickname:'Known '+name}}]);}close(){}},
        VsPortraits:class{cached(){return null;}get(){return Promise.resolve(null);}close(){}},
        portraitCandidates:data=>data.avatar?[{rank:3,urls:[data.avatar]}]:[]
    };
    const open=()=>createWidgetPortraits({folder,engine,now:()=>clock});
    return {folder,file,calls,open,advance:n=>clock+=n,cleanup:()=>fs.rmSync(folder,{recursive:true,force:true})};
}
test('selected identity starts portrait discovery without a new live event',async()=>{
    const f=fixture(),p=f.open();try{
        assert.equal(p.lookup('@Selected_User').username,'selected_user');
        await p.idle('selected_user');
        assert.deepEqual(f.calls.sources,['selected_user']);
        assert.equal(p.lookup('selected_user').avatar,avatar);
        assert.equal(p.lookup('selected_user').nickname,'Known selected_user');
    }finally{p.close();f.cleanup();}
});
test('late event URL bypasses a pending username-only lookup and userInfo is normalized',async()=>{
    let finish;const deferred=new Promise(resolve=>finish=resolve);
    const f=fixture({source:()=>deferred}),p=f.open();try{
        p.lookup('viewer');await tick();
        p.observe({userInfo:{uniqueId:'viewer',avatarUrl:'https://portrait.test/live'}});
        await tick();
        assert.equal(p.row({username:'viewer'}).avatar,avatar);
        assert.deepEqual(f.calls.downloads,[['https://portrait.test/live']]);
        p.observe({username:'viewer',userInfo:{uniqueId:'someone_else',avatarUrl:'https://portrait.test/wrong'}});
        await tick();assert.equal(f.calls.downloads.length,1);
    }finally{finish([]);await p.idle();p.close();f.cleanup();}
});
test('verified owner and nickname survive restart without querying every cached image at startup',async()=>{
    const f=fixture();let p=f.open();try{
        p.lookup('winner');await p.idle();p.close();
        const index=JSON.parse(fs.readFileSync(path.join(f.folder,'people-v1.json'),'utf8'));
        assert.equal(index.schemaVersion,1);assert.equal(index.people[0].username,'winner');
        const count=f.calls.info;p=f.open();assert.equal(f.calls.info,count);
        assert.equal(p.lookup('winner').avatar,avatar);
        assert.equal(p.lookup('winner').nickname,'Known winner');
        assert.equal(f.calls.info,count+1);assert.equal(f.calls.sources.length,1);
    }finally{p.close();f.cleanup();}
});
test('deleted cached file falls back to fresh discovery and malformed owner index is harmless',async()=>{
    const f=fixture();let p=f.open();try{
        p.lookup('winner');await p.idle();p.close();fs.unlinkSync(f.file);
        p=f.open();assert.equal(p.lookup('winner').avatar,undefined);await p.idle();p.close();
        fs.writeFileSync(path.join(f.folder,'people-v1.json'),'{broken');p=f.open();
        assert.equal(p.row({username:'winner'}).avatar,undefined);
    }finally{p.close();f.cleanup();}
});
test('live portrait URLs and explicit selections still resolve after the background discovery budget',async()=>{
 const f=fixture(),p=f.open();try{
  for(let i=0;i<60;i++){p.observe({username:'viewer_'+i});await p.idle();}
  assert.equal(f.calls.sources.length,60);
  p.observe({username:'late_viewer',avatarUrl:'https://portrait.test/late'});await p.idle();
  assert.equal(p.row({username:'late_viewer'}).avatar,avatar);
  p.lookup('selected_after_flood');await p.idle();
  assert.equal(p.row({username:'selected_after_flood'}).avatar,avatar);
  assert.equal(f.calls.sources.length,61);
 }finally{p.close();f.cleanup();}
});
test('race portrait lookup repairs a persisted owner whose cached file was removed',async()=>{
 const f=fixture();let p=f.open();try{
  p.lookup('winner');await p.idle();p.close();fs.unlinkSync(f.file);p=f.open();
  assert.equal(await p.racePortrait('winner',{}),f.file);assert.equal(f.calls.sources.length,2);
 }finally{p.close();f.cleanup();}
});
