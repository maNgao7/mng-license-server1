import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createLauncherServer } from '../src/server.mjs';

const require = createRequire(import.meta.url);
const sharp = require('D:/TikMnG-GitHub-Araclari/runtime/npm-tools/node_modules/sharp');
const { chromium } = require('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const room = { source: 'live', channel: 'host', roomId: '321' };
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

test('Chrome shows changed 72 then decoded 1024 in real preview and prepared publication; stale 2048 loses and gifts continue',
  { timeout: 40_000 }, async t => {
    const output = new URL('../output/playwright/tournament-hd-widget-' + new Date().toISOString().replace(/[:.]/g, '-') + '/', import.meta.url);
    await mkdir(output, { recursive: true });
    const evidence = { browser: '', preparedDocumentSHA256: '', phases: [], requests: [], errors: [], captures: [] };
    const rows = new Map(), files = new Map(), listeners = new Set();
    let receive, time = 10_000, writes = 0, releaseHD;
    const hdGate = new Promise(resolve => { releaseHD = resolve; });
    let hdRequested = 0;
    async function photo(username, identity, size, color) {
      const bytes = await sharp({ create: { width: size, height: size, channels: 3, background: color } }).png().toBuffer();
      const measured = await sharp(bytes).metadata();
      const version = `portrait-${String(files.size + 1).padStart(8, '0')}-0000-4000-8000-000000000000.png`;
      files.set(version, bytes);
      return { username, nickname: username, avatarIdentity: identity,
        avatarWidth: Math.min(measured.width, measured.height),
        avatarUrl: `/api/portrait?username=${username}&v=${version}` };
    }
    const old = await photo('ada', 'old', 512, '#dd3344');
    const samePhotoHD = await photo('ada', 'old', 640, '#dd3344');
    const small = await photo('ada', 'new', 72, '#33bb88');
    const hd = await photo('ada', 'new', 1024, '#33bb88');
    const stale = await photo('ada', 'old', 2048, '#dd3344');
    const other = await photo('bea', 'bea', 512, '#4466cc');
    rows.set('ada', old); rows.set('bea', other);
    const hdVersion = new URL(hd.avatarUrl, 'http://localhost').searchParams.get('v');
    const host = await createLauncherServer({ channel: 'host', desktopMode: 'tournament', standaloneDesktop: true,
      autoSelectOwner: false, tournamentNow: () => time,
      giftConfig: { tournamentSettings: { matchSeconds: 180, volume: 0 } },
      subscribeSharedEvents(fn) { receive = fn; return () => {}; },
      subscribePortraits(fn) { listeners.add(fn); return () => listeners.delete(fn); },
      getCachedProfile: name => rows.get(name),
      async getPortrait(name, version) {
        evidence.requests.push({ name, version });
        if (name === 'ada' && version === hdVersion) { hdRequested++; await hdGate; }
        return files.get(version);
      },
      getGiftCatalog: () => [{ id: '5655', name: 'Gül', coins: 1 }, { id: '5269', name: 'TikTok', coins: 1 }],
      getGiftImage: () => files.values().next().value,
      onGiftConfig() { writes++; }, saveAlltimeChampions() { writes++; },
    });
    t.after(() => host.close());
    t.after(() => releaseHD());
    const key = new URL(host.controlUrl).searchParams.get('key');
    const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
    t.after(() => browser.close());
    evidence.browser = browser.version();
    const context = await browser.newContext({ viewport: { width: 1200, height: 1000 } });
    context.setDefaultTimeout(6000);
    context.on('page', page => page.on('pageerror', error => evidence.errors.push(error.message)));
    // Add the same authorization that the production relay attaches. Every
    // document, state and PNG body still comes from the actual HTTP server.
    await context.route('**/*', route => {
      const address = new URL(route.request().url());
      if (!['http:', 'https:'].includes(address.protocol)) return route.continue();
      if (address.origin !== host.baseUrl) return route.abort();
      address.searchParams.set('key', key);
      return route.continue({ url: address.href });
    });
    const control = await context.newPage();
    const publication = await context.newPage();
    const publicGifts = await context.newPage();
    const preview = control.frameLocator('iframe.tournament-preview');
    const previewGifts = control.frameLocator('#tournament-gifts-preview');
    const post = async path => {
      const response = await fetch(`${host.baseUrl}/api/tournament/${path}?key=${key}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
      });
      assert.equal(response.status, 200);
      return response.json();
    };
    function publish(profile) {
      rows.set('ada', profile);
      for (const listener of listeners) listener('ada');
    }
    const views = [
      { name: 'preview', root: preview, image: null },
      { name: 'publication', root: publication, image: null },
    ];
    async function capture(label) {
      for (const { name, root } of [...views,
        { name: 'preview-gifts', root: previewGifts }, { name: 'publication-gifts', root: publicGifts }]) {
        const path = fileURLToPath(new URL(`${label}-${name}.png`, output));
        try {
          if (name === 'publication' || name === 'publication-gifts') {
            // Arena effects deliberately animate the stage's geometry. Capture
            // the actual viewport without waiting for a motionless stage.
            await root.screenshot({ path, timeout: 4000 });
          } else {
            const selector = name.endsWith('gifts') ? '.tournament-gifts-stage' : '#tournament-stage';
            await root.locator(selector).screenshot({ path, timeout: 4000 });
          }
          evidence.captures.push(path);
        } catch (error) { evidence.errors.push(`capture ${label}/${name}: ${error.message}`); }
      }
    }
    async function shown(label, profile, rgb) {
      const observations = [];
      for (const view of views) {
        await view.image.scrollIntoViewIfNeeded();
        await view.image.waitFor({ state: 'visible' });
        await view.root.locator('body').evaluate(async (_, { id, size }) => {
          const limit = performance.now() + 5000;
          while (performance.now() < limit) {
            const image = document.getElementById(id);
            if (image && !image.hidden && image.complete && image.naturalWidth === size && image.naturalHeight === size) {
              await image.decode();
              return;
            }
            await new Promise(resolve => setTimeout(resolve, 30));
          }
          const image = document.getElementById(id);
          throw Error(`Visible portrait remained ${image?.naturalWidth}x${image?.naturalHeight}, expected ${size}; src=${image?.getAttribute('src')}`);
        }, { id: `fighter-${side}-avatar`, size: profile.avatarWidth });
        const observed = await view.image.evaluate((image, prior) => {
          const canvas = document.createElement('canvas'); canvas.width = canvas.height = 1;
          const draw = canvas.getContext('2d'); draw.drawImage(image, 0, 0, 1, 1);
          const style = getComputedStyle(image), rect = image.getBoundingClientRect();
          return { source: image.getAttribute('src'), width: image.naturalWidth, height: image.naturalHeight,
            rgb: [...draw.getImageData(0, 0, 1, 1).data].slice(0, 3), sameElement: image === prior,
            visible: !image.hidden && style.visibility === 'visible' && Number(style.opacity) > 0 && rect.width > 0 && rect.height > 0,
            hd: image.dataset.hd };
        }, view.element);
        assert.equal(observed.visible, true, view.name);
        assert.equal(observed.sameElement, true, view.name + ': update the same image element');
        assert.deepEqual(observed.rgb, rgb, view.name + ': the decoded visible content must change');
        if (view.lastSource && label !== 'stale-rejected') assert.notEqual(observed.source, view.lastSource, view.name);
        if (label === 'stale-rejected') assert.equal(observed.source, view.lastSource, view.name);
        view.lastSource = observed.source;
        observations.push({ view: view.name, ...observed });
      }
      evidence.phases.push({ label, observations });
      await capture(label);
    }
    async function gift(id, expected) {
      const packet = { eventId: id, giftId: '5655', repeatCount: 1 };
      receive('gift', packet, room);
      const state = host.getBroadcastState().tournament;
      assert.equal(state.giftBar.left, expected);
      receive('gift', packet, room);
      assert.equal(host.getBroadcastState().tournament.giftBar.left, expected);
      for (const root of [previewGifts, publicGifts]) {
        await root.locator('#fighter-left-points').waitFor({ state: 'visible' });
        await root.locator('#fighter-left-points').evaluate(async (node, count) => {
          const limit = performance.now() + 4000;
          while (node.textContent !== String(count) && performance.now() < limit)
            await new Promise(resolve => setTimeout(resolve, 30));
          if (node.textContent !== String(count)) throw Error('Gift widget stopped updating: ' + node.textContent);
        }, expected);
        assert.equal(await root.locator('#fighter-right-hp-bar').textContent(), String(100 - expected));
      }
      evidence.phases.push({ label: 'gift-' + expected, total: state.giftBar.left, hp: state.currentMatch.hp });
    }
    let side;
    try {
      await control.goto(host.controlUrl);
      const documentResponse = await publication.goto(`${host.baseUrl}/widget/view/post-vs?view=tournament&key=${key}`);
      assert.equal(documentResponse.status(), 200);
      const prepared = await readFile(new URL('../web/broadcast-document.html', import.meta.url));
      evidence.preparedDocumentSHA256 = digest(prepared);
      assert.equal(digest(await documentResponse.body()), evidence.preparedDocumentSHA256,
        'Use the prepared publication artifact, not a test-only renderer.');
      await publicGifts.goto(`${host.baseUrl}/widget/view/post-vs?view=tournament-gifts&key=${key}`);
      for (const username of ['ada', 'bea']) receive('chat', { eventId: 'join-' + username, username, comment: 'katıl' }, room);
      await post('start'); time += 3001;
      receive('gift', { eventId: 'clock-tick', giftId: '999999', repeatCount: 1 }, room);
      side = host.getBroadcastState().tournament.currentMatch.left.username === 'ada' ? 'left' : 'right';
      for (const view of views) {
        await view.root.locator('#tournament-fight[data-phase=fighting]').waitFor({ state: 'visible' });
        view.image = view.root.locator(`#fighter-${side}-avatar`);
        view.element = await view.image.elementHandle();
      }
      await shown('old-512', old, [221, 51, 68]);
      publish(samePhotoHD);
      await shown('old-640', samePhotoHD, [221, 51, 68]);
      publish(small);
      await shown('new-72', small, [51, 187, 136]);
      await gift('first', 1);
      publish(hd);
      for (let attempt = 0; !hdRequested && attempt < 100; attempt++) await new Promise(resolve => setTimeout(resolve, 20));
      assert.ok(hdRequested, 'The browser must request the new HD body.');
      for (const view of views) assert.equal(await view.image.evaluate(image => image.naturalWidth), 72,
        'Keep the new small image visible while the HD response is pending.');
      await gift('while-hd-pending', 2);
      releaseHD();
      await shown('new-1024', hd, [51, 187, 136]);
      for (const view of views) assert.equal(await view.image.getAttribute('data-hd'), 'true');
      publish(stale);
      await gift('after-stale-old', 3);
      await shown('stale-rejected', hd, [51, 187, 136]);
      assert.equal(writes, 0);
      assert.deepEqual(evidence.errors, []);
      evidence.passed = true;
    } catch (error) {
      evidence.passed = false;
      evidence.failure = error.stack;
      for (const view of views) if (view.image) {
        evidence.phases.push({ label: 'failure-' + view.name,
          actual: await view.image.evaluate(image => ({ source: image.getAttribute('src'), width: image.naturalWidth,
            height: image.naturalHeight, hidden: image.hidden })).catch(() => null) });
      }
      await capture('failure');
      throw error;
    } finally {
      releaseHD();
      await writeFile(new URL('evidence.json', output), JSON.stringify(evidence, null, 2) + '\n');
      t.diagnostic('Browser evidence: ' + fileURLToPath(output));
    }
  });
