'use strict';

const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../public/orbit-rim-effects.js'), 'utf8');
const forbidden = () => { throw new Error('Renderer must not own animation, time or randomness'); };
const math = Object.create(Math);
math.random = forbidden;
const sandbox = {Math: math, Date: {now: forbidden}, performance: {now: forbidden},
  requestAnimationFrame: forbidden, setTimeout: forbidden, setInterval: forbidden};
vm.runInNewContext(source, sandbox, {filename: 'orbit-rim-effects.js'});
const api = sandbox.OrbitRimEffects;

// Records real Canvas path/paint semantics, state stack, transforms and clips.
// Counts setters/gradient stops as operations as well as Canvas method calls.
class FakeCanvas {
  constructor() {
    this.ops = [];
    this.paints = [];
    this.clips = [];
    this.path = [];
    this.stack = [];
    this.gradients = 0;
    this.state = {globalAlpha: .63, globalCompositeOperation: 'multiply',
      shadowBlur: 18, shadowOffsetX: 7, shadowOffsetY: -4, filter: 'blur(2px)',
      lineWidth: 7, lineCap: 'square', lineJoin: 'bevel', miterLimit: 8,
      lineDashOffset: 4, strokeStyle: '#123456', fillStyle: '#abcdef',
      transform: [1.4, 0, 0, 1.4, 32, 24], dash: [8, 3], clipDepth: 2};
    for (const key of Object.keys(this.state)) {
      if (['transform', 'dash', 'clipDepth'].includes(key)) continue;
      Object.defineProperty(this, key, {
        get: () => this.state[key],
        set: value => { this.record('set:' + key, [value]); this.state[key] = value; }
      });
    }
  }
  record(name, args = []) {
    for (const arg of args) if (typeof arg === 'number') assert.ok(Number.isFinite(arg), name + ' finite');
    this.ops.push([name, ...Array.from(args, arg => arg && typeof arg.addColorStop === 'function'
      ? {gradient: arg.id} : arg)]);
  }
  save() { this.record('save'); this.stack.push(structuredClone(this.state)); }
  restore() {
    this.record('restore');
    assert.ok(this.stack.length, 'restore must have matching save');
    this.state = this.stack.pop();
  }
  translate(x, y) {
    this.record('translate', [x, y]);
    const m = this.state.transform;
    m[4] += m[0] * x + m[2] * y;
    m[5] += m[1] * x + m[3] * y;
  }
  scale(x, y) {
    this.record('scale', [x, y]);
    const m = this.state.transform;
    m[0] *= x; m[1] *= x; m[2] *= y; m[3] *= y;
  }
  getTransform() {
    this.record('getTransform');
    const [a, b, c, d, e, f] = this.state.transform;
    return {a, b, c, d, e, f};
  }
  setLineDash(values) { this.record('setLineDash', values); this.state.dash = Array.from(values); }
  beginPath() { this.record('beginPath'); this.path = []; }
  pathOp(name, args) { this.record(name, args); this.path.push([name, ...args]); }
  moveTo(...args) { this.pathOp('moveTo', args); }
  lineTo(...args) { this.pathOp('lineTo', args); }
  bezierCurveTo(...args) { this.pathOp('bezierCurveTo', args); }
  closePath() { this.pathOp('closePath', []); }
  arc(...args) {
    assert.ok(args[2] > 0, 'positive arc radius');
    this.pathOp('arc', args);
  }
  clip(rule) {
    this.record('clip', [rule]);
    this.clips.push({rule, path: this.path.slice()});
    this.state.clipDepth++;
  }
  paint(kind, rule) {
    this.record(kind, rule ? [rule] : []);
    this.paints.push({kind, rule, path: this.path.slice(),
      lineWidth: this.state.lineWidth, alpha: this.state.globalAlpha,
      composite: this.state.globalCompositeOperation, dash: this.state.dash.slice(),
      clipDepth: this.state.clipDepth});
  }
  fill(rule) { this.paint('fill', rule); }
  stroke() { this.paint('stroke'); }
  gradient(kind, args) {
    this.record(kind, args);
    const id = ++this.gradients;
    return {id, addColorStop: (stop, color) => {
      assert.ok(stop >= 0 && stop <= 1);
      this.record('addColorStop', [id, stop, color]);
    }};
  }
  createLinearGradient(...args) { return this.gradient('createLinearGradient', args); }
  createRadialGradient(...args) { return this.gradient('createRadialGradient', args); }
}

