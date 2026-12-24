import { Matrix4, Vector3 } from 'three';
import type { PartId } from '../assets';
import { PARTS, type PartMesh } from '../stage/figure';
import { AXIS_X, LENS, FLOOR, EYE_Y } from '../stage/frame';
import type { Stage } from '../stage/stage';
import { layoutFor, type Dock, type Layout } from './layout';
import { needsOff, needsOn, stageNow, stageOf } from './rules';

export type Dir = 'open' | 'close';
export type Pace = 'gentle' | 'brisk' | 'hard';
export type Phase = 'seated' | 'latched' | 'held' | 'docked' | 'homing' | 'seating';

export type ServiceEvent =
  | { t: 'hover'; id: PartId | null }
  | { t: 'latch'; id: PartId }
  | { t: 'letgo'; id: PartId }
  | { t: 'free'; id: PartId; speed: number; pace: Pace }
  | { t: 'dock'; id: PartId }
  | { t: 'lift'; id: PartId }
  | { t: 'near'; id: PartId }
  | { t: 'fast'; id: PartId }
  | { t: 'seat'; id: PartId; speed: number; pace: Pace }
  | { t: 'click'; id: PartId }
  | { t: 'inward'; id: PartId }
  | { t: 'locked'; id: PartId; needs: PartId[]; how: 'off' | 'on' }
  | { t: 'stage'; stage: number; dir: Dir }
  | { t: 'open' }
  | { t: 'whole' };

/** hand speed bands, css px per second */
export const GENTLE = 560;
export const HARD = 1250;
/** quicker than this and a part goes past its seat */
const TOO_FAST = HARD * 0.86;
const SNAP = 34;
const MAGNET = 105;
const LIFT = 74;
/** how much of half a part has to be in the picture for it to stay there */
const PEEK = 0.8;

const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const damp = (a: number, b: number, k: number, dt: number) => b + (a - b) * Math.exp(-k * dt);
export const paceOf = (v: number): Pace => (v < GENTLE ? 'gentle' : v < HARD ? 'brisk' : 'hard');

/** which way a part wants to leave her; cloth and the panel come off towards the viewer and may go anywhere */
export const OUT: Partial<Record<PartId, [number, number]>> = {
  shoeL: [-0.98, 0.2], shoeR: [0.98, 0.2], sockL: [-1, 0], sockR: [1, 0],
  faL: [-1, 0], faR: [1, 0], shL: [-1, 0], shR: [1, 0], soL: [-0.9, -0.43], soR: [0.9, -0.43], hiL: [-0.95, 0.3], hiR: [0.95, 0.3],
};
const CLOTHES = ['top', 'skirt'] as const;
/** what lies on top of what when several worn parts share a spot */
const ABOVE: Record<PartId, number> = { shoeL: 3, shoeR: 3, sockL: 2, sockR: 2, top: 3, skirt: 3, faL: 1, faR: 1, shL: 1, shR: 1, soL: 1, soR: 1, hiL: 1, hiR: 1, port: 1 };

interface State {
  id: PartId; mesh: PartMesh; phase: Phase;
  v: Vector3; dock: Dock; seed: number;
  /** eased pose */
  front: number; hot: number; lag: Vector3;
  /** a run by itself, for the keyboard */
  auto: { t: number; dir: Dir } | null;
  power: number; flick: number;
  /** times it went past its seat since it came off */
  slips: number;
}

interface Grab { s: State; pointer: { x: number; y: number }; off: { x: number; y: number }; start: { x: number; y: number }; refused: boolean; near: boolean; /** went past its seat too fast: out and in again */ slip: boolean; block: number }

export class Service {
  readonly off = new Set<PartId>();
  dir: Dir = 'open';
  stage = 0;
  hover: PartId | null = null;
  /** the part the panel is about */
  focus: PartId | null = null;
  layout: Layout;
  still = false;
  /** where to look for the next thing; wider at first and at the end */
  overview = true;
  /** a part being pulled against its way out */
  wrong: PartId | null = null;
  readonly states = {} as Record<PartId, State>;

