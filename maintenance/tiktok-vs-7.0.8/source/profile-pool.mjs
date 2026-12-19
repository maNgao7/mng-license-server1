const flags = ['entered', 'commented', 'gifted', 'liked', 'followed'];
export function createProfilePool(limit = 300) {
    const entries = new Map();
    return {
        observe(user, kind, now = Date.now()) {
            const id = String(user?.displayId || user?.uniqueId || user?.id || '').replace(/^@+/, '');
            if (!id || !flags.includes(kind)) return null;
            const old = entries.get(id) || {};
            const row = { ...old, uniqueId: id, nickname: user.nickname || old.nickname || id,
                profilePictureUrl: user.profilePictureUrl || old.profilePictureUrl || '', lastSeen: now };
            for (const flag of flags) row[flag] = old[flag] === true || flag === kind;
            entries.delete(id); entries.set(id, row);
            while (entries.size > limit) entries.delete(entries.keys().next().value);
            return { ...row };
        },
        snapshot() { return [...entries.values()].reverse().map(row => ({ ...row })); },
        clear() { entries.clear(); },
    };
}
