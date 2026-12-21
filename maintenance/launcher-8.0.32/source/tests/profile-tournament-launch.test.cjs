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
const root = path.resolve(__dirname, '..');
// This fallback is the read-only engine source; release checks can select the staged package.
const directory = process.env.PROFILE_TOURNAMENT_TEST_PACKAGE || 'D:/TikMnG-Post-VS-20261208/desktop-runtime/resources/app';

function temporary(t) {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'tikmng-profile-tournament-'));
    t.after(() => {
        assert.equal(path.dirname(path.resolve(folder)), path.resolve(os.tmpdir()));
        assert.ok(path.basename(folder).startsWith('tikmng-profile-tournament-'));
        fs.rmSync(folder, {recursive:true, force:true});
    });
    return folder;
}

test('popup views stay mode-specific, reject control keys and retain the duel defaults', () => {
    const base = 'http://127.0.0.1:1234';
    const duel = ['profiles', 'bar', 'votes', 'queue'];
    const tournament = ['tournament', 'tournament-gifts', 'tournament-winners', 'tournament-leaders', 'tournament-alltime'];
    for (const view of duel) {
        const url = base + '/widget?view=' + view;
        assert.deepEqual(widgetWindowOptions(url, base), {action:'allow', overrideBrowserWindowOptions:{
            width:960, height:view === 'profiles' ? 660 : view === 'queue' ? 400 : 240,
            autoHideMenuBar:true, backgroundColor:'#101014',
            webPreferences:{sandbox:true, contextIsolation:true, nodeIntegration:false, backgroundThrottling:false},
        }});
        assert.equal(widgetWindowOptions(url, base, 'tournament').action, 'deny');
    }
    for (const view of tournament) {
        const url = base + '/widget?view=' + view;
        assert.equal(widgetWindowOptions(url, base).action, 'deny');
        const options = widgetWindowOptions(url, base, 'tournament');
        assert.equal(options.action, 'allow');
        assert.match(options.overrideBrowserWindowOptions.title, /^Profil Turnuvası · /);
        assert.equal(options.overrideBrowserWindowOptions.webPreferences.partition, 'profile-tournament-widget-' + view);
    }
    assert.equal(widgetWindowOptions(base + '/widget?view=tournament&preview=1', base, 'tournament').action, 'allow');
    for (const url of ['bad', 'https://example.com/widget?view=tournament', base + '/api/state',
        base + '/widget?view=tournament&key=secret', base + '/widget?view=tournament&preview=0',
        base + '/widget?view=tournament&view=tournament', base + '/widget?view=tournament&preview=1&preview=1',
        base + '/widget?view=tournament-winners&preview=1', base + '/widget?view=tournament#fragment']) {
        assert.equal(widgetWindowOptions(url, base, 'tournament').action, 'deny', url);
    }
});

test('new registry, WebP cover and launch dispatch use a separate package and data root', async () => {
    const registry = JSON.parse(fs.readFileSync(path.join(root, 'lib/published-games.json'), 'utf8'));
    const game = registry.games.filter(item => item.id === 'profile-tournament');
    assert.equal(game.length, 1);
    assert.equal(game[0].title, 'Profil Turnuvası');
    assert.equal(game[0].definition.klasor, 'profile-tournament');
    assert.equal(game[0].version, '0.1.0');
    assert.match(game[0].url, /\/profile-tournament-0\.1\.0\/profile-tournament\.zip$/);
    assert.equal(registry.games.find(item => item.id === 'post-vs').title, 'Gönderi VS');
    const source = fs.readFileSync(path.join(root, 'main.js'), 'utf8');
    const start = source.indexOf("if (uygulama === 'post-vs' || uygulama === 'profile-tournament')");
    assert.ok(start >= 0);
    const block = source.slice(start, source.indexOf("if(uygulama==='profile-duel')", start));
    for (const [id, mode] of [['post-vs', 'duel'], ['profile-tournament', 'tournament']]) {
        let captured;
        const session = {tiktokUser:'', stage:async (_id, _label, action) => action()};
        const dispatch = vm.runInNewContext('(async () => {' + block + '})', {
            uygulama:id, session, path, app:{getPath:name => path.join('fixture', name)}, BrowserWindow:class {},
            oyunKlasoruBul:gameId => path.join('fixture', 'games', gameId), sharedGiftAssetsDirectory:() => 'fixture-gifts',
            require:name => name === 'electron' ? {session:{}} : {launchPostVs:options => {captured=options;return {basarili:true};}},
        });
        assert.equal((await dispatch()).basarili, true);
        assert.equal(captured.desktopMode, mode);
        assert.equal(captured.dataDirectory, path.join('fixture', 'userData', id));
        assert.equal(captured.directory, path.join('fixture', 'games', id));
    }
    const workspaceSource = fs.readFileSync(path.join(root, 'renderer/workspace.js'), 'utf8');
    const context = {window:{mngAPI:{}, addEventListener(){}, TikMnGEntryVideos:{create:() => ({})}},
        document:{getElementById:() => null, addEventListener(){}}, URL};
    vm.runInNewContext(workspaceSource.replace(/\}\)\(\);\s*$/, 'globalThis.subject={cover,gameInstructions,newGames};})();'), context);
    assert.match(context.subject.cover({id:'profile-tournament', ad:'Profil Turnuvası'}), /profile-tournament\.webp/);
    assert.ok(context.subject.gameInstructions['profile-tournament']);
    assert.ok(context.subject.newGames.has('profile-tournament'));
});

