export function createLicenseLedger({ read, write, checkpoint, scheduleBackup, prepare, isConflict }) {
    let queue = Promise.resolve();
    let staging = false;

    function transact(operation) {
        const result = queue.then(async () => {
            for (let attempt = 0; ; attempt++) {
                await prepare?.();
                const previous = read();
                const draft = structuredClone(previous);
                let reply;
                let updated;
                write(draft);
                staging = true;
                try {
                    reply = operation();
                    if (reply && typeof reply.then === "function") {
                        throw new Error("License changes must be staged synchronously.");
                    }
                    updated = read();
                } finally {
                    staging = false;
                    write(previous);
                }

                try {
                    if (accessState(updated) !== accessState(previous)) {
                        await checkpoint(updated, () => write(updated));
                    } else if (JSON.stringify(updated) !== JSON.stringify(previous)) {
                        write(updated);
                        scheduleBackup();
                    }
                } catch (error) {
                    // A rejected revision can be reapplied to a freshly verified
                    // snapshot. An uncertain or unavailable write is never replayed.
                    if (attempt < 2 && isConflict?.(error)) continue;
                    throw error;
                }
                return reply;
            }
        });
        queue = result.catch(() => {});
        return result;
    }

    return { transact, isStaging: () => staging };
}

function accessState({ licenses, blacklist, shopierOrders, shopierCheckouts }) {
    return JSON.stringify([licenses, blacklist, shopierOrders, shopierCheckouts], (key, value) =>
        key === "son_kontrol" || key === "giris_sayisi" ? undefined : value);
}
