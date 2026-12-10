'use strict';

const MAX_WAIT = 2 ** 31 - 1;
function header(headers, name) {
    const value = typeof headers?.get === 'function' ? headers.get(name)
        : headers?.[name] ?? headers?.[Object.keys(headers || {}).find(key => key.toLowerCase() === name)];
    return typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';
}
function signingWait(headers, now = Date.now()) {
    const serverDate = Date.parse(header(headers, 'date'));
    const reference = Number.isFinite(serverDate) ? serverDate : now;
    const retry = header(headers, 'retry-after');
    const candidates = [
        ['retry-after', /^\d+(?:\.\d+)?$/.test(retry) ? Number(retry) * 1000 : Date.parse(retry) - reference],
        ['ratelimit-reset', /^\d+(?:\.\d+)?$/.test(header(headers, 'ratelimit-reset'))
            ? Number(header(headers, 'ratelimit-reset')) * 1000 : NaN],
        ['x-ratelimit-reset', /^\d+(?:\.\d+)?$/.test(header(headers, 'x-ratelimit-reset'))
            ? Number(header(headers, 'x-ratelimit-reset')) * 1000 - reference : NaN]
    ];
    // Retry-After is the explicit retry instruction. A window-reset timestamp
    // must not extend it, especially when the customer's Windows clock differs.
    for (const [retrySource, value] of candidates) {
        if (Number.isFinite(value) && value >= 0 && value <= MAX_WAIT)
            return { retryAfterMs: Math.max(1000, Math.ceil(value)), retrySource };
    }
    return { retryAfterMs: 60000, retrySource: 'default' };
}
module.exports = { signingWait };
