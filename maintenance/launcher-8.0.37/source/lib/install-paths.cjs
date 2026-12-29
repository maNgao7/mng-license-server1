'use strict';
const fs = require('node:fs');
const path = require('node:path');
function findUnturned(saved) {
    const adaylar = [
        saved,
        "D:\\SteamLibrary\\steamapps\\common\\Unturned",
        "C:\\Program Files (x86)\\Steam\\steamapps\\common\\Unturned",
        "C:\\Program Files\\Steam\\steamapps\\common\\Unturned"
    ].filter(Boolean);
    try {
        const steamPath = require("child_process").execSync('reg query "HKCU\\Software\\Valve\\Steam" /v SteamPath', { encoding: "utf8", windowsHide: true, timeout: 3000 });
        const match = steamPath.match(/SteamPath\s+REG_SZ\s+(.+)/i);
        if (match) adaylar.unshift(path.join(match[1].trim(), "steamapps", "common", "Unturned"));
    } catch {}
    for (const aday of adaylar) {
        try {
            if (fs.existsSync(path.join(aday, "Unturned.exe"))) {
                return aday;
            }
        } catch {}
    }
    return "";
}

function validate(dir, oyunId, OYUN_TANIMLARI) {
    if (oyunId === 'profile-arena') {
        if (!dir) return false;
        try {
            return ['ProfilArenasi.exe','resources/app/package.json','resources/app/src/server.mjs',
                'resources/app/src/core.mjs','resources/app/web/launcher.html','resources/app/web/widget.html',
                'resources/app/web/broadcast-document.html','resources/app/tools/desktop.cjs',
                'resources/app/tools/desktop-live.cjs','resources/app/tools/desktop-portraits.cjs']
                .every(file => fs.statSync(path.join(dir, file)).isFile());
        } catch { return false; }
    }
    const cleaning = require('./cleaning-games.cjs');
    if (cleaning.supports(oyunId)) return cleaning.validatePackageDirectory(dir, oyunId);
    if (oyunId === 'bolge-savasi') return require('./bolge-package.cjs').validatePackageDirectory(dir);
    if (oyunId === 'ant-garden') return require('./ant-package.cjs').validatePackageDirectory(dir);
    if (oyunId === 'yukari-bak' || oyunId === 'lazer-kopru') {
        return require('./two-new-games.cjs').validatePackageDirectory(dir, oyunId);
    }
    if (oyunId === 'korku-seansi') return require('./market-package.cjs').validatePackageDirectory(dir);
    if (oyunId === 'carrot-planet') return require('./carrot-package.cjs').validatePackageDirectory(dir);
    if (oyunId === 'ring') return require('./ring-package.cjs').validatePackageDirectory(dir);
    if (oyunId === 'fetih') return require('./fetih-package.cjs').validatePackageDirectory(dir);
    if (oyunId === 'rezervuar-01' && dir) return require('./rezervuar-package.cjs').validatePackageDirectory(dir);
    if (oyunId === 'turkish-forza-05' && dir) return require('./forza-package.cjs').validatePackageDirectory(dir);
    if (oyunId === 'hapisten-kac' && dir) return require('./prison-package.cjs').validatePackageDirectory(dir);
    if (oyunId === 'yaratik-arena' && dir) return require('./arena-package.cjs').validatePackageDirectory(dir);
    if(oyunId==='profile-tournament'&&dir){
        try {
            const manifest=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json'),'utf8'));
            return manifest.id==='profile-tournament' && manifest.desktopMode==='tournament'
                && manifest.type==='tikmng-launcher-web-game'
                && ['src/server.mjs','src/core.mjs','src/tournament.mjs','web/tournament-control.html',
                    'web/tournament-control.mjs','web/widget.html','web/broadcast-document.html',
                    'tools/desktop-live.cjs','tools/desktop-portraits.cjs','tools/runtime/lib/storage.cjs']
                    .every(file=>fs.existsSync(path.join(dir,file)));
        } catch { return false; }
    }
    if(oyunId==='post-vs'&&dir)return ['manifest.json','src/server.mjs','src/core.mjs','web/launcher.html','web/broadcast-document.html','tools/desktop-live.cjs','tools/desktop-portraits.cjs'].every(file=>fs.existsSync(path.join(dir,file)));
    if(oyunId==='profile-duel'&&dir)return ['src/server.mjs','src/core.mjs','web/widget.html','web/widget-view.mjs'].every(file=>fs.existsSync(path.join(dir,file)));
    if(oyunId==='profile-contest'&&dir)return ['host.cjs','dist/index.html','dist/widget-bundle.js','dist/assets/winner.ogg'].every(file=>fs.existsSync(path.join(dir,file)));
    if(oyunId==='caahr'&&dir){
        try{const manifest=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json'),'utf8'));if(manifest.type==='tikmng-caaahr-support'&&manifest.platform==='win32-x64'&&fs.existsSync(path.join(dir,'backend/server.mjs')))return true;}catch{}
    }
    if (!dir) return false;
    if (OYUN_TANIMLARI[oyunId]?.nativeExecutable) {
        return fs.existsSync(path.join(dir, OYUN_TANIMLARI[oyunId].nativeExecutable));
    }
    if (OYUN_TANIMLARI[oyunId]?.minecraft) {
        let runtime;
        try { runtime = require('./runtime-location.cjs').runtimeDirectory(dir); } catch { return false; }
        if (!["java/bin/java.exe", "profile.json", "client.jar"].every(relative => fs.existsSync(path.join(runtime, relative)))) return false;
        if(oyunId==='minecraft-snake-arena'){
            const base=["launch-game.cjs","live-bridge/server.js"];
            if(!base.every(relative=>fs.existsSync(path.join(dir,relative))))return false;
            // Keep an older installed version playable while a new JAR is advertised.
            try{return fs.readdirSync(path.join(dir,'game-instance/mods')).filter(name=>/^tikmng_snake_arena(?:-\d+\.\d+\.\d+)?\.jar$/.test(name)).length===1;}catch{return false;}
        }
        return ["launch-game.cjs", "live-bridge/server.js",
            `game-instance/mods/${OYUN_TANIMLARI[oyunId].modFile}`]
            .every(relative => fs.existsSync(path.join(dir, relative)));
    }
    if (oyunId === "zombie-war") {
        try {
            const runtime = require('./runtime-location.cjs').runtimeDirectory(dir);
            return ["java/bin/java.exe", "profile.json", "client.jar"].every(relative => fs.existsSync(path.join(runtime, relative))) &&
                fs.existsSync(path.join(dir, "launch-game.cjs")) && fs.existsSync(path.join(dir, "game-instance", "mods", "mng-zombie-strike-1.0.0.jar"));
        } catch { return false; }
    }
    return oyunId === "pony-life"
        ? fs.existsSync(path.join(dir, "server", "index.js")) && fs.existsSync(path.join(dir, "dist", "index.html"))
        : fs.existsSync(path.join(dir, "server.js")) && fs.existsSync(path.join(dir, "public", "index.html"));
}

function resolveLegacy(oyunId, {definitions: OYUN_TANIMLARI, previousPaths, userData, packaged, resourcesPath, appDir}) {
    if(oyunId === 'caahr') {
        const native = require('./native-game.cjs').findVoiceDrivingGame();
        if(native) return native;
    }
    const oyunAnaDosyalariVar = (dir, id) => validate(dir, id, OYUN_TANIMLARI);
    const tanim = OYUN_TANIMLARI[oyunId] || { klasor: oyunId };
    const klasorAdi = tanim.klasor;
    const previous = previousPaths[oyunId];
    if (previous && oyunAnaDosyalariVar(previous, oyunId)) return previous;

    // 1. Kullanıcı indirme / modüler konumu (userData/games/...)
    try {
        const userDataPath = path.join(userData, "games", klasorAdi);
        if (oyunAnaDosyalariVar(userDataPath, oyunId)) {
            return userDataPath;
        }
    } catch {}

    // 2. Paket içi resources konumu (resources/apps/...)
    if (packaged) {
        const packagedPath = path.join(resourcesPath, "apps", klasorAdi);
        if (oyunAnaDosyalariVar(packagedPath, oyunId)) {
            return packagedPath;
        }
    }

    // 3. Geliştirme modu konumu (../apps/...)
    const devPath = path.join(appDir, "..", "apps", klasorAdi);
    if (!packaged && OYUN_TANIMLARI[oyunId]?.minecraft && oyunAnaDosyalariVar(path.join(devPath, "prototype"), oyunId)) return path.join(devPath, "prototype");
    if (oyunAnaDosyalariVar(devPath, oyunId)) {
        return devPath;
    }

    // Bulunamadıysa varsayılan döner
    return packaged
        ? path.join(resourcesPath, "apps", klasorAdi)
        : devPath;
}

module.exports = { validate, resolveLegacy, findUnturned };
