'use strict';

// Run with the workspace Electron executable after packaging:
// electron qa/live-ring-run.cjs [--mixed] [account]
const { app, BrowserWindow } = require('electron');
// Automated preview errors belong in the test output and must not block the desktop.
require('electron').dialog.showErrorBox=(title,reason)=>console.error(title,reason);
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const motion = require('./fighting-motion.cjs').fightingMotion();

const args = process.argv.slice(2);
const mixed = args.includes('--mixed');
const accounts = args.filter(arg => arg !== '--mixed');
const username = (accounts[0] ?? 'tenhaa.34').trim().replace(/^@/, '').toLowerCase();
if (accounts.length > 1 || !/^[a-z0-9_.]{1,64}$/.test(username)) {
  throw new Error('Usage: electron qa/live-ring-run.cjs [--mixed] [account]');
}

const installed = process.env.HEDIYE_BOX_QA_WORKSPACE === '1' ? path.resolve(__dirname,'..') : 'D:/TikMnG/Hediye-Box-Private/desktop-app/resources/app';
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'hediye-box-live-'));
app.setPath('appData', profile);
const files = ['main.cjs','preload.cjs','src/runtime-paths.cjs','assets/native-punch-policy.json','assets/loading-ring-gold-v1.png','src/channel-field.js','src/win-standings.cjs','assets/audio/ring-contact.wav','src/audience-queue.cjs','src/live-client.cjs','src/gift-normalizer.cjs',
  'src/native-spectator.cjs','tools/spectator-worker.py','tools/spectator-native.js','tools/spectator-camera.js',
  'tools/native-camera.js','spectator/renderer.js','spectator/index.html','spectator/style.css','spectator/ringside.bundle.js',
  'src/game-options.cjs','src/desktop-controller.cjs','src/spectator-session.cjs','tools/game-volume.ps1','spectator/game-audio.js',
  'assets/corner-colors/VkLayer_TikMnG_corner_colors.json','assets/corner-colors/tikmng-corner-colors.dll',
  'src/native-hud.cjs','src/hud-pixel-writer.cjs','native-hud/index.html','native-hud/style.css','native-hud/preload.cjs','native-hud/renderer.js','broadcast/hud-bridge.js',
  'assets/native-hud/native-hud.json','assets/native-hud/tikmng-native-hud.dll',
  'src/queue-target.cjs','assets/queue-layout.js','src/widget-publisher.cjs','src/widgets/snapshot.cjs','src/widgets/portraits.cjs','src/widgets/overlay-bridge.cjs','src/widgets/view.html'];
const mixedSettings = { participationMode: 'both', punchSource: 'all', likeJoin: true, likeJoinThreshold: 1, likeThreshold: 10, likePunchCount: 1, likeDamage: 1, chatDamage: 1 };
const windowMs = Number(process.env.HEDIYE_BOX_QA_LIVE_WINDOW_MS || 145000);
if (!Number.isSafeInteger(windowMs) || windowMs < 10000 || windowMs > 600000)
  throw new RangeError('Live observation must be between 10 and 600 seconds.');
const report = {
  schemaVersion: 2, appVersion: require(path.join(installed, 'package.json')).version,
  username, mode: mixed ? 'mixed' : 'gift-then-like', startedAt: new Date().toISOString(), observationLimitMs: windowMs,
  connected: false, connectionStatus: 'disconnected', chatPackets: 0, naturalChatJoinCommands: 0, chatEntrants: 0,
  giftPackets: 0, giftEntrants: 0, followPackets: 0, followEntrants: 0, likePackets: 0, likeEntrants: 0, likesReceived: 0,
  locallySeated: 0, unverifiedEntrants: 0, journalHistoryPackets: 0,
  peakOccupiedCorners: 0, queued: 0, displayedPortraits: 0, visibleHealthBars: 0, visibleRingsideBoxers: 0,
  matchingLiveGiftPackets: 0, giftPunches: 0, giftContacts: 0, nativeHealthDecreased: false,
  likePunches: 0, likePunchesAccepted: 0, likeContacts: 0, likeDamagingContacts: 0,
  likeRoutingMismatches: 0, confirmedLikeAwards: 0,
  matchStarted: false, fighterHudSeen: false,
};
const catalog = new Set(require(path.join(installed, 'assets/gift-catalog.json')).map(g => String(g.id)));
const giftsByViewer = new Map();
let connectStarted = false, startRequested = false, sourceChanged = false, busy = false, done = false;
let liveInput, fighters, roomId, nativeInstance;
let roundActive = false;
const likeRemainders = [0,0];
const hasMixedSettings = settings => Object.entries(mixedSettings).every(([key, value]) => settings?.[key] === value);
function sameFighter(fighter, event) {
  if (!fighter) return false;
  if (fighter.userId && fighter.userId !== fighter.uniqueId && event.userId) return fighter.userId === event.userId;
  return !!fighter.uniqueId && fighter.uniqueId === event.uniqueId;
}

