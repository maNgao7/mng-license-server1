'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),vm=require('node:vm');
const {createRequire}=require('node:module');
const root=path.resolve(__dirname,'..'), localRequire=createRequire(path.join(root,'main.js'));
const read=file=>fs.readFileSync(path.join(root,file),'utf8').replace(/\r\n/g,'\n');
const published=JSON.parse(read('lib/published-games.json')).games;
const steamURL='';
function store(initial={}) {const values={...initial};return {get:(key,fallback)=>Object.hasOwn(values,key)?values[key]:fallback,set:(key,value)=>{values[key]=value;}};}
function platformFixture(t, remote = [], gameIds = ['ant-garden'], antModule) {
    let libraryOptions, installs = 0, rechecks = 0;
    const handlers = new Map(), probes = [];
    const cache = store({ content_catalog_v1: { schemaVersion: 1, revision: Number.MAX_SAFE_INTEGER, games: remote } });
    const steam = (moduleName, appId, storeUrl) => {
        probes.push({ moduleName, appId, storeUrl });
        return { appId, storeUrl, installed: true, checking: false };
    };
    steam.invalidate = () => { rechecks++; };
    const studio = { list: () => [], listSounds: () => [], listAssets: () => [], close() {} };
    const entries = { list: () => [], status: () => ({}), close() {} };
    const modules = {
        './published-games.json': { games: published.map(game => game.id === 'ant-garden' ? { ...game, sha256: null, bytes: null } : game) },
        './catalog-defaults.json': { ...JSON.parse(read('lib/catalog-defaults.json')), games: JSON.parse(read('lib/catalog-defaults.json')).games.map(game => game.id === 'ant-garden' ? { ...game, sha256: null, bytes: null } : game) },
        './ant-package.cjs': antModule || localRequire('./lib/ant-package.cjs'),
        './game-library.cjs': { createGameLibrary: options => {
            libraryOptions = options;
            return { state: id => ({ installed: false, availableVersion: options.getPackage(id).version }),
                install: async id => { installs++; return { installedVersion: options.getPackage(id).version }; } };
        } },
        './media-studio.cjs': { createMediaStudio: () => studio },
        './tikfinity.cjs': { TikfinityBridge: class { on() {} close() {} } },
        './media-archive.cjs': {},
        './tts-audience.cjs': { createSpeechAudience: () => ({ configure() {} }) },
        './speech-service.cjs': {},
        './steam-installation-cache.cjs': { createSteamInstallationCache: () => steam },
        './preview-package.cjs': { createPreviewPackages: () => ({ descriptor: () => null }) },
        './widget-announcements.cjs': { createWidgetAnnouncements: () => ({ pending: () => [] }) },
        './entry-videos.cjs': { createEntryVideos: () => entries },
        './media-downloads.cjs': { createMediaDownloads: () => ({ snapshot: () => ({}), close() {}, suspend: async () => () => {} }) },
        './sound-effects.cjs': { CATALOG: [] },
        './market-package.cjs': { STORE_URL: steamURL, PRESERVED_PATHS: ['game'], compatibilityStatus: () => ({ verified: true }) },
        './carrot-package.cjs': { STORE_URL: 'https://store.steampowered.com/app/5533940/', PRESERVED_PATHS: ['game', 'saves'], compatibilityStatus: () => ({ verified: true }) }
    };
    const context = { module: { exports: {} }, __dirname: path.join(root, 'lib'),
        require: name => Object.hasOwn(modules, name) ? modules[name] : createRequire(path.join(root, 'lib/platform.cjs'))(name),
        process, URL, AbortController, setInterval, clearInterval, setTimeout, clearTimeout };
    vm.runInNewContext(read('lib/platform.cjs'), context, { filename: 'lib/platform.cjs' });
    const definitions = Object.fromEntries(published.filter(row => gameIds.includes(row.id))
        .map(row => [row.id, { ...row.definition, ad: row.title }]));
    for(const id of gameIds)if(!definitions[id])definitions[id]={id,klasor:id==='vs'||id==='puanlama'?'tiktok-vs':id,paketSurumu:'7.0.5',ad:id};
    const platform = context.module.exports.createPlatform({ definitions, store: cache,
        app: { isPackaged: false, getPath: () => os.tmpdir(), getVersion: () => '8.0.17' },
        ipcMain: { handle: (name, fn) => handlers.set(name, fn) }, dialog: {},
        serverURL: () => 'https://tikmng.com/', getWindow: () => null, getChannel: () => 'selected',
        getActiveGame: () => '', gameResources: { getGuide: () => null },
        speechService: { cancel() {}, close() {} }, voicePacks: { close() {} } });
    t.after(() => platform.close());
    return { platform, handlers, probes, cache, options: libraryOptions,
        get installs() { return installs; }, get rechecks() { return rechecks; } };
}