test('installer rejects duel manifests and incomplete tournament packages', t => {
    const folder = temporary(t);
    const required = ['src/server.mjs','src/core.mjs','src/tournament.mjs','web/tournament-control.html',
        'web/tournament-control.mjs','web/widget.html','web/broadcast-document.html',
        'tools/desktop-live.cjs','tools/desktop-portraits.cjs','tools/runtime/lib/storage.cjs'];
    for (const file of required) {
        fs.mkdirSync(path.dirname(path.join(folder, file)), {recursive:true});
        fs.writeFileSync(path.join(folder, file), 'fixture');
    }
    const file = path.join(folder, 'manifest.json');
    const manifest = {id:'profile-tournament', desktopMode:'tournament', type:'tikmng-launcher-web-game'};
    const verify = value => {
        fs.writeFileSync(file, JSON.stringify(value));
        return validate(folder, 'profile-tournament', {});
    };
    assert.equal(verify(manifest), true);
    assert.equal(verify({...manifest, id:'post-vs'}), false);
    assert.equal(verify({...manifest, desktopMode:'duel'}), false);
    assert.equal(verify({...manifest, type:'other'}), false);
    fs.writeFileSync(file, '{broken');
    assert.equal(validate(folder, 'profile-tournament', {}), false);
    verify(manifest);
    fs.unlinkSync(path.join(folder, 'src/tournament.mjs'));
    assert.equal(validate(folder, 'profile-tournament', {}), false);
});

class Window extends EventEmitter {
    constructor(options) {
        super(); this.options = options; this.webContents = new EventEmitter();
        this.webContents.setWindowOpenHandler = handler => {this.open = handler;};
        this.webContents.isDestroyed = () => false;
    }
    removeMenu() {} show() {this.shown = true;} focus() {} isDestroyed() {return false;}
    async loadURL(url) {this.url = url; assert.equal((await fetch(url)).status, 200);}
}

async function open(t, dataDirectory, desktopMode) {
    const closed = {shared:0, live:0, relay:0};
    let relayPublicBase = 'https://fixture.invalid/overlays/' + 'a'.repeat(43);
    let window, liveOptions, overlayOptions;
    const session = {closed:false, disposers:new Set(), stage:async (_id, _label, action) => action(),
        markReady(message) {this.ready = message;}, async close() {
            if (this.closed) return;
            this.closed = true;
            for (const dispose of this.disposers) await dispose();
        }};
    t.after(() => session.close());
    await launchPostVs({directory, dataDirectory, session, BrowserWindow:Window, desktopMode,
        createSharedLive:async () => ({url:'http://127.0.0.1:1234', token:'fixture-token', close(){closed.shared++;}}),
        createOverlay:options => {
            overlayOptions = options;
            return {start(){}, status:() => ({status:'connected'}),
                urlFor:url => relayPublicBase ? relayPublicBase + new URL(url).pathname + new URL(url).search : '',
                close(){closed.relay++;}};
        },
        onWindow:value => {window = value;},
        liveFactory:options => {
            liveOptions = options;
            return {subscribeSharedEvents:() => () => {}, getParticipants:() => [], getGiftCatalog:() => [],
                getLiveStatus:() => ({status:'disconnected'}), close(){closed.live++;}};
        },
    });
    const host = session.postVsHost;
    const key = new URL(host.controlUrl).searchParams.get('key');
    const post = async (route, body) => {
        const response = await fetch(host.baseUrl + '/api/' + route + '?key=' + key, {
            method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body),
        });
        const value = await response.json();
        assert.equal(response.status, 200, JSON.stringify(value));
        return value;
    };
    return {session, host, window, closed, liveOptions, overlayOptions, post, key,
        setRelayBase:value => {relayPublicBase = value;}};
}