  private grab: Grab | null = null;
  private speed = 0;
  /** the fastest the hand has been a moment ago. A fling that stops dead on the seat is still a fling */
  private recent = 0;
  private last = { x: 0, y: 0, t: 0 };
  private readonly m = new Matrix4();
  private readonly tmp = new Vector3();
  private readonly tmpA = new Vector3();
  private arm = 8;
  private pool = 11;

  constructor(private readonly three: Stage, private readonly emit: (e: ServiceEvent) => void) {
    this.layout = layoutFor(three.view.width, three.view.height);
    PARTS.forEach((id, i) => {
      this.states[id] = { id, mesh: three.figure.parts[id], phase: 'seated', v: new Vector3(), dock: this.layout.near[id], seed: i * 1.7, front: 0, hot: 0, lag: new Vector3(), auto: null, power: 0, flick: 0, slips: 0 };
    });
  }

  // ------------------------------------------------------------------ questions

  isOff(id: PartId): boolean { return this.off.has(id); }
  can(id: PartId): boolean { return (this.isOff(id) ? needsOn(id, this.off) : needsOff(id, this.off)).length === 0; }
  needs(id: PartId): PartId[] { return this.isOff(id) ? needsOn(id, this.off) : needsOff(id, this.off); }
  get holding(): PartId | null { return this.grab && this.grab.s.phase !== 'seated' ? this.grab.s.id : null; }
  /** parts the current direction asks for next */
  next(): PartId[] { return PARTS.filter((id) => stageOf(id) === this.stage && this.isOff(id) === (this.dir === 'close') && this.can(id)); }

  // ------------------------------------------------------------------ layout and camera

  resize(): void {
    const { view } = this.three;
    this.layout = layoutFor(view.width, view.height);
    this.redock();
    this.aim(true);
  }

  private redock(): void {
    const { near, stow, spread } = this.layout;
    for (const id of PARTS) this.states[id].dock = { ...(this.overview ? spread[id] ?? stow[id] : stageOf(id) === this.stage ? near[id] : stow[id]) };
    this.hang();
  }

  /** the clothes are the widest things in the air: keep them clear of the text, and if there is no room, out of the picture */
  private hang(): void {
    const rect = this.overview ? this.layout.whole : this.layout.frames[this.stage], room = this.three.view.room(rect);
    // beside her legs, where a phone hangs them while they are the work, she is narrower
    const inner = this.stage >= 3 && !this.overview ? 345 : this.stage === 1 && !this.overview && !this.layout.wide ? 165 : 205;
    const fits = CLOTHES.map((id) => {
      const { mesh, dock } = this.states[id], left = dock.x < 0, out = Math.abs(dock.x);
      for (const k of [1, 0.92, 0.85]) {
        const hw = (mesh.floatSize.x * mesh.natural * dock.s * k) / 2 + 18, x = Math.min(out, (left ? -room.x0 : room.x1) - hw);
        if (x - hw >= inner) return { x: left ? -x : x, s: dock.s * k };
      }
      return null;
    });
    CLOTHES.forEach((id, i) => {
      const { mesh, dock } = this.states[id], f = fits[i], hw = (mesh.floatSize.x * mesh.natural * dock.s) / 2;
      if (f && fits.every(Boolean)) { dock.x = f.x; dock.s = f.s; } else dock.x = dock.x < 0 ? room.w0 - hw - 150 : room.w1 + hw + 150;
    });
    // a part the edge of the picture would cut through moves in if there is room, and waits outside if not
    const half = (id: PartId) => { const { mesh, dock } = this.states[id], k = (mesh.natural * dock.s) / 2; return { w: mesh.floatSize.x * k, h: mesh.floatSize.y * k }; };
    for (const id of PARTS) {
      if ((stageOf(id) === this.stage && !this.overview) || id === 'top' || id === 'skirt') continue;
      const { dock } = this.states[id], { w, h } = half(id), side = dock.x < 0 ? -1 : 1, edge = dock.x < 0 ? -room.w0 : room.w1;
      if (dock.y - h > room.h1 - h * PEEK) { dock.y = Math.max(dock.y, room.h1 + h + 40); continue; }
      if (side * dock.x + w < edge - 6) continue;
      const x = edge - w - 10;
      const free = PARTS.every((o) => { const d = this.states[o].dock, b = half(o); return o === id || !this.isOff(o) || side * d.x < 0 || side * d.x - b.w > x + w + 4 || side * d.x + b.w < x - w - 4 || Math.abs(d.y - dock.y) > b.h + h; });
      dock.x = side * (free && x - w > 215 ? x : edge + w + 40);
    }
  }

