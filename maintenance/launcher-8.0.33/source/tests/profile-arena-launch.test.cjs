'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const {EventEmitter} = require('node:events');
const {launchPostVs, widgetWindowOptions} = require('../lib/post-vs-launch.cjs');
const {validate} = require('../lib/install-paths.cjs');
const base = 'http://127.0.0.1:44235';
const relay = 'https://fixture.invalid/overlays/' + 'a'.repeat(43) + '/widget/view/post-vs';
const arena = (target, currentRelay = relay, origin = base) => widgetWindowOptions(target, origin, 'duel', currentRelay, 'profile-arena');
const root = path.resolve(__dirname, '..');
const project = 'C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/apps/profile-arena';

function temporary(t) {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'tikmng-arena33-'));
    t.after(() => {
        assert.equal(path.dirname(path.resolve(folder)), path.resolve(os.tmpdir()));
        assert.ok(path.basename(folder).startsWith('tikmng-arena33-'));
        fs.rmSync(folder, {recursive:true, force:true});
    });
    return folder;
}

test('arena registration uses its own full ZIP, landscape cover and 8.0.33 requirement', async () => {
    const registry = require('../lib/published-games.json');
    const rows = registry.games.filter(game => game.id === 'profile-arena');
    assert.equal(rows.length, 1);
    const game = rows[0];
    assert.equal(game.title, 'Profil Arenası');
    assert.equal(game.definition.id, game.id);
    assert.equal(game.definition.klasor, game.id);
    assert.equal(game.definition.nativeExecutable, undefined);
    assert.match(game.url, /\/profile-arena-0\.1\.0\/Profil-Arenasi-0\.1\.0-Windows\.zip$/);
    assert.match(game.requirements, /8\.0\.33/);
    assert.equal(require('../package.json').version, '8.0.33');
    const sharp = require('D:/TikMnG-GitHub-Araclari/runtime/npm-tools/node_modules/sharp');
    const image = await sharp(path.join(root, 'renderer/assets/game-covers/profile-arena.webp')).metadata();
    assert.equal(image.width, 1280); assert.equal(image.height, 800);
});

test('dispatch maps only arena to resources/app and keeps all three data roots separate', async () => {
    const source = fs.readFileSync(path.join(root, 'main.js'), 'utf8');
    const start = source.indexOf("if (uygulama === 'post-vs' || uygulama === 'profile-tournament'");
    const block = source.slice(start, source.indexOf("if(uygulama==='profile-duel')", start));
    for (const [id, mode] of [['post-vs','duel'],['profile-tournament','tournament'],['profile-arena','duel']]) {
        let captured;
        const dispatch = vm.runInNewContext('(async()=>{' + block + '})', {
            uygulama:id, path, app:{getPath:name => path.join('fixture',name)},
            session:{tiktokUser:'',stage:async (_id,_label,action) => action()}, BrowserWindow:class {},
            oyunKlasoruBul:game => path.join('fixture','games',game),sharedGiftAssetsDirectory:() => 'gifts',
            require:name => name === 'electron' ? {session:{}} : {launchPostVs:options => {captured = options; return {basarili:true};}},
        });
        assert.equal((await dispatch()).basarili, true);
        assert.equal(captured.gameId, id);
        assert.equal(captured.desktopMode, mode);
        assert.equal(captured.directory, path.join('fixture','games',id, ...(id === 'profile-arena' ? ['resources','app'] : [])));
        assert.equal(captured.dataDirectory, path.join('fixture','userData',id));
    }
});

test('installer requires a full root EXE plus resources/app, rejecting source-only and incomplete layouts', t => {
    const folder = temporary(t);
    const files = ['ProfilArenasi.exe','resources/app/package.json','resources/app/src/server.mjs','resources/app/src/core.mjs',
        'resources/app/web/launcher.html','resources/app/web/widget.html','resources/app/web/broadcast-document.html',
        'resources/app/tools/desktop.cjs','resources/app/tools/desktop-live.cjs','resources/app/tools/desktop-portraits.cjs'];
    for (const file of files) {fs.mkdirSync(path.dirname(path.join(folder,file)),{recursive:true});fs.writeFileSync(path.join(folder,file),'fixture');}
    assert.equal(validate(folder,'profile-arena',{}), true);
    assert.equal(validate(path.join(folder,'resources/app'),'profile-arena',{}), false);
    for (const file of ['ProfilArenasi.exe','resources/app/src/server.mjs']) {
        fs.unlinkSync(path.join(folder,file));
        assert.equal(validate(folder,'profile-arena',{}), false);
        fs.writeFileSync(path.join(folder,file),'fixture');
    }
    assert.equal(validate('', 'profile-arena', {}), false);
});

test('arena preview/rehearsal and local themed winners match the project desktop policy', () => {
    const desktop = require(path.join(project, 'tools/desktop.cjs')).widgetWindowOptions;
    for (const query of ['view=profiles','view=bar','view=winners','view=winners&theme=love&preview=1',
        'view=preview&preview=1&key=fixture_admin_key','view=preview&preview=1&effects=1']) {
        const target = base + '/widget?' + query;
        assert.deepEqual(arena(target), desktop(target, base, null, 'duel'));
    }
    for (const target of [base + '/widget?view=preview&preview=1',base + '/widget?view=preview&preview=1&key=a&key=b',
        base + '/widget?view=preview&preview=1&effects=1&extra=1',base + '/widget?view=winners&theme=bad',
        base + '/widget?view=winners&theme=love&theme=ko',base + '/control?view=profiles',
        base + '/widget?view=profiles&key=private',base + '/widget?view=bar#extra']) assert.equal(arena(target).action,'deny',target);
});

