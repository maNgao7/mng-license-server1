'use strict';

const { readProfile } = require('./pk-profiles.cjs');
const CONNECT_TIMEOUT_MS = 25000;
const HEALTH_INTERVAL_MS = 10000;
const ROOM_CHECK_TIMEOUT_MS = 5000;
const ROOM_VERIFY_INTERVAL_MS = 60000;
const MAX_INITIAL_PK_PACKETS = 128;
const ignoreError = () => {};

function retryTime(delay) {
    const seconds = Math.ceil(delay / 1000);
    if (seconds < 60) return seconds + ' saniye';
    const minutes = Math.ceil(seconds / 60);
    const hours = Math.floor(minutes / 60);
    const remaining = minutes % 60;
    if (!hours) return minutes + ' dakika';
    return hours + ' saat' + (remaining ? ' ' + remaining + ' dakika' : '');
}

const { classifyLiveFailure } = require('./live-failure.cjs');

function formatLiveRetryStatus(status, at = Date.now()) {
    if (status?.reason !== 'rate-limit' || !Number.isSafeInteger(status.nextRetryAt)) return status;
    const prefix = status.diagnostic?.stage === 'signing'
        ? 'Yayın bağlantı sağlayıcısı istekleri geçici olarak sınırladı.'
        : 'TikTok bağlantı isteklerini sınırladı.';
    const wait = status.nextRetryAt - at;
    const detail = wait > 0 ? retryTime(wait) + ' sonra yeniden denenecek.' : 'Yeniden bağlantı deneniyor.';
    return { ...status, message: prefix + ' ' + detail };
}

function validRoomId(value) {
    if (typeof value === 'number' && !Number.isSafeInteger(value)) return '';
    if (!['string', 'number', 'bigint'].includes(typeof value)) return '';
    const roomId = String(value).trim();
    return /^[0-9]+$/.test(roomId) && /[1-9]/.test(roomId) ? roomId : '';
}

/**
 * start(username) immediately reports connecting and returns a Promise of the
 * first attempt's snapshot (also settled on timeout, stop or replacement).
 * stop(), status(), close() return snapshots; close permanently disables start.
 * Snapshots: { status, reason, username, roomId, attempt, lastConnectedAt,
 * lastEventAt, nextRetryAt, message }. Times are epoch milliseconds or null.
 * States: disconnected, connecting, connected, waiting (offline), error (retry).
 * attempt is 1-based within each start; history survives retries, not a new start.
 * onEvent(type, payload) receives chat/gift/like/follow/share/member/subscribe/
 * viewer/pk with the original SDK object. PK includes native battle-item-card
 * packets; card semantics remain in the PK adapter. Profile mapping stays upstream.
 * Inject clock: { now() } (or a function), timers: { setTimeout, clearTimeout },
 * random: () => [0, 1]. No SDK import, credentials or network access lives here.
 */
