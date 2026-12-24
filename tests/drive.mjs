// hands for the tests, the screenshots and the walkthrough: opens the built site and moves a mouse or fingers over it
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { preview } from 'vite';

export const ORDER = [['shoeL', 'shoeR', 'sockL', 'sockR'], ['top', 'skirt'], ['faL', 'faR', 'shL', 'shR'], ['soL', 'soR', 'hiL', 'hiR'], ['port']];
const CHROME = process.env.CHROME ?? ['/usr/local/bin/google-chrome', '/usr/bin/google-chrome'].find(existsSync);
/** set GPU=1 to use the graphics card; without it everything is drawn in software, slowly but the same everywhere */
const SOFT = process.env.GPU ? [] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

export async function serve() {
  const s = await preview({ root: fileURLToPath(new URL('..', import.meta.url)), preview: { port: 4180, strictPort: false }, logLevel: 'error' });
  return { url: s.resolvedUrls.local[0], close: () => s.close() };
}

export const launch = (opts = {}) => chromium.launch({ executablePath: CHROME, args: SOFT, ...opts });

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** one visit. Everything the page asks for, says and complains about is kept */
export async function visit(browser, url, { w = 1280, h = 800, dpr = 0.35, aa = 0, scale = 1, touch = false, reduced = false, probe = true, context = {}, init, before } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: scale, hasTouch: touch, isMobile: touch, reducedMotion: reduced ? 'reduce' : 'no-preference', ...context });
  const page = await ctx.newPage();
  const requests = [], errors = [];
  page.on('request', (r) => requests.push(r.url()));
  page.on('pageerror', (e) => errors.push(String(e.stack ?? e)));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`${m.type()}: ${m.text()}`); });
  await page.addInitScript(() => {
    window.lines = []; window.violations = [];
    document.addEventListener('securitypolicyviolation', (e) => window.violations.push(`${e.violatedDirective} ${e.blockedURI}`));
    // her words as a screen reader gets them
    new MutationObserver(() => { const t = document.querySelector('p.sr')?.textContent; if (t && window.lines.at(-1) !== t) window.lines.push(t); }).observe(document, { childList: true, subtree: true, characterData: true });
  });
  if (init) await page.addInitScript(init);
  await before?.(page);
  await page.goto(`${url}${probe ? `?probe&dpr=${dpr}&aa=${aa}` : ''}`);
  const cdp = touch ? await ctx.newCDPSession(page) : null;

  const v = {
    ctx, page, requests, errors,
    state: () => page.evaluate(() => window.probe?.state()),
    lines: () => page.evaluate(() => window.lines),
    async wake() {
      await page.click('#gate-yes');
      await page.waitForFunction(() => window.probe?.state().awake, null, { timeout: 180000 });
    },
    until: (fn, arg, timeout = 90000) => page.waitForFunction(fn, arg, { timeout }),
    /** nothing in the air, camera at rest */
    calm: () => page.waitForFunction(() => { const s = window.probe.state(); return s.moving < 2 && !Object.values(s.phase).some((p) => p !== 'docked' && p !== 'seated'); }, null, { timeout: 120000 }),
    at: (what, id) => page.evaluate(([w, i]) => window.probe[w](i), [what, id]),
    /** where a hand could take hold of a part: its middle, or the nearest place that is not covered */
    grip: (id) => page.evaluate((i) => {
      const c = window.probe.seat(i);
      for (let d = 0; d < 320; d += 6) for (const [x, y] of [[c.x, c.y - d], [c.x, c.y + d], [c.x - d, c.y], [c.x + d, c.y]]) {
        if (x > 4 && y > 4 && x < innerWidth - 4 && y < innerHeight - 4 && window.probe.hit(x, y) === i && document.elementFromPoint(x, y)?.id === 'view') return { x, y };
      }
      return null;
    }, id),
    hit: (p) => page.evaluate(([x, y]) => window.probe.hit(x, y), [p.x, p.y]),

    // --------------------------------------------------------------- hands
    async down(p) { if (touch) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] }); else { await page.mouse.move(p.x, p.y); await page.mouse.down(); } },
    async to(p) { if (touch) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [p] }); else await page.mouse.move(p.x, p.y); },
    async up() { if (touch) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); else await page.mouse.up(); },
    /** straight from a to b at a steady speed, css px per second. A hand does not wait for the page to keep up */
    async glide(a, b, speed, step = 16) {
      const d = Math.hypot(b.x - a.x, b.y - a.y), ms = (d / speed) * 1000, t0 = performance.now(), sent = [];
      for (;;) {
        const k = Math.min(1, (performance.now() - t0) / ms);
        sent.push(v.to({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }));
        if (k >= 1) break;
        await wait(step);
      }
      await Promise.all(sent);
    },
    async drag(a, b, speed = 400, rest = 90) { await v.down(a); await wait(rest); await v.glide(a, b, speed); await wait(rest); await v.up(); },
    /** take a worn part to where it will float */
    async take(id, speed = 420) { await v.calm(); await v.drag(await v.at('seat', id), await v.at('dock', id), speed); },
    /** bring a floating part home: most of the way at one speed, the last of it slower */
    async home(id, speed = 420) {
      await v.calm();
      const a = await v.at('where', id), b = await v.at('seat', id), m = { x: a.x + (b.x - a.x) * 0.72, y: a.y + (b.y - a.y) * 0.72 };
      await v.down(a); await wait(90); await v.glide(a, m, speed); await v.glide(m, b, speed * 0.55);
      await v.until((i) => !window.probe.state().off.includes(i), id, 8000).catch(() => {});
      await v.up();
    },
    async pinch(c, from, to, ms = 700) {
      const at = (d) => [{ x: c.x - d / 2, y: c.y, id: 1 }, { x: c.x + d / 2, y: c.y, id: 2 }];
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(from) });
      for (let i = 1; i <= 12; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(from + ((to - from) * i) / 12) }); await wait(ms / 12); }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    },
    close: () => ctx.close(),
  };
  return v;
}

/** nothing went wrong, nothing left the page, nothing was kept */
export async function clean(v, url) {
  const origin = new URL(url).origin;
  assert.deepEqual(v.errors, []);
  assert.deepEqual(await v.page.evaluate(() => window.violations), []);
  assert.deepEqual(v.requests.filter((u) => !u.startsWith(origin) && !u.startsWith(`blob:${origin}`) && !u.startsWith('data:')), []);
  assert.deepEqual(await v.ctx.cookies(), []);
  assert.deepEqual(await v.page.evaluate(async () => [localStorage.length, sessionStorage.length, (await indexedDB.databases()).length, (await caches.keys()).length]), [0, 0, 0, 0]);
}

export { wait };
