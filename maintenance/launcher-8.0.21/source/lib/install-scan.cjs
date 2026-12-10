'use strict';
const path = require('node:path');
const { Worker, workerData, parentPort, isMainThread } = require('node:worker_threads');

function inspect(options) {
    const { createGameLibrary } = require('./game-library.cjs');
    const paths = require('./install-paths.cjs');
    const fs = require('node:fs');
    const { definitions, versions, root } = options;
    const library = createGameLibrary({ root, definitions,
        resolveLegacy(id) {
            if (options.preview) return null;
            if (id !== 'gelene-gecene') return paths.resolveLegacy(id, options);
            const base = paths.findUnturned(options.savedUnturned);
            return base ? path.join(base, 'Modules/UnturnedModEdition') : null;
        },
        validate: (dir, id) => id === 'gelene-gecene' ? fs.existsSync(path.join(dir, 'UnturnedModEdition.dll')) : paths.validate(dir, id, definitions),
        getPackage: id => ({ version: versions[id] })
    });
    const last = new Set(['caahr', 'gelene-gecene']);
    const ids = Object.keys(definitions).sort((a,b) => Number(last.has(a)) - Number(last.has(b)));
    for (const id of ids) {
        let state;
        try {
            state = library.state(id);
            if (id === 'caahr' && state.installed) state.installedVersion = require('./native-game.cjs').voiceDrivingVersion(state.path) || state.installedVersion;
        } catch { state = { installed: false, installationError: true }; }
        parentPort.postMessage({ id, state });
    }
}

function scan(options, onResult) {
    return new Promise((resolve,reject) => {
        const worker = new Worker('require(require("node:worker_threads").workerData.entry)', {
            eval: true, workerData: { entry: __filename, options }
        });
        const results = {};
        const timer = setTimeout(() => { void worker.terminate(); reject(new Error('Kurulum kontrolü zaman aşımına uğradı.')); }, 45000);
        worker.on('message', ({id,state}) => { results[id] = state; onResult(id,state); });
        worker.once('error', reject);
        worker.once('exit', code => {
            clearTimeout(timer);
            if (code === 0) resolve(results);
            else reject(new Error('Kurulum kontrolü tamamlanamadı.'));
        });
        worker.unref();
    });
}
if (!isMainThread && workerData?.entry === __filename) inspect(workerData.options);
module.exports = { scan };