function openChecks() {
  const missing = [];
  if (mixed && !report.appliedSettings) missing.push('mixed-settings');
  if (!report.connected) missing.push('live-connection');
  if (report.unverifiedEntrants) missing.push('fresh-live-entry-provenance');
  if (mixed && !report.chatEntrants) missing.push('chat-entry');
  if (mixed && !report.giftEntrants) missing.push('gift-entry');
  if (report.peakOccupiedCorners < 2) missing.push('two-natural-fighters');
  if (!report.matchStarted) missing.push('fight');
  if (!report.fighterHudSeen) missing.push('two-visible-portraits-and-health-bars');
  if (!report.matchingLiveGiftPackets) missing.push('fighter-corner-gift');
  if (!report.nativeHealthDecreased) missing.push('gift-contact-and-health-loss');
  if (mixed && report.likePunchesAccepted < mixedSettings.likePunchCount) missing.push('native-accepted-like-punch');
  if (mixed && report.likeRoutingMismatches) missing.push('correct-like-threshold-routing');
  if (mixed && !report.confirmedLikeAwards) missing.push('damaging-like-threshold-award');
  return missing;
}

function finish(reason, cause, quit = true) {
  if (done) return;
  done = true;
  clearInterval(timer);
  clearTimeout(deadline);
  report.finishedAt = new Date().toISOString();
  report.motion = motion.report();
  report.reason = reason;
  report.cause = cause;
  report.openChecks = openChecks();
  const verified = reason === 'verified' && report.openChecks.length === 0;
  try {
    const actualGame=process.env.TIKMNG_RING_NATIVE_GAME||require(path.join(installed,'src/runtime-paths.cjs')).gamePath();
    const python=require(path.join(installed,'src/runtime-paths.cjs')).pythonPath();
    require('node:child_process').execFileSync(python,['-c',
      'import sys;sys.path.insert(0,sys.argv[1]);from native_punch_policy import verify;verify(sys.argv[2],sys.argv[3])',
      path.resolve(__dirname,'../tools'),path.join(path.dirname(actualGame),'properties'),path.join(installed,'assets/native-punch-policy.json')],{windowsHide:true,stdio:'pipe'});
    report.nativePunchPolicyVerified=true;
    report.files = Object.fromEntries(files.map(file => [file,
      crypto.createHash('sha256').update(fs.readFileSync(path.join(installed, file))).digest('hex')]));
    const to = path.join(__dirname, verified ? 'live-ring-check.json' : 'live-ring-attempt.json');
    const temp = to + '.' + process.pid + '.tmp';
    fs.writeFileSync(temp, JSON.stringify(report, null, 2));
    fs.renameSync(temp, to);
    console.log(JSON.stringify({ ...report, files: undefined }));
  } catch {
    console.error('Could not fingerprint the installed package or write the live ring report. Check the install and QA directory.');
    process.exitCode = 1;
  } finally {
    if (quit) Promise.resolve(nativeInstance?.close()).finally(()=>app.exit(verified?0:2));
  }
}

