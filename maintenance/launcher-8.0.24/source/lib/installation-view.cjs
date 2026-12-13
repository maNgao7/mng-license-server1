'use strict';

// Browsing uses worker results. Install, repair and launch still verify the selected game.
function createInstallationView({ scan, onChange, now = Date.now, ttl = 60000 }) {
    const states = new Map();
    let generation = 0;
    let running = false;
    let stopped = false;
    let failed = false;
    let nextScan = 0;
    let notification;
    function changed() {
        if (notification || stopped) return;
        notification = setTimeout(() => {
            notification = null;
            if (!stopped) onChange();
        }, 80);
        notification.unref?.();
    }
    function start() {
        if (stopped || running || now() < nextScan) return;
        running = true;
        failed = false;
        const current = generation;
        function accept(id, state) {
            if (stopped || current !== generation) return;
            states.set(id, state);
            changed();
        }
        Promise.resolve().then(() => scan(accept)).then(results => {
            for (const [id, state] of Object.entries(results)) accept(id, state);
        }).catch(() => {
            if (current === generation) failed = true;
        }).finally(() => {
            running = false;
            if (stopped) return;
            if (current !== generation) return start();
            nextScan = now() + ttl;
            changed();
        });
    }
    return {
        read(id) {
            start();
            return states.get(id) || { installed: false, installationChecking: !failed, installationError: failed };
        },
        invalidate({ id, state } = {}) {
            generation++;
            nextScan = 0;
            failed = false;
            if (id && state) states.set(id, state);
            else if (id) states.delete(id);
            else states.clear();
            changed();
        },
        close() {
            stopped = true;
            clearTimeout(notification);
        }
    };
}
module.exports = { createInstallationView };

