'use strict';
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const { createLiveSession } = require('../vendor/live-session.cjs');
const { normalizeIncoming, clean, isGift, publicRow } = require('./events.cjs');
const { createJournal } = require('./journal.cjs');
const { createProfiles } = require('./profiles.cjs');
const { createRuntimeProfiles } = require('./runtime-profiles.cjs');
const { requestJSON, detectOwner, localURL } = require('./owner.cjs');
const { createPrivateGiftReceiver } = require('./private-gift-receiver.cjs');
const idle = { status: 'disconnected', username: '', message: 'Yayıncı hesabı bekleniyor.' };
const validUsername = value => /^[a-z0-9_.]{1,64}$/.test(value);
const validAccount = value => /^[a-z0-9_.]{2,32}$/.test(value);
const liveStates = ['disconnected', 'connecting', 'connected', 'waiting', 'error'];
const ownerConflict = 'Launcher farklı bir yayın hesabı kullanıyor. Aynı hesabı seçin veya hesabı Launcher’da değiştirin.';
const fail = (code, message) => Object.assign(new Error(message), { code });

async function createBridge(options = {}) {
    // No gift mappings, assets or game actions are imported into Banner Realm.
    const catalog = options.catalog || { query: () => ({ items: [], total: 0 }), file: () => null };
    const journal = createJournal(options.journalFile);
    const gameProfiles = new Set();
    function rememberProfile(value) {
        if (value && ['chat', 'like', 'follow'].includes(value.type)
            && typeof value.username === 'string' && validUsername(value.username)) gameProfiles.add(value.username);
    }
    // Include acknowledged non-gift identities after restart, without changing
    // the journal or authorizing any legacy gift sender as a game profile.
    if (options.journalFile) {
        for (const line of fs.readFileSync(options.journalFile, 'utf8').split('\n')) {
            if (!line) continue;
            const entry = JSON.parse(line);
            if (entry.op === 'event') rememberProfile(entry.row.value);
        }
    }
    const shared = options.sharedOwner;
    const owner = options.owner ? { ...options.owner, url: localURL(options.owner.url) } : null;
    // Compatible owners serve portraits themselves. Keep their authenticated
    // fetch path and avoid a second cache or public lookup for game profiles.
    const relaysPortraits = owner?.kind === 'owner';
    const profileSources = relaysPortraits ? null
        : options.profileSources || (options.enableProfileLookup ? createRuntimeProfiles() : null);
    const portraitDirectory = relaysPortraits ? null
        : options.portraitDirectory || (options.journalFile ? options.journalFile + '.portraits' : null);
    const profiles = createProfiles(portraitDirectory, { ...options.portraitCacheOptions, sources: profileSources,
        getCachedPortrait: relaysPortraits ? null : options.getCachedPortrait });
    const token = crypto.randomBytes(32).toString('hex');
    const guard = options.detectOwner || (() => detectOwner(options.ownerPorts));
    const privateGiftReceiver = createPrivateGiftReceiver();
    let state = { ...idle }, fault = '', sharedError = '', closed = false, requested = '', remoteGeneration = 0;
    let sharedGeneration = 0, standaloneGeneration = 0;
    let remoteTimer, remoteConnect, remotePoll, guardTimer, guardBusy = false, session, unsub, sharedPending;
    let teamMode = false;
    let showSupport = false;
    const supportNotices = new Map();
    const supportProfiles = new Set();
    const sdkEvents = {};
    const operations = { tail: Promise.resolve() };
    const serialize = fn => {
        const next = operations.tail.then(fn);
        operations.tail = next.catch(() => {});
        return next;
    };
    function currentStatus() {
        if (!shared || !requested) return state;
        const current = shared.getStatus() || idle;
        if (sharedPending && current.status === 'disconnected')
            return { status: 'connecting', username: requested, message: 'Launcher yayına bağlanıyor…' };
        if (sharedError || (clean(current.username || shared.getChannel()) !== requested && current.status !== 'disconnected'))
            return { status: 'error', username: requested, message: sharedError || ownerConflict };
        return current;
    }
    function receiverStatus(current = currentStatus()) {
        privateGiftReceiver.setActive(!closed && !fault && !!requested
            && current.status === 'connected' && clean(current.username) === requested
            && (!shared || clean(shared.getChannel()) === requested));
        return privateGiftReceiver.status();
    }
    function status() {
        const current = currentStatus();
        return { ...current, status: fault ? 'error' : String(current.status || 'disconnected'),
            username: clean(current.username || requested || (shared && shared.getChannel())),
            message: fault || (current.status === 'connected' && profiles.issue)
                || String(current.message || idle.message).slice(0, 512),
            privateGiftReceiver: receiverStatus(current) };
    }
    function ingest(type, payload, channel, isDelta) {
        if (closed || fault || !requested || clean(channel) !== requested) return;
        let entry, context;
        if (isGift(type)) {
            const current = currentStatus();
            if (!receiverStatus(current).active) return;
            context = { roomId: current.roomId ?? current.room_id, isDelta, ownerJournal: !!owner, routeGifts: !teamMode };
        }
        try { entry = normalizeIncoming(type, payload, channel, journal.receipts, context); }
        catch (error) {
            // Incomplete packets must not poison a connection or authorize a
            // guessed identity. A later valid delivery can still be applied.
            if (/^(event-identity|event-id|gift-count|gift-id|chat-comment|event-count)$/.test(error.message)) return;
            fault = 'Yayın olayı okunamadı. Bağlantı durduruldu; bekleyen olaylar korundu.';
            session?.stop();
            return;
        }
        if (!entry) return;
        if (entry.value.type !== 'gift_effect') {
            try { entry.value = profiles.observe(entry.value, payload); }
            catch { Object.assign(entry.value, { avatarUrl: '', bestPortraitUrl: '' }); }
        }
        try {
            journal.push(entry, teamMode);
            if (entry.value.type === 'gift_effect') privateGiftReceiver.receive();
            rememberProfile(entry.value);
        } catch (error) {
            fault = error.code && /^(EACCES|EPERM|ENOSPC|EIO)$/.test(error.code)
                ? 'Olay günlüğü yazılamadı. Bekleyen olaylar silinmedi; disk alanını ve izinleri kontrol edin.'
                : 'Yayın olayı güvenle işlenemedi (' + (/^[a-z-]+$/.test(error.message) ? error.message : 'storage') + '). Bağlantı durduruldu; bekleyen olaylar korundu.';
            session?.stop();
            return;
        }
        if (showSupport && teamMode && entry.value.type === 'gift_effect') {
            // This presentation record has no journal entry or gameplay fields.
            try {
                const username = clean(payload.user?.uniqueId || payload.user?.unique_id || payload.username
                    || payload.uniqueId || payload.unique_id || payload.displayId || payload.user?.displayId);
                if (!validUsername(username)) return;
                const nickname = String(payload.user?.nickname || payload.nickname || payload.nickName || username).slice(0, 64);
                supportNotices.set(entry.value.eventId, { username, nickname });
                if (supportNotices.size > 256) supportNotices.delete(supportNotices.keys().next().value);
                supportProfiles.delete(username);
                supportProfiles.add(username);
                if (supportProfiles.size > 128) supportProfiles.delete(supportProfiles.values().next().value);
                profiles.observe({ type: 'support_notice', username }, payload);
            } catch { /* A missing portrait does not stop gift delivery. */ }
        }
    }
    const createConnection = options.createConnection || (async username => {
        // Resolve only from this self-contained runtime; never import launcher
        // settings, saved sessions, cookies, API keys, or credential files.
        const sdk = await import('tiktok-live-connector');
        Object.assign(sdkEvents, sdk.WebcastEvent, sdk.ControlEvent);
        return new sdk.TikTokLiveConnection(username, { processInitialData: false, enableExtendedGiftInfo: false });
    });
    async function assertNoOwner() {
        const ports = await guard();
        if (ports.length) throw fail(409, 'Launcher açık fakat yayın paylaşımı yok. Oyunu Launcher üzerinden yeniden açın veya Launcher’ı kapatıp tekrar bağlanın.');
    }
    function ensureSession() {
        session ||= createLiveSession({ ...options.liveOptions, events: options.events || sdkEvents,
            createConnection: async username => {
                await assertNoOwner();
                if (closed || requested !== username) throw new Error('cancelled');
                return createConnection(username);
            }, onStatus: value => { state = value; receiverStatus(); },
            onGiftProgress: payload => ingest('forza-gift-progress', payload, requested),
            onEvent: (type, payload) => ingest(type, payload, requested) });
        return session;
    }
    function cancelRemote() {
        remoteGeneration++;
        clearTimeout(remoteTimer); remoteTimer = undefined;
        privateGiftReceiver.setActive(false);
    }
    async function startRemote(username) {
        cancelRemote();
        const generation = remoteGeneration;
        state = { status: 'connecting', username, message: 'Launcher yayın paylaşımına bağlanılıyor.' };
        let cursor = 0, remoteSession = '', nextConnect = 0, connectAttempts = 0;
        let portraitCursor = 0, portraitSession = '';
        const portraitQuery = () => '&portraitAfter=' + portraitCursor
            + (portraitSession ? '&portraitSessionId=' + encodeURIComponent(portraitSession) : '');
        const poll = async () => {
            if (closed || generation !== remoteGeneration || !requested) return;
            let delay = 200;
            try {
                // A replacement observes the first request's result before deciding
                // whether the Launcher still has a vacant connection.
                if (remoteConnect) await remoteConnect.catch(() => {});
                if (closed || generation !== remoteGeneration) return;
                const route = owner.kind === 'forza'
                    ? `/poll?username=${encodeURIComponent(username)}&after=${cursor}`
                    : `/state?after=${cursor}${remoteSession ? '&sessionId=' + encodeURIComponent(remoteSession) : ''}${portraitQuery()}`;
                let data;
                try { data = await requestJSON(owner.url, route, { token: owner.token }); }
                catch (error) {
                    if (closed || generation !== remoteGeneration) return;
                    // Owner restart: retain our durable receipts, reset its cursor.
                    if (error.message !== 'owner-http-409' || owner.kind === 'forza') throw error;
                    cursor = 0; remoteSession = '';
                    data = await requestJSON(owner.url, '/state?after=0' + portraitQuery(), { token: owner.token });
                }
                if (closed || generation !== remoteGeneration) return;
                if (data?.schemaVersion !== 1 || !liveStates.includes(data.status?.status) || !Array.isArray(data.events))
                    throw new Error('owner-schema');
                const current = data.status;
                const account = clean(current.username);
                if (account && account !== username) {
                    state = { status: 'error', reason: 'owner-account', username, message: ownerConflict };
                    delay = 2000;
                } else if (current.status === 'disconnected') {
                    state = { ...idle, reason: 'owner-disconnected', username, message: 'Launcher yayın bağlantısı kapalı. Paylaşım bekleniyor.' };
                    delay = 2000;
                    if (owner.kind !== 'forza' && Date.now() >= nextConnect) {
                        nextConnect = Date.now() + 2000;
                        connectAttempts++;
                        const attempt = requestJSON(owner.url, '/connect', { token: owner.token,
                            method: 'POST', body: { username }, timeout: 3000 });
                        remoteConnect = attempt;
                        const reply = await attempt.finally(() => { if (remoteConnect === attempt) remoteConnect = null; });
                        if (closed || generation !== remoteGeneration) return;
                        if (reply?.schemaVersion !== 1 || !liveStates.includes(reply.status?.status)) throw new Error('owner-schema');
                        state = { status: 'connecting', reason: 'connecting', username,
                            attempt: reply.status.attempt ?? connectAttempts, message: 'Launcher yayına bağlanıyor…' };
                        delay = 200;
                    }
                } else if (account !== username) {
                    throw new Error('owner-schema');
                } else {
                    const room = current.roomId ?? current.room_id ?? data.roomId ?? data.room_id;
                    const verifiedRoom = (typeof room === 'string' || Number.isSafeInteger(room))
                        && /^[1-9]\d{0,31}$/.test(String(room)) && current.isConnected !== false && current.isLive !== false;
                    if (current.status === 'connected' && !verifiedRoom) throw new Error('owner-room');
                    state = { ...current, username, roomId: verifiedRoom ? String(room) : '',
                        message: String(current.message || 'Launcher yayın paylaşımı.').slice(0, 512) };
                    if (current.status !== 'connected') return;
                    if (data.sessionId) remoteSession = data.sessionId;
                    for (const row of data.events) {
                        if (!Number.isSafeInteger(row.seq) || row.seq <= cursor || !row.value) throw new Error('owner-event');
                        const value = row.value;
                        ingest(value.type, value, username);
                        if (fault) break;
                        // Accepted events were appended durably; ignored inputs
                        // still advance the upstream cursor without a local event.
                        cursor = row.seq;
                    }
                    if (relaysPortraits && typeof data.portraitSessionId === 'string'
                        && /^[a-f0-9-]{36}$/.test(data.portraitSessionId)
                        && Number.isSafeInteger(data.portraitCursor) && data.portraitCursor >= 0
                        && Array.isArray(data.portraitUpdates)) {
                        profiles.relayUpdates(data.portraitUpdates.filter(row => gameProfiles.has(row?.username)
                            || (showSupport && supportProfiles.has(row?.username))),
                            portraitSession !== data.portraitSessionId);
                        portraitSession = data.portraitSessionId;
                        portraitCursor = data.portraitCursor;
                    }
                }
            } catch (error) {
                if (!closed && generation === remoteGeneration) {
                    const messages = {
                        'owner-http-409': ownerConflict,
                        'owner-http-401': 'Launcher paylaşım yetkisi geçersiz. Oyunu Launcher üzerinden yeniden açın.',
                        'owner-http-403': 'Launcher paylaşım yetkisi geçersiz. Oyunu Launcher üzerinden yeniden açın.',
                        'owner-room': 'Launcher canlı yayın odasını doğrulamadı. Paylaşım yeniden kontrol ediliyor.',
                        'owner-schema': 'Launcher paylaşım yanıtı uyumsuz. Launcher ve oyun sürümlerini kontrol edin.'
                    };
                    state = { status: 'error', reason: Object.hasOwn(messages, error.message) ? error.message : 'owner-unreachable', username,
                        message: messages[error.message] || 'Launcher paylaşımına ulaşılamıyor. Yeniden deneniyor.' };
                    delay = 2000;
                }
            } finally {
                if (!closed && generation === remoteGeneration && !fault) {
                    if (delay > 200) state = { ...state, attempt: connectAttempts, nextRetryAt: Date.now() + delay };
                    remoteTimer = setTimeout(runPoll, delay);
                }
            }
        };
        function runPoll() {
            const pending = poll().finally(() => { if (remotePoll === pending) remotePoll = undefined; });
            remotePoll = pending;
        }
        if (generation === remoteGeneration) runPoll();
    }
    if (shared) {
        if (typeof shared.subscribeSharedEvents !== 'function' || typeof shared.ensureLive !== 'function'
            || typeof shared.getStatus !== 'function' || typeof shared.getChannel !== 'function') throw new Error('owner-adapter');
        unsub = shared.subscribeSharedEvents((type, payload, meta = {}) => {
            if (closed || fault) return;
            if (meta.source !== 'live' || clean(meta.channel) !== clean(shared.getChannel())
                || clean(meta.channel) !== requested) return;
            // The launcher sends the original SDK like here before the flattened
            // like. Use its extra photo candidates without journaling a second like.
            if (type === 'forza-like') {
                try {
                    const entry = normalizeIncoming('like', payload, meta.channel, journal.receipts);
                    if (entry) profiles.observe(entry.value, payload);
                } catch {}
                return;
            }
            ingest(type, payload, meta.channel, meta.isDelta);
        });
    }
    // Only the active feed may read or advance the shared journal. Siege
    // acknowledges through its next poll, never through the generic /ack.
    function requireActiveFeed(siegeFeed) {
        if (siegeFeed !== (teamMode && !showSupport))
            throw fail(409, siegeFeed ? 'Kale kanalı etkin değil.' : 'Kale kanalı etkin. Olayları bu kanaldan alın.');
    }
    async function setGameMode(enabled, notices = false) {
        if (typeof enabled !== 'boolean') throw fail(400, 'Geçersiz oyun modu.');
        const nextSupport = enabled && notices === true;
        if (enabled === teamMode && nextSupport === showSupport) return;
        // Finish a Launcher page in the mode it was requested in. Keep its
        // cursor and owner connection when changing the local receive policy.
        await remotePoll;
        if (closed) throw fail(503, 'Köprü kapalı.');
        teamMode = enabled;
        showSupport = nextSupport;
        supportNotices.clear();
        supportProfiles.clear();
    }
    async function connect(value, mode, notices = false) {
        const username = clean(value);
        if (!validAccount(username)) throw fail(400, 'TikTok kullanıcı adı 2–32 harf, rakam, nokta veya alt çizgiden oluşmalı.');
        if (closed) throw fail(503, 'Köprü kapalı.');
        if (fault) throw fail(503, fault);
        if (options.ownerConfigurationError) {
            const message = 'Launcher yayın paylaşımı eksik veya geçersiz. Oyunu Launcher üzerinden yeniden açın.';
            state = { status: 'error', username, message };
            throw fail(503, message);
        }
        if (mode !== undefined) await setGameMode(mode, notices);
        const current = status();
        if (requested === username && (['connecting', 'connected', 'waiting'].includes(current.status)
            || (current.status === 'error' && !sharedError && (owner || current.nextRetryAt)))) return current;
        if (shared) {
            if (sharedPending) throw fail(409, 'Launcher önceki bağlantı isteğini tamamlıyor. Biraz sonra tekrar bağlanın.');
            const publisher = shared.getStatus() || idle;
            const account = clean(publisher.username || shared.getChannel());
            if (account && account !== username && publisher.status !== 'disconnected') throw fail(409, ownerConflict);
            const generation = ++sharedGeneration;
            sharedError = '';
            requested = username;
            if (account === username && ['connected', 'connecting', 'waiting'].includes(publisher.status)) return status();
            // ensureLive belongs to the existing launcher owner. It must itself
            // return the current session for repeated requests to the same name.
            const attempt = Promise.resolve().then(() => {
                if (!closed && generation === sharedGeneration && requested === username) return shared.ensureLive(username);
            }).catch(() => {
                if (!closed && generation === sharedGeneration && requested === username) {
                    sharedError = 'Launcher yayın bağlantısını başlatamadı. Launcher durumunu kontrol edip tekrar bağlanın.';
                    privateGiftReceiver.setActive(false);
                }
            }).finally(() => { if (sharedPending === attempt) sharedPending = null; });
            sharedPending = attempt;
        } else if (owner) {
            requested = username;
            void startRemote(username);
        } else {
            try { await assertNoOwner(); }
            catch (error) {
                if (!closed) {
                    standaloneGeneration++;
                    requested = '';
                    session?.stop();
                    state = { status: 'error', username, message: error.message };
                }
                throw error;
            }
            // close() does not wait for the owner's asynchronous probe. Never
            // create a live session after that probe resumes a closed bridge.
            if (closed) throw fail(503, 'Köprü kapalı.');
            if (fault) throw fail(503, fault);
            standaloneGeneration++;
            requested = username;
            void ensureSession().start(username);
        }
        return status();
    }
    function disconnect() {
        supportNotices.clear();
        supportProfiles.clear();
        if (shared) {
            // Detach only this game's receiver; the Launcher remains the owner.
            requested = ''; sharedError = ''; sharedGeneration++; privateGiftReceiver.setActive(false);
            state = { ...idle, message: 'Bağlantı kapatıldı.' };
            return status();
        }
        standaloneGeneration++;
        requested = ''; cancelRemote(); session?.stop(); state = { ...idle, message: 'Bağlantı kapatıldı.' };
        return status();
    }
    if (!owner && !shared && !options.ownerConfigurationError) {
        guardTimer = setInterval(async () => {
            if (closed || !requested || guardBusy) return;
            guardBusy = true;
            const generation = standaloneGeneration;
            try { await assertNoOwner(); }
            catch {
                // A probe belongs to the connection it started for; a late
                // failure must not stop a replacement or mutate a closed bridge.
                if (closed || generation !== standaloneGeneration) return;
                standaloneGeneration++;
                session?.stop(); requested = '';
                state = { status: 'error', username: '', message: 'Launcher yayın sahibi açıldı. Bağımsız bağlantı kapatıldı; launcher paylaşımı gerekli.' };
            } finally { guardBusy = false; }
        }, options.guardIntervalMs || 1000);
        guardTimer.unref();
    }
    const server = http.createServer(async (req, res) => {
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        const reply = (code, body) => { if (!res.destroyed) { res.writeHead(code); res.end(JSON.stringify(body)); } };
        const provided = Buffer.from(String(req.headers.authorization || ''));
        const expected = Buffer.from('Bearer ' + token);
        if (!['127.0.0.1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress)
            || provided.length !== expected.length || !crypto.timingSafeEqual(provided, expected)) return reply(401, { error: 'Yetkisiz istek.' });
        try {
            const url = new URL(req.url, 'http://127.0.0.1');
            if (req.method === 'GET' && url.pathname === '/capabilities') {
                return reply(200, { schemaVersion: 1, publicPortraits: relaysPortraits
                    ? { backend: 'shared-owner', available: true, liveConnection: false }
                    : profileSources?.capability?.() || { backend: 'provided-or-disabled', available: !!profileSources } });
            }
            // The siege reader shares the existing authenticated cursor. It never
            // establishes a second LIVE owner or looks up a gift sender.
            const siegeFeed = url.pathname === '/siege/events';
            if (req.method === 'GET' && (siegeFeed || url.pathname === '/state')) {
                requireActiveFeed(siegeFeed);
                const clientSession = url.searchParams.get('sessionId');
                if (clientSession && clientSession !== journal.sessionId) throw fail(409, 'Olay oturumu değişti. İmleci sıfırlayın.');
                const after = integer(url.searchParams.get('after') ?? '0', 0, journal.sequence);
                const portraitAfter = url.searchParams.get('portraitAfter');
                const portraitState = portraitAfter === null ? {}
                    : profiles.changes(integer(portraitAfter, 0, Number.MAX_SAFE_INTEGER), url.searchParams.get('portraitSessionId'));
                if (portraitState.portraitUpdates) {
                    portraitState.portraitUpdates = portraitState.portraitUpdates.filter(row => gameProfiles.has(row.username)
                        || (showSupport && supportProfiles.has(row.username)));
                }
                // after is the last successfully applied sequence, hence an ack.
                // Merely reading a batch with after=0 does not consume it.
                journal.ack(after);
                const events = journal.rows(after).map(row => publicRow(row, teamMode));
                const notices = showSupport ? events.flatMap(({ value }) => {
                    const donor = supportNotices.get(value.eventId);
                    return donor ? [{ eventId: value.eventId, ...donor }] : [];
                }) : [];
                return reply(200, { schemaVersion: 1, status: status(), events,
                    sessionId: journal.sessionId, teamMode, ...portraitState, supportNotices: notices });
            }
            if (req.method === 'GET' && url.pathname === '/gifts') {
                const offset = integer(url.searchParams.get('offset') ?? '0', 0, Number.MAX_SAFE_INTEGER);
                const limit = integer(url.searchParams.get('limit') ?? '60', 1, 250);
                return reply(200, catalog.query((url.searchParams.get('search') || '').slice(0, 128), offset, limit));
            }
            const image = /^\/gift\/(\d{1,20})\.png$/.exec(url.pathname);
            const portrait = /^\/portrait\/([a-z0-9_.]{1,64})$/.exec(url.pathname);
            if (req.method === 'GET' && portrait) {
                if (!gameProfiles.has(portrait[1]) && !(showSupport && supportProfiles.has(portrait[1])))
                    return reply(404, { status: 'pending-or-unavailable' });
                const excluded = url.searchParams.get('excludeQualityVersion');
                const excludeVersion = /^[a-f0-9]{64}$/.test(excluded) ? excluded : '';
                if (relaysPortraits) {
                    const route = url.pathname + (excludeVersion ? '?excludeQualityVersion=' + excludeVersion : '');
                    const upstream = await requestJSON(owner.url, route, { token: owner.token, image: true });
                    if (!upstream) return reply(202, { status: 'pending-or-unavailable' });
                    res.setHeader('Content-Type', upstream.mime); res.writeHead(200); return res.end(upstream.bytes);
                }
                const file = profiles.file(portrait[1], excludeVersion);
                if (!file) return reply(profiles.loading(portrait[1]) ? 202 : 404, { status: 'pending-or-unavailable' });
                const mime = { '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif' }[path.extname(file)];
                const bytes = await fs.promises.readFile(file);
                res.setHeader('Content-Type', mime); res.writeHead(200); return res.end(bytes);
            }
            if (req.method === 'GET' && image) {
                const file = catalog.file(image[1]);
                if (!file) return reply(404, { error: 'Hediye görseli bulunamadı.' });
                // Read the trusted catalog-mapped file, never a request path.
                const bytes = await fs.promises.readFile(file);
                const mime = bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ? 'image/png'
                    : bytes.subarray(0, 4).toString() === 'RIFF' ? 'image/webp' : 'image/jpeg';
                res.setHeader('Content-Type', mime); res.writeHead(200); return res.end(bytes);
            }
            if (req.method === 'POST' && ['/connect', '/disconnect', '/game-mode', '/ack'].includes(url.pathname)) {
                const body = await readJSON(req);
                if (url.pathname === '/connect') return reply(200, await serialize(async () => {
                    const current = await connect(body.username, body.teamMode, body.supportNotices);
                    return { schemaVersion: 1, status: current, teamMode };
                }));
                if (url.pathname === '/disconnect') return reply(200, { schemaVersion: 1, status: await serialize(disconnect) });
                if (url.pathname === '/game-mode') return reply(200, await serialize(async () => {
                    await setGameMode(body.teamMode, body.supportNotices);
                    return { schemaVersion: 1, status: status(), teamMode };
                }));
                requireActiveFeed(false);
                if (body.sessionId !== journal.sessionId) throw fail(409, 'Olay oturumu değişti.');
                if (!Number.isSafeInteger(body.seq) || body.seq < 0 || body.seq > journal.sequence) throw fail(400, 'Geçersiz olay imleci.');
                journal.ack(body.seq); return reply(200, { schemaVersion: 1, acknowledged: journal.acknowledged });
            }
            reply(404, { error: 'Yol bulunamadı.' });
        } catch (error) {
            reply(error.code >= 400 && error.code <= 599 ? error.code : 500,
                { error: error.code >= 400 && error.code <= 599 ? error.message : 'Köprü isteği tamamlanamadı; olaylar onaylanmadı.' });
        }
    });
    server.requestTimeout = 5000; server.headersTimeout = 5000; server.keepAliveTimeout = 1000;
    try { await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); }); }
    catch (error) { clearInterval(guardTimer); unsub?.(); profiles.close(); journal.close(); throw error; }
    async function close() {
        if (closed) return;
        closed = true; sharedGeneration++; standaloneGeneration++; privateGiftReceiver.setActive(false);
        clearInterval(guardTimer); cancelRemote(); session?.close(); unsub?.(); profiles.close();
        server.closeAllConnections();
        await new Promise(resolve => server.close(resolve));
        journal.close();
    }
    return { url: `http://127.0.0.1:${server.address().port}`, token, status, close,
        connect: username => serialize(() => connect(username)), disconnect: () => serialize(disconnect),
        get pendingCount() { return journal.pendingCount; } };
}
function integer(text, minimum, maximum) {
    if (!/^\d+$/.test(text)) throw fail(400, 'Geçersiz sayı veya imleç.');
    const value = Number(text);
    if (!Number.isSafeInteger(value) || value < minimum || value > maximum) throw fail(400, 'Geçersiz sayı veya imleç.');
    return value;
}
async function readJSON(req) {
    let size = 0; const chunks = [];
    for await (const chunk of req) {
        size += chunk.length;
        if (size > 8192) throw fail(413, 'İstek çok büyük.');
        chunks.push(chunk);
    }
    try {
        const value = JSON.parse(Buffer.concat(chunks).toString() || '{}');
        if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error();
        return value;
    } catch { throw fail(400, 'Geçersiz JSON.'); }
}
module.exports = { createBridge };
