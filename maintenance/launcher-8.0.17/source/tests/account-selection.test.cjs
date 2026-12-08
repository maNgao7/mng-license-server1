'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { accountChangesOwner } = require('../lib/account-selection.cjs');

test('the same live owner survives re-selection, case changes and inactive list removal', () => {
    for (const status of ['connecting','connected','waiting','error','disconnected']) {
        assert.equal(accountChangesOwner({previous:'Example_1',next:'@example_1',channel:'example_1',liveUsername:'EXAMPLE_1',status}),false);
    }
    assert.equal(accountChangesOwner({previous:'a',next:'b',channel:'a',liveUsername:'a'}),true);
    assert.equal(accountChangesOwner({previous:'a',next:'a',channel:'b',liveUsername:'a'}),true);
    assert.equal(accountChangesOwner({previous:'a',next:'a',channel:'a',liveUsername:'b'}),true);
    assert.equal(accountChangesOwner({previous:'a',next:'',channel:'a',liveUsername:'a'}),true);
});

function handlers() {
    const source=fs.readFileSync(path.join(__dirname,'../main.js'),'utf8');
    const selected=source.slice(source.indexOf('ipcMain.handle("tiktok-hesap-kaydet"'),source.indexOf('ipcMain.handle("tiktok-baglan"'));
    const registered=new Map(), values=new Map([['tiktok_accounts',['alpha','beta']],['tiktok_active_account','alpha']]);
    const calls=[];
    const context={String,require:name=>{assert.equal(name,'./lib/account-selection.cjs');return {accountChangesOwner};},
        ipcMain:{handle:(name,fn)=>registered.set(name,fn)},
        store:{get:(key,fallback)=>values.has(key)?values.get(key):fallback,set:(key,value)=>values.set(key,value)},
        widgetChannel:'alpha',widgetLiveStatus:{status:'connecting',username:'alpha'},
        gameLiveOwner:{manualDisconnect:()=>calls.push('game-owner')},
        platform:{disconnect:()=>calls.push('platform')},
        widgetKanaliniDegistir:name=>{calls.push('channel:'+name);context.widgetChannel=name;},
        widgetTikTokBaglantisiniKapat:async()=>calls.push('direct')};
    vm.runInNewContext(selected,context);
    return {run:(name,username)=>registered.get(name)(null,{username}),values,calls,context};
}

test('real account IPC handlers preserve an in-flight connection when saving or selecting the same account', async()=>{
    for(const action of ['tiktok-hesap-kaydet','tiktok-hesap-sec']) {
        const f=handlers(); assert.equal((await f.run(action,'alpha')).basarili,true);
        assert.deepEqual(f.calls,[]);
        assert.equal(f.values.get('tiktok_active_account'),'alpha');
    }
});
test('real account IPC changes close each old owner once and update the channel',async()=>{
    for(const action of ['tiktok-hesap-kaydet','tiktok-hesap-sec']) {
        const f=handlers();await f.run(action,'beta');
        assert.deepEqual(f.calls,['game-owner','platform','channel:beta','direct']);
    }
});
test('deleting an inactive account does not stop the current owner; deleting the active one does',async()=>{
    const inactive=handlers();await inactive.run('tiktok-hesap-sil','beta');
    assert.deepEqual(inactive.calls,[]);assert.equal(inactive.values.get('tiktok_active_account'),'alpha');
    const active=handlers();await active.run('tiktok-hesap-sil','alpha');
    assert.deepEqual(active.calls,['game-owner','platform','channel:beta','direct']);
    assert.equal(active.values.get('tiktok_active_account'),'beta');
});

test('saving a new account retains the full list and persists the newest selection', async () => {
    const f=handlers();
    const existing=Array.from({length:24},(_,index)=>'user_'+index);
    f.values.set('tiktok_accounts',existing);
    const result=await f.run('tiktok-hesap-kaydet','newest');
    assert.equal(result.active,'newest');
    assert.equal(f.values.get('tiktok_active_account'),'newest');
    assert.deepEqual([...f.values.get('tiktok_accounts')],['newest',...existing]);
});

test('repeated Connect on the current connected or connecting account reuses its session', async () => {
    const source=fs.readFileSync(path.join(__dirname,'../main.js'),'utf8');
    const begin=source.indexOf('function widgetTikTokYenidenBaglan(');
    const code=source.slice(begin,source.indexOf('function widgetYayinOturumunuBaslat(',begin));
    for (const phase of ['connected','connecting','error']) {
        let starts=0,reuses=0,resets=0;
        const status={status:phase,username:'example',reason:phase==='error'?'rate-limit':'connected',nextRetryAt:Date.now()+60000};
        const context={app:{isQuiting:false},widgetLiveSession:{status:()=>status,
            ensureStarted:()=>{reuses++;return Promise.resolve(status);},start:()=>{starts++;return Promise.resolve(status);}},
            widgetKanaliniTemizle:value=>String(value).toLowerCase(),widgetStreamHealth:{reset:()=>resets++},
            gameAccountLive:{claimPrimary:()=>{}},widgetHealthRoom:'',Date,Promise};
        vm.runInNewContext(code,context);
        await context.widgetTikTokYenidenBaglan('EXAMPLE');
        await context.widgetTikTokYenidenBaglan('example');
        assert.equal(starts,0);assert.equal(resets,0);assert.equal(reuses,phase==='error'?0:2);
    }
});