// Only allowlisted diagnostics reach the JSON or console. Connector messages
// can contain upstream URLs, headers or tokens.
const connectionCauses = {
  offline: 'Retry when the selected account is LIVE.',
  'stream-ended': 'The stream ended. Retry during the next live broadcast.',
  unavailable: 'Confirm the selected account has a publicly accessible LIVE room.',
  auth: 'Check the LIVE connector authorization before retrying.',
  'rate-limit': 'Wait for the LIVE connector rate limit to clear before retrying.',
  'sdk-load': 'Check that the packaged LIVE connector is installed.',
  'invalid-connection': 'Check the packaged LIVE connector.',
  'invalid-room': 'Check that the account has an accessible LIVE room.',
  'invalid-username': 'Check the selected account handle.',
  owner: 'Check that the launcher is exposing its shared LIVE connection for this account.',
};
function observeConnection(live) {
  if (done || !connectStarted || !live) return;
  const status = live.status;
  report.connectionStatus = ['connected','connecting','disconnected','waiting','offline','unavailable','error'].includes(status)
    ? status : 'unknown';
  if (live.username && live.username.toLowerCase().replace(/^@/, '') !== username) {
    finish('account-changed', 'Check the account selected in the launcher.');
    return;
  }
  if (status === 'connected') {
    if (roomId && live.roomId && roomId !== String(live.roomId)) {
      finish('room-changed', 'Repeat the observation in a single LIVE room.');
      return;
    }
    if (live.roomId) roomId = String(live.roomId);
    report.connected = true;
    return;
  }
  if (status === 'connecting') return;
  let reason = live.reason;
  if (status === 'offline' || status === 'unavailable') reason = status;
  if (['room-unavailable','room-not-found','user-not-found','private-room'].includes(reason)) reason = 'unavailable';
  if (!Object.hasOwn(connectionCauses, reason)) {
    const detail = String(live.message || '');
    if (/offline|not (?:currently )?(?:live|online)|yayında değil|yayın sona erdi/i.test(detail)) reason = 'offline';
    else if (/(?:room|live|stream|user) (?:is )?(?:currently )?(?:unavailable|not found)/i.test(detail)) reason = 'unavailable';
    else if (/launcher yayın paylaşımına ulaşılamıyor|paylaşım adaptörü olmadan/i.test(detail)) reason = 'owner';
  }
  if (Object.hasOwn(connectionCauses, reason)) finish('live-' + reason, connectionCauses[reason]);
  else if (['timeout','network','connection','disconnected'].includes(reason)) report.lastConnectionIssue = reason;
}

// Observe the installed app's synchronous live callback -> queue -> native
// dispatch. In particular, a duplicate join command or gift packet is not an entry.
// A shared launcher can deliver old chat and gift rows on its first pages.
// Observe the same page the adapter already fetched, without changing any rows
// or issuing another request. Mixed historical/current rows of one type on a
// page are conservatively left unverified because callbacks omit row metadata.
const liveEntry = require(path.join(installed, 'src/live-client.cjs'));
let historySources = new Set();
function observeLive(options) {
  const shared = liveEntry.sharedModules();
  const read = shared.requestJSON;
  let session, drained = false;
  shared.requestJSON = async (base, route, ...rest) => {
    const page = await read(base, route, ...rest);
    if ((route.startsWith('/state?') || route.startsWith('/poll?')) && Array.isArray(page?.events)) {
      if (session && page.sessionId && session !== page.sessionId) {
        finish('room-changed', 'Repeat the observation in a single shared LIVE session.');
      }
      session = page.sessionId || session;
      historySources = new Set(page.events.filter(row => !drained || [row, row.value].some(value =>
        value?.initial || value?.isInitial || value?.replay || value?.isReplay)).map(row => row.value?.type));
      if (page.status?.status === 'connected' && page.events.length < (route.startsWith('/poll?') ? 100 : 250)) drained = true;
    }
    return page;
  };
  return liveEntry.createHediyeBoxLive({ ...options, shared });
}
const controllerEntry = require(path.join(installed, 'src/desktop-controller.cjs'));
controllerEntry.DesktopController = class extends controllerEntry.DesktopController {
  constructor(options) {
    const observed = { ...options, createLive: observeLive };
    for (const [source, callback] of Object.entries({ chat:'onChat', gift:'onGiftRaw', like:'onLike', follow:'onFollow' })) {
      observed[callback] = event => {
        const previous = liveInput;
        if (historySources.has(source)) report.journalHistoryPackets++;
        liveInput = !done && report.connectionStatus === 'connected' && !event.isTest && !historySources.has(source)
          ? { source, event } : null;
        try {
          if (liveInput) {
            report[source + 'Packets']++;
            if (source === 'like') report.likesReceived += event.likeCount;
            if (source === 'chat' && ['katıl','katil'].includes(event.comment.trim().normalize('NFKC').toLocaleLowerCase('tr-TR'))) {
              report.naturalChatJoinCommands++;
            }
          }
          return options[callback](event);
        } finally { liveInput = previous; }
      };
    }
    super(observed);
    this.on('state', ({ live }) => observeConnection(live));
  }
};

