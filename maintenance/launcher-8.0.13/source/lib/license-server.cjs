'use strict';

const fs = require('node:fs');
const path = require('node:path');

const DEFAULT_LICENSE_SERVER = 'https://mng-license-server1.onrender.com';

function normalizeServer(value) {
    if (typeof value !== 'string') return '';
    const text = value.trim(); // Includes a UTF-8 BOM in Windows text files.
    if (!/^https?:\/\//i.test(text) || /[\s\x00-\x1f\x7f\\]/.test(text)) return '';
    try {
        const url = new URL(text);
        // A server base cannot carry credentials, a query or a fragment.
        if (!url.hostname || url.username || url.password || url.search || url.hash) return '';
        return url.href.replace(/\/+$/, '');
    } catch { return ''; }
}

function resolveLicenseServer({ env = process.env, resourcesPath = process.resourcesPath,
    appPath = path.resolve(__dirname, '..'), cwd = process.cwd(), userDataPath,
    readFile = file => fs.readFileSync(file, 'utf8') } = {}) {
    const override = normalizeServer(env?.MNG_LICENSE_SERVER);
    if (override) return override;
    // Preserve the existing file precedence; resolve on every call so an
    // external resources file can repair an already installed launcher.
    for (const directory of [resourcesPath, appPath, cwd, userDataPath]) {
        if (typeof directory !== 'string' || !directory.trim()) continue;
        try {
            const server = normalizeServer(readFile(path.join(directory, 'license-server.txt')));
            if (server) return server;
        } catch { /* Missing/unreadable configuration uses the next source. */ }
    }
    return DEFAULT_LICENSE_SERVER;
}

module.exports = { DEFAULT_LICENSE_SERVER, resolveLicenseServer };
