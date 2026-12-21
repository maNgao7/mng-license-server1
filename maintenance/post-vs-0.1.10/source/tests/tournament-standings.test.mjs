import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createLauncherServer, projectSnapshot } from '../src/server.mjs';
import { widgetWindowOptions, loadChampions, saveChampions } from '../tools/desktop.cjs';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const views = [['tournament-winners', 'Kazananlar'], ['tournament-leaders', 'Şampiyonlar'],
  ['tournament-alltime', 'Kalıcı Şampiyonlar']];
const entries = Array.from({ length: 11 }, (_, i) => {
  const username = 'fixture_' + i;
  return { profile: { username, avatarUrl: '/api/portrait?username=' + username }, wins: i + 1 };
});
const ledger = new Map(entries.map(entry => [entry.profile.username, entry]));
const tournament = { phase: 'fighting', champion: null, advancing: entries.slice(0, 5).map(entry => entry.profile),
  winners: entries.slice(1).reverse(), alltime: entries.slice(6).reverse(),
  championsEnabled: true, champions: entries.slice(2, 8).reverse().map(entry => ({
    profile: { ...entry.profile, avatarFallbackUrl: entry.profile.avatarUrl, avatarUrl: '/missing-photo.jpg' },
    wins: entry.wins + 20,
  })) };

test('advancing players and champions outside the top ten retain their recorded wins', () => {
  for (const champion of [null, entries[0].profile]) {
    const state = { tournament: { ...tournament, champion } };
    const winners = projectSnapshot(state, 'tournament-winners', ledger).winners;
    assert.deepEqual(winners.at(-1), entries[0]);
    assert.deepEqual(projectSnapshot(state, 'tournament-leaders', ledger),
      { enabled: true, winners: tournament.champions.slice(0, 5) });
  }
  assert.deepEqual(projectSnapshot({ tournament: { ...tournament, championsEnabled: false } }, 'tournament-leaders'),
    { enabled: false, winners: [] });
});

test('desktop champion records survive reopening, replace atomically and recover from malformed data', async t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'turnuva-champions-'));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const file = path.join(folder, 'alltime-champions-v1.json');
  assert.deepEqual(loadChampions(file), []);
  saveChampions(file, [{ username: 'player_a', wins: 3 }]);
  saveChampions(file, [{ username: 'player_a', wins: 4 }, { username: 'player_b', wins: 1 }]);
  const host = await createLauncherServer({ channel: 'host', alltimeChampions: loadChampions(file),
    subscribeSharedEvents: () => () => {} });
  t.after(() => host.close());
  assert.deepEqual(host.getBroadcastState().tournament.alltime.map(({profile,wins}) => [profile.username,wins]),
    [['player_a',4],['player_b',1]]);
  assert.deepEqual(fs.readdirSync(folder), ['alltime-champions-v1.json']);
  fs.writeFileSync(file, '{incomplete');
  assert.deepEqual(loadChampions(file), []);
  saveChampions(file, []);
  assert.deepEqual(loadChampions(file), []);
});

