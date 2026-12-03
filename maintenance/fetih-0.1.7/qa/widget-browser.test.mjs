import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import net from 'node:net';
const { chromium } = createRequire(import.meta.url)('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

test('compact army widget serves six rows, refreshes on file change, and clears winners without recreating its URL', async t => {
  const base = path.resolve(import.meta.dirname, '../..');
  const fixture = await fs.mkdtemp(path.join(base, 'widget-browser-'));
  const worldFile = path.join(fixture, 'world-v1.json');
  const world = { schemaVersion: 1, countryLeaders: { a: { uniqueId: 'qa_viewer', displayName: 'Deneme Kazanan', wins: 4 } } };
  await fs.writeFile(worldFile, JSON.stringify(world));
  const rows = Array.from({ length: 8 }, (_, i) => ({ name: 'Deneme ordusu ' + i, soldiers: 1000000-i*50, tanks: 777, helicopters: 222, jets: 111 }));
  await fs.writeFile(path.join(fixture, 'widget-armies-v1.json'), JSON.stringify({ rows }));
  const probe = net.createServer();
  await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  const child = spawn(path.join(base, 'payload/bridge/runtime/node.exe'),
    [path.join(base, 'payload/bridge/country-leaders-widget.cjs'), worldFile, String(process.pid), String(port)],
    { windowsHide: true, stdio: ['ignore','ignore','pipe'] });
  let stderr = '';
  child.stderr.on('data', chunk => { stderr += chunk; });
  t.after(async () => { if (child.exitCode === null) { child.kill(); await once(child, 'exit'); } });
  const root = 'http://127.0.0.1:' + port;
  for (let i=0; i<60; i++) {
    try { if ((await fetch(root+'/ordu-siralamasi')).ok) break; } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless:true });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1080, height: 500 } });
  await page.goto(root+'/ordu-siralamasi');
  await page.waitForFunction(() => document.querySelectorAll('tbody tr').length === 6);
  assert.equal(await page.locator('main').evaluate(node => node.getBoundingClientRect().width), 348);
  assert.equal(await page.locator('tbody tr').count(), 6);
  assert.equal(await page.locator('tbody tr:first-child td').nth(1).getAttribute('title'), '1.000.000');
  assert.equal(await page.locator('tbody tr:first-child td').nth(1).evaluate(node => node.scrollWidth <= node.clientWidth), true);
  await page.screenshot({ path: path.join(fixture,'army-348.png'), omitBackground:true });
  await page.setViewportSize({width:300,height:500});
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  const leaders = await browser.newPage();
  await leaders.goto(root+'/ulke-liderleri');
  await leaders.getByText('Deneme Kazanan', {exact:true}).waitFor();
  const before = await fetch(root+'/api/widget/state?type=fetih-liderler').then(r=>r.json());
  await fs.writeFile(worldFile+'.tmp', JSON.stringify({...world, countryLeaders:{}}));
  await fs.rename(worldFile+'.tmp',worldFile);
  const after = await fetch(root+'/api/widget/state?type=fetih-liderler').then(r=>r.json());
  assert.deepEqual(after.rows, []);
  assert.notEqual(after.revision, before.revision);
  await leaders.getByText('Deneme Kazanan', {exact:true}).waitFor({state:'detached'});
  assert.equal((await fetch(root+'/api/widget/state?type=fetih-ordular').then(r=>r.json())).rows.length,6);
  assert.equal(stderr,'');
});
