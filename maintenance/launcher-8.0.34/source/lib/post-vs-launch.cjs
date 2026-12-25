'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');

const VIEWS = new Set(['profiles', 'bar', 'votes', 'queue']);
const TOURNAMENT_VIEWS = new Set(['tournament', 'tournament-gifts', 'tournament-winners', 'tournament-leaders', 'tournament-alltime']);
// Mirror profile-arena/tools/desktop.cjs's local preview policy here. Requiring
// that Electron entry point would also boot a second, standalone LIVE owner.
function arenaWidgetWindowOptions(target, baseUrl, currentRelayUrl = '') {
    let url, relay;
    try { url = new URL(target); } catch { return {action:'deny'}; }
    try { relay = new URL(currentRelayUrl); } catch {}
    const local = url.origin === baseUrl && url.pathname === '/widget';
    const remote = relay?.protocol === 'https:' && !relay.username && !relay.password && !relay.hash
        && /^\/overlays\/[A-Za-z0-9_-]{43}\/widget\/view\/post-vs$/.test(relay.pathname)
        && url.origin === relay.origin && url.pathname === relay.pathname;
    const view = url.searchParams.get('view');
    const preview = view === 'preview';
    const simulation = preview && url.searchParams.get('effects') === '1';
    const query = preview ? {view, preview:'1'} : {view};
    if (preview) {
        if (!local || url.protocol !== 'http:' || !['127.0.0.1','localhost','[::1]'].includes(url.hostname)) return {action:'deny'};
        if (simulation) query.effects = '1';
        const key = url.searchParams.get('key');
        if (key && /^[a-zA-Z0-9_-]{1,128}$/.test(key)) query.key = key;
        else if (!simulation) return {action:'deny'};
    }
    if (view === 'winners') {
        if (url.searchParams.has('theme')) {
            const theme = url.searchParams.get('theme');
            if (!['default','love','holiday','ko'].includes(theme)) return {action:'deny'};
            query.theme = theme;
        }
        if (local && url.searchParams.has('preview')) query.preview = '1';
    }
    if ((!local && !remote) || url.username || url.password || url.hash
        || !['profiles','bar','winners','preview'].includes(view)
        || [...url.searchParams].length !== Object.keys(query).length
        || !Object.entries(query).every(([key,value]) => url.searchParams.getAll(key).length === 1 && url.searchParams.get(key) === value)) return {action:'deny'};
    const title = {profiles:'Yayın görünümü',bar:'Hediye barı',winners:'Kazananlar',preview:simulation?'Animasyon denemesi':'Birleşik önizleme'};
    return {action:'allow',overrideBrowserWindowOptions:{
        title:'Profil Arenası · ' + title[view],width:960,
        height:preview || view === 'winners' ? 820 : view === 'profiles' ? 660 : 240,
        autoHideMenuBar:true,backgroundColor:'#101014',
        webPreferences:{nodeIntegration:false,contextIsolation:true,sandbox:true,
            partition:'profile-arena-widget-' + view,backgroundThrottling:false},
    }};
}

