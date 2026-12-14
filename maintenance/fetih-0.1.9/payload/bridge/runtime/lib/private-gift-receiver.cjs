'use strict';

// This document is internal to the authenticated loopback bridge. It never
// renders an event, identifies a sender or starts a connection of its own.
const BLANK_HTML = '<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:transparent}</style></head><body></body></html>';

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

module.exports = { createPrivateGiftReceiver, BLANK_HTML };
