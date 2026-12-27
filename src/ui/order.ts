import type { PartId } from '../assets';
import { t, tf } from '../i18n';
import { NAMES, STAGES } from '../service/rules';
import type { Service } from '../service/service';
import { PARTS } from '../stage/figure';
import { el, flag, text } from './dom';

/** the order of the work, one of her printed marks per part. It is also the way in from the keyboard */
export class Order {
  readonly node: HTMLElement;
  readonly turn = el('button.order-turn', { type: 'button', disabled: true }, 'reassemble');
  private readonly rows: HTMLLIElement[] = [];
  private readonly marks = {} as Record<PartId, HTMLButtonElement>;

  constructor(private readonly service: Service, on: { pick(id: PartId): void; hover(id: PartId | null): void; turn(): void }) {
    const ol = el('ol');
    STAGES.forEach((s) => {
      const marks = el('div.marks');
      for (const id of s.parts) {
        const b = el('button.mark', { type: 'button' });
        b.addEventListener('click', () => on.pick(id));
        b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') on.hover(id); });
        b.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') on.hover(null); });
        b.addEventListener('focus', () => { if (b.matches(':focus-visible')) on.hover(id); });
        b.addEventListener('blur', () => on.hover(null));
        this.marks[id] = b; marks.append(b);
      }
      const li = el('li', {}, el('span.order-title', {}, s.title), marks);
      this.rows.push(li); ol.append(li);
    });
    this.turn.addEventListener('click', on.turn);
    this.node = el('nav.order.ui', { 'aria-label': t('Order of service') }, ol, this.turn);
  }

  update(): void {
    const s = this.service, next = s.next(), full = s.off.size === PARTS.length;
    this.node.setAttribute('aria-label', t('Order of service'));
    this.rows.forEach((r, i) => { flag(r, 'data-now', i === s.stage); if (i === s.stage) r.setAttribute('aria-current', 'step'); else r.removeAttribute('aria-current'); text(r.querySelector('.order-title')!, t(STAGES[i].title)); });
    for (const id of PARTS) {
      const b = this.marks[id], off = s.isOff(id), can = s.can(id);
      flag(b, 'data-off', off); flag(b, 'data-next', next.includes(id)); flag(b, 'data-focus', s.focus === id);
      const what = t(NAMES[id]), need = t(NAMES[s.needs(id)[0]] ?? '');
      const label = off ? (can ? tf('Put the {what} back', { what }) : tf('{what}, off. Waits for the {need}', { what, need })) : can ? tf('Take the {what} off', { what }) : tf('{what}, on. Waits for the {need}', { what, need });
      if (b.getAttribute('aria-label') !== label) b.setAttribute('aria-label', label);
    }
    text(this.turn, t(s.dir === 'close' && s.off.size > 0 ? 'open further' : 'reassemble'));
    const dead = s.off.size === 0 || (s.dir === 'close' && full);
    if (this.turn.disabled !== dead) this.turn.disabled = dead;
    flag(this.turn, 'data-due', full && s.dir === 'open');
  }
}
