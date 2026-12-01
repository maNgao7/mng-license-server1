'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../spectator/renderer.js'), 'utf8');
const script = source.slice(source.indexOf('  function setPortrait('), source.indexOf('  function renderQueue('));

test('HUD image failures retry with backoff instead of every state frame, and stop after the bounded budget', () => {
  const timers = new Map(), delays = [];
  const setPortrait = vm.runInNewContext(script + '\nsetPortrait', {
    portraitUrls: profile => profile?.urls || [],
    setTimeout(fn, delay) { timers.set(fn, delay); delays.push(delay); return fn; },
    clearTimeout(fn) { timers.delete(fn); },
  });
  const img = { dataset: {}, removeAttribute() {} }, person = { urls: ['https://p16.tiktokcdn.com/a.jpg'] };
  setPortrait(img, person);
  for (let retry = 0; retry < 4; retry++) {
    img.onerror();
    for (let frame = 0; frame < 100; frame++) setPortrait(img, person);
    assert.equal(timers.size, retry < 3 ? 1 : 0);
    if (retry < 3) { const fn = [...timers.keys()][0]; timers.delete(fn); fn(); }
  }
  assert.deepEqual(delays, [1000, 2000, 4000]);
  assert.equal(img.hidden, true);
  setPortrait(img, { urls: ['file:///newer-portrait.png'] });
  assert.equal(img.src, 'file:///newer-portrait.png');
  assert.equal(img.hidden, false);
});

test('a retired retry cannot restore the previous fighter image after a corner changes', () => {
  let timer;
  const setPortrait = vm.runInNewContext(script + '\nsetPortrait', {
    portraitUrls: p => p?.urls || [], setTimeout(fn) { timer = fn; return fn; }, clearTimeout() {},
  });
  const img = { dataset: {}, removeAttribute() {} };
  setPortrait(img, { urls: ['https://p16.tiktokcdn.com/old.jpg'] });
  img.onerror(); const retired = timer;
  setPortrait(img, { urls: ['https://p16.tiktokcdn.com/new.jpg'] });
  retired(); assert.equal(img.src, 'https://p16.tiktokcdn.com/new.jpg');
});
