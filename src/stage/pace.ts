/** slower than this, ms per picture, and something has to give */
const SLOW = 25;
const FLOOR = 0.6;

/**
 * Trades sharpness for steadiness when the machine cannot keep up, and tries it back once in a while.
 * A phone or laptop saving power holds every page to 30 pictures a second however little there is to draw. Fewer pixels
 * buy nothing there, so every way down has to pay for itself or it is given back.
 */
export class Pace {
  /** edge smoothing is the last thing to go, and it does not come back */
  plain = false;
  private frames = 0;
  private spent = 0;
  private steady = 0;
  private patience = 4;
  private limit = SLOW;
  /** where the present way down began */
  private from: { ms: number; dpr: number } | null = null;
  private pays = false;

  constructor(public dpr: number) {}

  /** one more picture took this long, on a screen with this many pixels to the point. True when something has changed */
  tick(ms: number, cap: number): boolean {
    this.frames++; this.spent += ms;
    if (this.frames < 45) return false;
    const avg = this.spent / this.frames, { dpr, plain } = this;
    this.frames = 0; this.spent = 0;
    const next = avg > this.limit ? this.less(avg) : this.more(avg, cap);
    if (Math.abs(next - dpr) > 0.02) this.dpr = next;
    return this.dpr !== dpr || this.plain !== plain;
  }

  private less(avg: number): number {
    this.patience = Math.min(64, this.patience * 2); this.steady = 0;
    if (this.from && avg < this.from.ms * 0.85) { this.pays = true; this.from = null; }
    this.from ??= { ms: avg, dpr: this.dpr };
    if (this.dpr <= Math.max(FLOOR, this.from.dpr * 0.62)) {
      // well under half the pixels and no faster, or nothing left to give: this is as fast as it goes
      const { dpr } = this.from;
      this.from = null; this.limit = avg * 1.25;
      return dpr;
    }
    if (this.pays && this.dpr < 0.75) this.plain = true;
    return Math.max(FLOOR, this.dpr * (avg > 45 ? 0.7 : 0.85));
  }

  private more(avg: number, cap: number): number {
    this.from = null;
    if (avg < SLOW) this.limit = SLOW;
    if (this.dpr > cap) return cap;
    if (avg > 18.5 || this.dpr === cap || ++this.steady <= this.patience) return this.dpr;
    this.steady = 0;
    return Math.min(cap, this.dpr * 1.15);
  }
}