const queueEntry = require(path.join(installed, 'src/audience-queue.cjs'));
function recordEntry(source, event, result) {
  if (!result.joined) return;
  if (liveInput?.event === event) report[source + 'Entrants']++;
  else {
    report.unverifiedEntrants++;
    if (event.isTest) report.locallySeated++;
  }
}
queueEntry.AudienceQueue = class extends queueEntry.AudienceQueue {
  startRound() {
    const result = super.startRound();
    if (result.accepted) {
      fighters = result.active;
      likeRemainders.fill(0);
      roundActive = true;
    }
    return result;
  }
  finishRound(winner) {
    roundActive = false;
    return super.finishRound(winner);
  }
  ingestLike(event) {
    const result = super.ingestLike(event);
    recordEntry('like',event,result);
    const delta = event.likeCount;
    if (mixed && roundActive && liveInput?.event === event && result.accepted && Number.isSafeInteger(delta) && delta > 0) {
      const side = ['left','right'].findIndex(key => sameFighter(fighters[key], event));
      if (side >= 0) {
        const { likeThreshold, likePunchCount } = mixedSettings;
        const residual = likeRemainders[side] + delta % likeThreshold;
        const batches = Math.floor(delta / likeThreshold) + Math.floor(residual / likeThreshold);
        likeRemainders[side] = residual % likeThreshold;
        liveInput.expectedPunches = Math.min(1000000, batches * likePunchCount);
        const count = result.actions.filter(action => action.source === 'like').reduce((sum, action) => sum + action.count, 0);
        if (count !== liveInput.expectedPunches) report.likeRoutingMismatches++;
      }
    }
    return result;
  }
  ingestChat(event) {
    const result = super.ingestChat(event);
    recordEntry('chat', event, result);
    return result;
  }
  ingestGift(event) {
    const result = super.ingestGift(event);
    recordEntry('gift', event, result);
    if (liveInput?.event === event && !mixed && !startRequested && result.delta > 0 && catalog.has(event.giftId)) {
      const key = event.userId || event.uniqueId;
      const counts = giftsByViewer.get(key) || new Map();
      counts.set(event.giftId, (counts.get(event.giftId) || 0) + result.delta);
      giftsByViewer.set(key, counts);
    }
    return result;
  }
  ingestFollow(event) {
    const result = super.ingestFollow(event);
    recordEntry('follow', event, result);
    return result;
  }
};

function commandSource(command) {
  if (!startRequested || !liveInput || liveInput.source !== command.source || liveInput.event.eventId !== command.eventId) return null;
  if (command.source !== 'gift') return command.source;
  const side = ['left','right'][command.side];
  const fighter = fighters?.[side], event = liveInput.event;
  if (!fighter) return null;
  return sameFighter(fighter, event) ? 'gift' : null;
}

