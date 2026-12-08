'use strict';
// PLAYWRIGHT_MODULE=<existing module> BROWSER_EXECUTABLE=<existing Chrome>
// node --test --test-concurrency=1 tests/vs-split-native.browser.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { before, after, test } = require('node:test');
const { setTimeout: delay } = require('node:timers/promises');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { fixture, bar, KEY, CHANNEL, PREFIX } = require('./vs-split-fixture.cjs');
const artifacts = process.env.MNG_VS_SPLIT_ARTIFACTS || path.join(__dirname, 'artifacts/vs-split-native');
let browser;
before(async () => {
    fs.mkdirSync(artifacts, { recursive: true });
    const executablePath = process.env.BROWSER_EXECUTABLE;
    browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : { channel: 'chrome' }),
        args: ['--disable-background-networking', '--disable-component-update'] });
});
after(async () => { await browser?.close(); });
async function setup(t, options) {
    const f = await fixture(t, options), errors = [], external = [], sockets = [];
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
    await context.route('**/*', route => {
        const url = new URL(route.request().url());
        if (url.origin === f.origin || url.protocol === 'data:') return route.continue();
        external.push(url.href); return route.abort();
    });
    async function page(view, relay = true) {
        const page = await context.newPage();
        page.on('pageerror', error => errors.push(error.message));
        page.on('websocket', socket => sockets.push(socket.url()));
        const response = await page.goto(f.url(view, { relay }));
        assert.equal(response.status(), 200);
        await page.waitForFunction(() => document.body.dataset.splitView && getComputedStyle(document.body).visibility === 'visible');
        return page;
    }
    return { ...f, f, context, errors, external, sockets, page, async close() {
        await context.close(); assert.deepEqual(errors, []); assert.deepEqual(external, []); assert.deepEqual(sockets, []);
    } };
}
async function counts(page, left, right) {
    await page.waitForFunction(({ left, right }) => document.getElementById('leftBarCount').textContent === left &&
        document.getElementById('rightBarCount').textContent === right, { left: String(left), right: String(right) });
}
async function loaded(page, selector) {
    await page.waitForFunction(selector => { const img = document.querySelector(selector); return img?.complete && img.naturalWidth > 0; }, selector);
}

test('both split views run through the real Launcher host with relay prefix, key, pause counts and no profiles', { timeout: 25000 }, async t => {
    const s = await setup(t, { initialBattle: { leftUsername: 'OYUNCU 1', leftPhotoUser: 'OYUNCU 1',
        rightUsername: 'OYUNCU2', rightPhotoUser: 'OYUNCU2' },
        initialBar: bar({ gifts: { left: { id: '5655', name: 'Gül', image: '/catalog-assets/gift-images/5655.png' },
            right: { id: '5269', name: 'TikTok', image: '/catalog-assets/gift-images/5269.png' } } }) });
    try {
        const profiles = await s.page('profiles'), rail = await s.page('bar');
        await counts(rail, 3, 1); await loaded(rail, '#leftBarGift'); await loaded(rail, '#rightBarGift');
        assert.equal(await profiles.locator('.arena').isVisible(), false, 'no empty arena or placeholder profiles');
        assert.equal(await rail.locator('.arena').isVisible(), false, 'bar has no visible avatar cards');
        assert.equal(await rail.locator('#leftBarGift').isVisible(), true);
        assert.equal(await profiles.locator('.split-scores').isVisible(), false);
        assert.equal(await rail.locator('#powerLeft').evaluate(el => el.style.width), '75%');
        await rail.screenshot({ path: path.join(artifacts, 'relay-bar-no-profiles.png') });
        assert.ok(s.downloads.every(url => !url.startsWith('/api/image')), 'placeholder identities never request portraits');
        const pausedClock = await profiles.locator('#timer').textContent();
        s.f.emit('barState', bar({ scores: { left: 5, right: 2 }, phase: 'paused', remainingMs: 12000 }));
        await counts(rail, 5, 2); await delay(1100);
        assert.equal(await profiles.locator('#timer').textContent(), pausedClock);
        s.f.emit('barState', bar({ scores: { left: 5, right: 2 }, phase: 'paused', remainingMs: 12000 }));
        await delay(150); await counts(rail, 5, 2);
        // The same documents work at the key-authenticated loopback entry.
        for (const view of ['profiles', 'bar']) {
            const local = await s.page(view, false);
            if (view === 'bar') await counts(local, 5, 2);
            assert.equal(await local.locator('body').getAttribute('data-split-view'), view);
            await local.close();
        }
        assert.equal(s.f.connections, 1, 'all four sources share one game socket');
        assert.deepEqual(s.received, [], 'no LIVE connect or event request from widgets');
        const polls = s.requests.filter(request => request.path.endsWith('/api/widget/state'));
        assert.ok(polls.some(request => request.path.startsWith(PREFIX) && request.query.transport === 'changes' && request.query.patch === '1'));
        assert.ok(polls.some(request => request.query.key === KEY));
        assert.ok(polls.every(request => request.query.game === 'vs' && request.query.mode === 'vs' && request.query.channel === CHANNEL));
        s.f.emit('barState', bar({ scores: { left: 0, right: 0 }, phase: 'finished', remainingMs: 0,
            result: { winnerSide: 'left', scores: { left: 5, right: 2 }, endedAt: 1234 } }));
        await counts(rail, 0, 0);
        assert.equal(await rail.locator('#powerLeft').evaluate(el => el.style.width), '50%');
        s.f.emit('barState', bar({ scores: { left: 0, right: 0 }, phase: 'idle', remainingMs: 60000 }));
        await profiles.waitForFunction(() => document.getElementById('timer').textContent === '1:00');
        assert.equal(await profiles.locator('.arena').isVisible(), false, 'clean next round stays empty');
    } finally { await s.close(); }
});