const base = Object.freeze({x: 80, y: 70, radius: 56, mass: 300, hue: 186, time: 3.25});
function render(overrides = {}) {
  const ctx = new FakeCanvas();
  api.draw(ctx, {...base, ...overrides});
  return ctx;
}
function bladePaints(ctx) {
  return ctx.paints.filter(p => p.kind === 'fill' && p.rule === 'evenodd'
    && p.path.filter(op => op[0] === 'bezierCurveTo').length >= 9);
}
function maxBladeReach(ctx) {
  return Math.max(...bladePaints(ctx).flatMap(p => p.path.flatMap(op => {
    if(op[0]==='moveTo'||op[0]==='lineTo')return [Math.hypot(op[1],op[2])];
    if(op[0]==='bezierCurveTo')return [Math.hypot(op[5],op[6])];
    return [];
  })));
}
function geometrySignature(ctx) {
  return ctx.paints.map(p => [p.kind, p.path.map(op => op[0]).join(',')]);
}

test('classic-script global exposes only a frozen renderer API and five immutable tiers', () => {
  assert.deepEqual(Object.keys(api).sort(), ['draw', 'outerScale', 'tierForMass', 'tiers']);
  assert.equal(api.outerScale, 2.35, 'public culling/label bound matches clipping');
  assert.equal(api.tiers.length, 5);
  assert.ok(Object.isFrozen(api) && Object.isFrozen(api.tiers));
  assert.ok(api.tiers.every(t => Object.isFrozen(t)));
  assert.deepEqual(Array.from(api.tiers, t => t.minMass), [300, 500, 1000, 2500, 5000]);
  assert.equal(new Set(api.tiers.map(t => t.key)).size, 5);
  assert.deepEqual(Object.keys(sandbox).sort(), ['Date', 'Math', 'OrbitRimEffects',
    'performance', 'requestAnimationFrame', 'setInterval', 'setTimeout'].sort());
});

test('inclusive mass boundaries use the new 300 entry while 250 safely falls back to tier 1', () => {
  for (const [mass, tier] of [[0, 1], [249, 1], [250, 1], [299.999, 1], [300, 1], [499.999, 1], [500, 2],
    [999.999, 2], [1000, 3], [2499.999, 3], [2500, 4], [4999.999, 4], [5000, 5],
    [1e300, 5], [Infinity, 5], [-Infinity, 1], [NaN, 1], [undefined, 1], ['5000', 1]]) {
    assert.equal(api.tierForMass(mass), tier, String(mass));
  }
});

test('five tiers have distinct geometry and two sculpted metallic blade layers at entry', () => {
  const frames = Array.from(api.tiers, t => render({mass: t.minMass}));
  const signatures = frames.map(ctx => JSON.stringify(geometrySignature(ctx)));
  assert.equal(new Set(signatures).size, 5, 'not merely palette variants');
  assert.deepEqual(frames.map(ctx => bladePaints(ctx).length), [2, 2, 2, 2, 2]);
  assert.ok(frames[0].ops.some(op => op[0] === 'bezierCurveTo'), 'entry already has fire trails');
  assert.ok(frames[3].paints.some(p => p.kind === 'fill'
    && p.path.filter(op => op[0] === 'bezierCurveTo').length === 24), '12 long slender flame trails');
  assert.ok(frames[4].paints.some(p => p.kind === 'stroke'
    && p.path.some(op => op[0] === 'bezierCurveTo')), 'hollow plasma ribbons');
  for (let i = 0; i < 5; i++) {
    assert.ok(maxBladeReach(frames[i]) > 1.27, 'compact outer crescent blade layer');
  }
});

test('both metallic blade layers rotate in OPPOSITE directions in both qualities', () => {
  for(const quality of ['low','high'])for(const tier of api.tiers){
    const a=bladePaints(render({mass:tier.minMass,time:0,quality}));
    const b=bladePaints(render({mass:tier.minMass,time:.05,quality}));
    assert.equal(a.length,2);assert.equal(b.length,2);
    const angle=p=>Math.atan2(p.path[0][2],p.path[0][1]);
    assert.ok(angle(b[0])-angle(a[0])<0,'outer wheel counterclockwise');
    assert.ok(angle(b[1])-angle(a[1])>0,'inner wheel clockwise');
    assert.ok(a[0].path.filter(op=>op[0]==='bezierCurveTo').length>=9);
  }
});

