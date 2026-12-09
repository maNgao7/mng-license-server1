'use strict';

const { LIVE_FAILURE_CODES } = require('./live-failure.cjs');
const KNOWN_CODES = new Set(LIVE_FAILURE_CODES);
const CONTROLS = new Set(['account-selected', 'account-added', 'account-deleted', 'user-disconnect',
    'source-change', 'app-close', 'empty-account']);

const STATES = new Set(['disconnected', 'connecting', 'connected', 'waiting', 'error']);
const REASONS = new Set(['idle', 'stopped', 'closed', 'replaced', 'connecting', 'connected', 'offline', 'stream-ended',
    'disconnected', 'timeout', 'sdk-load', 'invalid-connection', 'invalid-room', 'invalid-username',
    'auth', 'rate-limit', 'network', 'dns', 'tls', 'room-discovery', 'connection']);
const STAGES = new Set(['room-discovery', 'room-info', 'signing', 'websocket', 'connection']);
const RETRY_SOURCES = new Set(['retry-after', 'ratelimit-reset', 'x-ratelimit-reset', 'provider-quota', 'default']);
const HANDSHAKE_REASONS = new Set(['illegal-app-id', 'empty-device', 'missing-cookie', 'rejected', 'provider-unavailable']);
const boundedInteger = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max;
function createLiveReport({ now = Date.now } = {}) {
    const entries = [];
    let previous = '';
    const append = row => {
        entries.push({ at: new Date(now()).toISOString(), ...row });
        if (entries.length > 40) entries.shift();
    };
    const diagnostic = value => {
        const result = {
            stage: STAGES.has(value?.stage) ? value.stage : 'connection',
            codes: Array.isArray(value?.codes) ? [...new Set(value.codes.filter(code => KNOWN_CODES.has(code)))].slice(0, 8) : [],
            httpStatuses: Array.isArray(value?.httpStatuses) ? [...new Set(value.httpStatuses.filter(code =>
                Number.isInteger(code) && code >= 100 && code <= 599))].slice(0, 8) : []
        };
        if (boundedInteger(value?.retryAfterMs, 0, 2 ** 31 - 1)) result.retryAfterMs = value.retryAfterMs;
        if (RETRY_SOURCES.has(value?.retrySource)) result.retrySource = value.retrySource;
        if (boundedInteger(value?.handshakeStatus, 100, 599)) result.handshakeStatus = value.handshakeStatus;
        if (HANDSHAKE_REASONS.has(value?.handshakeReason)) result.handshakeReason = value.handshakeReason;
        return result;
    };
    const elapsed = value => typeof value === 'number' && Number.isFinite(value) && value >= 0
        ? Math.min(86400000, Math.floor(value)) : undefined;
    return {
        // Explicit caller action, never an inferred explanation for a disconnect.
        recordControl(control) {
            if (!CONTROLS.has(control)) return;
            append({ status: 'control', control });
            previous = '';
        },
        record(status) {
            const row = { status: STATES.has(status.status) ? status.status : 'error',
                reason: REASONS.has(status.reason) ? status.reason : 'connection',
                attempt: Math.max(0, Math.min(100000, Math.floor(Number(status.attempt) || 0))) };
            if (boundedInteger(status.nextRetryAt, 0, 8640000000000000)) row.nextRetryAt = status.nextRetryAt;
            if (status.diagnostic) {
                Object.assign(row, diagnostic(status.diagnostic));
                if (elapsed(status.diagnostic.elapsedMs) !== undefined) row.elapsedMs = elapsed(status.diagnostic.elapsedMs);
                if (['stopped', 'closed', 'replaced'].includes(status.diagnostic.canceled)) row.canceled = status.diagnostic.canceled;
            }
            if (status.lastFailure) {
                row.lastFailure = { reason: REASONS.has(status.lastFailure.reason) ? status.lastFailure.reason : 'connection',
                    ...diagnostic(status.lastFailure.diagnostic) };
            }
            const signature = JSON.stringify(row);
            if (signature === previous) return;
            previous = signature;
            append(row);
        },
        text(meta) {
            const environment = {};
            for (const key of ['version','node','electron','platform','arch']) {
                const value = String(meta[key] || '');
                environment[key] = /^[a-zA-Z0-9.+_-]{1,40}$/.test(value) ? value : 'unknown';
            }
            return JSON.stringify({ schema: 1, ...environment, entries }, null, 2);
        }
    };
}
module.exports = { createLiveReport };
