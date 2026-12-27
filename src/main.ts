import '@fontsource/averia-serif-libre/latin-300.css';
import '@fontsource/averia-serif-libre/latin-400.css';
import './ui/style.css';
import { boot, onLang, t, tf } from './i18n';

boot();

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const gate = $('gate'), yes = $<HTMLButtonElement>('gate-yes'), no = $<HTMLButtonElement>('gate-no');
const status = gate.querySelector<HTMLElement>('.gate-load')!;
let closed = false;
let loadPct: number | null = null;
let loadErr: 'net' | 'gl' | null = null;

const paintStatus = () => {
  if (loadErr === 'net') status.textContent = t('Something the bay needs did not arrive. Check your connection, then reload.');
  else if (loadErr === 'gl') status.textContent = t('The bay could not start. It needs WebGL 2, so try a current browser with hardware acceleration switched on, then reload.');
  else if (loadPct === null) status.textContent = '';
  else if (loadPct < 0) status.textContent = t('Waking the bay');
  else status.textContent = tf('Waking the bay, {n}%', { n: loadPct });
};

const paintClosed = () => {
  if (!closed) return;
  const box = gate.querySelector<HTMLElement>('.gate-text')!;
  const h = box.querySelector('h1'), p = box.querySelector('p');
  if (h) h.textContent = t('Then the door stays closed.');
  if (p) p.textContent = t('Thank you for saying so. Nothing behind it was loaded.');
};

onLang(() => { paintStatus(); paintClosed(); });

/** nothing of her is requested before the answer: the app and its art load from here */
yes.addEventListener('click', async () => {
  gate.dataset.busy = '';
  yes.disabled = no.disabled = true;
  loadPct = -1; loadErr = null; paintStatus();
  let failed = false;
  try {
    const { App } = await import('./app');
    const app = new App($('bay'));
    await app.load((f) => { if (!failed) { loadPct = Math.round(f * 100); paintStatus(); } });
    loadPct = null; paintStatus();
    gate.dataset.open = '';
    const up = matchMedia('(prefers-reduced-motion: reduce)').matches ? 300 : 1150;
    setTimeout(() => app.begin(), up);
    setTimeout(() => gate.remove(), 2600);
  } catch (e) {
    console.error(e);
    failed = true; // files still on their way go on reporting
    loadErr = document.createElement('canvas').getContext('webgl2') ? 'net' : 'gl';
    paintStatus();
  }
});

no.addEventListener('click', () => {
  const box = gate.querySelector<HTMLElement>('.gate-text')!;
  const h = document.createElement('h1'), p = document.createElement('p');
  closed = true;
  h.textContent = t('Then the door stays closed.');
  p.textContent = t('Thank you for saying so. Nothing behind it was loaded.');
  h.tabIndex = -1;
  box.replaceChildren(h, p);
  h.focus();
});