test('entry and every later tier retain conspicuous BRANCHING arcs and flying sparks in low detail',()=>{
  for(const quality of ['low','high'])for(const tier of api.tiers){
    const ctx=render({mass:tier.minMass,quality});
    const bolts=ctx.paints.find(p=>p.kind==='stroke'&&p.lineWidth===(quality==='low'?.055:.075));
    assert.ok(bolts,'wide electric halo');
    assert.ok(bolts.path.filter(op=>op[0]==='moveTo').length>=6,'two forks + stem per bolt');
    assert.ok(bolts.path.some(op=>op[0]==='lineTo'&&Math.hypot(op[1],op[2])>1.85),'outward branches');
    const sparkStreak=ctx.paints.find(p=>p.kind==='stroke'&&p.lineWidth===.013
      &&p.path.every(op=>op[0]==='moveTo'||op[0]==='lineTo'));
    assert.ok(sparkStreak&&sparkStreak.path.length>=16,'at least eight flying spark streaks');
    assert.ok(sparkStreak.path.some(op=>Math.hypot(op[1],op[2])>1.85),'sparks fly beyond old 1.66r bound');
  }
});

test('mass grows blade reach within each tier and caps complexity above top tier', () => {
  for (const tier of api.tiers) {
    const next = api.tiers[tier.id]?.minMass || 10000;
    assert.ok(maxBladeReach(render({mass: next - 1})) > maxBladeReach(render({mass: tier.minMass})));
  }
  assert.deepEqual(render({mass: 10000}).ops, render({mass: 1e300}).ops);
});

test('ALL solid metal, including bevel strokes, stays within compact 1.31r', () => {
  for(const quality of ['low','high'])for(const mass of [250,300,499.999,500,999.999,1000,2499.999,2500,4999.999,5000,10000,1e300]){
    const ctx=render({mass,quality});
    for(const paint of ctx.paints.filter(p=>p.composite==='source-over')){
      const padding=paint.kind==='stroke'?paint.lineWidth/2:0;
      for(const op of paint.path){
        if(op[0]==='moveTo'||op[0]==='lineTo')assert.ok(Math.hypot(op[1],op[2])+padding<=1.31+1e-12,'compact metal vertex');
        if(op[0]==='arc')assert.ok(Math.hypot(op[1],op[2])+op[3]+padding<=1.31+1e-12,'compact metal arc');
        if(op[0]==='bezierCurveTo')for(let i=1;i<op.length;i+=2)assert.ok(Math.hypot(op[i],op[i+1])+padding<=1.31+1e-12,'compact curved blade');
      }
    }
  }
});

test('sculpted rotors use 3..7 crescent wings, negative space, bevels and two fine arc layers',()=>{
  for(const quality of ['low','high'])for(const tier of api.tiers){
    const ctx=render({mass:tier.minMass,quality});
    for(const gear of bladePaints(ctx)){
      const wings=gear.path.filter(op=>op[0]==='closePath').length;
      assert.equal(wings,quality==='low'?Math.min(6,tier.id+2):tier.id+2);
      assert.equal(gear.path.filter(op=>op[0]==='bezierCurveTo').length,wings*3,'sculpted outer/inner curves');
      assert.equal(gear.path.filter(op=>op[0]==='moveTo').length,wings,'independent blade silhouettes with air between');
      assert.equal(gear.path.filter(op=>op[0]==='arc').length,0,'no continuous gear / sawtooth body');
    }
    assert.ok(ctx.paints.filter(p=>p.kind==='stroke'&&p.lineWidth<=.008
      &&p.path.filter(op=>op[0]==='arc').length>1).length>=2,'two moving filament layers');
  }
});