  /** with less motion asked for, the picture cuts instead of travelling */
  aim(snap = this.still): void {
    this.three.view.frame(this.overview ? this.layout.whole : this.layout.frames[this.stage], { snap, rate: this.overview ? 1.7 : 2.3 });
  }

  setOverview(on: boolean): void { if (this.overview === on) return; this.overview = on; this.redock(); this.aim(); }

  setDir(dir: Dir): void {
    if (this.dir === dir) return;
    this.dir = dir;
    this.stage = stageNow(this.off, dir);
    this.overview = false;
    this.redock(); this.aim();
    this.emit({ t: 'stage', stage: this.stage, dir });
  }

  // ------------------------------------------------------------------ touch

  /** the part under a point; nearest wins within reach, what is on top wins inside */
  hit(x: number, y: number, reach: number): PartId | null {
    const { view, figure } = this.three;
    this.m.multiplyMatrices(view.camera.projectionMatrix, view.camera.matrixWorldInverse).multiply(figure.root.matrixWorld);
    const e = this.m.elements, w = view.width / 2, h = view.height / 2, inside = 6.5 * view.scale + 1.5;
    let best: PartId | null = null, score = Infinity;
    for (const id of PARTS) {
      const s = this.states[id];
      if (s.phase === 'seated' && ((id === 'sockL' && !this.isOff('shoeL') && y > this.rowOnScreen(1505)) || (id === 'sockR' && !this.isOff('shoeR') && y > this.rowOnScreen(1505)))) continue;
      let d2 = Infinity;
      s.mesh.eachPoint((v) => {
        const k = 1 - v.z / LENS, X = (v.x - AXIS_X) * k * 0.01, Y = ((EYE_Y - v.y) * k + FLOOR) * 0.01, Z = v.z * 0.01;
        const iw = 1 / (e[3] * X + e[7] * Y + e[11] * Z + e[15]);
        const sx = (e[0] * X + e[4] * Y + e[8] * Z + e[12]) * iw * w + w, sy = h - (e[1] * X + e[5] * Y + e[9] * Z + e[13]) * iw * h;
        const q = (sx - x) ** 2 + (sy - y) ** 2;
        if (q < d2) d2 = q;
      });
      const dist = Math.sqrt(d2);
      if (dist > Math.max(reach, inside)) continue;
      const free = s.phase !== 'seated';
      const c = (dist <= inside ? 0 : 100 + dist * 4) - (free ? 40 : 0) - ABOVE[id] * 8 - (this.can(id) ? 3 : 0);
      if (c < score) { score = c; best = id; }
    }
    return best;
  }

  private rowOnScreen(row: number): number {
    const p = this.three.view.toScreen(this.three.figure.toWorld(this.tmpA.set(AXIS_X, row, 40), this.tmpA), { x: 0, y: 0, z: 0 });
    return p.y;
  }

  /** a finger or the mouse goes down. Returns whether a part has been taken hold of; if not, the drag belongs to the table */
  down(x: number, y: number, reach: number, now: number): 'part' | 'locked' | 'table' {
    const id = this.hit(x, y, reach);
    this.speed = 0; this.recent = 0; this.last = { x, y, t: now };
    if (!id) return 'table';
    this.setFocus(id);
    const s = this.states[id];
    if (s.phase === 'seating' || s.auto) return 'table';
    if (s.phase === 'seated') {
      const locked = !this.can(id);
      const at = this.three.view.pick(x, y, 40, this.three.figure.root, new Vector3());
      this.grab = { s, pointer: { x, y }, off: { x: 0, y: 0 }, start: { x: at.x, y: at.y }, refused: false, near: false, slip: false, block: 0 };
      s.phase = 'latched';
      if (!locked) this.emit({ t: 'latch', id });
      return locked ? 'locked' : 'part';
    }
    const at = this.three.view.pick(x, y, 40 + s.mesh.pos.z, this.three.figure.root, new Vector3());
    this.grab = { s, pointer: { x, y }, off: { x: s.mesh.pos.x - at.x, y: s.mesh.pos.y - at.y }, start: { x: at.x, y: at.y }, refused: false, near: true, slip: false, block: 0 };
    s.phase = 'held';
    this.emit({ t: 'lift', id });
    return 'part';
  }

