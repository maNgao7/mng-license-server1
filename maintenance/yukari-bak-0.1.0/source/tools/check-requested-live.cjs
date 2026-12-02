'use strict';
// Explicit user-requested read/interaction probe; no persistent bindings.
const fs = require('node:fs');
const path = require('node:path');
const { createBridge } = require('../bridge/server.cjs');
const { installed } = require('../bridge/lib/dependencies.cjs');
const WebSocket = require(installed('ws', process.env));
(async () => {
  const bridge = await createBridge({ port: 0 });
  const socket = new WebSocket(bridge.url);
  const result = { account: 'sloxy425', realLive: true, connected: false, catalogs: 0, giftRules: 0, actions: {}, quantities: {}, statuses: [], startedAt: new Date().toISOString() };
  const done = new Promise(resolve => setTimeout(resolve, 50000));
  socket.on('open', () => {
    socket.send(JSON.stringify({ type: 'configure', rules: [], interactions: { like: { enabled: true, threshold: 100, action: 'pop_balloons', amount: 1 }, follow: { enabled: true, action: 'add_balloons', amount: 10 } } }));
    socket.send(JSON.stringify({ type: 'connect', username: result.account }));
  });
  socket.on('error', e => result.statuses.push({ status: 'socket-error', message: e.message.slice(0, 150) }));
  socket.on('message', bytes => {
    const message = JSON.parse(bytes);
    if (message.type === 'status') {
      result.connected ||= message.status === 'connected';
      result.statuses.push({ status: message.status, message: message.message });
      process.stdout.write(JSON.stringify({ liveStatus: message.status, message: message.message }) + '\n');
    }
    if (message.type === 'gifts' && message.gifts.length && !result.catalogs) {
      result.catalogs = message.gifts.length;
      // Temporary local test map. No account settings or files are changed.
      const gifts = [...new Map(message.gifts.map(g => [String(g.id), g])).values()].filter(g => Number(g.coins) > 0 && Number(g.coins) <= 100);
      const rules = gifts.map((g, i) => ({ giftId: String(g.id), action: i % 2 ? 'pop_balloons' : 'add_balloons', amount: i % 2 ? 20 : 10 }));
      result.giftRules = rules.length;
      socket.send(JSON.stringify({ type: 'configure', rules, interactions: { like: { enabled: true, threshold: 100, action: 'pop_balloons', amount: 1 }, follow: { enabled: true, action: 'add_balloons', amount: 10 } } }));
    }
    if (message.type === 'action') {
      const source = message.presentation?.source || 'unknown';
      result.actions[source] = (result.actions[source] || 0) + 1;
      result.quantities[source] = (result.quantities[source] || 0) + message.amount;
    }
  });
  await done;
  if (socket.readyState === 1) socket.send(JSON.stringify({ type: 'disconnect' }));
  socket.close();
  await bridge.close();
  result.finishedAt = new Date().toISOString();
  const target = path.join(__dirname, '../qa/requested-live-sloxy425.json');
  fs.writeFileSync(target, JSON.stringify(result, null, 2));
  process.stdout.write(JSON.stringify({ connected: result.connected, catalogs: result.catalogs, actions: result.actions, quantities: result.quantities }) + '\n');
})().catch(e => { console.error(e.message); process.exitCode = 1; });
