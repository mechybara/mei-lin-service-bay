import type { PartId } from '../assets';
import { t, tf } from '../i18n';
import { SHEETS, type Signal } from '../service/parts';
import { NAMES } from '../service/rules';
import type { Pace, Service } from '../service/service';
import type { Stage } from '../stage/stage';
import { el, flag, text } from './dom';

const WORD: Record<Pace, string> = { gentle: 'gentle', brisk: 'a little quick', hard: 'too fast' };
const N = 132;

/** one sheet per part. Half of the readings listen to the figure on the table, so they move when she does */
export class Sheet {
  readonly node: HTMLElement;
  private readonly title = el('h2');
  private readonly no = el('span.sheet-no');
  /** on a phone the sheet is closed most of the time: one reading, or what the part waits for, under its name */
  private readonly peek = [el('span'), el('b')] as const;
  private readonly list = el('dl');
  private readonly canvas = el('canvas', { width: 504, height: 92 });
  private readonly traceName = el('p.sheet-trace');
  private readonly note = el('p.sheet-note');
  private readonly hands = el('p.sheet-hands');
  private readonly act = el('button.sheet-do', { type: 'button' });
  private readonly open = el('button.sheet-open', { type: 'button', 'aria-expanded': 'false' }, el('span.sr', {}, t('Show readings')));
  private readonly g = this.canvas.getContext('2d')!;
  private id: PartId | null = null;
  private values: HTMLElement[] = [];
  private readonly trace = new Float32Array(N);
  private head = 0;
  private clock = 0;
  private slow = 0;
  private readonly handled = new Map<PartId, { mm: number; pace: Pace; way: 'off' | 'on' }>();

  constructor(private readonly three: Stage, private readonly service: Service, onDo: (id: PartId) => void) {
    const body = el('div.sheet-body', {}, el('div', {}, this.list, this.canvas, this.traceName, this.note, this.hands));
    this.node = el('aside.sheet.ui', { 'aria-label': t('Diagnostics'), 'data-empty': true }, el('div.sheet-head', {}, this.title, this.no, el('p.sheet-peek', {}, ...this.peek)), body, this.act, this.open);
    this.act.addEventListener('click', () => { if (this.id) onDo(this.id); });
    this.open.addEventListener('click', () => this.expand(!this.node.hasAttribute('data-tall')));
  }

  expand(on: boolean): void { flag(this.node, 'data-tall', on); this.open.setAttribute('aria-expanded', String(on)); this.slow = 1; }

  relabel(): void { if (this.id) this.show(this.id); }

  /** how the hands were on this part */
  touch(id: PartId, cssSpeed: number, pace: Pace, way: 'off' | 'on'): void {
    // one plate pixel is close to a millimetre on her
    this.handled.set(id, { mm: Math.round(cssSpeed / this.three.view.scale / 10) * 10, pace, way });
    if (id === this.id) this.showHands();
  }

  private showHands(): void {
    const h = this.id ? this.handled.get(this.id) : undefined;
    this.hands.replaceChildren();
    if (h) { this.hands.append(t(h.way === 'off' ? 'taken off at ' : 'put back at '), el('b', {}, `${Math.max(20, h.mm)} mm/s`), `, ${t(WORD[h.pace])}`); this.hands.dataset.pace = h.pace; }
  }

  private show(id: PartId): void {
    this.id = id;
    const s = SHEETS[id];
    text(this.title, t(NAMES[id])); text(this.no, s.no); text(this.note, t(s.note)); text(this.traceName, t(s.traceLabel));
    this.values = [];
    this.list.replaceChildren(...s.readings.map((r) => {
      const v = el('span');
      this.values.push(v);
      return el('div', {}, el('dt', {}, t(r.label)), el('dd', {}, v, ...(r.unit ? [el('i', {}, r.unit)] : [])));
    }));
    this.showHands();
    // start with a full history rather than an empty graph
    for (let i = 0; i < N; i++) this.trace[i] = this.read(s.trace, (i - N) / 30);
    this.head = 0; this.slow = 1;
    flag(this.node, 'data-empty', false);
  }