test('standings count distinct finals while enabled and allow authenticated edits without touching the bracket', async t => {
  let receive, saved, savedChampions, writes = 0, failWrite = false, clock = 1000, room = '1', serial = 0;
  const version = 'portrait-11111111-1111-4111-8111-111111111111.png';
  const fallbackVersion = 'portrait-22222222-2222-4222-8222-222222222222.png';
  const host = await createLauncherServer({ channel: 'host', autoSelectOwner: false, tournamentNow: () => clock,
    getLiveStatus: () => ({ status: 'connected', username: 'host', roomId: room }),
    subscribeSharedEvents: listener => { receive = listener; return () => {}; },
    onGiftConfig: async value => { await new Promise(resolve => setImmediate(resolve)); saved = value; },
    saveAlltimeChampions(entries) {
      if (failWrite) throw new Error('fixture disk failure');
      writes++;
      savedChampions = entries;
    },
    getCachedProfile: username => ({ username, avatarWidth: 640,
      avatarUrl: '/api/portrait?username=' + username + '&v=' + version,
      avatarFallbackUrl: '/api/portrait?username=' + username + '&v=' + fallbackVersion }),
  });
  t.after(() => host.close());
  const key = new URL(host.controlUrl).searchParams.get('key');
  const post = async (route, body, authorized = true) => {
    const response = await fetch(host.baseUrl + '/api/' + route + (authorized ? '?key=' + key : ''), {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    return { status: response.status, ...await response.json() };
  };
  const state = () => host.getBroadcastState().tournament;
  const chat = (id, comment) => receive('chat', { eventId: id, username: 'viewer', comment },
    { source: 'live', channel: 'host', roomId: room });
  const finishMatch = (username) => {
    clock += 3000;
    const id = 'vote-' + ++serial;
    const vote = state().currentMatch.left.username === username ? '1' : '2';
    chat(id, vote);
    chat(id, vote);
    clock += state().currentMatch.remainingMs;
    chat('tick-' + serial, '');
    assert.equal(state().phase, 'ko');
    assert.equal(state().currentMatch.winner.username, username);
  };
  const nextMatch = () => { clock += 3000; chat('next-' + serial, ''); };
  const start = async names => {
    for (const username of names) assert.equal((await post('tournament/entrant', { username })).status, 200);
    assert.equal((await post('tournament/start', {})).status, 200);
  };
  const leaders = async () => fetch(host.baseUrl + '/api/state?view=tournament-leaders').then(res => res.json());
  const alltime = async () => fetch(host.baseUrl + '/api/state?view=tournament-alltime').then(res => res.json());
  const edit = (list, username, action, authorized) => post('tournament/standings', { list, username, action }, authorized);
  const gameState = () => {
    const { winners, champions, championsEnabled, alltime, ...bracket } = state();
    return bracket;
  };

  await post('play-mode', { mode: 'tournament' });
  assert.equal((await post('tournament/settings', { championsEnabled: true }, false)).status, 403);
  assert.equal((await post('tournament/settings', { championsEnabled: 'true' })).status, 400);
  assert.deepEqual(await leaders(), { enabled: false, winners: [] });
  await start(['player_a', 'player_b']);
  finishMatch('player_a');
  assert.equal(state().champion.username, 'player_a');
  assert.equal(state().winners[0].wins, 1);
  assert.equal(writes, 1);
  assert.deepEqual(savedChampions.map(({username,wins}) => ({username,wins})), [{ username: 'player_a', wins: 1 }]);
  const settings = await Promise.all([post('tournament/settings', { championsEnabled: true }),
    post('tournament/settings', { volume: 35 })]);
  assert.deepEqual(settings.map(result => result.status), [200, 200]);
  assert.equal(saved.tournamentSettings.championsEnabled, true);
  assert.equal(saved.tournamentSettings.volume, 35);
  assert.deepEqual(await leaders(), { enabled: true, winners: [] });
  assert.equal((await post('tournament/reset', {})).status, 200);

  const restarted = await createLauncherServer({ channel: 'host', giftConfig: saved,
    alltimeChampions: savedChampions, subscribeSharedEvents: () => () => {} });
  t.after(() => restarted.close());
  assert.equal(restarted.getBroadcastState().tournament.championsEnabled, true);
  assert.deepEqual(restarted.getBroadcastState().tournament.champions, []);
  assert.equal(restarted.getBroadcastState().tournament.alltime[0].wins, 1);

  await start(['player_a', 'player_b', 'player_c', 'player_d']);
  const first = state().currentMatch.left.username;
  finishMatch(first);
  assert.deepEqual(state().advancing.map(profile => profile.username), [first]);
  assert.deepEqual(await leaders(), { enabled: true, winners: [] });
  const semiFinal = gameState();
  assert.equal((await edit('winners', first, 'remove', false)).status, 403);
  assert.equal((await edit('winners', first, 'remove')).status, 200);
  assert.deepEqual(gameState(), semiFinal);
  const advancing = await fetch(host.baseUrl + '/api/state?view=tournament-winners').then(res => res.json());
  assert.deepEqual(advancing.advancing, semiFinal.advancing);
  assert.ok(!advancing.winners.some(row => row.profile.username === first));
  nextMatch();
  finishMatch(state().currentMatch.left.username);
  assert.deepEqual(await leaders(), { enabled: true, winners: [] });
  nextMatch();
  finishMatch(first);
  assert.equal(state().champion.username, first);
  assert.deepEqual((await leaders()).winners.map(row => row.wins), [1]);
  assert.equal(state().winners.find(row => row.profile.username === first).wins, 1);

  const publicUrl = new URL('/widget/state?type=post-vs&view=tournament-leaders&key=' + key, host.baseUrl);
  const before = gameState();
  assert.equal((await edit('champions', first, 'increase')).tournament.standings.champions[0].wins, 2);
  assert.deepEqual(gameState(), before);
  const publicList = await fetch(publicUrl).then(response => response.json());
  assert.equal(publicList.winners[0].wins, 2);
  assert.notEqual(publicList.winners[0].profile.username, first);
  assert.match(publicList.winners[0].profile.avatarUrl, /^\/widget\/gift-assets\/postvs-/);
  assert.match(publicList.winners[0].profile.avatarFallbackUrl, /^\/widget\/gift-assets\/postvs-/);
  assert.notEqual(publicList.winners[0].profile.avatarUrl, publicList.winners[0].profile.avatarFallbackUrl);
  assert.equal((await edit('champions', first, 'decrease')).tournament.standings.champions[0].wins, 1);
  assert.equal((await edit('champions', first, 'remove')).tournament.standings.champions.length, 0);
  assert.equal((await edit('champions', first, 'increase')).status, 404);
  assert.deepEqual(await leaders(), { enabled: true, winners: [] });
  assert.deepEqual(gameState(), before);
  assert.equal((await fetch(host.baseUrl + '/api/state?view=tournament-admin')).status, 403);
  assert.equal((await fetch(host.baseUrl + '/api/events?view=tournament-admin')).status, 403);
  assert.equal((await fetch(host.baseUrl + '/api/state?view=tournament').then(res => res.json())).standings, undefined);

  const permanentWins = (await alltime()).winners.find(row => row.profile.username === first).wins;
  assert.equal((await edit('alltime', first, 'increase', false)).status, 403);
  failWrite = true;
  assert.equal((await edit('alltime', first, 'increase')).status, 500);
  assert.equal((await alltime()).winners.find(row => row.profile.username === first).wins, permanentWins);
  failWrite = false;
  const permanentURL = new URL('/widget/state?type=post-vs&view=tournament-alltime&key=' + key, host.baseUrl);
  assert.equal((await edit('alltime', first, 'increase')).status, 200);
  const permanentPublic = await fetch(permanentURL).then(response => response.json());
  assert.equal(permanentPublic.enabled, true);
  assert.ok(permanentPublic.winners.some(row => row.wins === permanentWins + 1));
  assert.doesNotMatch(JSON.stringify(permanentPublic), /player_[a-d]/);
  assert.equal((await edit('alltime', first, 'decrease')).status, 200);
  assert.deepEqual(gameState(), before);

  await post('tournament/reset', {});
  assert.ok(state().winners.length);
  room = '2';
  chat('new-room', '');
  assert.deepEqual(state().winners, []);
  assert.equal(state().championsEnabled, true);
  assert.ok((await alltime()).winners.some(row => row.profile.username === first));
  assert.equal((await edit('alltime', first, 'remove')).status, 200);
  assert.ok(!(await alltime()).winners.some(row => row.profile.username === first));
  assert.ok(!savedChampions.some(row => row.username === first));
});

async function render(frame, view, snapshot = tournament) {
  const state = projectSnapshot({ tournament: snapshot }, view, ledger);
  await frame.locator('.winners-panel').waitFor();
  await frame.evaluate(({ view, state }) => {
    if (typeof window.sendStandings === 'function') window.sendStandings(state);
    else window.dispatchEvent(new MessageEvent('message', { source: window.parent, origin: location.origin,
      data: { type: 'post-vs-standings', view, state } }));
  }, { view, state });
}

async function measure(frame, count, minimumPhotoSize) {
  await frame.waitForFunction(expected => {
    const photos = [...document.querySelectorAll('.winners-face img')];
    return photos.length === expected && photos.every(img => !img.hidden && img.complete && img.naturalWidth);
  }, count);
  const data = await frame.evaluate(async () => {
    await document.fonts.ready;
    const box = node => node.getBoundingClientRect();
    const panel = box(document.querySelector('.winners-panel'));
    const heading = document.querySelector('.winners-title h1');
    const rows = [...document.querySelectorAll('.winners-row')].map(row => {
      const image = row.querySelector('img');
      const photo = box(image);
      const rank = box(row.querySelector('.winners-rank > :last-child'));
      const total = box(row.querySelector('.winners-total'));
      return { rankGap: photo.left - rank.right, winsGap: total.left - photo.right,
        width: photo.width, height: photo.height, source: [image.naturalWidth, image.naturalHeight],
        fit: getComputedStyle(image).objectFit, contained: rank.left >= panel.left && total.right <= panel.right };
    });
    return { panel: panel.width, height: panel.height, atLeft: panel.left, atRight: panel.right,
      viewport: document.documentElement.clientWidth, header: parseFloat(getComputedStyle(heading).fontSize), rows };
  });
  assert.ok(data.panel < 310 && data.atLeft >= 0 && data.atRight <= data.viewport, JSON.stringify(data));
  for (const row of data.rows) {
    assert.deepEqual(row.source, [240, 281]);
    assert.equal(row.fit, 'cover');
    assert.equal(row.width, row.height);
    assert.ok(row.width >= minimumPhotoSize && row.contained, JSON.stringify(row));
    assert.ok([row.rankGap, row.winsGap].every(gap => gap >= 0 && gap <= 9), JSON.stringify(row));
  }
  return data;
}

test('both standings previews and broadcast pages fit ranked, decoded portraits and adjacent counts', async t => {
  // Public-domain US Navy portrait from Matplotlib sample_data/grace_hopper.jpg, resized to 240 × 281.
  const jpg = await readFile(new URL('./fixtures/grace-hopper.jpg', import.meta.url));
  let receive, clock = 1000;
  const host = await createLauncherServer({ channel: 'host', autoSelectOwner: false,
    tournamentNow: () => clock, subscribeSharedEvents: listener => { receive = listener; return () => {}; },
    getPortrait: () => jpg });
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  t.after(async () => { try { await browser.close(); } finally { await host.close(); } });
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await context.addInitScript(() => {
    const view = new URL(location.href).searchParams.get('view');
    if (!['tournament-winners', 'tournament-leaders', 'tournament-alltime'].includes(view)) return;
    window.EventSource = class {
      constructor() { window.sendStandings = state => this.onmessage({ data: JSON.stringify(state) }); }
      close() {}
    };
  });
  const key = new URL(host.controlUrl).searchParams.get('key');
  const control = await context.newPage();
  await control.goto(host.baseUrl + '/tournament?key=' + key);
  for (const [view, title] of views) {
    const leaders = view === 'tournament-leaders';
    const matchWinners = view === 'tournament-winners';
    const count = 5;
    const frameNode = control.locator('.' + view + '-preview');
    const frame = await (await frameNode.elementHandle()).contentFrame();
    await control.getByRole('heading', { name: title, exact: true }).waitFor();
    assert.equal(await frameNode.getAttribute('title'), title + ' widget önizlemesi');
    assert.equal(await frame.title(), 'Gönderi VS · ' + title);
    await render(frame, view);
    const preview = await measure(frame, count, 54);
    assert.ok(preview.header >= 20);
    await frame.waitForFunction(() => Math.abs(innerHeight - document.querySelector('.winners-panel').offsetHeight) <= 1);
    assert.ok((await frameNode.boundingBox()).width < 300);
    assert.equal(await frame.locator('.winners-total').first().textContent(), leaders ? '28×' : matchWinners ? '1×' : '11×');
    if (matchWinners) {
      await frame.getByText('ÜST TUR', { exact: true }).first().waitFor();
      await render(frame, view, { ...tournament, phase: 'ko', champion: entries[0].profile });
      await frame.locator('.winners-row').getByText('ŞAMPİYON', { exact: true }).waitFor();
      assert.equal(await frame.locator('.winners-total').textContent(), '1×');
      await frame.waitForFunction(old => innerHeight < old / 2, preview.height);
      await render(frame, view, { ...tournament, phase: 'lobby', advancing: [] });
      assert.equal(await frame.locator('.winners-total').first().textContent(), '11×');
    }
    await render(frame, view, { phase: 'lobby', winners: [], advancing: [], champion: null, championsEnabled: true });
    await frame.locator('.winners-empty').waitFor();
    await frame.waitForFunction(() => Math.abs(innerHeight - document.querySelector('.winners-panel').offsetHeight) <= 1);

    const page = await context.newPage();
    await page.goto(host.baseUrl + '/widget/view/post-vs?key=' + key + '&view=' + view);
    await page.getByRole('heading', { name: title, exact: true }).waitFor();
    await render(page, view);
    const wide = await measure(page, count, 60);
    assert.ok(wide.header > 20);
    const options = widgetWindowOptions(host.widgetUrl + '?view=' + view, host.baseUrl).overrideBrowserWindowOptions;
    assert.equal(options.title, await page.title());
    await page.setViewportSize({ width: options.width, height: options.height - 45 });
    const desktop = await measure(page, count, 46);
    assert.ok(desktop.height <= options.height - 45);
    await page.setViewportSize({ width: 200, height: 510 });
    const narrow = await measure(page, count, 32);
    t.diagnostic(`${title}: wide panel ${wide.panel}px, portrait ${wide.rows[0].width}px; 200px source: panel ${narrow.panel}px, portrait ${narrow.rows[0].width}px`);
    await page.close();
  }

  const championsSwitch = control.getByRole('switch', { name: 'Şampiyonlukları say' });
  await championsSwitch.check();
  await control.getByText('Şampiyonluk sayımı açıldı.', { exact: true }).waitFor();
  const add = async username => {
    const response = await fetch(host.baseUrl + '/api/tournament/entrant?key=' + key,
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username }) });
    assert.equal(response.status, 200);
  };
  await add('player_a');
  await add('player_b');
  await control.getByRole('button', { name: 'Turnuvayı başlat' }).click();
  await control.waitForFunction(() => document.querySelector('#tournament-phase-text').textContent.includes('Maç 1'));
  const match = host.getBroadcastState().tournament.currentMatch;
  const winner = match.left.username;
  const metadata = { source: 'live', channel: 'host', roomId: '1' };
  clock += 3000;
  receive('chat', { eventId: 'vote', username: 'viewer', comment: '1' }, metadata);
  clock += host.getBroadcastState().tournament.currentMatch.remainingMs;
  receive('chat', { eventId: 'finish', username: 'viewer', comment: '' }, metadata);
  await control.getByText('Şampiyon belli oldu', { exact: true }).waitFor();
  for (const [list, label, unit] of [['winners', 'Galibiyetleri düzenle', 'galibiyet'],
    ['champions', 'Şampiyonlukları düzenle', 'şampiyonluk'],
    ['alltime', 'En çok kazananları düzenle', 'şampiyonluk']]) {
    const editor = control.locator(`[data-standings="${list}"]`);
    const row = editor.locator('li');
    await editor.getByText(label).click();
    await row.getByText('1×', { exact: true }).waitFor();
    await editor.getByRole('button', { name: '@' + winner + ' ' + unit + ' sayısını artır' }).click();
    await row.getByText('2×', { exact: true }).waitFor();
    await editor.getByRole('button', { name: '@' + winner + ' ' + unit + ' sayısını azalt' }).click();
    await row.getByText('1×', { exact: true }).waitFor();
    await editor.getByRole('button', { name: '@' + winner + ' listeden çıkar' }).click();
    await row.waitFor({ state: 'detached' });
  }
  assert.equal(host.getBroadcastState().tournament.champion.username, winner);
});
