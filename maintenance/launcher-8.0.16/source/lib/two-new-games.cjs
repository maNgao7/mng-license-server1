'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { randomUUID } = require('node:crypto');

const PACKAGES = {
    'yukari-bak': {
        executable: 'BalonluEv.exe', marker: 'STARTUP_STAGE ready ',
        files: ['BalonluEv.exe', 'BalonluEv.pck', 'bridge/server.cjs',
            'bridge/lib/actions.cjs', 'bridge/lib/dependencies.cjs', 'bridge/lib/live.cjs',
            ...['game-live-client', 'gift-normalizer', 'like-normalizer', 'live-session', 'owner', 'pk-profiles']
                .map(name => `bridge/runtime/${name}.cjs`)]
    },
    'lazer-kopru': {
        executable: 'LazerKopru.exe', marker: 'TIKMNG_GAME_READY lazer-kopru',
        files: ['LazerKopru.exe', 'resources/app/package.json', 'resources/app/desktop.cjs',
            'resources/app/src/server.mjs']
    }
};

function validatePackageDirectory(directory, gameId, io = fs) {
    if (!directory || !Object.hasOwn(PACKAGES, gameId)) return false;
    try {
        return PACKAGES[gameId].files.every(file => io.statSync(path.join(directory, file)).isFile());
    } catch { return false; }
}

// Only read the game's existing preferences. Never migrate or write user data here.
function balloonWindowArguments(appData, io = fs) {
    let preferences;
    try {
        if (appData) preferences = JSON.parse(io.readFileSync(
            path.join(appData, 'TikMnG', 'BalonluEv-Onizleme', 'settings-v1.json'), 'utf8')
            .replace(/^\uFEFF/, '')).preferences;
    } catch {}
    if (['borderless', 'fullscreen'].includes(preferences?.window_mode)) return ['--fullscreen'];
    if (preferences?.window_mode === 'window' && preferences.window_maximized === true) {
        return ['--windowed', '--maximized'];
    }
    return ['--windowed', '--resolution', '1280x800'];
}

function executableEnvironment(source) {
    const env = { ...source };
    for (const key of Object.keys(env)) {
        if (/^(NODE_OPTIONS|NODE_PATH|ELECTRON_RUN_AS_NODE|MNG_SHARED_LIVE_URL|MNG_SHARED_LIVE_TOKEN|BALLOON_NODE_MODULES|BALLOON_BRIDGE_PORT|BALLOON_LAUNCH_USERNAME)$/i.test(key)) {
            delete env[key];
        }
    }
    return env;
}

async function ownResource(session, operation) {
    const resource = await operation();
    if (session.closed) {
        await resource.close();
        throw new Error('Oyun açılışı iptal edildi.');
    }
    session.disposers.add(() => resource.close());
    return resource;
}

async function waitForReady(session, child, marker, { logFile, io, onOutput = () => {} }) {
    let output = session.childReadiness?.get(child)?.output || '';
    let logOutput = '';
    let offset = 0;
    let listener;
    let timer;
    const ready = new Promise((resolve, reject) => {
        listener = chunk => {
            output += String(chunk);
            onOutput(output);
            if (output.includes(marker)) resolve();
            output = output.slice(-8192);
        };
        child.stdout.on('data', listener);
        onOutput(output);
        if (output.includes(marker)) resolve();
        if (logFile) {
            const buffer = Buffer.alloc(65536);
            timer = setInterval(() => {
                let fd;
                try {
                    fd = io.openSync(logFile, 'r');
                    const count = io.readSync(fd, buffer, 0, buffer.length, offset);
                    offset += count;
                    logOutput += buffer.toString('utf8', 0, count);
                    if (logOutput.includes(marker)) resolve();
                    logOutput = logOutput.slice(-8192);
                } catch (error) {
                    if (error.code !== 'ENOENT') reject(new Error(`Oyun açılış kaydı okunamadı: ${error.message}`));
                } finally { if (fd !== undefined) io.closeSync(fd); }
            }, 100);
        }
    });
    const stop = () => { clearInterval(timer); child.stdout.removeListener('data', listener); };
    session.disposers.add(stop);
    try {
        await session.wait(ready, 120000, `${session.title} hazır sinyali vermedi (120 saniye).${logFile ? ` Kayıt: ${logFile}` : ''}`);
    } finally { stop(); session.disposers.delete(stop); }
}

