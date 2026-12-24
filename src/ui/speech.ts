import type { Line } from '../service/voice';
import { el, flag } from './dom';

/** her voice: she thinks, then types, with the small hesitations of someone choosing words */
export class Speech {
  readonly node = el('p.speech.ui', { 'aria-hidden': 'true', 'data-gone': true });
  readonly live = el('p.sr', { 'aria-live': 'polite' });
  private readonly said = el('span.said');
  private readonly unsaid = el('span.unsaid');
  private queue: Line[] = [];
  private line: Line | null = null;
  private wait = 0;
  private at = 0;
  private hold = 0;
  private spoke = false;
  private readonly words = el('span', {}, this.said, el('span.caret'), this.unsaid);
  /** where the words stand on the screen, while there are any */
  box: DOMRect | null = null;

  constructor() { this.node.append(this.words); }

  get busy(): boolean { return this.line !== null || this.queue.length > 0; }
  /** true while letters are arriving */
  get talking(): boolean { return this.line !== null && this.wait <= 0 && this.at < this.line.text.length; }
  /** nothing left to say or to finish saying */
  get settled(): boolean { return this.queue.length === 0 && (this.line === null || this.at >= this.line.text.length); }
  get history(): string { return this.live.textContent ?? ''; }

  say(l: Line): void {
    const rank = l.rank ?? 1;
    // something more pressing: she drops what she was going to say
    this.queue = this.queue.filter((q) => (q.rank ?? 1) >= rank);
    const cur = this.line, done = cur && this.at >= cur.text.length;
    if (cur && !done && rank > (cur.rank ?? 1)) this.line = null;
    if (cur && done && rank >= 2) this.line = null;
    if (rank === 0 && this.busy) return;
    this.queue.push(l);
    if (this.queue.length > 3) this.queue.shift();
  }

  private begin(l: Line): void {
    this.line = l; this.at = 0; this.wait = l.lag ?? 0.6; this.hold = 1.1 + l.text.length * 0.032; this.spoke = false;
    this.said.textContent = ''; this.unsaid.textContent = l.text;
    flag(this.node, 'data-gone', false); flag(this.node, 'data-done', false); flag(this.node, 'data-thinking', true);
    this.box = this.words.getBoundingClientRect();
  }

  update(dt: number): void {
    if (!this.line) {
      const n = this.queue.shift();
      if (n) this.begin(n); else return;
    }
    const l = this.line!;
    if (this.wait > 0) { this.wait -= dt; if (this.wait > 0) return; }
    if (this.at < l.text.length) {
      if (!this.spoke) { this.spoke = true; this.live.textContent = l.text; flag(this.node, 'data-thinking', false); }
      while (this.wait <= 0 && this.at < l.text.length) {
        const c = l.text[this.at++], end = this.at >= l.text.length;
        this.wait += (0.026 + Math.random() * 0.034) + (c === ' ' ? 0.018 : 0) + (!end && /[.?!]/.test(c) ? 0.36 : c === ',' ? 0.15 : 0) + (Math.random() < 0.035 ? 0.16 : 0);
      }
      this.said.textContent = l.text.slice(0, this.at);
      this.unsaid.textContent = l.text.slice(this.at);
      if (this.at >= l.text.length) { flag(this.node, 'data-done', true); this.wait = 0; }
      return;
    }
    this.hold -= dt;
    if (this.hold < 0 && this.queue.length) { this.line = null; return; }
    if (this.hold < -4.5) { flag(this.node, 'data-gone', true); this.line = null; this.box = null; }
  }
}