test('optional impact adds bounded fading contact glints without a new clock or input mutation',()=>{
  for(const quality of ['low','high'])for(const tier of api.tiers){
    const options={mass:tier.minMass,quality};
    const plain=render(options).ops;
    assert.deepEqual(render({...options,impact:0}).ops,plain);
    assert.deepEqual(render({...options,impact:-1}).ops,plain);
    assert.deepEqual(render({...options,impact:NaN}).ops,plain);
    const full=render({...options,impact:1});
    assert.deepEqual(render({...options,impact:10}).ops,full.ops,'impact clamps to 1');
    assert.notDeepEqual(full.ops,plain);
    const flash=full.paints.find(p=>p.kind==='stroke'&&p.lineWidth===.017);
    assert.ok(flash&&flash.composite==='lighter');
    assert.equal(flash.path.filter(op=>op[0]==='closePath').length,quality==='low'?3:6);
    for(const op of flash.path.filter(op=>op[0]==='moveTo'||op[0]==='lineTo')){
      assert.ok(Math.hypot(op[1],op[2])>1.2&&Math.hypot(op[1],op[2])<1.66,'local contact spark');
    }
    assert.ok(full.ops.length-plain.length<90,'bounded impact overhead');
  }
});

test('annular clipping keeps the complete face clear and constrains exterior paint', () => {
  for (const tier of api.tiers) {
    const ctx = render({mass: tier.minMass, selected: true, boosted: true});
    assert.equal(ctx.clips.length, 1);
    assert.equal(ctx.clips[0].rule, 'evenodd');
    const arcs = ctx.clips[0].path.filter(op => op[0] === 'arc');
    assert.deepEqual(arcs.map(op => op[3]), [api.outerScale, 1.025]);
    assert.equal(arcs[1][6], true, 'reversed inner arc');
    for (const paint of ctx.paints) {
      assert.equal(paint.clipDepth, 3, 'every effect uses the caller clip plus the face hole');
      for (const op of paint.path) {
        if (op[0] === 'arc') {
          assert.ok(Math.hypot(op[1], op[2]) + op[3] <= api.outerScale);
        } else if (['moveTo', 'lineTo', 'bezierCurveTo'].includes(op[0])) {
          for (let i = 1; i < op.length; i += 2) {
            const distance = Math.hypot(op[i], op[i + 1]);
            assert.ok(distance >= 1.025 - 1e-12 && distance <= api.outerScale, 'bounded rim geometry');
          }
        }
      }
    }
  }
});

test('zoomed-out and tiny profiles retain a one-screen-pixel antialiasing safety gap', () => {
  for (const zoom of [.18, .42, 1, 3.2]) for (const radius of [12, 18, 106, 400]) {
    const ctx = new FakeCanvas();
    ctx.state.transform = [zoom, 0, 0, zoom, 32, 24];
    const before = structuredClone(ctx.state);
    api.draw(ctx, {...base, radius, mass: 5000, quality: 'low', selected: true});
    const inner = ctx.clips[0].path.filter(op => op[0] === 'arc')[1][3];
    assert.ok((inner - 1) * radius * zoom >= 1 - 1e-10, 'one pixel outside face');
    assert.ok(inner >= 1.025 && inner < api.outerScale);
    assert.deepEqual(ctx.state, before, 'camera transform restored');
  }
});

test('every tier/quality/selection/boost balances all Canvas state without mutating input', () => {
  for (const tier of api.tiers) for (const quality of ['low', 'high']) {
    for (const selected of [false, true]) for (const boosted of [false, true]) {
      const ctx = new FakeCanvas();
      const before = structuredClone(ctx.state);
      const options = Object.freeze({...base, mass: tier.minMass, selected, boosted, quality});
      api.draw(ctx, options);
      assert.deepEqual(ctx.state, before);
      assert.equal(ctx.stack.length, 0);
      assert.equal(ctx.path.length, 0);
      assert.equal(ctx.ops.filter(op => op[0] === 'save').length, 1);
      assert.equal(ctx.ops.filter(op => op[0] === 'restore').length, 1);
      assert.ok(ctx.paints.every(p => p.alpha === .63 && ['source-over','lighter'].includes(p.composite) && !p.dash.length));
    }
  }
});

test('restores caller state even when a Canvas paint fails', () => {
  const ctx = new FakeCanvas();
  const before = structuredClone(ctx.state);
  ctx.fill = () => { throw new Error('simulated Canvas failure'); };
  assert.throws(() => api.draw(ctx, base), /simulated Canvas failure/);
  assert.deepEqual(ctx.state, before);
  assert.equal(ctx.stack.length, 0);
});

test('supplied time drives deterministic rotation, arc jitter and particles without history', () => {
  for (const tier of api.tiers) {
    const options = {mass: tier.minMass, time: 4.75};
    const a = render(options).ops;
    render({...options, time: 999});
    assert.deepEqual(render(options).ops, a);
    assert.notDeepEqual(render({...options, time: 4.9}).ops, a);
    assert.deepEqual(render({...options, time: NaN}).ops, render({...options, time: 0}).ops);
  }
});

