import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {latestStateWriter} from './sse-latest.mjs';

const require = createRequire(import.meta.url);
const web = fileURLToPath(new URL('../web/', import.meta.url));
const policy = "default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src data:; connect-src 'self'; base-uri 'none'; object-src 'none'; form-action 'none'";
export const versionedPortrait = /^portrait-[a-f0-9-]{36}\.png$/;
const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const tournamentViews = ['tournament', 'tournament-gifts', 'tournament-winners', 'tournament-leaders', 'tournament-alltime'];

export function portraitContentType(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length > 5 * 1024 * 1024) return '';
  if (bytes.subarray(0, 8).equals(pngSignature)) return 'image/png';
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'image/jpeg';
  if (bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP') return 'image/webp';
  return '';
}

let document;
export function broadcastDocument({fresh=false,webRoot=web}={}) {
  if (!fresh&&document) return document;
  const web = webRoot;
  const prepared = path.join(web, 'broadcast-document.html');
  if (!fresh&&fs.existsSync(prepared)) return document = fs.readFileSync(prepared, 'utf8');
  const {buildSync} = require('esbuild');
  const bundled = buildSync({entryPoints:[path.join(web, 'broadcast.mjs')], bundle:true,
    write:false, format:'iife', platform:'browser', target:'chrome90'}).outputFiles[0].text;
  const logo = 'data:image/png;base64,' + fs.readFileSync(path.join(web,'brand-logo.png')).toString('base64');
  let script = bundled.replaceAll('./brand-logo.png',logo);
  for (const giftId of ['5655','5269']) {
    const bytes = fs.readFileSync(path.join(web,'gifts',giftId+'.png'));
    script = script.replaceAll('./gifts/'+giftId+'.png','data:image/png;base64,'+bytes.toString('base64'));
  }
  for (const asset of ['polar-bear', 'brown-bear','love-volcanic']) {
    const relative = `./art/${asset}.webp`;
    const image = fs.readFileSync(path.join(web, relative));
    script = script.replaceAll(relative, 'data:image/webp;base64,' + image.toString('base64'));
  }
  const pixelFont = 'data:font/ttf;base64,' + fs.readFileSync(path.join(web, 'vendor', 'PressStart2P-Regular.ttf')).toString('base64');
  const styles = ['post-arena-effects.css','arena-styles.css']
    .map(name => fs.readFileSync(path.join(web, name), 'utf8')).join('\n')
    .replaceAll('./vendor/PressStart2P-Regular.ttf', pixelFont);
  document = fs.readFileSync(path.join(web, 'widget.html'), 'utf8')
    .replace(/<link rel="stylesheet"[^>]+>/g, '')
    .replace('</head>', () => '<style>' + styles + '</style></head>')
    .replace('<script type="module" src="./widget.mjs"></script>', () => '<script>' + script.replace(/<\/script/gi, '<\\/script') + '</script>');
  return document;
}

