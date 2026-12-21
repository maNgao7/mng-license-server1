'use strict';
const fs = require('node:fs');
const path = require('node:path');
const library = path.join(__dirname, 'runtime/lib');

function launcherCredentials(appData, { includeActivation = false } = {}) {
  if (!appData) return {};
  const folder = path.join(appData, 'mng-tiktok-game');
  if (!fs.existsSync(path.join(folder, 'mng-config.json'))) return {};
  const Store = require('electron-store');
  const store = new Store({cwd:folder, name:'mng-config', encryptionKey:'mng-electron-secret-key-2024'});
  const credentials = {licenseCode:store.get('lisans_kod',''), deviceId:store.get('cihaz_kimlik','')};
  if (includeActivation) credentials.activationToken = store.get('lisans_token', '');
  return credentials;
}

function licenseServerURL(appData) {
  const {resolveLicenseServer} = require(path.join(library,'license-server.cjs'));
  const configured = resolveLicenseServer({appPath:path.dirname(library),
    resourcesPath:path.join(process.env.LOCALAPPDATA || '', 'Programs/mng-tiktok-game/resources'),
    userDataPath:appData && path.join(appData,'mng-tiktok-game')});
  return configured === 'https://mng-license-server1.onrender.com' ? 'https://tikmng.com' : configured;
}

function requestDesktopSigningToken(appData, username, signal) {
  const { requestSigningToken } = require('./licensed-signing.cjs');
  return requestSigningToken({ server: licenseServerURL(appData), username, signal,
    credentials: launcherCredentials(appData, { includeActivation: true }) });
}

function createBroadcastRelay({appData, dataRoot, baseUrl, controlUrl, desktopMode, serverURL = () => licenseServerURL(appData), getCredentials = () => launcherCredentials(appData), log=()=>{}}) {
  const {createOverlayBridge} = require(path.join(library,'overlay-bridge.cjs'));
  const file = path.join(dataRoot,'overlay-v1.json');
  let saved = {};
  try {saved = JSON.parse(fs.readFileSync(file,'utf8'));} catch {}
  const store = {
    get(key, fallback){return saved[key] ?? fallback;},
    set(key,value){
      saved[key]=value;
      fs.writeFileSync(file+'.tmp',JSON.stringify(saved),{mode:0o600});
      fs.renameSync(file+'.tmp',file);
    },
  };
  const bridge = createOverlayBridge({store,
    namespace:desktopMode === 'tournament' ? 'turnuva' : 'post-vs', port:Number(new URL(baseUrl).port),
    accessKey:new URL(controlUrl).searchParams.get('key'),
    serverURL,
    getCredentials,
    onStatus:status=>log('HTTPS widget: '+status.status),
  });
  return {
    status: bridge.status,
    urlFor(username){
      bridge.start(username);
      const url = new URL('/widget/view/post-vs',baseUrl);
      if (desktopMode === 'tournament') url.searchParams.set('view','tournament');
      return bridge.urlFor(url.href);
    },
    close(){bridge.close();},
  };
}
module.exports={createBroadcastRelay, requestDesktopSigningToken, licenseServerURL, launcherCredentials};
