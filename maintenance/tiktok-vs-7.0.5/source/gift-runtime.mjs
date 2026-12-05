export function mergeGiftCatalog(bundled = [], saved = []) {
    const rows = new Map();
    for (const g of Array.isArray(bundled) ? bundled : []) {
        if (!g || g.id == null) continue;
        const id = String(g.id);
        rows.set(id, { ...g, id, name: g.trName || g.name || id, origName: g.name,
            coins: Number(g.coins) || 1, image: g.image || (g.file ? `/catalog-assets/gift-images/${g.file}` : '') });
    }
    for (const g of Array.isArray(saved) ? saved : []) {
        if (!g || g.id == null || String(g.id).startsWith('seed-')) continue;
        const id = String(g.id), old = rows.get(id);
        rows.set(id, { ...old, ...g, id, name: g.name || old?.name || id,
            image: g.image || old?.image || '', tiktokIds: [...new Set([...(old?.tiktokIds || []), ...(g.tiktokIds || [])].map(String))] });
    }
    return [...rows.values()].sort((a, b) => (Number(a.coins) || 0) - (Number(b.coins) || 0));
}

export function createGiftReceipts() {
    const seen = new Set();
    return (data, channel) => {
        const id = data.eventId || data.msgId || data.common?.msgId || data.logId;
        const group = data.groupId || data.group_id;
        const keys = [];
        if (id) keys.push(['event', String(id)]);
        if (group) keys.push(['combo', data.user?.displayId || data.user?.uniqueId, String(data.giftId || data.gift?.id), String(group)]);
        if (!keys.length) return false;
        const receipts = keys.map(key => JSON.stringify([String(channel || '').trim().replace(/^@/, '').toLowerCase(), ...key]));
        const duplicate = receipts.some(receipt => seen.has(receipt));
        receipts.forEach(receipt => seen.add(receipt));
        if (duplicate) return false;
        return true;
    };
}
