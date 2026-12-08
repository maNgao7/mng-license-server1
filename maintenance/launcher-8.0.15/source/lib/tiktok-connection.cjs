'use strict';

const http = require('node:http');
const https = require('node:https');
const { isIP } = require('node:net');

const signingCooldowns = new WeakMap();

function signingRateLimit(retryAfterMs) {
    return Object.assign(new Error('Signing service returned HTTP 429'), {
        stage: 'signing', statusCode: 429, retryAfterMs
    });
}

function signingWait(headers) {
    const now = Date.now();
    const retry = String(headers?.['retry-after'] ?? '').trim();
    const retryMs = /^\d+$/.test(retry) ? Number(retry) * 1000 : Date.parse(retry) - now;
    const reset = Number(headers?.['x-ratelimit-reset']) * 1000 - now;
    return Math.max(60000, Number.isSafeInteger(retryMs) ? retryMs : 0,
        Number.isSafeInteger(reset) ? reset : 0);
}

function secureBaseUrl(host) {
    const url = new URL(String(host).includes('://') ? host : `https://${host}`);
    const loopback = ['localhost', '[::1]', '::1'].includes(url.hostname) ||
        (isIP(url.hostname) === 4 && url.hostname.startsWith('127.'));
    if (url.username || url.password) throw new TypeError('Invalid connection host');
    if (!loopback) url.protocol = 'https:';
    return url.origin;
}

// One transport lifetime per attempt. Do not modify global DNS, SDK routes,
// certificate checks or the cached signing client used by other consumers.
function createTikTokConnection({ sdk, ApiClient, username, signApiKey = '' }) {
    // All accounts in this process share the provider's connection budget.
    const blockedUntil = () => signingCooldowns.get(sdk) || 0;
    const checkCooldown = () => {
        const remaining = blockedUntil() - Date.now();
        if (remaining > 0) throw signingRateLimit(remaining);
    };
    checkCooldown();
    const abort = new AbortController();
    const agentOptions = { keepAlive: true, autoSelectFamily: true, autoSelectFamilyAttemptTimeout: 250 };
    const httpAgent = new http.Agent(agentOptions);
    const httpsAgent = new https.Agent(agentOptions);
    let disposed = false;
    const dispose = () => {
        if (disposed) return;
        disposed = true;
        abort.abort();
        httpAgent.destroy();
        httpsAgent.destroy();
    };
    try {
        const { cachedInstance, ...signConfig } = sdk.SignConfig;
        const eulerApiInstance = new ApiClient({
            ...signConfig,
            apiKey: signApiKey || signConfig.apiKey,
            baseOptions: { ...signConfig.baseOptions, timeout: 12000,
                signal: abort.signal, httpAgent, httpsAgent }
        });
        const rooms = eulerApiInstance.rooms;
        let limit;
        if (typeof rooms?.fetchWebcastURL === 'function') {
            const fetchWebcastURL = rooms.fetchWebcastURL.bind(rooms);
            rooms.fetchWebcastURL = async (...args) => {
                try {
                    checkCooldown();
                    const response = await fetchWebcastURL(...args);
                    if (response?.status !== 429) return response;
                    throw Object.assign(new Error('Signing rate limited'), { response });
                } catch (error) {
                    if (error.response?.status === 429) {
                        const wait = signingWait(error.response.headers);
                        signingCooldowns.set(sdk, Math.max(blockedUntil(), Date.now() + wait));
                        limit = signingRateLimit(blockedUntil() - Date.now());
                    } else if (error.stage === 'signing' && error.statusCode === 429) {
                        limit = error;
                    }
                    throw limit || error;
                }
            };
        }
        const connection = new sdk.TikTokLiveConnection(username, {
            processInitialData: true, enableExtendedGiftInfo: false,
            eulerApiInstance,
            // The session owns retries. HTTP's nested retries otherwise consume
            // the entire connection deadline before the next room source runs.
            webClientOptions: { signal: abort.signal, retry: { limit: 0 },
                agent: { http: httpAgent, https: httpsAgent } },
            wsClientOptions: { agent: httpsAgent, handshakeTimeout: 15000 }
        });
        // SDK 2.4.4 reverses its loopback test: public hosts start as HTTP.
        // Correct only this instance; HTTPS no longer depends on a redirect.
        if (connection.webClient) connection.webClient.getBaseUrl = secureBaseUrl;
        let stage = 'room-discovery';
        Object.defineProperty(connection, 'liveStage', { get: () => stage });
        for (const [method, before, after] of [
            ['fetchRoomId', 'room-discovery', 'room-info'],
            ['fetchRoomInfo', 'room-info', 'signing'],
            ['setupWebsocket', 'websocket', 'websocket']
        ]) {
            const original = connection[method];
            if (typeof original !== 'function') continue;
            connection[method] = async function (...args) {
                abort.signal.throwIfAborted();
                stage = before;
                const result = await original.apply(this, args);
                abort.signal.throwIfAborted();
                stage = after;
                return result;
            };
        }
        const handleError = connection.handleError?.bind(connection);
        if (handleError) connection.handleError = (error, info) => handleError(limit || error, info);
        const connect = connection.connect?.bind(connection);
        if (connect) {
            connection.connect = async (...args) => {
                limit = undefined;
                try { return await connect(...args); }
                catch (error) {
                    // SDK 2.4.4 flattens signing exceptions, discarding retry headers.
                    throw limit || error;
                }
            };
        }
        const disconnect = connection.disconnect.bind(connection);
        connection.disconnect = () => {
            let result;
            try { result = disconnect(); }
            finally { dispose(); }
            return result;
        };
        return connection;
    } catch (error) {
        dispose();
        throw error;
    }
}

module.exports = { createTikTokConnection };
