// the built site, start to finish, with a mouse, with fingers and from the keyboard
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import * as drive from './drive.mjs';
import { herLines } from './lines.mjs';

const { launch, ORDER, serve, visit, wait } = drive, ALL = ORDER.flat();
let site, browser;
before(async () => { site = await serve(); browser = await launch(); });
after(async () => { await browser?.close(); await site?.close(); });

/** a visit that ends with its test, also when the test fails: a page left open would go on drawing and starve the next one */
async function enter(t, how) { const v = await visit(browser, site.url, how); t.after(() => v.close()); return v; }

const clean = (v) => drive.clean(v, site.url);
/** steps lean on each other: the first one that fails ends the visit */
const steps = (t) => async (name, fn) => { let ok = false; await t.test(name, async () => { await fn(); ok = true; }); assert.ok(ok, `stopped at "${name}"`); };
const says = (lines) => { for (const l of lines) { assert.equal(l, l.toLowerCase()); assert.doesNotMatch(l, /\bmaster\b/); } };

test('the door: nothing of her is loaded before the answer, and nothing after a no', { timeout: 60000 }, async (t) => {
  const v = await enter(t, { probe: false });
  await v.page.waitForLoadState('networkidle');
  assert.match(await v.page.textContent('.gate'), /18 or older/);
  const early = v.requests.map((u) => new URL(u).pathname);
  assert.deepEqual(early.filter((u) => /app-|mei\.|webp/.test(u)), []);
  assert.equal(await v.page.locator('canvas').count(), 0);
  // leaving is up to the visitor, and never takes the page along
  const links = await v.page.locator('.gate .credits a').evaluateAll((all) => all.map((a) => [a.textContent, a.href, a.target, a.rel]));
  assert.deepEqual(links, [['by mechybara', 'https://x.com/mechybara', '_blank', 'noopener noreferrer'], ['source on GitHub', 'https://github.com/mechybara/mei-lin-service-bay', '_blank', 'noopener noreferrer']]);
  await v.page.click('#gate-no');
  await v.page.waitForSelector('text=Then the door stays closed.');
  await wait(800);
  assert.equal(v.requests.length, early.length);
  assert.equal(await v.page.locator('canvas').count(), 0);
  assert.equal(await v.page.locator('#gate-yes').count(), 0);
  await clean(v);
});

test('a file that does not arrive is not blamed on her graphics', { timeout: 60000 }, async (t) => {
  const v = await enter(t, { probe: false, before: (page) => page.route('**/parts.webp', (r) => r.abort()) });
  await v.page.click('#gate-yes');
  await v.page.waitForSelector('text=Check your connection');
  // the rest of the files arrive after that, and must not talk over it
  await v.page.waitForLoadState('networkidle'); await wait(600);
  assert.match(await v.page.textContent('.gate-load'), /Check your connection/);
  assert.ok(await v.page.locator('#bay').isHidden());
});

test('the room is quiet until asked, and while nobody is looking', { timeout: 60000 }, async (t) => {
  const v = await enter(t, { w: 900, h: 600 });
  await v.wake();
  const hum = (is) => v.until((is) => (window.probe.app.sound.ctx?.state ?? 'none') === is, is, 9000);
  const away = (is) => v.page.evaluate((is) => { Object.defineProperty(document, 'hidden', { configurable: true, value: is }); document.dispatchEvent(new Event('visibilitychange')); }, is);
  await hum('none');
  await v.page.click('text=sound off'); await hum('running');
  await away(true); await hum('suspended');
  await away(false); await hum('running');
  await v.page.click('text=sound on'); await hum('suspended');
  await away(true); await away(false); await wait(300); await hum('suspended');
  await clean(v);
});

