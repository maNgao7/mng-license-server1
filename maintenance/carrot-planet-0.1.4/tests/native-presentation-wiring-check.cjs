'use strict';
// Integration guards for the NativeUi entry point. Rendering/IL2CPP remains a
// separate native QA step; the companion C# harness executes presentation code.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const ui = read('NativeUi.cs');

test('native basket displays the persistent harvested total using its proven value field', () => {
  assert.match(ui, /N\.RefField\(gauge,"_value"\),"set_text",A\.String\(GameControl\.CollectedTotal\.ToString/);
  assert.match(ui, /N\.RefField\(gauge,"_cap"\),"set_text",A\.String\("\/ ∞"\)/);
  assert.doesNotMatch(ui, /NativeEconomy\.(?:Credit|Drain)|"set_Carried"|"ServerTakeAll"/);
});

test('the win row stays centered and the brand sits inside the marked lower-left rectangle', () => {
  const caption = /Label\(counterPlate,"KALAN HAVUÇ",76,(\d+),221,(\d+),(\d+)\)/.exec(ui);
  const wins = /winLabel=Label\(counterPlate,"W 0\/10",76,(\d+),221,(\d+),(\d+)\)/.exec(ui);
  const brand = /Label\(counterPlate,"TikMnG",(\d+),(\d+),(\d+),(\d+),(\d+)\)/.exec(ui);
  assert.ok(caption && wins && brand);
  assert.ok(+wins[1] >= +caption[1] + +caption[2]);
  assert.ok(+brand[1] >= 65 && +brand[1] + +brand[3] <= 125);
  assert.ok(+brand[2] >= 98 && +brand[2] + +brand[4] <= 121);
  assert.ok(+wins[3] < +caption[3]);
  assert.match(ui, /"W "\+RoundFinish\.Wins\+"\/"\+RoundSettings\.TargetWins/);
});

test('the compact join hint follows the carrot counter without changing its plate or rows', () => {
  const plate = /Rect\(counterPlate,width\/2-(\d+),(\d+),(\d+),(\d+)\)/.exec(ui);
  const hint = /Rect\(joinHint,width\/2-(\d+),(\d+),(\d+),(\d+)\)/.exec(ui);
  assert.ok(plate && hint);
  assert.deepEqual(plate.slice(1).map(Number), [155, 15, 310, 131]);
  assert.equal(+hint[1], +plate[1]);
  assert.equal(+hint[3], +plate[3]);
  assert.equal(+hint[2] - (+plate[2] + +plate[4]), 2);
  assert.match(ui, /joinHint=Label\(hud,"Katıl yaz, tavşan ol",0,148,310,20,12\)/);
  assert.match(ui, /N\.Call\(joinHint,"set_pickingMode",A\.I\(1\)\)/);
  assert.match(ui, /Display\(hud,clearPlay\)/);
});

test('title replacement is attached and suppresses only the two pinned logotype variants', () => {
  assert.match(ui, /TitleBrand\.Build\(root\)/);
  assert.match(ui, /TitleBrand\.Reattach\(root\)/);
  assert.match(ui, /TitleBrand\.Tick\(title\?titleScreen:IntPtr\.Zero,menuVisible&&!open&&!N\.Bool/);
  const brand = read('TitleBrand.cs');
  assert.deepEqual([...brand.matchAll(/HideOriginal\(nativeTitle,"([^"]+)"\)/g)].map(m => m[1]), ['_logo', '_turbo']);
});

test('the compact timed helper toast is submitted after native spawn success', () => {
  const control = read('GameControl.cs');
  assert.match(control, /var spawn=NativeHelpers\.SpawnTimed[\s\S]+?if\(!spawn\.Success\)throw new PendingAction\(spawn\.Message\);[\s\S]+?Announce\(command,robot/);
  const helper = read('TimedHelpers.cs');
  assert.match(helper, /if\(matches!=1\)return Result\(NativeHelpers\.SpawnStatus\.Pending[\s\S]+?Result\(NativeHelpers\.SpawnStatus\.Success/);
});

test('title and appearance isolate their cameras without creating another character', () => {
  assert.match(ui, /NativePreviewIsolation\.Tick\(titleScreen,appearance,title,editing\)/);
  assert.match(ui, /Display\(N\.RefField\(titleScreen,"_preview"\),!editing\)/);
  const isolation=read('NativePreviewIsolation.cs');
  assert.match(isolation,/"set_cullingMask"/);
  assert.match(isolation,/"SetLayer"/);
  assert.doesNotMatch(isolation,/Destroy\(|Dispose\(|Instantiate|"Create"|set_localPosition/);
  assert.match(ui, /CharacterCreationPrompt\.Tick\(menuVisible&&!choice&&!open&&!N\.Bool/);
});

test('presentation uses the main round wrapper and pause producer has a separate click group', () => {
  assert.match(ui, /RoundFinish\.Build\(root\)/);
  assert.match(ui, /RoundFinish\.Reattach\(root\)/);
  assert.match(ui, /RoundFinish\.Tick\(clearPlay,rootWidth,rootHeight\);NativePrison\.Present\(clearPlay,rootWidth,rootHeight\);NativePauseUi\.Tick/);
  assert.match(ui, /NativePauseUi\.ProducerVisible\?4:0/);
  assert.doesNotMatch(ui, /RoundFinish\.Advance\(|RoundSettings\.SetTarget\(/);
});
