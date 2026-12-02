'use strict';
const { spawn } = require('node:child_process');
const { EventEmitter, once } = require('node:events');
const path = require('node:path');
const { createBridge } = require('../bridge/server.cjs');

(async () => {
    let factories = 0;
    class FixtureLive extends EventEmitter {
        constructor() { super(); this.timers = []; }
        async connect() {
            this.isConnected = true;
            const user = { userId: '123456', uniqueId: 'fixture_sender', nickname: 'Fixture' };
            const packets = [['like', { msgId: 'likes-nine', likeCount: 9 }], ['like', { msgId: 'likes-one', likeCount: 1 }], ['like', { msgId: 'likes-one', likeCount: 1 }], ['like', { msgId: 'likes-twenty-five', likeCount: 25 }], ['follow', { msgId: 'follow-once' }], ['follow', { msgId: 'follow-duplicate' }]];
            packets.forEach(([type, data], index) => this.timers.push(setTimeout(() => this.emit(type, { user, ...data }), 400 + index * 85)));
            return { roomId: '700001', isConnected: true };
        }
        disconnect() { this.isConnected = false; this.timers.forEach(clearTimeout); }
    }
    const bridge = await createBridge({ port: 0, liveOptions: { ownerGuard: async () => [], createConnection: async () => { factories++; return new FixtureLive(); } } });
    let child, watchdog;
    try {
        child = spawn('D:/TikMnG-GitHub-Araclari/runtime/godot-4.7.2/Godot_v4.7.2-stable_win64_console.exe', ['--headless', '--path', path.resolve(__dirname, '..'), '--script', 'res://tests/engagement_flow.gd'], { env: { ...process.env, BALLOON_BRIDGE_PORT: String(bridge.address().port) }, stdio: ['ignore', 'pipe', 'pipe'] });
        let output = '';
        child.stdout.on('data', chunk => { output += chunk; });
        child.stderr.on('data', chunk => { output += chunk; });
        watchdog = setTimeout(() => child.kill(), 15000);
        const [code] = await once(child, 'exit');
        process.stdout.write(output);
        if (code !== 0 || /SCRIPT ERROR:|^ERROR:/m.test(output) || factories !== 2 || !output.includes('"passed":true')) throw Error('Godot engagement bridge regression failed, factories=' + factories);
    } finally {
        clearTimeout(watchdog);
        if (child && child.exitCode === null) child.kill();
        await bridge.close();
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
