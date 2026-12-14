import test from 'node:test';
import assert from 'node:assert/strict';
import { createLauncherServer } from '../src/server.mjs';

test('standalone overlay exposes only dust, and only the panel can persist changes', async t => {
  let saved;
  const options = { channel: 'dust_test', desktopMode: 'tournament', subscribeSharedEvents: () => () => {} };
  const host = await createLauncherServer({ ...options, onGiftConfig: value => { saved = value; } });
  t.after(() => host.close());
  const api = new URL('/api/tournament/dust', host.baseUrl);
  const key = new URL(host.controlUrl).searchParams.get('key');
  const post = (url, value) => fetch(url, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(value),
  });
  const overlay = await fetch(host.baseUrl + '/tournament-dust.html');
  assert.equal(overlay.status, 200);
  assert.match(await overlay.text(), /tournament-dust-widget\.mjs/);
  assert.deepEqual(await (await fetch(api)).json(), { speed: 35, intensity: 18 });
  assert.equal((await post(api, { speed: 100, intensity: 0 })).status, 403);
  const admin = new URL(api);
  admin.searchParams.set('key', key);
  assert.equal((await post(admin, { speed: 101, intensity: 0 })).status, 400);
  assert.equal(saved, undefined);
  assert.equal((await post(admin, { speed: 100, intensity: 0, username: 'private' })).status, 200);
  assert.deepEqual(await (await fetch(api)).json(), { speed: 100, intensity: 0 });
  const reopened = await createLauncherServer({ ...options, giftConfig: saved });
  t.after(() => reopened.close());
  assert.deepEqual(await (await fetch(reopened.baseUrl + api.pathname)).json(), { speed: 100, intensity: 0 });
});