const nativeEntry = require(path.join(installed, 'src/native-spectator.cjs'));
nativeEntry.NativeSpectator = class extends nativeEntry.NativeSpectator {
  constructor(...args) {
    super(...args);
    nativeInstance=this;
    this.byCorner = [0,1].map(() => ({ commands: [], hits: [], healthHits: [], health: null, sequence: 0 }));
    this.on('hit', ({ defender, damage }) => {
      if (done || !startRequested || ![0,1].includes(defender)) return;
      const corner = this.byCorner[1 - defender];
      const hit = { through: corner.sequence, damage, healthLoss: false };
      corner.hits.push(hit);
      corner.healthHits.push(hit);
      this.attribute(corner);
    });
    this.on('state', ({ phase, health }) => {
      if (done) return;
      for (const [side, corner] of this.byCorner.entries()) {
        const after = health?.[1 - side];
        const hits = corner.healthHits.splice(0);
        if (['fighting','finished'].includes(phase) && Number.isFinite(corner.health) && Number.isFinite(after)
            && hits.length && hits.every(hit => Number.isInteger(hit.damage) && hit.damage > 0)
            && Math.round((corner.health - after) * 100) === hits.reduce((sum, hit) => sum + hit.damage, 0)) {
          for (const hit of hits) {
            hit.healthLoss = true;
            this.recordDamage(hit);
          }
        }
        corner.health = after;
      }
    });
  }
  recordDamage(hit) {
    if (!hit.healthLoss || !hit.order) return;
    if (hit.order.source === 'gift') report.nativeHealthDecreased = true;
    if (hit.order.source === 'like') {
      report.likeDamagingContacts++;
      hit.order.damagingContacts++;
      if (hit.order.correctLikeAward && hit.order.damagingContacts % mixedSettings.likePunchCount === 0) report.confirmedLikeAwards++;
    }
  }
  // The worker executes accepted orders FIFO per corner, retrying a missed
  // swing until contact. A hit may arrive before the RPC acknowledgement.
  attribute(corner) {
    while (corner.hits.length) {
      const hit = corner.hits[0], order = corner.commands[0];
      if (order && order.seq <= hit.through) {
        if (!order.accepted) return;
        hit.order = order;
        if (order.source === 'like' || order.source === 'gift') report[order.source + 'Contacts']++;
        this.recordDamage(hit);
        if (--order.count === 0) corner.commands.shift();
      }
      corner.hits.shift();
    }
  }
  async punch(command) {
    const corner = this.byCorner[command.side];
    const source = commandSource(command);
    if (source === 'like' || source === 'gift') report[source + 'Punches'] += command.count;
    if (source === 'gift') report.matchingLiveGiftPackets++;
    const fighter = fighters?.[command.side === 0 ? 'left' : 'right'];
    const correctLikeAward = mixed && source === 'like' && liveInput.expectedPunches === command.count
      && sameFighter(fighter, liveInput.event);
    const order = { seq: ++corner.sequence, source, count: command.count, accepted: false, correctLikeAward, damagingContacts: 0 };
    corner.commands.push(order);
    let result;
    try { result = await super.punch(command); }
    catch (error) {
      finish('native-command-unconfirmed', 'Check the native game connection. Punch acceptance could not be determined.');
      throw error;
    }
    if (result?.accepted === true) {
      order.accepted = true;
      if (source === 'like') report.likePunchesAccepted += command.count;
    } else {
      corner.commands.splice(corner.commands.indexOf(order), 1);
    }
    this.attribute(corner);
    return result;
  }
};

function chooseGifts(roster) {
  const favorite = (fighter, excluded) => [...(giftsByViewer.get(fighter.userId) || giftsByViewer.get(fighter.uniqueId) || [])]
    .filter(([giftId])=>catalog.has(giftId) && giftId !== excluded)
    .sort((a,b) => b[1] - a[1])[0];
  const left = favorite(roster.left)?.[0] || '5655';
  // Match the game's distinct-corner rule even if both entrants sent roses.
  const right = favorite(roster.right, left)?.[0] || (left === '5269' ? '5655' : '5269');
  const selected = { left, right };
  return selected;
}

const timer = setInterval(poll, 250);
const deadline = setTimeout(() => {
  const cause = !report.connected ? 'Check LIVE availability and the connection to the selected account.'
    : report.peakOccupiedCorners < 2 ? 'Fewer than two corners filled. Retry during a broadcast with natural entrants.'
    : 'The observation limit was reached. See openChecks for the missing live evidence.';
  finish('observation-window-ended', cause);
}, windowMs);
app.once('before-quit', () => finish('app-closed', 'The app closed before the observation completed.', false));
require(path.join(installed, 'main.cjs'));