  move(x: number, y: number, now: number): void {
    const dt = Math.max(1, now - this.last.t) / 1000;
    const v = Math.hypot(x - this.last.x, y - this.last.y) / dt;
    const k = 1 - Math.exp(-dt / 0.055);
    this.speed += (Math.min(v, 6000) - this.speed) * k;
    this.recent = Math.max(this.recent, this.speed);
    this.last = { x, y, t: now };
    if (this.grab) this.grab.pointer = { x, y };
  }

  /** the hand opens. Also how a locked part passes its drag on to the table */
  release(): void {
    const g = this.grab;
    if (!g) return;
    // a quick flick can begin and end between two pictures: it still counts
    if (g.s.phase === 'latched') this.drag(g, 1 / 60);
    this.grab = null; this.wrong = null;
    if (g.s.phase === 'latched') { g.s.phase = 'seated'; if (this.can(g.s.id)) this.emit({ t: 'letgo', id: g.s.id }); }
    else if (g.s.phase === 'held') this.drop(g);
  }

  private drop(g: Grab): void {
    const s = g.s, at = this.three.view.pick(g.pointer.x, g.pointer.y, 40 + s.mesh.pos.z, this.three.figure.root, this.tmp);
    // where the hand let go decides, not where the part had got to: it trails behind on a quick pull
    if (g.near && Math.hypot(at.x + g.off.x, at.y + g.off.y) < MAGNET * 0.85) {
      const needs = needsOn(s.id, this.off);
      if (needs.length) this.emit({ t: 'locked', id: s.id, needs, how: 'on' });
      else if (!this.slipped(s)) { this.seat(s, this.recent); return; }
    }
    s.phase = 'docked';
    this.emit({ t: 'dock', id: s.id });
  }

  /** too fast to line up: the first time it goes past and is handed back, after that it gives in, and you hear it */
  private slipped(s: State): boolean {
    if (this.recent < TOO_FAST || s.slips > 0) return false;
    s.slips++;
    this.emit({ t: 'fast', id: s.id });
    return true;
  }

  setHover(id: PartId | null): void { if (id === this.hover) return; this.hover = id; if (id) this.setFocus(id); this.emit({ t: 'hover', id }); }
  setFocus(id: PartId | null): void { this.focus = id; }

  /** keyboard and index: the same work, done at a careful speed */
  handle(id: PartId): boolean {
    const s = this.states[id];
    this.setFocus(id);
    if (s.auto || s.phase === 'held' || s.phase === 'latched' || s.phase === 'seating') return false;
    const needs = this.needs(id);
    if (needs.length) { this.emit({ t: 'locked', id, needs, how: this.isOff(id) ? 'on' : 'off' }); return false; }
    s.auto = { t: 0, dir: this.isOff(id) ? 'close' : 'open' };
    if (s.auto.dir === 'open') this.emit({ t: 'latch', id }); else this.emit({ t: 'lift', id });
    return true;
  }

  // ------------------------------------------------------------------ transitions

  private free(s: State, speed: number): void {
    s.phase = 'held'; this.wrong = null;
    this.off.add(s.id);
    s.flick = 0.55; s.slips = 0;
    this.dir = 'open';
    this.emit({ t: 'free', id: s.id, speed, pace: paceOf(speed) });
    this.progress('open');
  }

  private seat(s: State, speed: number): void {
    if (this.grab?.s === s) this.grab = null;
    s.phase = 'seating';
    s.auto = null;
    this.off.delete(s.id);
    this.dir = 'close';
    this.emit({ t: 'seat', id: s.id, speed, pace: paceOf(speed) });
    this.progress('close');
  }

  private progress(dir: Dir): void {
    if (dir === 'open' && this.off.size === PARTS.length) { this.stage = 4; this.emit({ t: 'open' }); return; }
    if (dir === 'close' && this.off.size === 0) { this.stage = 0; this.emit({ t: 'whole' }); return; }
    const n = stageNow(this.off, dir);
    if (n !== this.stage) { this.stage = n; this.emit({ t: 'stage', stage: n, dir }); }
  }

