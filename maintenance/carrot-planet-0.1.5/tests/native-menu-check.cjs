'use strict';
// Source-contract guards only: no C# loading/compilation, process, UI or game.
// These do not establish rendering, native invocation or live delivery success.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const project = path.resolve(__dirname, '..');
const read = name => fs.readFileSync(path.join(project, name), 'utf8');

// Blank comments while retaining string literals and source offsets.
function code(source) {
  return source.replace(/@"(?:""|[^"])*"|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\/\/[^\r\n]*|\/\*[\s\S]*?\*\//g,
    token => token.startsWith('//') || token.startsWith('/*') ? token.replace(/[^\r\n]/g, ' ') : token);
}
function body(source, name) {
  const clean = code(source), start = new RegExp('\\b' + name + '\\s*\\([^{};]*\\)\\s*\\{').exec(clean);
  assert.ok(start, 'Actual method missing: ' + name);
  const first = clean.indexOf('{', start.index), tail = clean.slice(first);
  const tokens = /@"(?:""|[^"])*"|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[{}]/g;
  let depth = 0;
  for (const token of tail.matchAll(tokens)) {
    if (token[0] === '{') depth++;
    if (token[0] === '}' && --depth === 0) return tail.slice(1, token.index);
  }
  assert.fail('Unbalanced actual method: ' + name);
}
const menu = read('NativeMenu.cs'), images = read('NativeImages.cs'), ui = read('NativeUi.cs');