async function poll() {
  if (done || busy) return;
  const window = BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('/spectator/index.html'));
  if (!window || window.webContents.isLoading()) return;
  busy = true;
  const evaluate = js => window.webContents.executeJavaScript(js);
  const configure = patch => evaluate('window.hediyeBox.configureAudience(' + JSON.stringify(patch) + ')');
  let failure = 'Check that the installed spectator UI and state bridge are ready.';
  try {
    const s = await evaluate('window.hediyeBox.getState()');
    const nativeHud=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('/native-hud/index.html'));
    const hudFrame=nativeHud?.webContents.mainFrame.frames.find(f=>f.url.endsWith('/spectator/index.html'));
    if(!hudFrame)return;
    const { imgs, bars, bodies } = await hudFrame.executeJavaScript(`(() => {
      const imgs = [0,1].filter(i => { const img = document.getElementById('profile-'+i+'-image');
        return img?.checkVisibility() && img.complete && img.naturalWidth > 0; }).length;
      const bars = [0,1].filter(i => document.getElementById('health-'+i)?.checkVisibility()).length;
      return { imgs, bars, bodies: Number(document.getElementById('ringside')?.dataset.visibleBoxers || 0) };
    })()`);
    if (done || !s.spectator) return;
    const { phase, health } = s.spectator;
    if(phase==='fighting' && nativeInstance)motion.sample(await nativeInstance.command('sample'));
    report.phase = phase;
    if (phase === 'error') return finish('native-game-error', 'Check that this packaged build can open the native ring.');
    const { active, queue, settings } = s.audience;
    const occupied = Number(!!active.left) + Number(!!active.right);
    report.peakOccupiedCorners = Math.max(report.peakOccupiedCorners, occupied);
    report.queued = Math.max(report.queued, queue.length);
    report.displayedPortraits = Math.max(report.displayedPortraits, imgs);
    report.visibleHealthBars = Math.max(report.visibleHealthBars, bars);
    report.visibleRingsideBoxers = Math.max(report.visibleRingsideBoxers, bodies);
    if (phase === 'waiting' && !connectStarted) {
      if (occupied || queue.length) return finish('ring-not-empty', 'Start with a fresh empty ring.');
      if (mixed) {
        failure = 'Check that the installed B settings support both entry methods, all punch sources and one punch per five likes.';
        const configured = await configure({ ...settings, ...mixedSettings });
        if (done) return;
        if (!hasMixedSettings(configured?.audience?.settings)) return finish('mixed-settings-unconfirmed', failure);
        report.appliedSettings = { ...mixedSettings };
      } else {
        // Reserve the first corner for a fresh natural gift sender.
        // This configuration belongs to the isolated QA profile.
        await configure({ ...settings, participationMode:'gift', followJoin:false, likeJoin:false, punchSource:'gift' });
      }
      connectStarted = true;
      void evaluate('window.hediyeBox.connect(' + JSON.stringify(username) + ')')
        .then(observeConnection, () => finish('connect-failed', 'Check the selected account and LIVE connector configuration.'));
      return;
    }
    if (!connectStarted || report.connectionStatus !== 'connected' || done) return;
    if (mixed && !hasMixedSettings(settings)) return finish('mixed-settings-changed', 'Restore the requested B settings and retry.');
    if (report.unverifiedEntrants) {
      return finish('unverified-entry', 'A roster entry could not be confirmed as fresh LIVE input. Retry with an empty room journal and ring.');
    }
    if(!mixed&&!startRequested&&occupied===1&&!settings.likeJoin){
      // A real gift sender keeps its corner; another fresh natural viewer can
      // fill the opposite side without locally fabricating an entrant.
      await configure({...settings,likeJoin:true,likeJoinThreshold:1,followJoin:true});
      return;
    }
    if (!startRequested && phase === 'waiting' && occupied === 2 && health.every(h => h === 1)) {
      fighters = active;
      report.selectedGiftIds = chooseGifts(active);
      failure = 'Check the selected corner gift settings in the installed B panel.';
      await configure({ ...settings, punchSource: mixed ? 'all' : 'gift', punchGiftIdLeft: report.selectedGiftIds.left,
        punchGiftIdRight: report.selectedGiftIds.right,
        giftDamage:{...settings.giftDamage,[report.selectedGiftIds.left]:1,[report.selectedGiftIds.right]:1}});
      if (done || report.connectionStatus !== 'connected') return;
      startRequested = true;
      void evaluate('window.hediyeBox.startMatch()')
        .catch(() => finish('start-failed', 'Check that both natural entrants are staged and the native ring is ready for P.'));
    }
    if (startRequested && phase === 'fighting') {
      report.matchStarted = true;
      if (imgs === 2 && bars === 2) report.fighterHudSeen = true;
      if (!mixed && !sourceChanged && report.nativeHealthDecreased) {
        failure = 'Check that the installed B panel can switch from gift to like punches.';
        await configure({ ...settings, punchSource: 'like', likeThreshold: 5 });
        sourceChanged = true;
      }
    }
    if (!openChecks().length && (mixed || report.likeContacts || phase === 'finished'
        || Date.now() - Date.parse(report.startedAt) >= windowMs - 2000)) {
      finish('verified', 'The required live ring evidence was observed.');
    } else if (phase === 'finished') {
      finish('round-ended', 'The natural round ended. See openChecks for the remaining evidence.');
    }
  } catch {
    finish('bridge-error', failure);
  } finally { busy = false; }
}
