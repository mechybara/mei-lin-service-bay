import type { Figure } from './figure';
import type { View } from './view';

const ease = (a: number, b: number, k: number, dt: number) => b + (a - b) * Math.exp(-k * dt);
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/** breath, blinks, gaze and the small shifts of a head that is listening */
export class Life {
  /** 0 asleep, 1 awake */
  awake = 1;
  smile = 0;
  blush = 0;
  /** where her attention is, -1..1 across the screen */
  readonly look = { x: 0, y: 0 };
  /** breaths get longer when she trusts the hands */
  calm = 0.5;
  /** a small startle, decays on its own */
  flinch = 0;
  still = false;

  private phase = 0;
  private lid = 0;
  private nextBlink = 2.2;
  private blinkT = -1;
  private again = false;
  private readonly gaze = { x: 0, y: 0, sx: 0, sy: 0, t: 0 };
  private readonly head = { x: 0, y: 0, r: 0 };
  private smileNow = 0;
  private blushNow = 0;

  update(dt: number, t: number, figure: Figure, view: View): void {
    const { shared, face } = figure;
    this.flinch = ease(this.flinch, 0, 3.2, dt);

    this.phase = (this.phase + dt / (3.7 + 1.5 * this.calm - 1.2 * this.flinch)) % 1;
    const p = this.phase < 0.42 ? this.phase / 0.42 : 1 - (this.phase - 0.42) / 0.58;
    const breath = p * p * (3 - 2 * p);
    shared.uBreath.value = (this.still ? 0.25 : 1) * breath * (0.75 + 0.25 * this.awake);
    shared.uTime.value = this.still ? 0 : t;
    shared.uSwing.value = ease(shared.uSwing.value as number, this.still ? 0 : view.swing, 4, dt);

    if (this.awake > 0.9) {
      this.nextBlink -= dt;
      if (this.nextBlink <= 0 && this.blinkT < 0) { this.blinkT = 0; this.again = !this.again && Math.random() < 0.16; this.nextBlink = this.again ? 0.32 : rnd(2.4, 6.2); }
    }
    let blink = 0;
    if (this.blinkT >= 0) {
      this.blinkT += dt;
      const c = this.blinkT;
      blink = c < 0.075 ? c / 0.075 : c < 0.11 ? 1 : Math.max(0, 1 - (c - 0.11) / 0.15);
      if (c > 0.27) this.blinkT = -1;
    }
    this.lid = ease(this.lid, 1 - this.awake, 5, dt);
    // a warm smile lifts the lower lids a touch, a flinch closes them
    face.uBlink.value = Math.min(1, Math.max(blink * blink * (3 - 2 * blink), this.lid, this.smileNow * 0.13, this.flinch * 0.55));

    const g = this.gaze;
    g.t -= dt;
    if (g.t <= 0) { g.t = rnd(0.7, 2.6); g.sx = rnd(-0.16, 0.16); g.sy = rnd(-0.1, 0.1); }
    g.x = ease(g.x, this.awake * (this.look.x + (this.still ? 0 : g.sx)), 16, dt);
    g.y = ease(g.y, this.awake * (this.look.y + (this.still ? 0 : g.sy)), 16, dt);
    face.uGaze.value.set(Math.max(-1, Math.min(1, g.x)) * 2.3, Math.max(-1, Math.min(1, g.y)) * 1.5);

    const h = this.head, drift = this.still ? 0 : 1;
    h.x = ease(h.x, this.look.x * 1.6 * this.awake + drift * 0.5 * Math.sin(t * 0.41), 2.4, dt);
    h.y = ease(h.y, this.look.y * 1.3 * this.awake + (1 - this.awake) * 3.2 + drift * 0.3 * Math.sin(t * 0.57 + 1) - this.flinch * 1.4, 2.4, dt);
    h.r = ease(h.r, this.look.x * 0.011 * this.awake + this.smileNow * 0.007 + drift * 0.003 * Math.sin(t * 0.29 + 2), 2, dt);
    shared.uHead.value.set(h.x, h.y, h.r);

    this.smileNow = ease(this.smileNow, this.smile, 1.8, dt);
    this.blushNow = ease(this.blushNow, this.blush, 1.0, dt);
    face.uSmile.value = this.smileNow;
    face.uBlush.value = this.blushNow;
  }
}
