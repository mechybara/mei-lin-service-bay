// the six pictures: closed, halfway and open, on a desk and on a phone. Every state is reached by dragging, then drawn once at full size
//   npm run build && npm run shots [-- <folder> [desktop|mobile]]
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { launch, ORDER, serve, visit, wait } from './drive.mjs';

const [out = 'tests/out', only] = process.argv.slice(2);
const SIZES = { desktop: { w: 1440, h: 900, scale: 2 }, mobile: { w: 390, h: 844, scale: 2, touch: true } };

mkdirSync(out, { recursive: true });
const site = await serve(), browser = await launch();

for (const [name, size] of Object.entries(SIZES)) {
  if (only && only !== name) continue;
  const v = await visit(browser, site.url, size);

  /** full sharpness for one picture, then back to the quick one the hands need */
  const shoot = async (label) => {
    const draw = (dpr, samples) => v.page.evaluate(([w, h, dpr, samples]) => {
      const { stage } = window.probe.app;
      stage.life.nextBlink = 20;
      stage.post.main.samples = samples; stage.post.main.dispose(); stage.resize(w, h, dpr);
      return new Promise((done) => { let n = 3; const tick = () => (n-- ? requestAnimationFrame(tick) : done()); tick(); });
    }, [size.w, size.h, dpr, samples]);
    await draw(size.scale, 4);
    const file = join(out, `mei_${name}_${label}.png`);
    await v.page.screenshot({ path: file, timeout: 240000 });
    await draw(0.35, 0);
    console.log(file);
  };
  const said = (text) => v.until((t) => document.querySelector('.speech .said')?.textContent.replaceAll('\n', ' ') === t && document.querySelector('.speech').hasAttribute('data-done'), text);

  await v.wake();
  await said("hello, user. i'm awake.");
  await shoot('1_closed');

  for (const id of [...ORDER[0], ...ORDER[1], 'shL', 'shR']) await v.take(id);
  await v.calm();
  const a = await v.at('seat', 'faR'), b = await v.at('dock', 'faR');
  await v.down(a); await wait(120);
  await v.glide(a, { x: a.x + (b.x - a.x) * 0.8, y: a.y + (b.y - a.y) * 0.8 - 6 }, 300);
  await said('easy. that latch has feeling.');
  await shoot('2_mid_disassembly');
  await v.up();

  for (const id of ['faL', ...ORDER[3], ...ORDER[4]]) await v.take(id);
  await said('the two blue lights are me. one for thinking, one for everything else.');
  await v.calm();
  await shoot('3_abdominal_port_open');

  if (v.errors.length) { console.error(v.errors.join('\n')); process.exitCode = 1; }
  await v.close();
}

await browser.close(); await site.close();