function createLiveSession({ createConnection, events = {}, onStatus, onEvent, onGiftProgress,
    clock = Date, timers = globalThis, random = Math.random, connectTimeoutMs = CONNECT_TIMEOUT_MS, offlineRetryMs } = {}) {
    if (typeof createConnection !== 'function') throw new TypeError('createConnection must be a function');
    const now = typeof clock === 'function' && clock !== Date ? clock : () => clock.now();
    const schedule = timers.setTimeout.bind(timers);
    const unschedule = timers.clearTimeout.bind(timers);
    let generation = 0;
    let current = null;
    let retryTimer = null;
    let failures = 0;
    let handshakeFailures = 0;
    let closed = false;
    let state = {
        status: 'disconnected', reason: 'idle', username: '', roomId: '', attempt: 0,
        lastConnectedAt: null, lastEventAt: null, nextRetryAt: null,
        message: 'Yay\u0131nc\u0131 hesab\u0131 bekleniyor.'
    };

    const status = () => ({ ...state,
        ...(state.diagnostic ? { diagnostic: structuredClone(state.diagnostic) } : {}),
        ...(state.lastFailure ? { lastFailure: structuredClone(state.lastFailure) } : {}) });
    const isCurrent = token => !closed && current === token && token.generation === generation;

    function notify(callback, ...args) {
        try { Promise.resolve(callback?.(...args)).catch(ignoreError); } catch {}
    }

    function publish(patch) {
        state = { ...state, ...patch };
        const snapshot = status();
        notify(onStatus, structuredClone(snapshot));
        return snapshot;
    }

    function clearAttemptTimers(token) {
        if (token.timeout !== null) unschedule(token.timeout);
        if (token.health !== null) unschedule(token.health);
        token.timeout = token.health = null;
    }

    function retire(connection, listeners = []) {
        if (!connection) return;
        // Keep only a closure-free error sink for errors emitted after retirement.
        try {
            if (!connection.listeners('error').includes(ignoreError)) connection.on('error', ignoreError);
        } catch {}
        for (const [event, listener] of listeners) {
            try { connection.removeListener(event, listener); } catch {}
        }
        try { Promise.resolve(connection.disconnect()).catch(ignoreError); } catch {}
        // SDK disconnect cannot cancel an in-flight connect. Kill its current
        // transport too, and retire again when a late connect finally settles.
        try { connection.wsClient?.terminate(); } catch {}
    }

    function finish(token, snapshot) {
        token.resolve(snapshot);
    }

    function retry(token, reason, diagnostic) {
        if (!isCurrent(token)) return;
        current = null;
        clearAttemptTimers(token);
        const offline = reason === 'offline' || reason === 'stream-ended';
        if (offline) failures = 0;
        const base = offline ? 10000 : Math.max(['rate-limit', 'auth', 'tls'].includes(reason) ? 30000 : 0, Math.min(60000, 2000 * 2 ** Math.min(failures++, 5)));
        const sample = Number(random());
        const jitter = Number.isFinite(sample) ? Math.max(0, Math.min(1, sample)) : 0.5;
        const limitWait = reason === 'rate-limit' && Number.isSafeInteger(diagnostic?.retryAfterMs)
            ? Math.min(2 ** 31 - 1, diagnostic.retryAfterMs) : 0;
        const rejectedHandshake = diagnostic?.stage === 'websocket' &&
            (diagnostic?.codes?.includes('ERR_LIVE_WS_REJECTED') || diagnostic?.httpStatuses?.includes(200));
        handshakeFailures = rejectedHandshake ? handshakeFailures + 1 : 0;
        // Re-signing the same rejected transport indefinitely spends the daily
        // provider allowance. Give transient failures two fast recoveries, then
        // pause signing while retaining automatic recovery and account selection.
        const rejectionWait = handshakeFailures >= 3 ? 300000 : 0;
        const delay = rejectionWait || (offline && offlineRetryMs ? offlineRetryMs
            : Math.max(limitWait, Math.min(60000, Math.round(base * (0.8 + 0.4 * jitter)))));
        const messages = {
            offline: `@${token.username} \u015fu anda canl\u0131 yay\u0131nda de\u011fil.`,
            'stream-ended': 'Canl\u0131 yay\u0131n sona erdi. Yeni yay\u0131n bekleniyor.',
            disconnected: 'Yay\u0131n ba\u011flant\u0131s\u0131 kesildi.',
            timeout: 'TikTok ba\u011flant\u0131s\u0131 zaman a\u015f\u0131m\u0131na u\u011frad\u0131.',
            'sdk-load': 'TikTok ba\u011flant\u0131 mod\u00fcl\u00fc y\u00fcklenemedi.',
            'invalid-connection': 'TikTok ba\u011flant\u0131 mod\u00fcl\u00fc ge\u00e7erli bir ba\u011flant\u0131 olu\u015fturamad\u0131.',
            'invalid-room': 'TikTok ba\u011flant\u0131s\u0131 ge\u00e7erli bir yay\u0131n odas\u0131 do\u011frulamad\u0131.',
            'unverified-live': 'TikTok yayın durumu doğrulanamadı; bağlantı açık sayılmıyor.',
            auth: 'TikTok ba\u011flant\u0131 yetkilendirmesi ba\u015far\u0131s\u0131z. Ba\u011flant\u0131 ayarlar\u0131n\u0131 kontrol edin.',
            'rate-limit': diagnostic?.stage === 'signing' ? 'Yayın bağlantı sağlayıcısı istekleri geçici olarak sınırladı.' : 'TikTok bağlantı isteklerini sınırladı.',
            network: 'TikTok a\u011f ba\u011flant\u0131s\u0131 kurulamad\u0131.',
            dns: 'TikTok adresi çözümlenemedi. İnternet ve DNS bağlantısını kontrol edin.',
            tls: 'Güvenli bağlantı doğrulanamadı. Windows tarih/saatini ve ağ sertifikalarını kontrol edin.',
            'room-discovery': 'TikTok yayın odası bulunamadı. Hesabı ve yayının açık olduğunu kontrol edin.',
            connection: rejectedHandshake ? 'Yayın bağlantısı sunucu tarafından reddedildi.' : 'TikTok yay\u0131n\u0131na ba\u011flan\u0131lamad\u0131.'
        };
        retryTimer = schedule(() => {
            retryTimer = null;
            if (!closed && token.generation === generation) begin(token.username, generation);
        }, delay);
        const failureDiagnostic = { ...(diagnostic || { stage: token.connection?.liveStage || 'connection', codes: [], httpStatuses: [] }),
            elapsedMs: Math.max(0, now() - token.startedAt) };
        const snapshot = publish({
            status: offline ? 'waiting' : 'error', reason, roomId: '', nextRetryAt: now() + delay,
            diagnostic: failureDiagnostic, lastFailure: { reason, diagnostic: failureDiagnostic },
            message: `${messages[reason]} ${retryTime(delay)} sonra yeniden denenecek.`
        });
        finish(token, snapshot);
        retire(token.connection, token.listeners);
    }

    async function verifyRoom(token, roomId, result) {
        const connection = token.connection;
        const cached = result?.roomInfo || connection.roomInfo;
        const cachedStatus = cached?.data?.status ?? cached?.status;
        // SDK transports must verify the room, not merely an open WebSocket.
        // Shared clients have no SDK query: their sole publisher verifies it.
        if (typeof connection.fetchRoomInfo !== 'function') {
            if (cachedStatus === 4 || cachedStatus === '4') return 'offline';
            return cachedStatus === undefined || cachedStatus === 2 || cachedStatus === '2' ? '' : 'unverified-live';
        }
        // Cached roomInfo may describe an ended room. Verify the connected
        // room afresh, and check its identity before classifying its status.
        let info = await connection.fetchRoomInfo(roomId);
        if (info?.data?.status === undefined && info?.status === undefined
            && typeof connection.verifyLiveRoom === 'function') {
            info = await connection.verifyLiveRoom(roomId);
        }
        const infoRoom = info?.data?.id_str ?? info?.data?.id ?? info?.id_str ?? info?.id;
        if (infoRoom !== undefined && validRoomId(infoRoom) !== roomId) return 'invalid-room';
        const value = info?.data?.status ?? info?.status;
        if (value === 4 || value === '4') return 'offline';
        if (value !== 2 && value !== '2') return 'unverified-live';
        return '';
    }

    function healthCheck(token) {
        if (!isCurrent(token)) return;
        token.health = schedule(async () => {
            token.health = null;
            if (!isCurrent(token)) return;
            const connection = token.connection;
            if (connection.isConnected === false) return retry(token, 'disconnected');
            if (now() < token.nextRoomCheckAt || token.roomChecks > 0) return healthCheck(token);
            token.nextRoomCheckAt = now() + ROOM_VERIFY_INTERVAL_MS;
            let settled = false;
            token.roomChecks = (token.roomChecks || 0) + 1;
            // A failed auxiliary HTTP check does not close a live WebSocket.
            // Keep checking the actual transport while a slow lookup finishes.
            token.timeout = schedule(() => {
                settled = true;
                token.timeout = null;
                if (isCurrent(token)) healthCheck(token);
            }, ROOM_CHECK_TIMEOUT_MS);
            try {
                const reason = await verifyRoom(token, state.roomId);
                if (!isCurrent(token) || settled) return;
                settled = true;
                clearAttemptTimers(token);
                if (reason === 'offline') return retry(token, 'stream-ended');
                if (reason === 'invalid-room') return retry(token, reason);
            } catch {
                if (!isCurrent(token) || settled) return;
                settled = true;
                clearAttemptTimers(token);
            } finally {
                token.roomChecks--;
            }
            if (connection.isConnected === false) return retry(token, 'disconnected');
            healthCheck(token);
        }, HEALTH_INTERVAL_MS);
    }

    function bind(token) {
        const connection = token.connection;
        connection.on('error', ignoreError);
        function on(event, handler) {
            if (!event) return;
            const listener = payload => {
                if (!isCurrent(token)) return;
                try { handler(payload); } catch { retry(token, 'connection'); }
            };
            token.listeners.push([event, listener]);
            connection.on(event, listener);
        }
        function forward(type, payload) {
            if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return;
            if (state.status !== 'connected') {
                if (type === 'pk' && state.status === 'connecting' && validRoomId(payload.common?.roomId)) {
                    if (token.initialPK.length === MAX_INITIAL_PK_PACKETS) token.initialPK.shift();
                    token.initialPK.push(payload);
                }
                return;
            }
            if (type === 'gift') {
                const giftType = payload.giftType ?? payload.gift?.type ?? payload.gift?.giftType ?? payload.giftDetails?.giftType ?? payload.extendedGiftInfo?.giftType ?? payload.extendedGiftInfo?.type;
                if (Number(giftType) === 1 && ![true, 1, '1', 'true'].includes(payload.repeatEnd)) {
                    if (isCurrent(token)) notify(onGiftProgress, payload);
                    return;
                }
            }
            publish({ lastEventAt: now() });
            if (isCurrent(token)) notify(onEvent, type, payload);
        }
        on(events.ERROR || 'error', error => {
            if (state.status === 'connected' && connection.isConnected === true) {
                if (['Websocket message decoding failed', 'Failed to process decoded data'].includes(error?.info)) return;
                if (token.roomChecks > 0 && error?.info === 'Failed to fetch room info.') return;
            }
            const failure = classifyLiveFailure(error);
            if (failure.diagnostic.stage === 'connection' && token.connection?.liveStage) failure.diagnostic.stage = token.connection.liveStage;
            retry(token, failure.reason, failure.diagnostic);
        });
        on(events.DISCONNECTED || 'disconnected', () => retry(token, 'disconnected'));
        on(events.STREAM_END || 'streamEnd', () => retry(token, 'stream-ended'));
        for (const [key, fallback, type] of [
            ['CHAT', 'chat', 'chat'], ['GIFT', 'gift', 'gift'], ['LIKE', 'like', 'like'],
            ['FOLLOW', 'follow', 'follow'], ['SHARE', 'share', 'share'],
            ['MEMBER', 'member', 'member'], ['ROOM_USER', 'roomUser', 'viewer'],
            ['LINK_MIC_BATTLE', 'linkMicBattle', 'pk'], ['LINK_MIC_ARMIES', 'linkMicArmies', 'pk'],
            ['LINK_MIC_BATTLE_ITEM_CARD', 'linkMicBattleItemCard', 'pk'],
            ['LINK_MIC_BATTLE_TASK', 'linkMicBattleTask', 'pk'],
            ['LINK_MIC_METHOD','linkMicMethod','pk'],['LINK_LAYER','linkLayer','pk'],['LINK_MIC_LAYOUT_STATE','linkMicLayoutState','pk']
        ]) on(events[key] || fallback, payload => forward(type, payload));
        for (const event of new Set([events.SUBSCRIBE || 'subscribe', events.SUB_NOTIFY || 'subNotify'])) {
            on(event, payload => forward('subscribe', payload));
        }
        on(events.SOCIAL || 'social', payload => {
            const label = String(payload?.common?.displayText?.key || payload?.label || payload?.displayType || payload?.event || '');
            if (/share|payla/i.test(label)) forward('share', payload);
            else if (/follow|takip/i.test(label)) forward('follow', payload);
        });
    }

    async function connect(token) {
        let loading = true;
        try {
            const connection = await createConnection(token.username);
            if (!isCurrent(token)) { retire(connection); return; }
            token.connection = connection;
            loading = false;
            if (!connection || typeof connection.on !== 'function' || typeof connection.connect !== 'function'
                || typeof connection.disconnect !== 'function' || typeof connection.removeListener !== 'function') {
                retry(token, 'invalid-connection');
                return;
            }
            bind(token);
            const result = await connection.connect();
            if (!isCurrent(token)) { retire(connection, token.listeners); return; }
            const roomId = validRoomId(result?.roomId);
            if (!roomId || result.isConnected === false || connection.isConnected === false) {
                retry(token, 'invalid-room');
                return;
            }
            const reason = await verifyRoom(token, roomId, result);
            if (!isCurrent(token)) { retire(connection, token.listeners); return; }
            if (reason) { retry(token, reason); return; }
            if (connection.isConnected === false) { retry(token, 'disconnected'); return; }
            clearAttemptTimers(token);
            failures = 0;
            handshakeFailures = 0;
            token.nextRoomCheckAt = now() + ROOM_VERIFY_INTERVAL_MS;
            healthCheck(token);
            finish(token, publish({ status: 'connected', reason: 'connected', roomId, diagnostic: null,
                lastConnectedAt: now(), nextRetryAt: null, message: `@${token.username} yay\u0131n\u0131na ba\u011fl\u0131.` }));
            const info = connection.roomInfo?.data || connection.roomInfo;
            const owner = readProfile(info?.owner, info?.owner_user_id_str);
            if (owner && isCurrent(token)) {
                notify(onEvent, 'pk', { profileUsers: [{
                    userId: owner.id, displayId: owner.username || token.username, nickName: owner.nickname,
                    avatarLarge: { urlList: owner.avatar ? [owner.avatar] : [] }
                }] });
            }
            // The SDK decodes the signed initial batch before connect() resolves.
            // Only replay PK packets belonging to the verified room. Historical
            // gifts, likes, and chats must never affect scores or game actions.
            const isCard = packet => packet.common.method === 'WebcastLinkMicBattleItemCard';
            const initialPK = token.initialPK.splice(0).filter(packet => validRoomId(packet.common.roomId) === roomId);
            // Cards carry a battle ID and can precede the initial roster. Apply
            // them after the roster so the target and remaining time can be checked.
            for (const packet of [...initialPK.filter(packet => !isCard(packet)), ...initialPK.filter(isCard)]) {
                if (!isCurrent(token)) break;
                notify(onEvent, 'pk', packet, { initial: true });
            }
        } catch (error) {
            if (!isCurrent(token)) { retire(token.connection, token.listeners); return; }
            const failure = classifyLiveFailure(error);
            if (failure.diagnostic.stage === 'connection' && token.connection?.liveStage) failure.diagnostic.stage = token.connection.liveStage;
            retry(token, loading && failure.reason !== 'rate-limit' ? 'sdk-load' : failure.reason, failure.diagnostic);
        }
    }

    function begin(username, run) {
        let resolve;
        const promise = new Promise(done => { resolve = done; });
        const token = { username, generation: run, resolve, promise, startedAt: now(), connection: null, listeners: [], initialPK: [], timeout: null, health: null };
        current = token;
        token.timeout = schedule(() => retry(token, 'timeout'),
            Math.max(1000, Math.min(90000, Number(connectTimeoutMs) || CONNECT_TIMEOUT_MS)));
        publish({ status: 'connecting', reason: 'connecting', username, roomId: '', diagnostic: null,
            attempt: state.attempt + 1, nextRetryAt: null, message: `@${username} yay\u0131n\u0131 aran\u0131yor.` });
        if (isCurrent(token)) void connect(token);
        return promise;
    }

    function cancel() {
        generation++;
        if (retryTimer !== null) unschedule(retryTimer);
        retryTimer = null;
        const old = current;
        current = null;
        if (old) clearAttemptTimers(old);
        return old;
    }

    function cancellation(token, reason) {
        if (!token || state.status !== 'connecting') return null;
        return { stage: token.connection?.liveStage || 'connection', codes: [], httpStatuses: [],
            elapsedMs: Math.max(0, now() - token.startedAt), canceled: reason };
    }

    function start(value) {
        if (closed) return Promise.resolve(status());
        const requested = typeof value === 'string' ? value.trim().replace(/^@/, '').trim().toLowerCase() : '';
        if (requested && requested === state.username.toLowerCase() && handshakeFailures >= 3
            && retryTimer !== null && state.nextRetryAt > now()) return Promise.resolve(status());
        const old = cancel();
        const canceled = cancellation(old, 'replaced');
        if (canceled) {
            const snapshot = publish({ status: 'disconnected', reason: 'replaced', roomId: '', nextRetryAt: null,
                diagnostic: canceled, message: 'Bağlantı denemesi değiştirildi.' });
            finish(old, snapshot);
            // onStatus may itself replace or close this run.
            if (closed || generation !== old.generation + 1) {
                retire(old.connection, old.listeners);
                return Promise.resolve(status());
            }
        }
        failures = 0;
        handshakeFailures = 0;
        const username = typeof value === 'string' ? value.trim().replace(/^@/, '').trim() : '';
        state = { ...state, username: '', roomId: '', attempt: 0, lastConnectedAt: null,
            lastEventAt: null, nextRetryAt: null, diagnostic: null };
        if (old) finish(old, { ...state, status: 'disconnected', reason: 'replaced', message: 'Yay\u0131nc\u0131 hesab\u0131 de\u011fi\u015ftirildi.' });
        const result = !username || !/^[a-zA-Z0-9_.]+$/.test(username)
            ? Promise.resolve(publish({ status: 'disconnected', reason: username ? 'invalid-username' : 'idle',
                message: username ? 'Ge\u00e7erli bir TikTok kullan\u0131c\u0131 ad\u0131 girin.' : 'Yay\u0131nc\u0131 hesab\u0131 bekleniyor.' }))
            : begin(username, generation);
        retire(old?.connection, old?.listeners);
        return result;
    }

    function ensureStarted(value) {
        const username = typeof value === 'string' ? value.trim().replace(/^@/, '').toLowerCase() : '';
        if (!closed && username && state.username.toLowerCase() === username) {
            if (current && state.status === 'connecting') return current.promise;
            if (state.status === 'connected' || retryTimer !== null) return Promise.resolve(status());
        }
        return start(value);
    }

    function stop() {
        if (!current && retryTimer === null && state.status === 'disconnected'
            && state.reason === (closed ? 'closed' : 'stopped')) return status();
        const old = cancel();
        const diagnostic = cancellation(old, closed ? 'closed' : 'stopped');
        failures = 0;
        handshakeFailures = 0;
        const snapshot = publish({ status: 'disconnected', reason: closed ? 'closed' : 'stopped',
            username: '', roomId: '', nextRetryAt: null, diagnostic, message: 'Ba\u011flant\u0131 kapat\u0131ld\u0131.' });
        if (old) finish(old, snapshot);
        retire(old?.connection, old?.listeners);
        return snapshot;
    }

    function close() {
        if (closed) return status();
        closed = true;
        return stop();
    }

    return { start, ensureStarted, stop, status, close };
}

module.exports = { createLiveSession, formatLiveRetryStatus };