  /** called by the director when it is time to move on to the next stage */
  settle(overview: boolean): void {
    this.overview = overview; this.redock(); this.aim();
    if (!overview && this.off.size > 0 && !this.grab && !this.hover) this.setFocus(this.next()[0] ?? this.focus);
  }

  /** straight to a given state, without the work. For looking at things while building and testing */
  restore(off: readonly PartId[], dir: Dir = 'open'): void {
    this.off.clear();
    for (const id of off) this.off.add(id);
    this.dir = dir; this.stage = stageNow(this.off, dir); this.settle(false);
    for (const id of PARTS) {
      const s = this.states[id], p = s.mesh, out = this.off.has(id);
      s.v.set(0, 0, 0); s.phase = out ? 'docked' : 'seated';
      if (out) p.pos.set(AXIS_X + s.dock.x - p.seatC.x, s.dock.y - p.seatC.y, s.dock.z); else p.pos.set(0, 0, 0);
    }
  }

  // ------------------------------------------------------------------ every frame

  update(dt: number, t: number, now: number): void {
    const { figure, desk } = this.three;
    if (now - this.last.t > 60) this.speed = damp(this.speed, 0, 14, dt);
    this.recent = Math.max(this.speed, damp(this.recent, 0, 3, dt));
    const g = this.grab;
    if (g) this.drag(g, dt);
    for (const id of PARTS) this.step(this.states[id], dt, t);

    // the light arm waits at the height of the work
    const f = this.holding ?? this.focus;
    const rect = this.overview ? this.layout.whole : this.layout.frames[this.stage];
    const row = f && !(this.overview && !this.hover && !this.holding) ? figure.parts[f].seatC.y : this.overview ? 905 : STAGE_ROW[this.stage];
    this.arm = damp(this.arm, (EYE_Y - row + FLOOR) * 0.01, this.still ? 30 : 1.9, dt);
    desk.armY = this.arm;
    this.pool = damp(this.pool, this.overview ? 11 : 11 * 0.35 + 0.65 * ((EYE_Y - (rect.y0 + rect.y1) / 2 + FLOOR) * 0.01 + 1), 1.5, dt);
    desk.pool = this.pool;
  }

  private drag(g: Grab, dt: number): void {
    const { view, figure } = this.three, s = g.s, p = s.mesh;
    g.block = Math.max(0, g.block - dt);
    if (s.phase === 'latched') {
      const at = view.pick(g.pointer.x, g.pointer.y, 40, figure.root, this.tmp);
      const dx = at.x - g.start.x, dy = at.y - g.start.y, d = Math.hypot(dx, dy), o = OUT[s.id];
      const along = d < 0.5 ? 0 : o ? ss(-0.5, 0.25, (dx * o[0] + dy * o[1]) / d) : 1;
      const pull = d * along, needs = needsOff(s.id, this.off), locked = needs.length > 0;
      const room = locked ? 3.2 : 9, ux = d ? dx / d : 0, uy = d ? dy / d : 0, give = room * (1 - Math.exp(-pull / 30));
      p.give.set(damp(p.give.x, ux * give, 26, dt), damp(p.give.y, uy * give, 26, dt), damp(p.give.z, give * (locked ? 0.35 : 0.8), 26, dt));
      if (locked) {
        if (!g.refused && d > 16) { g.refused = true; this.emit({ t: 'locked', id: s.id, needs, how: 'off' }); }
        return;
      }
      if (!g.refused && d > Math.max(56, 34 / view.scale) && pull < d * 0.25) { g.refused = true; this.wrong = s.id; this.emit({ t: 'inward', id: s.id }); }
      if (pull > Math.max(44, 24 / view.scale)) {
        const v = this.speed;
        // start the free flight from where the hand is, so nothing jumps
        g.off = { x: -g.start.x, y: -g.start.y };
        p.pos.add(p.give); p.give.set(0, 0, 0);
        s.v.set(ux * 260, uy * 260, 240);
        this.free(s, v);
      }
      return;
    }
    if (s.phase !== 'held') return;
    const at = view.pick(g.pointer.x, g.pointer.y, 40 + p.pos.z, figure.root, this.tmp);
    let tx = at.x + g.off.x, ty = at.y + g.off.y, tz = LIFT;
    const want = Math.hypot(tx, ty), dist = Math.hypot(p.pos.x, p.pos.y);
    const home = this.isOff(s.id);
    if (home && want > MAGNET * 1.25) { g.near = true; g.slip = false; }
    if (home && g.near && want < MAGNET) {
      const needs = needsOn(s.id, this.off);
      if (needs.length) {
        if (!g.refused && want < MAGNET * 0.7) { g.refused = true; this.emit({ t: 'locked', id: s.id, needs, how: 'on' }); }
        const k = Math.max(want, 1); tx = (tx / k) * (MAGNET * 0.62 + want * 0.38); ty = (ty / k) * (MAGNET * 0.62 + want * 0.38);
      } else {
        const pullIn = ss(MAGNET, SNAP * 0.6, want);
        tx *= 1 - 0.8 * pullIn; ty *= 1 - 0.8 * pullIn; tz = LIFT * (1 - 0.72 * pullIn);
        if (dist < SNAP * 1.5 && want < MAGNET * 0.66) {
          if (this.slipped(s)) {
            const a = Math.atan2(p.pos.y || 1, p.pos.x || 1);
            s.v.set(Math.cos(a) * 900, Math.sin(a) * 900, 500);
            g.block = 0.45; g.near = false; g.slip = true;
          } else if (this.recent < GENTLE * 1.25 || dist < SNAP * 0.4) { this.seat(s, this.recent); return; }
        }
      }
    }
    if (g.slip && want < MAGNET) { const a = Math.atan2(p.pos.y || 1, p.pos.x || 1); tx = Math.cos(a) * MAGNET; ty = Math.sin(a) * MAGNET; }
    this.spring(s, tx, ty, tz, g.block > 0 ? 9 : 21, g.block > 0 ? 0.6 : 1, dt);
  }

