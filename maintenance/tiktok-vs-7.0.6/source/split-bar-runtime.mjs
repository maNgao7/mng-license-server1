import { createGiftReceipts } from './gift-runtime.mjs';

const sides = ['left', 'right'];
const idsOf = gift => [gift?.id, ...(gift?.tiktokIds || [])].filter(id => id != null).map(String);

export function findBarGift(catalog, id) {
    return id == null ? undefined : catalog.find(gift => idsOf(gift).includes(String(id)));
}

export function defaultBarConfig(catalog) {
    return Object.fromEntries(sides.map((side, index) => [side, {
        giftId: findBarGift(catalog, ['5655', '5269'][index])?.id ?? null
    }]));
}

export function validateBarConfig(config, catalog) {
    const gifts = sides.map(side => {
        const id = config?.[side]?.giftId;
        if (!['string', 'number'].includes(typeof id) || !String(id).trim()) {
            throw new Error('Her taraf için bir hediye seçilmelidir.');
        }
        const gift = findBarGift(catalog, id);
        if (!gift) throw new Error('Hediye katalogda bulunamadı.');
        return gift;
    });
    if (idsOf(gifts[0]).some(id => idsOf(gifts[1]).includes(id))) {
        throw new Error('Aynı hediye iki tarafa seçilemez.');
    }
    return Object.fromEntries(sides.map((side, index) => [side, { giftId: String(gifts[index].id) }]));
}

export function createSplitBar(config) {
    return { config, scores: { left: 0, right: 0 }, phase: 'idle', result: null };
}

// Only completed, receipted gifts reach this function. Profiles, coins, legacy
// slots and manual/vote scores are deliberately absent from this interface.
export function applyBarGift(bar, gift, catalog) {
    if (!['running', 'paused'].includes(bar.phase)) return false;
    if (!Number.isSafeInteger(gift.adet) || gift.adet < 1) return false;
    const side = sides.find(side => {
        const selected = findBarGift(catalog, bar.config[side].giftId);
        return selected && idsOf(selected).includes(String(gift.id));
    });
    if (!side) return false;
    bar.scores[side] = Math.min(Number.MAX_SAFE_INTEGER, bar.scores[side] + gift.adet);
    return true;
}

export function finishBar(bar, now = Date.now()) {
    if (bar.phase !== 'running') return null;
    const scores = { ...bar.scores };
    const winnerSide = scores.left === scores.right ? null : scores.left > scores.right ? 'left' : 'right';
    bar.result = { winnerSide, scores, endedAt: now };
    bar.scores = { left: 0, right: 0 };
    bar.phase = 'finished';
    return bar.result;
}

export function barSnapshot(bar, catalog, timer) {
    const gifts = Object.fromEntries(sides.map(side => {
        const gift = findBarGift(catalog, bar.config[side].giftId);
        return [side, gift ? { id: String(gift.id), name: gift.name, image: gift.image || '' } : null];
    }));
    return {
        scores: { ...bar.scores }, gifts, phase: bar.phase,
        remainingMs: timer.kalanSaniye * 1000, duration: timer.duration,
        result: bar.result ? { ...bar.result, scores: { ...bar.result.scores } } : null
    };
}

// Reuse the existing terminal-gift ledger, including its channel namespace and
// combo/event cross-linking. Normalize connector variants before receipting.
// Events without an ID/group/source timestamp cannot safely distinguish a
// redelivery from a genuinely new gift and remain uncredited.
export function createTerminalGiftReceipts() {
    const accept = createGiftReceipts();
    return (data, channel, gift) => {
        const user = data.user || {};
        const sender = user.displayId || user.uniqueId || user.userId || user.id || user.nickname || '';
        const groupId = data.groupId || data.group_id || data.gift?.groupId || data.gift?.group_id;
        let eventId = data.eventId || data.msgId || data.common?.msgId || data.logId;
        const timestamp = data.createTime ?? data.common?.createTime ?? data.timestamp;
        if (!eventId && !groupId && timestamp != null && String(timestamp).trim()) {
            eventId = JSON.stringify(['source-time', String(timestamp), sender, String(gift.id), gift.adet]);
        }
        return accept({ ...data, eventId, groupId, giftId: gift.id, user: { ...user, displayId: sender } }, channel);
    };
}