test('tournament opens offline, isolates settings/champions, persists and reopens, and releases resources', async t => {
    const folder = temporary(t);
    const data = path.join(folder, 'profile-tournament');
    const other = path.join(folder, 'post-vs');
    fs.mkdirSync(data); fs.mkdirSync(other);
    const untouched = Buffer.from('{"schemaVersion":1,"giftConfig":{"duel":"keep"}}');
    fs.writeFileSync(path.join(other, 'settings-v1.json'), untouched);
    const championsFile = path.join(data, 'alltime-champions-v1.json');
    fs.writeFileSync(championsFile, JSON.stringify({schemaVersion:1, entries:[{username:'winner', wins:3}]}));
    const game = await open(t, data, 'tournament');
    assert.equal(game.window.options.title, 'TikMnG · Profil Turnuvası');
    assert.match(game.window.url, /\/tournament\?key=/);
    assert.equal(game.window.shown, true);
    assert.equal(game.overlayOptions.namespace, 'profile-tournament');
    assert.equal(game.liveOptions.env.MNG_SHARED_LIVE_TOKEN, 'fixture-token');
    assert.equal(game.liveOptions.desktopIndependent, undefined);
    assert.equal(game.liveOptions.folder, path.join(data, 'portraits'));
    assert.equal((await fetch(game.host.baseUrl + '/control?key=' + game.key)).status, 404);
    const meta = await (await fetch(game.host.baseUrl + '/api/meta?key=' + game.key)).json();
    assert.equal(meta.desktopMode, 'tournament');
    assert.match(meta.broadcastUrl, /\/widget\/view\/post-vs\?view=tournament$/);
    const state = () => game.host.getBroadcastState().tournament;
    assert.equal(state().phase, 'lobby');
    assert.equal(state().alltime[0].wins, 3);
    await game.post('tournament/settings', {volume:35, matchSeconds:20});
    await game.post('tournament/standings', {list:'alltime', username:'winner', action:'increase'});
    assert.equal(state().alltime[0].wins, 4);
    await game.session.close(); await game.session.close();
    assert.deepEqual(game.closed, {shared:1, live:1, relay:1});
    await assert.rejects(fetch(game.host.baseUrl + '/api/state'));
    assert.deepEqual(fs.readFileSync(path.join(other, 'settings-v1.json')), untouched);
    assert.equal(JSON.parse(fs.readFileSync(championsFile)).schemaVersion, 1);
    assert.deepEqual(fs.readdirSync(data).sort(), ['alltime-champions-v1.json','settings-v1.json']);
    const reopened = await open(t, data, 'tournament');
    assert.equal(reopened.host.getBroadcastState().tournament.alltime[0].wins, 4);
    const reopenedMeta = await (await fetch(reopened.host.baseUrl + '/api/meta?key=' + reopened.key)).json();
    assert.equal(reopenedMeta.tournamentSettings.volume, 35);
    assert.equal(reopenedMeta.tournamentSettings.matchSeconds, 20);
    await reopened.session.close();
    fs.writeFileSync(championsFile, '{incomplete');
    fs.writeFileSync(path.join(data, 'settings-v1.json'), '{incomplete');
    const recovered = await open(t, data, 'tournament');
    assert.deepEqual(recovered.host.getBroadcastState().tournament.alltime, []);
    assert.equal(recovered.window.shown, true);
});

test('default launch remains duel with post-vs namespace and no tournament record', async t => {
    const folder = temporary(t);
    const game = await open(t, folder);
    assert.equal(game.window.options.title, 'TikMnG · Gönderi VS');
    assert.match(game.window.url, /\/control\?key=/);
    assert.equal(game.overlayOptions.namespace, 'post-vs');
    assert.equal((await fetch(game.host.baseUrl + '/tournament?key=' + game.key)).status, 404);
    const meta = await (await fetch(game.host.baseUrl + '/api/meta?key=' + game.key)).json();
    assert.equal(meta.desktopMode, 'duel');
    assert.match(meta.broadcastUrl, /\/widget\/view\/post-vs$/);
    await game.session.close();
    assert.equal(fs.existsSync(path.join(folder, 'alltime-champions-v1.json')), false);
});

const relayRoute = 'https://fixture.invalid/overlays/' + 'a'.repeat(43) + '/widget/view/post-vs';
const popupBase = 'http://127.0.0.1:1234';
const tournamentPopupViews = ['tournament','tournament-gifts','tournament-winners','tournament-leaders','tournament-alltime'];

