/** small mechanical sounds, synthesised on the spot. Off until asked for */
export class Sound {
  on = false;
  private ctx: AudioContext | null = null;
  private out!: GainNode;
  private noise!: AudioBuffer;

  toggle(): boolean {
    this.on = !this.on;
    if (this.on && !this.ctx) this.build();
    if (this.ctx) {
      if (this.on) void this.ctx.resume(); else setTimeout(() => this.rest(false), 800);
      this.out.gain.setTargetAtTime(this.on ? 0.8 : 0, this.ctx.currentTime, 0.12);
    }
    return this.on;
  }

  /** nobody is looking: the room goes quiet, and stays quiet if it was switched off meanwhile */
  rest(away: boolean): void { if (this.ctx) void (away || !this.on ? this.ctx.suspend() : this.ctx.resume()); }

  private build(): void {
    const c = (this.ctx = new AudioContext());
    this.out = c.createGain(); this.out.gain.value = 0; this.out.connect(c.destination);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // the room: a transformer and moving air
    const hum = c.createOscillator(), hg = c.createGain();
    hum.frequency.value = 54; hg.gain.value = 0.035; hum.connect(hg).connect(this.out); hum.start();
    const air = c.createBufferSource(), af = c.createBiquadFilter(), ag = c.createGain();
    air.buffer = this.noise; air.loop = true; af.type = 'lowpass'; af.frequency.value = 260; ag.gain.value = 0.05;
    air.connect(af).connect(ag).connect(this.out); air.start();
  }

  private hiss(at: number, len: number, freq: number, q: number, gain: number, sweep = 1): void {
    const c = this.ctx!, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime + at;
    s.buffer = this.noise; f.type = 'bandpass'; f.Q.value = q;
    f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(Math.max(40, freq * sweep), t + len);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0004, t + len);
    s.connect(f).connect(g).connect(this.out); s.start(t, Math.random()); s.stop(t + len + 0.02);
  }

  private thud(at: number, freq: number, len: number, gain: number): void {
    const c = this.ctx!, o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at;
    o.frequency.setValueAtTime(freq * 1.7, t); o.frequency.exponentialRampToValueAtTime(freq, t + 0.03);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0004, t + len);
    o.connect(g).connect(this.out); o.start(t); o.stop(t + len + 0.02);
  }

  private get live(): boolean { return this.on && this.ctx !== null; }
  latch(): void { if (this.live) { this.hiss(0, 0.03, 3400, 3, 0.16); this.thud(0, 190, 0.05, 0.1); } }
  free(soft: boolean): void { if (this.live) { this.hiss(0, 0.05, 2600, 2, soft ? 0.18 : 0.4); this.thud(0.01, 130, 0.12, soft ? 0.18 : 0.4); this.hiss(0.03, soft ? 0.45 : 0.25, 900, 0.7, 0.06, 0.4); } }
  cloth(): void { if (this.live) { this.hiss(0, 0.34, 1500, 0.6, 0.12, 0.5); this.hiss(0.14, 0.3, 2400, 0.7, 0.06, 0.6); } }
  seat(soft: boolean): void { if (this.live) { this.hiss(0, 0.025, 4200, 4, 0.2); this.thud(0.035, 92, soft ? 0.24 : 0.16, soft ? 0.34 : 0.6); this.hiss(0.05, 0.05, 1800, 3, 0.14); } }
  refuse(): void { if (this.live) this.thud(0, 150, 0.07, 0.16); }
}