test('profiles retain original VS theme and background video while bar stays independent', { timeout: 25000 }, async t => {
    const s = await setup(t, { initialBattle: { leftUsername: 'alice', rightUsername: 'bob',
        leftPhotoUrl: '/api/image?user=alice', rightPhotoUrl: '/api/image?user=bob',
        backgroundVideo: 'assets/backgrounds/fixture.mp4', giftAnimasyonTuru: 'nabiz', giftAnimasyonHizi: 3 },
        initialBar: bar({ phase: 'running', remainingMs: 12000 }) });
    try {
        const profiles = await s.page('profiles'), rail = await s.page('bar');
        await loaded(profiles, '#leftAvatar'); await loaded(profiles, '#rightAvatar');
        await loaded(rail, '#leftBarGift');
        await profiles.waitForFunction(() => { const v = document.getElementById('bg'); return v.readyState >= 2 && !v.paused && v.currentTime > 0; });
        assert.equal(await profiles.locator('#bg').isVisible(), true);
        const source = await profiles.locator('#bg').getAttribute('src');
        assert.match(source, new RegExp('^' + PREFIX + '/widget/game-assets/[a-f0-9]{64}\\.mp4$'));
        assert.equal(await rail.locator('#bg').isVisible(), false);
        for (const selector of ['.name', '.score', '.slots', '.split-scores', '.power', '.winner', '.timer-label']) {
            assert.equal(await profiles.locator(selector).first().isVisible(), false, selector);
        }
        assert.equal(await profiles.locator('#leftAvatar').evaluate(el => getComputedStyle(el).borderTopColor), 'rgb(254, 44, 85)');
        assert.equal(await profiles.locator('#rightAvatar').evaluate(el => getComputedStyle(el).borderTopColor), 'rgb(37, 244, 238)');
        assert.equal(await profiles.locator('body').innerText(), '0:12');
        await profiles.waitForFunction(() => document.getElementById('timer').textContent !== '0:12');
        await profiles.screenshot({ path: path.join(artifacts, 'relay-profiles-background.png') });
        const video = await s.context.request.get(s.origin + source, { headers: { Range: 'bytes=0-99' } });
        assert.equal(video.status(), 206); assert.equal((await video.body()).length, 100);
        s.f.emit('barState', bar({ phase: 'paused', remainingMs: 9000, scores: { left: 7, right: 4 } }));
        await counts(rail, 7, 4);
        await profiles.waitForFunction(() => document.getElementById('timer').textContent === '0:09');
        await delay(1100); assert.equal(await profiles.locator('#timer').textContent(), '0:09');
        assert.equal(await profiles.locator('#bg').getAttribute('src'), source);
        assert.equal(await profiles.locator('#bg').evaluate(v => v.paused), false);
        for(const size of [{width:1280,height:720},{width:640,height:270},{width:390,height:220},{width:320,height:180}]){
            await profiles.setViewportSize(size);
            const [left,clock,right]=await Promise.all(['#leftAvatar','#timer','#rightAvatar'].map(selector=>profiles.locator(selector).boundingBox()));
            for(const box of [left,clock,right])assert.ok(box.x>=0&&box.y>=0&&box.x+box.width<=size.width&&box.y+box.height<=size.height,'relay profile layout fits '+JSON.stringify(size));
            assert.ok(left.x+left.width<=clock.x&&clock.x+clock.width<=right.x,'relay clock stays between portraits');
        }
        assert.equal(s.f.connections, 1); assert.deepEqual(s.received, []);
    } finally { await s.close(); }
});

test('split relay preserves decoded HD portrait when the same identity later receives a smaller image', {timeout:20000},async t=>{
    const s=await setup(t,{initialBattle:{leftUsername:'alice',rightUsername:'bob',leftPhotoUrl:'/api/image?user=alice&quality=hd',rightPhotoUrl:'/api/image?user=bob&quality=hd'},initialBar:bar()});
    try{
        const profiles=await s.page('profiles');
        await profiles.waitForFunction(()=>document.getElementById('leftAvatar').naturalWidth===1024&&document.getElementById('rightAvatar').naturalWidth===1024);
        const original=await profiles.locator('#leftAvatar').getAttribute('src');
        s.f.emit('battleState',{leftUsername:'alice',rightUsername:'bob',leftPhotoUrl:'/api/image?user=alice&quality=low',rightPhotoUrl:'/api/image?user=bob&quality=hd'});
        await delay(500);
        assert.equal(await profiles.locator('#leftAvatar').getAttribute('src'),original);
        assert.equal(await profiles.locator('#leftAvatar').evaluate(el=>el.naturalWidth),1024);
        assert.equal(s.f.connections,1);assert.deepEqual(s.received,[]);
    }finally{await s.close();}
});