test('selection and boost each change visible geometry while preserving tier and radius', () => {
  const plain = render();
  const selected = render({selected: true});
  const boosted = render({boosted: true});
  assert.ok(selected.paints.some(p => p.path.some(op => op[0] === 'arc' && op[3] === 1.036)));
  assert.ok(boosted.paints.some(p => p.kind === 'stroke'
    && p.path.filter(op => op[0] === 'lineTo').length === 4), 'two boost chevrons');
  assert.notDeepEqual(plain.ops, selected.ops);
  assert.notDeepEqual(plain.ops, boosted.ops);
  assert.deepEqual(plain.ops.find(op => op[0] === 'scale'), ['scale', 56, 56]);
});

test('bad geometry is a no-op; malformed appearance inputs and extreme times stay finite', () => {
  for (const overrides of [{radius: 0}, {radius: -1}, {radius: NaN}, {radius: Infinity},
    {radius: 1e7}, {x: NaN}, {y: Infinity}]) assert.equal(render(overrides).ops.length, 0);
  assert.doesNotThrow(() => api.draw(null, base));
  assert.doesNotThrow(() => api.draw(new FakeCanvas(), null));
  for (const hue of [NaN, Infinity, -720, 1e300]) {
    for (const time of [NaN, Infinity, -1e300, 1e300]) {
      const ctx = render({mass: NaN, hue, time});
      assert.ok(ctx.paints.length > 0);
      assert.ok(!JSON.stringify(ctx.ops).match(/NaN|Infinity/));
    }
  }
});

test('reduced quality preserves each silhouette and sharply reduces fixed per-player work', t => {
  let highMax = 0, lowMax = 0, paintMax = 0;
  for (const tier of api.tiers) {
    const high = render({mass: tier.minMass, selected: true, boosted: true, impact:1});
    const low = render({mass: tier.minMass, selected: true, boosted: true, impact:1, quality: 'low'});
    highMax = Math.max(highMax, high.ops.length);
    lowMax = Math.max(lowMax, low.ops.length);
    paintMax = Math.max(paintMax, high.paints.length);
    assert.ok(high.ops.length <= 1600, 'high Canvas operation cap');
    assert.ok(low.ops.length <= 700, '100-player low Canvas operation cap');
    assert.ok(low.ops.length < high.ops.length * .62, `at least 38% less work, tier ${tier.id}: ${low.ops.length}/${high.ops.length}`);
    assert.equal(low.gradients, 0, 'no gradients or shadows on low');
    assert.ok(maxBladeReach(low) > 1.23, 'saw silhouette retained');
    assert.deepEqual(render({mass: tier.minMass, quality: 0}).ops,
      render({mass: tier.minMass, quality: 'low'}).ops);
  }
  const crowd = new FakeCanvas();
  for (let i = 0; i < 100; i++) api.draw(crowd, {...base, mass: 1e6, quality: 'low'});
  assert.ok(crowd.ops.length <= 70000);
  assert.equal(crowd.stack.length, 0);
  t.diagnostic(`Max operations per player: high=${highMax}, low=${lowMax}; high paints=${paintMax}; 100 low=${crowd.ops.length}`);
});

test('the offline showcase embeds the exact shipping renderer, with no remote resources', () => {
  const localEvidence=path.join(__dirname,'../evidence/rim-showcase.html');
  const showcase = fs.readFileSync(fs.existsSync(localEvidence)?localEvidence:path.join(__dirname,
    '../../../outputs/orbit-manual-20261206/rim-showcase.html'), 'utf8');
  const snapshot = showcase.match(/<script id="rim-renderer">([\s\S]*?)<\/script>/);
  assert.ok(snapshot, 'standalone renderer snapshot');
  assert.equal(snapshot[1].trim(), source.trim(), 'export stays synchronized');
  assert.ok(!/<(?:script|img|link)[^>]*(?:src|href)\s*=\s*["']https?:/i.test(showcase));
  assert.ok(showcase.includes('api.tiers[i]'), 'all five live renderer tiers are showcased');
  assert.ok(showcase.includes('i<100'), '100-player crowd fixture');
});