  private read(s: Signal, ahead = 0): number {
    const t = this.three.time + ahead, { shared } = this.three.figure;
    const wob = (a: number, b: number, c: number) => Math.sin(t * a) * 0.5 + Math.sin(t * b + 1.3) * 0.3 + Math.sin(t * c + 2.1) * 0.2;
    if (s === 'breath') return ahead < 0 ? 0.5 - 0.5 * Math.cos(((t % 4.4) / 4.4) * Math.PI * 2) : (shared.uBreath.value as number);
    if (s === 'balance') return 0.5 + 0.28 * wob(0.9, 2.1, 5.3) + (ahead < 0 ? 0 : this.three.view.swing * 0.7);
    if (s === 'grip') return 0.45 + 0.13 * wob(1.7, 6.1, 13) + (Math.sin(t * 0.7) > 0.93 ? 0.3 : 0);
    if (s === 'pulse') { const p = (t * 1.05) % 1; return 0.18 + 0.62 * Math.exp(-(((p - 0.2) / 0.035) ** 2)) + 0.2 * Math.exp(-(((p - 0.42) / 0.07) ** 2)); }
    return 0.5;
  }

  update(dt: number): void {
    const id = this.service.focus;
    if (!id) { flag(this.node, 'data-empty', true); this.id = null; return; }
    if (id !== this.id) this.show(id);
    const s = SHEETS[id];
    this.clock += dt;
    const steps = Math.floor(this.clock * 30), v0 = this.trace[(this.head + N - 1) % N], v1 = this.read(s.trace);
    this.clock -= steps / 30;
    for (let i = 1; i <= steps; i++) { this.trace[this.head] = s.trace === 'pulse' ? this.read('pulse', (i - steps) / 30) : v0 + ((v1 - v0) * i) / steps; this.head = (this.head + 1) % N; }
    this.draw();
    this.slow += dt;
    if (this.slow > 0.16) {
      this.slow = 0;
      s.readings.forEach((r, i) => {
        if (typeof r.value === 'string') { text(this.values[i], t(r.value)); return; }
        const m = r.signal ? (this.read(r.signal) - 0.5) * 2 * (r.gain ?? 1) : r.drift ? r.drift * Math.sin(this.three.time * 0.31 + i) : 0;
        text(this.values[i], (r.value + m).toFixed(r.digits ?? 0));
      });
      const off = this.service.isOff(id), needs = this.service.needs(id), held = this.service.holding === id || this.service.states[id].auto !== null;
      const waits = !held && needs.length > 0 ? tf('waits for the {what}', { what: t(NAMES[needs[0]]) }) : '', first = s.readings[0];
      text(this.act, held ? t('in your hand') : waits || t(off ? 'put it back' : 'take it off'));
      flag(this.act, 'data-waits', waits !== '');
      const dead = held || waits !== '';
      if (this.act.disabled !== dead) this.act.disabled = dead;
      const tall = this.node.hasAttribute('data-tall'), plain = waits || (tall ? t('close') : '');
      text(this.peek[0], plain || `${t(first.label)} `); text(this.peek[1], plain ? '' : `${this.values[0].textContent} ${first.unit ?? ''}`.trimEnd());
      this.node.setAttribute('aria-label', t('Diagnostics'));
      this.open.querySelector('.sr')!.textContent = t('Show readings');
    }
  }

  private draw(): void {
    const { g, canvas: c } = this, w = c.width, h = c.height;
    g.clearRect(0, 0, w, h);
    g.lineWidth = 2; g.lineJoin = 'round';
    g.strokeStyle = 'rgb(243 233 230 / .16)';
    g.beginPath(); g.moveTo(0, h - 1); g.lineTo(w, h - 1); g.stroke();
    g.strokeStyle = 'rgb(243 233 230 / .88)';
    g.beginPath();
    for (let i = 0; i < N; i++) {
      const v = Math.min(1, Math.max(0, this.trace[(this.head + i) % N])), x = (i / (N - 1)) * (w - 10), y = h - 8 - v * (h - 18);
      if (i) g.lineTo(x, y); else g.moveTo(x, y);
    }
    g.stroke();
    const v = Math.min(1, Math.max(0, this.trace[(this.head + N - 1) % N]));
    g.fillStyle = '#ff9a9d'; g.fillRect(w - 14, h - 8 - v * (h - 18) - 4, 8, 8);
  }
}
