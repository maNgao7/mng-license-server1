'use strict';

const { signingWait } = require('./live-retry-policy.cjs');

// Called from the Electron main process only, after the SDK has found a room.
// The license server coalesces leases. Each attempt has its own cancellation.
async function requestSigningToken({ server, credentials, username, signal, fetchImpl = fetch }) {
    const endpoint = new URL('/api/live/signing-token', server);
    if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password)
        throw new Error('LIVE license server requires HTTPS');
    const { licenseCode, deviceId, activationToken } = credentials;
    const failure = statusCode => Object.assign(new Error('LIVE signing authorization unavailable'), {
        stage: 'signing', statusCode
    });
    if (!licenseCode || !deviceId || !activationToken) throw failure(403);
    const response = await fetchImpl(endpoint, {
        method: 'POST', redirect: 'error', signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ licenseCode, deviceId, activationToken, username })
    });
    if (!response.ok) {
        await response.body?.cancel();
        const error = failure(response.status);
        if (response.status === 429) Object.assign(error, signingWait(response.headers));
        throw error;
    }
    const lease = await response.json();
    if (typeof lease?.token !== 'string' || !/^[A-Za-z0-9._~-]{10,8192}$/.test(lease.token)
        || !Number.isFinite(lease.expiresInSeconds) || lease.expiresInSeconds <= 0) throw failure(502);
    return { token: lease.token, expiresAt: Date.now() + lease.expiresInSeconds * 1000 };
}

module.exports = { requestSigningToken };
