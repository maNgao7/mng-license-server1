'use strict';

// Offline only: syntax/static routing plus pure action normalization.
// Never import live.cjs or create a connection, process, inbox or game command.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const project = path.resolve(__dirname, '..');
const bridge = path.join(project, 'bridge');
const { createActions, validateRules } = require('../bridge/lib/actions.cjs');
let checks = 0;

function check(name, fn) {
  fn();
  checks++;
  console.log(`PASS ${name}`);
}

const context = { username: 'offline_owner', roomId: '123456789', meta: { source: 'live' } };
const gift = (eventId, repeatCount = 1, extra = {}) => ({
  eventId, giftId: '1', giftType: 0, repeatCount,
  uniqueId: 'offline_viewer', nickname: 'Offline viewer', ...extra
});

try {
  const files = ['lib', 'runtime'].flatMap(dir => fs.readdirSync(path.join(bridge, dir))
    .filter(name => name.endsWith('.cjs')).map(name => path.join(bridge, dir, name)));
  check(`syntax of ${files.length} bridge modules`, () => {
    assert.ok(files.length > 0);
    for (const file of files) {
      const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8', timeout: 10000, windowsHide: true });
      if (result.error) throw result.error;
      assert.equal(result.status, 0, `${path.relative(project, file)}: ${result.stderr || result.stdout}`);
    }
  });

  // The optional file is ast-grep's parsed C# equality nodes, not a text grep.
  const routesFile = process.argv[2];
  if (routesFile) {
    check('bridge actions have native dispatch comparisons (static only)', () => {
      const bytes = fs.readFileSync(routesFile);
      const encoding = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf16le' : 'utf8';
      const nodes = JSON.parse(bytes.toString(encoding).replace(/^\uFEFF/, ''));
      const native = new Set(nodes.map(node => JSON.parse(node.text.split('==')[1].trim())));
      for (const action of ['plant', 'collect', 'upgrade_tool', 'downgrade_tool', 'helper_timed', 'big_helper_timed', 'creature', 'plant_creature']) {
        assert.equal(validateRules([{ giftId: '1', action, amount: 1 }]).get('1').action, action);
        assert.ok(native.has(action), `No native action comparison for ${action}`);
      }
    });
  } else {
    console.log('SKIP native dispatch AST check: ast-grep unavailable');
  }

  check('binding validation rejects unsafe amounts, duplicate gifts and unknown actions', () => {
    for (const rule of [
      { giftId: '1', action: 'plant', amount: 0 },
      { giftId: '1', action: 'collect', amount: 1000001 },
      { giftId: '1', action: 'collect', amount: 1.5 },
      { giftId: '1', action: 'helper_timed', amount: 3601 },
      { giftId: '1', action: 'sell', amount: 2 },
      { giftId: '0', action: 'plant', amount: 1 },
      { giftId: '1', action: 'unknown', amount: 1 }
    ]) assert.throws(() => validateRules([rule]));
    assert.throws(() => validateRules([
      { giftId: '1', action: 'plant', amount: 1 },
      { giftId: '01', action: 'collect', amount: 1 }
    ]));
  });

  check('duplicate gifts and cumulative combo finals apply only new increments', () => {
    const actions = createActions();
    actions.configure([{ giftId: '1', action: 'plant', amount: 3 }]);
    const first = actions.ingest(gift('single'), context);
    assert.equal(first.amount, 3);
    assert.equal(actions.ingest(gift('single'), context), null);
    const combo = count => gift(`combo-${count}`, count, { giftType: 1, groupId: 'combo', repeatEnd: false });
    const start = actions.ingest(combo(2), context);
    const increment = actions.ingest(combo(5), context);
    assert.equal(start.amount, 6);
    assert.equal(increment.amount, 9);
    assert.notEqual(start.id, increment.id);
    assert.equal(actions.ingest({ ...combo(5), eventId: 'final', repeatEnd: true }, context), null);
    assert.equal(actions.ingest(combo(3), context), null);
  });

  check('historical and synthetic packets cannot consume a real event ID', () => {
    const actions = createActions();
    actions.configure([{ giftId: '1', action: 'collect', amount: 2 }]);
    for (const flag of ['historical', 'replay', 'isTest', 'synthetic'])
      assert.equal(actions.ingest(gift('filtered', 1, { [flag]: true }), context), null);
    assert.equal(actions.ingest(gift('filtered'), { ...context, meta: { source: 'test' } }), null);
    assert.equal(actions.receiptCount, 0);
    assert.equal(actions.ingest(gift('filtered'), context).amount, 2);
  });

  check('unassigned gifts stay consumed after a rule is added', () => {
    const actions = createActions();
    assert.equal(actions.ingest(gift('unassigned'), context), null);
    actions.configure([{ giftId: '1', action: 'plant', amount: 10 }]);
    assert.equal(actions.ingest(gift('unassigned'), context), null);
    assert.equal(actions.ingest(gift('fresh'), context).amount, 10);
  });

  check('receipt capacity fails closed without evicting earlier receipts', () => {
    const actions = createActions({ maxReceipts: 1 });
    actions.configure([{ giftId: '1', action: 'collect', amount: 1 }]);
    assert.equal(actions.ingest(gift('first'), context).amount, 1);
    assert.throws(() => actions.ingest(gift('second'), context), /capacity/);
    assert.equal(actions.ingest(gift('first'), context), null);
    assert.equal(actions.receiptCount, 1);
  });

  console.log(`CARROT_BRIDGE checks=${checks}; offline/static only; no native or LIVE execution`);
} catch (error) {
  console.error(error.stack || error);
  process.exitCode = 1;
}