  private spring(s: State, x: number, y: number, z: number, w: number, zeta: number, dt: number): void {
    const p = s.mesh.pos, n = Math.max(1, Math.ceil(dt / 0.009)), h = dt / n;
    for (let i = 0; i < n; i++) {
      s.v.x += (-2 * zeta * w * s.v.x - w * w * (p.x - x)) * h; p.x += s.v.x * h;
      s.v.y += (-2 * zeta * w * s.v.y - w * w * (p.y - y)) * h; p.y += s.v.y * h;
      s.v.z += (-2 * zeta * w * s.v.z - w * w * (p.z - z)) * h; p.z += s.v.z * h;
    }
  }

  private step(s: State, dt: number, t: number): void {
    const p = s.mesh, held = this.grab?.s === s, still = this.still;
    if (s.auto) this.run(s, dt);
    if (s.phase === 'seated' || (s.phase === 'latched' && !held && !s.auto)) {
      p.give.multiplyScalar(Math.exp(-13 * dt));
      if (p.give.lengthSq() < 0.01) p.give.set(0, 0, 0);
    }
    const D = s.dock;
    if (s.phase === 'docked') {
      const b = still ? 0 : 1;
      const x = AXIS_X + D.x - p.seatC.x + b * 1.6 * Math.sin(t * 0.47 + s.seed), y = D.y - p.seatC.y + b * 4.2 * Math.sin(t * 0.83 + s.seed * 1.3);
      this.spring(s, x, y, D.z + b * 3 * Math.sin(t * 0.6 + s.seed), still ? 14 : 4.6, still ? 1 : 0.86, dt);
    } else if (s.phase === 'seating') {
      const flat = Math.hypot(p.pos.x, p.pos.y);
      this.spring(s, 0, 0, flat > 2.4 ? 9 : 0, 15, 1, dt);
      if (flat < 0.35 && p.pos.z < 0.6) { p.pos.set(0, 0, 0); s.v.set(0, 0, 0); s.phase = 'seated'; this.emit({ t: 'click', id: s.id }); }
    }
    const dist = Math.hypot(p.pos.x, p.pos.y), out = s.phase === 'held' || s.phase === 'docked' || s.phase === 'homing' || s.phase === 'seating';
    p.morph = out ? ss(12, 118, dist) : 0;
    const away = ss(60, 260, dist);

    // hands give a part its attitude, the dock gives it a pose
    const kx = Math.max(-1, Math.min(1, s.v.x / 1500)), ky = Math.max(-1, Math.min(1, s.v.y / 1500));
    const docked = s.phase === 'docked' ? 1 : 0, b = still ? 0 : 1;
    p.yaw = damp(p.yaw, p.morph * (kx * 0.55 + docked * (D.yaw + b * 0.10 * Math.sin(t * 0.38 + s.seed))), 7, dt);
    p.pitch = damp(p.pitch, p.morph * (-ky * 0.45 + docked * b * 0.05 * Math.sin(t * 0.51 + s.seed * 2)), 7, dt);
    p.roll = damp(p.roll, p.morph * (kx * 0.16 + docked * (D.roll + b * 0.02 * Math.sin(t * 0.44 + s.seed * 3))), 6, dt);
    const goal = p.natural * (docked ? D.s : 1 - 0.06 * away);
    p.scale = damp(p.scale, goal, 5.5, dt);

    s.lag.set(damp(s.lag.x, Math.max(-70, Math.min(70, s.v.x * 0.055)), 10, dt), damp(s.lag.y, Math.max(-70, Math.min(70, s.v.y * 0.055)), 10, dt), 0);
    p.vel.copy(s.lag).multiplyScalar(p.morph);
    p.flutter = still ? 0 : p.morph * (0.35 + 0.65 * Math.min(1, s.v.length() / 700));

    s.front = damp(s.front, out && (p.pos.z > 5 || s.phase !== 'seating') ? 1 : 0, s.phase === 'held' ? 16 : 11, dt);
    p.front = s.front > 0.995 ? 1 : s.front < 0.004 ? 0 : s.front;

    const lit = held ? 0.30 : this.hover === s.id || (this.focus === s.id && this.hover === null && s.auto) ? (this.can(s.id) ? 0.62 : 0.16) : 0;
    s.hot = damp(s.hot, lit, 10, dt);
    p.hot = s.hot;

    // what the part was covering wakes up, a little unevenly
    const o = (this.three.figure.openings as Record<string, { power: { value: number } } | undefined>)[s.id];
    if (o) {
      s.flick = Math.max(0, s.flick - dt);
      const on = this.isOff(s.id) ? 1 : 0;
      s.power = damp(s.power, on, on ? 5 : 3, dt);
      const beat = still ? 1 : 0.94 + 0.06 * Math.sin(t * 2.3 + s.seed);
      o.power.value = s.power * beat * (s.flick > 0 && !still ? (Math.sin(t * 71 + s.seed * 9) > 0.1 ? 1 : 0.12) : 1);
    }
  }

