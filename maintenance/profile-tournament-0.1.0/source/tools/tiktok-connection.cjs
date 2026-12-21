'use strict';

const http = require('node:http');
const https = require('node:https');
const { isIP } = require('node:net');
const { createHash } = require('node:crypto');
const { signingWait } = require('./live-retry-policy.cjs');

const signingCooldowns = new WeakMap();

function signingRateLimit(retryAfterMs, retrySource = 'default') {
    return Object.assign(new Error('Signing service returned HTTP 429'), {
        stage: 'signing', statusCode: 429, retryAfterMs, retrySource
    });
}

function handshakeReason(message) {
    const text = String(message || '').toLowerCase();
    if (text.includes('illegal app_id')) return 'illegal-app-id';
    if (text.includes('empty device')) return 'empty-device';
    if (text.includes('cookie')) return 'missing-cookie';
    return 'rejected';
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
function createTikTokConnection({ sdk, ApiClient, username, signApiKey = '', getSigningToken }) {
    // Share one anonymous budget across accounts, while keeping a different
    // provider or an explicitly configured credential independent.
    let budgets = signingCooldowns.get(sdk);
    if (!budgets) signingCooldowns.set(sdk, budgets = new Map());
    const budgetKey = getSigningToken ? 'licensed-webcast' : createHash('sha256').update(String(sdk.SignConfig.basePath || '') + '\0'
        + String(signApiKey || sdk.SignConfig.apiKey || '')).digest('hex');
    const blockedUntil = () => budgets.get(budgetKey)?.until || 0;
    const checkCooldown = () => {
        const remaining = blockedUntil() - Date.now();
        if (remaining > 0) throw signingRateLimit(remaining, budgets.get(budgetKey).source);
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
            ...(getSigningToken ? { basePath: 'https://api.eulerstream.com', apiKey: undefined }
                : { apiKey: signApiKey || signConfig.apiKey }),
            baseOptions: { ...signConfig.baseOptions, timeout: 12000,
                headers: getSigningToken ? { 'User-Agent': signConfig.baseOptions?.headers?.['User-Agent'] }
                    : { ...signConfig.baseOptions?.headers },
                signal: abort.signal, httpAgent, httpsAgent }
        });
        let limit;
        let lease;
        // The SDK takes Axios options at these positions. Its direct TikTok
        // requests keep their original transport and never receive the JWT.
        const routes = [[eulerApiInstance.rooms, 'fetchWebcastURL', 12]];
        if (getSigningToken) routes.push([eulerApiInstance.anchors, 'retrieveRoomId', 1]);
        for (const [api, method, optionsIndex] of routes) {
            if (typeof api?.[method] !== 'function') continue;
            const request = api[method].bind(api);
            api[method] = async (...args) => {
                try {
                    checkCooldown();
                    if (getSigningToken) {
                        try {
                            if (!lease || lease.expiresAt < Date.now() + 5000)
                                lease = await getSigningToken(username, abort.signal);
                        }
                        catch (error) {
                            limit = error;
                            throw error;
                        }
                        abort.signal.throwIfAborted();
                        checkCooldown();
                        const options = args[optionsIndex] || {};
                        args[optionsIndex] = { ...options, maxRedirects: 0, headers: { ...options.headers, 'x-jwt-key': lease.token } };
                    }
                    const response = await request(...args);
                    if (response?.status !== 429) return response;
                    throw Object.assign(new Error('Signing rate limited'), { response });
                } catch (error) {
                    if (error.response?.status === 429 || (error.statusCode === 429 && error.retryAfterMs > 0)) {
                        const wait = error.response?.status === 429 ? signingWait(error.response.headers) : error;
                        const next = { until: Date.now() + wait.retryAfterMs, source: wait.retrySource };
                        // A second in-flight 429 cannot shorten a restriction
                        // already established by another request in this budget.
                        if (next.until > blockedUntil()) budgets.set(budgetKey, next);
                        limit = signingRateLimit(blockedUntil() - Date.now(), budgets.get(budgetKey).source);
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
        // Backport the upstream v2.5.0 anonymous WebSocket correction without
        // changing the shared SDK or installing its Node >=22 HTTP dependency.
        // https://github.com/zerodytrash/TikTok-Live-Connector/releases/tag/v2.5.0
        const provider = connection._wsClientProvider;
        if (typeof provider === 'function') connection._wsClientProvider = function (params) {
            const headers = { ...params.wsHeaders };
            if (!connection.options.authenticateWs) {
                const config = connection.webClient?.cookieJar?.webConfig;
                const excluded = new Set([...(config?.SESSION_COOKIE_NAMES || ['sessionid', 'sessionid_ss']),
                    config?.TARGET_IDC_COOKIE_NAME || 'tt-target-idc'].map(name => name.toLowerCase()));
                for (const key of Object.keys(headers)) if (key.toLowerCase() === 'cookie')
                    headers[key] = String(headers[key] || '').split(';').map(part => part.trim())
                        .filter(part => part && !excluded.has(part.split('=', 1)[0].trim().toLowerCase())).join('; ');
            }
            const socket = provider.call(this, { ...params, wsHeaders: headers });
            const unexpected = (_request, response) => {
                const error = Object.assign(new Error('WebSocket handshake rejected'), {
                    stage: 'websocket', code: 'ERR_LIVE_WS_REJECTED', statusCode: response.statusCode,
                    handshakeStatus: Number(response.headers?.['handshake-status']) || response.statusCode,
                    handshakeReason: handshakeReason(response.headers?.['handshake-msg'])
                });
                // Adding unexpected-response suppresses ws's default error.
                // Explicitly reject the SDK's pending connection and close it.
                socket.emit('error', error);
                response.resume?.();
                socket.on('error', () => {});
                socket.terminate();
            };
            socket.once('unexpected-response', unexpected);
            socket.once('open', () => socket.removeListener('unexpected-response', unexpected));
            return socket;
        };
        connection.verifyLiveRoom = async roomId => {
            const read = sdk.RouteConfig?.fetchRoomInfoFromApiLive;
            if (typeof read !== 'function') return null;
            const info = await read({webClient:connection.webClient,uniqueId:username});
            const data = info?.data;
            if (String(data?.user?.roomId || '') !== String(roomId)) return null;
            return {data:{id_str:String(data.user.roomId),status:data.liveRoom?.status}};
        };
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
