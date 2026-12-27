import { cjk } from '../i18n';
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
  /** the line with its row breaks in place of the spaces there */
  private rows = '';
  private wait = 0;
  private at = 0;
  /** how long the finished line has been standing */
  private stood = 0;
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
    const rank = l.rank ?? 1, cur = this.line;
    if (rank === 0 && this.busy) return;
    // something more pressing, or the hands have moved on to another part: she drops what she was going to say
    this.queue = this.queue.filter((q) => (q.rank ?? 1) >= rank && !(q.about && l.about));
    if (cur && this.at < cur.text.length && rank > (cur.rank ?? 1)) this.line = null;
    else if (cur && this.at === 0 && cur.about && l.about) {
      const left = this.wait;
      this.begin(l); this.wait = Math.min(this.wait, Math.max(left, 0.2));
      return;
    }
    this.queue.push(l);
    if (this.queue.length > 3) this.queue.shift();
  }

  private begin(l: Line): void {
    this.line = l; this.at = 0; this.wait = l.lag ?? 0.6; this.stood = 0; this.spoke = false;
    flag(this.node, 'data-gone', false); flag(this.node, 'data-done', false); flag(this.node, 'data-thinking', true);
    this.fit();
  }

  /** breaks the line into rows for this screen, once and on the whole of it: left to the browser, a word could change rows while she is typing it */
  fit(): void {
    if (!this.line) return;
    const { text } = this.line, { words, said, unsaid } = this, r = document.createRange();
    const glyphs = cjk() || /[\u3040-\u30ff\u3400-\u9fff]/.test(text);
    let row = -Infinity, extra = 0;
    words.style.whiteSpace = 'normal'; said.textContent = ''; unsaid.textContent = this.rows = text;
    if (unsaid.firstChild) for (const { index: i } of text.matchAll(glyphs ? /\S/gu : /\S+/g)) {
      r.setStart(unsaid.firstChild, i); r.setEnd(unsaid.firstChild, i + 1);
      const y = r.getBoundingClientRect().top, at = i + extra;
      if (i > 0 && y > row + 2) {
        if (glyphs) { this.rows = `${this.rows.slice(0, at)}\n${this.rows.slice(at)}`; extra++; }
        else this.rows = `${this.rows.slice(0, at - 1)}\n${this.rows.slice(at)}`;
      }
      row = y;
    }
    words.style.whiteSpace = ''; this.show();
    this.box = words.getBoundingClientRect();
  }

  private show(): void { this.said.textContent = this.rows.slice(0, this.at); this.unsaid.textContent = this.rows.slice(this.at); }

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
        const wide = cjk() || /[\u3040-\u30ff\u3400-\u9fff]/.test(l.text);
        this.wait += (wide ? 0.042 : 0.026) + Math.random() * (wide ? 0.04 : 0.034) + (c === ' ' ? 0.018 : 0) + (!end && /[.?!。！？]/.test(c) ? 0.36 : /[,、，]/.test(c) ? 0.15 : 0) + (Math.random() < 0.035 ? 0.16 : 0);
      }
      this.show();
      if (this.at >= l.text.length) { flag(this.node, 'data-done', true); this.wait = 0; }
      return;
    }
    this.stood += dt;
    // time to read it to the end. A remark on what the hands are doing cuts that short, a warning does not wait
    const next = this.queue[0], wide = cjk() || /[\u3040-\u30ff\u3400-\u9fff]/.test(l.text), full = (wide ? 1.3 : 1.1) + l.text.length * (wide ? 0.072 : 0.032), pressing = next?.rank ?? 1;
    if (next && this.stood > (pressing >= 3 ? 0 : pressing === 2 ? 0.8 : full)) this.line = null;
    else if (this.stood > full + 4.5) { flag(this.node, 'data-gone', true); this.line = null; this.box = null; }
  }
}
