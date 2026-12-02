'use strict';
const { spawn } = require('node:child_process');
const { EventEmitter } = require('node:events');
const { once } = require('node:events');
const path = require('node:path');
const { createBridge } = require('../bridge/server.cjs');

async function main() {
  let factories = 0;
  class FixtureLive extends EventEmitter {
    constructor() { super(); this.timers = []; }
    async connect() {
      this.isConnected = true;
      const combo = count => ({ giftId: 5655, giftType: 1, groupId: 'ui-combo',
        repeatCount: count, msgId: 'combo-' + count, repeatEnd: count === 100 });
      const packets = [combo(1), combo(30), combo(50), combo(100), combo(100),
        { giftId: 5269, repeatCount: 3, msgId: 'pop-three' },
        { giftId: 6064, repeatCount: 3, msgId: 'up-three' },
        { giftId: 6247, repeatCount: 2, msgId: 'down-two' },
        { giftId: 5593, repeatCount: 1, msgId: 'add-one-hundred' },
        { giftId: 5827, repeatCount: 1, msgId: 'add-one-thousand' }];
      packets.forEach((packet, index) => this.timers.push(setTimeout(() => {
        this.emit('gift', { giftType: 0, user: { userId: '123456', uniqueId: 'fixture_sender' }, ...packet });
      }, 400 + 75*index)));
      return { roomId: '700001', isConnected: true };
    }
    disconnect() { this.isConnected = false; this.timers.forEach(clearTimeout); }
  }
  const bridge = await createBridge({ port: 0, liveOptions: {
    ownerGuard: async () => [], createConnection: async () => { factories++; return new FixtureLive(); }
  } });
  let child, watchdog;
  try {
    child = spawn('D:/TikMnG-GitHub-Araclari/runtime/godot-4.7.2/Godot_v4.7.2-stable_win64_console.exe',
      ['--headless', '--path', path.resolve(__dirname, '..'), '--script', 'res://tests/ui_flow.gd'], {
      env: { ...process.env, BALLOON_BRIDGE_PORT: String(bridge.address().port) }, stdio: ['ignore', 'pipe', 'pipe']
    });
    let output = '';
    child.stdout.on('data', chunk => { output += chunk; });
    child.stderr.on('data', chunk => { output += chunk; });
    watchdog = setTimeout(() => child.kill(), 20000);
    const [code] = await once(child, 'exit');
    process.stdout.write(output);
    if (code !== 0 || /SCRIPT ERROR:|^ERROR:/m.test(output) || factories !== 2 || !output.includes('"passed":true'))
      throw new Error('Godot UI/bridge flow failed. Factories=' + factories);
  } finally {
    clearTimeout(watchdog);
    if (child && child.exitCode === null) child.kill();
    await bridge.close();
  }
}
main().catch(error => { process.stderr.write(error.stack + '\n'); process.exitCode = 1; });
