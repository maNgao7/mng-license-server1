'use strict';
const { createActions } = require('./lib/actions.cjs');
const { createLive, username } = require('./lib/live.cjs');
const { installed } = require('./lib/dependencies.cjs');
const MAX_BUFFER = 256 * 1024;
function portFrom(value = 21984) {
  if (!/^\d+$/.test(String(value)) || !Number.isInteger(Number(value)) || Number(value) < 1 || Number(value) > 65535)
    throw new Error('BALLOON_BRIDGE_PORT must be an integer from 1 to 65535.');
  return Number(value);
}
async function createBridge({ port, env = process.env, liveOptions = {}, maxReceipts, WebSocketServer } = {}) {
  WebSocketServer ||= require(installed('ws', env)).WebSocketServer;
  const actions = createActions({ maxReceipts });
  let socket, closed = false;
  const server = new WebSocketServer({ host: '127.0.0.1', port: port === 0 ? 0 : portFrom(port ?? env.BALLOON_BRIDGE_PORT ?? 21984),
    maxPayload: 16384, perMessageDeflate: false,
    verifyClient(info) {
      if (!['127.0.0.1', '::ffff:127.0.0.1'].includes(info.req.socket.remoteAddress)) return false;
      if (info.req.url !== '/') return false;
      if (!info.origin) return true; // Godot's native client sends no browser Origin.
      try { const origin = new URL(info.origin); return ['http:', 'https:'].includes(origin.protocol)
        && ['127.0.0.1', 'localhost', '[::1]'].includes(origin.hostname); } catch { return false; }
    }
  });
  function send(value) {
    if (!socket || socket.readyState !== 1) return;
    const target = socket;
    if (target.bufferedAmount > MAX_BUFFER) {
      live.stop(false); target.close(1013, 'Game backlog exceeded; reconnect explicitly.');
      return;
    }
    target.send(JSON.stringify(value), error => {
      if (error && socket === target) { live.stop(false); target.terminate(); }
    });
  }
  function interaction(type, payload, context) {
    try { const action = actions.ingestInteraction(type, payload, context); if (action) send(action); }
    catch (error) { live.stop(false); send({ type: 'status', status: 'error', message: error.message }); }
  }
  const live = createLive({ ...liveOptions, env,
    onStatus(value) {
      if (value.status === 'connected') actions.confirmRoom(value);
      send({ type: 'status', status: value.status, message: String(value.message || '').slice(0, 512) });
    },
    onGifts(gifts) { send({ type: 'gifts', gifts }); },
    onLike(payload, context) { interaction('like', payload, context); },
    onFollow(payload, context) { interaction('follow', payload, context); },
    onGift(payload, context) {
      try { const action = actions.ingest(payload, context); if (action) send(action); }
      catch (error) { live.stop(false); send({ type: 'status', status: 'error', message: error.message }); }
    }
  });
  server.on('connection', peer => {
    if (closed || socket) {
      peer.send(JSON.stringify({ type: 'status', status: 'error', message: 'One game client is already attached.' }));
      peer.close(1008, 'One game client only'); return;
    }
    socket = peer;
    send({ type: 'status', status: 'disconnected', message: 'Waiting for an explicit connect request.' });
    send({ type: 'gifts', gifts: [] });
    peer.on('error', () => {});
    peer.on('close', () => {
      if (socket !== peer) return;
      live.stop(); actions.clearRules({ preserveProgress: true }); socket = undefined;
    });
    peer.on('message', (bytes, binary) => {
      if (socket !== peer || closed) return;
      try {
        if (binary) throw new Error('Use JSON text messages.');
        const message = JSON.parse(bytes.toString('utf8'));
        if (!message || typeof message !== 'object' || Array.isArray(message)) throw new Error('Expected a JSON object.');
        if (message.type === 'configure') {
          const count = actions.configure(message.rules, message.interactions);
          const summary = message.interactions !== undefined || actions.interactionCount
            ? ` ${actions.interactionCount} interactions enabled.` : '';
          send({ type: 'status', status: live.status().status, message: `${count} gift rules applied.${summary}` });
        } else if (message.type === 'connect') {
          const name = username(message.username);
          void live.start(name).catch(() => send({ type: 'status', status: 'error', message: 'LIVE connect failed.' }));
        } else if (message.type === 'disconnect') live.stop();
        else throw new Error('Unknown message type. Expected connect, disconnect or configure.');
      } catch (error) { send({ type: 'status', status: 'error', message: error.message.slice(0, 512) }); }
    });
  });
  await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
  return { url: `ws://127.0.0.1:${server.address().port}`, address: () => server.address(),
    async close() {
      if (closed) return;
      closed = true; live.close(); actions.clearRules();
      for (const peer of server.clients) peer.terminate();
      await new Promise(resolve => server.close(resolve));
    } };
}
if (require.main === module) {
  createBridge().then(bridge => {
    process.stdout.write(`Balloon House bridge listening at ${bridge.url}; LIVE disconnected.\n`);
    const close = () => { void bridge.close().then(() => { process.exitCode = 0; }); };
    process.once('SIGINT', close); process.once('SIGTERM', close);
  }).catch(error => { process.stderr.write(`Balloon House bridge: ${error.message}\n`); process.exitCode = 1; });
}
module.exports = { createBridge, portFrom, MAX_BUFFER };
