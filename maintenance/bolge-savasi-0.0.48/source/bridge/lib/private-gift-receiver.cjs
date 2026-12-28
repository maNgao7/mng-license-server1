'use strict';

function createPrivateGiftReceiver() {
    let active = false, receivedPackets = 0;
    return {
        setActive(value) { active = value === true; },
        // Deliberately accepts no payload: no event identity, profile, amount or
        // gift metadata is read, retained, deduplicated or persisted here.
        receive() {
            if (active && receivedPackets < Number.MAX_SAFE_INTEGER) receivedPackets++;
        },
        status() { return { active, receivedPackets }; }
    };
}

module.exports = { createPrivateGiftReceiver };
