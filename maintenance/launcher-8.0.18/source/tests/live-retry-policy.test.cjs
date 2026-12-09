'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { signingWait } = require('../lib/live-retry-policy.cjs');
const server = Date.parse('2026-12-09T19:00:00Z');

test('explicit Retry-After is not extended by a different window or a Windows clock 20 hours behind', () => {
    assert.deepEqual(signingWait({ date: new Date(server).toUTCString(), 'retry-after': '30',
        'x-ratelimit-reset': String((server + 60000) / 1000) }, server - 20 * 3600000),
    { retryAfterMs: 30000, retrySource: 'retry-after' });
});
test('HTTP dates and absolute reset timestamps use the server clock', () => {
    const date = new Date(server).toUTCString();
    assert.deepEqual(signingWait({ date, 'retry-after': new Date(server + 45000).toUTCString() }, 0),
        { retryAfterMs: 45000, retrySource: 'retry-after' });
    assert.deepEqual(signingWait({ date, 'x-ratelimit-reset': (server + 45000) / 1000 }, 0),
        { retryAfterMs: 45000, retrySource: 'x-ratelimit-reset' });
});
test('Euler delta-seconds reset, numeric headers and Headers objects are accepted', () => {
    assert.deepEqual(signingWait({ 'RateLimit-Reset': '42' }, server), { retryAfterMs: 42000, retrySource: 'ratelimit-reset' });
    assert.deepEqual(signingWait(new Headers({ 'Retry-After': '31' }), server), { retryAfterMs: 31000, retrySource: 'retry-after' });
});
test('a real 20 hour provider wait is preserved; invalid or overflowing values cannot lock the app', () => {
    assert.equal(signingWait({ 'retry-after': '72000' }, server).retryAfterMs, 72000000);
    for (const value of ['garbage', '-1', '99999999999999', {}, []])
        assert.deepEqual(signingWait({ 'retry-after': value }, server), { retryAfterMs: 60000, retrySource: 'default' });
});
