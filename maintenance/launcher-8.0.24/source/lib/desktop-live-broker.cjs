'use strict';

const fs = require('node:fs').promises;
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { createGameLiveServer } = require('./game-live-server.cjs');

async function publishDesktopLiveBroker({ appData, bindAccount, getSelection, getGifts }) {
    const root = path.join(appData, 'TikMnG-Live-Broker');
    const file = path.join(root, 'endpoint-v1.json');
    const temp = path.join(root, randomUUID() + '.tmp');
    await fs.mkdir(root, { recursive: true, mode: 0o700 });
    const stat = await fs.lstat(root);
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error('Invalid LIVE broker directory.');
    const server = await createGameLiveServer({ bindAccount, getSelection, getGifts });
    try {
        await fs.writeFile(temp, JSON.stringify({ schema: 1, pid: process.pid, url: server.url, token: server.token }),
            { flag: 'wx', mode: 0o600 });
        await fs.rename(temp, file);
    } catch (error) {
        await fs.unlink(temp).catch(() => {});
        await server.close();
        throw error;
    }
    return {
        async close() {
            await server.close();
            try {
                const current = await fs.readFile(file, 'utf8');
                if (JSON.parse(current).token === server.token) await fs.unlink(file);
            } catch {}
        }
    };
}

module.exports = { publishDesktopLiveBroker };
