'use strict';

const nameOf = value => String(value || '').trim().replace(/^@/, '').toLowerCase();
const validName = /^[a-z0-9_.]{2,32}$/;

function createAccountLiveRouter({ primary, createSession, maxAccounts = 4, idleMs = 60000 }) {
    const accounts = new Map();
    let primaryClaim = '';
    let closed = false;

    function usesPrimary(name) {
        const status = primary.getStatus();
        return name === primaryClaim || (status?.status === 'connected' && name === nameOf(status.username));
    }

    function publish(entry, method, ...args) {
        for (const observer of entry.observers) {
            try { observer[method]?.(...args); } catch {}
        }
    }

    function retire(entry) {
        clearTimeout(entry.timer);
        accounts.delete(entry.name);
        entry.session.close();
        entry.observers.clear();
    }

    function entryFor(name) {
        let entry = accounts.get(name);
        if (!entry) {
            if (accounts.size >= maxAccounts) throw new Error('Aynı anda bağlı oyun yayını sınırına ulaşıldı.');
            entry = { name, refs: 0, observers: new Set(), timer: null };
            entry.session = createSession({
                onStatus: status => publish(entry, 'status', status),
                onGiftProgress: event => {
                    if (accounts.get(name) === entry && !usesPrimary(name))
                        publish(entry, 'event', 'gift-progress', event, entry.session.status());
                },
                onEvent: (type, event) => {
                    if (accounts.get(name) === entry && !usesPrimary(name))
                        publish(entry, 'event', type, event, entry.session.status());
                }
            });
            accounts.set(name, entry);
        }
        return entry;
    }

    function bind(input) {
        const name = nameOf(input);
        if (!validName.test(name) || closed) throw new Error('Geçerli ve açık bir oyun yayın hesabı gerekli.');
        let entry;
        let disposed = false;
        const disposers = new Set();

        return {
            async ensureLive() {
                if (disposed || closed) throw new Error('Oyun yayın bağlantısı kapatıldı.');
                if (usesPrimary(name)) return primary.ensureLive(name);
                if (!entry || accounts.get(name) !== entry) {
                    entry = entryFor(name);
                    entry.refs++;
                    clearTimeout(entry.timer);
                }
                return entry.session.ensureStarted(name);
            },
            getStatus() {
                return usesPrimary(name) ? primary.getStatus() : accounts.get(name)?.session.status();
            },
            observe(observer) {
                if (disposed || closed) return () => {};
                const active = accounts.get(name);
                const stopPrimary = primary.observe({
                    status(status) {
                        if (!active || accounts.get(name) !== active || usesPrimary(name)) observer.status?.(status);
                    },
                    event(type, event, status) {
                        if (usesPrimary(name) && nameOf(status?.username) === name) observer.event?.(type, event, status);
                    }
                });
                active?.observers.add(observer);
                const unsubscribe = () => {
                    stopPrimary();
                    active?.observers.delete(observer);
                    disposers.delete(unsubscribe);
                };
                disposers.add(unsubscribe);
                return unsubscribe;
            },
            close() {
                if (disposed) return;
                disposed = true;
                for (const stop of disposers) stop();
                if (!entry || accounts.get(name) !== entry || --entry.refs) return;
                entry.timer = setTimeout(() => retire(entry), idleMs);
                entry.timer.unref();
            }
        };
    }

    return {
        bind,
        claimPrimary(input) {
            primaryClaim = nameOf(input);
            const existing = accounts.get(primaryClaim);
            if (existing) retire(existing);
        },
        releasePrimary() { primaryClaim = ''; },
        close() {
            closed = true;
            for (const entry of accounts.values()) retire(entry);
        }
    };
}

module.exports = { createAccountLiveRouter };