test('current HTTPS tournament popups keep the same mode-specific window options', () => {
    for (const view of tournamentPopupViews) {
        const local = widgetWindowOptions(popupBase + '/widget?view=' + view, popupBase, 'tournament');
        assert.deepEqual(widgetWindowOptions(relayRoute + '?view=' + view, popupBase, 'tournament', relayRoute), local);
    }
    assert.equal(widgetWindowOptions(relayRoute + '?view=tournament&preview=1', popupBase, 'tournament', relayRoute).action, 'allow');
});

test('HTTPS popups reject different origins/tokens/routes and all non-widget query data', () => {
    const valid = relayRoute + '?view=tournament';
    for (const url of [valid.replace('fixture.invalid','other.invalid'), valid.replace('a'.repeat(43),'b'.repeat(43)),
        valid.replace('https:','http:'), valid.replace('/widget/view/post-vs','/widget/view/other'),
        valid.replace('/widget/view/post-vs','/widget/view/post-vs/extra'), valid.replace('https://','https://user:pass@'),
        valid + '#fragment', valid + '&key=secret', valid + '&token=secret', valid + '&channel=other',
        valid + '&view=tournament', valid + '&preview=1&preview=1', relayRoute + '?view=tournament&preview=0',
        relayRoute + '?view=tournament-admin', relayRoute + '?view=tournament-winners&preview=1']) {
        assert.equal(widgetWindowOptions(url, popupBase, 'tournament', relayRoute).action, 'deny', url);
    }
    assert.equal(widgetWindowOptions(valid, popupBase, 'tournament').action, 'deny');
    assert.equal(widgetWindowOptions(valid, popupBase, 'tournament', relayRoute.replace('https:','http:')).action, 'deny');
});

test('current HTTPS duel popups work without allowing tournament views or changing defaults', () => {
    for (const view of ['profiles','bar','votes','queue']) {
        assert.deepEqual(widgetWindowOptions(relayRoute + '?view=' + view, popupBase, 'duel', relayRoute),
            widgetWindowOptions(popupBase + '/widget?view=' + view, popupBase));
        assert.equal(widgetWindowOptions(relayRoute + '?view=' + view, popupBase, 'tournament', relayRoute).action, 'deny');
    }
    for (const view of tournamentPopupViews)
        assert.equal(widgetWindowOptions(relayRoute + '?view=' + view, popupBase, 'duel', relayRoute).action, 'deny');
});

test('installed handler trusts only the currently active relay and keeps local previews while offline', async t => {
    const folder = temporary(t);
    const game = await open(t, folder, 'tournament');
    assert.equal(game.window.open({url:relayRoute + '?view=tournament'}).action, 'allow');
    const nextBase = 'https://fixture.invalid/overlays/' + 'b'.repeat(43);
    game.setRelayBase(nextBase);
    assert.equal(game.window.open({url:relayRoute + '?view=tournament'}).action, 'deny');
    assert.equal(game.window.open({url:nextBase + '/widget/view/post-vs?view=tournament'}).action, 'allow');
    game.setRelayBase('');
    assert.equal(game.window.open({url:nextBase + '/widget/view/post-vs?view=tournament'}).action, 'deny');
    assert.equal(game.window.open({url:game.host.baseUrl + '/widget?view=tournament&preview=1'}).action, 'allow');
    await game.session.close();
});

test('actual control-page serialization produces five usable HTTPS popup URLs with one view and no key', async t => {
    const folder = temporary(t);
    const game = await open(t, folder, 'tournament');
    const meta = await (await fetch(game.host.baseUrl + '/api/meta?key=' + game.key)).json();
    const source = fs.readFileSync(path.join(directory, 'web/tournament-control.mjs'), 'utf8');
    const begin = source.indexOf('function setWidgetSources(');
    const end = source.indexOf('// Show usable local desktop widget URLs', begin);
    assert.ok(begin >= 0 && end > begin);
    const widgetSources = tournamentPopupViews.map(view => ({view, field:{textContent:''}, scope:{hidden:true}, button:{disabled:true}, open:{href:''}}));
    const context = {URL, location:{href:game.window.url}, widgetSources};
    vm.runInNewContext(source.slice(begin,end) + ';globalThis.setSources=setWidgetSources;', context);
    context.setSources(meta.broadcastUrl, false);
    for (const item of widgetSources) {
        const url = new URL(item.open.href);
        assert.deepEqual(url.searchParams.getAll('view'), [item.view]);
        assert.equal(url.searchParams.has('key'), false);
        assert.equal(item.button.disabled, false);
        assert.equal(game.window.open({url:item.open.href}).action, 'allow');
    }
    await game.session.close();
});
