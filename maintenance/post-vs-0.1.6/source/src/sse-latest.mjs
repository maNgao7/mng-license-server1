// State messages are complete snapshots. A slow browser gets the latest one
// on drain, rather than an unbounded backlog of obsolete frames.
export function latestStateWriter(response) {
  let blocked = false, pending, closed = false;
  function send(message) {
    if (closed || response.destroyed || response.writableEnded) return;
    if (blocked) { pending = message; return; }
    try { blocked = !response.write(message); } catch { close(); }
  }
  function drain() {
    blocked = false;
    if (pending !== undefined) {
      const message = pending;
      pending = undefined;
      send(message);
    }
  }
  function heartbeat() { if (!blocked) send(': ping\n\n'); }
  function close() {
    closed = true;
    pending = undefined;
    response.removeListener('drain', drain);
    response.removeListener('close', close);
  }
  response.on('drain', drain);
  response.once('close', close);
  return { send, heartbeat, close };
}