test('a whole service with the mouse', { timeout: 900000 }, async (t) => {
  const step = steps(t), v = await enter(t);
  await v.wake();

  await step('she types, she does not paste', async () => {
    const seen = new Set();
    await v.until(() => window.lines.length > 0);
    for (let i = 0; i < 80 && !(await v.page.evaluate(() => document.querySelector('.speech').hasAttribute('data-done'))); i++) { seen.add(await v.page.textContent('.speech .said')); await wait(60); }
    assert.equal((await v.lines())[0], "hello, user. i'm awake.");
    assert.ok(seen.size >= 4, `saw ${seen.size} stages of typing`);
  });

  await step('out of order is refused', async () => {
    await v.calm();
    const from = await v.grip('sockL');
    await v.drag(from, { x: from.x - 240, y: from.y }, 380);
    await v.until(() => window.lines.some((l) => /right sneaker/.test(l)));
    assert.deepEqual((await v.state()).off, []);
  });

  await step('pulled across her body is refused', async () => {
    await v.calm();
    const from = await v.at('seat', 'shoeL');
    await v.down(from); await v.glide(from, { x: from.x + 220, y: from.y - 30 }, 380);
    await v.until(() => window.lines.some((l) => /outward|follow the arrow/.test(l)));
    await v.up();
    assert.deepEqual((await v.state()).off, []);
  });

  await step('all fifteen come off by dragging outward, and float on hairlines', async () => {
    const off = [];
    for (const id of ALL) {
      await v.take(id);
      off.push(id);
      const s = await v.state();
      assert.deepEqual([...s.off].sort(), [...off].sort(), `after ${id}`);
    }
    await v.calm();
    await v.page.click('text=whole view');
    await v.calm();
    await v.until(() => [...document.querySelectorAll('.leaders > g')].filter((g) => g.style.display !== 'none' && g.querySelector('.lead')?.style.opacity > 0.5).length === 15, null, 9000);
    await v.page.click('text=close view');
    const s = await v.state();
    assert.equal(s.stage, 4);
    assert.ok(s.care > 0.9, `care ${s.care} after a gentle service`);
  });

  await step('a quick pull takes a part off for good', async () => {
    const before = ORDER.slice(0, 2).flat();
    // at sixty pictures a second whatever this machine draws: the part trails the hand, and must not count as brought home
    const back = await v.page.evaluate((before) => {
      const { app, restore, seat } = window.probe, s = app.service, back = [];
      for (const speed of [500, 1000, 1800, 3000]) for (let far = 60; far <= 320; far += 20) {
        restore(before);
        const a = seat('faR'); let t = performance.now(), d = 0;
        s.down(a.x, a.y, 5, t);
        while (d < far) { d = Math.min(far, d + speed / 60); t += 1000 / 60; s.move(a.x + d, a.y, t); app.advance(1 / 60); }
        s.release();
        if (!s.isOff('faR')) back.push(`${speed} px/s over ${far} px`);
      }
      return back;
    }, before);
    assert.deepEqual(back, []);
    // and a flick that begins and ends between two pictures
    await v.page.evaluate((off) => window.probe.restore(off), before);
    for (const id of ['faR', 'shL']) {
      await v.calm();
      const a = await v.at('seat', id), side = id.endsWith('R') ? 1 : -1;
      await v.down(a); await v.to({ x: a.x + side * 40, y: a.y }); await v.to({ x: a.x + side * 150, y: a.y }); await v.up();
      assert.ok((await v.state()).off.includes(id), `${id} went back on`);
    }
    await v.page.evaluate((off) => window.probe.restore(off), ALL);
    await v.calm();
  });

  await step('there are readings for the part in hand', async () => {
    await v.page.hover('.mark[aria-label="Put the abdominal panel back"]');
    await v.until(() => document.querySelector('.sheet h2').textContent === 'abdominal panel' && !document.querySelector('.sheet').hasAttribute('data-empty'));
    assert.equal(await v.page.locator('.sheet dl div').count(), 3);
    const read = () => v.page.textContent('.sheet dl div:nth-child(3) dd');
    await v.until((a) => document.querySelector('.sheet dl div:nth-child(3) dd').textContent !== a, await read(), 20000); // pressure follows her breath
  });

  await step('drag beside her turns the table, but not all the way round', async () => {
    const p = { x: 1010, y: 640 };
    assert.equal(await v.hit(p), null);
    await v.drag(p, { x: p.x - 700, y: p.y }, 900);
    await wait(900);
    const { yaw } = await v.state();
    assert.ok(yaw < -0.4 && yaw > -0.62, `yaw ${yaw}`);
    await v.page.keyboard.press('Home');
    await v.until(() => Math.abs(window.probe.state().yaw) < 0.02);
    const ring = () => v.page.evaluate(() => { const c = document.querySelector('#view'); return [document.activeElement === c, getComputedStyle(c).outlineStyle]; });
    assert.deepEqual(await ring(), [true, 'none'], 'no frame round the picture while the mouse is in use');
    await v.page.keyboard.press('Shift+Tab'); await v.page.keyboard.press('Tab');
    assert.deepEqual(await ring(), [true, 'solid'], 'but there is one for the Tab key');
  });

  await step('going back starts with the panel', async () => {
    await v.page.click('text=reassemble');
    await v.calm();
    await v.home('hiR');
    await wait(400);
    assert.equal((await v.state()).off.length, 15);
    await v.until(() => window.lines.some((l) => /abdominal panel/.test(l) && /first|before that/.test(l)));
  });

  await step('thrown at her, it goes past', async () => {
    await v.calm();
    const a = await v.at('where', 'port'), b = await v.at('seat', 'port'), far = { x: a.x + 120, y: a.y - 190 };
    await v.down(a); await v.glide(a, far, 500); await wait(150);
    await v.glide(far, b, 4200, 4);
    await v.until(() => window.lines.some((l) => /slower\. line it up|too fast, it slipped|let it find the edge/.test(l)), null, 30000);
    await v.up();
    const s = await v.state();
    assert.ok(s.off.includes('port'));
    assert.equal(s.streak, 0);
  });

  await step('slow and in order, everything goes home and she warms up', async () => {
    const heat = [];
    for (const id of [...ALL].reverse()) {
      await v.home(id);
      const s = await v.state();
      assert.ok(!s.off.includes(id), `${id} did not go back`);
      heat.push(s.warmth);
      await v.until(() => !window.probe.state().typing, null, 30000);
    }
    assert.ok(heat.every((h, i) => i === 0 || h >= heat[i - 1]), `warmth ${heat.map((h) => h.toFixed(2))}`);
    assert.ok(heat.at(-1) > 0.95);
    await v.until(() => window.lines.some((l) => /if you ever want to do that again/.test(l)), null, 60000);
    const lines = await v.lines();
    for (const l of [/you've got good hands, user|you slowed down for that one/, /more like myself|so quietly|line it up before you press/, /ask for you again|stay a bit|just enjoying this/]) assert.ok(lines.some((x) => l.test(x)), String(l));
    assert.ok((await v.state()).overview);
  });

  says(await v.lines());
  assert.ok((await v.lines()).length > 25);
  await clean(v);
});

test('the same work with fingers, on a phone', { timeout: 600000 }, async (t) => {
  const step = steps(t), v = await enter(t, { w: 390, h: 844, dpr: 0.5, touch: true });
  await v.wake();

  await step('dragging takes the sneakers off, a tap and a button take the rest', async () => {
    await v.take('shoeL'); await v.take('shoeR');
    assert.deepEqual((await v.state()).off, ['shoeL', 'shoeR']);
    for (const id of ['sockL', 'sockR']) {
      await v.calm();
      const mark = v.page.locator('.order li[data-now] .mark').nth(id === 'sockL' ? 2 : 3);
      await mark.tap();
      await v.until(() => !document.querySelector('.sheet').hasAttribute('data-empty'));
      await v.page.locator('.sheet-do').tap();
      await v.until((i) => window.probe.state().off.includes(i), id, 30000);
    }
    assert.equal((await v.state()).stage, 1);
  });

  await step('two fingers come closer, and choose nothing', async () => {
    await v.calm();
    const { scale } = await v.state(), chosen = await v.page.textContent('.sheet h2');
    // the first finger lands on the panel
    assert.ok(await v.hit({ x: 150, y: 420 }));
    await v.pinch({ x: 195, y: 420 }, 90, 220);
    await wait(400);
    assert.equal(await v.page.textContent('.sheet h2'), chosen);
    await v.until((s) => window.probe.state().scale > s * 1.5, scale);
    assert.equal((await v.state()).off.length, 4);
    await v.page.click('text=face front');
    await v.until((s) => window.probe.state().scale < s * 1.05, scale);
  });

  await step('one finger beside her turns the table', async () => {
    await v.calm();
    const p = { x: 30, y: 590 };
    assert.equal(await v.hit(p), null);
    await v.drag(p, { x: 250, y: 600 }, 600);
    await v.until(() => window.probe.state().yaw > 0.2);
    await v.page.click('text=face front');
    await v.calm();
  });

  await step('the readings open from the bottom', async () => {
    await v.page.locator('.order li[data-now] .mark').first().tap();
    await v.page.locator('.sheet-open').tap();
    await v.page.waitForSelector('.sheet[data-tall]');
    await v.until(() => { const r = document.querySelector('.sheet-note').getBoundingClientRect(); return r.height > 10 && r.top > innerHeight / 2 && r.bottom < innerHeight; }, null, 9000);
    assert.equal((await v.state()).off.length, 4, 'the first tap only chooses');
    await v.page.touchscreen.tap(195, 200);
    await v.page.waitForSelector('.sheet:not([data-tall])');
  });

  await step('through to the panel', async () => {
    for (const id of ORDER.slice(1).flat()) { await v.take(id); assert.ok((await v.state()).off.includes(id), id); }
    assert.equal((await v.state()).off.length, 15);
    await v.calm();
    await v.page.locator('.order-turn').tap();
    await v.home('port');
    assert.equal((await v.state()).off.length, 14);
  });

  says(await v.lines());
  await clean(v);
});

test('from the keyboard, with less motion', { timeout: 600000 }, async (t) => {
  const v = await enter(t, { w: 1100, h: 700, reduced: true });
  await v.wake();
  const press = async (id, how) => {
    const b = v.page.locator('.mark').nth(ALL.indexOf(id));
    await b.focus(); await v.page.keyboard.press('Enter');
    await v.until(([i, h]) => window.probe.state().off.includes(i) === (h === 'off'), [id, how], 30000);
    await v.until((i) => ['docked', 'seated'].includes(window.probe.state().phase[i]), id, 30000);
  };
  for (const id of ALL) await press(id, 'off');
  assert.equal((await v.state()).off.length, 15);
  await v.page.locator('.order-turn').focus(); await v.page.keyboard.press('Enter');
  for (const id of [...ALL].reverse()) await press(id, 'on');
  assert.deepEqual((await v.state()).off, []);
  await v.page.locator('#view').focus();
  for (let i = 0; i < 4; i++) await v.page.keyboard.press('ArrowRight');
  await v.until(() => window.probe.state().yaw > 0.2);
  says(await v.lines());
  await clean(v);
});

/** every piece of text and every control that can be seen, and which of them run into each other or off the screen */
const clashes = () => {
  const seen = (n) => { for (let e = n; e && e !== document.body; e = e.parentElement) { const c = getComputedStyle(e); if (c.visibility === 'hidden' || c.display === 'none' || +c.opacity < 0.15) return false; } return true; };
  const walk = document.createTreeWalker(document.querySelector('#bay'), NodeFilter.SHOW_TEXT), all = [], bad = [];
  while (walk.nextNode()) {
    const text = walk.currentNode, of = text.parentElement;
    if (!text.data.trim() || of.closest('.sr') || !seen(of)) continue;
    const r = document.createRange(); r.selectNodeContents(text);
    for (const b of r.getClientRects()) if (b.width > 1 && b.height > 1) all.push({ t: text.data.trim().slice(0, 32), of, x0: b.left + 1, x1: b.right - 1, y0: b.top + b.height * 0.2, y1: b.bottom - b.height * 0.2 });
  }
  for (const of of document.querySelectorAll('#bay button:not(.sheet-open)')) {
    if (!seen(of)) continue;
    // of a mark only the square is drawn; the rest of it is room for a thumb
    const b = of.getBoundingClientRect(), mark = of.matches('.mark') ? parseFloat(getComputedStyle(of, '::before').width) : 0, w = (mark || b.width) / 2, h = (mark || b.height) / 2, x = b.left + b.width / 2, y = b.top + b.height / 2;
    all.push({ t: mark ? `mark: ${of.getAttribute('aria-label')}` : `[${of.textContent}]`, of, x0: x - w, x1: x + w, y0: y - h, y1: y + h });
  }
  const columns = [...document.querySelectorAll('.order, .sheet:not([data-empty])')].map((n) => n.getBoundingClientRect());
  const css = getComputedStyle(document.querySelector('#bay')), [T, R, B, L] = ['t', 'r', 'b', 'l'].map((s) => parseFloat(css.getPropertyValue(`--safe-${s}`)));
  all.forEach((a, i) => {
    if (a.of instanceof SVGElement && columns.some((c) => a.x0 < c.right && c.left < a.x1 && a.y0 < c.bottom && c.top < a.y1)) bad.push(`"${a.t}" floats into a column`);
    if (!(a.of instanceof SVGElement) && (a.x0 < L || a.x1 > innerWidth - R || a.y0 < T || a.y1 > innerHeight - B)) bad.push(`"${a.t}" leaves the screen`);
    for (const b of all.slice(i + 1)) if (a.of !== b.of && a.of.parentElement !== b.of.parentElement && a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1) bad.push(`"${a.t}" on "${b.t}"`);
  });
  return bad;
};

test('no words and no controls on top of each other, on any screen, near or far', { timeout: 600000 }, async (t) => {
  const v = await enter(t, { w: 1280, h: 720 });
  /** once everything has faded in and out, and stays that way */
  const tidy = async (where) => {
    let bad, calm = 0;
    for (let i = 0; i < 40 && calm < 4; i++) { await wait(250); bad = await v.page.evaluate(clashes); calm = bad.length ? 0 : calm + 1; }
    assert.deepEqual(bad, [], where);
  };
  await v.wake();
  // off, chosen, looked at from close by as well, on the way back and turned: ready to move, waiting for another part, and the longest names there are
  const looks = [[[], null], [[], 'port'], [ORDER[0], 'top', 'near'], [ALL.slice(0, 10), 'soL'], [ALL.slice(0, 14), 'port', 'near'], [ALL.slice(0, 14), 'faL', 'back'], [ALL, null], [ALL, 'port', 'near'], [ALL, 'soL']];
  // the last two are a phone with a notch, on its side and with the page on its home screen
  const glass = await v.ctx.newCDPSession(v.page), none = { top: 0, right: 0, bottom: 0, left: 0 };
  for (const [w, h, safe] of [[1280, 720], [1024, 768], [667, 375], [768, 1024], [390, 844], [360, 740], [320, 568], [852, 393, { left: 59, right: 59, bottom: 21 }], [393, 852, { top: 59, bottom: 34 }]]) {
    await t.test(`${w} × ${h}${safe ? ' with a notch' : ''}`, async () => {
      await glass.send('Emulation.setSafeAreaInsetsOverride', { insets: { ...none, ...safe } });
      await v.page.setViewportSize({ width: w, height: h });
      for (const [off, focus, how] of looks) {
        const where = `${off.length} off, ${focus ?? 'nothing'} chosen${how === 'back' ? ', on the way back' : ''}`;
        await v.page.evaluate(([off, focus, back]) => {
          const { restore, app } = window.probe;
          restore(off, back ? 'close' : 'open'); app.service.setFocus(focus); app.stage.view.yawGoal = back ? 0.3 : 0;
          app.speech.say({ text: 'look as long as you like. then put me back together. panel first.', lag: 0, rank: 9 });
        }, [off, focus, how === 'back']);
        await tidy(where);
        if (how !== 'near') continue;
        const c = await v.at('seat', focus);
        await v.page.evaluate(([x, y]) => { const c = document.querySelector('#view'); for (let i = 0; i < 9; i++) c.dispatchEvent(new WheelEvent('wheel', { clientX: x, clientY: y, deltaY: -60, bubbles: true, cancelable: true })); }, [c.x, c.y]);
        await v.until(() => window.probe.state().moving < 3);
        await tidy(`${where}, close`);
        await v.page.keyboard.press('0');
      }
    });
  }
  await clean(v);
});

test('she keeps up with the hands, and lets every line be read', { timeout: 120000 }, async (t) => {
  const v = await enter(t, { w: 900, h: 600 });
  await v.wake();
  for (const pace of [1.4, 2.2, 3.5]) {
    const r = await v.page.evaluate(([parts, pace]) => {
      const { speech, voice } = window.probe.app, begun = [], brief = [];
      Object.assign(speech, { queue: [], line: null }); Object.assign(voice, { streak: 0, warmth: 0 });
      let t = 0, i = 0, line = null, ended = 0;
      while (i < parts.length || t < i * pace + 5) {
        if (i < parts.length && t >= i * pace) { voice.handle({ t: 'seat', id: parts[i], speed: 100, pace: 'gentle' }, { offCount: 15 - i, dir: 'close' }); i++; }
        speech.update(1 / 60); t += 1 / 60;
        if (speech.line !== line && line && speech.line) { if (t - ended < 0.7) brief.push(line.text); line = null; }
        if (speech.line && speech.line !== line && speech.at > 0) { line = speech.line; begun.push([line.text, line.about, parts[i - 1]]); }
        if (line && speech.at < line.text.length) ended = t;
      }
      return { begun, brief };
    }, [[...ALL].reverse(), pace]);
    assert.ok(r.begun.length >= 5, `${pace} s a part: only ${r.begun.length} lines`);
    for (const [text, about, now] of r.begun) assert.equal(about, now, `${pace} s a part: "${text}" is about ${about} while ${now} goes on`);
    assert.deepEqual(r.brief, [], 'lines taken away before they could be read');
    assert.ok(r.begun.some(([l]) => /good hands|slowed down|more like myself|so quietly|before you press|ask for you|second chair|stopped checking/.test(l)), `${pace} s a part: no warm line`);
  }
  await clean(v);
});

test('a letter she has typed stays where it is', { timeout: 120000 }, async (t) => {
  const v = await enter(t, { w: 1280, h: 720 }), lines = await herLines();
  await v.wake();
  for (const [w, h] of [[1280, 720], [390, 844], [320, 568]]) {
    await v.page.setViewportSize({ width: w, height: h });
    const moved = await v.page.evaluate((lines) => {
      const { speech } = window.probe.app, said = document.querySelector('.speech .said'), r = document.createRange();
      const place = (i) => { r.setStart(said.firstChild, i); r.setEnd(said.firstChild, i + 1); return r.getBoundingClientRect(); };
      return lines.filter((text) => {
        const typed = [];
        speech.queue = []; speech.begin({ text, lag: 0 });
        while (speech.at < text.length) { const n = speech.at; speech.update(1 / 30); for (let i = n; i < speech.at; i++) typed[i] = place(i); }
        return said.textContent.replaceAll('\n', ' ') !== text || typed.some((a, i) => { const b = place(i); return text[i] !== ' ' && Math.hypot(a.x - b.x, a.y - b.y) > 2; });
      });
    }, lines);
    assert.deepEqual(moved, [], `${w} × ${h}`);
  }
  await clean(v);
});

test('hairlines end on what is inside the openings, however far she is turned', { timeout: 120000 }, async (t) => {
  const v = await enter(t, { w: 1280, h: 720 });
  await v.wake();
  await v.page.evaluate((all) => window.probe.restore(all), ALL);
  await v.page.click('text=whole view');
  await v.calm();
  const stray = await v.page.evaluate(() => {
    const { app } = window.probe, { view, figure } = app.stage, g = document.createElement('canvas').getContext('2d'), out = [];
    for (const yaw of [-0.48, -0.24, 0, 0.24, 0.48]) {
      view.yaw = view.yawGoal = yaw; view.update(0); figure.sync(view.spin); figure.root.updateMatrixWorld(); app.leaders.update(0.5);
      for (const id of Object.keys(figure.openings)) {
        const { pin, root, roots } = app.leaders.leads[id], [x, y] = pin.getAttribute('transform').match(/-?[\d.]+/g).map(Number), seat = new Path2D(app.leaders.outline(id));
        const on = app.leaders.at(root.x, root.y, figure.depth(root.x, root.y, id), {}), off = Math.hypot(on.x - x, on.y - y);
        if (off > 1) out.push(`${id} at ${yaw}: ${off.toFixed(1)} px beside it`);
        for (const r of roots) { const q = app.leaders.at(r.x, r.y, r.z, {}); if (!g.isPointInPath(seat, q.x, q.y)) out.push(`${id} at ${yaw}: ${r.x}, ${r.y} is hidden behind the rim`); }
      }
    }
    return out;
  });
  assert.deepEqual(stray, []);
  await clean(v);
});

test('hairlines keep clear of loose parts, open seats and pins that are not theirs', { timeout: 240000 }, async (t) => {
  const v = await enter(t, { w: 1280, h: 720 });
  await v.wake();
  for (const [w, h] of [[1280, 720], [390, 844]]) {
    await v.page.setViewportSize({ width: w, height: h });
    for (const [n, whole] of [[5], [6], [8], [10], [14], [15], [15, true]]) {
      await v.page.evaluate(([off, whole]) => { const { restore, app } = window.probe; restore(off); app.service.setOverview(whole); }, [ALL.slice(0, n), !!whole]);
      await v.until((w) => { const { view, figure } = window.probe.app.stage; return view.width === w && window.probe.state().off.every((id) => figure.parts[id].morph > 0.9); }, w);
      await v.calm();
      const bad = await v.page.evaluate(() => {
        const { app } = window.probe, { leaders, service, stage: { figure, view } } = app, bad = [], S = () => ({ x: 0, y: 0, z: 0 });
        const loose = [...service.off], drawn = {}, solid = {};
        for (let i = 0; i < 40; i++) leaders.update(0.1);
        for (const id of loose) {
          const { path, pin, line } = leaders.leads[id], pts = [];
          solid[id] = []; figure.parts[id].eachPoint((p) => { const q = view.toScreen(figure.toWorld(p, p), S()); solid[id].push([q.x, q.y]); });
          const mid = leaders.centre(id), seen = mid.x > 0 && mid.y > 0 && mid.x < innerWidth && mid.y < innerHeight;
          if (!leaders.leads[id].shown) { if (seen) bad.push(`${id} hangs there without a line`); continue; }
          for (const piece of (path.getAttribute('d') ?? '').split('M').slice(1)) {
            const c = piece.split('L').map((s) => s.split(' ').map(Number));
            for (let i = 1; i < c.length; i++) { const [a, b] = [c[i - 1], c[i]], m = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]))); for (let k = 0; k <= m; k++) pts.push([a[0] + ((b[0] - a[0]) * k) / m, a[1] + ((b[1] - a[1]) * k) / m]); }
          }
          drawn[id] = { pts, at: pin.getAttribute('transform').match(/-?[\d.]+/g).map(Number) };
          if (seen && (line < 0.9 || pts.length < 15)) bad.push(`${id} hangs there without a line`);
        }
        const g = document.createElement('canvas').getContext('2d'), near = (pts, [x, y], d) => pts.some((p) => Math.hypot(p[0] - x, p[1] - y) < d);
        for (const [id, { pts }] of Object.entries(drawn)) for (const o of loose) if (o !== id) {
          if (solid[o].some((p) => near(pts, p, 1.5))) bad.push(`the line of ${id} runs over ${o}`);
          if (o in figure.openings) { const seat = new Path2D(leaders.outline(o)); if (pts.filter(([x, y]) => g.isPointInPath(seat, x, y)).length > 2) bad.push(`the line of ${id} runs over the open seat of ${o}`); }
          if (drawn[o] && near(pts, drawn[o].at, 9)) bad.push(`the line of ${id} touches the pin of ${o}`);
        }
        return bad;
      });
      assert.deepEqual(bad, [], `${w} × ${h}, ${n} off${whole ? ', whole view' : ''}`);
    }
  }
  await clean(v);
});