function widgetWindowOptions(target, baseUrl, desktopMode = 'duel', currentRelayUrl = '', gameId = '') {
    if (gameId === 'profile-arena') return desktopMode === 'duel'
        ? arenaWidgetWindowOptions(target, baseUrl, currentRelayUrl) : {action:'deny'};
    let url, relayUrl;
    try { url = new URL(target); } catch { return {action:'deny'}; }
    try { relayUrl = new URL(currentRelayUrl); } catch { /* No current HTTPS relay. */ }
    const local = url.origin === baseUrl && url.pathname === '/widget';
    const remote = relayUrl?.protocol === 'https:' && !relayUrl.username && !relayUrl.password && !relayUrl.hash
        && /^\/overlays\/[A-Za-z0-9_-]{43}\/widget\/view\/post-vs$/.test(relayUrl.pathname)
        && url.origin === relayUrl.origin && url.pathname === relayUrl.pathname;
    const tournament = desktopMode === 'tournament';
    const view = url.searchParams.get('view');
    const preview = tournament && view === 'tournament' && url.searchParams.get('preview') === '1';
    if ((!local && !remote) || url.username || url.password || url.hash
        || !['duel', 'tournament'].includes(desktopMode)
        || [...url.searchParams].length !== (preview ? 2 : 1)
        || !(tournament ? TOURNAMENT_VIEWS : VIEWS).has(view)) return {action:'deny'};
    const standings = ['tournament-winners', 'tournament-leaders', 'tournament-alltime'].includes(view);
    const titles = {tournament:'Turnuva', 'tournament-gifts':'Hediye barı', 'tournament-winners':'Kazananlar',
        'tournament-leaders':'Şampiyonlar', 'tournament-alltime':'Kalıcı Şampiyonlar'};
    return {action:'allow', overrideBrowserWindowOptions:{
        width:tournament && standings ? 304 : 960,
        height:tournament ? preview || ['tournament-leaders', 'tournament-alltime'].includes(view) ? 760
            : view === 'tournament' ? 620 : standings ? 510 : 240
            : view === 'profiles' ? 660 : view === 'queue' ? 400 : 240,
        ...(tournament ? {title:'Profil Turnuvası · ' + (preview ? 'Efekt provası' : titles[view])} : {}),
        autoHideMenuBar:true, backgroundColor:'#101014',
        webPreferences:{sandbox:true, contextIsolation:true, nodeIntegration:false, backgroundThrottling:false,
            ...(tournament ? {partition:'profile-tournament-widget-' + view} : {})},
    }};
}

