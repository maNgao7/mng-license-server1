'use strict';
// Signed CDN variants of one asset share an identity. Never modify download URLs.
function portraitIdentity(value) {
    try {
        const url = new URL(value);
        if (!/^https?:$/.test(url.protocol)) return '';
        if (url.pathname === '/api/image' && url.searchParams.get('url')) return portraitIdentity(url.searchParams.get('url'));
        if (/(?:^|\.)(?:tiktokcdn(?:-us|-eu)?\.com|ibytedtos\.com|byteoversea\.com)$/.test(url.hostname))
            return 'cdn:' + url.pathname.split('~')[0].replace(/\.(?:jpe?g|png|webp)$/i, '');
        return url.origin + url.pathname + url.search;
    } catch { return ''; }
}
function candidateIdentity(groups) {
    for (const group of groups || []) for (const url of group.urls || []) {
        const identity = portraitIdentity(url); if (identity) return identity;
    }
    return '';
}
function samePortrait(groups, identity) {
    return (groups || []).map(group => ({...group, urls: group.urls.filter(url => portraitIdentity(url) === identity)})).filter(group => group.urls.length);
}
module.exports = {portraitIdentity, candidateIdentity, samePortrait};