test('arena HTTPS profiles/bar/winners trust only the current relay and reject remote admin previews', () => {
    for (const view of ['profiles','bar','winners']) assert.equal(arena(relay + '?view=' + view).action, 'allow');
    assert.equal(arena(relay + '?view=winners&theme=holiday').action,'allow');
    for (const target of [relay.replace('a'.repeat(43),'b'.repeat(43)) + '?view=profiles',
        relay.replace('fixture.invalid','other.invalid') + '?view=bar',relay.replace('https:','http:') + '?view=profiles',
        relay + '?view=preview&preview=1&key=secret',relay + '?view=preview&preview=1&effects=1',
        relay + '?view=profiles&key=secret',relay + '?view=bar&view=bar',relay + '?view=winners&preview=1'])
        assert.equal(arena(target).action,'deny',target);
    assert.equal(arena(relay + '?view=bar','').action,'deny');
    assert.equal(arena(base + '/widget?view=preview&preview=1&effects=1','').action,'allow');
});

test('existing duel and tournament window policies remain byte-for-byte compatible', () => {
    const previous = require('D:/TikMnG-Launcher-8.0.32-work/lib/post-vs-launch.cjs').widgetWindowOptions;
    for (const mode of ['duel','tournament']) for (const view of ['profiles','bar','votes','queue','tournament','tournament-gifts','tournament-winners','tournament-leaders','tournament-alltime']) {
        for (const target of [base + '/widget?view=' + view,relay + '?view=' + view,base + '/widget?view=' + view + '&preview=1'])
            assert.deepEqual(widgetWindowOptions(target,base,mode,relay),previous(target,base,mode,relay));
    }
});

test('arena opens offline through the shared LIVE adapter and releases each owner once', async t => {
    const folder = temporary(t), data = path.join(folder,'profile-arena');
    const closed = {shared:0,live:0,relay:0};
    let window, liveOptions, overlayOptions, relayBase = relay.slice(0,-'/widget/view/post-vs'.length);
    const session = {closed:false,disposers:new Set(),stage:async (_id,_label,action) => action(),
        markReady(message){this.ready = message;},async close(){if(this.closed)return;this.closed=true;for(const dispose of this.disposers)await dispose();}};
    t.after(() => session.close());
    class Window extends EventEmitter {
        constructor(options){super();this.options=options;this.webContents=new EventEmitter();this.webContents.setWindowOpenHandler=fn=>{this.open=fn;};this.webContents.isDestroyed=()=>false;}
        removeMenu(){} show(){this.shown=true;} focus(){} isDestroyed(){return false;}
        async loadURL(url){this.url=url;assert.equal((await fetch(url)).status,200);}
    }
    await launchPostVs({directory:project,dataDirectory:data,session,BrowserWindow:Window,gameId:'profile-arena',
        createSharedLive:async()=>({url:'http://127.0.0.1:1234',token:'fixture-token',close(){closed.shared++;}}),
        createOverlay:options=>{overlayOptions=options;return{start(){},status:()=>({status:'connected'}),urlFor:url=>relayBase ? relayBase + new URL(url).pathname + new URL(url).search : '',close(){closed.relay++;}};},
        onWindow:value=>{window=value;},liveFactory:options=>{liveOptions=options;return{subscribeSharedEvents:()=>()=>{},getParticipants:()=>[],getGiftCatalog:()=>[],getLiveStatus:()=>({status:'disconnected'}),close(){closed.live++;}};},
    });
    assert.equal(window.options.title,'TikMnG · Profil Arenası');assert.equal(window.shown,true);
    assert.equal(overlayOptions.namespace,'profile-arena');
    assert.equal(liveOptions.env.MNG_SHARED_LIVE_TOKEN,'fixture-token');
    assert.equal(liveOptions.desktopIndependent,undefined);
    assert.equal(liveOptions.folder,path.join(data,'portraits'));
    assert.equal(window.open({url:relay + '?view=winners&theme=ko'}).action,'allow');
    relayBase='https://fixture.invalid/overlays/' + 'b'.repeat(43);
    assert.equal(window.open({url:relay + '?view=bar'}).action,'deny');
    assert.equal(window.open({url:relayBase + '/widget/view/post-vs?view=bar'}).action,'allow');
    relayBase='';
    const host=session.postVsHost,key=new URL(host.controlUrl).searchParams.get('key');
    assert.equal(window.open({url:host.baseUrl + '/widget?view=preview&preview=1&key=' + key}).action,'allow');
    const state=host.getBroadcastState();assert.equal(state.owner,null);assert.equal(state.opponent,null);
    await session.close();await session.close();assert.deepEqual(closed,{shared:1,live:1,relay:1});
    assert.equal(fs.existsSync(path.join(data,'alltime-champions-v1.json')),false);
});