async function launchTwoNewGame({ gameId, directory, session, dataDirectory, appData = process.env.APPDATA,
    env = process.env, getStatus, observe, getGifts, widgetPort, widgetAccessKey,
    io = fs, spawnProcess = spawn,
    resolveDependency = name => require.resolve(name),
    createBridge = options => require(path.join(directory, 'bridge/server.cjs')).createBridge(options),
    createSharedServer = options => require('./game-live-server.cjs').createGameLiveServer(options) }) {
    try {
        if (session.closed) throw new Error('Oyun açılışı iptal edildi.');
        if (!validatePackageDirectory(directory, gameId, io)) {
            throw new Error('Oyun paketi eksik. Launcher’dan dosyaları onarın.');
        }
        const gameEnv = executableEnvironment(env);
        let args = [];
        let logFile;
        if (gameId === 'lazer-kopru') {
            const sharedLive = await ownResource(session, () => createSharedServer({
                ensureLive: session.ensureLive, getStatus, observe, getGifts
            }));
            // Opening the offline game does not call ensureLive. Its explicit
            // Connect action uses the existing Launcher-owned LIVE session.
            for (const key of Object.keys(gameEnv)) {
                if (/^(LASER_LAUNCH_USERNAME|MNG_WIDGET_PORT|MNG_WIDGET_ACCESS_KEY)$/i.test(key)) delete gameEnv[key];
            }
            gameEnv.MNG_SHARED_LIVE_URL = sharedLive.url;
            gameEnv.MNG_SHARED_LIVE_TOKEN = sharedLive.token;
            gameEnv.LASER_LAUNCH_USERNAME = session.tiktokUser || '';
            if (Number.isSafeInteger(widgetPort) && widgetPort > 0 && widgetPort <= 65535 &&
                typeof widgetAccessKey === 'string' && widgetAccessKey) {
                gameEnv.MNG_WIDGET_PORT = String(widgetPort);
                gameEnv.MNG_WIDGET_ACCESS_KEY = widgetAccessKey;
            }
        }
        if (gameId === 'yukari-bak') {
            const sharedLive = await ownResource(session, () => createSharedServer({
                ensureLive: session.ensureLive, getStatus, observe, getGifts
            }));
            // Resolve from the trusted launcher dependency tree, never from an inherited path.
            const dependencyRoot = path.dirname(path.dirname(resolveDependency('ws/package.json')));
            const bridge = await ownResource(session, () => createBridge({ port: 0, env: {
                ...gameEnv, BALLOON_NODE_MODULES: dependencyRoot,
                MNG_SHARED_LIVE_URL: sharedLive.url, MNG_SHARED_LIVE_TOKEN: sharedLive.token
            } }));
            const port = bridge.address().port;
            if (!Number.isSafeInteger(port) || port < 1 || port > 65535) throw new Error('Geçersiz oyun köprüsü portu.');
            gameEnv.BALLOON_BRIDGE_PORT = String(port);
            gameEnv.BALLOON_LAUNCH_USERNAME = session.tiktokUser || '';
            args = balloonWindowArguments(appData, io);
            if (!dataDirectory) throw new Error('Oyun açılış kaydı dizini bulunamadı.');
            io.mkdirSync(dataDirectory, { recursive: true });
            logFile = path.join(dataDirectory, `startup-${randomUUID()}.log`);
            // Claim a new file exclusively; no previous launch can supply readiness.
            io.writeFileSync(logFile, '', { flag: 'wx' });
            args.push('--log-file', logFile);
        }
        if (session.closed) throw new Error('Oyun açılışı iptal edildi.');
        session.progress('engine', 'Oyun başlatılıyor; hazır sinyali bekleniyor...');
        const child = session.ownChild(spawnProcess(path.join(directory, PACKAGES[gameId].executable), args, {
            cwd: directory, env: gameEnv, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe']
        }), { normalExit: true });
        session.nativeChild = child;
        let onOutput;
        if (gameId === 'lazer-kopru') {
            onOutput = output => {
                if (child.mngWidgetGame || session.closed) return;
                for (const match of output.matchAll(/^TIKMNG_WIDGET_PORT lazer-kopru ([1-9]\d{0,4})(?=\r?\n)/gm)) {
                    const port = Number(match[1]);
                    if (port <= 65535) { child.mngWidgetGame = { game: 'lazer-kopru', port }; break; }
                }
            };
            session.disposers.add(() => { delete child.mngWidgetGame; });
        }
        await waitForReady(session, child, PACKAGES[gameId].marker, { logFile, io, onOutput });
        session.markReady();
        return { basarili: true };
    } catch (error) {
        await session.close(error);
        throw session.error || error;
    }
}

module.exports = { validatePackageDirectory, balloonWindowArguments, launchTwoNewGame };