  /** scripted hands: latch, ease out, set down; or lift, bring home slowly, line up, press */
  private run(s: State, dt: number): void {
    const a = s.auto!, p = s.mesh, slow = this.still ? 6 : 1;
    a.t += dt * slow;
    const D = s.dock, tx = AXIS_X + D.x - p.seatC.x, ty = D.y - p.seatC.y, l = Math.hypot(tx, ty) || 1;
    if (a.dir === 'open') {
      if (s.phase === 'seated') s.phase = 'latched';
      if (s.phase === 'latched') {
        const k = ss(0, 0.5, a.t) * 9;
        p.give.set((tx / l) * k, (ty / l) * k, k * 0.8);
        if (a.t > 0.55) { p.pos.add(p.give); p.give.set(0, 0, 0); s.v.set((tx / l) * 240, (ty / l) * 240, 220); this.free(s, 240); }
      } else if (s.phase === 'held') {
        this.spring(s, tx * 0.8, ty * 0.8, LIFT, 4.2, 1, dt);
        if (Math.hypot(p.pos.x, p.pos.y) > l * 0.55) { s.auto = null; s.phase = 'docked'; this.emit({ t: 'dock', id: s.id }); }
      }
    } else {
      s.phase = 'homing';
      this.spring(s, 0, 0, LIFT * (1 - 0.7 * ss(120, 20, Math.hypot(p.pos.x, p.pos.y))), 3.4, 1, dt * slow);
      if (Math.hypot(p.pos.x, p.pos.y) < 16) this.seat(s, 180);
    }
  }
}

/** source rows the light arm rests at, per stage */
const STAGE_ROW = [1400, 560, 700, 620, 590];
