// the order of the work and what she says about it, without a browser
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false, watch: null }, optimizeDeps: { noDiscovery: true }, appType: 'custom', logLevel: 'error' });
after(() => vite.close());
const { STAGES, NAMES, needsOff, needsOn, stageNow, stageOf } = await vite.ssrLoadModule('/src/service/rules.ts');
const { Voice } = await vite.ssrLoadModule('/src/service/voice.ts');
const { SHEETS } = await vite.ssrLoadModule('/src/service/parts.ts');
const ALL = STAGES.flatMap((s) => s.parts);

/** a seeded dice, so a failure can be repeated */
const dice = (seed) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const shuffled = (list, r) => list.map((v) => [r(), v]).sort((a, b) => a[0] - b[0]).map((p) => p[1]);

test('the order is feet, clothes, shells, covers, panel', () => {
  assert.deepEqual(STAGES.map((s) => s.parts), [['shoeL', 'shoeR', 'sockL', 'sockR'], ['top', 'skirt'], ['faL', 'faR', 'shL', 'shR'], ['soL', 'soR', 'hiL', 'hiR'], ['port']]);
});

test('nothing can be taken before everything outside it is off', () => {
  const off = new Set();
  assert.deepEqual(ALL.filter((id) => !needsOff(id, off).length), ['shoeL', 'shoeR']);
  for (const stage of STAGES) {
    for (const id of stage.parts) assert.deepEqual(needsOff(id, off).filter((n) => stageOf(n) < stageOf(id)), [], `${id} should be free now`);
    const deeper = ALL.filter((id) => stageOf(id) > stageOf(stage.parts[0]));
    for (const id of deeper) assert.ok(needsOff(id, off).length, `${id} came loose too early`);
    stage.parts.forEach((id) => off.add(id));
  }
});

test('any legal way apart is a legal way back together, reversed', () => {
  const r = dice(27);
  for (let run = 0; run < 400; run++) {
    const off = new Set(), path = [];
    while (off.size < ALL.length) {
      const id = shuffled(ALL.filter((p) => !off.has(p) && !needsOff(p, off).length), r)[0];
      assert.equal(stageOf(id), stageNow(off, 'open'));
      off.add(id); path.push(id);
    }
    assert.equal(path.at(-1), 'port');
    for (const id of path.reverse()) {
      assert.deepEqual(needsOn(id, off), [], `${id} should go back now`);
      assert.equal(stageOf(id), stageNow(off, 'close'));
      off.delete(id);
      // whatever is further out still waits
      for (const o of off) if (stageOf(o) < stageOf(id) && [...off].some((p) => stageOf(p) > stageOf(o))) assert.ok(needsOn(o, off).length);
    }
  }
});

test('every part has a name, a number and readings', () => {
  assert.equal(new Set(ALL.map((id) => SHEETS[id].no)).size, 15);
  for (const id of ALL) { assert.ok(NAMES[id] && SHEETS[id].note && SHEETS[id].readings.length === 3, id); }
});

/** a whole service with the same hands throughout */
function serve(offPace, onPace) {
  const said = [], v = new Voice((l) => said.push(l.text)), off = new Set();
  v.wake();
  for (const id of ALL) {
    off.add(id);
    v.handle({ t: 'free', id, speed: 0, pace: offPace }, { offCount: off.size, dir: 'open' });
    const n = stageNow(off, 'open');
    if (off.size < 15 && n !== stageOf(id)) v.handle({ t: 'stage', stage: n, dir: 'open' }, { offCount: off.size, dir: 'open' });
  }
  v.handle({ t: 'open' }, { offCount: 15, dir: 'open' });
  v.setDirection('close');
  const back = said.length;
  for (const id of [...ALL].reverse()) {
    off.delete(id);
    v.handle({ t: 'seat', id, speed: 0, pace: onPace }, { offCount: off.size, dir: 'close' });
  }
  v.handle({ t: 'whole' }, { offCount: 0, dir: 'close' });
  return { said, back: said.slice(back), v };
}

test('slow and correct on the way back earns warmer lines, hasty does not', () => {
  const kind = serve('gentle', 'gentle'), rough = serve('hard', 'hard'), mixed = serve('hard', 'gentle');
  assert.ok(kind.v.warmth > 0.95, `warmth ${kind.v.warmth}`);
  assert.equal(rough.v.warmth, 0);
  const warm = ["i'd ask for you again. there's a field for it on the form.", "nobody's ever done that so quietly.", "you've got good hands, user."];
  for (const l of warm) { assert.ok(kind.back.includes(l), `never said: ${l}`); assert.ok(!rough.back.includes(l), `said to rough hands: ${l}`); }
  assert.ok(kind.back.indexOf(warm[2]) < kind.back.indexOf(warm[1]) && kind.back.indexOf(warm[1]) < kind.back.indexOf(warm[0]), 'she should warm up gradually');
  assert.match(kind.back.at(-1), /if you ever want to do that again/);
  assert.match(rough.back.at(-1), /slower next time, user/);
  // a rough start can be made good
  assert.ok(mixed.v.warmth > 0.95 && mixed.v.care > rough.v.care);
});

test('one careless part breaks the run', () => {
  const v = new Voice(() => {});
  for (const id of ['port', 'soL', 'soR']) v.handle({ t: 'seat', id, speed: 0, pace: 'gentle' }, { offCount: 9, dir: 'close' });
  const before = v.warmth;
  assert.equal(v.streak, 3);
  v.handle({ t: 'fast', id: 'hiL' }, { offCount: 9, dir: 'close' });
  assert.equal(v.streak, 0);
  assert.ok(v.warmth < before);
});

test('lowercase, and always "user"', async () => {
  const src = await readFile(new URL('../src/service/voice.ts', import.meta.url), 'utf8');
  const lines = [...src.matchAll(/"((?:[^"\\]|\\.)*)"|'((?:[^'\\\n]|\\.)*)'/g)].map((m) => (m[1] ?? m[2]).replace(/\\'/g, "'")).filter((s) => /\s/.test(s) && /[a-z]/.test(s));
  assert.ok(lines.length > 90, `only ${lines.length} lines found`);
  for (const l of lines) assert.equal(l, l.toLowerCase(), l);
  assert.doesNotMatch(lines.join('\n'), /\b(master|mistress|sir|owner)\b/i);
  assert.ok(lines.filter((l) => /\buser\b/.test(l)).length >= 12);
  // names of parts and stages are dropped into her sentences
  for (const n of [...Object.values(NAMES), ...STAGES.map((s) => s.title)]) assert.equal(n, n.toLowerCase());
});
