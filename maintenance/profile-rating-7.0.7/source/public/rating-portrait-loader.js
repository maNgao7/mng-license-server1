// Embedded verbatim in standalone native templates by tools/sync-portraits.mjs.
// Five attempts per identity/source; unrelated state broadcasts never restart them.
const ratingPortraitLoads = new WeakMap();
function ratingPhotoIdentity(source) {
    try {
        const url = new URL(source, location.href);
        if (url.searchParams.has('photo')) return url.searchParams.get('photo');
        if (url.pathname === '/api/image') return ratingPhotoIdentity(url.searchParams.get('url') || '');
        if (/(?:^|\.)(?:tiktokcdn(?:-us|-eu)?\.com|ibytedtos\.com|byteoversea\.com)$/.test(url.hostname))
            return 'cdn:' + url.pathname.split('~')[0].replace(/\.(?:jpe?g|png|webp)$/i, '');
        return url.origin + url.pathname + url.search;
    } catch { return ''; }
}
function setRatingPortrait(image, identity, source, fallbackSource) {
    identity = String(identity || '').replace(/^@+/, '').toLowerCase();
    source = String(source || '');
    const old = ratingPortraitLoads.get(image);
    const same = old && old.identity === identity;
    const placeholder = !source || source === fallbackSource || source.startsWith('data:image/svg+xml');
    if (same && old.good && placeholder) return;
    if (same && old.source === source) return;
    if (old) {
        clearTimeout(old.timer);
        old.controller?.abort();
        if (old.probe) old.probe.onload = old.probe.onerror = null;
    }
    const state = { identity, source, asset: ratingPhotoIdentity(source), good: !!(same && old.good), count: 0,
        timer: null, controller: null, probe: null, objectUrl: same ? old.objectUrl : null };
    ratingPortraitLoads.set(image, state);
    if (!same && old?.objectUrl) URL.revokeObjectURL(old.objectUrl);
    if (!state.good) {
        if (fallbackSource) image.src = fallbackSource;
        else image.removeAttribute('src');
    }
    if (placeholder) return;
    const current = () => ratingPortraitLoads.get(image) === state;
    async function load() {
        if (!current()) return;
        const controller = new AbortController(); state.controller = controller;
        let objectUrl;
        let stale = false;
        const timeout = setTimeout(() => controller.abort(), 8000);
        try {
            const target = new URL(source, location.href);
            const proxy = target.origin === location.origin && target.pathname === '/api/image';
            // Never change the query of a signed CDN URL.
            if (proxy && state.count) target.searchParams.set('portraitRetry', String(state.count));
            let decodedSource = source;
            if (proxy) {
                const response = await fetch(target, { signal: controller.signal, cache: 'no-store' });
                if (!response.ok || /svg/i.test(response.headers.get('content-type') || '') ||
                    response.headers.get('X-Mng-Portrait') === 'fallback') throw Error('Portrait pending');
                stale = response.headers.get('X-Mng-Portrait') === 'stale';
                const blob = await response.blob();
                if (!current()) return;
                objectUrl = URL.createObjectURL(blob);
                decodedSource = objectUrl;
            }
            const probe = new Image(); state.probe = probe;
            await new Promise((resolve, reject) => {
                probe.onload = () => probe.naturalWidth ? resolve() : reject(Error('Empty portrait'));
                probe.onerror = () => reject(Error('Portrait decode failed'));
                controller.signal.addEventListener('abort', () => reject(Error('Portrait timeout')), { once: true });
                probe.src = decodedSource;
            });
            if (!current()) return;
            if (same && state.good && old.asset === state.asset &&
                Math.min(probe.naturalWidth, probe.naturalHeight) < Math.min(image.naturalWidth, image.naturalHeight)) return;
            image.src = probe.src;
            state.good = true;
            if (state.objectUrl) URL.revokeObjectURL(state.objectUrl);
            state.objectUrl = objectUrl;
            objectUrl = null;
            if (stale) throw Error('Portrait refresh pending');
        } catch {
            if (current()) {
                if (state.count < 4 && !source.startsWith('data:')) {
                    state.count++;
                    state.timer = setTimeout(load, 2500);
                }
            }
        } finally {
            clearTimeout(timeout);
            if (objectUrl) URL.revokeObjectURL(objectUrl);
        }
    }
    load();
}
