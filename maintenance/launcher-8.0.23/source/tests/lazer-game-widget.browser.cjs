'use strict';
// Synthetic local HTTP + actual native transport in existing Chrome. No LIVE,
// installed game, production relay or downloads; run separately from *.test.cjs.
const assert = require('node:assert/strict');
const test = require('node:test');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { fixture, bar, until, PREFIX } = require('./lazer-widget-fixture.cjs');

test('Lazer native gift bar renders local and relay views without profiles, unsafe HTML or external images', async t => {
    const browser = await chromium.launch({ headless: true,
        ...(process.env.BROWSER_EXECUTABLE ? { executablePath: process.env.BROWSER_EXECUTABLE } : { channel: 'chrome' }) });
    t.after(() => browser.close());
    const context = await browser.newContext({ viewport: { width: 800, height: 650 }, serviceWorkers: 'block' });
    t.after(() => context.close());
    const f = await fixture(t), external = [], errors = [], bodies = [];
    await context.route('**/*', route => {
        const url = new URL(route.request().url());
        if (url.origin === f.origin || url.protocol === 'data:') return route.continue();
        external.push(url.href); return route.abort();
    });
    const page = await context.newPage(); page.on('pageerror', error => errors.push(error.message));
    page.on('response', async response => {
        if (response.url().includes('/api/widget/state?')) {
            try { bodies.push(await response.text()); } catch {}
        }
    });
    for (const relay of [false, true]) {
        await page.goto(f.url('/widget-overlay.html', relay));
        await page.locator('.gift').waitFor({ state: 'visible' });
        assert.equal(await page.locator('#total').innerText(), '25');
        assert.equal(await page.locator('#target').innerText(), '100');
        assert.equal(await page.locator('#percent').innerText(), '%25');
        assert.equal(await page.locator('.name').innerText(), 'Gül');
        assert.equal(await page.locator('.count').innerText(), '×25');
        await until(() => page.locator('.gift img').evaluate(img => img.complete && img.naturalWidth > 0));
        const source = new URL(await page.locator('.gift img').getAttribute('src'), f.origin);
        assert.equal(source.pathname, (relay ? PREFIX : '') + '/widget/gift-assets/5655.png');
        assert.equal(await page.locator('body').evaluate(body => getComputedStyle(body).backgroundColor), 'rgba(0, 0, 0, 0)');
    }
    const hostileName = '<img src=x onerror=alert(1)>';
    f.setState(bar({ revision: 8, target: 20, total: 30, percent: 150,
        gifts: [{ giftId: '5655', name: hostileName, count: 30, image: 'https://evil.example/PRIVATE-AVATAR' }] }));
    f.restart();
    await until(async () => await page.locator('#total').innerText() === '30');
    assert.equal(await page.locator('#percent').innerText(), '%100');
    assert.equal(await page.locator('.name').innerText(), hostileName);
    assert.equal(await page.locator('.name img').count(), 0);
    assert.equal(await page.locator('#fill').evaluate(el => el.style.width), '100%');
    f.restart(); await until(() => f.snapshot().online);
    assert.equal(await page.locator('#total').innerText(), '30', 'snapshot replay cannot award gifts');
    await page.setViewportSize({ width: 360, height: 650 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    f.stop(); await until(() => page.locator('body').evaluate(body => getComputedStyle(body).visibility === 'hidden'));
    assert.ok(bodies.length > 0); assert.ok(bodies.every(body => !body.includes('PRIVATE')));
    assert.deepEqual(external, []); assert.deepEqual(errors, []); assert.equal(f.sharedCalls, 0);
    await page.close();
});
