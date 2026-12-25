// the picture that links to the site carry, drawn by the site itself:
//   npm run build && npm run card [-- <file>]
import { launch, serve, visit, wait } from './drive.mjs';

const W = 1200, H = 630, [out = 'public/card.jpg'] = process.argv.slice(2);
// dressed, with the work showing. The frame is in px of the front plate; the space on the left is for her name
const OFF = ['faL', 'faR', 'soL', 'soR', 'port'], FRAME = { x0: 322, y0: -14, x1: 622, y1: 800 }, LEFT = 222;

const site = await serve(), browser = await launch();
const v = await visit(browser, site.url, { w: W, h: H, dpr: 0.5 });
await v.wake();
await v.page.evaluate(([off, frame, left]) => {
  const { app, restore } = window.probe, { view } = app.stage, bay = document.querySelector('#bay');
  restore(off);
  // the panel floats a little nearer than on the site, or the edge would cut it
  const panel = app.service.states.port; panel.dock.x -= 48; panel.mesh.pos.x -= 48;
  view.insets = { t: 0, r: 0, b: 0, l: left };
  view.frame(frame, { snap: true });
  view.yawGoal = view.yaw = 0;
  bay.style.setProperty('--col-r', '-52px'); // no column of text on the right, so no shade for one
  for (const n of bay.children) if (!n.matches('#view, .leaders')) n.style.setProperty('display', 'none', 'important');
  for (const n of document.querySelectorAll('.leaders text')) n.style.setProperty('display', 'none', 'important');
  const line = (text, css) => { const p = document.createElement('p'); p.textContent = text; Object.assign(p.style, css); return p; };
  const words = document.createElement('div');
  Object.assign(words.style, { position: 'absolute', left: '64px', top: '150px', width: '430px', zIndex: 5 });
  const serif = 'var(--serif)', mono = 'var(--mono)';
  words.append(
    line('Mei Lin', { font: `400 104px/1 ${serif}`, letterSpacing: '-.02em' }),
    line('ML-0027', { font: `400 27px/1 ${mono}`, fontStretch: '82%', color: '#ff9a9d', marginTop: '20px' }),
    line('easy. that latch has feeling.', { font: `300 37px/1.24 ${serif}`, marginTop: '44px', width: '290px' }),
  );
  bay.append(words);
}, [OFF, FRAME, LEFT]);
await wait(2500);
await v.page.evaluate(([w, h]) => {
  const { stage } = window.probe.app;
  stage.life.nextBlink = 20; stage.post.main.samples = 4; stage.post.main.dispose(); stage.resize(w, h, 2);
  return new Promise((done) => { let n = 3; const tick = () => (n-- ? requestAnimationFrame(tick) : done()); tick(); });
}, [W, H]);
await v.page.screenshot({ path: out, type: 'jpeg', quality: 88, timeout: 240000 });
if (v.errors.length) { console.error(v.errors.join('\n')); process.exitCode = 1; }
await browser.close(); await site.close();
console.log(out);
