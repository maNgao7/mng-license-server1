'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { requestSigningToken } = require('../lib/licensed-signing.cjs');
const { createTikTokConnection } = require('../lib/tiktok-connection.cjs');

const credentials = { licenseCode: 'test-license', deviceId: 'test-device', activationToken: 'test-receipt' };
const token = 'test-lease-only';

test('clean install sends its receipt only to the license server and its lease only to the provider', async t => {
    const sdk = await import('tiktok-live-connector');
    const { default: ApiClient } = await import('tiktok-live-api-sdk');
    let mints = 0;
    const connection = createTikTokConnection({ sdk, ApiClient, username: 'demo', getSigningToken: (username, signal) =>
        requestSigningToken({ username, signal, credentials, server: 'https://license.test', fetchImpl: (url, options) => {
            ++mints;
            assert.equal(url.href, 'https://license.test/api/live/signing-token');
            assert.equal(options.redirect, 'error');
            assert.deepEqual(JSON.parse(options.body), { ...credentials, username: 'demo' });
            return Response.json({ token, expiresInSeconds: 300 });
        } }) });
    t.after(() => connection.disconnect());
    const api = connection.webClient.apiClient;
    const urls = [];
    const options = { adapter: async config => {
        assert.equal(config.headers.get('x-jwt-key'), token);
        assert.equal(config.headers.has('x-api-key'), false);
        assert.equal(config.baseURL || new URL(config.url).origin, 'https://api.eulerstream.com');
        assert.equal(config.maxRedirects, 0);
        urls.push(config.url);
        return { data: {}, status: 200, headers: {}, config };
    } };
    assert.equal(mints, 0);
    await api.anchors.retrieveRoomId('demo', options);
    await api.rooms.fetchWebcastURL('123456', ...Array(11), options);
    assert.equal(mints, 1);
    assert.equal(urls.length, 2);
    assert.ok(urls.every(url => !url.includes(token) && !url.includes('test-receipt')));
    assert.equal(connection.webClient.clientHeaders['x-jwt-key'], undefined);
    assert.equal(sdk.SignConfig.baseOptions.headers['x-jwt-key'], undefined);
});

test('broker 429 survives a fresh account attempt without sending a signing request', async t => {
    const installed = await import('tiktok-live-connector');
    const sdk = { ...installed };
    const { default: ApiClient } = await import('tiktok-live-api-sdk');
    let calls = 0;
    const create = username => createTikTokConnection({ sdk, ApiClient, username, getSigningToken: (name, signal) =>
        requestSigningToken({ username: name, signal, credentials, server: 'https://license.test',
            fetchImpl: () => { ++calls; return new Response(null, { status: 429, headers: { 'Retry-After': '7200' } }); } }) });
    const connection = create('first');
    t.after(() => connection.disconnect());
    await assert.rejects(connection.webClient.apiClient.rooms.fetchWebcastURL('123456'), { statusCode: 429 });
    assert.throws(() => create('second'), err => err.statusCode === 429 && err.retryAfterMs > 7190000);
    assert.equal(calls, 1);
});

test('unsupported or denied broker never downgrades to an anonymous signing attempt', async () => {
    for (const status of [401, 403, 404, 503]) {
        await assert.rejects(requestSigningToken({ username: 'demo', signal: new AbortController().signal,
            credentials, server: 'https://license.test', fetchImpl: () => new Response(null, { status }) }),
            { statusCode: status, stage: 'signing' });
    }
});