function workspace() {
    const nodes = new Map();
    const fragments = [], notes = [];
    function element() {
        return { innerHTML: '', disabled: false, fragments,
            setAttribute() {}, addEventListener() {},
            before: node => notes.push(node),
            insertAdjacentHTML: (_position, html) => fragments.push(html),
            querySelector(selector) {
                if (!nodes.has(selector)) nodes.set(selector, element());
                return nodes.get(selector);
            },
            querySelectorAll: () => [] };
    }
    const context = { window: { mngAPI: {}, addEventListener() {}, TikMnGEntryVideos: { create: () => ({}) } },
        document: { getElementById: () => null, createElement: element, addEventListener() {} }, URL };
    const filename = path.join(__dirname, '../renderer/workspace.js');
    const source = fs.readFileSync(filename, 'utf8').replace(/\}\)\(\);\s*$/, `
        renderMedia = () => {};
        globalThis.subject = { state, cover, description, gameCategory, renderGame, newGames };
    })();`);
    vm.runInNewContext(source, context, { filename });
    return { ...context.subject, nodes, fragments, notes, body: element() };
}

test('8.0.27 adds a public ant identity with final artifact name and a consistent pending or complete integrity tuple', () => {
    const game=published.find(g=>g.id==='ant-garden'), catalog=JSON.parse(read('lib/catalog-defaults.json'));
    assert.equal(JSON.parse(read('package.json')).version,'8.0.27');
    assert.equal(JSON.parse(read('package-lock.json')).packages[''].version,'8.0.27');
    assert.equal(game.title,'Karınca Bahçesi'); assert.equal(game.version,'0.1.36');
    assert.equal(game.definition.klasor,'ant-garden'); assert.equal(game.definition.nativeExecutable,undefined);
    assert.equal(game.definition.adminOnly,undefined); assert.equal(game.announcementId,'ant-garden-0.1.36');
    assert.match(game.url,/ant-garden-0\.1\.36\/Ant-Garden-Windows-x64\.zip$/);
    const bundled=catalog.games.find(g=>g.id===game.id);
    for(const key of ['url','version','sha256','bytes']) assert.equal(game[key],bundled[key]);
    assert.ok((game.sha256===null && game.bytes===null) || (/^[a-f0-9]{64}$/.test(game.sha256) && Number.isSafeInteger(game.bytes) && game.bytes>0), 'hash and size are filled together by the release agent');
    assert.doesNotMatch(game.requirements,/Steam|Demoyu İndir|CAAAHR/i);assert.match(game.requirements,/tek paket/i);
    assert.doesNotThrow(()=>localRequire('./lib/content-catalog.cjs').validateCatalog(catalog,{serverURL:'https://tikmng.com/'}));
    // Compile changed dispatch and renderer without opening the real application.
    new Function(read('main.js')); new Function(read('renderer/workspace.js'));
    const source=read('main.js');
    assert.ok(source.indexOf("if (uygulama === 'ant-garden')")<source.indexOf('const nativeExecutable = OYUN_TANIMLARI[uygulama]'));
    assert.match(source,/ant-package\.cjs'\)\.launchAnt/);
});
test('gift-guide bytes, dimensions and dedicated cover are preserved; UI offers one full package', () => {
    const resources=localRequire('./lib/game-resources.cjs'), guide=resources.getGuide('ant-garden');
    assert.equal(guide.sha256,'d86abfd085a955e02e22dc2acdf6c41b50dc053c9728692cc339a5797700859a');
    assert.equal(guide.bytes,3119249); assert.equal(guide.width,7315); assert.equal(guide.height,2315);
    const png=resources.readGuide('ant-garden').data;
    assert.equal(fs.readFileSync(path.join(root,'renderer/assets/gift-guides/ant-garden.png')).equals(png),true);
    assert.equal(fs.readFileSync(path.join(root,'renderer/assets/game-covers/ant-garden.png')).equals(png),false);
    const ui=workspace(), game={id:'ant-garden',ad:'Karınca Bahçesi',installed:true,downloadReady:true,giftGuide:guide,
        requirements:published.find(g=>g.id==='ant-garden').requirements};
    ui.state.data={games:[game]};ui.state.game=game.id;
    assert.equal(ui.newGames.has(game.id),true);assert.equal(ui.gameCategory(game),'tikmng');
    assert.match(ui.cover(game),/assets\/game-covers\/ant-garden\.png/);
    ui.renderGame(ui.body);
    const markup=ui.body.innerHTML+ui.fragments.join('');
    assert.match(markup,/data-gift-guide="ant-garden"/);assert.match(markup,/Oyna/);
    assert.match(markup,/Tek paketi kur/);assert.match(markup,/Ayarların sonraki açılışta korunur/);
    assert.doesNotMatch(markup,/store\.steampowered|Steam|CAAAHR|Demoyu İndir/);
});
test('platform blocks pending download, accepts final catalog tuple and never probes Steam for ant', async t => {
    const f=platformFixture(t);
    assert.equal(f.platform.statuses()['ant-garden'].downloadReady,false);
    assert.equal((await f.platform.install('ant-garden')).basarili,false);
    assert.equal(f.installs,0);assert.equal(f.probes.length,0);
    const current={...published.find(g=>g.id==='ant-garden'),sha256:'a'.repeat(64),bytes:1234};
    const ready=platformFixture(t,[current]);
    assert.equal(ready.platform.statuses()['ant-garden'].downloadReady,true);
    assert.equal(ready.options.getPackage('ant-garden').sha256,current.sha256);
    assert.equal((await ready.platform.install('ant-garden')).basarili,true);
    assert.equal(ready.installs,1);assert.equal(ready.probes.length,0);
});
test('candidate validation runs on first install and updates, checks catalog version, preserves native control', async t => {
    const calls=[], api=localRequire('./lib/ant-package.cjs');
    const f=platformFixture(t,[],['ant-garden'],{...api,verifyPackageDirectory:async (directory,options)=>{
        calls.push({directory,options});return {version:'0.1.36'};
    }});
    assert.deepEqual(Array.from(f.options.preservePaths('ant-garden')),api.PRESERVED_PATHS);
    await f.options.prepareIncoming({id:'ant-garden',candidate:'fresh-zip',pkg:{version:'0.1.36'}});
    assert.equal(calls[0].directory,'fresh-zip');assert.equal(calls[0].options.allowMutable,false);
    await f.options.prepareCandidate({id:'ant-garden',candidate:'first-install',pkg:{version:'0.1.36'}});
    assert.equal(calls[1].directory,'first-install');assert.equal(calls[1].options.allowMutable,true);
    await assert.rejects(f.options.prepareCandidate({id:'ant-garden',candidate:'update',previousPath:'old',pkg:{version:'0.1.37'}}),/sürümü katalogla/);
});
