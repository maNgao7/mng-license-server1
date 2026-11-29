'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createHediyeBoxLive, sharedModules } = require('../src/live-client.cjs');

const shared = sharedModules();
const flush = () => new Promise(resolve => setImmediate(resolve));
const state = events => ({ schemaVersion: 1, sessionId: 'latency-room',
  status: { status: 'connected', username: 'tester' }, events });

function controlledTimers() {
  const pending = new Map();
  return {
    pending,
    setTimeout(fn, delay) { pending.set(fn, delay); return fn; },
    clearTimeout(fn) { pending.delete(fn); },
    delay() {
      assert.equal(pending.size, 1, 'one scheduled poll, never overlapping requests');
      return [...pending.values()][0];
    },
    async tick(expectedDelay) {
      assert.equal(this.delay(), expectedDelay);
      const fn = [...pending.keys()][0];
      pending.delete(fn);
      fn();
      await flush();
    },
  };
}

const deliveryRow = index => ({ seq: index + 2, value: {
  type: index % 2 ? 'like' : 'gift', eventId: `delivery-${index}`,
  userId: '123', uniqueId: 'tester', giftId: '5655', diamondCount: 1,
  count: index + 1, likeCount: index + 1,
} });

for (const [kind, pageSize] of [['owner', 250], ['forza', 100]]) {
  test(`${kind}: 1001 journal events drain once in order through yielding timers, without waiting for portraits`, async t => {
    const timers = controlledTimers(), delivered = [], eventIds = [], routes = [];
    const rows = Array.from({ length: 1001 }, (_, index) => deliveryRow(index));
    const follow = { seq: 1, value: { type: 'follow', eventId: 'join', userId: '123',
      uniqueId: 'tester', bestPortraitUrl: '/portrait/tester' } };
    let stateRequests = 0, portraitRequests = 0, portraitCallbacks = 0, followed = 0;
    let releasePortrait;
    const portraitPending = new Promise(resolve => { releasePortrait = resolve; });
    const record = type => event => {
      delivered.push([type, type === 'gift' ? event.repeatCount : event.likeCount]);
      eventIds.push(event.eventId);
    };
    const live = createHediyeBoxLive({ env: {}, timers,
      onGiftRaw: record('gift'), onLike: record('like'), onFollow: () => { followed++; },
      onPortrait: () => { portraitCallbacks++; },
      createConnection: async () => { throw new Error('Journal delivery must not create an SDK socket'); },
      shared: { ...shared, ownerFromEnvironment: () => ({ kind }),
        async requestJSON(_base, route) {
          if (route === '/connect') return {};
          if (route === '/portrait/tester') { portraitRequests++; return portraitPending; }
          routes.push(route);
          stateRequests++;
          if (stateRequests === 1) return state([]); // Establish the live baseline.
          if (stateRequests === 2) return state([follow]);
          const page = stateRequests - 3;
          if (page < Math.ceil(rows.length / pageSize)) return state(rows.slice(page * pageSize, (page + 1) * pageSize));
          if (page === Math.ceil(rows.length / pageSize)) return state([rows.at(-1)]); // Repeated cursor row.
          return state([]);
        },
      },
    });
    t.after(async () => { live.close(); releasePortrait(null); await flush(); });

    await live.start('tester');
    await flush();
    assert.equal(timers.delay(), 100, 'an empty page keeps the idle polling interval');
    await timers.tick(100);
    assert.equal(followed, 1);
    assert.equal(portraitRequests, kind === 'owner' ? 1 : 0);
    assert.equal(portraitCallbacks, 0);
    assert.equal(timers.delay(), 100, 'a short page keeps the idle polling interval');

    const pageCount = Math.ceil(rows.length / pageSize);
    for (let page = 0; page < pageCount; page++) {
      await timers.tick(page === 0 ? 100 : 0);
      const expected = Math.min((page + 1) * pageSize, rows.length);
      assert.equal(delivered.length, expected);
      assert.equal(stateRequests, page + 3, 'the next page waits for a timer turn');
      assert.equal(timers.delay(), expected < rows.length ? 0 : 100,
        'full pages yield with setTimeout(0); the final short page returns to 100 ms');
    }
    assert.deepEqual(delivered, rows.map(row => [row.value.type, row.value.count]));
    assert.equal(new Set(eventIds).size, 1001);
    assert.equal(portraitCallbacks, 0, 'all events arrived while the portrait remained unresolved');
    assert.match(routes[2], /after=1(?:&|$)/);

    await timers.tick(100); // An already delivered journal row cannot be delivered twice.
    assert.equal(delivered.length, 1001);
    assert.match(routes.at(-1), /after=1002(?:&|$)/);
    await timers.tick(100); // The next page is empty.
    assert.equal(timers.delay(), 100);
    const retiredPoll = [...timers.pending.keys()][0], requestsBeforeClose = stateRequests;
    live.close();
    assert.equal(timers.pending.size, 0);
    retiredPoll(); // Even a callback already queued before close cannot poll again.
    releasePortrait(null);
    await flush();
    assert.equal(stateRequests, requestsBeforeClose);
    assert.equal(portraitCallbacks, 0);
    assert.equal(timers.pending.size, 0);
  });
}

test('closing during an owner request discards its late events and never schedules another poll', async t => {
  const timers = controlledTimers();
  let requests = 0, delivered = 0, resolvePage;
  const pendingPage = new Promise(resolve => { resolvePage = resolve; });
  const live = createHediyeBoxLive({ env: {}, timers, onGiftRaw: () => { delivered++; },
    shared: { ...shared, ownerFromEnvironment: () => ({ kind: 'owner' }),
      async requestJSON(_base, route) {
        if (route === '/connect') return {};
        return ++requests === 1 ? state([]) : pendingPage;
      },
    },
  });
  t.after(() => live.close());
  await live.start('tester');
  await flush();
  await timers.tick(100);
  assert.equal(requests, 2);
  assert.equal(timers.pending.size, 0, 'an unresolved request has no overlapping poll');
  live.close();
  resolvePage(state([deliveryRow(0)]));
  await flush();
  assert.equal(delivered, 0);
  assert.equal(timers.pending.size, 0);
  assert.equal(requests, 2);
});

for (const [kind, pageSize] of [['owner',250],['forza',100]]) {
  test(`${kind}: a repeated full page cannot become a zero-delay request loop`, async t => {
    const timers=controlledTimers();let reads=0,delivered=0;
    const rows=Array.from({length:pageSize},(_,i)=>deliveryRow(i));
    const live=createHediyeBoxLive({env:{},timers,onGiftRaw:()=>delivered++,onLike:()=>delivered++,
      shared:{...shared,ownerFromEnvironment:()=>({kind}),async requestJSON(_base,route){
        if(route==='/connect')return{};
        return state(++reads===1?[]:rows);
      }}});
    t.after(()=>live.close());await live.start('tester');await flush();
    await timers.tick(100);assert.equal(delivered,pageSize);assert.equal(timers.delay(),0);
    await timers.tick(0);assert.equal(delivered,pageSize);assert.equal(timers.delay(),100);
    await timers.tick(100);assert.equal(delivered,pageSize);assert.equal(timers.delay(),100);
  });
}
