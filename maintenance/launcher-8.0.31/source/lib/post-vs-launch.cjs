'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');

const VIEWS = new Set(['profiles', 'bar', 'votes', 'queue']);
function widgetWindowOptions(target, baseUrl) {
    let url;
    try { url = new URL(target); } catch { return {action:'deny'}; }
    if (url.origin !== baseUrl || url.pathname !== '/widget' || url.username || url.password || url.hash
        || [...url.searchParams].length !== 1 || !VIEWS.has(url.searchParams.get('view'))) return {action:'deny'};
    const view = url.searchParams.get('view');
    return {action:'allow', overrideBrowserWindowOptions:{
        width:960, height:view === 'profiles' ? 660 : view === 'queue' ? 400 : 240,
        autoHideMenuBar:true, backgroundColor:'#101014',
        webPreferences:{sandbox:true, contextIsolation:true, nodeIntegration:false, backgroundThrottling:false},
    }};
}

async function launchPostVs({directory, dataDirectory, appData, session, BrowserWindow, portraitSession,
    catalogPath, portraitFolders = [], username = '', createSharedLive, createOverlay,
    onWindow = () => {}, log = () => {}, liveFactory}) {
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
        const save = (key, value) => {
            const next = {...settings, [key]:value};
            fs.writeFileSync(file + '.tmp', JSON.stringify(next), {mode:0o600});
            fs.renameSync(file + '.tmp', file);
            settings = next;
        };
        // This endpoint attaches to the Launcher's single LIVE owner. It never opens another TikTok connection.
        shared = await createSharedLive();
        if (session.closed) throw Error('Gönderi VS açılışı iptal edildi.');
        const createDesktopLive = liveFactory || require(path.join(directory, 'tools/desktop-live.cjs')).createDesktopLive;
        live = createDesktopLive({
            env:{...process.env, BALLOON_NODE_MODULES:path.join(__dirname, '../node_modules'),
                MNG_SHARED_LIVE_URL:shared.url, MNG_SHARED_LIVE_TOKEN:shared.token, MNG_TIKTOK_USER:''},
            appData, folder:path.join(dataDirectory, 'portraits'), catalogPath,
            portraitContext:{BrowserWindow, session:portraitSession, folders:portraitFolders}, log,
        });
        const {createLauncherServer} = await import(pathToFileURL(path.join(directory, 'src/server.mjs')).href);
        host = await createLauncherServer({port:0, ...live, desktopMode:'duel', channel:username || 'tikmng_preview',
            autoSelectOwner:false, allowSyntheticTest:true,
            giftConfig:settings.giftConfig, voteConfig:settings.voteConfig,
            onGiftConfig:value => save('giftConfig', value), onVoteConfig:value => save('voteConfig', value),
            getBroadcastURL:async channel => {
                relay.start(channel);
                const deadline = Date.now() + 6000;
                while (relay.status().status === 'connecting' && Date.now() < deadline && !session.closed)
                    await new Promise(resolve => setTimeout(resolve, 50));
                return {url:relay.urlFor(host.baseUrl + '/widget/view/post-vs'),status:relay.status().status};
            },
        });
        relay = createOverlay({namespace:'post-vs', port:Number(new URL(host.baseUrl).port),
            accessKey:new URL(host.controlUrl).searchParams.get('key'),
            onStatus:status => log('Gönderi VS widget: ' + status.status)});
        if (session.closed) throw Error('Gönderi VS açılışı iptal edildi.');
        const win = new BrowserWindow({width:1080, height:800, minWidth:780, minHeight:650, resizable:true,
            title:'TikMnG · Gönderi VS', icon:path.join(directory,'web/brand-logo.png'), show:false,
            autoHideMenuBar:true, backgroundColor:'#101014',
            webPreferences:{sandbox:true, contextIsolation:true, nodeIntegration:false},
        });
        session.window = win;
        session.postVsHost = host;
        onWindow(win);
        win.removeMenu?.();
        win.webContents.setWindowOpenHandler(({url}) => widgetWindowOptions(url, host.baseUrl));
        win.webContents.on('will-navigate', (event, url) => {
            try { if (new URL(url).origin !== host.baseUrl) event.preventDefault(); }
            catch { event.preventDefault(); }
        });
        win.once('closed', () => { void session.close(); });
        const gone = (_event, details) => { void session.close(Error('Gönderi VS görüntüsü kapandı: ' + (details?.reason || 'görüntü hatası'))); };
        win.webContents.on('render-process-gone', gone);
        session.disposers.add(() => { if (!win.webContents.isDestroyed()) win.webContents.removeListener('render-process-gone', gone); });
        await session.stage('post-vs-window', 'Gönderi VS penceresi yükleniyor…', () => win.loadURL(host.controlUrl), 30000);
        if (session.closed || win.isDestroyed()) throw Error('Gönderi VS penceresi kapatıldı.');
        win.show(); win.focus();
        session.markReady('Gönderi VS hazır.');
        if (username) void live.connectLive(username).catch(error => log('Gönderi VS yayın bağlantısı: ' + error.message));
        return {basarili:true};
    } catch (error) { await dispose(); throw error; }
}
module.exports = {launchPostVs, widgetWindowOptions};
