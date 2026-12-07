'use strict';

const clean = value => String(value || '').trim().replace(/^@/, '').toLowerCase();

// Account-list maintenance is not a disconnect command. Only a genuine owner
// change retires the live session; selecting its existing owner is idempotent.
function accountChangesOwner({ previous, next, channel, liveUsername }) {
    const name = clean(next);
    if (clean(previous) !== name) return true;
    return [channel, liveUsername].some(value => clean(value) && clean(value) !== name);
}

module.exports = { accountChangesOwner };