export function createBroadcast({project, getPortrait, getGiftImage}) {
  const images = new Map();
  const anonymousKey = crypto.randomBytes(32);
  function image(value, username) {
    if (typeof value !== 'string' || !value) return '';
    if (/^https:\/\//.test(value)) return value;
    const url = new URL(value, 'http://127.0.0.1');
    if (url.pathname === '/api/portrait' && username) {
      const version = url.searchParams.get('v');
      if (!versionedPortrait.test(version || '')) return '';
      const id = 'postvs-' + crypto.createHash('sha256').update(username + '|' + version).digest('hex');
      images.set(id, {username, version});
      while (images.size > 2048) images.delete(images.keys().next().value);
      return '/widget/gift-assets/' + id + '.png';
    }
    const gift = /^\/(?:gifts|api\/gift-image)\/(\d{1,12})(?:\.png)?$/.exec(url.pathname);
    if (url.pathname === '/api/gift-image' && /^\d{1,12}$/.test(url.searchParams.get('id') || ''))
      return '/widget/gift-assets/' + url.searchParams.get('id') + '.png';
    return gift ? '/widget/gift-assets/' + gift[1] + '.png' : '';
  }
  function state(snapshot, view, prefix) {
    const result = project(snapshot, view);
    const scopedImage = (value, username) => {
      const source = image(value, username);
      return source.startsWith('/') ? prefix + source : source;
    };
    const player = profile => profile && {...profile,
      avatarUrl:scopedImage(profile.avatarUrl, profile.username),
      avatarFallbackUrl:scopedImage(profile.avatarFallbackUrl, profile.username)};
    const anonymousPlayer = profile => profile && {
      username: crypto.createHmac('sha256', anonymousKey).update(profile.username).digest('base64url'),
      avatarUrl: scopedImage(profile.avatarUrl, profile.username),
      avatarFallbackUrl: scopedImage(profile.avatarFallbackUrl, profile.username),
      avatarWidth: profile.avatarWidth,
      ...(typeof profile.avatarIdentity === 'string' && profile.avatarIdentity && {
        avatarIdentity: crypto.createHmac('sha256', anonymousKey).update(profile.avatarIdentity).digest('base64url'),
      }),
    };
    if (view === 'queue') return { enabled: result.enabled, capacity: result.capacity,
      entries: result.entries.map(entry => ({ profile: anonymousPlayer(entry.profile), joinedAt: entry.joinedAt })) };
    if (view === 'profiles') return {...result, owner:player(result.owner), opponent:player(result.opponent),
      ...(result.postArena ? {postArena:{...result.postArena,
        impact:result.postArena.impact && {...result.postArena.impact,
          ...(result.postArena.impact.voter ? {voter:player(result.postArena.impact.voter)} : {}),
        }}} : {}),
      ...(result.participation ? {participation:{...result.participation,
        entries:(result.participation.entries || []).map(entry => ({joinedAt:entry.joinedAt,profile:anonymousPlayer(entry.profile)}))}} : {}),
      ...(result.lastResult ? {lastResult:{...result.lastResult,
        winner:player(result.lastResult.winner)}} : {})};
    if (view === 'winners') {
      const winners = (result.winners || []).map(row => ({...row, profile:player(row.profile)}));
      return {...result, winners, arena:{winners}};
    }
    if (view === 'tournament-winners') return {
      ...(result.holidayMode === true && {holidayMode:true}),
      ...(result.loveMode === true && {loveMode:true}),
      ...(result.askMode === true && {askMode:true}),
      winners: result.winners.map(row => ({ ...row, profile: anonymousPlayer(row.profile) })),
      advancing: result.advancing.map(anonymousPlayer),
      phase: result.phase,
      champion: anonymousPlayer(result.champion),
    };
    if (view === 'tournament-leaders' || view === 'tournament-alltime') return {
      ...(result.holidayMode === true && {holidayMode:true}),
      ...(result.loveMode === true && {loveMode:true}),
      ...(result.askMode === true && {askMode:true}),
      enabled: result.enabled,
      winners: result.winners.map(({ profile, wins }) => ({ profile: anonymousPlayer(profile), wins })),
    };
    if (view === 'tournament') {
      const scope = value => {
        if (Array.isArray(value)) return value.map(scope);
        if (!value || typeof value !== 'object') return value;
        if (typeof value.username === 'string') return anonymousPlayer(value);
        return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, scope(item)]));
      };
      const { owner, ...publicState } = result;
      return scope(publicState);
    }
    if (view === 'tournament-gifts') {
      return {
        ...result,
        giftConfig: {
          ...result.giftConfig,
          roseGiftImage: scopedImage(result.giftConfig.roseGiftImage),
          tiktokGiftImage: scopedImage(result.giftConfig.tiktokGiftImage),
          roseGifts:result.giftConfig.roseGifts?.map(gift=>({...gift,image:scopedImage(gift.image)})),
          tiktokGifts:result.giftConfig.tiktokGifts?.map(gift=>({...gift,image:scopedImage(gift.image)})),
        },
        giftBar: { ...result.giftBar, ...(result.giftBar.activity && {
          activity: { ...result.giftBar.activity, giftImage: scopedImage(result.giftBar.activity.giftImage) },
        }) },
      };
    }
    if (view === 'bar' || view === 'votes' && result.scoreMode === 'combined') return {...result, giftConfig:{...result.giftConfig,
      roseGiftImage:scopedImage(result.giftConfig?.roseGiftImage || './gifts/5655.png'),
      tiktokGiftImage:scopedImage(result.giftConfig?.tiktokGiftImage || './gifts/5269.png')},
      arena: {...result.arena, donors:Object.fromEntries(['left','right'].map(side => [side,
        (result.arena?.donors?.[side] || []).map(row => ({...row, profile:player(row.profile),
          gifts:(row.gifts || []).map(gift => ({...gift,image:scopedImage(gift.image || '/api/gift-image?id='+gift.id)}))}))]))},
      activity:result.activity?.map(item => ({...item, giftImage:scopedImage(item.giftImage)}))};
    return result;
  }
  function send(req, res, status, bytes, type, cacheControl = 'no-store') {
    res.writeHead(status, {'Content-Type':type, 'Content-Length':bytes.length,
      'Cache-Control':cacheControl,
      'Content-Security-Policy':policy, 'X-Content-Type-Options':'nosniff', 'Referrer-Policy':'no-referrer'});
    res.end(req.method === 'HEAD' ? undefined : bytes);
  }
  async function handle(req, res, url, {authorized, snapshot, subscribe}) {
    const asset = /^\/widget\/gift-assets\/(postvs-[a-f0-9]{64}|\d{1,12})\.png$/.exec(url.pathname);
    const page = ['/widget/view/post-vs', '/widget/overlay'].includes(url.pathname);
    const data = url.pathname === '/widget/state' && url.searchParams.get('type') === 'post-vs';
    if (!asset && !page && !data) return false;
    if (!authorized) { send(req,res,403,Buffer.from('Yayın oturumu doğrulanamadı.'),'text/plain'); return true; }
    if (!['GET','HEAD'].includes(req.method)) { send(req,res,405,Buffer.alloc(0),'text/plain'); return true; }
    if (asset) {
      const entry = images.get(asset[1]);
      let bytes = entry ? await getPortrait(entry.username, entry.version) : /^\d+$/.test(asset[1]) ? await getGiftImage(asset[1]) : null;
      if (!bytes && /^\d+$/.test(asset[1])) {
        try { bytes = fs.readFileSync(path.join(web, 'gifts', asset[1] + '.png')); } catch {}
      }
      const type = entry ? portraitContentType(bytes) : bytes && 'image/png';
      if (!type) send(req, res, 404, Buffer.alloc(0), 'text/plain');
      else send(req, res, 200, bytes, type, entry ? 'private, max-age=300, immutable' : 'private, max-age=300');
      return true;
    }
    if (page) { send(req,res,200,Buffer.from(broadcastDocument()),'text/html; charset=utf-8'); return true; }
    const view = ['bar', 'votes', 'queue', 'winners', ...tournamentViews].includes(url.searchParams.get('view')) ? url.searchParams.get('view') : 'profiles';
    const supplied = req.headers['x-tikmng-overlay-base'] || '';
    const prefix = /^\/overlays\/[A-Za-z0-9_-]{43}$/.test(supplied) ? supplied : '';
    if (url.searchParams.get('transport') !== 'events' || req.method === 'HEAD') {
      send(req,res,200,Buffer.from(JSON.stringify(state(snapshot, view, prefix))),'application/json');
      return true;
    }
    res.writeHead(200, {'Content-Type':'text/event-stream', 'Cache-Control':'no-cache', 'X-Accel-Buffering':'no'});
    const writer = tournamentViews.includes(view) ? latestStateWriter(res) : null;
    let lastTournament = undefined;
    let lastGiftState = '';
    let lastQueue = undefined;
    let lastVisibleFields = [];
    const publish = (next, { giftOnly = false } = {}) => {
      if (giftOnly && !['tournament-gifts', 'tournament'].includes(view)) return;
      if (view === 'queue') {
        const queue = next?.joinQueue || null;
        if (queue === lastQueue) return;
        lastQueue = queue;
      }
      if (tournamentViews.includes(view)) {
        const tournament = next?.tournament || null;
        if (tournament === lastTournament) return;
        lastTournament = tournament;
      }
      if (next && ['profiles', 'votes', 'bar'].includes(view)) {
        const fields = [next.phase, next.durationSeconds, next.postArena?.roundId,
          next.postArena?.startedAt];
        if (view === 'profiles') fields.push(next.owner, next.opponent,
          next.postArena?.impact?.sequence, next.postArena?.impact?.voter?.avatarUrl,
          next.postArena?.impact?.voter?.avatarFallbackUrl, next.lastResult?.endedAt,
          next.joinQueue?.enabled, next.phase === 'idle' ? next.joinQueue : null);
        if (next.scoreMode === 'combined' && ['bar', 'votes'].includes(view))
          fields.push(next.totalScores?.left, next.totalScores?.right, JSON.stringify(next.giftConfig), JSON.stringify(next.voting?.config),
            next.activity?.[0]?.eventId);
        if (view === 'votes') fields.push(...Object.values(next.voting?.points || {}),
          ...Object.values(next.voting?.config || {}), next.voting?.roundId);
        if (view === 'bar') fields.push(next.scores?.left, next.scores?.right,
          ...Object.values(next.giftConfig || {}).flat(), next.activity?.[0]?.eventId);
        // Timer resets keep scores. Compare the absolute deadline separately;
        // normal elapsed time must not wake the other two browser sources.
        if (next.phase === 'running') fields.push(next.time + next.remainingMs);
        else if (next.phase === 'paused') fields.push(next.remainingMs);
        if (fields.length === lastVisibleFields.length
            && fields.every((value, index) => value === lastVisibleFields[index])) return;
        lastVisibleFields = fields;
      } else lastVisibleFields = [];
      const message = JSON.stringify(state(next, view, prefix));
      if (view === 'tournament-gifts') {
        if (message === lastGiftState) return;
        lastGiftState = message;
      }
      if (writer) writer.send('data: ' + message + '\n\n');
      else res.write('data: ' + message + '\n\n');
    };
    publish(snapshot);
    const unsubscribe = subscribe(publish);
    const heartbeat = setInterval(writer ? writer.heartbeat : () => res.write(': ping\n\n'), 15000);
    heartbeat.unref?.();
    res.once('close', () => {clearInterval(heartbeat); writer?.close(); unsubscribe();});
    return true;
  }
  return {handle, close(){images.clear();}};
}
