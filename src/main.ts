import '@fontsource/averia-serif-libre/latin-300.css';
import '@fontsource/averia-serif-libre/latin-400.css';
import './ui/style.css';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const gate = $('gate'), yes = $<HTMLButtonElement>('gate-yes'), no = $<HTMLButtonElement>('gate-no');
const status = gate.querySelector<HTMLElement>('.gate-load')!;

/** nothing of her is requested before the answer: the app and its art load from here */
yes.addEventListener('click', async () => {
  gate.dataset.busy = '';
  yes.disabled = no.disabled = true;
  status.textContent = 'Waking the bay';
  let failed = false;
  try {
    const { App } = await import('./app');
    const app = new App($('bay'));
    await app.load((f) => { if (!failed) status.textContent = `Waking the bay, ${Math.round(f * 100)}%`; });
    status.textContent = '';
    gate.dataset.open = '';
    const up = matchMedia('(prefers-reduced-motion: reduce)').matches ? 300 : 1150;
    setTimeout(() => app.begin(), up);
    setTimeout(() => gate.remove(), 2600);
  } catch (e) {
    console.error(e);
    failed = true; // files still on their way go on reporting
    status.textContent = document.createElement('canvas').getContext('webgl2')
      ? 'Something the bay needs did not arrive. Check your connection, then reload.'
      : 'The bay could not start. It needs WebGL 2, so try a current browser with hardware acceleration switched on, then reload.';
  }
});

no.addEventListener('click', () => {
  const box = gate.querySelector<HTMLElement>('.gate-text')!;
  const h = document.createElement('h1'), p = document.createElement('p');
  h.textContent = 'Then the door stays closed.';
  p.textContent = 'Thank you for saying so. Nothing behind it was loaded.';
  h.tabIndex = -1;
  box.replaceChildren(h, p);
  h.focus();
});
