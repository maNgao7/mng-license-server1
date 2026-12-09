'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createLiveReport } = require('../lib/live-report.cjs');
test('support report excludes accounts, room IDs, URLs and credentials even in malformed diagnostic fields', () => {
    const report = createLiveReport();
    const diagnostic = { stage: 'PRIVATE', codes: ['ENOTFOUND', 'PRIVATE'], httpStatuses: [403, 'PRIVATE'],
        retryAfterMs: 'PRIVATE', retrySource: 'https://PRIVATE', handshakeStatus: { cookie: 'PRIVATE' },
        handshakeReason: 'Authorization: PRIVATE', username: 'PRIVATE', message: 'PRIVATE', cookie: 'PRIVATE' };
    for (let attempt = 0; attempt < 90; attempt++) report.record({
        status: 'error', reason: 'dns', attempt, username: 'PRIVATE', roomId: 'PRIVATE',
        message: 'Authorization: PRIVATE', nextRetryAt: 'https://PRIVATE', diagnostic,
        lastFailure: { reason: 'PRIVATE', username: 'PRIVATE', message: 'PRIVATE', diagnostic }
    });
    const text = report.text({ version: '7.0.37-dev', platform: 'win32', arch: 'x64' });
    assert.equal(text.includes('PRIVATE'), false);
    assert.equal(JSON.parse(text).entries.length, 40);
    assert.deepEqual(JSON.parse(text).entries[0].codes, ['ENOTFOUND']);
});
test('event traffic does not overwrite connection transitions in the support report', () => {
    const report = createLiveReport();
    report.record({ status: 'connecting', reason: 'connecting', attempt: 1 });
    for (let i = 0; i < 1000; i++) report.record({ status: 'connected', reason: 'connected', attempt: 1, lastEventAt: i });
    assert.equal(JSON.parse(report.text({})).entries.length, 2);
});

test('schema 1 preserves the exact 20-hour signing wait after HTTP 200 and a cached 1ms failure', () => {
    let now = Date.parse('2026-12-09T12:00:00.000Z');
    const report = createLiveReport({ now: () => now });
    report.record({ status: 'error', reason: 'connection', attempt: 1,
        diagnostic: { stage: 'websocket', httpStatuses: [200],
            handshakeStatus: 200, handshakeReason: 'illegal-app-id' } });
    now += 1000;
    const retryAfterMs = 20 * 60 * 60 * 1000;
    const nextRetryAt = now + retryAfterMs;
    const diagnostic = { stage: 'signing', httpStatuses: [429], retryAfterMs, retrySource: 'provider-quota' };
    const lastFailure = { reason: 'rate-limit', diagnostic };
    report.record({ status: 'error', reason: 'rate-limit', attempt: 2, nextRetryAt,
        diagnostic: { ...diagnostic, elapsedMs: 150 }, lastFailure });
    now += 1;
    report.record({ status: 'error', reason: 'rate-limit', attempt: 3, nextRetryAt,
        diagnostic: { ...diagnostic, elapsedMs: 1 }, lastFailure });

    const result = JSON.parse(report.text({ version: '8.0.17' }));
    assert.equal(result.schema, 1);
    assert.equal(result.entries.length, 3);
    const [websocket, signing, cached] = result.entries;
    assert.equal(websocket.handshakeStatus, 200);
    assert.equal(websocket.handshakeReason, 'illegal-app-id');
    assert.deepEqual(websocket.httpStatuses, [200]);
    for (const entry of [signing, cached]) {
        assert.equal(entry.nextRetryAt, nextRetryAt);
        assert.equal(entry.retryAfterMs, 72000000);
        assert.equal(entry.retrySource, 'provider-quota');
        assert.deepEqual(entry.lastFailure, { reason: 'rate-limit', stage: 'signing', codes: [],
            httpStatuses: [429], retryAfterMs: 72000000, retrySource: 'provider-quota' });
    }
    assert.equal(signing.nextRetryAt - Date.parse(signing.at), 72000000);
    assert.equal(cached.nextRetryAt - Date.parse(cached.at), 71999999);
    assert.equal(cached.elapsedMs, 1);
});

test('retry and handshake diagnostic fields accept only bounded numbers and allowlisted values in both locations', () => {
    const malformed = [undefined, null, true, NaN, Infinity, -Infinity, 1n, { token: 'PRIVATE' }, ['PRIVATE']];
    const cases = [
        { field: 'retryAfterMs', valid: [0, 1, 72000000, 2 ** 31 - 1],
            invalid: [-1, 0.5, 2 ** 31, Number.MAX_SAFE_INTEGER + 1, '72000000', ...malformed] },
        { field: 'retrySource', valid: ['retry-after', 'ratelimit-reset', 'x-ratelimit-reset', 'provider-quota', 'default'],
            invalid: ['', 'Retry-After', 'https://PRIVATE', 'default PRIVATE', 0, new String('default'), ...malformed] },
        { field: 'handshakeStatus', valid: [100, 200, 429, 599],
            invalid: [99, 600, 200.5, Number.MAX_SAFE_INTEGER + 1, '200', ...malformed] },
        { field: 'handshakeReason', valid: ['illegal-app-id', 'empty-device', 'missing-cookie', 'rejected', 'provider-unavailable'],
            invalid: ['', 'Rejected', 'Authorization: PRIVATE', 'rejected PRIVATE', 0, new String('rejected'), ...malformed] }
    ];
    for (const { field, valid, invalid } of cases) {
        for (const [values, accepted] of [[valid, true], [invalid, false]]) {
            for (const value of values) {
                const report = createLiveReport();
                const diagnostic = { [field]: value };
                report.record({ status: 'error', reason: 'connection', diagnostic,
                    lastFailure: { reason: 'connection', diagnostic } });
                const entry = JSON.parse(report.text({})).entries[0];
                for (const location of [entry, entry.lastFailure]) {
                    assert.equal(Object.hasOwn(location, field), accepted, field);
                    if (accepted) assert.equal(location[field], value, field);
                }
            }
        }
    }
});

test('nextRetryAt accepts only safe nonnegative epoch milliseconds within the Date range', () => {
    const valid = [0, 1, Date.parse('2026-12-09T12:00:00Z'), 8640000000000000];
    const invalid = [undefined, null, -1, 0.5, 8640000000000001, Number.MAX_SAFE_INTEGER,
        Number.MAX_SAFE_INTEGER + 1, NaN, Infinity, -Infinity, '0', true, 1n, { token: 'PRIVATE' }, []];
    for (const [values, accepted] of [[valid, true], [invalid, false]]) {
        for (const nextRetryAt of values) {
            const report = createLiveReport();
            report.record({ status: 'waiting', reason: 'rate-limit', nextRetryAt });
            const entry = JSON.parse(report.text({})).entries[0];
            assert.equal(Object.hasOwn(entry, 'nextRetryAt'), accepted);
            if (accepted) assert.equal(entry.nextRetryAt, nextRetryAt);
        }
    }
    const report = createLiveReport();
    report.record({ status: 'waiting', reason: 'rate-limit' });
    const entry = JSON.parse(report.text({})).entries[0];
    assert.equal(Object.hasOwn(entry, 'nextRetryAt'), false);
    for (const field of ['retryAfterMs', 'retrySource', 'handshakeStatus', 'handshakeReason']) {
        assert.equal(Object.hasOwn(entry, field), false);
    }
});