async function launchPostVs({directory, dataDirectory, appData, session, BrowserWindow, portraitSession,
    catalogPath, portraitFolders = [], username = '', createSharedLive, createOverlay,
    onWindow = () => {}, log = () => {}, liveFactory, desktopMode = 'duel',
    gameId = desktopMode === 'tournament' ? 'profile-tournament' : 'post-vs'}) {
    if (!['duel', 'tournament'].includes(desktopMode)) throw new TypeError('Geçersiz oyun modu.');
    const tournament = desktopMode === 'tournament';
    if (!(tournament ? ['profile-tournament'] : ['post-vs','profile-arena']).includes(gameId)) throw new TypeError('Geçersiz oyun kimliği.');
    const gameTitle = gameId === 'profile-arena' ? 'Profil Arenası' : tournament ? 'Profil Turnuvası' : 'Gönderi VS';
    let host, live, shared, relay, cleanup;
    const dispose = () => cleanup ||= Promise.resolve().then(async () => {
        relay?.close();
        live?.close();
        await Promise.allSettled([host?.close(), shared?.close()]);
    });
    session.disposers.add(dispose);
    try {
        fs.mkdirSync(dataDirectory, {recursive:true});
        const file = path.join(dataDirectory, 'settings-v1.json');
        let settings = {schemaVersion:1, giftConfig:{}, voteConfig:{enabled:true}};
        try {
            if (fs.statSync(file).size <= 256 * 1024) {
                const value = JSON.parse(fs.readFileSync(file, 'utf8'));
                if (value.schemaVersion === 1) settings = {...settings, ...value};
            }
        } catch { /* A missing or damaged record must not prevent offline opening. */ }
        const championsFile = path.join(dataDirectory, 'alltime-champions-v1.json');
        const storage = tournament ? require(path.join(directory, 'tools/runtime/lib/storage.cjs')) : null;
        let champions = [];
        if (tournament) {
            try {
                const saved = storage.readJson(championsFile, 4 * 1024 * 1024);
                if (saved?.schemaVersion === 1 && Array.isArray(saved.entries)) champions = saved.entries;
            } catch { /* Missing or damaged champions must not prevent offline opening. */ }
        }
        const save = (key, value) => {
            const next = {...settings, [key]:value};
            fs.writeFileSync(file + '.tmp', JSON.stringify(next), {mode:0o600});
            fs.renameSync(file + '.tmp', file);
            settings = next;
        };
        // This endpoint attaches to the Launcher's single LIVE owner. It never opens another TikTok connection.
        shared = await createSharedLive();
        if (session.closed) throw Error(gameTitle + ' açılışı iptal edildi.');
        const createDesktopLive = liveFactory || require(path.join(directory, 'tools/desktop-live.cjs')).createDesktopLive;
        live = createDesktopLive({
            env:{...process.env, BALLOON_NODE_MODULES:path.join(__dirname, '../node_modules'),
                MNG_SHARED_LIVE_URL:shared.url, MNG_SHARED_LIVE_TOKEN:shared.token, MNG_TIKTOK_USER:''},
            appData, folder:path.join(dataDirectory, 'portraits'), catalogPath,
            portraitContext:{BrowserWindow, session:portraitSession, folders:portraitFolders}, log,
        });
        const {createLauncherServer} = await import(pathToFileURL(path.join(directory, 'src/server.mjs')).href);
        host = await createLauncherServer({port:0, ...live, desktopMode, channel:username || 'tikmng_preview',
            autoSelectOwner:false, allowSyntheticTest:true,
            giftConfig:settings.giftConfig, voteConfig:settings.voteConfig,
            onGiftConfig:value => save('giftConfig', value), onVoteConfig:value => save('voteConfig', value),
            ...(tournament ? {alltimeChampions:champions,
                saveAlltimeChampions:entries => storage.atomicWrite(championsFile, {schemaVersion:1, entries}),
                onAlltimeSaveError:error => log(gameTitle + ' kalıcı şampiyon kaydı: ' + (error.code || error.name))} : {}),
            getBroadcastURL:async channel => {
                relay.start(channel);
                const deadline = Date.now() + 6000;
                while (relay.status().status === 'connecting' && Date.now() < deadline && !session.closed)
                    await new Promise(resolve => setTimeout(resolve, 50));
                return {url:relay.urlFor(host.baseUrl + '/widget/view/post-vs' + (tournament ? '?view=tournament' : '')),status:relay.status().status};
            },
        });
        relay = createOverlay({namespace:gameId, port:Number(new URL(host.baseUrl).port),
            accessKey:new URL(host.controlUrl).searchParams.get('key'),
            onStatus:status => log(gameTitle + ' widget: ' + status.status)});
        if (session.closed) throw Error(gameTitle + ' açılışı iptal edildi.');
        const win = new BrowserWindow({width:1080, height:800, minWidth:780, minHeight:650, resizable:true,
            title:'TikMnG · ' + gameTitle, icon:path.join(directory,'web/brand-logo.png'), show:false,
            autoHideMenuBar:true, backgroundColor:'#101014',
            webPreferences:{sandbox:true, contextIsolation:true, nodeIntegration:false},
        });
        session.window = win;
        session.postVsHost = host;
        onWindow(win);
        win.removeMenu?.();
        const contents = win.webContents;
        contents.setWindowOpenHandler(({url}) => widgetWindowOptions(url, host.baseUrl, desktopMode,
            relay.urlFor(host.baseUrl + '/widget/view/post-vs'), gameId));
        contents.on('will-navigate', (event, url) => {
            try { if (new URL(url).origin !== host.baseUrl) event.preventDefault(); }
            catch { event.preventDefault(); }
        });
        win.once('closed', () => { void session.close(); });
        const gone = (_event, details) => { void session.close(Error(gameTitle + ' görüntüsü kapandı: ' + (details?.reason || 'görüntü hatası'))); };
        contents.on('render-process-gone', gone);
        session.disposers.add(() => { if (!contents.isDestroyed()) contents.removeListener('render-process-gone', gone); });
        await session.stage(gameId + '-window', gameTitle + ' penceresi yükleniyor…', () => win.loadURL(host.controlUrl), 30000);
        if (session.closed || win.isDestroyed()) throw Error(gameTitle + ' penceresi kapatıldı.');
        if (tournament) win.setTitle?.('TikMnG · ' + gameTitle);
        win.show(); win.focus();
        session.markReady(gameTitle + ' hazır.');
        if (username) void live.connectLive(username).catch(error => log(gameTitle + ' yayın bağlantısı: ' + error.message));
        return {basarili:true};
    } catch (error) { await dispose(); throw error; }
}
module.exports = {launchPostVs, widgetWindowOptions};
