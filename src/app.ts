import '@fontsource-variable/martian-mono/wdth.css';
import { Vector3, type WebGLRenderer } from 'three';
import { loadAssets, type PartId } from './assets';
import { Voice } from './service/voice';
import { Service, type ServiceEvent } from './service/service';
import { PARTS } from './stage/figure';
import { AXIS_X } from './stage/frame';
import { Pace } from './stage/pace';
import { createRenderer, Stage } from './stage/stage';
import { langSwitch, onLang, t } from './i18n';
import { el, flag, text } from './ui/dom';
import { Leaders } from './ui/leaders';
import { Order } from './ui/order';
import { Sheet } from './ui/sheet';
import { Sound } from './ui/sound';
import { Speech } from './ui/speech';

const FONT = '"Martian Mono Variable"';
const damp = (a: number, b: number, k: number, dt: number) => b + (a - b) * Math.exp(-k * dt);
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const cap = () => Math.min(2, devicePixelRatio || 1);
const CLOTH: PartId[] = ['top', 'skirt', 'sockL', 'sockR'];

type Mode = 'idle' | 'part' | 'locked' | 'table' | 'pinch';

export class App {
  private readonly canvas = el('canvas', { id: 'view', tabindex: 0, 'aria-label': t('Mei Lin standing on a turntable. Drag to turn it, pull parts outward to free them. Arrow keys turn the table, plus and minus move closer. The order of service list does the same work from the keyboard.') });
  private readonly gl: WebGLRenderer;
  private stage!: Stage;
  private service!: Service;
  private leaders!: Leaders;
  private order!: Order;
  private sheet!: Sheet;
  private readonly speech = new Speech();
  private readonly voice = new Voice((l) => this.speech.say(l));
  private readonly sound = new Sound();
  private readonly hint = el('p.hint.ui');
  private readonly wholeBtn = el('button', { type: 'button' }, t('whole view'));
  private readonly frontBtn = el('button', { type: 'button' }, t('face front'));
  private readonly soundBtn = el('button', { type: 'button', 'aria-pressed': 'false' }, t('sound off'));
  private readonly unitLine = el('span.unit-line', {}, t('Social Line'));
  private tools!: HTMLElement;

  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)');
  private readonly coarse = matchMedia('(pointer: coarse)');
  private readonly params = new URLSearchParams(location.search);

  private born = -1;
  private last = 0;
  private readonly pace = new Pace(Number(this.params.get('dpr')) || cap());
  private pendingMove = -1;
  private userOverview = false;
  private smileKick = 0;
  private blushKick = 0;
  private attention = 0;
  private wokeUI = false;
  private seenWork = false;
  private soft = true;

  private readonly v = new Vector3();
  private readonly eye = { x: 0, y: 0, z: 0 };
  private mode: Mode = 'idle';
  private readonly touches = new Map<number, { x: number; y: number }>();
  private from = { x: 0, y: 0, t: 0 };
  /** what was chosen before this finger came down */
  private chosen: PartId | null = null;
  private pinch = { d: 1, x: 0, y: 0 };
  private hoverAt: { x: number; y: number } | null = null;
  private lastTap = 0;
  private picked: PartId | null = null;
  private spinV = 0;

  constructor(private readonly root: HTMLElement) {
    this.gl = createRenderer(this.canvas);
  }

  async load(onProgress: (f: number) => void): Promise<void> {
    const [assets] = await Promise.all([
      loadAssets(Math.min(8, this.gl.capabilities.getMaxAnisotropy()), onProgress),
      document.fonts.load(`500 20px ${FONT}`), document.fonts.load(`800 20px ${FONT}`),
    ]);
    this.stage = new Stage(this.gl, assets, FONT, this.params.get('aa') === '0' ? 0 : this.pace.dpr >= 1.75 ? 2 : 4);
    this.service = new Service(this.stage, (e) => this.on(e));
    this.leaders = new Leaders(this.stage, this.service);
    this.order = new Order(this.service, { pick: (id) => this.pick(id), hover: (id) => this.service.setHover(id), turn: () => this.turnRound() });
    this.sheet = new Sheet(this.stage, this.service, (id) => this.service.handle(id));

    const unit = el('header.unit.ui', {}, el('p.unit-name', {}, 'Mei Lin'), el('p.unit-model', {}, 'ML-0027', el('br'), this.unitLine));
    this.tools = el('div.tools.ui', { role: 'group', 'aria-label': t('View') }, this.frontBtn, this.wholeBtn, this.soundBtn);
    const credits = document.querySelector('.gate .credits')!.cloneNode(true) as HTMLElement;
    credits.classList.add('ui');
    this.root.append(this.canvas, this.leaders.node, unit, this.order.node, this.sheet.node, this.speech.node, this.speech.live, this.hint, this.tools, langSwitch(), credits);
    this.root.dataset.asleep = '';
    this.root.hidden = false;
    this.paintCopy();
    onLang(() => this.paintCopy());

    this.setStill();
    this.calm.addEventListener('change', () => this.setStill());
    addEventListener('resize', () => this.resize());
    this.bind();
    this.resize();
    this.dark();
    this.warmUp();
    this.last = performance.now();
    this.gl.setAnimationLoop((now) => this.frame(now));
    if (this.params.has('probe')) this.probe();
  }

  /** the door is up: bring her round */
  begin(): void { this.born = this.stage.time; this.canvas.focus({ preventScroll: true }); }

  private setStill(): void { const s = this.calm.matches; this.stage.life.still = s; this.service.still = s; }

  private paintCopy(): void {
    this.canvas.setAttribute('aria-label', t('Mei Lin standing on a turntable. Drag to turn it, pull parts outward to free them. Arrow keys turn the table, plus and minus move closer. The order of service list does the same work from the keyboard.'));
    this.tools.setAttribute('aria-label', t('View'));
    text(this.unitLine, t('Social Line'));
    text(this.frontBtn, t('face front'));
    text(this.hint, t(this.coarse.matches ? 'Pull a part outward to free it. Drag beside her to turn the table, pinch to come closer.' : 'Pull a part outward to free it. Drag beside her to turn the table, scroll to come closer.'));
    this.sheet.relabel();
    this.speech.fit();
  }

  /** every program compiled and every texture on the card before anyone is watching */
  private warmUp(): void {
    const { figure } = this.stage;
    for (const id of PARTS) { const p = figure.parts[id]; p.pos.set(0, 0, 20); p.front = 0.5; p.morph = 0.3; }
    this.stage.render(0);
    for (const id of PARTS) { const p = figure.parts[id]; p.pos.set(0, 0, 0); p.front = 0; p.morph = 0; }
    this.stage.render(0);
  }

  // ------------------------------------------------------------------ light and sleep

  private dark(): void { Object.assign(this.stage.desk, { key: 0.05, amb: 0.35, rim: 0, face: 0, arm: 0, tube: 0.02, bench: 0.75, ring: 0 }); this.stage.life.awake = 0; }

  private rise(): void {
    const d = this.stage.desk, t = this.born < 0 ? 0 : (this.stage.time - this.born) * (this.calm.matches ? 4 : 1);
    if (this.born < 0) return;
    if (t < 7) {
      const strike = t < 0.35 ? 0 : t < 0.42 ? 0.8 : t < 0.55 ? 0.08 : t < 0.62 ? 0.9 : t < 0.86 ? 0.2 : 0.75 + 0.25 * ss(0.86, 2.2, t);
      d.tube = this.calm.matches ? ss(0.2, 2, t) : strike; d.rim = d.tube;
      d.ring = ss(1.1, 2.2, t); d.key = 0.05 + 0.95 * ss(1.5, 3.9, t); d.amb = 0.35 + 0.65 * ss(1.0, 3.4, t);
      d.face = ss(2.0, 4.2, t); d.arm = ss(3.2, 4.6, t); d.bench = 0.75 + 0.25 * ss(1, 3, t);
      this.stage.life.awake = ss(3.0, 3.9, t);
    }
    if (!this.wokeUI && t > 3.7) { this.wokeUI = true; delete this.root.dataset.asleep; this.voice.wake(); this.pendingMove = 5.4; }
  }

  // ------------------------------------------------------------------ what the hands did

  private on(e: ServiceEvent): void {
    const { life } = this.stage, s = this.service;
    this.voice.handle(e, { offCount: s.off.size, dir: s.dir });
    switch (e.t) {
      case 'latch': this.sound.latch(); this.buzz(6); if (s.overview && !this.userOverview && !this.coarse.matches) this.pendingMove = 0.6; break;
      case 'free':
        this.leaders.teach = false; this.seenWork = true; flag(this.hint, 'data-gone', true);
        this.sheet.touch(e.id, e.speed, e.pace, 'off');
        if (CLOTH.includes(e.id)) this.sound.cloth(); else this.sound.free(e.pace !== 'hard');
        this.buzz(e.pace === 'hard' ? [18, 30, 18] : 12);
        if (e.pace === 'hard') life.flinch = 1; else if (e.pace === 'gentle') { this.smileKick = 0.45; if (e.id === 'top' || e.id === 'skirt' || e.id === 'port') this.blushKick = 0.55; }
        break;
      case 'seat':
        this.soft = e.pace === 'gentle';
        this.sheet.touch(e.id, e.speed, e.pace, 'on');
        if (e.pace === 'hard') life.flinch = 0.6; else if (e.pace === 'gentle') this.smileKick = 0.5 + 0.4 * this.voice.warmth;
        break;
      case 'click': this.sound.seat(this.soft); this.buzz(10); break;
      case 'fast': life.flinch = 0.8; this.sound.refuse(); this.buzz([10, 20, 10]); break;
      case 'inward': case 'locked': this.sound.refuse(); this.attention = 2.5; break;
      case 'stage': this.pendingMove = this.calm.matches ? 0.3 : 1.35; break;
      case 'open': this.pendingMove = 0.9; break;
      case 'whole': this.pendingMove = -1; this.userOverview = false; window.setTimeout(() => { if (s.off.size === 0) { s.setOverview(true); s.setFocus(null); } }, 1300); break;
      default:
    }
  }

  private buzz(p: number | number[]): void { if (this.coarse.matches && !this.calm.matches) navigator.vibrate?.(p); }

  /** the index: straight to work with a mouse or keyboard, choose first on glass */
  private pick(id: PartId): void {
    const s = this.service;
    if (this.coarse.matches && (s.focus !== id || this.picked !== id)) { this.picked = id; s.setFocus(id); return; }
    this.picked = null;
    this.leave();
    s.handle(id);
  }

  private leave(): void { if (this.service.overview && !this.userOverview) this.pendingMove = Math.min(this.pendingMove < 0 ? 9 : this.pendingMove, 0.2); }

  private turnRound(): void {
    const s = this.service, dir = s.dir === 'open' ? 'close' : 'open';
    if (s.off.size === 0) return;
    this.voice.setDirection(dir);
    s.setDir(dir);
    this.userOverview = false;
    this.pendingMove = -1;
    s.settle(false);
  }

  // ------------------------------------------------------------------ pointer, wheel, keys

  private bind(): void {
    const c = this.canvas;
    const xy = (e: PointerEvent | WheelEvent | MouseEvent) => ({ x: e.clientX, y: e.clientY });
    c.addEventListener('pointerdown', (e) => {
      if (!this.wokeUI || (e.pointerType === 'mouse' && e.button !== 0)) return;
      try { c.setPointerCapture(e.pointerId); } catch { /* synthetic pointers cannot be captured */ }
      flag(c, 'data-hand', true);
      const p = xy(e);
      this.touches.set(e.pointerId, p);
      this.sheet.expand(false);
      if (this.touches.size === 2) {
        // the first finger may have come down on a part: two of them mean closer, not that part
        this.service.release(); this.service.setFocus(this.chosen);
        const [a, b] = [...this.touches.values()];
        this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        this.mode = 'pinch';
        return;
      }
      if (this.touches.size > 2) return;
      this.from = { ...p, t: e.timeStamp };
      this.spinV = 0;
      this.chosen = this.service.focus;
      this.mode = this.service.down(p.x, p.y, e.pointerType === 'mouse' ? 5 : 20, e.timeStamp);
      if (this.mode === 'table' && this.service.hover) this.service.setHover(null);
      this.cursor();
    });
    c.addEventListener('pointermove', (e) => {
      const p = xy(e), old = this.touches.get(e.pointerId);
      if (!old) { if (e.pointerType === 'mouse' && e.buttons === 0) this.hoverAt = p; return; }
      this.touches.set(e.pointerId, p);
      if (this.mode === 'pinch' && this.touches.size >= 2) {
        const [a, b] = [...this.touches.values()], d = Math.hypot(a.x - b.x, a.y - b.y), x = (a.x + b.x) / 2, y = (a.y + b.y) / 2;
        this.stage.view.shift(x - this.pinch.x, y - this.pinch.y);
        this.stage.view.dolly(d / Math.max(1, this.pinch.d), x, y);
        this.pinch = { d, x, y };
        return;
      }
      if (this.mode === 'part' || this.mode === 'locked') {
        // one event per picture: on a slow machine most of what the hand did, and how fast, is folded up inside it
        const all = e.getCoalescedEvents?.() ?? [];
        for (const c of all.length ? all : [e]) this.service.move(c.clientX, c.clientY, c.timeStamp);
      }
      if (this.mode === 'locked' && Math.hypot(p.x - this.from.x, p.y - this.from.y) > 30) { this.service.release(); this.mode = 'table'; }
      if (this.mode === 'table') {
        this.stage.view.turn(p.x - old.x, p.y - old.y);
        this.spinV = this.spinV * 0.7 + (p.x - old.x) * 0.3;
        if (Math.abs(this.stage.view.yawGoal) > 0.22) this.voice.turnedTable();
      }
    });
    const up = (e: PointerEvent) => {
      if (!this.touches.delete(e.pointerId)) return;
      if (this.mode === 'pinch') { if (this.touches.size === 0) this.mode = 'idle'; return; }
      const p = xy(e), moved = Math.hypot(p.x - this.from.x, p.y - this.from.y), quick = e.timeStamp - this.from.t < 350;
      if (this.mode === 'part' || this.mode === 'locked') {
        const tapped = moved < 7 && quick, id = this.service.focus;
        this.service.release();
        if (tapped && this.mode === 'locked' && id) this.on({ t: 'locked', id, needs: this.service.needs(id), how: this.service.isOff(id) ? 'on' : 'off' });
      } else if (this.mode === 'table') {
        if (moved > 7 && !this.calm.matches) this.stage.view.turn(this.spinV * 5, 0);
        if (moved < 7 && quick) {
          if (e.timeStamp - this.lastTap < 330) this.reset(); else { this.lastTap = e.timeStamp; if (this.coarse.matches) this.service.setFocus(null); }
        }
      }
      this.mode = 'idle';
      this.cursor();
    };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
    c.addEventListener('pointerleave', () => { this.hoverAt = null; if (this.mode === 'idle') this.service.setHover(null); });
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (!this.wokeUI) return;
      const p = xy(e), px = e.deltaMode === 1 ? e.deltaY * 18 : e.deltaY;
      this.stage.view.dolly(Math.exp(-Math.max(-160, Math.min(160, px)) * (e.ctrlKey ? 0.008 : 0.0016)), p.x, p.y);
      if (this.stage.view.zoomGoal > 1.9) this.voice.cameClose();
    }, { passive: false });
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    c.addEventListener('keydown', (e) => {
      const v = this.stage.view, step = 26;
      const k: Record<string, () => void> = {
        ArrowLeft: () => v.turn(-step, 0), ArrowRight: () => v.turn(step, 0), ArrowUp: () => v.turn(0, -step), ArrowDown: () => v.turn(0, step),
        '+': () => v.dolly(1.15, v.width / 2, v.height / 2), '=': () => v.dolly(1.15, v.width / 2, v.height / 2), '-': () => v.dolly(1 / 1.15, v.width / 2, v.height / 2),
        '0': () => this.reset(), Home: () => this.reset(),
      };
      const f = k[e.key];
      if (f) { e.preventDefault(); f(); }
    });
    // the focus ring runs round the whole picture: only for those who get about with Tab
    addEventListener('keydown', (e) => { if (e.key === 'Tab') flag(c, 'data-hand', false); });
    document.addEventListener('visibilitychange', () => this.sound.rest(document.hidden));
    addEventListener('keydown', (e) => { if (e.key === 'Escape') { this.sheet.expand(false); this.service.setFocus(null); } });
    this.wholeBtn.addEventListener('click', () => { this.userOverview = !this.service.overview; this.pendingMove = -1; this.service.setOverview(this.userOverview); });
    this.frontBtn.addEventListener('click', () => this.reset());
    this.soundBtn.addEventListener('click', () => { const on = this.sound.toggle(); text(this.soundBtn, t(on ? 'sound on' : 'sound off')); this.soundBtn.setAttribute('aria-pressed', String(on)); });
  }

  private reset(): void { const v = this.stage.view; v.yawGoal = 0; v.pitchGoal = 0; this.service.aim(); }

  private cursor(): void {
    const s = this.service;
    this.canvas.style.cursor = s.holding ? 'grabbing' : this.mode === 'table' ? 'grabbing' : s.hover && s.can(s.hover) ? 'grab' : '';
  }

  // ------------------------------------------------------------------ frame

  private resize(): void {
    const w = innerWidth, h = innerHeight, v = this.stage.view, tall = w / h < 0.82, css = getComputedStyle(this.root);
    const [T, R, B, L] = ['t', 'r', 'b', 'l'].map((side) => parseFloat(css.getPropertyValue(`--safe-${side}`)) || 0);
    const [t, r, b, l] = tall ? [112, 0, 152, 0] : h <= 560 ? [8, 226, 40, 190] : w < 1120 ? [22, 246, 104, 204] : [22, 284, 104, 228];
    v.insets = { t: t + T, r: r + R, b: b + B, l: l + L };
    v.foot = tall ? 62 + B : 0;
    this.stage.resize(w, h, this.pace.dpr);
    this.service.resize();
    this.speech.fit();
  }

  private keepUp(ms: number): void {
    if (this.params.has('dpr') || document.hidden || ms > 1000 || !this.pace.tick(ms, cap())) return;
    if (this.pace.plain && this.stage.post.smooth) this.stage.post.plain();
    this.stage.resize(innerWidth, innerHeight, this.pace.dpr);
  }

  private frame(now: number): void {
    const raw = Math.max(1, Math.min(320, now - this.last)), n = Math.ceil(raw / 50), dt = raw / 1000;
    this.keepUp(now - this.last);
    this.last = now;
    if (this.hoverAt && this.mode === 'idle' && this.wokeUI) { this.service.setHover(this.service.hit(this.hoverAt.x, this.hoverAt.y, 5)); this.cursor(); }
    for (let i = 0; i < n; i++) this.advance(dt / n);
    this.stage.draw();

    const { view } = this.stage, s = this.service;
    this.leaders.words = this.speech.box;
    this.order.update(); this.sheet.update(dt); this.leaders.update(dt);
    text(this.wholeBtn, t(s.overview ? 'close view' : 'whole view'));
    text(this.frontBtn, t('face front'));
    text(this.soundBtn, t(this.sound.on ? 'sound on' : 'sound off'));
    const away = Math.abs(view.yawGoal) > 0.07 || Math.abs(view.pitchGoal) > 0.05 || view.zoomGoal > 1.05 || view.zoomGoal < 0.95;
    flag(this.frontBtn, 'data-away', away); this.frontBtn.inert = !away;
    flag(this.hint, 'data-gone', this.seenWork || !this.wokeUI);
  }

  private advance(dt: number): void {
    const st = this.stage, s = this.service, { view, life, figure } = st;
    this.rise();
    // the picture never moves under a hand that is holding something
    if (this.wokeUI && this.pendingMove >= 0 && !s.holding) { this.pendingMove -= dt; if (this.pendingMove < 0 && !this.userOverview) s.settle(false); }
    s.update(dt, st.time, performance.now());

    // she watches the work, unless she has just been asked for something out of turn; then she looks at you
    this.attention = Math.max(0, this.attention - dt);
    const face = view.toScreen(figure.toWorld(this.v.set(470, 150, 60), this.v), this.eye);
    const busy = s.holding ?? s.hover, at = busy && this.attention === 0 ? this.leaders.centre(busy) : null;
    life.look.x = damp(life.look.x, at ? clamp((at.x - face.x) / 420, -1, 1) : 0, 3.2, dt);
    life.look.y = damp(life.look.y, at ? clamp((at.y - face.y) / 460, -0.4, 1) : 0, 3.2, dt);
    this.smileKick = damp(this.smileKick, 0, 0.35, dt); this.blushKick = damp(this.blushKick, 0, 0.14, dt);
    const w = this.voice.warmth;
    life.smile = Math.min(1, 0.10 + 0.55 * w + this.smileKick + (this.speech.talking ? 0.10 : 0));
    life.blush = Math.min(0.9, ss(0.35, 1, w) * 0.6 + this.blushKick * 0.6);
    life.calm = this.voice.care;
    st.desk.warm = damp(st.desk.warm, w, 0.7, dt);
    view.idle = life.still ? 0 : 0.018 * Math.sin(st.time * 0.23);

    this.speech.update(dt);
    if (this.wokeUI) this.voice.tick(dt, this.speech.busy || s.holding !== null, { offCount: s.off.size });
    st.step(dt);
  }

  /** for the end to end test and for looking around while building: where things are and how the service stands */
  private probe(): void {
    /** a part that has just been let go has no speed yet, but it is not where it is going either */
    const unrest = (id: PartId): number => {
      const { v, phase, dock, mesh: { pos, seatC } } = this.service.states[id], speed = v.length();
      const far = phase === 'docked' ? Math.hypot(AXIS_X + dock.x - seatC.x - pos.x, dock.y - seatC.y - pos.y) : 0;
      return speed > 25 ? speed : far > 15 ? far : 0;
    };
    (window as unknown as { probe: object }).probe = {
      where: (id: PartId) => this.leaders.centre(id),
      seat: (id: PartId) => { const p = this.stage.figure.parts[id]; return this.stage.view.toScreen(this.stage.figure.toWorld(new Vector3(p.seatC.x, p.seatC.y, 40)), { x: 0, y: 0, z: 0 }); },
      dock: (id: PartId) => { const d = this.service.states[id].dock; return this.stage.view.toScreen(this.stage.figure.toWorld(new Vector3(AXIS_X + d.x, d.y, 40 + d.z)), { x: 0, y: 0, z: 0 }); },
      restore: (off: PartId[], dir?: 'open' | 'close') => { this.leaders.teach = false; this.seenWork = off.length > 0; this.pendingMove = -1; this.service.restore(off, dir); this.stage.view.frame(this.service.layout.frames[this.service.stage], { snap: true }); this.stage.view.update(0); },
      app: this,
      hit: (x: number, y: number) => this.service.hit(x, y, 5),
      state: () => ({ awake: this.wokeUI, off: [...this.service.off], stage: this.service.stage, dir: this.service.dir, holding: this.service.holding, overview: this.service.overview, phase: Object.fromEntries(PARTS.map((id) => [id, this.service.states[id].phase])), care: this.voice.care, warmth: this.voice.warmth, streak: this.voice.streak, line: this.speech.history, yaw: this.stage.view.yaw, scale: this.stage.view.scale, dpr: this.pace.dpr, typing: !this.speech.settled, moving: this.pendingMove >= 0 ? 999 : this.stage.view.restless + Math.max(...PARTS.map(unrest)) }),
    };
  }
}
