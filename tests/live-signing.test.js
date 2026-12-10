import test from 'node:test';
import assert from 'node:assert/strict';
import { createLiveSigning } from '../live-signing.js';

const credentials = { deviceId: 'device', activationToken: 'receipt' };
const config = { apiKey: 'test-key', accountId: '123', authorize: b => b.activationToken === 'receipt' && 'owner' };

test('active device shares one short lease across accounts and concurrent calls, isolated from another device', async () => {
    let time = 0, count = 0;
    const issue = createLiveSigning({ ...config, now: () => time, fetchImpl: async (url, init) => {
        assert.equal(url, 'https://api.eulerstream.com/accounts/123/jwt/create');
        assert.equal(init.headers['x-api-key'], config.apiKey);
        assert.equal(init.redirect, 'error');
        const body = JSON.parse(init.body);
        assert.equal(body.metadata.expireAfter, 300);
        assert.equal(body.websockets.enabled, false);
        assert.equal(body.cdn.enabled, false);
        assert.ok(!init.body.includes('receipt'));
        return Response.json({ token: 'test-lease-' + (++count) });
    } });
    const [first, second] = await Promise.all([issue(credentials), issue({ ...credentials, username: 'other' })]);
    assert.equal(first.token, second.token);
    assert.equal(first.expiresInSeconds, 300);
    await assert.rejects(issue({ ...credentials, activationToken: 'invalid' }), { status: 403 });
    assert.notEqual((await issue({ ...credentials, deviceId: 'another' })).token, first.token);
    time += 301000;
    assert.notEqual((await issue(credentials)).token, first.token);
    assert.equal(count, 3);
});

test('upstream Retry-After applies across devices and retries resume at the end of the window', async () => {
    let time = 0, count = 0;
    const issue = createLiveSigning({ ...config, now: () => time, fetchImpl: () => ++count === 1
        ? new Response(null, { status: 429, headers: { 'retry-after': '7200' } })
        : Response.json({ token: 'test-lease-2' }) });
    await assert.rejects(issue(credentials), { status: 429, retryAfter: 7200 });
    time += 1000;
    await assert.rejects(issue({ ...credentials, deviceId: 'different' }), { status: 429, retryAfter: 7199 });
    assert.equal(count, 1);
    time = 7200001;
    assert.equal((await issue(credentials)).token, 'test-lease-2');
});

test('missing service configuration and malformed credentials never initiate a provider request', async () => {
    const issue = createLiveSigning({ ...config, apiKey: '', fetchImpl: () => assert.fail('unexpected network call') });
    await assert.rejects(issue({}), { status: 403 });
    await assert.rejects(issue(credentials), { status: 503 });
});
