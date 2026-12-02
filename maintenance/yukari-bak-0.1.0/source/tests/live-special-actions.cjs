'use strict';
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const path = require('node:path');
const fs = require('node:fs');
const { createBridge } = require('../bridge/server.cjs');
const { installed } = require('../bridge/lib/dependencies.cjs');
const { WebSocketServer } = require(installed('ws'));
const delivered = {};
let status = 'disconnected';
class ObservedServer extends WebSocketServer {
  constructor(options) {
    super(options);
    this.on('connection', peer => {
      const original = peer.send.bind(peer);
      peer.send = (text, ...args) => {
        try {
          const packet = JSON.parse(String(text));
          if (packet.type === 'action') delivered[packet.action] = (delivered[packet.action] || 0) + 1;
          if (packet.type === 'status') status = packet.status;
        } catch {}
        return original(text, ...args);
      };
    });
  }
}
(async () => {
  const bridge = await createBridge({ port: 0, WebSocketServer: ObservedServer });
  let child, watchdog;
  try {
    child = spawn('D:/TikMnG-GitHub-Araclari/runtime/godot-4.7.2/Godot_v4.7.2-stable_win64_console.exe',
      ['--headless','--path',path.resolve(__dirname,'..'),'--script',process.env.BALLOON_LIVE_FOCUS ? 'res://tests/live_focused_actions.gd':process.env.BALLOON_LIVE_ROTATE ? 'res://tests/live_rotated_actions.gd':'res://tests/live_special_actions.gd'],
      {env:{...process.env,BALLOON_BRIDGE_PORT:String(bridge.address().port),BALLOON_QA_LIVE_USER:'thecadyxd'},stdio:['ignore','pipe','pipe']});
    let output = '';
    child.stdout.on('data', chunk => { output += chunk; });
    child.stderr.on('data', chunk => { output += chunk; });
    watchdog = setTimeout(() => child.kill(),95000);
    const [code] = await once(child,'exit');
    const line = output.split(/\r?\n/).find(v => v.startsWith('BALLOON_SPECIAL_LIVE '));
    const report = { account:'thecadyxd',deliveredByAction:delivered,lastBridgeStatus:status,exitCode:code,
      result:line ? JSON.parse(line.slice('BALLOON_SPECIAL_LIVE '.length)) : null,
      runtimeErrors:/SCRIPT ERROR:|^ERROR:/m.test(output),syntheticEventsInjected:0 };
    fs.writeFileSync(path.resolve(__dirname,process.env.BALLOON_LIVE_FOCUS ? '../qa/special-live-focused.json':process.env.BALLOON_LIVE_ROTATE ? '../qa/special-live-rotated.json':'../qa/special-live.json'),JSON.stringify(report,null,2)+'\n');
    // No raw gifts, tokens, participant names or CDN URLs are logged.
    if (!line || report.runtimeErrors) process.stdout.write(output);
    process.stdout.write(JSON.stringify(report)+'\n');
    process.exitCode=code===0 && !report.runtimeErrors ? 0:1;
  } finally {
    clearTimeout(watchdog);
    if(child && child.exitCode===null) child.kill();
    await bridge.close();
  }
})().catch(error => { console.error(error.message);process.exitCode=1; });
