import { createHash } from 'node:crypto';

const lifetimeSeconds = 300;
const fail = (status, error, retryAfter) => Object.assign(new Error(error), { status, retryAfter });

function waitSeconds(headers, now) {
    const value = headers.get('retry-after');
    const seconds = value && /^\d+$/.test(value) ? Number(value)
        : (Date.parse(value) - (Date.parse(headers.get('date')) || now)) / 1000;
    return Number.isFinite(seconds) ? Math.max(1, Math.ceil(seconds)) : 60;
}

export function createLiveSigning({ authorize, apiKey, accountId, fetchImpl = fetch, now = Date.now }) {
    const devices = new Map();
    let providerBlockedUntil = 0;
    async function mint() {
        const response = await fetchImpl(`https://api.eulerstream.com/accounts/${accountId}/jwt/create`, {
            method: 'POST', redirect: 'error', signal: AbortSignal.timeout(6500),
            headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey },
            body: JSON.stringify({
                metadata: { version: 'v2', expireAfter: lifetimeSeconds },
                api: { enabled: true, limits: { minute: 12, hour: 24, day: 24 } },
                websockets: { enabled: false }, cdn: { enabled: false }
            })
        });
        if (!response.ok) {
            await response.body?.cancel();
            if (response.status === 429) {
                const seconds = waitSeconds(response.headers, now());
                providerBlockedUntil = Math.max(providerBlockedUntil, now() + seconds * 1000);
                throw fail(429, 'live-signing-limited', seconds);
            }
            throw fail(502, 'live-signing-unavailable');
        }
        const value = await response.json();
        if (typeof value?.token !== 'string' || !/^[A-Za-z0-9._~-]{10,8192}$/.test(value.token))
            throw fail(502, 'live-signing-unavailable');
        return value.token;
    }

    return async function issue(body) {
        const owner = body && authorize(body);
        if (!owner) throw fail(403, 'license-denied');
        if (!apiKey || !/^\d+$/.test(accountId || '')) throw fail(503, 'live-signing-not-configured');
        const key = createHash('sha256').update(owner + '\0' + body.deviceId.trim()).digest('hex');
        const time = now();
        let entry = devices.get(key);
        if (entry?.token && entry.until > time + 5000)
            return { token: entry.token, expiresInSeconds: Math.floor((entry.until - time) / 1000) };
        if (providerBlockedUntil > time)
            throw fail(429, 'live-signing-limited', Math.ceil((providerBlockedUntil - time) / 1000));
        if (!entry?.pending) {
            if (devices.size >= 8192) {
                for (const [id, item] of devices)
                    if (!item.pending && item.until <= time) devices.delete(id);
                if (devices.size >= 8192 && !devices.has(key)) throw fail(503, 'live-signing-busy');
            }
            entry = { until: time + lifetimeSeconds * 1000 };
            devices.set(key, entry);
            entry.pending = mint().then(token => { entry.token = token; })
                .catch(error => { devices.delete(key); throw error; })
                .finally(() => { delete entry.pending; });
        }
        await entry.pending;
        return { token: entry.token, expiresInSeconds: Math.floor((entry.until - now()) / 1000) };
    };
}
