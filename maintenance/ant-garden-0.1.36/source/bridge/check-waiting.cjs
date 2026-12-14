'use strict';
const assert = require('node:assert/strict');
const { createActions } = require('./lib/actions.cjs');
const actions = createActions();
actions.configure([{ giftId: '5655', action: 'plant', amount: 12000000 }]);
const context = { username: 'host', roomId: '123' };
actions.confirmRoom(context);
const gift = { common: { msgId: 'waiting-gift' }, giftId: 5655, repeatCount: 2,
  user: { uniqueId: 'viewer', nickname: 'Viewer', id: '777' } };
const action = actions.ingest(gift, context);
assert.equal(action.amount, 24000000);
assert.equal(actions.ingest(gift, context), null);
assert.equal(actions.ingest({ ...gift, common: { msgId: 'another-waiting-gift' } }, context).amount, 24000000);
console.log('PASS: multi-million gift amounts survive normalization and duplicates do not enqueue twice');
