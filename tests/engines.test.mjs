// the same site in every engine: an iPhone opens it in WebKit. One that is not installed is skipped:
//   npx playwright install --with-deps webkit firefox
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { firefox, webkit } from 'playwright';
import { clean, launch, ORDER, serve, visit, wait } from './drive.mjs';

const ENGINES = {
  chrome: { start: launch },
  webkit: { type: webkit, start: () => webkit.launch() },
  firefox: { type: firefox, start: () => firefox.launch({ firefoxUserPrefs: { 'webgl.force-enabled': true } }) },
};

let site;
before(async () => { site = await serve(); });
after(() => site?.close());

/** a small copy of what the canvas shows */
const picture = (v) => v.page.evaluate(() => {
  const { gl, stage } = window.probe.app, c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = 96; c.height = 64;
  stage.draw(); g.drawImage(gl.domElement, 0, 0, 96, 64);
  return [...g.getImageData(0, 0, 96, 64).data].filter((_, i) => i % 4 < 3);
});
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
const apart = (a, b) => mean(a.map((x, i) => Math.abs(x - b[i])));

for (const [name, { type, start }] of Object.entries(ENGINES)) {
  const skip = type !== undefined && !existsSync(type.executablePath()) && `${name} is not installed`;
  test(`${name}: she wakes, comes apart by hand, and is still there after the graphics context is taken away`, { timeout: 300000, skip }, async (t) => {
    const browser = await start(); t.after(() => browser.close());
    const v = await visit(browser, site.url, { w: 900, h: 600 });
    await v.wake();
    await v.until(() => window.lines[0] === "hello, user. i'm awake.");
    const closed = await picture(v);
    assert.ok(mean(closed) > 12, `the closed picture is ${mean(closed).toFixed(1)} bright`);

    for (const id of ['shoeL', 'shoeR']) await v.take(id);
    assert.deepEqual((await v.state()).off, ['shoeL', 'shoeR']);
    await v.page.evaluate((all) => window.probe.restore(all), ORDER.flat());
    await v.calm(); await wait(1500);
    const open = await picture(v);
    assert.ok(apart(open, closed) > 12, `open and closed are only ${apart(open, closed).toFixed(1)} apart`);
    await clean(v, site.url);

    // what a phone does to a tab in the background
    await v.page.evaluate(() => new Promise((done) => {
      const { gl } = window.probe.app;
      gl.domElement.addEventListener('webglcontextrestored', () => done(), { once: true });
      gl.forceContextLoss(); setTimeout(() => gl.forceContextRestore(), 500);
    }));
    await wait(1500);
    const back = await picture(v);
    assert.ok(apart(back, open) < 4, `after the loss the picture is ${apart(back, open).toFixed(1)} off`);
  });
}
