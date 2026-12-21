'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { launcherCredentials } = require('./broadcast-relay.cjs');
const { requestSigningToken } = require('./licensed-signing.cjs');

function gameAccess({root, fallbackRoot, appData, safeStorage, fetchImpl = fetch}) {
  const server = 'https://tikmng.com';
  const file = path.join(root, 'license-v1.bin');
  let saved;
  if (fs.existsSync(file)) {
    try { saved = JSON.parse(safeStorage.decryptString(fs.readFileSync(file))); } catch {}
  }
  function credentials() {
    if (saved) return saved;
    if (fallbackRoot) {
      try {
        const compatible = JSON.parse(safeStorage.decryptString(fs.readFileSync(path.join(fallbackRoot,'license-v1.bin'))));
        if (compatible?.activationToken) return compatible;
      } catch {}
    }
    try { return launcherCredentials(appData, {includeActivation:true}); } catch { return {}; }
  }
  async function activate(input) {
    const code = typeof input === 'string' ? input.trim().toUpperCase() : '';
    if (!code || code.length > 128) throw new Error('Geçerli bir lisans kodu girin.');
    if (!safeStorage.isEncryptionAvailable()) throw new Error('Windows güvenli kaydı açılamadı.');
    const mac = Object.values(os.networkInterfaces()).flat().find(i => i && !i.internal && i.mac !== '00:00:00:00:00:00' && i.mac)?.mac || 'unknown';
    const deviceId = credentials().deviceId || crypto.createHash('sha256').update([mac,os.hostname(),os.platform()].join('|')).digest('hex').slice(0,32);
    const response = await fetchImpl(server+'/api/license/verify',{method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),
      headers:{'Content-Type':'application/json'},body:JSON.stringify({code,deviceId,clientVersion:require('../package.json').version})});
    const result = await response.json();
    if (!response.ok || !result.valid || typeof result.activationToken !== 'string' || !result.activationToken) throw new Error('Lisans doğrulanamadı. Kodu ve cihaz kaydını kontrol edin.');
    const next = {licenseCode:code,deviceId,activationToken:result.activationToken};
    fs.writeFileSync(file+'.tmp',safeStorage.encryptString(JSON.stringify(next)),{mode:0o600});
    fs.renameSync(file+'.tmp',file);
    saved = next;
  }
  return {server,activate,credentials,sign:(username,signal)=>requestSigningToken({server,username,signal,credentials:credentials()})};
}
module.exports={gameAccess};
