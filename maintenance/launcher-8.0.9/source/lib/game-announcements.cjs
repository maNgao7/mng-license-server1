'use strict';
const KEY = 'game_announcements_v1';

function createGameAnnouncements({ store, games }) {
    const keyFor = game => 'game:' + game.id;
    function latestAddition() {
        // Published registrations without addition dates are maintained newest
        // first. Package version, updatedAt and catalog publishedAt describe
        // updates, not new games, and must never determine announcement order.
        let latest, latestAt = -Infinity;
        for (const game of games) {
            if (!game.announcementId) continue;
            const parsed = typeof game.addedAt === 'string' ? Date.parse(game.addedAt) : NaN;
            const addedAt = Number.isFinite(parsed) ? parsed : -Infinity;
            if (!latest || addedAt > latestAt
                || (Number.isFinite(addedAt) && addedAt === latestAt && game.id < latest.id)) {
                latest = game;
                latestAt = addedAt;
            }
        }
        return latest;
    }
    function pending() {
        const latest = latestAddition();
        if (!latest) return [];
        const seen = { ...store.get(KEY, {}) }; let changed = false;
        // A dismissed game stays dismissed for this installation, even after an account or version change.
        const legacyKeys = Object.keys(seen);
        for (const game of games) {
            if (seen[keyFor(game)]) continue;
            const legacyDismissed = game.announcementId && legacyKeys.some(key => {
                if (!seen[key] || !key.includes(':')) return false;
                const id = key.slice(key.lastIndexOf(':') + 1);
                // Old account-scoped keys can still refer to the game's
                // original version when migrating after a package update.
                return id === game.announcementId || (id.startsWith(game.id + '-')
                    && /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(id.slice(game.id.length + 1)));
            });
            // Consume the backlog durably, including old games which acquire
            // announcement metadata later. Never fall through to an older
            // unseen game after dismissing the single latest registration.
            if (game.id !== latest.id || legacyDismissed) {
                seen[keyFor(game)] = true;
                changed = true;
            }
        }
        if (changed) store.set(KEY, seen);
        return seen[keyFor(latest)] ? [] : [{ id: latest.announcementId, gameId: latest.id }];
    }
    function dismiss(id) {
        const game = games.find(game => game.announcementId === id);
        if (!game) throw new Error('Duyuru bulunamadi.');
        store.set(KEY, { ...store.get(KEY, {}), [keyFor(game)]: true });
        return { ok: true };
    }
    return { pending, dismiss };
}
module.exports = { createGameAnnouncements };