test('native B panel attaches NativeMenu to the Unity root without an external process', () => {
  assert.match(code(ui), /NativeMenu\.Build\s*\(/);
  assert.doesNotMatch(code(menu + ui), /\b(?:BrowserWindow|Process\.Start|ShellExecute|WebView2)\b/);
  assert.match(code(menu), /"UnityEngine\.UIElements"\s*,\s*"Image"/);
  assert.match(code(menu), /"set_image"/);
});

test('gift selection detaches the old image, reuses its slot and clears failed loads', () => {
  const set = body(menu, 'SetImage');
  const detach = set.indexOf('"set_image",A.Ref(IntPtr.Zero)');
  const load = set.indexOf('NativeImages.Load');
  assert.ok(detach >= 0 && load > detach, 'Detach UI image before replacing its contents.');
  assert.match(set, /textures\[index\]\s*=\s*NativeImages\.Load\([\s\S]*,\s*textures\[index\]\s*\)/);
  assert.match(set, /catch\s*\([^)]*\)\s*\{[^{}]*textures\[index\]\s*=\s*IntPtr\.Zero\s*;/);
  assert.match(set, /"set_image"\s*,\s*A\.Ref\(textures\[index\]\)/);
  assert.match(body(menu, 'RenderRows'), /SetImage\(rowImages\[i\],[^;]*rowTextures,i\)/);
  const render = body(menu, 'RenderGifts');
  assert.match(render, /for\s*\(\s*int i=0;i<12;i\+\+\s*\)/);
  assert.match(render, /SetImage\(giftImages\[i\],[^;]*pageTextures,i\)/);
  assert.doesNotMatch(render, /\b(?:Destroy|ReleaseAll)\s*\(/);
});

test('texture pool covers picker, rows, helper identities and five toast cards; byte roots are temporary', () => {
  const capacity = Number(/\bCapacity\s*=\s*(\d+)\s*;/.exec(code(images))[1]);
  const helpers = Number(/slots=new Slot\[(\d+)\]/.exec(read('HelperPortraits.cs'))[1]);
  const cards = Number(/\bCapacity\s*=\s*(\d+)\s*;/.exec(read('ToastFlow.cs'))[1]);
  assert.equal(capacity, 12 + 4 + helpers + 2 * cards + 1);
  assert.match(body(images, 'NewTexture'), /roots\.Count\s*>=\s*Capacity/);
  assert.doesNotMatch(body(images, 'NewTexture'), /\bN\.(?:Construct|New)\s*\(/);
  const load = body(images, 'Load');
  assert.match(load, /bytesRoot\s*=\s*N\.Keep\(nativeBytes\)/);
  assert.match(load, /finally\s*\{[^{}]*N\.Release\(bytesRoot\)/);
  assert.match(load, /catch\s*\([^)]*\)\s*\{[\s\S]*Release\(texture\)/);
  assert.match(body(images, 'Release'), /N\.Release\(root\)\s*;\s*roots\.Remove\(texture\)/);
});

test('constructor selection checks full parameter types and decode uses the engine pointer/span', () => {
  const init = body(images, 'Initialize');
  assert.match(init, /FindConstructor\(i,i,format,b\)/);
  assert.match(body(images, 'FindConstructor'), /SameType\(method,i,signature\[i\]\)/);
  assert.match(init, /"UnityEngine\.ImageConversion::LoadImage_Injected"/);
  assert.doesNotMatch(init, /N\.Method\([^;]*"\.ctor"/);
  const load = body(images, 'Load');
  assert.match(load, /nativeTexture\s*=\s*N\.RefField\(texture,"m_CachedPtr"\)/);
  assert.match(load, /decode\(nativeTexture,ref span,false\)/);
  assert.match(load, /N\.Call\(texture,"get_width"\)\)\s*!=\s*width/);
  assert.match(load, /N\.Call\(texture,"get_height"\)\)\s*!=\s*height/);
});

test('native image input remains bounded and local; no alternate URL decoder exists', () => {
  const input = body(images, 'ReadPng');
  assert.match(input, /file\.IndexOf\(":\/\/"/);
  assert.match(input, /file\.StartsWith\(@"\\\\"/);
  assert.match(input, /stream\.Length\s*>\s*MaxFileBytes/);
  assert.match(input, /w\s*>\s*MaxDimension/);
  assert.match(input, /h\s*>\s*MaxDimension/);
  assert.match(input, /\(ulong\)w\*h\s*>\s*MaxPixels/);
  assert.doesNotMatch(code(images), /\b(?:HttpClient|WebClient|DownloadFile|UnityWebRequest)\b/);
});

test('native rule save retains interactions and replaces a versioned JSON file before reload', () => {
  const save = body(menu, 'Save');
  assert.match(save, /schema\s*=\s*1/);
  assert.match(save, /interactions\s*=\s*interactions/);
  const replace = save.indexOf('File.Replace'), move = save.indexOf('File.Move');
  const reload = save.indexOf('"reload_rules"');
  assert.ok(replace >= 0 && move >= 0 && reload > replace && reload > move);
  assert.match(save, /seen\.Add\(\w+\.giftId\)/);
  assert.match(save, /value\s*>\s*Maximum\(a\)/);
  assert.match(save, /CaptureRows\(\)/);
});

test('test pane stays separate and sends only the selected action rather than saving rules', () => {
  const build = body(menu, 'Build');
  assert.match(build, /"Eylem Denemesi"/);
  assert.match(build, /GameControl\.Enqueue\(actions\[testAction\],Amount\(testAmount,testAction\)/);
  assert.match(body(menu, 'Tab'), /U\.Display\(testPane,tests\)/);
  assert.match(body(menu, 'TestsVisible'), /return tests/);
  assert.doesNotMatch(body(menu, 'ChooseAction'), /\b(?:Save|Bind)\s*\(/);
  assert.match(body(menu, 'Maximum'), /index\s*==\s*2\s*\|\|\s*index\s*==\s*3\s*\?\s*11/);
});

test('native action editor offers an explicit add-action entry matching Yukarı Bak flow', () => {
  // Main owns the new modal/row implementation. This strict source guard marks
  // its required entry point; it deliberately does not pretend to test clicks.
  assert.ok(/"(?:\+\s*)?(?:Eylem Ekle|Yeni [eE]ylem)"/.test(body(menu, 'Build')),
    'Missing explicit Eylem Ekle entry; always-visible composer is not the requested flow.');
  assert.match(body(menu, 'Add'), /CaptureRows\(\)[\s\S]*rules\.Add\(new Rule/);
  assert.match(body(menu, 'Build'), /OpenActions\(rulePage\*4\+slot\)/);
  assert.match(body(menu, 'Build'), /OpenGifts\(rulePage\*4\+slot\)/);
  assert.match(body(menu, 'CaptureRows'), /rules\[at\]\.draftAmount\s*=\s*Read\(rowAmounts\[i\]/);
});

test('texture capacity accounts for all concurrently retained native menu and toast slots', () => {
  const build = body(menu, 'Build');
  // Current retained lists are 4 row slots + 12 picker slots; hidden images
  // remain rooted unless the menu explicitly releases them.
  const rowSlots = Number(/for\(int i=0;i<(\d+);i\+\+\)\{int slot=i;var row=/.exec(build)?.[1]);
  const pickerSlots = Number(/for\(int i=0;i<(\d+);i\+\+\)\{int slot=i,col=/.exec(build)?.[1]);
  const capacity = Number(/\bCapacity\s*=\s*(\d+)\s*;/.exec(code(images))?.[1]);
  assert.ok(Number.isSafeInteger(rowSlots) && Number.isSafeInteger(pickerSlots));
  // If main adds hidden-slot release/share behavior, replace this conservative
  // declared-slot check with a lifecycle test before reducing the pool again.
  assert.ok(capacity >= rowSlots + pickerSlots + 2,
    'Native menu retains ' + rowSlots + ' row + ' + pickerSlots + ' picker + 1 toast textures; capacity is ' + capacity + '. Release/share hidden slots or reconcile the pool.');
});

test('prison actions append to saved menu indices and share gift, test and engagement selection', () => {
  const actions = [.../string\[\] actions=\{([^}]+)\}/.exec(code(menu))[1].matchAll(/"([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(actions, ['plant', 'collect', 'upgrade_tool', 'downgrade_tool', 'helper_timed',
    'creature', 'plant_creature', 'big_helper_timed', 'giant_helper_timed', 'prison', 'prison_release', 'fart_small', 'fart_big']);
  const names = [.../string\[\] names=\{([^}]+)\}/.exec(code(menu))[1].matchAll(/"([^"]+)"/g)].map(match => match[1]);
  assert.equal(names.length, actions.length);
  assert.equal(names[9], 'Hapse At');
  assert.equal(names[10], 'Hapisten Kurtar');
  const build = body(menu, 'Build');
  assert.match(build, /OpenActions\(rulePage\*4\+slot\)/);
  assert.match(build, /OpenActions\(-1\)/);
  assert.match(body(menu, 'BuildInteractions'), /OpenActions\(-10-slot\)/);
  assert.match(build, /i<names\.Length[\s\S]*ChooseAction\(at\)/);
  assert.match(build, /GameControl\.Enqueue\(actions\[testAction\],Amount\(testAmount,testAction\),""\)/);
});

test('prison seconds default to one while helper seconds stay thirty on all three editor paths', () => {
  assert.match(body(menu, 'Timed'), /index==4\|\|index==7\|\|index==8\|\|index==9\|\|index==10/);
  assert.match(body(menu, 'Maximum'), /Timed\(index\)\?3600/);
  assert.match(body(menu, 'Unit'), /Timed\(index\)\?"saniye"/);
  assert.match(body(menu, 'DefaultAmount'), /index==4\|\|index==7\|\|index==8\?30:index>=2&&index!=6\?1:carrots/);
  const choose = body(menu, 'ChooseAction');
  assert.match(choose, /interactionAmounts\[t\][^;]+DefaultAmount\(a,1000\)/);
  assert.match(choose, /testAmount[^;]+DefaultAmount\(a,100\)/);
  assert.match(choose, /rules\[editingAction\]\.amount=DefaultAmount\(a,100\)/);
  assert.match(choose, /Text\(interactionUnits\[t\],Unit\(a\)\)/);
  assert.match(body(menu, 'BuildInteractions'), /interactionUnits\[t\]=U\.Label\(engagementPane,Unit\(interactionActions\[t\]\)/);
  assert.match(body(menu, 'Amount'), /value<1\|\|value>Maximum\(index\)/);
  assert.match(body(menu, 'RenderRows'), /Text\(rowUnits\[i\],Unit\(a\)\)/);
  assert.match(body(menu, 'Build'), /Yardımcılar: varsayılan 30 saniye\. Hapis \/ süre azaltma: 1 saniye\./);
});

test('expanded two-column action picker keeps all 13 options inside the panel and above Back', () => {
  const build = body(menu, 'Build');
  const box = /actionPicker=U\.Box\(panel,(\d+),(\d+),(\d+),(\d+),1\)/.exec(build);
  assert.ok(box);
  const [, x, y, width, height] = box.map(Number);
  const layout = /int at=i,col=i%(\d+),row=i\/(\d+);Button\(actionPicker,names\[i\],(\d+)\+col\*(\d+),(\d+)\+row\*(\d+),(\d+),/.exec(build);
  assert.ok(layout);
  const [, columns, divisor, left, columnStep, top, rowStep, buttonWidth] = layout.map(Number);
  assert.equal(columns, divisor);
  const count = [.../string\[\] names=\{([^}]+)\}/.exec(code(menu))[1].matchAll(/"([^"]+)"/g)].length;
  assert.equal(count, 13);
  assert.equal(columns, 2);
  const buttonHeight = Number(/var e=Label\(parent,text,x,y,w,(\d+),/.exec(body(ui, 'Button'))[1]);
  const back = /Button\(actionPicker,"Geri",(\d+),(\d+),(\d+),/.exec(build).map(Number);
  for (let i = 0; i < count; i++) {
    assert.ok(left + i % columns * columnStep + buttonWidth <= width, 'Option ' + i + ' fits horizontally.');
    assert.ok(top + Math.floor(i / divisor) * rowStep + buttonHeight <= back[2], 'Option ' + i + ' cannot overlap Back.');
  }
  assert.ok(columnStep >= buttonWidth && rowStep >= buttonHeight);
  assert.ok(back[1] + back[3] <= width && back[2] + buttonHeight <= height);
  assert.ok(x >= 0 && x + width <= 900 && y >= 0 && y + height <= 620);
});

test('fart actions use count unit, default one and 1..1000 bound in gift, test and interaction editors', () => {
  const actions = [.../string\[\] actions=\{([^}]+)\}/.exec(code(menu))[1].matchAll(/"([^"]+)"/g)].map(match => match[1]);
  const names = [.../string\[\] names=\{([^}]+)\}/.exec(code(menu))[1].matchAll(/"([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(actions.slice(11), ['fart_small', 'fart_big']);
  assert.deepEqual(names.slice(11), ['Küçük Osuruk', 'Büyük Osuruk']);
  assert.match(body(menu, 'Maximum'), /index==11\|\|index==12\?1000/);
  assert.match(body(menu, 'Unit'), /index==5\|\|index==11\|\|index==12\?"kez"/);
  assert.doesNotMatch(body(menu, 'Timed'), /index==1[12]/);
  assert.match(body(menu, 'DefaultAmount'), /index>=2&&index!=6\?1:carrots/);
  const choose = body(menu, 'ChooseAction');
  assert.match(choose, /interactionAmounts\[t\][^;]+DefaultAmount\(a,1000\)/);
  assert.match(choose, /testAmount[^;]+DefaultAmount\(a,100\)/);
  assert.match(choose, /rules\[editingAction\]\.amount=DefaultAmount\(a,100\)/);
  assert.match(body(menu, 'Amount'), /value<1\|\|value>Maximum\(index\)/);
  assert.match(body(menu, 'Save'), /value>Maximum\(a\)/);
  assert.match(body(menu, 'RenderRows'), /Text\(rowUnits\[i\],Unit\(a\)\)/);
  assert.match(choose, /Text\(interactionUnits\[t\],Unit\(a\)\)/);
});

test('unfinished row drafts survive navigation without validating unrelated fields', () => {
  assert.doesNotMatch(body(menu, 'Tab'), /CaptureInteractions|Amount\(/);
  assert.match(body(menu, 'Tab'), /Display\(saveButton,!test\)/);
  assert.match(body(ui, 'Message'), /NativeMenu\.ShowingFeedback\)deferredMessage=text/);
  assert.match(read('GameControl.cs'), /message!=lastBridgeMessage/);
  assert.doesNotMatch(body(menu, 'CaptureRows'), /\bAmount\(/);
  assert.match(body(menu, 'RenderRows'), /r\.draftAmount\?\?r\.amount/);
  assert.match(body(menu, 'Save'), /rulePage=i\/4;RenderRows\(\);U\.FocusNext\(rowAmounts\[i%4\]\)/);
  assert.match(body(menu, 'Connect'), /FocusNext\(username\)[\s\S]*return;[\s\S]*Enqueue\("connect"/);
});
