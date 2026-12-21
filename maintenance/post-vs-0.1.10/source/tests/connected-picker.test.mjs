import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createLauncherServer } from '../src/server.mjs';

const { chromium } = createRequire(import.meta.url)('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

test('clean launcher: a writer is selectable with no gifts or cached photo, even after connecting again', async t => {
  const live = { status: 'connected', username: 'publisher', roomId: '123' };
  let receive;
  const host = await createLauncherServer({ giftConfig:{joinQueueSettings:{enabled:false}},
    getLiveStatus: () => live, connectLive: async () => live, autoSelectOwner: false,
    subscribeSharedEvents: callback => { receive = callback; return () => {}; },
    getCachedProfile: name => { if (name === 'first_writer') throw new Error('unavailable photo'); return null; },
    getParticipants: () => [],
  });
  t.after(() => host.close());
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1152, height: 760 } });
  page.setDefaultTimeout(7000);
  const meta = { source: 'live', channel: 'publisher' };
  receive('chat', { username: 'first_writer', nickname: 'İlk Yorum' }, meta);
  receive('member', { username: 'new_arrival' }, meta);
  receive('chat', { username: 'other_channel' }, { ...meta, channel: 'different' });
  receive('chat', { username: 'synthetic_user' }, { ...meta, source: 'test' });
  await page.goto(host.controlUrl);
  await page.locator('#live-username').fill('@publisher');
  await page.locator('#connect-live').click();
  await page.locator('#test-result').filter({ hasText: '@publisher yayınına bağlanıldı' }).waitFor();
  const widget = page.frameLocator('iframe[data-profile-editor]');
  const broadcast = await browser.newPage();
  await broadcast.goto(host.widgetUrl);
  await broadcast.locator('.duel-stage[data-phase=idle]').waitFor({ state: 'attached' });
  assert.equal(await broadcast.locator('.duel-stage').isHidden(), true);
  await widget.getByRole('button', { name: 'Sol oyuncu seç' }).click();
  assert.equal(await page.locator('[data-group=all]').getAttribute('aria-selected'), 'true');
  const first = page.locator('[data-person=first_writer]');
  await first.waitFor();
  assert.equal(await page.locator('.picker-person').count(), 2);
  assert.ok(await first.isEnabled());
  await first.click();
  await widget.locator('.duelist-left[data-username="first_writer"]').waitFor();
  await broadcast.locator('.duelist-left[data-username="first_writer"]').waitFor();
  assert.equal(await broadcast.locator('.duelist-right').isHidden(), true);
  assert.equal(await broadcast.locator('.balance-rail').isHidden(), true);
  await widget.getByRole('button', { name: 'Sağ oyuncu seç' }).click();
  await page.locator('[data-person=new_arrival]').click();
  await widget.locator('.duelist-right[data-username="new_arrival"]').waitFor();
  await broadcast.locator('.duelist-right[data-username="new_arrival"]').waitFor();
  assert.equal(await broadcast.locator('.balance-rail').isHidden(), true);
  await widget.getByRole('button', { name: 'Sol profili kaldır' }).click();
  await broadcast.locator('.duelist-left').waitFor({ state: 'hidden' });
  assert.equal(await broadcast.locator('.duelist-right[data-username="new_arrival"]').isVisible(), true);
  await widget.getByRole('button', { name: 'Sağ profili kaldır' }).click();
  await broadcast.locator('.duel-stage').waitFor({ state: 'hidden' });
  for (const [side, name] of [['Sol', 'first_writer'], ['Sağ', 'new_arrival']]) {
    await widget.getByRole('button', { name: side + ' oyuncu seç' }).click();
    await page.locator('[data-person=' + name + ']').click();
  }
  assert.equal(host.getBroadcastState().phase, 'idle');
  await page.locator('#start-round').click();
  await widget.locator('.duel-stage[data-phase=running]').waitFor();
});

test('new channel keeps events during connect; known new room clears the previous audience', async t => {
  let receive, live = { status: 'disconnected' };
  const host = await createLauncherServer({ giftConfig:{joinQueueSettings:{enabled:false}},
    channel: 'before', autoSelectOwner: false, getLiveStatus: () => live,
    subscribeSharedEvents: callback => { receive = callback; return () => {}; },
    connectLive: async username => {
      live = { username, status: 'connected', roomId: '678' };
      receive('chat', { username: 'early_writer' }, { source: 'live', channel: username });
      return live;
    },
  });
  t.after(() => host.close());
  const key = new URL(host.controlUrl).searchParams.get('key');
  const api = route => host.baseUrl + '/api/' + route + '?key=' + key;
  const users = async () => (await (await fetch(api('participants'))).json()).participants.filter(p => p.username !== host.getChannel()).map(p => p.username);
  receive('chat', { username: 'old_writer' }, { source: 'live', channel: 'before' });
  const response = await fetch(api('live/connect'), { method: 'POST', body: JSON.stringify({ username: '@after' }) });
  assert.equal(response.status, 200);
  assert.deepEqual(await users(), ['early_writer']);
  live = { ...live, roomId: '679' };
  receive('member', { username: 'second_room' }, { source: 'live', channel: 'after' });
  assert.deepEqual(await users(), ['second_room']);
  live = { ...live, username: 'foreign' };
  assert.deepEqual(await users(), []);
  assert.equal((await (await fetch(api('meta'))).json()).live.status, 'disconnected');
});
